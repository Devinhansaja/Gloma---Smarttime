/**
 * SAMPLE DATA for the store and seller redesign.
 * Products, prices, orders, customers and payouts below are invented examples, not records
 * from smarttime.lk. Photos are licensed from Pexels (docs/ASSET_LICENSES.md).
 * Replace this file with calls to the real backend when the redesign is connected.
 */

export type Origin = "imported" | "local" | "branded";

export type Category = { id: string; label: string; si?: string; icon: string };

export type Product = {
  slug: string;
  name: string;
  category: string;
  origin: Origin;
  price: number; // selling price (Rs)
  was?: number; // price before discount
  smart: number; // Smart Price: what the seller pays
  stock: number;
  warranty?: string;
  tint: string; // card backdrop, picked from the photo
  img: string;
  ratio: number; // photo width / height
  blurb: string;
  details: string[];
  own?: boolean; // added by the seller in the seller hub (stored in this browser only)
  photo?: string; // small preview (data URL) for a seller-added product
  hd?: { w: number; h: number; bytes: number }; // cover photo, kept full size in IndexedDB (src/store/photos.ts)
  gallery?: { w: number; h: number; bytes: number }[]; // every photo, cover first (absent = cover only)
};

export const ORIGINS: Record<Origin, { label: string; si?: string }> = {
  imported: { label: "Imported", si: "ආනයනය කළ" },
  local: { label: "Locally made", si: "දේශීය නිෂ්පාදිත" },
  branded: { label: "Branded" },
};

export const CATEGORIES: Category[] = [
  { id: "mobile", label: "Mobile accessories", icon: "phone" },
  { id: "watches", label: "Smart watches", icon: "watch" },
  { id: "electronics", label: "Electronics", icon: "plane" },
  { id: "automotive", label: "Automotive", icon: "car" },
  { id: "security", label: "Security cameras", icon: "camera" },
  { id: "kitchen", label: "Kitchen appliances", icon: "kettle" },
  { id: "home", label: "Home appliances", icon: "home" },
  { id: "fashion", label: "Fashion", icon: "shirt" },
  { id: "beauty", label: "Health & beauty", icon: "sparkle" },
  { id: "kids", label: "Kids & toys", icon: "toy" },
  { id: "tools", label: "Tools & hardware", icon: "grid" },
];

const p = (o: Omit<Product, "img"> & { img?: string }): Product => ({ ...o, img: o.img ?? `/products/${o.slug}` });

export const PRODUCTS: Product[] = [
  p({ slug: "earbuds", name: "Wireless Earbuds with Noise Cancelling", category: "mobile", origin: "imported", price: 6950, was: 8500, smart: 5400, stock: 24, warranty: "6 months", tint: "#f4e64a", ratio: 4 / 3,
    blurb: "Compact in-ear buds with active noise cancelling and a pocket charging case.",
    details: ["Active noise cancelling with transparency mode", "Up to 6 h per charge, 24 h with the case", "USB-C charging", "Touch controls for calls and music"] }),
  p({ slug: "smartwatch", name: "Smart Watch Active, White Strap", category: "watches", origin: "imported", price: 8900, was: 10500, smart: 7100, stock: 15, warranty: "1 year", tint: "#e7e8ea", ratio: 1800 / 2319,
    blurb: "Square-face fitness watch with heart-rate tracking and call notifications.",
    details: ["1.8 inch touch display", "Heart rate, steps and sleep tracking", "Call and message alerts", "Up to 7 days battery"] }),
  p({ slug: "phone-holder", name: "Magnetic Car Phone Holder", category: "automotive", origin: "imported", price: 2450, smart: 1750, stock: 60, warranty: "3 months", tint: "#d9d4cc", ratio: 2 / 3,
    blurb: "Air-vent mount with a strong magnet: snap the phone on, pull it off one-handed.",
    details: ["Fits most air vents", "360° rotation", "Metal plates included", "Aluminium body"] }),
  p({ slug: "car-vacuum", name: "Cordless Car Vacuum Cleaner", category: "automotive", origin: "imported", price: 7800, smart: 6200, stock: 12, warranty: "6 months", tint: "#d8d6cf", ratio: 1800 / 1192,
    blurb: "Handheld vacuum for seats, mats and boot, with a crevice nozzle.",
    details: ["Rechargeable, cordless", "Washable filter", "Crevice and brush nozzles", "Charges in about 3 hours"] }),
  p({ slug: "cctv", name: "Outdoor Bullet CCTV Camera, Pair", category: "security", origin: "imported", price: 18500, was: 21000, smart: 15200, stock: 8, warranty: "1 year", tint: "#cfe0f5", ratio: 3 / 2,
    blurb: "Two weatherproof bullet cameras for gates, driveways and shop fronts.",
    details: ["1080p recording", "Night vision", "Weatherproof housing", "Wall mounts included"] }),
  p({ slug: "kettle", name: "Glass Electric Kettle 1.8 L", category: "kitchen", origin: "imported", price: 5450, smart: 4300, stock: 30, warranty: "1 year", tint: "#eceef0", ratio: 3 / 2,
    blurb: "Borosilicate glass kettle with a blue-lit boil and auto shut-off.",
    details: ["1.8 litre capacity", "Auto shut-off and boil-dry protection", "360° cordless base", "Removable filter"] }),
  p({ slug: "blender", name: "Countertop Blender 1.5 L", category: "kitchen", origin: "imported", price: 9750, was: 11900, smart: 7900, stock: 14, warranty: "1 year", tint: "#f0f0ee", ratio: 3 / 4,
    blurb: "Glass-jar blender for smoothies, sambol bases and crushed ice.",
    details: ["1.5 litre jar", "Two speeds and pulse", "Stainless steel blades", "Non-slip feet"] }),
  p({ slug: "table-fan", name: "Retro Desk Fan", category: "home", origin: "imported", price: 4950, smart: 3900, stock: 22, warranty: "6 months", tint: "#e6e1d9", ratio: 2 / 3,
    blurb: "Quiet two-speed desk fan with a vintage cream finish.",
    details: ["Two speeds", "Tilting head", "Low-noise motor", "Stable weighted base"] }),
  p({ slug: "linen-shirt", name: "Linen Band-Collar Shirt", category: "fashion", origin: "local", price: 4250, smart: 3500, stock: 40, tint: "#e9e4dc", ratio: 2 / 3,
    blurb: "Breathable linen shirt cut for Sri Lankan weather. Sewn locally.",
    details: ["Linen-cotton blend", "Band collar, half placket", "Sizes S to XXL", "Machine washable"] }),
  p({ slug: "perfume", name: "Eau de Parfum Duo, 2 × 50 ml", category: "beauty", origin: "imported", price: 6500, was: 7800, smart: 5100, stock: 18, tint: "#f3eeea", ratio: 2 / 3,
    blurb: "A warm amber and a fresh floral in two glass bottles.",
    details: ["2 × 50 ml", "Long-lasting eau de parfum", "Gift-ready", "For him and her"] }),
  p({ slug: "serum", name: "Vitamin C Face Serum 30 ml", category: "beauty", origin: "local", price: 2850, smart: 2100, stock: 45, tint: "#e8e6e3", ratio: 3 / 4,
    blurb: "Lightweight daily serum with a glass dropper.",
    details: ["30 ml", "Vitamin C and hyaluronic acid", "Fragrance-free", "Made in Sri Lanka"] }),
  p({ slug: "canvas-backpack", name: "Waxed Canvas Laptop Backpack", category: "fashion", origin: "imported", price: 7250, smart: 5800, stock: 16, warranty: "3 months", tint: "#e3d6c3", ratio: 2 / 3,
    blurb: "Water-resistant canvas pack with a padded 15-inch laptop sleeve.",
    details: ["Fits 15.6 inch laptops", "Water-resistant waxed canvas", "Leather-look front pocket", "Adjustable straps"] }),
  p({ slug: "clay-pot", name: "Handmade Clay Cooking Pot", category: "kitchen", origin: "local", price: 1950, smart: 1400, stock: 35, tint: "#e5d2bf", ratio: 2 / 3,
    blurb: "Traditional මැටි හට්ටිය for curries, hand-thrown by local potters.",
    details: ["Natural terracotta", "Seasoned before dispatch", "About 2 litres", "Gas and firewood safe"] }),
  p({ slug: "wooden-animals", name: "Wooden Animal Toy Set", category: "kids", origin: "local", price: 2650, smart: 1950, stock: 26, tint: "#efece6", ratio: 2 / 3,
    blurb: "Smooth hand-finished wooden animals for little hands.",
    details: ["Set of 4 animals", "Child-safe finish", "Ages 2+", "Made in Sri Lanka"] }),
  p({ slug: "drone", name: "Foldable Camera Drone 4K", category: "electronics", origin: "imported", price: 48500, was: 54000, smart: 41000, stock: 5, warranty: "1 year", tint: "#dfe6ea", ratio: 3 / 2,
    blurb: "Foldable drone with a stabilised 4K camera and return-to-home.",
    details: ["4K camera on a 3-axis gimbal", "Up to 25 min flight", "GPS return-to-home", "Folds to fit a bag"] }),
  p({ slug: "tool-kit", name: "Mechanic Tool Kit, 82 Pieces", category: "tools", origin: "imported", price: 12900, smart: 10400, stock: 10, warranty: "6 months", tint: "#d7d2c9", ratio: 3 / 2,
    blurb: "Sockets, spanners, pliers and bits in one carry case.",
    details: ["82 pieces", "Chrome vanadium steel", "Ratchet with quick release", "Hard carry case"] }),
  p({ slug: "kids-set", name: "Kids Tee & Shorts Set", category: "kids", origin: "local", price: 2450, smart: 1800, stock: 50, tint: "#cdeee8", ratio: 1,
    blurb: "Soft printed tee with cotton shorts, sewn locally.",
    details: ["100% cotton", "Ages 2 to 10", "Elastic waist", "Colour-fast print"] }),
  p({ slug: "speaker", name: "Pocket Bluetooth Speaker", category: "mobile", origin: "imported", price: 3250, smart: 2450, stock: 38, warranty: "6 months", tint: "#e9ebee", ratio: 3 / 2,
    blurb: "Palm-sized speaker with clear sound and 8 hours of play.",
    details: ["Bluetooth 5.0", "Up to 8 h playtime", "Built-in mic for calls", "USB-C charging"] }),
  p({ slug: "sunglasses", name: "Polarised Sunglasses, 2 Pairs", category: "fashion", origin: "imported", price: 3900, smart: 2900, stock: 28, tint: "#eeeeee", ratio: 2 / 3,
    blurb: "Two acetate frames with polarised lenses: classic tortoise and red.",
    details: ["Polarised UV400 lenses", "Acetate frames", "Two pairs per pack", "Soft cases included"] }),
];

export const bySlug = (slug: string) => PRODUCTS.find((x) => x.slug === slug);
export const catLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? id;
export const profit = (x: Product, sell = x.price) => sell - x.smart;
export const margin = (x: Product, sell = x.price) => Math.round(((sell - x.smart) / sell) * 100);
export const rs = (n: number) => `Rs ${n.toLocaleString("en-LK")}`;
/** Thumbnail URL: catalogue photos have -sm/-full WebP files; seller-added ones carry a data URL. */
export const thumb = (x: Product) => x.photo ?? `${x.img}-sm.webp`;

/** Full-size photo details of a seller-added product, cover first. */
export const photosOf = (x: Product) => x.gallery ?? (x.hd ? [x.hd] : []);

export const productNo = (x: Product) => x.own ? "OWN" : String(PRODUCTS.findIndex((q) => q.slug === x.slug) + 1).padStart(3, "0");

/** Delivery fee shown at checkout (sample). */
export const DELIVERY_FEE = 400;

/* ---------------------------------------------------------------- seller (sample) */

export type OrderStatus = "pending" | "courier" | "delivered" | "returned";
export type Order = {
  id: string;
  date: string; // ISO
  status: OrderStatus;
  paid: boolean;
  customer: { name: string; city: string; phone: string };
  items: { slug: string; qty: number; price: number }[];
  courier?: string;
  tracking?: string;
};

export const STATUS: Record<OrderStatus, { label: string; note: string }> = {
  pending: { label: "Pending", note: "Order received, being packed" },
  courier: { label: "Courier", note: "Handed to the courier" },
  delivered: { label: "Delivered", note: "Delivered and paid (cash on delivery)" },
  returned: { label: "Returned", note: "Customer did not accept" },
};

export const SELLER = {
  name: "Nadee",
  shop: "Nadee Online Mart",
  handle: "nadee-online-mart",
  joined: "2026-03-14",
  myProducts: ["earbuds", "smartwatch", "kettle", "linen-shirt", "perfume", "clay-pot", "speaker", "sunglasses"],
};

const o = (id: string, date: string, status: OrderStatus, name: string, city: string, items: [string, number][], tracking?: string): Order => ({
  id, date, status, paid: status === "delivered",
  customer: { name, city, phone: "07X XXX XXXX" },
  items: items.map(([slug, qty]) => ({ slug, qty, price: bySlug(slug)!.price })),
  courier: tracking ? "Courier partner" : undefined,
  tracking,
});

export const ORDERS: Order[] = [
  o("ST-10482", "2026-12-03T09:12:00", "pending", "K. Perera", "Kegalle", [["smartwatch", 1]]),
  o("ST-10479", "2026-12-02T18:40:00", "pending", "S. Fernando", "Negombo", [["kettle", 1], ["clay-pot", 2]]),
  o("ST-10477", "2026-12-02T11:05:00", "pending", "R. Jayasinghe", "Kurunegala", [["earbuds", 1]]),
  o("ST-10471", "2026-12-01T16:22:00", "courier", "M. Silva", "Galle", [["linen-shirt", 2]], "TRK-58213"),
  o("ST-10468", "2026-11-30T13:48:00", "courier", "A. Rathnayake", "Kandy", [["perfume", 1]], "TRK-58190"),
  o("ST-10463", "2026-11-29T10:30:00", "courier", "D. Wijesekara", "Matara", [["speaker", 1], ["sunglasses", 1]], "TRK-58122"),
  o("ST-10455", "2026-11-27T19:02:00", "delivered", "H. Gunawardena", "Colombo 06", [["smartwatch", 1]], "TRK-57961"),
  o("ST-10448", "2026-11-26T08:15:00", "delivered", "P. Dissanayake", "Anuradhapura", [["clay-pot", 3]], "TRK-57902"),
  o("ST-10440", "2026-11-24T14:41:00", "delivered", "N. Bandara", "Ratnapura", [["earbuds", 1], ["speaker", 1]], "TRK-57844"),
  o("ST-10433", "2026-11-22T17:26:00", "delivered", "T. Senanayake", "Badulla", [["kettle", 1]], "TRK-57791"),
  o("ST-10421", "2026-11-19T12:09:00", "returned", "C. Herath", "Jaffna", [["sunglasses", 1]], "TRK-57655"),
  o("ST-10414", "2026-11-17T09:55:00", "delivered", "L. Abeysekara", "Gampaha", [["linen-shirt", 1], ["perfume", 1]], "TRK-57590"),
];

/** "Today" for the sample seller data. */
export const SAMPLE_TODAY = "2026-12-03";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Formatted from the string itself, so server and browser always agree (no time-zone shift). */
export const fmtDate = (iso: string) => `${Number(iso.slice(8, 10))} ${MON[Number(iso.slice(5, 7)) - 1]}`;
export const fmtTime = (iso: string) => iso.slice(11, 16);
export const fmtMonth = (ym: string) => `${MONTH[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;

export const orderTotal = (x: Order) => x.items.reduce((s, i) => s + i.price * i.qty, 0);
export const orderProfit = (x: Order) => x.items.reduce((s, i) => s + (i.price - bySlug(i.slug)!.smart) * i.qty, 0);

export type Payout = { month: string; amount: number; status: "scheduled" | "paid"; ref?: string; date?: string };
export const PAYOUTS: Payout[] = [
  { month: "2026-11", amount: 12450, status: "scheduled", date: "2026-12-10" },
  { month: "2026-10", amount: 18900, status: "paid", ref: "PAY-2610-0418", date: "2026-11-10" },
  { month: "2026-09", amount: 15350, status: "paid", ref: "PAY-2609-0377", date: "2026-10-10" },
  { month: "2026-08", amount: 9800, status: "paid", ref: "PAY-2608-0312", date: "2026-09-10" },
  { month: "2026-07", amount: 6200, status: "paid", ref: "PAY-2607-0251", date: "2026-08-10" },
];

/** Weekly profit for the overview chart (sample), oldest first. */
export const WEEKLY_PROFIT = [
  { week: "13 Oct", v: 3100 }, { week: "20 Oct", v: 4250 }, { week: "27 Oct", v: 3800 }, { week: "3 Nov", v: 5100 },
  { week: "10 Nov", v: 4600 }, { week: "17 Nov", v: 6300 }, { week: "24 Nov", v: 5750 }, { week: "1 Dec", v: 7200 },
];
