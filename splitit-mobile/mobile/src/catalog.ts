export const categories=[
 {id:'other',icon:'receipt',hr:'Ostalo',en:'Other'},
 {id:'taxi',icon:'taxi',hr:'Taksi',en:'Taxi'},
 {id:'food',icon:'food',hr:'Hrana',en:'Food'},
 {id:'travel',icon:'travel',hr:'Putovanje',en:'Travel'},
 {id:'home',icon:'home',hr:'Dom',en:'Home'},
 {id:'fun',icon:'fun',hr:'Zabava',en:'Fun'},
 {id:'shopping',icon:'shopping',hr:'Kupovina',en:'Shopping'},
 {id:'health',icon:'health',hr:'Zdravlje',en:'Health'},
];
export const categoryIcon=(id?:string)=>categories.find(c=>c.id===id)?.icon||'receipt';
export const currencySymbol=(id:string)=>({EUR:'€',USD:'$',GBP:'£',CHF:'Fr.'}[id]||id);
