// Nedodijeljene stavke privremeno pokriva "višak uplate": dio uplate svakog platitelja koji nije
// potrošen na njegove vlastite dodijeljene udjele. Nikad ne stvaramo lažne dodjele stavki.
// Primjer: K1 platio 4 €, K2 2 €; K1 uzeo 4,30 €, a 1,70 € čeka podjelu → 1,70 € ide K2 (K1 -0,30 €, K2 +0,30 €).
export function expenseAllocation(e:{totalAmount?:unknown;payers:{personId:string;amount:unknown}[];shares?:{personId:string;amount:unknown}[];items?:{price:unknown;quantity?:number;splitMode?:string;shares:{amount?:unknown;units?:number|null}[]}[]}) {
 const cents=(v:unknown)=>Math.round(Number(v)*100);
 const remainder=(i:{price:unknown;shares:{amount?:unknown}[]})=>Math.max(0,cents(i.price)-i.shares.reduce((n,s)=>n+cents(s.amount??0),0));
 const unassignedItems=e.items?.filter(i=>i.splitMode==="units"?i.shares.reduce((n,s)=>n+(s.units??0),0)<(i.quantity??1):!i.shares.length)||[];
 const unassignedCents=unassignedItems.reduce((s,i)=>s+remainder(i),0);
 const paid=e.payers.reduce((s,p)=>s+cents(p.amount),0);
 const paymentIncomplete=e.totalAmount!==undefined&&paid!==cents(e.totalAmount);
 const own=(id:string)=>(e.shares??[]).filter(s=>s.personId===id).reduce((s,x)=>s+cents(x.amount),0);
 const surplus=e.payers.map(p=>Math.max(0,cents(p.amount)-own(p.personId)));
 const surplusTotal=surplus.reduce((s,v)=>s+v,0);
 // Ako nitko nema višak (ne bi se smjelo dogoditi kad su platitelji ispravni), vrijedi omjer uplata.
 const weights=surplusTotal?surplus:e.payers.map(p=>cents(p.amount)),weightTotal=surplusTotal||paid;
 const raw=weights.map(w=>weightTotal?unassignedCents*w/weightTotal:0),values=raw.map(Math.floor);
 const order=raw.map((v,i)=>({i,remainder:v-values[i]})).sort((a,b)=>b.remainder-a.remainder||a.i-b.i);
 for(let n=unassignedCents-values.reduce((s,v)=>s+v,0),i=0;weightTotal&&i<n;i++)values[order[i%order.length].i]++;
 return {unassignedCount:unassignedItems.length,unassignedAmount:unassignedCents/100,allocationComplete:!unassignedItems.length,paymentIncomplete,
 provisionalShares:e.payers.map((p,i)=>({personId:p.personId,amount:values[i]/100})).filter(s=>s.amount>0)};
}
