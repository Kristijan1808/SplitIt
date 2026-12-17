import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";

import { BillResponseWithMerchant, cleanCurrency, cleanMerchant, validateScannedBill, type ParsedBillItem } from "./services/bill-scan.js";
export type { ParsedBillItem } from "./services/bill-scan.js";

const SUPPORTED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif"
]);

const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;

export class ChatGptService {
  private client: OpenAI | null = null;

  private getClient = (): OpenAI => {
    if (!process.env.OPENAI_API_KEY) {
      throw new Error("OPENAI_API_KEY is not configured");
    }

    if (!this.client) {
      this.client = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
        timeout: 60_000,
        maxRetries: 2
      });
    }

    return this.client;
  };

  extractBillItems = async (
    image: Buffer,
    mimeType: string,
    attempt = 1
  ): Promise<{
    items: ParsedBillItem[];
    incomplete: boolean;
    unrecognizedItemCount: number;
    merchant: string | null;
    currency: string | null;
  }> => {
    if (!image.length) {
      throw new Error("The uploaded image is empty");
    }

    if (image.length > MAX_IMAGE_SIZE_BYTES) {
      throw new Error("The uploaded image is too large. Maximum size is 10 MB");
    }

    if (!SUPPORTED_IMAGE_TYPES.has(mimeType)) {
      throw new Error(
        "Unsupported image type. Please upload a JPEG, PNG, WebP, or GIF image"
      );
    }

    const imageDataUrl = `data:${mimeType};base64,${image.toString("base64")}`;
    const model = attempt === 2 ? "gpt-5.5" : "gpt-6.1-terra";

    const response = await this.getClient().responses.parse({
      model,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: [
                "Read this restaurant/store bill and extract every purchasable line item.",
                "Read the column headings first: Cijena/Price is UNIT price, Kol./Qty is QUANTITY, Ukupno/Amount is LINE TOTAL. Columns may be in a different order.",
                "Return each item with name, quantity, unitPrice and lineTotal separately. Read printed values independently; do not replace a printed quantity with 1 or a unit price with the line total.",
                "Example: NESCAFE | Cijena 2,50 | Kol. 2,00 | Ukupno 5,00 means quantity=2, unitPrice=2.50, lineTotal=5.00. Decimal commas are decimal separators.",
                "Weighed or measured goods (kg, l, m) may have a decimal quantity such as 0.060 or 1.250: return that decimal quantity exactly as printed, with the printed price per unit and the printed line total.",
                "If quantity is not printed and the line clearly represents one item, use quantity=1. If a value is unreadable or uncertain, return null for that value rather than guessing.",
                "Return receiptTotal from the printed grand total (Ukupno), not cash tendered or change. Use null if it is not readable.",
                "Check every line: quantity * unitPrice should equal lineTotal. Check all line totals against receiptTotal. Re-read the image if they disagree; never change printed values merely to make totals match.",
                "Do not include subtotal, tax, VAT, service charge, tip, discount totals, grand total, payment, or other summary rows as items.",
                "If the same product appears on multiple separate lines, keep the separate lines.",
                "Use the numeric price exactly as shown on the bill when it can be read.",
                "Do not invent or silently omit purchase rows. Return one row for every purchase line, even when some values are unreadable: use null for unreadable name, quantity, unitPrice, or lineTotal. If any purchase row is unreadable, set hasUnreadableItems=true and set unreadableItemCount to the number of unreadable or uncertain purchase rows; otherwise set both to false and 0.",

                "IMPORTANT: Always return item names using Latin script.",
                "If an item name is written in a non-Latin script such as Japanese, Chinese, Korean, Arabic, Hebrew, Greek, Cyrillic, or another non-Latin writing system, do not return the original script.",
                "Instead, transliterate the name into Latin characters or, when appropriate and reliably identifiable, translate it into English.",
                "If the item name is in a language other than English and its English meaning can be reliably determined, return the English name.",
                "For Japanese, Chinese, Korean, and other non-Latin receipts, prefer a natural English product name when it can be determined reliably.",
                "Never return an item name containing non-Latin characters.",
                "Also return merchantName: the store or restaurant name as printed at the top of the receipt (for example \"Pan-pek\" or \"Konzum\"), in Latin script, short, without legal form (d.o.o., j.d.o.o.), OIB, address or receipt number. Use null if it is not clearly readable.",
                "Also return currency: the ISO 4217 code of the currency the receipt amounts are in (for example EUR, HUF, USD, GBP, CHF, CZK, PLN, RSD, BAM), read from the printed code, symbol or word (EUR, €, Ft, Kč, zł, din, KM, $, £). If the receipt shows two currencies, return the one the grand total is charged in. Use null if no currency is printed or you are not sure; never guess it from the country or language."
              ].join(" ")
            },
            {
              type: "input_image",
              image_url: imageDataUrl,
              detail: "high"
            }
          ]
        }
      ],
      text: {
        format: zodTextFormat(BillResponseWithMerchant, "bill_items")
      }
    });

    if (!response.output_parsed) {
      throw new Error("ChatGPT did not return bill items");
    }

    const scanned = validateScannedBill(response.output_parsed);
    return {
      ...scanned,
      merchant: cleanMerchant(response.output_parsed.merchantName),
      currency: cleanCurrency(response.output_parsed.currency),
    };
  };
}

export const chatGptService = new ChatGptService();
