import type { ReadingCategory } from "./supabase";

export type TopicId = "general" | "love" | "career" | "business";
export type LayoutId =
  | "single-card"
  | "three-card"
  | "celtic-cross"
  | "love"
  | "finding-love"
  | "career"
  | "career-decision"
  | "business"
  | "money";

export interface SpreadPosition {
  label: string;
  hint: string;
  promptLabel?: string;
  x: number;
  y: number;
  lift?: number;
  cross?: boolean;
  mobile?: { x: number; y: number; lift?: number };
}

export interface SpreadDefinition {
  id: LayoutId;
  topic: TopicId;
  name: string;
  description: string;
  placeholder: string;
  coins: number;
  amountMmk: number;
  cols: number;
  mobileCols?: number;
  legend?: boolean;
  promptNote?: string;
  positions: SpreadPosition[];
}

export const TOPICS: { id: TopicId; name: string; my: string }[] = [
  { id: "general", name: "General", my: "အထွေထွေ" },
  { id: "love", name: "Love", my: "အချစ်ရေး" },
  { id: "career", name: "Career", my: "အလုပ်အကိုင်" },
  { id: "business", name: "Business", my: "စီးပွားရေး" },
];

export const SPREADS: SpreadDefinition[] = [
  {
    id: "single-card",
    topic: "general",
    name: "Single Card",
    description: "One card for a direct answer",
    placeholder: "Enter your question here... / သင့်မေးခွန်းကို ဤနေရာတွင် ရေးပါ...",
    coins: 5,
    amountMmk: 5000,
    cols: 1,
    positions: [{ label: "Your Card", hint: "the direct answer to your question", x: 1, y: 1 }],
  },
  {
    id: "three-card",
    topic: "general",
    name: "Past · Present · Future",
    description: "How a situation unfolds over time",
    placeholder: "Enter your question here... / သင့်မေးခွန်းကို ဤနေရာတွင် ရေးပါ...",
    coins: 10,
    amountMmk: 10000,
    cols: 3,
    positions: [
      { label: "Past", hint: "what led to this situation", x: 1, y: 1 },
      { label: "Present", hint: "where things stand now", x: 2, y: 1 },
      { label: "Future", hint: "where this is heading", x: 3, y: 1 },
    ],
  },
  {
    id: "celtic-cross",
    topic: "general",
    name: "Celtic Cross",
    description: "The classic ten-card deep dive into any situation",
    placeholder: "Describe the situation you want the full picture of...",
    coins: 25,
    amountMmk: 25000,
    cols: 4,
    mobileCols: 4,
    legend: true,
    promptNote:
      "Card 2 crosses card 1, so read those two together as the heart of the matter. Cards 7 through 10 form the staff, from the seeker's stance up to the outcome.",
    positions: [
      { label: "Present", hint: "the heart of the matter", x: 2, y: 2, mobile: { x: 2, y: 2 } },
      { label: "Challenge", hint: "what crosses or complicates it", x: 2, y: 2, cross: true, mobile: { x: 2, y: 2 } },
      { label: "Foundation", hint: "the root cause beneath it all", x: 2, y: 3, mobile: { x: 2, y: 3 } },
      { label: "Recent Past", hint: "what is passing away", x: 1, y: 2, mobile: { x: 1, y: 2 } },
      { label: "Crown", hint: "the best that can be achieved", x: 2, y: 1, mobile: { x: 2, y: 1 } },
      { label: "Near Future", hint: "what is approaching", x: 3, y: 2, mobile: { x: 3, y: 2 } },
      { label: "Self", hint: "your own attitude and stance", x: 4, y: 4, mobile: { x: 1, y: 5 } },
      { label: "Environment", hint: "outside influences and other people", x: 4, y: 3, mobile: { x: 2, y: 5 } },
      { label: "Hopes & Fears", hint: "your inner hopes and anxieties", x: 4, y: 2, mobile: { x: 3, y: 5 } },
      { label: "Outcome", hint: "where this leads if you stay the course", x: 4, y: 1, mobile: { x: 4, y: 5 } },
    ],
  },
  {
    id: "love",
    topic: "love",
    name: "Relationship",
    description: "You, your partner and the bond between you",
    placeholder: "e.g. Where is my relationship with … heading?",
    coins: 15,
    amountMmk: 15000,
    cols: 3,
    positions: [
      { label: "You", hint: "your feelings and what you bring", x: 1, y: 1 },
      { label: "Partner", hint: "their feelings and perspective", x: 3, y: 1 },
      { label: "Connection", hint: "the bond between you", x: 2, y: 1 },
      { label: "Challenge", hint: "what stands in the way", x: 1, y: 2 },
      { label: "Potential", hint: "where this relationship is heading", x: 3, y: 2 },
    ],
  },
  {
    id: "finding-love",
    topic: "love",
    name: "Finding Love",
    description: "For the single heart: what blocks love and what is coming",
    placeholder: "e.g. What do I need to know about finding love?",
    coins: 12,
    amountMmk: 12000,
    cols: 4,
    mobileCols: 2,
    positions: [
      { label: "Your Heart", hint: "where you stand emotionally right now", x: 1, y: 1, mobile: { x: 1, y: 1 } },
      { label: "The Block", hint: "what keeps love at a distance", x: 2, y: 1, lift: 1, mobile: { x: 2, y: 1 } },
      { label: "Open To", hint: "what to embrace to invite love", x: 3, y: 1, lift: 1, mobile: { x: 1, y: 2 } },
      { label: "Coming", hint: "the love that is on its way", x: 4, y: 1, mobile: { x: 2, y: 2 } },
    ],
  },
  {
    id: "career",
    topic: "career",
    name: "Career Path",
    description: "Five steps from where you work now to where you are going",
    placeholder: "e.g. How can I grow in my career this year?",
    coins: 15,
    amountMmk: 15000,
    cols: 5,
    mobileCols: 3,
    positions: [
      { label: "Current Work", hint: "how your working life is functioning now", x: 1, y: 1, mobile: { x: 1, y: 1 } },
      { label: "Hidden Talent", hint: "a strength you are under-using", x: 2, y: 1, lift: 1, mobile: { x: 2, y: 1, lift: 1 } },
      { label: "Obstacle", hint: "what is blocking your progress", x: 3, y: 1, lift: 2, mobile: { x: 3, y: 1, lift: 2 } },
      { label: "Advice", hint: "the next move to make", x: 4, y: 1, lift: 3, mobile: { x: 1, y: 2 } },
      { label: "Direction", hint: "where this path leads", x: 5, y: 1, lift: 4, mobile: { x: 2, y: 2, lift: 1 } },
    ],
  },
  {
    id: "career-decision",
    topic: "career",
    name: "Career Crossroads",
    description: "Weigh two options, e.g. stay or leave, offer A or B",
    placeholder: "Name both options, e.g. Should I stay at my job or accept the new offer?",
    coins: 18,
    amountMmk: 18000,
    cols: 3,
    positions: [
      { label: "A · Gains", promptLabel: "Option A: Gains", hint: "what your first option offers", x: 1, y: 1 },
      { label: "A · Costs", promptLabel: "Option A: Costs", hint: "what your first option demands", x: 1, y: 2 },
      { label: "B · Gains", promptLabel: "Option B: Gains", hint: "what your second option offers", x: 3, y: 1 },
      { label: "B · Costs", promptLabel: "Option B: Costs", hint: "what your second option demands", x: 3, y: 2 },
      { label: "Influences", hint: "the key factor shaping this decision", x: 2, y: 1 },
      { label: "Best Path", hint: "the wisest course of action", x: 2, y: 2 },
    ],
  },
  {
    id: "business",
    topic: "business",
    name: "Business Pyramid",
    description: "From foundation to outcome for a venture or project",
    placeholder: "e.g. What should I focus on to grow my business?",
    coins: 18,
    amountMmk: 18000,
    cols: 3,
    positions: [
      { label: "Position", hint: "where the business stands today", x: 1, y: 3 },
      { label: "Resources", hint: "people, assets and strengths you have", x: 2, y: 3 },
      { label: "Opportunity", hint: "the opening to leverage", x: 3, y: 3 },
      { label: "Challenge", hint: "the difficulty or risk to expect", x: 1, y: 2 },
      { label: "Strategy", hint: "how to overcome it and move forward", x: 3, y: 2 },
      { label: "Outcome", hint: "the likely result of that strategy", x: 2, y: 1 },
    ],
  },
  {
    id: "money",
    topic: "business",
    name: "Money Flow",
    description: "What feeds your finances, what drains them, how to improve",
    placeholder: "e.g. How can I improve my financial situation?",
    coins: 12,
    amountMmk: 12000,
    cols: 3,
    positions: [
      { label: "Money Now", hint: "your current financial energy", x: 2, y: 1 },
      { label: "Supports", hint: "what is supporting your finances", x: 1, y: 2 },
      { label: "Drains", hint: "what is draining your finances", x: 3, y: 2 },
      { label: "Improve", hint: "how to improve your situation", x: 2, y: 2 },
    ],
  },
];

export const SPREAD_BY_ID = Object.fromEntries(SPREADS.map((spread) => [spread.id, spread])) as Record<
  LayoutId,
  SpreadDefinition
>;

export interface CoinTopupPack {
  coins: 5 | 10 | 20 | 50;
  amountMmk: 5000 | 10000 | 20000 | 50000;
  priceLabel: string;
  badge: string;
  desc: string;
}

export const COIN_TOPUP_PACKS: CoinTopupPack[] = [
  { coins: 5, amountMmk: 5000, priceLabel: "5,000 MMK", badge: "Starter", desc: "Enough for one single-card reading" },
  { coins: 10, amountMmk: 10000, priceLabel: "10,000 MMK", badge: "Popular", desc: "One Past · Present · Future reading" },
  { coins: 20, amountMmk: 20000, priceLabel: "20,000 MMK", badge: "Value", desc: "Several shorter readings" },
  { coins: 50, amountMmk: 50000, priceLabel: "50,000 MMK", badge: "Deep", desc: "Celtic Cross and longer spreads" },
];

export function generateWalletId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `MK-${suffix}`;
}

export function generateTopupCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `TOP-${suffix}`;
}

export function generateReadingCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `MK-${suffix}`;
}

export function categoryForTopic(topic: TopicId): ReadingCategory {
  if (topic === "love") return "love";
  if (topic === "business") return "business";
  return "education";
}

export function myanmarDigits(value: number): string {
  const digits = ["၀", "၁", "၂", "၃", "၄", "၅", "၆", "၇", "၈", "၉"];
  return String(value).replace(/\d/g, (digit) => digits[Number(digit)]);
}
