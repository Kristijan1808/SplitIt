import { Router } from "express";
import { subscriptionCatalogService } from "../services/subscription-catalog.service.js";
import { SUBSCRIPTION_ACTIONS } from "../services/subscription-action-map.js";
import { subscriptionQuotaService } from "../services/subscription-quota.service.js";

export const subscriptionRouter = Router();

subscriptionRouter.get("/offers", async (_req, res, next) => {
  try {
    const offers = await subscriptionCatalogService.listActiveOffers();
    const actions = Object.entries(SUBSCRIPTION_ACTIONS).map(([action, labels]) => ({ action, ...labels }));
    return res.json({ offers, actions });
  } catch (error) {
    return next(error);
  }
});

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
