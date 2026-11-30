import { preserveDeviceAccess } from "./device-access.js";
import type { GroupMember, GroupSession } from "@prisma/client";
import type { Request } from "express";
import { getUserFromRequest, prisma } from "../core.js";
import { billKeys } from "./bill-permissions.js";
export type GroupAccess = {id:string;accessType:string;ownerUserId?:string|null;locked?:boolean;archived?:boolean};
type Prefetched={sessions:GroupSession[];member:GroupMember|null};
/** `known`: sesije uređaja i članstvo koje je pozivatelj već dohvatio (štedi dva upita). */
export async function ensureCanViewGroup(group:GroupAccess,req:Request,known?:Prefetched) {
 const keys=billKeys(req),user=getUserFromRequest(req);
 const moved=await preserveDeviceAccess(group.id,keys,known?.sessions);
 // Ako je stari pristup upravo prebačen na ovaj uređaj, sesije su se promijenile pa ih dohvati ponovno.
 const sessions=known&&!moved?known.sessions:await prisma.groupSession.findMany({where:{groupId:group.id,key:{in:keys}}});
 const session=sessions[0]??null;
 const member=known?known.member:user?await prisma.groupMember.findUnique({where:{groupId_userId:{groupId:group.id,userId:user.id}}}):null;
 const registered=!!member||(!!user&&group.ownerUserId===user.id);
 // "Samo anonimni": ulaz je kodom i lozinkom bez računa. Uređaj koji je već u grupi (sesija uređaja)
 // zadržava pristup i nakon prijave; prijavljeni bez te sesije i dalje ne mogu ući.
 const allowed=group.accessType==="REGISTERED_ONLY"?registered:group.accessType==="ANONYMOUS_ONLY"?!!session||(!!user&&group.ownerUserId===user.id):registered||!!session;
 return {allowed,sessions,status:allowed?200:403,error:allowed?null:group.accessType==="REGISTERED_ONLY"?"Sign in and join this group to access it.":"Ponovno se pridruži grupi kodom i lozinkom."};
}
export async function ensureCanEditGroup(group:GroupAccess,req:Request){
 const access=await ensureCanViewGroup(group,req);
 if(!access.allowed)return access;
 if(group.locked || group.archived)return {...access,allowed:false,status:423,error:"Grupa je zaključana ili arhivirana."};
 return access;
}
