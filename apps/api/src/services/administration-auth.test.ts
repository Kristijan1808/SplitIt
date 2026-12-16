import test from "node:test";
import assert from "node:assert/strict";
import type { NextFunction, Request, Response } from "express";
import { signToken, prisma } from "../core.js";
import { requireGlobalAdmin } from "./administration-auth.js";

const request = (token?: string) => ({
  headers: token ? { authorization: `Bearer ${token}` } : {},
}) as Request;

const response = () => {
  const result: { statusCode: number; body: unknown; locals: Record<string, unknown> } = {
    statusCode: 200,
    body: undefined,
    locals: {},
  };
  const res = {
    locals: result.locals,
    status(code: number) {
      result.statusCode = code;
      return this;
    },
    json(body: unknown) {
      result.body = body;
      return this;
    },
  };
  return { result, res: res as unknown as Response };
};

test("global administration rejects missing authentication", async () => {
  const { result, res } = response();
  let continued = false;
  await requireGlobalAdmin(request(), res, (() => { continued = true; }) as NextFunction);
  assert.equal(result.statusCode, 401);
  assert.equal(continued, false);
});

test("global administration checks the persisted admin flag", async () => {
  const original = prisma.user.findUnique;
  const token = signToken({ id: "admin-candidate", username: "admin" }, "hash");
  try {
    (prisma.user as any).findUnique = async () => ({ id: "admin-candidate", isAdmin: false });
    const denied = response();
    let continued = false;
    await requireGlobalAdmin(request(token), denied.res, (() => { continued = true; }) as NextFunction);
    assert.equal(denied.result.statusCode, 403);
    assert.equal(continued, false);

    (prisma.user as any).findUnique = async () => ({ id: "admin-candidate", isAdmin: true });
    const allowed = response();
    await requireGlobalAdmin(request(token), allowed.res, (() => { continued = true; }) as NextFunction);
    assert.equal(continued, true);
    assert.equal(allowed.result.locals.adminUserId, "admin-candidate");
  } finally {
    (prisma.user as any).findUnique = original;
  }
});
