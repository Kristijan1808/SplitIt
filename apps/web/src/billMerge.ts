// Spajanje skeniranog računa s postojećim stavkama (isti kod je u Expo aplikaciji: src/billMerge.mjs).
// Stavka istog naziva (bez obzira na velika/mala slova, razmake i kvačice) i iste jedinične cijene
// samo dobiva veću količinu; sve ostalo dodaje se kao nova stavka. Prazne stavke se uklanjaju.
export type MergeItem = {
  name: string;
  price: string;
  quantity?: string | number;
  originalLineTotal?: number | string;
  splitMode?: "shared" | "units";
  originalShares?: unknown;
};

export const itemKey = (name: string) =>
  name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/\s+/g, " ").trim();

const priceCents = (price: string) => {
  const n = Number(String(price).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
const qtyOf = (q: string | number | undefined) => Math.max(1, Math.floor(Number(q ?? 1) || 1));

export function mergeScannedItems<T extends MergeItem>(current: T[], scanned: T[]): T[] {
  const out = current.filter((i) => i.name.trim() || String(i.price).trim()).map((i) => ({ ...i }));
  for (const s of scanned) {
    const key = itemKey(s.name), cents = priceCents(s.price);
    const hit = key ? out.find((i) => itemKey(i.name) === key && priceCents(i.price) === cents) : undefined;
    if (!hit) { out.push({ ...s }); continue; }
    const q = qtyOf(hit.quantity) + qtyOf(s.quantity);
    hit.quantity = (typeof hit.quantity === "number" ? q : String(q)) as T["quantity"];
    if (hit.originalLineTotal !== undefined && s.originalLineTotal !== undefined) {
      const sum = (Math.round(Number(hit.originalLineTotal) * 100) + Math.round(Number(s.originalLineTotal) * 100)) / 100;
      hit.originalLineTotal = (typeof hit.originalLineTotal === "string" ? sum.toFixed(2) : sum) as T["originalLineTotal"];
    } else hit.originalLineTotal = undefined;
    if (hit.splitMode) hit.splitMode = "units";
    hit.originalShares = undefined;
  }
  return out;
}
