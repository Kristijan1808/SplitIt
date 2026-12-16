import { z } from "zod";

// Keep the three printed columns independent so OCR cannot silently collapse quantity.
export const BillResponse = z.object({
  items: z.array(z.object({
    name: z.string().nullable(),
    quantity: z.number().nullable(),
    unitPrice: z.number().nullable(),
    lineTotal: z.number().nullable(),
  })),
  receiptTotal: z.number().nullable(),
  hasUnreadableItems: z.boolean(),
  unreadableItemCount: z.number().int().min(0),
});

/** Shema koju vraća OpenAI: uz stavke i naziv trgovine/restorana (za naslov računa). */
export const BillResponseWithMerchant = BillResponse.extend({ merchantName: z.string().nullable(), currency: z.string().nullable() });

const SYMBOLS: Record<string, string> = { "€": "EUR", "$": "USD", "US$": "USD", "£": "GBP", "¥": "JPY", "KN": "HRK", "FT": "HUF", "KČ": "CZK", "ZŁ": "PLN", "ДИН": "RSD", "DIN": "RSD", "KM": "BAM", "CHF": "CHF", "FR": "CHF", "KR": "SEK", "LEI": "RON", "LEU": "RON", "₺": "TRY", "TL": "TRY", "₽": "RUB", "₴": "UAH", "₹": "INR", "₩": "KRW", "ДЕН": "MKD", "ЛВ": "BGN", "LV": "BGN" };
/** Valuta računa kao ISO 4217 oznaka (EUR, HUF…); null ako nije sigurno očitana. */
export function cleanCurrency(value: string | null | undefined): string | null {
  if (!value) return null;
  const v = value.trim().toUpperCase().replace(/\.$/, "");
  return SYMBOLS[v] ?? (/^[A-Z]{3}$/.test(v) ? v : null);
}

/** Kratak, čitljiv naziv trgovine: bez pravnog oblika, OIB-a i adrese; null ako nije pouzdan. */
export function cleanMerchant(value: string | null | undefined): string | null {
  if (!value) return null;
  const name = value
    .replace(/\b(d\.?\s?o\.?\s?o\.?|j\.?\s?d\.?\s?o\.?\s?o\.?|d\.?\s?d\.?|obrt|vl\.[^,]*)\b\.?/gi, "")
    .replace(/\s{2,}/g, " ")
    .replace(/[\s,.;:-]+$/g, "")
    .trim();
  if (name.length < 2 || name.length > 60) return null;
  // "PAN-PEK" -> "Pan-Pek": računi su često tiskani velikim slovima.
  return name === name.toUpperCase() && /\p{L}/u.test(name)
    ? name.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase())
    : name;
}

export type ParsedBillItem = {
  name: string;
  quantity: number;
  unitPrice: number;
  /** Final line total, retained for older API clients. */
  price: number;
};

function money(value: number | null): number | null {
  if (value === null || !Number.isFinite(value) || value < 0 ||
      !Number.isSafeInteger(Math.round(value * 100)) ||
      Math.abs(value * 100 - Math.round(value * 100)) > 0.00001) {
    return null;
  }
  return Math.round(value * 100);
}

/** "ČAJNA KOBASIC" + 0,060 × 18,99 -> "ČAJNA KOBASIC · 0,060 × 18,99" (vidi se da je stavka vagana). */
function weighedName(name: string, quantity: number, unitCents: number) {
  const q = quantity.toFixed(3).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
  const label = `${name} · ${q.includes(",") ? q.padEnd(q.indexOf(",") + 4, "0") : q} × ${(unitCents / 100).toFixed(2).replace(".", ",")}`;
  return label.length <= 120 ? label : name;
}

export function validateScannedBill(input: z.infer<typeof BillResponse>): {
  items: ParsedBillItem[];
  incomplete: boolean;
  unrecognizedItemCount: number;
} {
  let total = 0;
  let skippedItemCount = 0;
  const items = input.items.flatMap(item => {
    const name = item.name?.trim();
    if (!name) {
      skippedItemCount += 1;
      return [];
    }
    const quantity = item.quantity;
    if (quantity !== null && Number.isFinite(quantity) && !Number.isInteger(quantity) && quantity > 0 && quantity < 1000) {
      // Vagana stavka (npr. 0,060 kg × 18,99 €/kg = 1,14 €): jedna stavka koju sudionici samo označe,
      // kao i stavku s količinom 1. Iznos retka smije odstupati najviše 1 cent zbog zaokruživanja.
      const unit = money(item.unitPrice);
      const line = money(item.lineTotal);
      if (unit === null || line === null || line <= 0 || Math.abs(quantity * unit - line) > 1 + 1e-6) {
        skippedItemCount += 1;
        return [];
      }
      total += line;
      if (!Number.isSafeInteger(total)) {
        skippedItemCount += 1;
        return [];
      }
      return { name: weighedName(name, quantity, unit), quantity: 1, unitPrice: line / 100, price: line / 100 };
    }
    if (quantity === null || !Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
      skippedItemCount += 1;
      return [];
    }
    const unit = money(item.unitPrice);
    const line = money(item.lineTotal);
    if (unit === null || line === null || !Number.isSafeInteger(unit * quantity) || unit * quantity !== line) {
      skippedItemCount += 1;
      return [];
    }
    total += line;
    if (!Number.isSafeInteger(total)) {
      skippedItemCount += 1;
      return [];
    }
    return { name, quantity, unitPrice: unit / 100, price: line / 100 };
  });
  const receiptTotal = input.receiptTotal === null ? null : money(input.receiptTotal);
  const totalMismatch = input.receiptTotal !== null && (receiptTotal === null || total !== receiptTotal);
  const unrecognizedItemCount = Math.max(
    input.unreadableItemCount,
    skippedItemCount,
    input.hasUnreadableItems ? 1 : 0,
    totalMismatch ? 1 : 0,
  );
  return {
    items,
    incomplete: input.hasUnreadableItems || unrecognizedItemCount > 0,
    unrecognizedItemCount,
  };
}
