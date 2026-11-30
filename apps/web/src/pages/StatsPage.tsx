import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {Link,useParams} from 'react-router-dom';
import {ArrowLeft,BarChart3} from 'lucide-react';
import {useLanguage} from '../i18n';
import {getSavedGroups,getWhoAmI} from '../storage';
import {cachedSnapshot,snapshotForEditor} from '../offlineBills';
import {CategoryIcon,labels as catLabels,type Category} from '../components/ExpenseCategory';
import {GroupIcon} from '../components/GroupIcon';
import type {Expense,GroupSnapshot} from '../types';
import {day,ym,inPeriod,usedBy,paidBy,type Period} from '../statsMath';

const copy:Record<string,Record<string,string>>={
 hr:{stats:'Statistika',all:'Sve',month:'Ovaj mjesec',q:'Zadnja 3 mj.',total:'Ukupno potrošeno',bills:'Računa',perPerson:'Prosjek po osobi',mine:'Tvoj udio',byCat:'Po kategoriji',people:'Platio i potrošio',paid:'Platio',used:'Potrošio',overTime:'Kroz mjesece',biggest:'Najveći računi',none:'Nema računa u ovom razdoblju.',loading:'Učitavanje…',myMonth:'Tvoja potrošnja ovaj mjesec',lastMonth:'Prošli mjesec',paidMonth:'Platio si ovaj mjesec',byGroup:'Po grupi',mineOverTime:'Tvoja potrošnja kroz mjesece',otherCur:'Grupe u drugoj valuti nisu zbrojene:',noGroups:'Još nemaš grupa — statistika će se pojaviti kad dodaš prve račune.',open:'Statistika',share:'udio',you:'ti',hint:'Tvoj udio je ono što si potrošio — dio računa koji je na tebi, bez obzira tko je platio.'},
 en:{stats:'Statistics',all:'All',month:'This month',q:'Last 3 months',total:'Total spent',bills:'Bills',perPerson:'Average per person',mine:'Your share',byCat:'By category',people:'Paid vs. used',paid:'Paid',used:'Used',overTime:'Over time',biggest:'Biggest bills',none:'No bills in this period.',loading:'Loading…',myMonth:'Your spending this month',lastMonth:'Last month',paidMonth:'You paid this month',byGroup:'By group',mineOverTime:'Your spending over time',otherCur:'Groups in another currency are not added up:',noGroups:'No groups yet — statistics appear once you add your first bills.',open:'Statistics',share:'share',you:'you',hint:'Your share is what you used — the part of each bill that is on you, no matter who paid.'},
};
export const statsLabel=(lang:string)=>(copy[lang]??copy.en).open;
const money=(n:number,cur='EUR')=>n.toLocaleString('hr-HR',{minimumFractionDigits:2,maximumFractionDigits:2})+' '+(cur==='EUR'?'€':cur);
const short=(n:number,cur='EUR')=>(Math.abs(n)>=1000?(n/1000).toLocaleString('hr-HR',{maximumFractionDigits:1})+'k':Math.round(n).toLocaleString('hr-HR'))+(cur==='EUR'?' €':' '+cur);
const lastMonths=(n:number,lang:string)=>{const now=new Date();return Array.from({length:n},(_,i)=>{const d=new Date(now.getFullYear(),now.getMonth()-(n-1-i),1);return {key:ym(d),label:d.toLocaleDateString(lang==='hr'?'hr-HR':lang,{month:'short'}).replace('.','')}})};
function Bars({rows,cur,label}:{rows:{key:string;name:ReactNode;value:number;icon?:ReactNode;sub?:string}[];cur:string;label:string}){
 const max=Math.max(...rows.map(r=>r.value),0.01);
 return <ul className="zBars" aria-label={label}>{rows.map(r=><li key={r.key} title={`${typeof r.name==='string'?r.name:''} ${money(r.value,cur)}`}>
  {r.icon&&<span className="zBarIc">{r.icon}</span>}
  <div className="zBarBody"><div className="zBarTop"><b>{r.name}</b><span>{money(r.value,cur)}{r.sub&&<small> · {r.sub}</small>}</span></div>
   <div className="zBarTrack"><i style={{width:Math.max(2,r.value/max*100)+'%'}}/></div></div></li>)}</ul>;
}
function Columns({cols,cur,label}:{cols:{key:number;label:string;value:number}[];cur:string;label:string}){
 const max=Math.max(...cols.map(c=>c.value),0.01),cur0=ym(new Date());
 return <div className="zCols6" role="img" aria-label={label+': '+cols.map(c=>c.label+' '+money(c.value,cur)).join(', ')}>
  {cols.map(c=><div key={c.key} className={'zCol'+(c.key===cur0?' now':'')} title={c.label+': '+money(c.value,cur)}>
   <span className="zColVal">{c.value>0?short(c.value,cur):''}</span>
   <div className="zColTrack"><i style={{height:(c.value>0?Math.max(3,c.value/max*100):0)+'%'}}/></div>
   <small>{c.label}</small></div>)}</div>;
}
function PaidUsed({rows,cur,c}:{rows:{id:string;name:string;paid:number;used:number;me:boolean}[];cur:string;c:Record<string,string>}){
 const max=Math.max(...rows.flatMap(r=>[r.paid,r.used]),0.01);
 return <><div className="zLegend" aria-hidden="true"><span><i className="a"/>{c.paid}</span><span><i className="b"/>{c.used}</span></div>
  <ul className="zPU">{rows.map(r=><li key={r.id}><div className="zBarTop"><b>{r.name}{r.me&&<em> · {c.you}</em>}</b></div>
   <div className="zPUrow" title={`${c.paid}: ${money(r.paid,cur)}`}><div className="zBarTrack"><i className="a" style={{width:Math.max(r.paid?2:0,r.paid/max*100)+'%'}}/></div><small><span className="sr">{c.paid} </span>{money(r.paid,cur)}</small></div>
   <div className="zPUrow" title={`${c.used}: ${money(r.used,cur)}`}><div className="zBarTrack"><i className="b" style={{width:Math.max(r.used?2:0,r.used/max*100)+'%'}}/></div><small><span className="sr">{c.used} </span>{money(r.used,cur)}</small></div></li>)}</ul></>;
}
function Tiles({items}:{items:[string,string,string?][]}){return <div className="zStatTiles">{items.map(([k,v,cls])=><div key={k} className={cls}><small>{k}</small><b>{v}</b></div>)}</div>}
function PeriodTabs({p,set,c}:{p:Period;set:(p:Period)=>void;c:Record<string,string>}){
 return <div className="zTabs small zStatTabs" role="tablist">{(['all','q','month'] as Period[]).map(k=><button type="button" role="tab" aria-selected={p===k} key={k} className={'zTab'+(p===k?' on':'')} onClick={()=>set(k)}>{c[k]}</button>)}</div>;
}
function useSnapshot(slug:string){
 const [s,setS]=useState<GroupSnapshot|null>(null);
 useEffect(()=>{let live=true;cachedSnapshot(slug).then(x=>{if(live&&x)setS(cur=>cur??x)});
  snapshotForEditor(slug,{background:true}).then(x=>{if(live)setS(x)}).catch(()=>{});return()=>{live=false}},[slug]);
 return s;
}
const cats=(list:Expense[],val:(e:Expense)=>number,t:(k:any)=>string)=>{
 const m=new Map<Category,number>();for(const e of list){const k=(e.category||'other') as Category;m.set(k,(m.get(k)??0)+val(e))}
 return [...m].filter(([,v])=>v>0.004).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({key:k,name:t(catLabels[k]??'categoryOther'),value:v,icon:<CategoryIcon category={k}/>}));
};

export function GroupStatsPage(){
 const {slug=''}=useParams(),{language,t}=useLanguage(),c=copy[language]??copy.en,s=useSnapshot(slug);
 const [p,setP]=useState<Period>('all');
 const base='/g/'+encodeURIComponent(slug);
 const data=useMemo(()=>{if(!s)return null;
  const cur=s.group.currency||'EUR',people=s.group.people||[],list=(s.group.expenses||[]).filter(e=>inPeriod(e,p));
  const me=getWhoAmI(slug)?.participantId??s.workflow?.people?.find(x=>x.mine)?.id;
  const total=list.reduce((a,e)=>a+Number(e.totalAmount),0),active=people.filter(x=>!(x as {inactive?:boolean}).inactive).length||people.length||1;
  const pu=people.map(x=>({id:x.id,name:x.name,me:x.id===me,paid:list.reduce((a,e)=>a+paidBy(e,x.id),0),used:list.reduce((a,e)=>a+usedBy(e,x.id),0)})).filter(r=>r.paid>0.004||r.used>0.004).sort((a,b)=>Number(b.me)-Number(a.me)||b.used-a.used);
  const all=s.group.expenses||[],months=lastMonths(6,language).map(m=>({...m,value:all.filter(e=>ym(day(e))===m.key).reduce((a,e)=>a+Number(e.totalAmount),0)}));
  return {cur,list,total,perPerson:total/active,mine:me?list.reduce((a,e)=>a+usedBy(e,me),0):undefined,byCat:cats(list,e=>Number(e.totalAmount),t),pu,months,top:[...list].sort((a,b)=>Number(b.totalAmount)-Number(a.totalAmount)).slice(0,5)};
 },[s,p,slug,language,t]);
 return <main className="page zPage zStats">
  <header className="zSHead"><Link className="zSBack" to={base} aria-label={t('back')}><ArrowLeft size={20} aria-hidden="true"/></Link>
   {s&&<span className={'zGIcon t'+(s.group.name.charCodeAt(0)%4)} aria-hidden="true"><GroupIcon avatar={s.workflow?.avatar} name={s.group.name} size={22}/></span>}
   <div className="zGTitle"><h1>{c.stats}</h1><small>{s?.group.name??''}</small></div></header>
  {!data?<p className="zMuted">{c.loading}</p>:<>
   <PeriodTabs p={p} set={setP} c={c}/>
   <Tiles items={[[c.total,money(data.total,data.cur),'hero'],[c.bills,String(data.list.length)],[c.perPerson,money(data.perPerson,data.cur)],...(data.mine!==undefined?[[c.mine,money(data.mine,data.cur)] as [string,string]]:[])]}/>
   {!data.list.length?<p className="zStatEmpty">{c.none}</p>:<div className="zStatGrid">
    <section className="zStatCard"><h2>{c.byCat}</h2><Bars rows={data.byCat} cur={data.cur} label={c.byCat}/></section>
    <section className="zStatCard"><h2>{c.people}</h2><PaidUsed rows={data.pu} cur={data.cur} c={c}/></section>
    <section className="zStatCard"><h2>{c.overTime}</h2><Columns cols={data.months} cur={data.cur} label={c.overTime}/></section>
    <section className="zStatCard"><h2>{c.biggest}</h2><ol className="zTop5">{data.top.map(e=><li key={e.id}><Link to={base+'?expense='+e.id}><span className="zBarIc"><CategoryIcon category={(e.category||'other') as Category}/></span><span className="grow"><b>{e.note||t('expense')}</b><small>{day(e).toLocaleDateString('hr-HR')}</small></span><strong>{money(Number(e.totalAmount),data.cur)}</strong></Link></li>)}</ol></section>
   </div>}</>}
 </main>;
}

type GroupData={slug:string;name:string;avatar?:string;cur:string;me?:string;expenses:Expense[]};
export function OverallStatsPage(){
 const {language,t}=useLanguage(),c=copy[language]??copy.en,groups=getSavedGroups();
 const [rows,setRows]=useState<GroupData[]|null>(null);
 useEffect(()=>{let live=true;
  const pick=(slug:string,x:GroupSnapshot):GroupData=>({slug,name:x.group.name,avatar:x.workflow?.avatar,cur:x.group.currency||'EUR',me:getWhoAmI(slug)?.participantId??x.workflow?.people?.find(p=>p.mine)?.id,expenses:x.group.expenses||[]});
  Promise.all(groups.map(async g=>{const x=await cachedSnapshot(g.slug);return x?pick(g.slug,x):null})).then(r=>{if(live)setRows(cur=>cur??r.filter(Boolean) as GroupData[])});
  Promise.allSettled(groups.map(async g=>pick(g.slug,await snapshotForEditor(g.slug,{background:true})))).then(r=>{if(live)setRows(r.flatMap(x=>x.status==='fulfilled'?[x.value]:[]))});
  return()=>{live=false}// eslint-disable-next-line
 },[]);
 const data=useMemo(()=>{if(!rows)return null;
  const counts=new Map<string,number>();rows.forEach(r=>counts.set(r.cur,(counts.get(r.cur)??0)+1));
  const cur=[...counts].sort((a,b)=>b[1]-a[1])[0]?.[0]??'EUR',use=rows.filter(r=>r.cur===cur&&r.me),other=rows.filter(r=>r.cur!==cur);
  const now=ym(new Date()),mine=(r:GroupData,e:Expense)=>usedBy(e,r.me!);
  const sum=(f:(r:GroupData,e:Expense)=>number,filter:(e:Expense)=>boolean)=>use.reduce((a,r)=>a+r.expenses.filter(filter).reduce((b,e)=>b+f(r,e),0),0);
  const month=(e:Expense)=>ym(day(e))===now;
  const byGroup=use.map(r=>({key:r.slug,name:r.name,value:r.expenses.filter(month).reduce((a,e)=>a+mine(r,e),0),icon:<GroupIcon avatar={r.avatar} name={r.name} size={18}/>})).filter(x=>x.value>0.004).sort((a,b)=>b.value-a.value);
  const m=new Map<Category,number>();use.forEach(r=>r.expenses.filter(month).forEach(e=>{const k=(e.category||'other') as Category;m.set(k,(m.get(k)??0)+mine(r,e))}));
  const byCat=[...m].filter(([,v])=>v>0.004).sort((a,b)=>b[1]-a[1]).map(([k,v])=>({key:k,name:t(catLabels[k]??'categoryOther'),value:v,icon:<CategoryIcon category={k}/>}));
  const months=lastMonths(6,language).map(x=>({...x,value:sum(mine,e=>ym(day(e))===x.key)}));
  return {cur,other,thisMonth:sum(mine,month),last:sum(mine,e=>ym(day(e))===now-1),paid:sum((r,e)=>paidBy(e,r.me!),month),byGroup,byCat,months};
 },[rows,language,t]);
 return <main className="page zPage zStats">
  <header className="zSHead"><Link className="zSBack" to="/" aria-label={t('home')}><ArrowLeft size={20} aria-hidden="true"/></Link>
   <span className="zGIcon" aria-hidden="true"><BarChart3 size={22}/></span><div className="zGTitle"><h1>{c.stats}</h1><small>{c.month}</small></div></header>
  {!groups.length?<p className="zStatEmpty">{c.noGroups}</p>:!data?<p className="zMuted">{c.loading}</p>:<>
   <Tiles items={[[c.myMonth,money(data.thisMonth,data.cur),'hero'],[c.lastMonth,money(data.last,data.cur)],[c.paidMonth,money(data.paid,data.cur)]]}/>
   <p className="zStatHint">{c.hint}</p>
   <div className="zStatGrid">
    <section className="zStatCard"><h2>{c.byGroup}</h2>{data.byGroup.length?<Bars rows={data.byGroup} cur={data.cur} label={c.byGroup}/>:<p className="zMuted">{c.none}</p>}</section>
    <section className="zStatCard"><h2>{c.byCat}</h2>{data.byCat.length?<Bars rows={data.byCat} cur={data.cur} label={c.byCat}/>:<p className="zMuted">{c.none}</p>}</section>
    <section className="zStatCard zWide"><h2>{c.mineOverTime}</h2><Columns cols={data.months} cur={data.cur} label={c.mineOverTime}/></section>
   </div>
   {data.other.length>0&&<p className="zStatHint">{c.otherCur} {data.other.map(r=>r.name+' ('+r.cur+')').join(', ')}</p>}</>}
 </main>;
}
/** Mali gumb "Statistika" za kut kartice salda. */
