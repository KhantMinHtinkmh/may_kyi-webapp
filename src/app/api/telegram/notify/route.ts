import { NextResponse } from "next/server";
import { notifyAdminOfTopup } from "@/lib/payment-notify";
import {
  createServiceClient,
  createUserClient,
  type CoinTopupRecord,
  type TarotReadingRecord,
} from "@/lib/supabase";
import {
  buildVerifyKeyboard,
  formatPaymentMessage,
  getAdminChatId,
  isTelegramConfigured,
  telegramApi,
} from "@/lib/telegram";

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get("authorization") ?? "";
    const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
    if (!accessToken) {
      return NextResponse.json({ error: "Sign in to send a payment notice." }, { status: 401 });
    }

    const userClient = createUserClient(accessToken);
    const { data: authData, error: authError } = await userClient.auth.getUser();
    if (authError || !authData.user) {
      return NextResponse.json({ error: "Sign in to send a payment notice." }, { status: 401 });
    }

    const body = (await request.json()) as { readingId?: string; topupId?: string };
    if (!body.readingId && !body.topupId) {
      return NextResponse.json({ error: "readingId or topupId is required" }, { status: 400 });
    }

    const service = createServiceClient();
    if (!service) {
      return NextResponse.json({ sent: false, reason: "payment_review_not_configured" });
    }

    if (body.topupId) {
      const { data, error } = await service.from("coin_topups").select("*").eq("id", body.topupId).maybeSingle();
      if (error || !data) {
        return NextResponse.json({ error: "Top-up not found" }, { status: 404 });
      }

      const topup = data as CoinTopupRecord;
      const { data: wallet } = await service
        .from("coin_wallets")
        .select("user_id")
        .eq("wallet_id", topup.wallet_id)
        .maybeSingle();
      if (!wallet?.user_id || wallet.user_id !== authData.user.id) {
        return NextResponse.json({ error: "This top-up is not linked to the signed-in account." }, { status: 403 });
      }
      if (topup.status !== "pending_verification") {
        return NextResponse.json({ sent: false, reason: "topup_not_pending" });
      }

      const result = await notifyAdminOfTopup(topup);
      return NextResponse.json(result);
    }

    if (!isTelegramConfigured()) {
      return NextResponse.json({ sent: false, reason: "bot_not_configured" });
    }

    const adminChatId = await getAdminChatId();
    if (!adminChatId) {
      return NextResponse.json({ sent: false, reason: "admin_not_linked_yet" });
    }

    const { data, error } = await service
      .from("tarot_readings")
      .select("*")
      .eq("id", body.readingId)
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json({ error: "Reading not found" }, { status: 404 });
    }

    const reading = data as TarotReadingRecord;
    if (reading.user_id !== authData.user.id) {
      return NextResponse.json({ error: "This reading is not linked to the signed-in account." }, { status: 403 });
    }

    const msgRes = await telegramApi("sendMessage", {
      chat_id: adminChatId,
      text: formatPaymentMessage(reading),
      parse_mode: "HTML",
      reply_markup: buildVerifyKeyboard(reading.id),
    });

    return NextResponse.json({ sent: msgRes.ok, description: msgRes.description });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to notify Telegram" },
      { status: 500 }
    );
  }
}
