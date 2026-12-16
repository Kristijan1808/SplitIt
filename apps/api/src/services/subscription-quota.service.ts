import { randomUUID } from "node:crypto";
import {
  SubscriptionAction,
  SubscriptionActionRequestStatus,
  SubscriptionScope,
  SubscriptionStatus,
  type Prisma,
} from "@prisma/client";
import type { Request } from "express";
import { getUserFromRequest, prisma } from "../core.js";
import { ensureCanEditGroup } from "./access.service.js";
import { isSubscriptionAction, type SubscriptionActionName } from "./subscription-action-map.js";

type Limits = { dailyLimit: number | null; weeklyLimit: number | null; monthlyLimit: number | null };
type WindowStarts = { daily: Date; weekly: Date; monthly: Date };
type QuotaCandidate = {
  id: string;
  scope: SubscriptionScope;
  limits: Limits;
  counts: { daily: number; weekly: number; monthly: number; total: number };
};
export type ActionPermission = {
  action: SubscriptionActionName;
  allowed: boolean;
  reason?: "SUBSCRIPTION_REQUIRED" | "SUBSCRIPTION_LIMIT_REACHED";
  dailyRemaining: number | null;
  weeklyRemaining: number | null;
  monthlyRemaining: number | null;
  totalRequests: number;
};
export type QuotaReservation = { requestId: string };

export class SubscriptionActionError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: "SUBSCRIPTION_REQUIRED" | "SUBSCRIPTION_LIMIT_REACHED" | "INVALID_SUBSCRIPTION_ACTION",
  ) {
    super(message);
    this.name = "SubscriptionActionError";
  }
}

export function getQuotaWindowStarts(now: Date): WindowStarts {
  const daily = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const weekOffset = (now.getUTCDay() + 6) % 7;
  const weekly = new Date(daily);
  weekly.setUTCDate(weekly.getUTCDate() - weekOffset);
  const monthly = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  return { daily, weekly, monthly };
}

function remaining(limit: number | null, used: number) {
  return limit === null ? null : Math.max(0, limit - used);
}

function combinedRemaining(
  candidates: QuotaCandidate[],
  pending: Array<{ daily: number; weekly: number; monthly: number }>,
  field: keyof Limits,
  count: "daily" | "weekly" | "monthly",
) {
  if (candidates.some((candidate) => candidate.limits[field] === null)) return null;
  return candidates.reduce(
    (sum, candidate, index) =>
      sum + remaining(candidate.limits[field], candidate.counts[count] + pending[index][count])!,
    0,
  );
}

export function hasQuotaForCandidate(
  limits: Limits,
  counts: { daily: number; weekly: number; monthly: number },
  pending: { daily: number; weekly: number; monthly: number },
) {
  return (
    (limits.dailyLimit === null || counts.daily + pending.daily < limits.dailyLimit) &&
    (limits.weeklyLimit === null || counts.weekly + pending.weekly < limits.weeklyLimit) &&
    (limits.monthlyLimit === null || counts.monthly + pending.monthly < limits.monthlyLimit)
  );
}

function subscriptionTargetFilter(groupId: string, userId?: string) {
  return {
    OR: [
      { groupId },
      ...(userId ? [{ userId }] : []),
    ],
  };
}

async function groupForRequest(req: Request, slug: string) {
  const group = await prisma.group.findUnique({
    where: { slug },
    select: { id: true, slug: true, ownerUserId: true, accessType: true, locked: true, archived: true },
  });
  if (!group) throw Object.assign(new Error("Group not found"), { status: 404 });
  const access = await ensureCanEditGroup(group, req);
  if (!access.allowed) throw Object.assign(new Error(access.error ?? "Group access required"), { status: access.status });
  return group;
}

async function eligibleSubscriptions(
  db: Prisma.TransactionClient | typeof prisma,
  action: SubscriptionActionName,
  groupId: string,
  userId: string | undefined,
  now: Date,
) {
  const subscriptions = await db.subscription.findMany({
    where: {
      status: SubscriptionStatus.ACTIVE,
      startsAt: { lte: now },
      expiresAt: { gt: now },
      ...subscriptionTargetFilter(groupId, userId),
    },
    include: {
      price: {
        include: {
          offer: {
            include: { capabilities: { where: { action: action as SubscriptionAction } } },
          },
        },
      },
    },
  });

  return subscriptions.flatMap((subscription) => {
    const capability = subscription.price.offer.capabilities[0];
    if (!capability) return [];
    const scope = subscription.groupId === groupId ? SubscriptionScope.GROUP : SubscriptionScope.USER;
    return [{
      id: subscription.id,
      scope,
      limits: {
        dailyLimit: capability.dailyLimit,
        weeklyLimit: capability.weeklyLimit,
        monthlyLimit: capability.monthlyLimit,
      },
    }];
  });
}

async function readCounters(
  subscriptionIds: string[],
  action: SubscriptionActionName,
  windows: WindowStarts,
) {
  const records = await prisma.subscriptionActionCounter.findMany({
    where: { subscriptionId: { in: subscriptionIds }, action: action as SubscriptionAction },
  });
  const bySubscription = new Map(records.map((record) => [record.subscriptionId, record]));
  return subscriptionIds.map((id) => {
    const record = bySubscription.get(id);
    if (!record) return { id, daily: 0, weekly: 0, monthly: 0, total: 0 };
    return {
      id,
      daily: record.dailyWindowStart.getTime() === windows.daily.getTime() ? record.dailyRequests : 0,
      weekly: record.weeklyWindowStart.getTime() === windows.weekly.getTime() ? record.weeklyRequests : 0,
      monthly: record.monthlyWindowStart.getTime() === windows.monthly.getTime() ? record.monthlyRequests : 0,
      total: record.totalRequests,
    };
  });
}

async function readPendingCounts(
  subscriptionId: string,
  action: SubscriptionActionName,
  windows: WindowStarts,
) {
  const earliest = windows.weekly < windows.monthly ? windows.weekly : windows.monthly;
  const pending = await prisma.subscriptionActionRequest.findMany({
    where: {
      subscriptionId,
      action: action as SubscriptionAction,
      status: SubscriptionActionRequestStatus.PENDING,
      startedAt: { gte: earliest },
    },
    select: { startedAt: true },
  });
  return {
    daily: pending.filter((entry) => entry.startedAt >= windows.daily).length,
    weekly: pending.filter((entry) => entry.startedAt >= windows.weekly).length,
    monthly: pending.filter((entry) => entry.startedAt >= windows.monthly).length,
  };
}

export class SubscriptionQuotaService {
  checkPermission = async (
    req: Request,
    actionValue: unknown,
    groupSlug: string,
  ): Promise<ActionPermission> => {
    if (!isSubscriptionAction(actionValue))
      throw new SubscriptionActionError("Unsupported subscription action", 400, "INVALID_SUBSCRIPTION_ACTION");
    const group = await groupForRequest(req, groupSlug);
    const user = getUserFromRequest(req);
    const now = new Date();
    const eligible = await eligibleSubscriptions(prisma, actionValue, group.id, user?.id, now);
    const windows = getQuotaWindowStarts(now);
    const counters = await readCounters(eligible.map((entry) => entry.id), actionValue, windows);
    const candidates: QuotaCandidate[] = eligible.map((entry, index) => ({
      ...entry,
      counts: counters[index],
    }));
    const pendingCounts = await Promise.all(candidates.map((candidate) =>
      readPendingCounts(candidate.id, actionValue, windows),
    ));
    const allowed = candidates.some((candidate, index) =>
      hasQuotaForCandidate(candidate.limits, candidate.counts, pendingCounts[index]),
    );
    const usageSubscriptions = await prisma.subscription.findMany({
      where: subscriptionTargetFilter(group.id, user?.id),
      select: { id: true },
    });
    const totals = usageSubscriptions.length
      ? await prisma.subscriptionActionCounter.aggregate({
          where: {
            subscriptionId: { in: usageSubscriptions.map((subscription) => subscription.id) },
            action: actionValue as SubscriptionAction,
          },
          _sum: { totalRequests: true },
        })
      : null;
    return {
      action: actionValue,
      allowed,
      ...(!allowed ? { reason: candidates.length ? "SUBSCRIPTION_LIMIT_REACHED" as const : "SUBSCRIPTION_REQUIRED" as const } : {}),
      dailyRemaining: combinedRemaining(candidates, pendingCounts, "dailyLimit", "daily"),
      weeklyRemaining: combinedRemaining(candidates, pendingCounts, "weeklyLimit", "weekly"),
      monthlyRemaining: combinedRemaining(candidates, pendingCounts, "monthlyLimit", "monthly"),
      totalRequests: totals?._sum.totalRequests ?? 0,
    };
  };

  reserve = async (
    req: Request,
    actionValue: unknown,
    groupSlug: string,
  ): Promise<QuotaReservation> => {
    if (!isSubscriptionAction(actionValue))
      throw new SubscriptionActionError("Unsupported subscription action", 400, "INVALID_SUBSCRIPTION_ACTION");
    const group = await groupForRequest(req, groupSlug);
    const user = getUserFromRequest(req);
    const now = new Date();
    const windows = getQuotaWindowStarts(now);
    const leaseExpiresAt = new Date(now.getTime() + 5 * 60_000);
    const requestId = randomUUID();

    const outcome = await prisma.$transaction(async (tx) => {
      const eligible = await eligibleSubscriptions(tx, actionValue, group.id, user?.id, now);
      if (!eligible.length) return "SUBSCRIPTION_REQUIRED" as const;

      const counters = new Map<string, string>();
      for (const candidate of [...eligible].sort((a, b) => a.id.localeCompare(b.id))) {
        const counter = await tx.subscriptionActionCounter.upsert({
          where: { subscriptionId_action: { subscriptionId: candidate.id, action: actionValue as SubscriptionAction } },
          create: {
            subscriptionId: candidate.id,
            action: actionValue as SubscriptionAction,
            dailyWindowStart: windows.daily,
            weeklyWindowStart: windows.weekly,
            monthlyWindowStart: windows.monthly,
          },
          update: {},
        });
        counters.set(candidate.id, counter.id);
        await tx.$queryRaw`SELECT "id" FROM "subscription_action_counters" WHERE "id" = ${counter.id} FOR UPDATE`;
      }

      const usable: Array<{ candidate: typeof eligible[number]; counter: Awaited<ReturnType<typeof tx.subscriptionActionCounter.findUniqueOrThrow>> }> = [];
      for (const candidate of eligible) {
        const counterId = counters.get(candidate.id)!;
        const counter = await tx.subscriptionActionCounter.findUniqueOrThrow({ where: { id: counterId } });
        const reset = {
          ...(counter.dailyWindowStart.getTime() !== windows.daily.getTime() ? { dailyRequests: 0, dailyWindowStart: windows.daily } : {}),
          ...(counter.weeklyWindowStart.getTime() !== windows.weekly.getTime() ? { weeklyRequests: 0, weeklyWindowStart: windows.weekly } : {}),
          ...(counter.monthlyWindowStart.getTime() !== windows.monthly.getTime() ? { monthlyRequests: 0, monthlyWindowStart: windows.monthly } : {}),
        };
        let current = Object.keys(reset).length
          ? await tx.subscriptionActionCounter.update({ where: { id: counterId }, data: reset })
          : counter;
        const stale = await tx.subscriptionActionRequest.findMany({
          where: {
            subscriptionId: candidate.id,
            action: actionValue as SubscriptionAction,
            status: SubscriptionActionRequestStatus.PENDING,
            leaseExpiresAt: { lte: now },
          },
          select: { id: true, startedAt: true },
        });
        if (stale.length) {
          const staleIds = stale.map((entry) => entry.id);
          const staleDaily = stale.filter((entry) => entry.startedAt >= windows.daily).length;
          const staleWeekly = stale.filter((entry) => entry.startedAt >= windows.weekly).length;
          const staleMonthly = stale.filter((entry) => entry.startedAt >= windows.monthly).length;
          await tx.subscriptionActionRequest.updateMany({
            where: { id: { in: staleIds }, status: SubscriptionActionRequestStatus.PENDING },
            data: { status: SubscriptionActionRequestStatus.FAILED, finishedAt: now },
          });
          await tx.subscriptionActionCounter.update({
            where: { id: counterId },
            data: {
              pendingRequests: { decrement: stale.length },
              totalRequests: { increment: stale.length },
              ...(staleDaily ? { dailyRequests: { increment: staleDaily } } : {}),
              ...(staleWeekly ? { weeklyRequests: { increment: staleWeekly } } : {}),
              ...(staleMonthly ? { monthlyRequests: { increment: staleMonthly } } : {}),
            },
          });
          current = await tx.subscriptionActionCounter.findUniqueOrThrow({ where: { id: counterId } });
        }
        const earliest = windows.weekly < windows.monthly ? windows.weekly : windows.monthly;
        const pending = await tx.subscriptionActionRequest.findMany({
          where: {
            subscriptionId: candidate.id,
            action: actionValue as SubscriptionAction,
            status: SubscriptionActionRequestStatus.PENDING,
            leaseExpiresAt: { gt: now },
            startedAt: { gte: earliest },
          },
          select: { startedAt: true },
        });
        const pendingByWindow = {
          daily: pending.filter((entry) => entry.startedAt >= windows.daily).length,
          weekly: pending.filter((entry) => entry.startedAt >= windows.weekly).length,
          monthly: pending.filter((entry) => entry.startedAt >= windows.monthly).length,
        };
        const counted: QuotaCandidate = {
          ...candidate,
          counts: { daily: current.dailyRequests, weekly: current.weeklyRequests, monthly: current.monthlyRequests, total: current.totalRequests },
        };
        if (hasQuotaForCandidate(counted.limits, counted.counts, pendingByWindow))
          usable.push({ candidate, counter: current });
      }

      const selected = usable.sort((a, b) => {
        if (a.candidate.scope !== b.candidate.scope)
          return a.candidate.scope === SubscriptionScope.GROUP ? -1 : 1;
        return a.candidate.id.localeCompare(b.candidate.id);
      })[0];
      if (!selected) return "SUBSCRIPTION_LIMIT_REACHED" as const;

      await tx.subscriptionActionCounter.update({
        where: { id: selected.counter.id },
        data: { pendingRequests: { increment: 1 } },
      });
      await tx.subscriptionActionRequest.create({
        data: {
          requestId,
          subscriptionId: selected.candidate.id,
          counterId: selected.counter.id,
          action: actionValue as SubscriptionAction,
          actorUserId: user?.id,
          groupId: group.id,
          startedAt: now,
          leaseExpiresAt,
        },
      });
      return "RESERVED" as const;
    });

    if (outcome === "SUBSCRIPTION_REQUIRED")
      throw new SubscriptionActionError(
        "A valid subscription is required to scan or upload a bill image.",
        403,
        "SUBSCRIPTION_REQUIRED",
      );
    if (outcome === "SUBSCRIPTION_LIMIT_REACHED")
      throw new SubscriptionActionError(
        "The scan/upload allowance for this subscription has been reached.",
        403,
        "SUBSCRIPTION_LIMIT_REACHED",
      );
    return { requestId };
  };

  finish = async (reservation: QuotaReservation, succeeded: boolean) => {
    const now = new Date();
    await prisma.$transaction(async (tx) => {
      const request = await tx.subscriptionActionRequest.findUnique({
        where: { requestId: reservation.requestId },
      });
      if (!request || request.status !== SubscriptionActionRequestStatus.PENDING) return;
      await tx.$queryRaw`SELECT "id" FROM "subscription_action_counters" WHERE "id" = ${request.counterId} FOR UPDATE`;
      const requestWindows = getQuotaWindowStarts(request.startedAt);
      const counter = await tx.subscriptionActionCounter.findUniqueOrThrow({ where: { id: request.counterId } });
      await tx.subscriptionActionCounter.update({
        where: { id: counter.id },
        data: {
          pendingRequests: { decrement: 1 },
          totalRequests: { increment: 1 },
          ...(counter.dailyWindowStart.getTime() === requestWindows.daily.getTime()
            ? { dailyRequests: { increment: 1 } }
            : {}),
          ...(counter.weeklyWindowStart.getTime() === requestWindows.weekly.getTime()
            ? { weeklyRequests: { increment: 1 } }
            : {}),
          ...(counter.monthlyWindowStart.getTime() === requestWindows.monthly.getTime()
            ? { monthlyRequests: { increment: 1 } }
            : {}),
        },
      });
      await tx.subscriptionActionRequest.update({
        where: { id: request.id },
        data: {
          status: succeeded ? SubscriptionActionRequestStatus.COMPLETED : SubscriptionActionRequestStatus.FAILED,
          finishedAt: now,
        },
      });
    });
  };
}

export const subscriptionQuotaService = new SubscriptionQuotaService();
