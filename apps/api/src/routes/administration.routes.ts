import { Router } from "express";
import { requireGlobalAdmin } from "../services/administration-auth.js";
import { administrationService } from "../services/administration.service.js";

export const administrationRouter = Router();

administrationRouter.use(requireGlobalAdmin);
administrationRouter.get("/", (_req, res) => res.json({ ok: true }));
administrationRouter.get("/offers", administrationService.listOffers);
administrationRouter.post("/offers", administrationService.createOffer);
administrationRouter.patch("/offers/:offerId", administrationService.updateOffer);
administrationRouter.put("/offers/:offerId/capability", administrationService.updateOfferCapability);
administrationRouter.get("/offers/:offerId/prices", administrationService.listPrices);
administrationRouter.post("/offers/:offerId/prices", administrationService.createPriceVersion);
administrationRouter.get("/users", administrationService.searchUsers);
administrationRouter.get("/groups", administrationService.searchGroups);
administrationRouter.get("/subscriptions", administrationService.listSubscriptions);
administrationRouter.post("/subscriptions", administrationService.grantSubscription);
administrationRouter.post("/subscriptions/:subscriptionId/revoke", administrationService.revokeSubscription);
administrationRouter.get("/audit", administrationService.listAuditLogs);
