import type { Group } from "@prisma/client";
import { prisma } from "../core.js";
import type { GroupWithDetails } from "../utils.js";

/**
 * Isti podaci kao `prisma.group.findUnique({ include: groupDetailsInclude })`, ali u jednom krugu do baze.
 *
 * Prisma s `include` učitava razinu po razinu (grupa → računi → stavke → udjeli → osobe), pa svaka
 * razina čeka prethodnu; s udaljenom bazom to je ~10 uzastopnih upita. Ovdje se sve tablice dohvate
 * odjednom (paralelno, filtrirano po grupi) i slože u memoriji u potpuno isti oblik i redoslijed.
 */
export async function loadGroupDetails(group: Group): Promise<GroupWithDetails> {
  const live = { groupId: group.id, deletedAt: null };
  const openDraft = { groupId: group.id, confirmedExpenseId: null };
  const [people, expenses, payers, items, itemShares, shares, history, drafts, draftPayers, draftItems, draftItemShares] = await Promise.all([
    prisma.person.findMany({ where: { groupId: group.id }, orderBy: { createdAt: "asc" } }),
    prisma.expense.findMany({ where: live, orderBy: { createdAt: "desc" } }),
    prisma.expensePayer.findMany({ where: { expense: live } }),
    prisma.expenseItem.findMany({ where: { expense: live }, orderBy: { ordinalNumber: "asc" } }),
    prisma.expenseItemShare.findMany({ where: { item: { expense: live } } }),
    prisma.expenseShare.findMany({ where: { expense: live } }),
    prisma.history.findMany({ where: { groupId: group.id }, orderBy: { createdAt: "desc" } }),
    prisma.expenseDraft.findMany({ where: openDraft, orderBy: { createdAt: "desc" } }),
    prisma.expenseDraftPayer.findMany({ where: { draft: openDraft } }),
    prisma.expenseDraftItem.findMany({ where: { draft: openDraft }, orderBy: { ordinalNumber: "asc" } }),
    prisma.expenseDraftItemShare.findMany({ where: { item: { draft: openDraft } } }),
  ]);
  // Osobe na računima su uvijek iz iste grupe; za svaki slučaj dohvati one kojih nema na popisu.
  const byId = new Map(people.map((p) => [p.id, p]));
  const missing = [...new Set([...payers, ...itemShares, ...shares].map((x) => x.personId).filter((id) => !byId.has(id)))];
  if (missing.length) for (const p of await prisma.person.findMany({ where: { id: { in: missing } } })) byId.set(p.id, p);
  const person = (id: string) => byId.get(id)!;
  const groupBy = <T, K extends keyof T>(rows: T[], key: K) => {
    const m = new Map<unknown, T[]>();
    for (const r of rows) { const k = r[key]; const list = m.get(k); if (list) list.push(r); else m.set(k, [r]); }
    return (k: unknown) => m.get(k) ?? [];
  };
  const payersOf = groupBy(payers, "expenseId"), itemsOf = groupBy(items, "expenseId"), itemSharesOf = groupBy(itemShares, "itemId"), sharesOf = groupBy(shares, "expenseId");
  const dPayersOf = groupBy(draftPayers, "draftId"), dItemsOf = groupBy(draftItems, "draftId"), dItemSharesOf = groupBy(draftItemShares, "itemId");
  return {
    ...group,
    people,
    expenses: expenses.map((e) => ({
      ...e,
      payers: payersOf(e.id).map((p) => ({ ...p, person: person(p.personId) })),
      items: itemsOf(e.id).map((i) => ({ ...i, shares: itemSharesOf(i.id).map((s) => ({ ...s, person: person(s.personId) })) })),
      shares: sharesOf(e.id).map((s) => ({ ...s, person: person(s.personId) })),
    })),
    history,
    draftExpenses: drafts.map((d) => ({
      ...d,
      payers: dPayersOf(d.id),
      items: dItemsOf(d.id).map((i) => ({ ...i, shares: dItemSharesOf(i.id) })),
    })),
  };
}
