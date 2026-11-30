import { PrismaClient, Prisma } from "@prisma/client";
import "dotenv/config";
import jwt from "jsonwebtoken";
import { createHash } from "node:crypto";
import type { Request } from "express";


export const prisma = new PrismaClient({
  log: [{ emit: "event", level: "query" }],
  // Spremanje računa (stavke, udjeli, platitelji) je jedna transakcija od ~20 upita. Kad je baza
  // daleko (300+ ms po upitu), zadanih 5 s nije dovoljno pa transakcija istekne i API vrati 500.
  transactionOptions: { maxWait: 10_000, timeout: 30_000 }
});

export type AuthUser = { id: string; username: string };

export const normalizeUsername = (username: string) => username.trim().toLowerCase();

export function getJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (process.env.NODE_ENV === "production") {
    throw new Error("JWT_SECRET must be configured in production");
  }
  return "dev-secret-change-me";
}

/** Koliko dana vrijedi prijava bez korištenja aplikacije (AUTH_TOKEN_DAYS u .env, zadano 7). */
export const TOKEN_DAYS = Math.min(90, Math.max(1, Number(process.env.AUTH_TOKEN_DAYS) || 7));
/** Kratki otisak hasha lozinke: kad se lozinka promijeni, stari tokeni se više ne obnavljaju. */
export const passwordStamp = (passwordHash: string) =>
  createHash("sha256").update(passwordHash).digest("base64url").slice(0, 12);

export function signToken(user: AuthUser, passwordHash: string) {
  return jwt.sign(
    { userId: user.id, username: user.username, pv: passwordStamp(passwordHash) },
    getJwtSecret(),
    { algorithm: "HS256", expiresIn: `${TOKEN_DAYS}d` },
  );
}

export async function createToken(user: AuthUser) {
  const row = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  return signToken(user, row?.passwordHash ?? "");
}

export function getUserFromRequest(req: Request): AuthUser | null {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) return null;

  try {
    const payload = jwt.verify(
      authorization.slice(7),
      getJwtSecret(),
      { algorithms: ["HS256"] },
    );
    if (typeof payload === "string" || typeof payload.userId !== "string" || typeof payload.username !== "string") {
      return null;
    }
    return { id: payload.userId, username: payload.username };
  } catch {
    return null;
  }
}

prisma.$on("query", (event) => {
  console.info(`[db] ${event.duration}ms ${event.query}`);
});


export const calculateEqualShares = (amount: number, personIds: string[]) => {
  if (personIds.length === 0) return [];

  const cents = Math.round(amount * 100);
  return personIds.map(
    (_, index) =>
      (Math.floor(cents / personIds.length) +
        (index < cents % personIds.length ? 1 : 0)) /
      100,
  );
};

export type ItemShareInput = {
  personId: string;
  amount?: number;
};

export type ItemInput = {
  price: number;
  shares: ItemShareInput[];
};

export const buildItemShares = (item: ItemInput) => {
  if (item.shares.length === 0) return [];

  const hasExplicitAmount = item.shares.some(
    (share) => share.amount !== undefined,
  );

  if (!hasExplicitAmount) {
    const amounts = calculateEqualShares(
      item.price,
      item.shares.map((share) => share.personId),
    );

    return item.shares.map((share, index) => ({
      personId: share.personId,
      amount: amounts[index],
    }));
  }

  if (item.shares.some((share) => share.amount === undefined)) {
    throw new Error(
      "Either all item share amounts must be provided or all must be omitted",
    );
  }

  const total = item.shares.reduce(
    (sum, share) => sum + Number(share.amount),
    0,
  );

  if (!moneyEqual(total, item.price)) {
    throw new Error(
      `Item shares (${total.toFixed(2)}) must equal item price (${item.price.toFixed(2)})`,
    );
  }

  return item.shares.map((share) => ({
    personId: share.personId,
    amount: roundMoney(share.amount as number),
  }));
};

export const aggregateExpenseShares = (
  items: Array<{
    shares: Array<{
      personId: string;
      amount: number | Prisma.Decimal;
    }>;
  }>,
) => {
  const totals = new Map<string, number>();

  for (const item of items) {
    for (const share of item.shares) {
      const current = totals.get(share.personId) ?? 0;
      totals.set(share.personId, roundMoney(current + Number(share.amount)));
    }
  }

  return [...totals.entries()].map(([personId, amount]) => ({
    personId,
    amount: roundMoney(amount),
  }));
};

export const roundMoney = (value: number) => Number(value.toFixed(2));

export const moneyEqual = (a: number, b: number) => Math.abs(a - b) < 0.01;

