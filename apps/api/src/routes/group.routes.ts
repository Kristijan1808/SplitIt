import { z } from "zod";
import { prisma } from "../core.js";
import { billKeys } from "../services/bill-permissions.js";
import {createQuote} from "../services/fx.service.js";
import {createExpense} from "../services/create-expense.service.js";
import { joinLimit } from "../services/rate-limit.js";
import {groupGate,adminGate,workflowRouter} from "../services/workflow.service.js";
import { ownItem } from "../services/own-item.service.js";
import {
  Router,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import { groupService } from "../services/group.service.js";
import { personService } from "../services/person.service.js";
import { draftExpenseService } from "../services/draft-expense.service.js";
import { draftExpenseItemService } from "../services/draft-expense-item.service.js";
import { draftExpensePayerService } from "../services/draft-expense-payer.service.js";
import { draftExpenseConfirmationService } from "../services/draft-expense-confirmation.service.js";
import { expenseService } from "../services/expense.service.js";
import { paymentService } from "../services/payment.service.js";
import { settlementService } from "../services/settlement.service.js";
import { historyService } from "../services/history.service.js";
import { groupSnapshot } from "../services/group-snapshot.service.js";

export const groupRouter = Router();

groupRouter.use((req, res, next) => {
  const startedAt = performance.now();

  res.once("finish", () => {
    console.info(
      `[api] ${req.method} ${req.originalUrl} ${res.statusCode} ${(performance.now() - startedAt).toFixed(1)}ms`
    );
  });

  next();
});

// Group

groupRouter.get("/mine", async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.json(await groupService.listForUser(req));
  } catch (error) {
    next(error);
  }
});

// Koje od navedenih grupa ovaj uređaj već ima (sesija uređaja, nastaje pri stvaranju/pridruživanju).
// Aplikacije time odlučuju da grupa ostaje na uređaju i nakon odjave. Odgovara samo za ovaj uređaj.
groupRouter.post("/device-access", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { slugs } = z.object({ slugs: z.array(z.string().min(1).max(64)).max(300) }).strict().parse(req.body);
    const keys = billKeys(req).filter((key) => key.startsWith("guest:"));
    if (!keys.length || !slugs.length) return void res.json({ slugs: [] });
    const rows = await prisma.groupSession.findMany({
      where: { key: { in: keys }, group: { slug: { in: slugs } } },
      select: { group: { select: { slug: true } } },
    });
    res.json({ slugs: [...new Set(rows.map((row) => row.group.slug))] });
  } catch (error) {
    next(error);
  }
});

groupRouter.post(
  "/",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.status(201).json(await groupService.create(req));
    } catch (error) {
      next(error);
    }
  },
);

groupRouter.post(
  "/join",
  joinLimit,
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await groupService.join(req));
    } catch (error) {
      next(error);
    }
  },
);

groupRouter.use("/:slug",groupGate);
groupRouter.get("/:slug/last-changed-at", (_req, res) =>
  res.json({ lastChangedAt: res.locals.group.lastChangedAt }),
);
groupRouter.get("/:slug/snapshot", groupSnapshot);
groupRouter.post("/:slug/fx-quote",joinLimit,createQuote);
groupRouter.post("/:slug/expenses",createExpense);
groupRouter.use("/:slug/draft-expenses",(req,res)=>{if(req.method==="GET")res.json([]);else res.status(410).json({error:"Računi se sada kreiraju izravno. Nadogradi aplikaciju i osvježi web."})});
groupRouter.use("/:slug/workflow",workflowRouter);
groupRouter.patch("/:slug",adminGate);
groupRouter.patch("/:slug/people/:personId",adminGate);
groupRouter.delete("/:slug/people/:personId",adminGate);

groupRouter.get(
  "/:slug",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await groupService.get(req.params.slug as string, req));
    } catch (error) {
      next(error);
    }
  },
);

groupRouter.patch(
  "/:slug",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await groupService.update(req.params.slug as string, req));
    } catch (error) {
      next(error);
    }
  },
);

groupRouter.patch(
  "/:slug/lock",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.json(await groupService.setLock(req.params.slug as string, req));
    } catch (error) {
      next(error);
    }
  },
);

// People

groupRouter.post("/:slug/people", personService.create);
groupRouter.patch("/:slug/people/:personId", personService.update);
groupRouter.delete("/:slug/people/:personId", personService.remove);

groupRouter.patch(
  "/:slug/draft-expenses/:draftId/items/:itemId/mine",
  ownItem(false),
);
groupRouter.patch(
  "/:slug/expenses/:expenseId/items/:itemId/mine",
  ownItem(true),
);

// Draft expenses

groupRouter.get("/:slug/draft-expenses", draftExpenseService.list);
groupRouter.post("/:slug/draft-expenses", draftExpenseService.create);
groupRouter.patch(
  "/:slug/draft-expenses/:draftId/items/:itemId",
  draftExpenseItemService.updateItem,
);
groupRouter.patch(
  "/:slug/draft-expenses/:draftId/payers",
  draftExpensePayerService.updatePayers,
);
groupRouter.post(
  "/:slug/draft-expenses/:draftId/confirm",
  draftExpenseConfirmationService.confirm,
);

// Finalized expenses + legacy payment endpoints

groupRouter.get("/:slug/expenses", expenseService.list);
groupRouter.get("/:slug/expenses/:expenseId", expenseService.get);
groupRouter.patch("/:slug/expenses/:expenseId", expenseService.update);
groupRouter.delete("/:slug/expenses/:expenseId", expenseService.remove);
groupRouter.get("/:slug/payments", paymentService.listPayments);
groupRouter.post("/:slug/payments", paymentService.createPayment);
groupRouter.get("/:slug/settlements", settlementService.settlements);

// History

groupRouter.get("/:slug/history", historyService.list);
