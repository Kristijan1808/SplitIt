import type { RequestHandler } from "express";
import {participantIdentity,accountAvatars,linkMixedIdentity} from "./participant-identity.js";
import { prisma,getUserFromRequest } from "../core.js";
import { serializeGroup } from "../utils.js";
import { loadGroupDetails } from "./group-details.js";
import { billKeys } from "./bill-permissions.js";
import { calculateBalances } from "./balance-domain.js";

export const groupSnapshot: RequestHandler = async (req, res, next) => {
  try {
    const group = res.locals.group;
    const keys = billKeys(req);
    const user=getUserFromRequest(req);
    // Sve u jednom krugu do baze (umjesto ~10 uzastopnih upita) — vidi group-details.ts.
    const [details, selections, transfers, sessions, avatarUsers] = await Promise.all([
      loadGroupDetails(group),
      prisma.draftSelection.findMany({
        where: { draft: { groupId: group.id, confirmedExpenseId: null } }
      }),
      prisma.settlementTransfer.findMany({
        where: { groupId: group.id },
        orderBy: { createdAt: "desc" }
      }),
      prisma.groupSession.findMany({ where: { groupId: group.id } }),
      prisma.user.findMany({ where: { people: { some: { groupId: group.id } } }, select: { id: true, avatarImage: true } })
    ]);

    // Existing members from older groups may not have an account-linked participant yet.
    let avatars = new Map(avatarUsers.filter((u) => u.avatarImage).map((u) => [u.id, u.avatarImage as string]));
    // Mješovita grupa: ime odabrano na ovom uređaju poveže se s računom (vidi linkMixedIdentity).
    await linkMixedIdentity(group,user?.id,keys,details.people);
    if(group.accessType==="REGISTERED_ONLY" && user && !details.people.some(p=>p.userId===user.id)){
      const linked=await prisma.person.upsert({where:{groupId_userId:{groupId:group.id,userId:user.id}},create:{groupId:group.id,userId:user.id,name:user.username},update:{}});
      details.people.push(linked);
      avatars = await accountAvatars(details.people);
    }
    res.json({
      group: serializeGroup(details),
      drafts: [],
      history: details.history,
      settlements: calculateBalances(
        details.people,
        details.expenses,
        transfers.filter((transfer) => !transfer.voidedAt)
      ),
      workflow: {
        avatar: group.avatar,
        archived: group.archived,
        canAdmin: res.locals.admin,
        canOwn: res.locals.owner,
        people: details.people.map((person) => ({
          id: person.id,
          name: person.name,
          role: sessions.find((session) => session.key === person.identityKey)?.role ?? "MEMBER",
          inactive: person.inactive,
          avatar: person.userId ? avatars.get(person.userId) ?? null : null,
          ...participantIdentity(person,group.accessType,user?.id,keys)
        })),
        selections,
        transfers: transfers.map((transfer) => ({
          ...transfer,
          amount: Number(transfer.amount)
        }))
      }
    });
  } catch (error) {
    next(error);
  }
};