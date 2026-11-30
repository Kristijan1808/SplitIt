import {type ReactNode,useEffect,useState} from 'react';
import {syncAccountGroups,refreshAuthUser} from '../accountSync';
import {useAuthTick} from '../useAuthTick';
import {QuickAdd} from './QuickAdd';
import {NavLink,Link,useLocation,useNavigate} from 'react-router-dom';
import {GroupIcon} from './GroupIcon';
import {TourHost} from './Tour';
import {House,Users,Plus,Activity,User,CloudOff} from 'lucide-react';
import {useLanguage} from '../i18n';
import {getAuthUser} from '../auth';
import {getSavedGroups} from '../storage';
import {applyTheme,getSavedTheme} from '../theme';
const onGroupSlug=(p:string)=>p.startsWith('/g/')?decodeURIComponent(p.split('/')[2]||''):'';
// Kartica "Grupe" pamti zadnju otvorenu grupu (kao u većini mobilnih aplikacija): Aktivnost/Profil pa natrag
// na "Grupe" vraća u istu grupu; dodir na "Grupe" dok si u grupi ili strelica natrag vode na popis grupa.
const LAST_GROUP='splitit:lastGroup';
const lastGroup=()=>{try{return sessionStorage.getItem(LAST_GROUP)||''}catch{return ''}};
const setLastGroup=(slug:string)=>{try{slug?sessionStorage.setItem(LAST_GROUP,slug):sessionStorage.removeItem(LAST_GROUP)}catch{/* privatni prozor */}};
export function AppFrame({children}:{children:ReactNode}){
 const {t,language}=useLanguage(),{pathname}=useLocation();useEffect(()=>{
  // Tipkovnica na mobitelu: dok se piše u polje, donja traka se skriva (inače prekrije polje),
  // a polje se nakon otvaranja tipkovnice pomakne na sredinu vidljivog dijela.
  const touch=()=>window.matchMedia?.('(pointer: coarse)').matches;
  const typing=(el:EventTarget|null)=>el instanceof HTMLElement&&(el.isContentEditable||el.tagName==='TEXTAREA'||(el.tagName==='INPUT'&&!['checkbox','radio','button','submit','range','color','file'].includes((el as HTMLInputElement).type)));
  let timer=0;
  const onIn=(e:FocusEvent)=>{if(!touch()||!typing(e.target))return;window.clearTimeout(timer);document.body.classList.add('zKbOpen');const el=e.target as HTMLElement;window.setTimeout(()=>el.scrollIntoView({block:'center',behavior:'smooth'}),320)};
  const onOut=()=>{timer=window.setTimeout(()=>{if(!typing(document.activeElement))document.body.classList.remove('zKbOpen')},120)};
  document.addEventListener('focusin',onIn);document.addEventListener('focusout',onOut);
  return()=>{document.removeEventListener('focusin',onIn);document.removeEventListener('focusout',onOut);document.body.classList.remove('zKbOpen')};
 },[]);
 useEffect(()=>{applyTheme(getSavedTheme());void syncAccountGroups();void refreshAuthUser()},[]);
 useAuthTick();
 const [quick,setQuick]=useState(false);
 // Prozor ostaje prikazan još trenutak nakon zatvaranja da animacija zatvaranja odigra do kraja.
 const [quickShown,setQuickShown]=useState(false);
 useEffect(()=>{if(quick){setQuickShown(true);return}const tm=window.setTimeout(()=>setQuickShown(false),230);return()=>window.clearTimeout(tm)},[quick]);
 const [online,setOnline]=useState(()=>navigator.onLine);
 useEffect(()=>{const on=()=>setOnline(true),off=()=>setOnline(false);addEventListener('online',on);addEventListener('offline',off);return()=>{removeEventListener('online',on);removeEventListener('offline',off)}},[]);
 const saved=getSavedGroups().filter(g=>!(g as {archived?:boolean}).archived).slice(0,8),curSlug=onGroupSlug(pathname);
 const hr=language==='hr',user=getAuthUser(),onGroup=pathname.startsWith('/g/'),groupMain=/^\/g\/[^/]+\/?$/.test(pathname),navigate=useNavigate();
 useEffect(()=>{if(groupMain&&curSlug)setLastGroup(curSlug);else if(pathname==='/my-groups')setLastGroup('')},[pathname,groupMain,curSlug]);
 const remembered=lastGroup(),groupsTarget=!onGroup&&remembered&&getSavedGroups().some(g=>g.slug===remembered)?'/g/'+encodeURIComponent(remembered):'/my-groups';
 const active=(p:string)=>p==='/activity'?pathname.startsWith('/activity'):p==='/'?pathname==='/':p==='/my-groups'?pathname.startsWith('/my-groups')||onGroup:pathname.startsWith(p);
 const desk=[['/',t('home')],['/my-groups',t('groupsNav')],['/settings',t('settingsNav')],['/subscriptions',t('subscriptions')]] as const;
 const m=[[House,'/',t('home')],[Users,groupsTarget,t('groupsNav')]] as const;
 const m2=[[Activity,'/activity',hr?'Aktivnost':'Activity'],[User,'/settings',hr?'Profil':'Profile']] as const;
 if(pathname==='/welcome')return <div className="fl dFrame zBare">{children}</div>;
 return <div className="fl dFrame">
  <aside className="dSide"><Link to="/" className="dLogo" aria-label="Home">÷</Link><button type="button" className="dSideAdd" onClick={()=>setQuick(true)}><Plus size={18}/>{t('quickAddTitle')}</button><small>{t('navMenu')}</small>
   {desk.map(([p,l])=><NavLink key={p} end to={p} className={active(p)?'on':''}>{l}</NavLink>)}
   {saved.length>0&&<><small className="dSideGroupsHead">{t('groupsNav')}</small><div className="dSideGroups">{saved.map(g=><Link key={g.slug} to={'/g/'+encodeURIComponent(g.slug)} className={curSlug===g.slug?'on':''}><i className={'dTile t'+(g.name.charCodeAt(0)%4)}><GroupIcon avatar={(g as {avatar?:string}).avatar} name={g.name} size={15}/></i><span>{g.name}</span></Link>)}<Link to="/new" className="dSideNew">+ {t('createGroup')}</Link></div></>}
   <Link to={user?'/settings':'/login'} className="dSideUser"><i>{user?.avatarImage?<img src={user.avatarImage} alt=""/>:(user?.username||'?').charAt(0).toUpperCase()}</i><div><b>{user?.username||t('login')}</b><small>{hr?'Besplatno':'Free'}</small></div></Link></aside>
  {(!onGroup||groupMain)&&<nav className="dTabs">{m.map(([I,p,l])=><NavLink key={l} end to={p} className={active(p==='/'?'/':'/my-groups')?'on':''} onClick={e=>{if(p!=='/'&&onGroup){e.preventDefault();setLastGroup('');navigate('/my-groups')}}}><span className="dTi"><I size={21}/></span>{l}</NavLink>)}
   <button type="button" className="dFab" aria-label={t('quickAddTitle')} aria-haspopup="dialog" aria-expanded={quick} onClick={()=>setQuick(q=>!q)}><Plus size={28} style={{transform:quick?'rotate(45deg)':undefined,transition:'transform .28s cubic-bezier(.2,.8,.2,1)'}}/></button>
   {m2.map(([I,p,l])=><NavLink key={p} to={p} className={active(p)?'on':''}><span className="dTi"><I size={21}/></span>{l}</NavLink>)}</nav>}
  {quickShown&&<QuickAdd closing={!quick} onClose={()=>setQuick(false)} initialSlug={curSlug||undefined}/>}<TourHost/>
  <div className="dMain">{!online&&<div className="zOffline" role="status"><CloudOff size={16}/><span>{t('offlineBanner')}</span></div>}{children}</div></div>
}
