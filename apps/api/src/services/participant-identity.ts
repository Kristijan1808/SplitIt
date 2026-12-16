import { prisma } from "../core.js";
// Account-only groups resolve identity from the signed-in user's membership, never the device.
export function participantIdentity(p:{userId:string|null;identityKey:string|null},access:string,userId:string|undefined,keys:string[]){
 const byAccount=!!p.userId && p.userId===userId;
 return {claimed:!!p.userId||!!p.identityKey,accountLinked:!!p.userId,mine:byAccount||(access!=="REGISTERED_ONLY"&&!p.userId&&!!p.identityKey&&keys.includes(p.identityKey))};
}

export function canActAsParticipant(p:{userId:string|null;identityKey:string|null},access:string,userId:string|undefined,keys:string[]){
 return participantIdentity(p,access,userId,keys).mine||(!userId&&access!=="REGISTERED_ONLY"&&!p.userId);
}

/** Profilne slike računa povezanih sa sudionicima (sudionici bez računa nemaju sliku). */
export async function accountAvatars(people:{userId:string|null}[]):Promise<Map<string,string>>{
 const ids=[...new Set(people.map(p=>p.userId).filter((id):id is string=>!!id))];
 if(!ids.length)return new Map();
 const users=await prisma.user.findMany({where:{id:{in:ids}},select:{id:true,avatarImage:true}});
 return new Map(users.filter(u=>u.avatarImage).map(u=>[u.id,u.avatarImage as string]));
}

/**
 * Mješovita grupa: ime koje je prijavljeni korisnik odabrao na ovom uređaju (prije nego što se ime
 * vezalo uz račun) jednom se poveže s računom, da ga prepozna i na drugim uređajima.
 * Mijenja proslijeđeni popis (userId) da odgovor odmah bude točan.
 */
export async function linkMixedIdentity(group:{id:string;accessType:string},userId:string|undefined,keys:string[],people:{id:string;userId:string|null;identityKey:string|null;inactive:boolean}[]){
 if(group.accessType!=="MIXED"||!userId||people.some(p=>p.userId===userId))return;
 const mine=people.find(p=>!p.userId&&!p.inactive&&!!p.identityKey&&keys.includes(p.identityKey));
 if(!mine)return;
 const done=await prisma.person.updateMany({where:{id:mine.id,groupId:group.id,userId:null},data:{userId}}).catch(()=>({count:0}));
 if(done.count)mine.userId=userId;
}
