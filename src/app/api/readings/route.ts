import { NextResponse } from "next/server";
import { CARD_BY_ID } from "@/lib/deck";
import { buildReadingPrompt, getGeminiApiKey, streamGeminiReading } from "@/lib/gemini";
import { categoryForTopic, generateReadingCode, SPREAD_BY_ID, type LayoutId } from "@/lib/spreads";
import { createUserClient, supabase } from "@/lib/supabase";

export const maxDuration = 60;

interface CardPick {
  id?: number;
  reversed?: boolean;
}

async function refundCoins(walletId: string, cost: number) {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const { data: wallet, error } = await supabase
      .from("coin_wallets")
      .select("balance")
      .eq("wallet_id", walletId)
      .maybeSingle();
    if (error || !wallet) return;
    const current = Number(wallet.balance ?? 0);
    const { data: updated, error: updateError } = await supabase
      .from("coin_wallets")
      .update({ balance: current + cost, updated_at: new Date().toISOString() })
      .eq("wallet_id", walletId)
      .eq("balance", current)
      .select("balance")
      .maybeSingle();
    if (!updateError && updated) return;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      walletId?: string;
      userId?: string;
      layout?: string;
      question?: string;
      cards?: CardPick[];
      seekerName?: string;
    };

    const walletId = body.walletId?.trim().toUpperCase();
    const question = body.question?.trim() ?? "";
    const layout = body.layout as LayoutId;
    const spread = SPREAD_BY_ID[layout];
    const authHeader = request.headers.get("authorization") ?? "";
    const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";

    if (!walletId) {
      return NextResponse.json({ message: "Sign in to use coins for a reading." }, { status: 401 });
    }
    if (!accessToken) {
      return NextResponse.json({ message: "Sign in to use coins for a reading." }, { status: 401 });
    }

    const userClient = createUserClient(accessToken);
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const authedUser = authData.user;
    if (authError || !authedUser) {
      return NextResponse.json({ message: "Sign in to use coins for a reading." }, { status: 401 });
    }
    if (body.userId && body.userId !== authedUser.id) {
      return NextResponse.json({ message: "Sign in to use coins for a reading." }, { status: 401 });
    }

    const { data: wallet } = await supabase
      .from("coin_wallets")
      .select("wallet_id, user_id, balance")
      .eq("wallet_id", walletId)
      .maybeSingle();
    if (!wallet || wallet.user_id !== authedUser.id) {
      return NextResponse.json({ message: "This wallet is not linked to the signed-in account." }, { status: 403 });
    }

    if (!spread) {
      return NextResponse.json({ message: "Unknown spread." }, { status: 400 });
    }
    if (!question) {
      return NextResponse.json({ message: "question is required" }, { status: 400 });
    }
    if (question.length > 600) {
      return NextResponse.json({ message: "question is too long" }, { status: 400 });
    }
    if (!Array.isArray(body.cards) || body.cards.length !== spread.positions.length) {
      return NextResponse.json(
        { message: `cards must be an array of ${spread.positions.length} card(s) for this spread` },
        { status: 400 }
      );
    }

    const resolved = body.cards.map((card, index) => {
      const found = typeof card.id === "number" ? CARD_BY_ID.get(card.id) : undefined;
      if (!found) return null;
      return {
        id: found.id,
        name: found.name,
        reversed: Boolean(card.reversed),
        position: spread.positions[index].label,
        hint: spread.positions[index].hint,
        image: found.image,
        upright: !card.reversed,
      };
    });

    if (resolved.some((card) => !card)) {
      return NextResponse.json({ message: "Each card must belong to the 78-card deck." }, { status: 400 });
    }

    const cards = resolved.filter((card): card is NonNullable<typeof card> => Boolean(card));
    const uniqueIds = new Set(cards.map((card) => card.id));
    if (uniqueIds.size !== cards.length) {
      return NextResponse.json({ message: "Each card can be chosen only once." }, { status: 400 });
    }

    if (!getGeminiApiKey()) {
      return NextResponse.json(
        { message: "The reading service is not configured on this server." },
        { status: 503 }
      );
    }

    const { data: newBalance, error: spendError } = await supabase.rpc("spend_coins_for_reading", {
      p_wallet_id: walletId,
      p_cost: spread.coins,
    });

    if (spendError) {
      if (spendError.message.includes("INSUFFICIENT_COINS")) {
        return NextResponse.json(
          {
            message: `Not enough coins. This spread needs ${spread.coins} coins.`,
            code: "INSUFFICIENT_COINS",
          },
          { status: 402 }
        );
      }
      return NextResponse.json({ message: spendError.message }, { status: 500 });
    }

    const spentBalance = Number(newBalance);
    let prompt: string;
    try {
      prompt = buildReadingPrompt({
        layout,
        question,
        cards: cards.map((card) => ({ name: card.name, reversed: card.reversed })),
      });
    } catch (error) {
      await refundCoins(walletId, spread.coins);
      return NextResponse.json(
        { message: error instanceof Error ? error.message : "Could not prepare the reading." },
        { status: 500 }
      );
    }

    let geminiStream: ReadableStream<Uint8Array>;
    try {
      geminiStream = await streamGeminiReading(prompt);
    } catch (error) {
      await refundCoins(walletId, spread.coins);
      const message =
        error instanceof Error && error.message === "READING_UNAVAILABLE"
          ? "The reading service is not configured on this server."
          : "The cards could not be read just now. Please try again.";
      return NextResponse.json({ message }, { status: 503 });
    }

    const reader = geminiStream.getReader();
    const decoder = new TextDecoder();
    let fullText = "";
    let finished = false;
    let refunded = false;

    const refundOnce = async () => {
      if (refunded) return;
      refunded = true;
      await refundCoins(walletId, spread.coins);
    };

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        try {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            fullText += decoder.decode(value, { stream: true });
            controller.enqueue(value);
          }
          fullText += decoder.decode();

          if (!fullText.trim()) {
            await refundOnce();
            controller.error(new Error("The cards stayed silent. Please try again."));
            return;
          }

          const { error: insertError } = await userClient.from("tarot_readings").insert({
            user_id: authedUser.id,
            reading_code: generateReadingCode(),
            seeker_name: body.seekerName?.trim() || "Seeker",
            category: categoryForTopic(spread.topic),
            question,
            amount_mmk: spread.amountMmk,
            payment_method: "KBZPay",
            transaction_ref: `COINS-${spread.coins} (${walletId}) · ${spread.id}`,
            payment_status: "verified",
            cards_drawn: cards,
            synthesis: fullText,
            action_steps: [],
          });

          if (insertError) {
            const fallback = await supabase.from("tarot_readings").insert({
              user_id: authedUser.id,
              reading_code: generateReadingCode(),
              seeker_name: body.seekerName?.trim() || "Seeker",
              category: categoryForTopic(spread.topic),
              question,
              amount_mmk: spread.amountMmk,
              payment_method: "KBZPay",
              transaction_ref: `COINS-${spread.coins} (${walletId}) · ${spread.id}`,
              payment_status: "verified",
              cards_drawn: cards,
              synthesis: fullText,
              action_steps: [],
            });
            if (fallback.error) {
              console.error("reading insert failed", insertError.message, fallback.error.message);
            }
          }

          finished = true;
          controller.close();
        } catch (error) {
          await refundOnce();
          controller.error(error);
        }
      },
      cancel() {
        reader.cancel().catch(() => undefined);
        if (!finished) {
          void refundOnce();
        }
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/plain; charset=UTF-8",
        "Cache-Control": "no-store",
        "X-Coin-Balance": String(spentBalance),
        "X-Coin-Cost": String(spread.coins),
      },
    });
  } catch (error) {
    return NextResponse.json(
      { message: error instanceof Error ? error.message : "Server error" },
      { status: 500 }
    );
  }
}
