"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase, type CoinTopupRecord, type TarotReadingRecord } from "@/lib/supabase";

export default function AdminPage() {
  const [checking, setChecking] = useState(true);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [topups, setTopups] = useState<CoinTopupRecord[]>([]);
  const [readings, setReadings] = useState<TarotReadingRecord[]>([]);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    const [{ data: topupData }, { data: readingData }] = await Promise.all([
      supabase.from("coin_topups").select("*").order("created_at", { ascending: false }),
      supabase.from("tarot_readings").select("*").order("created_at", { ascending: false }),
    ]);
    if (topupData) setTopups(topupData as CoinTopupRecord[]);
    if (readingData) setReadings(readingData as TarotReadingRecord[]);
  }, []);

  const verifyAdmin = useCallback(async () => {
    setChecking(true);
    const { data } = await supabase.auth.getUser();
    if (!data.user) {
      setAdminEmail(null);
      setChecking(false);
      return;
    }
    const { data: profile } = await supabase
      .from("tarot_profiles")
      .select("role, email")
      .eq("id", data.user.id)
      .maybeSingle();
    setAdminEmail(profile?.role === "admin" ? profile.email || data.user.email || "Admin" : null);
    setChecking(false);
  }, []);

  useEffect(() => {
    verifyAdmin();
  }, [verifyAdmin]);

  useEffect(() => {
    if (adminEmail) fetchAll();
  }, [adminEmail, fetchAll]);

  const pending = useMemo(() => topups.filter((item) => item.status === "pending_verification").length, [topups]);

  if (checking) {
    return (
      <div className="auth-shell">
        <div className="panel">Checking admin access...</div>
      </div>
    );
  }

  if (!adminEmail) {
    return (
      <div className="auth-shell">
        <form
          className="panel auth-card"
          onSubmit={async (event) => {
            event.preventDefault();
            setAuthError(null);
            const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
            if (error || !data.user) {
              setAuthError("Admin email or password is incorrect.");
              return;
            }
            const { data: profile } = await supabase
              .from("tarot_profiles")
              .select("role, email")
              .eq("id", data.user.id)
              .maybeSingle();
            if (profile?.role !== "admin") {
              await supabase.auth.signOut();
              setAuthError("This account is not an admin.");
              return;
            }
            setAdminEmail(profile.email || data.user.email || "Admin");
          }}
        >
          <Link href="/" className="step-my">
            ← Back
          </Link>
          <h1 style={{ marginTop: 12 }}>Admin</h1>
          <p className="step-my">စီမံခန့်ခွဲမှု · approve coin top-ups</p>
          <label className="field">
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            Password
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {authError ? <div className="error-box">{authError}</div> : null}
          <button className="solid-btn" style={{ width: "100%", marginTop: 16 }}>
            Sign in
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="page">
      <div className="topbar">
        <div>
          <Link href="/" className="step-my">
            ← Tarot Reading
          </Link>
          <h1 style={{ fontFamily: "Cinzel, serif", color: "var(--gold)", marginTop: 8 }}>Admin</h1>
          <p className="step-my">{adminEmail}</p>
        </div>
        <button
          type="button"
          className="ghost-btn"
          onClick={async () => {
            await supabase.auth.signOut();
            setAdminEmail(null);
          }}
        >
          Sign out
        </button>
      </div>
      <div className="panel" style={{ marginBottom: 16 }}>
        Pending top-ups: <strong style={{ color: "var(--gold)" }}>{pending}</strong> · Readings stored: {readings.length}
      </div>
      {actionError ? <div className="error-box" style={{ marginBottom: 16 }}>{actionError}</div> : null}
      <div className="admin-grid">
        {topups.map((topup) => (
          <div key={topup.id} className="panel admin-card">
            <div>
              <strong>{topup.topup_code}</strong> · {topup.wallet_id}
              <div className="step-my">
                {topup.user_name} · +{topup.coins} coins · {topup.amount_mmk.toLocaleString()} MMK · {topup.payment_method}
              </div>
              <div className="step-my">
                {topup.status} {topup.transaction_ref ? `· ${topup.transaction_ref}` : ""}
              </div>
              {topup.receipt_url ? (
                <button
                  type="button"
                  className="ghost-btn"
                  onClick={async () => {
                    const { data: sessionData } = await supabase.auth.getSession();
                    const response = await fetch("/api/admin/receipt", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        Authorization: `Bearer ${sessionData.session?.access_token ?? ""}`,
                      },
                      body: JSON.stringify({ receiptUrl: topup.receipt_url }),
                    });
                    const payload = (await response.json().catch(() => null)) as { url?: string; error?: string } | null;
                    if (!response.ok || !payload?.url) {
                      setActionError(payload?.error || "Could not open this receipt.");
                      return;
                    }
                    window.open(payload.url, "_blank", "noopener,noreferrer");
                  }}
                >
                  View receipt
                </button>
              ) : null}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              {topup.status === "pending_verification" ? (
                <button
                  type="button"
                  className="solid-btn"
                  disabled={savingId === topup.id}
                  onClick={async () => {
                    setSavingId(topup.id);
                    setActionError(null);
                    const { error } = await supabase.rpc("approve_coin_topup", { p_topup_id: topup.id });
                    if (error) setActionError(error.message || "Could not approve this top-up.");
                    await fetchAll();
                    setSavingId(null);
                  }}
                >
                  Approve
                </button>
              ) : null}
              {topup.status === "pending_verification" ? (
                <button
                  type="button"
                  className="ghost-btn"
                  disabled={savingId === topup.id}
                  onClick={async () => {
                    setSavingId(topup.id);
                    setActionError(null);
                    const { data, error } = await supabase
                      .from("coin_topups")
                      .update({ status: "rejected", updated_at: new Date().toISOString() })
                      .eq("id", topup.id)
                      .eq("status", "pending_verification")
                      .select("id")
                      .maybeSingle();
                    if (error || !data) setActionError(error?.message || "Could not reject this top-up.");
                    await fetchAll();
                    setSavingId(null);
                  }}
                >
                  Reject
                </button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
