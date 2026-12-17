import type { Request, Response, NextFunction } from "express";
import { Prisma, SubscriptionAuditAction } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../core.js";
import { SUBSCRIPTION_ACTION_NAMES } from "./subscription-action-map.js";

const translationKeySchema = z.string().trim().min(1).max(120).regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);

const priceSchema = z.object({
  amount: z.number().finite().min(0).max(1_000_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
  durationDays: z.number().int().min(1).max(36_500),
}).strict();

const capabilitySchema = z.object({
  action: z.enum(SUBSCRIPTION_ACTION_NAMES),
  dailyLimit: z.number().int().min(0).nullable(),
  weeklyLimit: z.number().int().min(0).nullable(),
  monthlyLimit: z.number().int().min(0).nullable(),
}).strict();

const offerSchema = z.object({
  key: z.string().trim().min(2).max(60).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: translationKeySchema,
  scope: z.enum(["USER", "GROUP"]),
  description: translationKeySchema.nullable().optional(),
  price: priceSchema,
  capabilities: z.array(capabilitySchema)
    .refine((capabilities) => new Set(capabilities.map(({ action }) => action)).size === capabilities.length),
}).strict();

const grantSchema = z.object({
  priceId: z.string().uuid(),
  targetId: z.string().uuid(),
}).strict();

const parse = <T>(schema: z.ZodType<T>, input: unknown, res: Response) => {
  const result = schema.safeParse(input);
  if (!result.success) {
    res.status(400).json({ error: result.error.issues[0]?.message ?? "Invalid request" });
    return null;
  }
  return result.data;
};

const actorId = (res: Response) => res.locals.adminUserId as string;
const pageLimit = (value: unknown) => {
  const parsed = Number(value ?? 50);
  return Number.isInteger(parsed) ? Math.min(100, Math.max(1, parsed)) : 50;
};

export class AdministrationService {
  listOffers = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const offers = await prisma.subscriptionOffer.findMany({
        orderBy: [{ createdAt: "desc" }],
        include: {
          prices: { orderBy: [{ durationDays: "asc" }, { createdAt: "desc" }] },
          capabilities: true,
        },
      });
      return res.json({ offers });
    } catch (error) {
      next(error);
    }
  };

  createOffer = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = parse(offerSchema, req.body, res);
      if (!data) return;
      const { price, capabilities, ...offerData } = data;
      const offer = await prisma.$transaction(async (tx) => {
        const created = await tx.subscriptionOffer.create({
          data: {
            ...offerData,
            createdByUserId: actorId(res),
            prices: { create: { ...price, createdByUserId: actorId(res) } },
            ...(capabilities.length ? { capabilities: { create: capabilities } } : {}),
          },
          include: { prices: true, capabilities: true },
        });
        await tx.subscriptionAuditLog.create({
          data: {
            action: SubscriptionAuditAction.OFFER_CREATED,
            actorUserId: actorId(res),
            offerId: created.id,
            details: { key: created.key, name: created.name, scope: created.scope },
          },
        });
        return created;
      });
      return res.status(201).json({ offer });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")
        return res.status(409).json({ error: "An offer with this key already exists" });
      next(error);
    }
  };

  listPrices = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const offerId = req.params.offerId as string;
      const offer = await prisma.subscriptionOffer.findUnique({ where: { id: offerId } });
      if (!offer) return res.status(404).json({ error: "Offer not found" });
      const prices = await prisma.subscriptionPrice.findMany({
        where: { offerId },
        orderBy: [{ durationDays: "asc" }, { createdAt: "desc" }],
      });
      return res.json({ prices });
    } catch (error) {
      next(error);
    }
  };

  searchUsers = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = String(req.query.q ?? "").trim();
      const limit = pageLimit(req.query.limit);
      const cursor = typeof req.query.cursor === "string" ? req.query.cursor : "";
      const users = await prisma.user.findMany({
        where: query ? {
          OR: [
            { username: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
          ],
        } : {},
        select: {
          id: true,
          username: true,
          email: true,
          isAdmin: true,
          createdAt: true,
          userSubscriptions: {
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            select: {
              id: true,
              status: true,
              startsAt: true,
              expiresAt: true,
              revokedAt: true,
              createdAt: true,
              price: {
                select: {
                  id: true,
                  amount: true,
                  currency: true,
                  durationDays: true,
                  offer: { select: { id: true, key: true, name: true, scope: true } },
                },
              },
            },
          },
        },
        orderBy: [{ username: "asc" }, { id: "asc" }],
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      const hasMore = users.length > limit;
      const page = users.slice(0, limit);
      return res.json({
        users: page.map(({ userSubscriptions, ...user }) => ({ ...user, subscriptions: userSubscriptions })),
        nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
      });
    } catch (error) {
      next(error);
    }
  };

  searchGroups = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const query = String(req.query.q ?? "").trim();
      const limit = pageLimit(req.query.limit);
      const cursor = typeof req.query.cursor === "string" ? req.query.cursor : "";
      const groups = await prisma.group.findMany({
        where: query ? {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { slug: { contains: query, mode: "insensitive" } },
          ],
        } : {},
        select: {
          id: true,
          name: true,
          slug: true,
          accessType: true,
          locked: true,
          archived: true,
          currency: true,
          createdAt: true,
          owner: { select: { id: true, username: true } },
          people: {
            orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            select: {
              id: true,
              name: true,
              inactive: true,
              user: { select: { id: true, username: true, email: true } },
            },
          },
        },
        orderBy: [{ name: "asc" }, { id: "asc" }],
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      const hasMore = groups.length > limit;
      const page = groups.slice(0, limit);
      const expenseTotals = page.length
        ? await prisma.expense.groupBy({
            by: ["groupId"],
            where: { groupId: { in: page.map((group) => group.id) }, deletedAt: null },
            _sum: { totalAmount: true },
          })
        : [];
      const totalsByGroup = new Map(expenseTotals.map(({ groupId, _sum }) => [groupId, Number(_sum.totalAmount ?? 0)]));
      return res.json({
        groups: page.map((group) => ({
          ...group,
          expenseTotal: { amount: totalsByGroup.get(group.id) ?? 0, currency: group.currency },
        })),
        nextCursor: hasMore ? page.at(-1)?.id ?? null : null,
      });
    } catch (error) {
      next(error);
    }
  };

  listSubscriptions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = pageLimit(req.query.limit);
      const cursor = typeof req.query.cursor === "string" ? req.query.cursor : "";
      const subscriptions = await prisma.subscription.findMany({
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        include: {
          price: { include: { offer: { select: { id: true, key: true, name: true, scope: true } } } },
          user: { select: { id: true, username: true, email: true } },
          group: { select: { id: true, name: true, slug: true } },
          createdBy: { select: { id: true, username: true } },
          actionCounters: { select: { action: true, totalRequests: true, dailyRequests: true, weeklyRequests: true, monthlyRequests: true } },
        },
      });
      const hasMore = subscriptions.length > limit;
      const page = subscriptions.slice(0, limit);
      return res.json({ subscriptions: page, nextCursor: hasMore ? page.at(-1)?.id ?? null : null });
    } catch (error) {
      next(error);
    }
  };

  grantSubscription = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = parse(grantSchema, req.body, res);
      if (!data) return;
      const result = await prisma.$transaction(async (tx) => {
        const price = await tx.subscriptionPrice.findUnique({
          where: { id: data.priceId },
          include: { offer: true },
        });
        if (!price || !price.active || !price.offer.active) return { error: "Active offer price not found" as const };

        const target = price.offer.scope === "USER"
          ? await tx.user.findUnique({ where: { id: data.targetId }, select: { id: true } })
          : await tx.group.findUnique({ where: { id: data.targetId }, select: { id: true } });
        if (!target) return { error: price.offer.scope === "USER" ? "User not found" : "Group not found" };

        const startsAt = new Date();
        const expiresAt = new Date(startsAt.getTime() + price.durationDays * 86_400_000);
        const subscription = await tx.subscription.create({
          data: {
            priceId: price.id,
            ...(price.offer.scope === "USER" ? { userId: data.targetId } : { groupId: data.targetId }),
            createdByUserId: actorId(res),
            startsAt,
            expiresAt,
          },
        });
        await tx.subscriptionAuditLog.create({
          data: {
            action: SubscriptionAuditAction.SUBSCRIPTION_GRANTED,
            actorUserId: actorId(res),
            offerId: price.offerId,
            priceId: price.id,
            subscriptionId: subscription.id,
            details: { scope: price.offer.scope, targetId: data.targetId, startsAt: startsAt.toISOString(), expiresAt: expiresAt.toISOString() },
          },
        });
        return { subscription };
      });
      if ("error" in result) return res.status(404).json({ error: result.error });
      return res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  revokeSubscription = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const subscriptionId = req.params.subscriptionId as string;
      const subscription = await prisma.$transaction(async (tx) => {
        const current = await tx.subscription.findUnique({
          where: { id: subscriptionId },
          include: { price: { include: { offer: true } } },
        });
        if (!current) return null;
        if (current.status === "REVOKED") return current;
        const revokedAt = new Date();
        const updated = await tx.subscription.update({
          where: { id: subscriptionId },
          data: { status: "REVOKED", revokedAt },
        });
        await tx.subscriptionAuditLog.create({
          data: {
            action: SubscriptionAuditAction.SUBSCRIPTION_REVOKED,
            actorUserId: actorId(res),
            offerId: current.price.offerId,
            priceId: current.priceId,
            subscriptionId,
            details: { priorStatus: current.status, revokedAt: revokedAt.toISOString() },
          },
        });
        return updated;
      });
      if (!subscription) return res.status(404).json({ error: "Subscription not found" });
      return res.json({ subscription });
    } catch (error) {
      next(error);
    }
  };

  listAuditLogs = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const logs = await prisma.subscriptionAuditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: pageLimit(req.query.limit),
        include: {
          actor: { select: { id: true, username: true } },
          offer: { select: { id: true, key: true, name: true } },
          price: { select: { id: true, amount: true, currency: true, durationDays: true } },
          subscription: { select: { id: true } },
        },
      });
      return res.json({ logs });
    } catch (error) {
      next(error);
    }
  };
}

export const administrationService = new AdministrationService();
