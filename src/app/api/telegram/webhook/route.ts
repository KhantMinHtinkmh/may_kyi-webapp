import { NextResponse } from "next/server";
import { supabase, type CoinTopupRecord, type TarotReadingRecord } from "@/lib/supabase";
import {
  buildTopupVerifyKeyboard,
  buildVerifyKeyboard,
  formatPaymentMessage,
  formatTopupMessage,
  saveAdminChatId,
  telegramApi,
} from "@/lib/telegram";

interface TelegramUpdate {
  message?: {
    chat: { id: number };
    text?: string;
  };
  callback_query?: {
    id: string;
    data?: string;
    message?: {
      chat: { id: number };
      message_id: number;
      caption?: string;
      text?: string;
    };
  };
}

export async function POST(request: Request) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (expectedSecret) {
    const incomingSecret = request.headers.get("x-telegram-bot-api-secret-token");
    if (incomingSecret !== expectedSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  let update: TelegramUpdate;
  try {
    update = (await request.json()) as TelegramUpdate;
  } catch {
    return NextResponse.json({ ok: true });
  }

  if (update.message?.text) {
    const chatId = String(update.message.chat.id);
    const text = update.message.text.trim();

    if (text.startsWith("/start")) {
      await saveAdminChatId(chatId);
      await telegramApi("sendMessage", {
        chat_id: chatId,
        parse_mode: "HTML",
        text:
          `<b>May Kyi admin bot is linked.</b>\n\n` +
          `Chat ID: <code>${chatId}</code>\n\n` +
          `New coin top-ups arrive here with the receipt. Tap Approve to credit the wallet.\n` +
          `Send <code>/pending</code> to list waiting payments.`,
      });
      return NextResponse.json({ ok: true });
    }

    if (text.startsWith("/pending")) {
      const [{ data: topupData }, { data: readingData }] = await Promise.all([
        supabase
          .from("coin_topups")
          .select("*")
          .eq("status", "pending_verification")
          .order("created_at", { ascending: false })
          .limit(5),
        supabase
          .from("tarot_readings")
          .select("*")
          .eq("payment_status", "pending_verification")
          .order("created_at", { ascending: false })
          .limit(5),
      ]);

      const topups = (topupData as CoinTopupRecord[] | null) ?? [];
      const readings = (readingData as TarotReadingRecord[] | null) ?? [];

      if (topups.length === 0 && readings.length === 0) {
        await telegramApi("sendMessage", {
          chat_id: chatId,
          text: "No payments are waiting for review.",
        });
      } else {
        for (const topup of topups) {
          await telegramApi("sendMessage", {
            chat_id: chatId,
            text: formatTopupMessage(topup),
            parse_mode: "HTML",
            reply_markup: buildTopupVerifyKeyboard(topup.id, topup.coins),
          });
        }
        for (const reading of readings) {
          await telegramApi("sendMessage", {
            chat_id: chatId,
            text: formatPaymentMessage(reading),
            parse_mode: "HTML",
            reply_markup: buildVerifyKeyboard(reading.id),
          });
        }
      }
      return NextResponse.json({ ok: true });
    }
  }

  if (update.callback_query?.data) {
    const cq = update.callback_query;
    const [action, entityId] = (cq.data ?? "").split(":");

    if ((action === "approve_topup" || action === "reject_topup") && entityId) {
      let statusBanner = "";
      let toastText = "";

      if (action === "approve_topup") {
        const { data: pendingTopup } = await supabase
          .from("coin_topups")
          .select("status")
          .eq("id", entityId)
          .maybeSingle();
        if (!pendingTopup || pendingTopup.status !== "pending_verification") {
          await telegramApi("answerCallbackQuery", {
            callback_query_id: cq.id,
            text: pendingTopup ? "This top-up is no longer pending." : "Top-up not found.",
            show_alert: true,
          });
          return NextResponse.json({ ok: true });
        }

        const { data, error } = await supabase.rpc("approve_coin_topup", { p_topup_id: entityId });
        const row = Array.isArray(data) ? data[0] : data;
        if (error || !row) {
          await telegramApi("answerCallbackQuery", {
            callback_query_id: cq.id,
            text: error?.message ? `Error: ${error.message}` : "Top-up not found.",
            show_alert: true,
          });
          return NextResponse.json({ ok: true });
        }

        statusBanner =
          `\n\nApproved (+${row.coins} coins)\n${row.wallet_id} · new balance: ${row.new_balance}`;
        toastText = `+${row.coins} coins added. Balance: ${row.new_balance}`;
      } else {
        const { data, error } = await supabase
          .from("coin_topups")
          .update({ status: "rejected", updated_at: new Date().toISOString() })
          .eq("id", entityId)
          .eq("status", "pending_verification")
          .select("topup_code, user_name")
          .maybeSingle();

        if (error || !data) {
          await telegramApi("answerCallbackQuery", {
            callback_query_id: cq.id,
            text: "Top-up not found.",
            show_alert: true,
          });
          return NextResponse.json({ ok: true });
        }

        statusBanner = `\n\nRejected — ${data.user_name} (${data.topup_code})`;
        toastText = "Top-up rejected.";
      }

      await telegramApi("answerCallbackQuery", { callback_query_id: cq.id, text: toastText });

      if (cq.message) {
        const chatId = cq.message.chat.id;
        const messageId = cq.message.message_id;
        if (cq.message.caption !== undefined) {
          await telegramApi("editMessageCaption", {
            chat_id: chatId,
            message_id: messageId,
            caption: `${cq.message.caption}${statusBanner}`,
            parse_mode: "HTML",
            reply_markup: { inline_keyboard: [] },
          });
        } else if (cq.message.text !== undefined) {
          await telegramApi("editMessageText", {
            chat_id: chatId,
            message_id: messageId,
            text: `${cq.message.text}${statusBanner}`,
            parse_mode: "HTML",
            reply_markup: { inline_keyboard: [] },
          });
        }
      }
      return NextResponse.json({ ok: true });
    }

    if ((action === "approve" || action === "reject") && entityId) {
      const nextStatus = action === "approve" ? "verified" : "rejected";
      const { data, error } = await supabase
        .from("tarot_readings")
        .update({ payment_status: nextStatus })
        .eq("id", entityId)
        .select("reading_code, seeker_name")
        .maybeSingle();

      if (error || !data) {
        await telegramApi("answerCallbackQuery", {
          callback_query_id: cq.id,
          text: "Reading not found.",
          show_alert: true,
        });
        return NextResponse.json({ ok: true });
      }

      await telegramApi("answerCallbackQuery", {
        callback_query_id: cq.id,
        text: action === "approve" ? "Payment approved." : "Payment rejected.",
      });

      if (cq.message) {
        const banner =
          action === "approve"
            ? `\n\nApproved — ${data.seeker_name} (${data.reading_code})`
            : `\n\nRejected — ${data.seeker_name} (${data.reading_code})`;
        if (cq.message.caption !== undefined) {
          await telegramApi("editMessageCaption", {
            chat_id: cq.message.chat.id,
            message_id: cq.message.message_id,
            caption: `${cq.message.caption}${banner}`,
            parse_mode: "HTML",
            reply_markup: { inline_keyboard: [] },
          });
        } else if (cq.message.text !== undefined) {
          await telegramApi("editMessageText", {
            chat_id: cq.message.chat.id,
            message_id: cq.message.message_id,
            text: `${cq.message.text}${banner}`,
            parse_mode: "HTML",
            reply_markup: { inline_keyboard: [] },
          });
        }
      }
    }
  }

  return NextResponse.json({ ok: true });
}
