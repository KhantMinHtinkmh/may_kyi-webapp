import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://ajnzkntxudnzvpnbvruw.supabase.co";
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "sb_publishable_wHvcMf00j794i8R6_M-rqg_rds7GVM9";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase = createClient(
  supabaseUrl || "https://placeholder.supabase.co",
  supabaseAnonKey || "placeholder-key"
);

export function createUserClient(accessToken: string): SupabaseClient {
  return createClient(
    supabaseUrl || "https://placeholder.supabase.co",
    supabaseAnonKey || "placeholder-key",
    {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    }
  );
}

export function createServiceClient(): SupabaseClient | null {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!serviceKey) return null;
  return createClient(supabaseUrl || "https://placeholder.supabase.co", serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function receiptObjectPath(receiptUrl: string): string | null {
  const marker = "/tarot-receipts/";
  const index = receiptUrl.indexOf(marker);
  if (index >= 0) {
    const path = decodeURIComponent(receiptUrl.slice(index + marker.length).split("?")[0] || "");
    if (!path || path.includes("..") || path.includes("/")) return null;
    return path;
  }
  if (!receiptUrl.includes("://") && receiptUrl.trim() && !receiptUrl.includes("..") && !receiptUrl.includes("/")) {
    return receiptUrl.trim();
  }
  return null;
}

export type ReadingCategory = "love" | "education" | "business";
export type PaymentMethod = "KBZPay" | "WavePay" | "AYA Pay";
export type PaymentStatus = "pending_verification" | "verified" | "rejected";
export type TopupStatus = "pending_verification" | "approved" | "rejected";

export interface CoinWalletRecord {
  wallet_id: string;
  display_name: string;
  balance: number;
  created_at: string;
  updated_at: string;
}

export interface CoinTopupRecord {
  id: string;
  topup_code: string;
  wallet_id: string;
  user_name: string;
  contact_info: string | null;
  coins: number;
  amount_mmk: number;
  payment_method: PaymentMethod;
  transaction_ref: string | null;
  receipt_url: string | null;
  status: TopupStatus;
  created_at: string;
  updated_at: string;
}

export interface DrawnCardRecord {
  id: number;
  name: string;
  upright: boolean;
  position: string;
  hint?: string;
  image?: string;
}

export interface TarotProfileRecord {
  id: string;
  email: string;
  full_name: string | null;
  role: "user" | "admin";
  created_at: string;
}

export interface TarotReadingRecord {
  id: string;
  user_id?: string | null;
  reading_code: string;
  seeker_name: string;
  birth_date: string | null;
  zodiac_sign: string | null;
  contact_info: string | null;
  category: ReadingCategory;
  question: string;
  amount_mmk: number;
  payment_method: PaymentMethod;
  transaction_ref: string | null;
  receipt_url: string | null;
  payment_status: PaymentStatus;
  cards_drawn: DrawnCardRecord[];
  synthesis: string;
  action_steps: string[];
  followup_question?: string | null;
  followup_answer?: string | null;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}
