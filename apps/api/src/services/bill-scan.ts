import { z } from "zod";

// Keep the three printed columns independent so OCR cannot silently collapse quantity.
export const BillResponse = z.object({
  items: z.array(z.object({
    name: z.string().min(1),
    quantity: z.number().nullable(),
    unitPrice: z.number().nullable(),
    lineTotal: z.number().nullable(),
  })),
  receiptTotal: z.number().nullable(),
  hasUnreadableItems: z.boolean(),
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

function invalid(detail: string): never {
  throw Object.assign(new Error(`${detail} Provjeri fotografiju ili unesi račun ručno.`), { status: 400 });
}

function money(value: number | null): number {
  if (value === null || !Number.isFinite(value) || value < 0 ||
      !Number.isSafeInteger(Math.round(value * 100)) ||
      Math.abs(value * 100 - Math.round(value * 100)) > 0.00001) {
    return invalid("Cijena na računu nije pouzdano očitana ili ima nepodržanu preciznost.");
  }
  return Math.round(value * 100);
}

/** "ČAJNA KOBASIC" + 0,060 × 18,99 -> "ČAJNA KOBASIC · 0,060 × 18,99" (vidi se da je stavka vagana). */
function weighedName(name: string, quantity: number, unitCents: number) {
  const q = quantity.toFixed(3).replace(/0+$/, "").replace(/\.$/, "").replace(".", ",");
  const label = `${name} · ${q.includes(",") ? q.padEnd(q.indexOf(",") + 4, "0") : q} × ${(unitCents / 100).toFixed(2).replace(".", ",")}`;
  return label.length <= 120 ? label : name;
}

export function validateScannedBill(input: z.infer<typeof BillResponse>): ParsedBillItem[] {
  if (input.hasUnreadableItems) invalid("Nisu pouzdano očitane sve stavke računa.");
  let total = 0;
  const items = input.items.map(item => {
    const name = item.name.trim();
    if (!name) invalid("Naziv stavke nije očitan.");
    const quantity = item.quantity;
    if (quantity !== null && Number.isFinite(quantity) && !Number.isInteger(quantity) && quantity > 0 && quantity < 1000) {
      // Vagana stavka (npr. 0,060 kg × 18,99 €/kg = 1,14 €): jedna stavka koju sudionici samo označe,
      // kao i stavku s količinom 1. Iznos retka smije odstupati najviše 1 cent zbog zaokruživanja.
      const unit = money(item.unitPrice);
      const line = money(item.lineTotal);
      if (line <= 0 || Math.abs(quantity * unit - line) > 1 + 1e-6)
        return invalid(`Količina, jedinična cijena i ukupni iznos stavke „${name}” ne podudaraju se.`);
      total += line;
      if (!Number.isSafeInteger(total)) invalid("Ukupni iznos računa je prevelik.");
      return { name: weighedName(name, quantity, unit), quantity: 1, unitPrice: line / 100, price: line / 100 };
    }
    if (quantity === null || !Number.isInteger(quantity) || quantity < 1 || quantity > 999)
      return invalid(`Količina stavke „${name}” nije očitana kao broj od 1 do 999.`);
    const unit = money(item.unitPrice);
    const line = money(item.lineTotal);
    if (!Number.isSafeInteger(unit * quantity) || unit * quantity !== line)
      return invalid(`Količina, jedinična cijena i ukupni iznos stavke „${name}” ne podudaraju se.`);
    total += line;
    if (!Number.isSafeInteger(total)) invalid("Ukupni iznos računa je prevelik.");
    return { name, quantity, unitPrice: unit / 100, price: line / 100 };
  });
  if (input.receiptTotal !== null && total !== money(input.receiptTotal))
    invalid("Zbroj očitanih stavki ne odgovara ukupnom iznosu računa (moguć je popust, dodatna naknada ili pogrešno očitana stavka).");
  return items;
}
