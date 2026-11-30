import {type ReactNode,useEffect,useId,useRef,useState} from "react";
import {Check,ChevronDown} from "lucide-react";

export type RichOption={value:string;label:string;visual?:ReactNode};

/** Padajući izbornik u stilu aplikacije: svaka opcija ima svoj prikaz (zastavu, paletu…). Tipkovnica: strelice, Enter, Esc. */
export function RichSelect({id,value,options,onChange,ariaLabel}:{id?:string;value:string;options:RichOption[];onChange:(v:string)=>void;ariaLabel:string}){
 const [open,setOpen]=useState(false),[hi,setHi]=useState(0),box=useRef<HTMLDivElement>(null),listId=useId();
 const cur=options.find(o=>o.value===value)??options[0];
 useEffect(()=>{if(!open)return;setHi(Math.max(0,options.findIndex(o=>o.value===value)));
  const close=(e:MouseEvent)=>{if(box.current&&!box.current.contains(e.target as Node))setOpen(false)};
  document.addEventListener("mousedown",close);return()=>document.removeEventListener("mousedown",close)},[open]);// eslint-disable-line react-hooks/exhaustive-deps
 const pick=(v:string)=>{onChange(v);setOpen(false)};
 const key=(e:React.KeyboardEvent)=>{
  if(e.key==="Escape"){setOpen(false);return}
  if(e.key==="ArrowDown"||e.key==="ArrowUp"){e.preventDefault();if(!open){setOpen(true);return}setHi(h=>(h+(e.key==="ArrowDown"?1:-1)+options.length)%options.length);return}
  if((e.key==="Enter"||e.key===" ")&&open){e.preventDefault();pick(options[hi].value)}
 };
 return <div className={"zRich"+(open?" open":"")} ref={box} onKeyDown={key}>
  <button id={id} type="button" className="zRichBtn" aria-haspopup="listbox" aria-expanded={open} aria-controls={listId} aria-label={ariaLabel} onClick={()=>setOpen(o=>!o)}>
   {cur?.visual}<span className="zRichLabel">{cur?.label}</span><ChevronDown size={18} className="zRichChev"/>
  </button>
  {open&&<ul className="zRichList" role="listbox" id={listId} aria-label={ariaLabel}>
   {options.map((o,i)=><li key={o.value} role="option" aria-selected={o.value===value} className={(o.value===value?"on ":"")+(i===hi?"hi":"")} onMouseEnter={()=>setHi(i)} onClick={()=>pick(o.value)}>
    {o.visual}<span className="zRichLabel">{o.label}</span>{o.value===value&&<Check size={16} className="zRichCheck"/>}
   </li>)}
  </ul>}
 </div>;
}

/** Zastave kao SVG (Windows ne prikazuje emoji zastave, nego slova "HR"). */
export function Flag({code}:{code:string}){
 const s={width:28,height:20} as const;
 const wrap=(c:ReactNode)=><svg className="zFlag" viewBox="0 0 28 20" {...s} aria-hidden="true">{c}</svg>;
 // Hrvatska: trobojnica (#FF0000 / bijela / #171796) i grb — šahovnica 5×5 (prvo polje crveno) i kruna od pet štitića.
 if(code==="hr")return wrap(<><rect key="0" width={28} height={6.667} fill="#FF0000"/><rect key="1" y={6.667} width={28} height={6.667} fill="#FFFFFF"/><rect key="2" y={13.333} width={28} height={6.667} fill="#171796"/><defs><clipPath id="hrShield"><path d="M10.8 6.05H17.200000000000003V11.26C17.200000000000003 13.00 15.66 13.79 14.0 13.95C12.34 13.79 10.8 13.00 10.8 11.26Z"/></clipPath></defs><path key="4" d="M10.8 6.05H17.200000000000003V11.26C17.200000000000003 13.00 15.66 13.79 14.0 13.95C12.34 13.79 10.8 13.00 10.8 11.26Z" fill="#FFFFFF"/><rect key="5" x={10.8} y={6.05} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="6" x={13.36} y={6.05} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="7" x={15.92} y={6.05} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="8" x={12.08} y={7.33} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="9" x={14.64} y={7.33} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="10" x={10.8} y={8.61} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="11" x={13.36} y={8.61} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="12" x={15.92} y={8.61} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="13" x={12.08} y={9.89} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="14" x={14.64} y={9.89} width={1.3} height={1.3} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="15" x={10.8} y={11.17} width={1.3} height={2.8} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="16" x={13.36} y={11.17} width={1.3} height={2.8} fill="#FF0000" clipPath="url(#hrShield)"/><rect key="17" x={15.92} y={11.17} width={1.3} height={2.8} fill="#FF0000" clipPath="url(#hrShield)"/><path key="18" d="M10.8 6.05H17.200000000000003V11.26C17.200000000000003 13.00 15.66 13.79 14.0 13.95C12.34 13.79 10.8 13.00 10.8 11.26Z" fill="none" stroke="#FF0000" strokeWidth={0.28}/><path key="19" d="M10.80 3.55H12.06V5.57Q12.06 5.92 11.43 6.069999999999999Q10.80 5.92 10.80 5.57Z" fill="#171796" stroke="#FF0000" strokeWidth={0.16}/><circle key="20" cx={11.43} cy={4.3} r={0.32} fill="#F7DB17"/><path key="21" d="M11.01 5.05Q11.43 5.60 11.85 5.05" fill="none" stroke="#FFFFFF" strokeWidth={0.2}/><path key="22" d="M12.09 3.2H13.35V5.57Q13.35 5.92 12.72 6.069999999999999Q12.09 5.92 12.09 5.57Z" fill="#171796" stroke="#FF0000" strokeWidth={0.16}/><rect key="23" x={12.21} y={4.0} width={1.02} height={0.3} fill="#FF0000"/><rect key="24" x={12.21} y={4.75} width={1.02} height={0.3} fill="#FF0000"/><path key="25" d="M13.37 3.08H14.63V5.57Q14.63 5.92 14.00 6.069999999999999Q13.37 5.92 13.37 5.57Z" fill="#171796" stroke="#FF0000" strokeWidth={0.16}/><circle key="26" cx={13.64} cy={3.83} r={0.24} fill="#F7DB17"/><circle key="27" cx={14.36} cy={3.83} r={0.24} fill="#F7DB17"/><circle key="28" cx={14.0} cy={4.58} r={0.24} fill="#F7DB17"/><path key="29" d="M14.66 3.2H15.92V5.57Q15.92 5.92 15.29 6.069999999999999Q14.66 5.92 14.66 5.57Z" fill="#171796" stroke="#FF0000" strokeWidth={0.16}/><path key="30" d="M14.87 4.90L14.99 4.25H15.59L15.71 3.75M15.59 4.25L15.59 4.90" fill="none" stroke="#F7DB17" strokeWidth={0.22}/><path key="31" d="M15.94 3.55H17.20V5.57Q17.20 5.92 16.57 6.069999999999999Q15.94 5.92 15.94 5.57Z" fill="#171796" stroke="#FF0000" strokeWidth={0.16}/><rect key="32" x={15.99} y={4.55} width={1.16} height={0.62} fill="#FFFFFF"/><rect key="33" x={15.99} y={4.65} width={1.16} height={0.42} fill="#FF0000"/><circle key="34" cx={16.57} cy={4.15} r={0.2} fill="#F7DB17"/></>);
 if(code==="en")return wrap(<><rect width="28" height="20" fill="#012169"/><path d="M0 0L28 20M28 0L0 20" stroke="#fff" strokeWidth="4"/><path d="M0 0L28 20M28 0L0 20" stroke="#C8102E" strokeWidth="1.6"/><path d="M14 0V20M0 10H28" stroke="#fff" strokeWidth="6"/><path d="M14 0V20M0 10H28" stroke="#C8102E" strokeWidth="3.4"/></>);
 if(code==="de")return wrap(<><rect width="28" height="6.67" fill="#000"/><rect y="6.67" width="28" height="6.67" fill="#DD0000"/><rect y="13.33" width="28" height="6.67" fill="#FFCE00"/></>);
 if(code==="ja")return wrap(<><rect width="28" height="20" fill="#fff"/><circle cx="14" cy="10" r="6" fill="#BC002D"/></>);
 return wrap(<rect width="28" height="20" fill="#ccc"/>);
}

export function Swatches({colors}:{colors:readonly string[]}){
 return <span className="paletteSwatches zRichSw" aria-hidden="true">{colors.map(c=><i key={c} style={{backgroundColor:c}}/>)}</span>;
}
