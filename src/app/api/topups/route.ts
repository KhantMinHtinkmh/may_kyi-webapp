import { NextResponse } from "next/server";
import { notifyAdminOfTopup } from "@/lib/payment-notify";
import { COIN_TOPUP_PACKS } from "@/lib/spreads";
import {
  createServiceClient,
  createUserClient,
  receiptObjectPath,
  supabase,
  type CoinTopupRecord,
  type PaymentMethod,
} from "@/lib/supabase";

const PAYMENT_METHODS: PaymentMethod[] = ["KBZPay", "AYA Pay"];

function generateTopupCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) suffix += chars[Math.floor(Math.random() * chars.length)];
  return `TU-${suffix}`;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      walletId?: string;
      userName?: string;
      coins?: number;
      paymentMethod?: string;
      transactionRef?: string;
      receiptPath?: string;
    };

    const walletId = body.walletId?.trim().toUpperCase() ?? "";
    const userName = body.userName?.trim() ?? "";
    const transactionRef = body.transactionRef?.trim() || null;
    const receiptPath = body.receiptPath ? receiptObjectPath(body.receiptPath) : null;
    const pack = COIN_TOPUP_PACKS.find((item) => item.coins === body.coins);
    const paymentMethod = PAYMENT_METHODS.find((item) => item === body.paymentMethod);

    if (!walletId || !userName) {
      return NextResponse.json({ error: "Name and wallet are required." }, { status: 400 });
    }
    if (!pack || !paymentMethod) {
      return NextResponse.json({ error: "Choose a valid top-up pack and wallet." }, { status: 400 });
    }
    if ((transactionRef?.length ?? 0) < 4 && !receiptPath) {
      return NextResponse.json({ error: "Enter the last 6 digits or upload a receipt." }, { status: 400 });
    }
    if (body.receiptPath && !receiptPath) {
      return NextResponse.json({ error: "Receipt not found." }, { status: 400 });
    }

    const { data: wallet } = await supabase
      .from("coin_wallets")
      .select("wallet_id, user_id")
      .eq("wallet_id", walletId)
      .maybeSingle();
    if (!wallet) {
      return NextResponse.json({ error: "Wallet not found." }, { status: 404 });
    }

    if (wallet.user_id) {
      const authHeader = request.headers.get("authorization") ?? "";
      const accessToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
      if (!accessToken) {
        return NextResponse.json({ error: "Sign in to top up this wallet." }, { status: 401 });
      }
      const userClient = createUserClient(accessToken);
      const { data: authData, error: authError } = await userClient.auth.getUser();
      if (authError || !authData.user || authData.user.id !== wallet.user_id) {
        return NextResponse.json({ error: "This wallet is not linked to the signed-in account." }, { status: 403 });
      }
    }

    const service = createServiceClient();
    const writer = service ?? supabase;
    const { data: created, error } = await writer
      .from("coin_topups")
      .insert({
        topup_code: generateTopupCode(),
        wallet_id: walletId,
        user_name: userName,
        coins: pack.coins,
        amount_mmk: pack.amountMmk,
        payment_method: paymentMethod,
        transaction_ref: transactionRef,
        receipt_url: receiptPath,
        status: "pending_verification",
      })
      .select("*")
      .single();

    if (error || !created) {
      return NextResponse.json({ error: error?.message || "Could not save the top-up." }, { status: 500 });
    }

    await notifyAdminOfTopup(created as CoinTopupRecord).catch(() => undefined);
    return NextResponse.json({ topup: created });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Top-up failed." },
      { status: 500 }
    );
  }
}
