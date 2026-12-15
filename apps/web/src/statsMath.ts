// Izračuni za statistiku — ISTA datoteka kao SplitIt-mobile/mobile/src/statsMath.ts (test provjerava da su jednake).
import type { Expense } from "./types";
export const day=(e:Expense)=>new Date(e.billDate||e.createdAt);
export const ym=(d:Date)=>d.getFullYear()*12+d.getMonth();
export type Period='all'|'month'|'q';
export const inPeriod=(e:Expense,p:Period)=>{if(p==='all')return true;const now=ym(new Date()),m=ym(day(e));return p==='month'?m===now:m>now-3&&m<=now};
/** Ono što je osoba "potrošila" na računu: njezini udjeli + nerazvrstane stavke koje privremeno pokriva
 *  višak njezine uplate (kao i u saldu na serveru, koji šalje provisionalShares). */
export function usedBy(e:Expense,id:string){
 const cents=(v:unknown)=>Math.round(Number(v)*100);
 const ownOf=(pid:string)=>e.shares.filter(s=>s.personId===pid).reduce((a,s)=>a+cents(s.amount),0);
 let own=ownOf(id);
 if(e.provisionalShares)return (own+e.provisionalShares.filter(s=>s.personId===id).reduce((a,s)=>a+cents(s.amount),0))/100;
 const assigned=e.shares.reduce((a,s)=>a+cents(s.amount),0),left=Math.max(0,cents(e.totalAmount)-assigned);
 const surplus=(p:{personId:string;amount:unknown})=>Math.max(0,cents(p.amount)-ownOf(p.personId));
 const total=e.payers.reduce((a,p)=>a+surplus(p),0);
 if(left&&total)own+=left*e.payers.filter(p=>p.personId===id).reduce((a,p)=>a+surplus(p),0)/total;
 return own/100;
}
export const paidBy=(e:Expense,id:string)=>e.payers.filter(p=>p.personId===id).reduce((a,p)=>a+Number(p.amount),0);
/** Utjecaj računa na saldo osobe — isto kao server: nerazvrstane stavke privremeno ostaju platiteljima,
 *  a račun čiji platitelji ne odgovaraju ukupnom iznosu ne ulazi u dugovanja dok se ne ispravi (null). */
export function expenseNet(e:Expense,id:string){
 if(e.paymentIncomplete)return null;
 const cents=(v:unknown)=>Math.round(Number(v)*100);
 const paid=e.payers.filter(p=>p.personId===id).reduce((a,p)=>a+cents(p.amount),0);
 const owed=[...e.shares,...(e.provisionalShares??[])].filter(s=>s.personId===id).reduce((a,s)=>a+cents(s.amount),0);
 return {net:(paid-owed)/100,involved:paid>0||owed>0};
}
