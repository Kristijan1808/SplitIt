import test from "node:test";
import assert from "node:assert/strict";
import { prisma } from "../core.js";
import { linkMixedIdentity, participantIdentity } from "./participant-identity.js";
import { groupService } from "./group.service.js";
import { signToken } from "../core.js";

const person = (over: Partial<{ id: string; userId: string | null; identityKey: string | null; inactive: boolean }>) =>
  ({ id: "p1", userId: null, identityKey: "guest:racunalo", inactive: false, ...over });

async function withUpdate<T>(fn: (calls: unknown[]) => Promise<T>) {
  const calls: unknown[] = [];
  const old = prisma.person.updateMany;
  (prisma.person as any).updateMany = async (args: unknown) => { calls.push(args); return { count: 1 }; };
  try { return await fn(calls); } finally { (prisma.person as any).updateMany = old; }
}

test("mješovita grupa: ime odabrano na ovom uređaju poveže se s računom", async () => {
  await withUpdate(async (calls) => {
    const people = [person({})];
    await linkMixedIdentity({ id: "g", accessType: "MIXED" }, "u1", ["guest:racunalo"], people);
    assert.equal(calls.length, 1);
    assert.equal(people[0].userId, "u1");
    // nakon toga te prepozna i drugi uređaj (drugi ključ) s istim računom
    assert.equal(participantIdentity(people[0], "MIXED", "u1", ["guest:mobitel"]).mine, true);
    assert.equal(participantIdentity(people[0], "MIXED", "u2", ["guest:mobitel"]).mine, false);
  });
});

test("grupa bez prijave: ime ostaje samo uz uređaj", async () => {
  await withUpdate(async (calls) => {
    const people = [person({})];
    await linkMixedIdentity({ id: "g", accessType: "ANONYMOUS_ONLY" }, "u1", ["guest:racunalo"], people);
    assert.equal(calls.length, 0);
    assert.equal(participantIdentity(people[0], "ANONYMOUS_ONLY", "u1", ["guest:mobitel"]).mine, false);
  });
});

test("ne veže tuđe ime ni drugo ime ako račun već ima ime u grupi", async () => {
  await withUpdate(async (calls) => {
    await linkMixedIdentity({ id: "g", accessType: "MIXED" }, "u1", ["guest:mobitel"], [person({})]);
    await linkMixedIdentity({ id: "g", accessType: "MIXED" }, "u1", ["guest:racunalo"], [person({}), person({ id: "p2", userId: "u1", identityKey: null })]);
    await linkMixedIdentity({ id: "g", accessType: "MIXED" }, undefined, ["guest:racunalo"], [person({})]);
    assert.equal(calls.length, 0);
  });
});

test("Moje grupe s računa ne vraćaju grupe bez prijave", async () => {
  const old = prisma.group.findMany;
  let where: any;
  (prisma.group as any).findMany = async (args: any) => { where = args.where; return []; };
  try {
    const req: any = { headers: { authorization: "Bearer " + signToken({ id: "u1", username: "ana" }, "h") }, get: () => undefined };
    await groupService.listForUser(req);
    assert.deepEqual(where.accessType, { not: "ANONYMOUS_ONLY" });
  } finally { (prisma.group as any).findMany = old; }
});
