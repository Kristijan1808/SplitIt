import { Router } from "express";
import { requireGlobalAdmin } from "../services/administration-auth.js";
import { administrationService } from "../services/administration.service.js";
import { SUBSCRIPTION_ACTIONS } from "../services/subscription-action-map.js";

export const administrationRouter = Router();

administrationRouter.use(requireGlobalAdmin);
administrationRouter.get("/", (_req, res) => res.json({ ok: true }));
administrationRouter.get("/actions", (_req, res) => {
  const actions = Object.entries(SUBSCRIPTION_ACTIONS).map(([action, labels]) => ({ action, ...labels }));
  return res.json({ actions });
});
administrationRouter.get("/offers", administrationService.listOffers);
administrationRouter.post("/offers", administrationService.createOffer);
administrationRouter.get("/offers/:offerId/prices", administrationService.listPrices);
administrationRouter.get("/users", administrationService.searchUsers);
administrationRouter.get("/groups", administrationService.searchGroups);
administrationRouter.get("/subscriptions", administrationService.listSubscriptions);
administrationRouter.post("/subscriptions", administrationService.grantSubscription);
administrationRouter.delete("/subscriptions/:subscriptionId", administrationService.revokeSubscription);
administrationRouter.get("/audit", administrationService.listAuditLogs);
