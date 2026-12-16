import {useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {getAuthUser,getAuthToken,saveAuth,clearAuth} from '../auth';
import {api} from '../api';
import {useLanguage} from '../i18n';
import {ImageCropper} from '../components/ImageCropper';
import {resetTours} from '../components/Tour';
import {KeyRound,Camera,ImagePlus,Crop,Trash2,ChevronDown,Compass,Coins} from 'lucide-react';
import {MyCurrenciesEditor,useMyCurrencies} from '../components/CurrencyPicker';
import {adoptAccountCurrencies,saveMyCurrencies} from '../currencyPrefs';
import {ThemeToggle} from '../components/ThemeToggle';
import {LanguageToggle} from '../components/LanguageToggle';
import type {AuthUser} from '../types';

const photoCopy={
 hr:{title:'Profilna slika',edit:'Uredi sliku',upload:'Učitaj sliku',remove:'Ukloni sliku',hint:'Vide je ostali članovi tvojih grupa. Bez slike vidi se početno slovo.'},
 en:{title:'Profile picture',edit:'Edit picture',upload:'Upload picture',remove:'Remove picture',hint:'Shown instead of your initial. Square crop, small size.'},
 de:{title:'Profilbild',edit:'Bild bearbeiten',upload:'Bild hochladen',remove:'Bild entfernen',hint:'Wird anstelle deines Anfangsbuchstabens angezeigt.'},
 ja:{title:'プロフィール画像',edit:'画像を編集',upload:'画像をアップロード',remove:'画像を削除',hint:'頭文字の代わりに表示されます。'}
};

export function SettingsPage(){
 const navigate=useNavigate();
 const {t,language}=useLanguage(),[u,setU]=useState<AuthUser|null>(getAuthUser),[error,setError]=useState(''),[busy,setBusy]=useState(false),fileRef=useRef<HTMLInputElement>(null),pc=photoCopy[language];
 useEffect(()=>{if(!getAuthToken())return;let active=true;api.me().then(r=>{if(active){setU(r.user);adoptAccountCurrencies(r.user);const token=getAuthToken();if(token)saveAuth(token,r.user)}}).catch(()=>{});return()=>{active=false}},[]);
 const myCur=useMyCurrencies(),[curOpen,setCurOpen]=useState(false);
 const [cropFile,setCropFile]=useState<File|null>(null),[photoMenu,setPhotoMenu]=useState(false),menuRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!photoMenu)return;const close=(e:MouseEvent)=>{if(menuRef.current&&!menuRef.current.contains(e.target as Node))setPhotoMenu(false)};const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setPhotoMenu(false)};document.addEventListener('mousedown',close);addEventListener('keydown',key);return()=>{document.removeEventListener('mousedown',close);removeEventListener('keydown',key)}},[photoMenu]);
 // "Uredi sliku": ponovno kadriranje postojeće slike
 async function editCurrent(){setPhotoMenu(false);if(!u?.avatarImage)return;try{const blob=await (await fetch(u.avatarImage)).blob();setCropFile(new File([blob],'avatar.jpg',{type:blob.type||'image/jpeg'}))}catch{setError('Slika se nije mogla otvoriti.')}}
 const [pwOpen,setPwOpen]=useState(false),[pw,setPw]=useState({currentPassword:'',newPassword:'',repeatPassword:''}),[pwMsg,setPwMsg]=useState<{ok:boolean,text:string}|null>(null),[pwBusy,setPwBusy]=useState(false);
 async function savePassword(e:React.FormEvent){
  e.preventDefault();if(pwBusy)return;setPwMsg(null);
  if(pw.newPassword.length<8){setPwMsg({ok:false,text:t('passwordTooShort')});return}
  if(pw.newPassword!==pw.repeatPassword){setPwMsg({ok:false,text:t('invalidPasswordMatch')});return}
  setPwBusy(true);
  try{await api.changePassword(pw);setPw({currentPassword:'',newPassword:'',repeatPassword:''});setPwOpen(false);setPwMsg({ok:true,text:t('pwSaved')})}
  catch(err){setPwMsg({ok:false,text:err instanceof Error?err.message:String(err)})}finally{setPwBusy(false)}
 }
 async function changeImage(image:string|null){
  if(!u||busy)return;setBusy(true);setError('');
  try{await api.setProfileImage(image);const next={...u,avatarImage:image};setU(next);const token=getAuthToken();if(token)saveAuth(token,next)}
  catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy(false)}
 }
 return <main className="page zPage zSettings"><h1 className="zH1">{t('settingsNav')}</h1>
  <h2 className="zLbl">{t('myAccount')}</h2>
  {u?<section className="zCard zSetCard zSetAccount">
    <div className="zSetProfile">
     <span className="zAv" style={{width:72,height:72,fontSize:28}} aria-hidden="true">{u.avatarImage?<img src={u.avatarImage} alt=""/>:u.username.slice(0,1).toUpperCase()}</span>
     <div className="grow"><b style={{fontSize:20}}>{u.username}</b><span className="zMuted">{pc.hint}</span></div>
    </div>
    <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)setCropFile(file)}}/>
    {cropFile&&<ImageCropper file={cropFile} language={language} onCancel={()=>setCropFile(null)} onDone={url=>{setCropFile(null);void changeImage(url)}}/>}
    <div className="zSetBtns">
     <div className="zPhotoMenu" ref={menuRef}>
      <button type="button" className="zBtn sm zPhotoBtn" disabled={busy} aria-haspopup="menu" aria-expanded={photoMenu} onClick={()=>setPhotoMenu(o=>!o)}><Camera size={18} aria-hidden="true"/>{pc.title}<ChevronDown size={18} className="zPhotoChev" aria-hidden="true"/></button>
      {photoMenu&&<div className="zMenuList" role="menu">
       <button type="button" role="menuitem" onClick={()=>{setPhotoMenu(false);fileRef.current?.click()}}><ImagePlus size={18} aria-hidden="true"/>{pc.upload}</button>
       {u.avatarImage&&<button type="button" role="menuitem" onClick={()=>void editCurrent()}><Crop size={18} aria-hidden="true"/>{pc.edit}</button>}
       {u.avatarImage&&<button type="button" role="menuitem" className="danger" onClick={()=>{setPhotoMenu(false);void changeImage(null)}}><Trash2 size={18} aria-hidden="true"/>{pc.remove}</button>}
      </div>}
     </div>
     <button type="button" className="zBtnG sm zSetOut" onClick={()=>{clearAuth();setU(null)}}>{t('signOut')}</button>
    </div>
    {error&&<p className="error" role="alert">{error}</p>}
   </section>:<section className="zCard zSetCard zSetGuest zSetAccount">
    <div className="zSetProfile"><span className="zAv" style={{width:56,height:56,fontSize:22}} aria-hidden="true">?</span>
     <div className="grow"><b style={{fontSize:18}}>{t('settingsGuestTitle')}</b><span className="zMuted">{t('settingsGuestHint')}</span></div></div>
    <div className="zSetBtns"><Link className="zBtn sm" to="/login">{t('login')}</Link><Link className="zBtnG sm" to="/login?mode=register">{t('welcomeCreateAccount')}</Link></div>
   </section>}
  {u&&<section className="zCard zSetCard zPwCard zSetPassword">
    <div className="zSetRowHead"><span className="zPwIc"><KeyRound size={20} aria-hidden="true"/></span><div className="grow"><b>{t('pwTitle')}</b><small className="zMuted">{u.googleAccount?t('pwHintGoogle'):t('pwHint')}</small></div>
     {!pwOpen&&<button type="button" className="zBtnG sm" onClick={()=>{setPwOpen(true);setPwMsg(null)}}>{t('pwChange')}</button>}</div>
    {pwOpen&&<form className="zPwForm" onSubmit={e=>void savePassword(e)} noValidate>
     <label className="zField"><b>{u.googleAccount?t('pwCurrentOptional'):t('pwCurrent')}</b><input type="password" autoComplete="current-password" maxLength={80} value={pw.currentPassword} onChange={e=>setPw({...pw,currentPassword:e.target.value})}/></label>
     <label className="zField"><b>{t('pwNew')}</b><input type="password" autoComplete="new-password" maxLength={80} value={pw.newPassword} onChange={e=>setPw({...pw,newPassword:e.target.value})}/></label>
     <label className="zField"><b>{t('pwRepeat')}</b><input type="password" autoComplete="new-password" maxLength={80} value={pw.repeatPassword} onChange={e=>setPw({...pw,repeatPassword:e.target.value})}/></label>
     <div className="zCropBtns"><button type="button" className="zBtnG" onClick={()=>{setPwOpen(false);setPwMsg(null)}}>{t('cancel')}</button><button type="submit" className="zBtn" disabled={pwBusy||(!u.googleAccount&&!pw.currentPassword)||!pw.newPassword}>{t('pwSave')}</button></div>
    </form>}
    {pwMsg&&<p className={pwMsg.ok?'zOkText':'zInlineError'} role={pwMsg.ok?'status':'alert'}>{pwMsg.text}</p>}
   </section>}
  <h2 className="zLbl">{t('settingsLook')}</h2>
  <section className="zCard zSetCard flSettings zSettingsList zSetLook">
   <div className="settingsField zStackField"><label htmlFor="language-select">{t('language')}</label><LanguageToggle variant="select"/></div>
   <ThemeToggle/>
  </section>
  <section className="zCard zSetCard zPwCard zSetCurrencies">
   <div className="zSetRowHead"><span className="zPwIc"><Coins size={20} aria-hidden="true"/></span><div className="grow"><b>{t('myCurrencies')}</b>
     <small className="zMuted">{myCur.length?myCur.join(' · '):t('myCurrenciesNone')}</small></div>
    <button type="button" className="zBtnG sm" onClick={()=>setCurOpen(true)}>{t('editCurrencies')}</button></div>
  </section>
  {curOpen&&<MyCurrenciesEditor initial={myCur} onSave={saveMyCurrencies} onClose={()=>setCurOpen(false)}/>}
  <section className="zCard zSetCard zPwCard zSetTour">
   <div className="zSetRowHead"><span className="zPwIc"><Compass size={20} aria-hidden="true"/></span><div className="grow"><b>{t('tourTitle')}</b><small className="zMuted">{t('tourHint')}</small></div>
    <button type="button" className="zBtnG sm" onClick={()=>{resetTours();navigate('/')}}>{t('tourReplay')}</button></div>
  </section>
  <h2 className="zLbl">{t('subscriptions')}</h2>
  <Link className="zCard zSetCard zSetLink" to="/subscriptions"><span className="grow"><b>{t('subscriptions')}</b><small className="zMuted">{t('settingsPlansHint')}</small></span><span aria-hidden="true">›</span></Link>
 </main>;
}
