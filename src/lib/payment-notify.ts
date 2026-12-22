import {
  createServiceClient,
  receiptObjectPath,
  type CoinTopupRecord,
} from "./supabase";
import {
  buildTopupVerifyKeyboard,
  formatTopupMessage,
  getAdminChatId,
  isTelegramConfigured,
  telegramApi,
} from "./telegram";

async function signedReceiptUrl(receiptUrl: string | null): Promise<string | null> {
  if (!receiptUrl) return null;
  const path = receiptObjectPath(receiptUrl);
  const service = createServiceClient();
  if (!path || !service) return null;
  const { data, error } = await service.storage.from("tarot-receipts").createSignedUrl(path, 60 * 30);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function notifyAdminOfTopup(topup: CoinTopupRecord): Promise<{ sent: boolean; reason?: string }> {
  if (!isTelegramConfigured()) return { sent: false, reason: "bot_not_configured" };

  const adminChatId = await getAdminChatId();
  if (!adminChatId) return { sent: false, reason: "admin_not_linked_yet" };

  const messageText = formatTopupMessage(topup);
  const reply_markup = buildTopupVerifyKeyboard(topup.id, topup.coins);
  const receiptUrl = await signedReceiptUrl(topup.receipt_url);
  const safeReceipt = receiptUrl
    ? receiptUrl.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    : null;

  if (receiptUrl) {
    const photoRes = await telegramApi("sendPhoto", {
      chat_id: adminChatId,
      photo: receiptUrl,
      caption: messageText,
      parse_mode: "HTML",
      reply_markup,
    });
    if (photoRes.ok) return { sent: true };
  }

  const msgRes = await telegramApi("sendMessage", {
    chat_id: adminChatId,
    text: safeReceipt ? `${messageText}\n\nReceipt: ${safeReceipt}` : messageText,
    parse_mode: "HTML",
    reply_markup,
  });

  return { sent: msgRes.ok, reason: msgRes.description };
}
