// Business details carried over from the Amy-ginger-juice-site repo (config/business.js).
export type FlavorId = "ginger" | "bissap";

export type Flavor = {
  id: FlavorId;
  name: string;
  word: string;
  tagline: string;
  blurb: string;
  bottle: string;
  ingredients: { name: string; note: string; img?: string }[];
  floaters: { img: string; x: number; y: number; w: number; r: number; depth: number }[];
  theme: { bg: string; bg2: string; word: string; accent: string; liquid: string; ink: string };
};

export const FLAVORS: Flavor[] = [
  {
    id: "ginger",
    name: "Ginger Juice",
    word: "ginger",
    tagline: "Fresh-pressed fire.",
    blurb: "Fresh-pressed ginger with lemon and a touch of sweetness. Bright, warming, and just the right kind of spicy.",
    bottle: "/ginger-juice/img/bottle-ginger.webp",
    ingredients: [
      { name: "Fresh ginger", note: "Pressed the same day", img: "/ginger-juice/img/ginger-slices.webp" },
      { name: "Lemon", note: "For a bright, clean finish", img: "/ginger-juice/img/lemon.webp" },
      { name: "A touch of sweetness", note: "Just enough to round it out" },
      { name: "Water", note: "That's it" },
    ],
    floaters: [
      { img: "/ginger-juice/img/ginger-root.webp", x: 14, y: 66, w: 20, r: -14, depth: 1.2 },
      { img: "/ginger-juice/img/ginger-slices.webp", x: 79, y: 70, w: 15, r: 12, depth: 1.6 },
      { img: "/ginger-juice/img/lemon.webp", x: 74, y: 24, w: 8, r: 18, depth: 2.2 },
      { img: "/ginger-juice/img/lemon.webp", x: 21, y: 22, w: 6, r: -30, depth: 2.6 },
      { img: "/ginger-juice/img/leaf.webp", x: 86, y: 44, w: 13, r: 24, depth: 0.8 },
      { img: "/ginger-juice/img/leaf.webp", x: 7, y: 38, w: 11, r: -150, depth: 0.9 },
    ],
    theme: { bg: "#1c130b", bg2: "#3a2510", word: "#e8b33a", accent: "#f2c94c", liquid: "#f0d264", ink: "#fff6e3" },
  },
  {
    id: "bissap",
    name: "Bissap Juice",
    word: "bissap",
    tagline: "Bright, tart, deep red.",
    blurb: "Homemade bissap (hibiscus, sorrel) juice with a hint of vanilla. Bright and tart, steeped slow, served cold.",
    bottle: "/ginger-juice/img/bottle-bissap.webp",
    ingredients: [
      { name: "Bissap", note: "Dried hibiscus flowers", img: "/ginger-juice/img/hibiscus-calyx.webp" },
      { name: "Sorrel", note: "Deep color, tart bite", img: "/ginger-juice/img/hibiscus-flower.webp" },
      { name: "Vanilla", note: "A soft, warm note" },
      { name: "Sugar & water", note: "Balanced, never syrupy" },
    ],
    floaters: [
      { img: "/ginger-juice/img/hibiscus-calyx.webp", x: 15, y: 68, w: 17, r: -10, depth: 1.3 },
      { img: "/ginger-juice/img/hibiscus-calyx.webp", x: 80, y: 66, w: 14, r: 22, depth: 1.7 },
      { img: "/ginger-juice/img/hibiscus-flower.webp", x: 76, y: 22, w: 10, r: 14, depth: 2.4 },
      { img: "/ginger-juice/img/hibiscus-flower.webp", x: 20, y: 24, w: 8, r: -24, depth: 2.0 },
      { img: "/ginger-juice/img/leaf.webp", x: 87, y: 42, w: 12, r: 30, depth: 0.8 },
      { img: "/ginger-juice/img/leaf.webp", x: 6, y: 40, w: 10, r: -140, depth: 0.9 },
    ],
    theme: { bg: "#2a0610", bg2: "#5c0d22", word: "#c2183f", accent: "#ff6a8a", liquid: "#8e0f2e", ink: "#fff1f3" },
  },
];

export type Product = { id: string; flavor: FlavorId; name: string; size: string; price: number };

export const PRODUCTS: Product[] = [
  { id: "ginger-16", flavor: "ginger", name: "Ginger Juice", size: "16 oz", price: 8 },
  { id: "ginger-32", flavor: "ginger", name: "Ginger Juice", size: "32 oz", price: 14 },
  { id: "bissap-16", flavor: "bissap", name: "Bissap Juice", size: "16 oz", price: 8 },
  { id: "bissap-32", flavor: "bissap", name: "Bissap Juice", size: "32 oz", price: 14 },
];

export const MAX_QTY = 20;
export const DELIVERY = { fee: 5, freeOver: 40 };

// Weekly windows. day: 0=Sun ... 6=Sat
export const SCHEDULE = {
  pickup: [
    { day: 3, start: 17, end: 19, capacity: 15 },
    { day: 6, start: 10, end: 13, capacity: 25 },
  ],
  delivery: [{ day: 0, start: 12, end: 16, capacity: 15 }],
  weeksAhead: 3,
  cutoffHours: 24,
};
export const CLOSED = ["2026-12-25", "2027-01-01"];

export const PAYMENTS = [
  { id: "cashapp", label: "Cash App" },
  { id: "venmo", label: "Venmo" },
  { id: "zelle", label: "Zelle" },
  { id: "paypal", label: "PayPal" },
  { id: "cash", label: "Cash at pickup" },
  { id: "card", label: "Card / Apple Pay" },
];

export type Slot = { id: string; label: string; day: string; time: string; left: number };

const fmtHour = (h: number) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;

export function buildSlots(kind: "pickup" | "delivery", now = new Date()): Slot[] {
  const out: Slot[] = [];
  const windows = SCHEDULE[kind];
  for (let i = 0; i < SCHEDULE.weeksAhead * 7; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (CLOSED.includes(iso)) continue;
    for (const w of windows) {
      if (w.day !== d.getDay()) continue;
      const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), w.start);
      if (start.getTime() - now.getTime() < SCHEDULE.cutoffHours * 3600e3) continue;
      // Demo: a stable, made-up number of spots already taken.
      const seed = d.getDate() * 7 + w.start * 3 + d.getMonth();
      const left = 2 + (seed % (w.capacity - 4));
      out.push({
        id: `${kind}-${iso}-${w.start}`,
        day: d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
        time: `${fmtHour(w.start)}–${fmtHour(w.end)}`,
        label: `${d.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}, ${fmtHour(w.start)}–${fmtHour(w.end)}`,
        left,
      });
    }
  }
  return out;
}

export const money = (n: number) => `$${n.toFixed(2)}`;
