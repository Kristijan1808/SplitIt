import type { Request, Response, NextFunction } from "express";
import { billImage } from "./bill-image.js";
import { chatGptService } from "../chatgpt.service.js";
import { subscriptionQuotaService } from "./subscription-quota.service.js";

export class BillService {
  parseBill = async (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    let reservation: Awaited<ReturnType<typeof subscriptionQuotaService.reserve>> | undefined;
    try {
      const image = billImage(req.file, req.body?.imageBase64);

      // comment for now, uncomment when subscription quota is implemented
      // reservation = await subscriptionQuotaService.reserve(
      //   req,
      //   req.body?.action,
      //   String(req.body?.groupSlug ?? ""),
      // );
      const scanned = await chatGptService.extractBillItems(
        image.buffer,
        image.mimeType,
        Number(req.body?.attempt) === 2 ? 2 : 1
      );

      // await subscriptionQuotaService.finish(reservation, true);
      res.json({
        items: scanned.items,
        merchant: scanned.merchant ?? null,
        currency: scanned.currency ?? null,
        incomplete: scanned.incomplete,
        unrecognizedItemCount: scanned.unrecognizedItemCount,
      });
    } catch (error) {
      if (reservation) await subscriptionQuotaService.finish(reservation, false);
      next(error);
    }
  };
}

export const billService = new BillService();
