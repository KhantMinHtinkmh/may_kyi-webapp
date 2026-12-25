export interface TarotCard {
  id: number;
  name: string;
  image: string;
}

const MAJOR = [
  "0. The Fool",
  "1. The Magician",
  "2. The High Priestess",
  "3. The Empress",
  "4. The Emperor",
  "5. The Hierophant",
  "6. The Lovers",
  "7. The Chariot",
  "8. Strength",
  "9. The Hermit",
  "10. Wheel of Fortune",
  "11. Justice",
  "12. The Hanged Man",
  "13. Death",
  "14. Temperance",
  "15. The Devil",
  "16. The Tower",
  "17. The Star",
  "18. The Moon",
  "19. The Sun",
  "20. Judgement",
  "21. The World",
];

const RANKS = [
  "Ace",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Page",
  "Knight",
  "Queen",
  "King",
];

const SUITS = ["Wands", "Cups", "Swords", "Pentacles"] as const;

function buildDeck(): TarotCard[] {
  const cards: TarotCard[] = MAJOR.map((name, id) => ({
    id,
    name,
    image: `/cards/${String(id).padStart(2, "0")}.jpg`,
  }));

  let id = 22;
  for (const suit of SUITS) {
    for (const rank of RANKS) {
      cards.push({
        id,
        name: `${rank} of ${suit}`,
        image: `/cards/${String(id).padStart(2, "0")}.jpg`,
      });
      id += 1;
    }
  }
  return cards;
}

export const TAROT_DECK = buildDeck();

export const CARD_BY_ID = new Map(TAROT_DECK.map((card) => [card.id, card]));

export function shuffleDeck(): number[] {
  const order = TAROT_DECK.map((card) => card.id);
  for (let i = order.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}
