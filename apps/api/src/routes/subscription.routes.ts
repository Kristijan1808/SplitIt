import { Router } from "express";
import { subscriptionQuotaService } from "../services/subscription-quota.service.js";

export const subscriptionRouter = Router();

subscriptionRouter.get("/permission", async (req, res, next) => {
  try {
    const permission = await subscriptionQuotaService.checkPermission(
      req,
      req.query.action,
      String(req.query.groupSlug ?? ""),
    );
    return res.json(permission);
  } catch (error) {
    return next(error);
  }
});
