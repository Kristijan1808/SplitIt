// Spajanje skeniranog računa s postojećim stavkama (isti kod je na webu: apps/web/src/billMerge.ts).
// Stavka istog naziva (bez obzira na velika/mala slova, razmake i kvačice) i iste jedinične cijene
// samo dobiva veću količinu; sve ostalo dodaje se kao nova stavka. Prazne stavke se uklanjaju.
export const itemKey = (name) =>
  String(name).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/\s+/g, " ").trim();

const priceCents = (price) => {
  const n = Number(String(price).replace(",", "."));
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
};
const qtyOf = (q) => Math.max(1, Math.floor(Number(q ?? 1) || 1));

/** @template {{name:string,price:string,quantity?:string|number,originalLineTotal?:number|string,splitMode?:"shared"|"units",originalShares?:unknown}} T
 *  @param {T[]} current @param {T[]} scanned @returns {T[]} */
export function mergeScannedItems(current, scanned) {
  const out = current.filter((i) => i.name.trim() || String(i.price).trim()).map((i) => ({ ...i }));
  for (const s of scanned) {
    const key = itemKey(s.name), cents = priceCents(s.price);
    const hit = key ? out.find((i) => itemKey(i.name) === key && priceCents(i.price) === cents) : undefined;
    if (!hit) { out.push({ ...s }); continue; }
    const q = qtyOf(hit.quantity) + qtyOf(s.quantity);
    hit.quantity = typeof hit.quantity === "number" ? q : String(q);
    if (hit.originalLineTotal !== undefined && s.originalLineTotal !== undefined) {
      const sum = (Math.round(Number(hit.originalLineTotal) * 100) + Math.round(Number(s.originalLineTotal) * 100)) / 100;
      hit.originalLineTotal = typeof hit.originalLineTotal === "string" ? sum.toFixed(2) : sum;
    } else hit.originalLineTotal = undefined;
    if (hit.splitMode) hit.splitMode = "units";
    hit.originalShares = undefined;
  }
  return out;
}
