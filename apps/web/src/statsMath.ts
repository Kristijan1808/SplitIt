// Izračuni za statistiku — ISTA datoteka kao SplitIt-mobile/mobile/src/statsMath.ts (test provjerava da su jednake).
import type { Expense } from "./types";
export const day=(e:Expense)=>new Date(e.billDate||e.createdAt);
export const ym=(d:Date)=>d.getFullYear()*12+d.getMonth();
export type Period='all'|'month'|'q';
export const inPeriod=(e:Expense,p:Period)=>{if(p==='all')return true;const now=ym(new Date()),m=ym(day(e));return p==='month'?m===now:m>now-3&&m<=now};
/** Ono što je osoba "potrošila" na računu: njezini udjeli + nerazvrstane stavke koje privremeno ostaju platiteljima (kao i u saldu). */
export function usedBy(e:Expense,id:string){
 const cents=(v:unknown)=>Math.round(Number(v)*100);
 let own=e.shares.filter(s=>s.personId===id).reduce((a,s)=>a+cents(s.amount),0);
 const assigned=e.shares.reduce((a,s)=>a+cents(s.amount),0),left=Math.max(0,cents(e.totalAmount)-assigned);
 const paid=e.payers.reduce((a,p)=>a+cents(p.amount),0);
 if(left&&paid)own+=left*e.payers.filter(p=>p.personId===id).reduce((a,p)=>a+cents(p.amount),0)/paid;
 return own/100;
}
export const paidBy=(e:Expense,id:string)=>e.payers.filter(p=>p.personId===id).reduce((a,p)=>a+Number(p.amount),0);

