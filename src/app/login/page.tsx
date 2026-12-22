"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError("Enter your email and password.");
      return;
    }
    if (mode === "signup" && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setLoading(true);
    try {
      if (mode === "signup") {
        const { data: fnData, error: fnError } = await supabase.functions.invoke("signup-user", {
          body: {
            email: trimmedEmail,
            password,
            fullName: fullName.trim() || trimmedEmail.split("@")[0],
          },
        });
        if (fnData?.error) throw new Error(String(fnData.error));
        if (fnError) {
          let message = fnError.message || "Could not create the account.";
          const context = "context" in fnError ? fnError.context : null;
          if (context && typeof context === "object" && "json" in context && typeof context.json === "function") {
            try {
              const payload = (await context.json()) as { error?: unknown };
              if (payload?.error) message = String(payload.error);
            } catch {
              // Keep the original function error when the body is not JSON.
            }
          }
          throw new Error(message);
        }
        const { error: autoSignInError } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (autoSignInError) {
          setNotice("Account created. You can sign in now.");
          setMode("signin");
          return;
        }
        router.push("/");
        router.refresh();
        return;
      }

      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (signInError) throw new Error("Email or password is incorrect.");
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="panel auth-card">
        <Link href="/" className="step-my">
          ← Back to the cards
        </Link>
        <h1 style={{ marginTop: 12 }}>{mode === "signin" ? "Sign in" : "Create account"}</h1>
        <p className="step-my">
          {mode === "signin" ? "အကောင့်ဝင်ရန်" : "အကောင့်အသစ် ဖွင့်ရန်"} · coins stay with this wallet
        </p>
        {mode === "signup" ? (
          <p className="notice" style={{ marginTop: 10 }}>New accounts get 30 free coins. / အကောင့်အသစ်အတွက် ဒင်္ဂါး ၃၀ အခမဲ့</p>
        ) : null}
        <div className="mode-switch">
          <button type="button" className={`topic-btn ${mode === "signin" ? "active" : ""}`} onClick={() => setMode("signin")}>
            Sign in
          </button>
          <button type="button" className={`topic-btn ${mode === "signup" ? "active" : ""}`} onClick={() => setMode("signup")}>
            Sign up
          </button>
        </div>
        <form onSubmit={handleSubmit}>
          {mode === "signup" ? (
            <label className="field">
              Name
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} />
            </label>
          ) : null}
          <label className="field">
            Email
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="field">
            Password
            <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error ? <div className="error-box">{error}</div> : null}
          {notice ? <div className="notice">{notice}</div> : null}
          <button type="submit" className="solid-btn" disabled={loading} style={{ width: "100%", marginTop: 16 }}>
            {loading ? "Please wait..." : mode === "signin" ? "Sign in" : "Create account"}
          </button>
        </form>
      </div>
    </div>
  );
}
