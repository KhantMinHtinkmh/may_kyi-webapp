"use client";

import { useState } from "react";
import type { PaymentMethod } from "@/lib/supabase";

export const ACTIVE_PAYMENT_METHODS: PaymentMethod[] = ["KBZPay", "AYA Pay"];

export const PAYMENT_ACCOUNTS: Record<
  "KBZPay" | "AYA Pay",
  { name: string; accountName: string; phone: string; note: string }
> = {
  KBZPay: {
    name: "KBZPay",
    accountName: "Khant Min Htin",
    phone: "09-444-988-888",
    note: "Transfer to KBZPay (Khant Min Htin · 09444988888), then enter the last 6 digits or upload the slip.",
  },
  "AYA Pay": {
    name: "AYA Pay",
    accountName: "Khant Min Htin",
    phone: "09-666-988-888",
    note: "Transfer to AYA Pay (Khant Min Htin · 09666988888), then enter the reference and upload the slip.",
  },
};

export function PaymentPanel({
  method,
  onMethod,
  transactionRef,
  onRef,
  file,
  onFile,
}: {
  method: PaymentMethod;
  onMethod: (method: PaymentMethod) => void;
  transactionRef: string;
  onRef: (value: string) => void;
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  const [copied, setCopied] = useState(false);
  const account = PAYMENT_ACCOUNTS[method === "AYA Pay" ? "AYA Pay" : "KBZPay"];

  return (
    <div>
      <div className="pay-accounts">
        {ACTIVE_PAYMENT_METHODS.map((item) => (
          <button
            key={item}
            type="button"
            className={`pack ${method === item ? "active" : ""}`}
            style={{ color: "var(--text)" }}
            onClick={() => onMethod(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="panel" style={{ marginTop: 12 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
          <div>
            <div className="step-my">{account.accountName}</div>
            <strong style={{ color: "var(--gold)" }}>{account.phone}</strong>
          </div>
          <button
            type="button"
            className="ghost-btn"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(account.phone.replace(/-/g, ""));
                setCopied(true);
                setTimeout(() => setCopied(false), 1600);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="step-my" style={{ marginTop: 8 }}>{account.note}</p>
      </div>
      <label className="field">
        Transaction ref (last 6 digits)
        <input value={transactionRef} onChange={(e) => onRef(e.target.value)} placeholder="482910" />
      </label>
      <label className="field">
        Receipt image (optional, 5MB)
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          style={{
            color: "var(--text)",
            background: "rgba(0,0,0,0.28)",
            colorScheme: "dark",
          }}
          onChange={(e) => {
            const next = e.target.files?.[0] ?? null;
            if (next && next.size > 5 * 1024 * 1024) {
              e.target.value = "";
              onFile(null);
              alert("Please choose an image smaller than 5MB.");
              return;
            }
            onFile(next);
          }}
        />
        {file ? <span style={{ color: "var(--text)" }}>{file.name}</span> : null}
      </label>
    </div>
  );
}
