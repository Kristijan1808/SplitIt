import { Router } from "express";
import { requireGlobalAdmin } from "../services/administration-auth.js";
import { administrationService } from "../services/administration.service.js";

export const administrationRouter = Router();

administrationRouter.use(requireGlobalAdmin);
administrationRouter.get("/", (_req, res) => res.json({ ok: true }));
administrationRouter.get("/offers", administrationService.listOffers);
administrationRouter.get("/offers/:offerId/prices", administrationService.listPrices);
administrationRouter.get("/users", administrationService.searchUsers);
administrationRouter.get("/groups", administrationService.searchGroups);
administrationRouter.get("/subscriptions", administrationService.listSubscriptions);
administrationRouter.get("/audit", administrationService.listAuditLogs);
