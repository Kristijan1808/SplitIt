import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { getJwtSecret, passwordStamp, prisma, signToken } from "../core.js";
import { sessionRefresh } from "./session-refresh.js";

const user = { id: "u1", username: "ana", passwordHash: "hash-1" };
function run(token?: string) {
  const req: any = { headers: token ? { authorization: `Bearer ${token}` } : {} };
  const headers: Record<string, string> = {};
  const res: any = { setHeader: (k: string, v: string) => { headers[k] = v; } };
  let nextCalled = false;
  return sessionRefresh(req, res, () => { nextCalled = true; }).then(() => ({ req, headers, nextCalled }));
}
async function withUser<T>(row: typeof user | null, fn: () => Promise<T>) {
  const old = prisma.user.findUnique;
  (prisma.user as any).findUnique = async () => row;
  try { return await fn(); } finally { (prisma.user as any).findUnique = old; }
}
const aged = (claims: object, hoursAgo: number) =>
  jwt.sign({ ...claims, iat: Math.floor(Date.now() / 1000) - hoursAgo * 3600 }, getJwtSecret(), { algorithm: "HS256", expiresIn: "7d" });

test("bez tokena: ništa se ne mijenja", async () => {
  const r = await run();
  assert.equal(r.nextCalled, true);
  assert.deepEqual(r.headers, {});
});

test("svjež token: nema obnove ni upita bazi", async () => {
  const r = await withUser(null, () => run(signToken(user, user.passwordHash)));
  assert.equal(r.nextCalled, true);
  assert.deepEqual(r.headers, {});
  assert.ok(r.req.headers.authorization);
});

test("token stariji od dana: izdaje se novi", async () => {
  const old = aged({ userId: user.id, username: user.username, pv: passwordStamp(user.passwordHash) }, 30);
  const r = await withUser(user, () => run(old));
  assert.ok(r.headers["X-SplitIt-Token"]);
  assert.notEqual(r.headers["X-SplitIt-Token"], old);
  assert.ok(r.req.headers.authorization);
});

test("stari token bez otiska lozinke (prije nadogradnje) odmah se zamijeni", async () => {
  const legacy = aged({ userId: user.id, username: user.username }, 1);
  const r = await withUser(user, () => run(legacy));
  const fresh = jwt.decode(r.headers["X-SplitIt-Token"]) as jwt.JwtPayload;
  assert.equal(fresh.pv, passwordStamp(user.passwordHash));
});

test("promijenjena lozinka: prijava istječe", async () => {
  const old = aged({ userId: user.id, username: user.username, pv: passwordStamp("stara") }, 30);
  const r = await withUser(user, () => run(old));
  assert.equal(r.headers["X-SplitIt-Auth"], "expired");
  assert.equal(r.req.headers.authorization, undefined);
  assert.equal(r.nextCalled, true);
});

test("obrisan račun: prijava istječe", async () => {
  const old = aged({ userId: user.id, username: user.username, pv: passwordStamp(user.passwordHash) }, 30);
  const r = await withUser(null, () => run(old));
  assert.equal(r.headers["X-SplitIt-Auth"], "expired");
});

test("krivotvoren ili istekao token: prijava istječe", async () => {
  const forged = jwt.sign({ userId: "u1", username: "ana" }, "drugi-tajni-kljuc");
  assert.equal((await run(forged)).headers["X-SplitIt-Auth"], "expired");
  const expired = jwt.sign({ userId: "u1", username: "ana", exp: Math.floor(Date.now() / 1000) - 10 }, getJwtSecret());
  assert.equal((await run(expired)).headers["X-SplitIt-Auth"], "expired");
});
