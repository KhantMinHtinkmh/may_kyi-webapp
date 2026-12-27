"use client";

import Link from "next/link";
import { marked } from "marked";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PaymentPanel } from "@/components/PaymentPanel";
import { CARD_BY_ID, shuffleDeck, TAROT_DECK } from "@/lib/deck";
import {
  COIN_TOPUP_PACKS,
  generateWalletId,
  myanmarDigits,
  SPREADS,
  TOPICS,
  type LayoutId,
  type SpreadDefinition,
  type TopicId,
} from "@/lib/spreads";
import { supabase, type CoinTopupRecord, type PaymentMethod } from "@/lib/supabase";

marked.setOptions({ gfm: true, breaks: true });

function escapeAttr(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeHref(href?: string | null): string {
  if (!href) return "";
  const trimmed = href.trim();
  if (/^(https?:|mailto:)/i.test(trimmed)) return trimmed;
  if (trimmed.startsWith("#") || trimmed.startsWith("/")) return trimmed;
  return "";
}

marked.use({
  renderer: {
    html() {
      return "";
    },
    link({ href, title, tokens }) {
      const label = this.parser.parseInline(tokens);
      const safe = safeHref(href);
      if (!safe) return label;
      const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
      return `<a href="${escapeAttr(safe)}"${titleAttr} rel="noopener noreferrer">${label}</a>`;
    },
    image({ href, title, text }) {
      const safe = safeHref(href);
      if (!safe) return escapeAttr(text || "");
      const titleAttr = title ? ` title="${escapeAttr(title)}"` : "";
      return `<img src="${escapeAttr(safe)}" alt="${escapeAttr(text || "")}"${titleAttr} />`;
    },
  },
});

function renderReadingHtml(markdown: string): string {
  return marked.parse(markdown, { async: false }) as string;
}

const WALLET_STORAGE_KEY = "maykyi_wallet_id";

interface FanCard {
  id: number;
  reversed: boolean;
}

interface Pick {
  id: number;
  name: string;
  image: string;
  reversed: boolean;
}

function MiniLayout({ spread }: { spread: SpreadDefinition }) {
  const maxX = Math.max(...spread.positions.map((p) => p.x));
  const maxY = Math.max(...spread.positions.map((p) => p.y));
  return (
    <div className="mini-layout" aria-hidden="true">
      {spread.positions.map((position, index) => (
        <span
          key={`${spread.id}-${index}`}
          style={{
            left: `${((position.x - 1) / Math.max(maxX - 1, 1)) * 48}px`,
            top: `${((position.y - 1) / Math.max(maxY - 1, 1)) * 32}px`,
            transform: position.cross ? "rotate(90deg)" : undefined,
          }}
        />
      ))}
    </div>
  );
}

export function TarotReader() {
  const [topic, setTopic] = useState<TopicId>("general");
  const [spread, setSpread] = useState<SpreadDefinition | null>(null);
  const [question, setQuestion] = useState("");
  const [questionInvalid, setQuestionInvalid] = useState(false);
  const [allowReversed, setAllowReversed] = useState(true);
  const [fan, setFan] = useState<FanCard[]>([]);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [reading, setReading] = useState("");
  const [readingHtml, setReadingHtml] = useState("");
  const [consulting, setConsulting] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const [copyStatus, setCopyStatus] = useState("");
  const [user, setUser] = useState<{ id: string; name: string } | null>(null);
  const [walletId, setWalletId] = useState("");
  const [balance, setBalance] = useState(0);
  const [topups, setTopups] = useState<CoinTopupRecord[]>([]);
  const [topupOpen, setTopupOpen] = useState(false);
  const [packCoins, setPackCoins] = useState<5 | 10 | 20 | 50>(10);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("KBZPay");
  const [topupName, setTopupName] = useState("");
  const [topupRef, setTopupRef] = useState("");
  const [topupFile, setTopupFile] = useState<File | null>(null);
  const [topupError, setTopupError] = useState<string | null>(null);
  const [topupNotice, setTopupNotice] = useState<string | null>(null);
  const [topupBusy, setTopupBusy] = useState(false);
  const [welcomeNotice, setWelcomeNotice] = useState<string | null>(null);
  const [narrow, setNarrow] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const readingLock = useRef(false);
  const readingSeq = useRef(0);
  const deckRef = useRef<HTMLDivElement | null>(null);
  const drag = useRef({ startX: 0, scroll: 0, moved: false, active: false });
  const questionRef = useRef<HTMLTextAreaElement | null>(null);

  const visibleSpreads = useMemo(() => SPREADS.filter((item) => item.topic === topic), [topic]);
  const pendingTopup = topups.some((item) => item.status === "pending_verification");
  const drawComplete = Boolean(spread && picks.length === spread.positions.length);

  const syncWallet = useCallback(async (id: string) => {
    if (!id) return;
    const { data: wallet } = await supabase.from("coin_wallets").select("*").eq("wallet_id", id).maybeSingle();
    if (wallet) {
      setBalance(Number(wallet.balance ?? 0));
    } else {
      await supabase.from("coin_wallets").insert({ wallet_id: id, display_name: "", balance: 0 });
      setBalance(0);
    }
    const { data: topupRows } = await supabase
      .from("coin_topups")
      .select("*")
      .eq("wallet_id", id)
      .order("created_at", { ascending: false })
      .limit(8);
    if (topupRows) setTopups(topupRows as CoinTopupRecord[]);
  }, []);

  useEffect(() => {
    const update = () => setNarrow(window.innerWidth < 720);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  useEffect(() => {
    let saved = "";
    try {
      saved = window.localStorage.getItem(WALLET_STORAGE_KEY) || "";
      if (!saved) {
        saved = generateWalletId();
        window.localStorage.setItem(WALLET_STORAGE_KEY, saved);
      }
    } catch {
      saved = generateWalletId();
    }
    setWalletId(saved);
    syncWallet(saved);
  }, [syncWallet]);

  useEffect(() => {
    const syncUser = async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) {
        setUser(null);
        return;
      }
      const name =
        (data.user.user_metadata?.full_name as string | undefined) ||
        data.user.email?.split("@")[0] ||
        "Seeker";
      setUser({ id: data.user.id, name });
      setTopupName((prev) => prev || name);
      const fallbackId = window.localStorage.getItem(WALLET_STORAGE_KEY);
      const { data: synced } = await supabase.rpc("sync_user_coin_wallet", {
        p_user_id: data.user.id,
        p_fallback_wallet_id: fallbackId,
      });
      const row = Array.isArray(synced) ? synced[0] : synced;
      if (row?.wallet_id) {
        window.localStorage.setItem(WALLET_STORAGE_KEY, row.wallet_id);
        setWalletId(row.wallet_id);
        setBalance(Number(row.balance ?? 0));
      }
      if (row?.bonus_granted) {
        setWelcomeNotice("30 free coins were added to your wallet. / ဒင်္ဂါး ၃၀ အခမဲ့ ထည့်ပြီးပါပြီ။");
      }
    };
    syncUser();
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      syncUser();
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!walletId || !pendingTopup) return;
    const timer = setInterval(() => syncWallet(walletId), 4000);
    return () => clearInterval(timer);
  }, [walletId, pendingTopup, syncWallet]);

  const deal = useCallback(
    (nextSpread: SpreadDefinition) => {
      abortRef.current?.abort();
      abortRef.current = null;
      readingSeq.current += 1;
      readingLock.current = false;
      const order = shuffleDeck();
      setFan(
        order.map((id) => ({
          id,
          reversed: allowReversed ? Math.random() < 0.5 : false,
        }))
      );
      setPicks([]);
      setReading("");
      setReadingHtml("");
      setReadError(null);
      setConsulting(false);
      setCopyStatus("");
      setSpread(nextSpread);
      requestAnimationFrame(() => questionRef.current?.focus());
    },
    [allowReversed]
  );

  const chooseSpread = (next: SpreadDefinition) => {
    if (spread?.id === next.id) return;
    deal(next);
  };

  const startReading = async (nextPicks: Pick[], activeSpread: SpreadDefinition) => {
    if (!question.trim()) {
      setQuestionInvalid(true);
      return;
    }
    if (!user) {
      setReadError("Sign in to spend coins on a reading. / ဟောစာတမ်းအတွက် ဒင်္ဂါးသုံးရန် အကောင့်ဝင်ပါ။");
      return;
    }
    if (balance < activeSpread.coins) {
      setReadError(`This spread needs ${activeSpread.coins} coins.`);
      setTopupOpen(true);
      return;
    }
    if (readingLock.current) return;
    readingLock.current = true;
    const seq = readingSeq.current + 1;
    readingSeq.current = seq;

    abortRef.current?.abort();
    setConsulting(true);
    setReadError(null);
    setReading("");
    setReadingHtml("");
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token;
      if (!token) {
        throw new Error("Sign in to spend coins on a reading. / ဟောစာတမ်းအတွက် ဒင်္ဂါးသုံးရန် အကောင့်ဝင်ပါ။");
      }

      const { data: synced, error: syncError } = await supabase.rpc("sync_user_coin_wallet", {
        p_user_id: user.id,
        p_fallback_wallet_id: walletId,
      });
      if (syncError) {
        throw new Error("Could not link your coin wallet. Please try again.");
      }
      const syncedRow = Array.isArray(synced) ? synced[0] : synced;
      const spendWalletId = (syncedRow?.wallet_id as string | undefined) || walletId;
      if (syncedRow?.wallet_id) {
        window.localStorage.setItem(WALLET_STORAGE_KEY, syncedRow.wallet_id);
        setWalletId(syncedRow.wallet_id);
        setBalance(Number(syncedRow.balance ?? 0));
      }

      const response = await fetch("/api/readings", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          walletId: spendWalletId,
          userId: user.id,
          seekerName: user.name,
          layout: activeSpread.id,
          question: question.trim(),
          cards: nextPicks.map((pick) => ({ id: pick.id, reversed: pick.reversed })),
        }),
        signal: controller.signal,
      });

      const nextBalance = response.headers.get("X-Coin-Balance");
      if (nextBalance) setBalance(Number(nextBalance));

      if (seq !== readingSeq.current) return;
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { message?: string; code?: string } | null;
        if (payload?.code === "INSUFFICIENT_COINS") setTopupOpen(true);
        throw new Error(payload?.message || `Request failed with status ${response.status}`);
      }
      if (!response.body) throw new Error("No stream body returned from server.");

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let text = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (seq !== readingSeq.current) return;
        text += decoder.decode(value, { stream: true });
        setReading(text);
        setReadingHtml(renderReadingHtml(text));
      }
      text += decoder.decode();
      if (seq !== readingSeq.current) return;
      if (text.trim()) {
        setReading(text);
        setReadingHtml(renderReadingHtml(text));
      }
      if (!text.trim() || text.trim() === "The cards stayed silent. Please try again.") {
        throw new Error("The cards stayed silent. Please try again.");
      }
    } catch (error) {
      if ((error as Error).name === "AbortError" || seq !== readingSeq.current) return;
      setReadError(error instanceof Error ? error.message : "An error occurred while consulting the cards. Please try again.");
      if (walletId) void syncWallet(walletId);
    } finally {
      if (seq === readingSeq.current) {
        readingLock.current = false;
        setConsulting(false);
      }
    }
  };

  const pickCard = (fanIndex: number) => {
    if (!spread || picks.length >= spread.positions.length) return;
    if (drag.current.moved) return;
    if (!question.trim()) {
      setQuestionInvalid(true);
      questionRef.current?.focus();
      return;
    }
    if (!user) {
      setReadError("Sign in to spend coins on a reading. / ဟောစာတမ်းအတွက် ဒင်္ဂါးသုံးရန် အကောင့်ဝင်ပါ။");
      return;
    }
    const chosen = fan[fanIndex];
    if (!chosen || picks.some((pick) => pick.id === chosen.id)) return;
    const card = CARD_BY_ID.get(chosen.id);
    if (!card) return;
    const nextPicks = [
      ...picks,
      { id: card.id, name: card.name, image: card.image, reversed: chosen.reversed },
    ];
    setPicks(nextPicks);
    if (nextPicks.length === spread.positions.length) {
      void startReading(nextPicks, spread);
    }
  };

  const copyPrompt = async () => {
    if (!spread) return;
    const payload = {
      spread: spread.name,
      question: question.trim(),
      cards: spread.positions.map((position, index) => ({
        position: position.promptLabel || position.label,
        represents: position.hint,
        name: picks[index]?.name,
        orientation: picks[index]?.reversed ? "Reversed" : "Upright",
      })),
    };
    const text = [
      "You are a professional tarot reader.",
      spread.positions.length === 1
        ? "Read the JSON below and give a natural single-card answer."
        : `Read the JSON below and give a ${spread.positions.length}-card ${spread.name} reading, then close with synthesis and practical advice.`,
      spread.promptNote ?? "",
      "Reply in the same language as the question.",
      "",
      JSON.stringify(payload, null, 2),
    ]
      .filter(Boolean)
      .join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopyStatus("Prompt copied. Paste into Gemini/ChatGPT.");
    } catch {
      setCopyStatus("Unable to copy automatically. Try again.");
    }
    setTimeout(() => setCopyStatus(""), 3000);
  };

  const submitTopup = async (event: React.FormEvent) => {
    event.preventDefault();
    const pack = COIN_TOPUP_PACKS.find((item) => item.coins === packCoins) ?? COIN_TOPUP_PACKS[1];
    if (!topupName.trim()) {
      setTopupError("Please enter your name.");
      return;
    }
    if (topupRef.trim().length < 4 && !topupFile) {
      setTopupError("Enter the last 6 digits or upload a receipt.");
      return;
    }
    setTopupBusy(true);
    setTopupError(null);
    setTopupNotice(null);
    try {
      await supabase.from("coin_wallets").upsert(
        { wallet_id: walletId, display_name: topupName.trim(), updated_at: new Date().toISOString() },
        { onConflict: "wallet_id", ignoreDuplicates: true }
      );
      let receiptPath: string | null = null;
      if (topupFile) {
        const ext = topupFile.name.split(".").pop()?.toLowerCase() || "jpg";
        const filePath = `topup-${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("tarot-receipts")
          .upload(filePath, topupFile, { cacheControl: "3600", upsert: false });
        if (uploadError) throw new Error(uploadError.message);
        receiptPath = filePath;
      }
      let topupWalletId = walletId;
      if (user) {
        const { data: synced } = await supabase.rpc("sync_user_coin_wallet", {
          p_user_id: user.id,
          p_fallback_wallet_id: walletId,
        });
        const syncedRow = Array.isArray(synced) ? synced[0] : synced;
        topupWalletId = (syncedRow?.wallet_id as string | undefined) || walletId;
        if (syncedRow?.wallet_id) {
          window.localStorage.setItem(WALLET_STORAGE_KEY, syncedRow.wallet_id);
          setWalletId(syncedRow.wallet_id);
        }
      }
      const { data: sessionData } = await supabase.auth.getSession();
      const response = await fetch("/api/topups", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(sessionData.session?.access_token
            ? { Authorization: `Bearer ${sessionData.session.access_token}` }
            : {}),
        },
        body: JSON.stringify({
          walletId: topupWalletId,
          userName: topupName.trim(),
          coins: pack.coins,
          paymentMethod: payMethod,
          transactionRef: topupRef.trim() || null,
          receiptPath,
        }),
      });
      const payload = (await response.json().catch(() => null)) as { error?: string } | null;
      if (!response.ok) throw new Error(payload?.error || "Could not save the top-up.");
      setTopupRef("");
      setTopupFile(null);
      setTopupNotice("Receipt sent. Coins appear after admin approval.");
      await syncWallet(walletId);
    } catch (error) {
      setTopupError(error instanceof Error ? error.message : "Top-up failed.");
    } finally {
      setTopupBusy(false);
    }
  };

  const nextPosition = spread && picks.length < spread.positions.length ? spread.positions[picks.length] : null;
  const cols = spread ? (narrow && spread.mobileCols ? spread.mobileCols : spread.cols) : 1;
  const rows = spread
    ? Math.max(...spread.positions.map((p) => (narrow && p.mobile ? p.mobile.y : p.y)))
    : 1;
  const activeLifts = spread
    ? spread.positions.map((position) => (narrow && position.mobile ? position.mobile.lift : position.lift) || 0)
    : [];
  const maxLift = activeLifts.length ? Math.max(...activeLifts) : 0;

  return (
    <div className="page">
      <div className="topbar">
        <div className="brand-mini">MAY KYI</div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
          <button type="button" className="wallet-chip" onClick={() => setTopupOpen(true)}>
            {balance} coins · {walletId || "wallet"}
          </button>
          {user ? (
            <button
              type="button"
              className="ghost-btn"
              onClick={async () => {
                await supabase.auth.signOut();
                setUser(null);
                setWelcomeNotice(null);
              }}
            >
              Sign out
            </button>
          ) : (
            <Link className="solid-btn" href="/login">
              Sign in
            </Link>
          )}
        </div>
      </div>

      <header className="hero">
        <p className="hero-kicker">May Kyi · မေကြည်</p>
        <h1>Tarot reading</h1>
        <p>Reveal your path through the cards</p>
        {!user ? <div className="welcome-offer">New accounts get 30 free coins. / အကောင့်အသစ်အတွက် ဒင်္ဂါး ၃၀ အခမဲ့</div> : null}
        {welcomeNotice ? <div className="notice">{welcomeNotice}</div> : null}
      </header>

      <section className="panel">
        <div className="step-label">I. Choose a topic and a spread</div>
        <span className="step-my">သင်၏ ကဏ္ဍနှင့် ကတ်ခင်းပုံစံကို ရွေးချယ်ပါ</span>
        <div className="topics">
          {TOPICS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`topic-btn ${topic === item.id ? "active" : ""}`}
              onClick={() => setTopic(item.id)}
            >
              {item.name}
              <small>{item.my}</small>
            </button>
          ))}
        </div>
        <div className="spreads">
          {visibleSpreads.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`spread-card ${spread?.id === item.id ? "active" : ""}`}
              onClick={() => chooseSpread(item)}
            >
              <MiniLayout spread={item} />
              <div>
                <h3>{item.name}</h3>
                <p>{item.description}</p>
              </div>
              <div className="spread-meta">
                {item.positions.length} {item.positions.length === 1 ? "CARD" : "CARDS"}
                <div>{item.coins} COINS</div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {spread ? (
        <section className="panel question-box">
          <div className="step-label">II. What question seeks answers in the cards?</div>
          <span className="step-my">ကတ်များထံမှ အဖြေရှာလိုသည့် မေးခွန်းမှာ အဘယ်နည်း။</span>
          <textarea
            ref={questionRef}
            maxLength={600}
            className={questionInvalid ? "invalid" : ""}
            placeholder={spread.placeholder}
            value={question}
            onChange={(e) => {
              setQuestion(e.target.value);
              setQuestionInvalid(false);
            }}
          />
          {questionInvalid ? (
            <div className="error-box">Please enter your question before choosing a card.</div>
          ) : null}
          <div className="controls">
            <label className="check">
              <input
                type="checkbox"
                checked={allowReversed}
                onChange={(e) => setAllowReversed(e.target.checked)}
              />
              Allow reversed cards
            </label>
            <button type="button" className="solid-btn shuffle" onClick={() => deal(spread)}>
              Shuffle & Draw Again
            </button>
          </div>
        </section>
      ) : null}

      {spread && !drawComplete ? (
        <section className="stage">
          <p className="instruction">
            {spread.positions.length === 1 ? (
              <>Choose your card — the direct answer to your question</>
            ) : (
              <>
                Card {picks.length + 1} of {spread.positions.length} · <strong>{nextPosition?.label}</strong> — {nextPosition?.hint}
              </>
            )}
            <span>ကဒ် {myanmarDigits(spread.positions.length)} ကဒ် ရွေးပါ</span>
          </p>
          <div
            className="deck"
            ref={deckRef}
            onWheel={(event) => {
              event.preventDefault();
              const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
              event.currentTarget.scrollLeft += delta * 2.5;
            }}
            onMouseDown={(event) => {
              drag.current = {
                startX: event.pageX,
                scroll: deckRef.current?.scrollLeft ?? 0,
                moved: false,
                active: true,
              };
            }}
            onMouseMove={(event) => {
              if (!drag.current.active || !deckRef.current) return;
              const distance = event.pageX - drag.current.startX;
              if (Math.abs(distance) > 6) drag.current.moved = true;
              if (drag.current.moved) deckRef.current.scrollLeft = drag.current.scroll - distance * 1.5;
            }}
            onMouseUp={() => {
              drag.current.active = false;
            }}
            onMouseLeave={() => {
              drag.current.active = false;
            }}
            onTouchStart={(event) => {
              const touch = event.touches[0];
              drag.current = {
                startX: touch.pageX,
                scroll: deckRef.current?.scrollLeft ?? 0,
                moved: false,
                active: true,
              };
            }}
            onTouchMove={(event) => {
              const touch = event.touches[0];
              if (!touch) return;
              if (Math.abs(touch.pageX - drag.current.startX) > 8) drag.current.moved = true;
            }}
            onTouchEnd={() => {
              drag.current.active = false;
            }}
          >
            {fan.map((card, index) => (
              <button
                key={`${card.id}-${index}`}
                type="button"
                className={`deck-card ${picks.some((pick) => pick.id === card.id) ? "picked" : ""}`}
                onClick={() => pickCard(index)}
              >
                <img src="/cards/back.svg" alt="Tarot card back" draggable={false} />
              </button>
            ))}
          </div>
          <p className="swipe-hint">← swipe to browse the deck →</p>
        </section>
      ) : null}

      {spread ? (
        <section className={`result-layout ${drawComplete ? "ready" : ""}`}>
          <div className="board-wrap panel">
            <div className="board-head">
              <span>{spread.name}</span>
              <span>
                {picks.length} / {spread.positions.length} drawn
              </span>
            </div>
            <div
              className={`board ${spread.legend ? "celtic" : ""}`}
              style={{
                gridTemplateColumns: spread.legend
                  ? undefined
                  : `repeat(${cols}, minmax(78px, 1fr))`,
                gridTemplateRows: `repeat(${rows}, auto)`,
              }}
            >
              {spread.positions.map((position, index) => {
                const pick = picks[index];
                const place = narrow && position.mobile ? position.mobile : position;
                const lift = (narrow && position.mobile ? position.mobile.lift : position.lift) || 0;
                return (
                  <div
                    key={`${spread.id}-slot-${index}`}
                    className={`slot ${picks.length === index ? "next" : ""} ${position.cross ? "cross" : ""} ${pick ? "filled" : ""}`}
                    style={{
                      gridColumn: place.x,
                      gridRow: place.y,
                      marginTop: (maxLift - lift) * 18,
                    }}
                  >
                    <div className="slot-label">{position.cross ? "" : position.label}</div>
                    <div className="slot-card">
                      {pick ? (
                        <>
                          <span className="badge">{index + 1}</span>
                          <img src={pick.image} alt={pick.name} className={pick.reversed ? "reversed" : ""} />
                        </>
                      ) : position.cross ? (
                        ""
                      ) : (
                        index + 1
                      )}
                    </div>
                    {pick && !position.cross ? (
                      <>
                        <div className="slot-name">{pick.name}</div>
                        <div className={`slot-status ${pick.reversed ? "reversed" : ""}`}>
                          {pick.reversed ? "↺ Reversed" : "↑ Upright"}
                        </div>
                      </>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {spread.legend ? (
              <ol className="legend">
                {picks.map((pick, index) => (
                  <li key={`legend-${pick.id}`}>
                    {index + 1} {spread.positions[index].label}
                    {spread.positions[index].cross ? " (crossing)" : ""}: {pick.name} {pick.reversed ? "↺" : "↑"}
                  </li>
                ))}
              </ol>
            ) : null}
          </div>

          {drawComplete ? (
            <div className="panel reading-panel">
              <p className="quote">“{question.trim()}”</p>
              <button type="button" className="copy-btn" onClick={copyPrompt}>
                Copy Prompt for Gemini/ChatGPT
              </button>
              {copyStatus ? <div className="copy-status">{copyStatus}</div> : null}
              {consulting && !reading ? (
                <p>
                  <span className="spinner" />
                  Consulting the cards...
                </p>
              ) : null}
              {readError ? (
                <div className="error-box">
                  {readError}{" "}
                  <button
                    type="button"
                    className="ghost-btn"
                    disabled={consulting}
                    onClick={() => spread && picks.length === spread.positions.length && startReading(picks, spread)}
                  >
                    Try again
                  </button>
                </div>
              ) : null}
              {readingHtml ? <div className="reading-body" dangerouslySetInnerHTML={{ __html: readingHtml }} /> : null}
            </div>
          ) : null}
        </section>
      ) : null}

      {readError && !drawComplete ? <div className="error-box">{readError}</div> : null}

      <p className="footer-note">
        Card faces are the 1909 Rider–Waite–Smith deck from Wikimedia Commons. Readings are for reflection, not medical, legal, or financial advice.
        Questions are sent to the server to generate a reading. Coin top-ups use the existing KBZPay and AYA Pay approval flow.
      </p>

      {topupOpen ? (
        <div className="modal-backdrop" onClick={() => setTopupOpen(false)}>
          <form className="panel modal" onClick={(e) => e.stopPropagation()} onSubmit={submitTopup}>
            <div className="step-label">Top up coins</div>
            <span className="step-my">ဒင်္ဂါးဖြည့်ရန် · {walletId}</span>
            <div className="pack-grid">
              {COIN_TOPUP_PACKS.map((pack) => (
                <button
                  key={pack.coins}
                  type="button"
                  className={`pack ${packCoins === pack.coins ? "active" : ""}`}
                  onClick={() => setPackCoins(pack.coins)}
                >
                  <strong>{pack.coins} coins</strong>
                  <div className="step-my">{pack.priceLabel}</div>
                </button>
              ))}
            </div>
            <label className="field">
              Name
              <input value={topupName} onChange={(e) => setTopupName(e.target.value)} />
            </label>
            <PaymentPanel
              method={payMethod}
              onMethod={setPayMethod}
              transactionRef={topupRef}
              onRef={setTopupRef}
              file={topupFile}
              onFile={setTopupFile}
            />
            {topupError ? <div className="error-box">{topupError}</div> : null}
            {topupNotice ? <div className="notice">{topupNotice}</div> : null}
            {pendingTopup ? <div className="notice">A top-up is waiting for approval. Balance refreshes automatically.</div> : null}
            <div className="controls">
              <button type="button" className="ghost-btn" onClick={() => setTopupOpen(false)}>
                Close
              </button>
              <button type="submit" className="solid-btn" disabled={topupBusy}>
                {topupBusy ? "Sending..." : "Send receipt"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}

export const ALL_CARD_COUNT = TAROT_DECK.length;
