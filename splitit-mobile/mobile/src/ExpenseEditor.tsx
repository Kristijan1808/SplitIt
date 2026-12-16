import {ask} from "./WorkflowPanels";
import {queueExpense} from "./outbox";
import { Platform, useWindowDimensions } from "react-native";
import {CurrencyPicker, loadCurrencies} from "./CurrencyPicker";
import {inferCategory,stepQuantity,normalizedQuantity,itemSplitMode} from "./domain.mjs";
import {categories,categoryIcon,currencySymbol} from "./catalog";
import {requestKey,customAllocation} from "./domain.mjs";
import React, { useState, useEffect, useRef } from "react";
import { View, Pressable, Modal } from "react-native";
import { ScrollView } from "./keyboard";
import { Text, TextInput } from "./font";
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import { api, API_URL, type FxQuote } from "./api";
import { Txt, useUI } from "./ui";
import { Image as RNImage } from "react-native";
import { BackButton } from "./kit";
import { ChevronDown, Check, Camera, ImagePlus, RefreshCw, Trash2, Plus, Users, ArrowLeft } from "lucide-react-native";
import { CategoryIcon, Pill, Toggle, pageStyle, shadow, money as fmtMoney } from "./kit";
import { BigButton } from "./HomeDash";
import { Av, Sheet, DayHead } from "./GroupParts";
import { wt } from "./webStrings";
import { useTourRef, useTourScroll } from "./Tour";
import { cents, validateBill, prepareBillItems, splitCents } from "./domain.mjs";
import { mergeScannedItems } from "./billMerge.mjs";
import type { Group, Expense } from "./types";
type Item = {
  originalLineTotal?:string;
  splitMode?:"shared"|"units";
  claims?:Record<string,number>;
  key: string;
  quantity?: string | number;
  name: string;
  price: string;
  ids: string[];
  originalShares?: { personId: string; amount: number; units?:number|null }[];
};
let serial = 0;
const key = () => String(++serial);
export function ExpenseEditor({
  group,
  run,
  done,
  onBack,
  avatars = {},
  expense,
  participantId,
  startCamera = false,
  offline = false,
}: {
  group: Group;
  expense?: Expense;
  participantId?: string;
  startCamera?: boolean;
  offline?: boolean;
  run: (f: () => Promise<void>) => Promise<boolean>;
  done: (draft?: boolean) => Promise<void>;
  onBack?: () => void;
  avatars?: Record<string, string | null | undefined>;
}) {
  const source=expense;
  const { t, c, busy: useBusy } = useUI();
  const tourRef = useTourRef(), tourScroll = useTourScroll("bill");
  const [mode, setMode] = useState<"equal" | "items">(source || startCamera ? "items" : "equal");
  const width=useWindowDimensions().width,narrow=width<370,desktop=width>=1024;
  const [photo,setPhoto]=useState("");
  const [splitMode,setSplitMode]=useState("equal");
  const [splitValues,setSplitValues]=useState<Record<string,string>>({});
  const [picker,setPicker]=useState<"category"|"currency"|null>(null);
  const baseCurrency=group.currency||"EUR";
  const [currency,setCurrency]=useState(baseCurrency);
  // Valuta prepoznata na skeniranom računu mijenja valutu samo ako je korisnik nije sam odabrao.
  const [currencyTouched,setCurrencyTouched]=useState(false);
  const [currencyNotice,setCurrencyNotice]=useState<{kind:"changed"|"keep"|"mismatch";code:string;previous:string}|null>(null);
  const [quote,setQuote]=useState<FxQuote|null>(null);
  const [rateError,setRateError]=useState("");
  const [rateLoading,setRateLoading]=useState(false);
  const [rateRefresh,setRateRefresh]=useState(0);
  const [manualCategory,setManualCategory]=useState(!!expense);
  useEffect(()=>{if(currency===baseCurrency){setQuote(null);setRateError("");setRateLoading(false);return;}let active=true;let retry:ReturnType<typeof setTimeout>|undefined;setQuote(null);setRateError("");setRateLoading(true);
    api.fxQuote(group.slug,currency).then(value=>{if(active)setQuote(value)}).catch(e=>{if(active){setRateError(e.message);retry=setTimeout(()=>setRateRefresh(n=>n+1),30000)}}).finally(()=>{if(active)setRateLoading(false)});
    const timer=setInterval(()=>setRateRefresh(n=>n+1),5*60000);return()=>{active=false;clearInterval(timer);if(retry)clearTimeout(retry)};
  },[currency,baseCurrency,group.slug,rateRefresh]);
  const [equalAmount, setEqualAmount] = useState("");
  const [equalIds, setEqualIds] = useState(group.people.map(p => p.id));
  const [assignNow, setAssignNow] = useState(!!source);
  const [note, setNote] = useState(source?.note ?? "");
  const [scanPreview,setScanPreview]=useState(false);
  // "Ovo je moje": autor može odmah označiti svoje stavke i kad se račun ne dijeli odmah (kao web).
  const [mine,setMine]=useState<Record<string,number>>({});
  const [payerOpen,setPayerOpen]=useState(false);
  // Broj skeniranih računa i stavke prije zadnjeg skena (za "Pokušaj ponovno").
  const [scanCount,setScanCount]=useState(0);
  const scanBase=useRef<Item[]>([]);
  const [showPeople,setShowPeople]=useState(false);
  const [items, setItems] = useState<Item[]>(() =>
    source
      ? source.items.map((i) => ({
          key: key(),
          name: i.name,
          price: (Number(i.price)/(i.quantity||1)).toFixed(2),
          originalLineTotal:Number(i.price).toFixed(2),
          quantity:String(i.quantity||1),
          splitMode:(i as any).splitMode||"shared",
          claims:Object.fromEntries(i.shares.map(s=>[s.personId,(s as any).units||1])),
          ids: i.shares.map((s) => s.personId),
          originalShares: i.shares.map((s) => ({
            personId: s.personId,
            amount: Number(s.amount),
            units:(s as any).units,
          })),
        }))
      : [
          {
            key: key(),
            name: "",
            price: "",
            ids: group.people.map((p) => p.id),
          },
        ],
  );
  const [payers, setPayers] = useState<{ personId: string; amount: string }[]>(
    () =>
      source?.payers.map((p) => ({
        personId: p.personId,
        amount: String(p.amount),
      })) ?? [],
  );
  const [multiplePayers, setMultiplePayers] = useState(
    (source?.payers.length ?? 0) > 1,
  );
  const [singlePayer, setSinglePayer] = useState(
    source?.payers.length === 1 ? source!.payers[0].personId : participantId ?? "",
  );

  const [billDate,setBillDate]=useState((expense?.billDate||new Date().toISOString()).slice(0,10));
  const [category,setCategory]=useState(source?.category||"other");
  const [requestId,setRequestId]=useState(requestKey);
  const [showSplit,setShowSplit]=useState(false);
  const [showPayers,setShowPayers]=useState(false);
  const autoScan = useRef(false);
  useEffect(() => {
    if (startCamera && !autoScan.current) {
      autoScan.current = true;
      void scan(true);
    }
  }, [startCamera]);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const effectiveItems: Item[] = prepareBillItems(mode, equalAmount, equalIds, items, assignNow);
  const total = effectiveItems.reduce(
    (a, b) => a + (Number.isFinite(Number(b.price.replace(",", "."))) ? Math.round(Number(b.price.replace(",", ".")) * 100) / 100 : 0),
    0,
  );
  const actualPayers = multiplePayers
    ? payers.filter(
        (p) =>
          p.amount.trim() !== "" && Number(p.amount.replace(",", ".")) !== 0,
      )
    : singlePayer && total > 0
      ? [{ personId: singlePayer, amount: total.toFixed(2) }]
      : [];
  const paid = actualPayers.reduce(
    (a, b) => a + (Number(b.amount.replace(",", ".")) || 0),
    0,
  );
  const patch = (id: string, values: Partial<Item>) =>
    setItems((xs) =>
      xs.map((x) =>
        x.key === id
          ? {
              ...x,
              ...values,
              splitMode:values.quantity!==undefined?itemSplitMode(values.quantity):x.splitMode,
              originalLineTotal:values.price!==undefined||values.quantity!==undefined?undefined:x.originalLineTotal,
              originalShares:
                values.ids !== undefined || values.price !== undefined || values.quantity !== undefined || values.claims !== undefined || values.splitMode !== undefined
                  ? undefined
                  : x.originalShares,
            }
          : x,
      ),
    );
  async function scan(camera: boolean,retry?:string) {
    if(offline){await run(async()=>{throw new Error(t("Nema internetske veze. Nije moguće slikati ili učitati račun. Račun možeš unijeti ručno.","No internet connection. Taking or uploading a receipt is unavailable. Enter the bill manually."));});return;}
    await run(async () => {
      const noConnection=()=>new Error(t("Nema internetske veze. Nije moguće slikati ili učitati račun. Račun možeš unijeti ručno.","No internet connection. Taking or uploading a receipt is unavailable. Enter the bill manually."));
      const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),15000);
      let response:Response;
      try{response=await fetch(`${API_URL}/health`,{signal:controller.signal,cache:"no-store"});}
      catch{if(controller.signal.aborted)throw new Error(t("Poslužitelj ne odgovara. Pokušaj ponovno učitati račun.","The server is not responding. Try uploading again."));throw noConnection();}
      finally{clearTimeout(timer);}
      if(!response.ok)throw new Error(t("Usluga učitavanja računa trenutačno nije dostupna. Pokušaj ponovno kasnije.","Receipt upload service is unavailable. Try again later."));
      let imageBase64=retry;
      if(!imageBase64){
      if (camera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted)
          throw new Error(
            t(
              "Dopusti kameru u postavkama uređaja.",
              "Allow camera access in device settings.",
            ),
          );
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images"],
        quality: 0.85,
        allowsEditing: false,
      };
      const result = camera
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const asset = result.assets[0];
      const converted = await ImageManipulator.manipulateAsync(
        asset.uri,
        Math.max(asset.width, asset.height) > 1800
          ? [{ resize: asset.width >= asset.height ? { width: 1800 } : { height: 1800 } }] : [],
        { compress: 0.85, format: ImageManipulator.SaveFormat.JPEG, base64: true },
      );
      if (!converted.base64) throw new Error(t("Slika se nije mogla pripremiti. Ponovno je odaberi.", "Could not prepare image. Please select it again."));
      imageBase64=converted.base64;setPhoto(imageBase64);
      }
      const bill = await api.parse(imageBase64,retry?2:1).catch(error=>{
        if(!error?.status && /network|fetch|timeout|istekao|isteklo|abort|veza/i.test(error?.message||""))throw noConnection();
        throw error;
      });
      if (!bill.items.length)
        throw new Error(
          t("Nisu pronađene stavke računa.", "No receipt items found."),
        );
      // Valuta s računa: novi račun u drugoj valuti ne spaja se s već skeniranim stavkama.
      const detected = bill.currency ?? null;
      const earlier = retry ? Math.max(0, scanCount - 1) : scanCount;
      if (detected && detected !== currency) {
        if (earlier > 0) { setCurrencyNotice({ kind: "mismatch", code: detected, previous: currency }); return; }
        const known = (await loadCurrencies().catch(() => [])).some((x) => x.code === detected);
        if (!currencyTouched && known && !group.locked && !expense) { setCurrency(detected); setQuote(null); setCurrencyNotice({ kind: "changed", code: detected, previous: currency }); }
        else setCurrencyNotice({ kind: "keep", code: detected, previous: currency });
      } else setCurrencyNotice(null);
      setMode("items");
      setScanPreview(true);
      const scanned: Item[] = bill.items.map((x) => ({
        key: key(),
        name: x.name,
        price: Number(x.unitPrice ?? x.price / (x.quantity ?? 1)).toFixed(2),
        quantity: x.quantity ?? 1,
        originalLineTotal: Number(x.price).toFixed(2),
        splitMode: itemSplitMode(x.quantity ?? 1),
        ids: group.people.map((p) => p.id),
      }));
      // Novi račun se pridodaje: iste stavke (naziv + cijena) dobivaju veću količinu, ostale se dodaju.
      // Ponovno čitanje istog računa kreće od stavki prije njegovog prvog čitanja.
      if (retry) setItems(mergeScannedItems(scanBase.current, scanned));
      else { setItems((current) => { scanBase.current = current; return mergeScannedItems(current, scanned); }); setScanCount((n) => n + 1); }
    });
  }
  function chooseScan(camera: boolean) {
    void scan(camera);
  }
  async function save() {
    await run(async()=>{
      if(group.locked)throw new Error(t("Grupa je zaključana.","Group is locked."));
      if(createdId||confirmed){await done();return;}
      if(effectiveItems.length>200)throw new Error(t("Najviše 200 stavki po računu.","Maximum 200 items per bill."));
      const checked=validateBill(effectiveItems,actualPayers,false);
      if(checked.total<=0||checked.total!==checked.paid)throw new Error(t("Zbroj uplata mora odgovarati računu.","Payments must match the total."));
      if(mode==="equal"&&!equalIds.length)throw new Error(t("Odaberi barem jednu osobu.","Select at least one person."));
      let currentQuote=quote;
      if(expense&&currency!==baseCurrency&&(!currentQuote||currentQuote.base!==currency||currentQuote.quote!==baseCurrency||!currentQuote.expiresAt||Date.parse(currentQuote.expiresAt)<=Date.now())) {currentQuote=await api.fxQuote(group.slug,currency);setQuote(currentQuote);setRateError("");}
      const parsedDate=new Date(`${billDate}T12:00:00Z`);
      if(!/^\d{4}-\d{2}-\d{2}$/.test(billDate)||!Number.isFinite(parsedDate.getTime())||parsedDate.toISOString().slice(0,10)!==billDate)throw new Error(t("Provjeri datum računa.","Check the bill date."));
      const custom=mode==="equal"&&splitMode!=="equal"?customAllocation(checked.total,equalIds,splitValues,splitMode):null;
      const body={requestId,currency,quoteId:currentQuote?.id,note:note.trim()||undefined,billDate:parsedDate.toISOString(),category,
        payers:actualPayers.map(p=>({personId:p.personId,amount:cents(p.amount)/100})),
        items:effectiveItems.map((x:Item,i:number)=>({splitMode: mode==="equal"?"shared":x.splitMode??itemSplitMode(x.quantity),ordinalNumber:i+1,name:x.name.trim(),quantity:normalizedQuantity(x.quantity),price:cents(x.price)/100,
          shares:mode!=="equal"&&!assignNow&&!expense&&participantId&&mine[x.key]?((x.splitMode??itemSplitMode(x.quantity))==="units"?[{personId:participantId,units:Math.min(mine[x.key],normalizedQuantity(x.quantity))}]:[{personId:participantId}]):mode!=="equal"&&(x.splitMode??itemSplitMode(x.quantity))==="units" ? (assignNow?Object.entries(x.claims??{}).filter(([,n])=>n>0).map(([personId,units])=>({personId,units})):[]) : custom?x.ids.map((personId,j)=>({personId,amount:custom[j]/100})):x.originalShares??x.ids.map(personId=>({personId}))}))};
      if(expense){await api.updateExpense(group.slug,expense.id,{...body,expectedUpdatedAt:expense.updatedAt});setConfirmed(true);await done();return;}
      await queueExpense(group.slug,group.name,participantId,baseCurrency,body);
      setCreatedId(requestId);setConfirmed(true);
      await done(true);
    });
  }
  // ---------- Pregled podjele (kao web) ----------
  const name=(id:string)=>group.people.find(p=>p.id===id)?.name??"?";
  const preview=(()=>{
    const rows:Record<string,number>={};let open=0;
    if(mode==="equal"){
      const totalC=Math.round(total*100);if(!totalC||!equalIds.length)return {rows:[] as {id:string;cents:number}[],open:0};
      let alloc:number[]|null=null;
      try{alloc=splitMode==="equal"?splitCents(totalC,equalIds.length):customAllocation(totalC/100,equalIds,splitValues,splitMode);}catch{alloc=null}
      return {rows:equalIds.map((id,i)=>({id,cents:alloc?alloc[i]??0:0})),open:0};
    }
    for(const x of effectiveItems){
      let line=0;try{line=cents(x.price)}catch{line=0}
      if(!line)continue;
      const q=normalizedQuantity(x.quantity)||1,units=(x.splitMode??itemSplitMode(x.quantity))==="units";
      if(assignNow){
        if(units){const used=Object.entries(x.claims??{}).filter(([,n])=>n>0);let given=0;for(const [id,n] of used){const c=Math.round(line*Math.min(n,q)/q);rows[id]=(rows[id]??0)+c;given+=c}open+=Math.max(0,line-given)}
        else if(x.ids.length){splitCents(line,x.ids.length).forEach((c:number,j:number)=>{rows[x.ids[j]]=(rows[x.ids[j]]??0)+c})}else open+=line;
      }else if(!expense&&participantId&&mine[x.key]){const c=units?Math.round(line*Math.min(mine[x.key],q)/q):line;rows[participantId]=(rows[participantId]??0)+c;open+=line-c}
      else if(expense&&x.originalShares?.length){x.originalShares.forEach(s=>{rows[s.personId]=(rows[s.personId]??0)+Math.round(s.amount*100)})}
      else open+=line;
    }
    return {rows:Object.entries(rows).filter(([,c])=>c>0).map(([id,c])=>({id,cents:c})),open};
  })();
  const cur=currency, sym=cur==="EUR"?"€":cur;
  const money=(c:number)=>fmtMoney(c/100,cur);
  const payerName=multiplePayers?"":name(singlePayer||"");
  const myCents=preview.rows.find(r=>r.id===participantId)?.cents??0;
  const canSave=!group.locked&&!(!!expense&&currency!==baseCurrency&&(rateLoading||!quote||!!rateError))&&Math.round(total*100)===Math.round(paid*100)&&total>0&&!effectiveItems.some(i=>!i.name.trim())&&!(mode==="equal"&&!equalIds.length);
  const why=total<=0?t("Upiši iznos računa.","Enter the bill amount."):effectiveItems.some(i=>!i.name.trim())?(mode==="equal"?"":t("Upiši naziv svake stavke.","Name every item.")):mode==="equal"&&!equalIds.length?t("Odaberi barem jednu osobu.","Select at least one person."):!actualPayers.length?t("Odaberi tko je platio.","Choose who paid."):Math.round(total*100)!==Math.round(paid*100)?t("Zbroj uplata mora odgovarati računu.","Payments must match the total."):"";
  const card:any=[shadow,{backgroundColor:c.card,borderRadius:22,padding:16,gap:10}];
  const input={height:48,borderRadius:16,borderWidth:1,borderColor:c.line,paddingHorizontal:14,fontSize:16,color:c.ink,backgroundColor:c.bg} as const;
  const decimal=(v:string)=>v.replace(/[^0-9.,]/g,"").replace(/([.,].*)[.,]/,"$1");
  const fix2=(v:string)=>{const n=Number(v.replace(",","."));return v.trim()===""||!Number.isFinite(n)?v:n.toFixed(2).replace(".",",")};
  const segBtn=(on:boolean,label:string,onPress:()=>void,sub?:string)=>(
    <Pressable key={label} accessibilityRole="radio" aria-checked={on} accessibilityState={{checked:on}} disabled={useBusy} onPress={onPress}
      style={{flex:1,minHeight:44,borderRadius:20,paddingVertical:10,paddingHorizontal:14,alignItems:"center",justifyContent:"center",backgroundColor:on?c.accent:"transparent"}}>
      <Text style={{fontSize:14,fontWeight:"700",color:on?c.onAccent:c.ink}}>{label}</Text>
      
    </Pressable>);
  const personChip=(id:string,label:string,on:boolean,onPress:()=>void,mark?:string)=>(
    <Pressable key={id} accessibilityRole="checkbox" aria-checked={on} accessibilityState={{checked:on}} disabled={useBusy||group.locked} onPress={onPress}
      style={{height:40,flexDirection:"row",alignItems:"center",gap:8,paddingLeft:4,paddingRight:14,borderRadius:20,borderWidth:2,borderColor:on?c.accent:c.line,backgroundColor:on?c.tint:c.card}}>
      <View style={{width:30,height:30,borderRadius:15,backgroundColor:on?c.accent:c.bg,alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:12,fontWeight:"800",color:on?c.onAccent:c.ink}}>{mark??(on?"✓":label.charAt(0).toUpperCase())}</Text></View>
      <Text style={{fontSize:14,fontWeight:"700",color:on?c.accent:c.muted}}>{label}</Text>
    </Pressable>);
  const stepper=(value:number,dec:()=>void,inc:()=>void,decOff:boolean,incOff:boolean,label:string)=>(
    <View style={{flexDirection:"row",alignItems:"center",height:46,borderRadius:23,borderWidth:1,borderColor:c.line,backgroundColor:c.bg}}>
      <Pressable accessibilityRole="button" accessibilityLabel={"− "+label} disabled={decOff} onPress={dec} style={{width:40,height:44,alignItems:"center",justifyContent:"center",opacity:decOff?0.35:1}}><Text style={{fontSize:18,fontWeight:"800",color:c.accent}}>−</Text></Pressable>
      <Text style={{minWidth:24,textAlign:"center",fontWeight:"800",color:c.ink,fontSize:16}}>{value}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={"+ "+label} disabled={incOff} onPress={inc} style={{width:40,height:44,alignItems:"center",justifyContent:"center",opacity:incOff?0.35:1}}><Text style={{fontSize:18,fontWeight:"800",color:c.accent}}>+</Text></Pressable>
    </View>);
  const payer=group.people.find(p=>p.id===singlePayer);
  const payerBlock=(
    <View ref={tourRef("bill.payer")} collapsable={false} style={[shadow,{backgroundColor:c.card,borderRadius:20,overflow:"hidden"}]}>
      <Pressable accessibilityRole="button" accessibilityState={{expanded:payerOpen}} onPress={()=>setPayerOpen(v=>!v)} style={{flexDirection:"row",alignItems:"center",gap:12,paddingVertical:10,paddingHorizontal:16,borderBottomWidth:payerOpen?1:0,borderColor:c.line}}>
        <View style={{width:40,height:40,borderRadius:20,backgroundColor:c.tint,alignItems:"center",justifyContent:"center",overflow:"hidden"}}>
          {multiplePayers?<Users size={18} color={c.accent}/>:avatars[singlePayer]?.startsWith("data:image/")?<RNImage source={{uri:avatars[singlePayer]!}} style={{width:40,height:40}}/>:<Text style={{fontWeight:"800",color:c.accent,fontSize:15}}>{(payer?.name||"?").charAt(0).toUpperCase()}</Text>}
        </View>
        <View style={{flex:1}}><Txt muted bold size={12}>{wt(t,"paidBy")}</Txt><Txt bold size={16} style={{fontWeight:"800"}}>{multiplePayers?wt(t,"manyPayers"):payer?.name||wt(t,"billPayers")}</Txt></View>
        <View style={{transform:[{rotate:payerOpen?"180deg":"0deg"}]}}><ChevronDown size={20} color={c.muted}/></View>
      </Pressable>
      {payerOpen&&<View style={{padding:12,gap:4}}>
        <View style={{flexDirection:"row",backgroundColor:c.bg,borderRadius:999,padding:4,marginBottom:6}}>
          {[false,true].map(v=><Pressable key={String(v)} accessibilityRole="tab" accessibilityState={{selected:v===multiplePayers}} onPress={()=>setMultiplePayers(v)} style={{flex:1,height:44,borderRadius:999,alignItems:"center",justifyContent:"center",backgroundColor:v===multiplePayers?c.accent:"transparent"}}><Text style={{fontWeight:"800",color:v===multiplePayers?c.onAccent:c.muted}}>{wt(t,v?"manyPayers":"onePayer")}</Text></Pressable>)}
        </View>
        {group.people.map(p=>multiplePayers?(
          <View key={p.id} style={{flexDirection:"row",alignItems:"center",gap:12,minHeight:52,paddingHorizontal:10}}>
            <Av name={p.name} src={avatars[p.id]} size={32}/>
            <Txt bold style={{flex:1}}>{p.name}</Txt>
            <View style={{flexDirection:"row",alignItems:"center",gap:6,height:44,borderRadius:14,borderWidth:1,borderColor:c.line,backgroundColor:c.bg,paddingHorizontal:10,width:116}}>
              <TextInput accessibilityLabel={p.name} keyboardType="decimal-pad" placeholder="0,00" placeholderTextColor={c.muted+"99"} value={payers.find(x=>x.personId===p.id)?.amount??""}
                onChangeText={v=>setPayers(xs=>[...xs.filter(x=>x.personId!==p.id),{personId:p.id,amount:decimal(v)}])} style={{flex:1,minWidth:0,fontSize:16,fontWeight:"800",color:c.ink,textAlign:"right"}}/>
              <Text style={{color:c.muted,fontWeight:"700"}}>{sym}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`${t("Ostatak","Rest")}: ${p.name}`} disabled={total<=paid} onPress={()=>setPayers(xs=>{const old=Number(xs.find(x=>x.personId===p.id)?.amount.replace(",",".")||0);return [...xs.filter(x=>x.personId!==p.id),{personId:p.id,amount:(old+total-paid).toFixed(2)}]})} style={{opacity:total<=paid?0.35:1,minHeight:44,justifyContent:"center"}}><Text style={{color:c.accent,fontWeight:"800",fontSize:12}}>{t("Ostatak","Rest")}</Text></Pressable>
          </View>
        ):(
          <Pressable key={p.id} accessibilityRole="radio" aria-checked={singlePayer===p.id} accessibilityState={{checked:singlePayer===p.id}} onPress={()=>{setSinglePayer(p.id);setPayerOpen(false)}}
            style={{flexDirection:"row",alignItems:"center",gap:12,minHeight:52,paddingHorizontal:10,borderRadius:14,backgroundColor:singlePayer===p.id?c.tint:"transparent"}}>
            <Av name={p.name} src={avatars[p.id]} size={32}/>
            <Txt bold style={{flex:1}}>{p.name}{p.id===participantId&&<Text style={{color:c.muted,fontWeight:"400",fontSize:12}}>  {wt(t,"youShort")}</Text>}</Txt>
            <View style={{width:24,height:24,borderRadius:12,borderWidth:2,borderColor:singlePayer===p.id?c.accent:c.line,backgroundColor:singlePayer===p.id?c.accent:"transparent",alignItems:"center",justifyContent:"center"}}>{singlePayer===p.id&&<Check size={14} color={c.onAccent}/>}</View>
          </Pressable>
        ))}
      </View>}
    </View>);
  const equalBlock=(<>
    <View style={[...card,{alignItems:"stretch",paddingTop:14}]}>
      <Txt muted bold size={13} style={{textAlign:"center"}}>{wt(t,"amount")} ({cur})</Txt>
      <TextInput accessibilityLabel={`${wt(t,"amount")} (${cur})`} placeholder="0,00" placeholderTextColor={c.muted+"99"} keyboardType="decimal-pad" value={equalAmount}
        onChangeText={v=>setEqualAmount(decimal(v))} onBlur={()=>setEqualAmount(v=>fix2(v))} editable={!useBusy&&!group.locked}
        style={{height:84,borderRadius:18,borderWidth:2,borderColor:c.line,backgroundColor:c.bg,color:c.ink,fontSize:46,fontWeight:equalAmount?"800":"500",letterSpacing:-2,textAlign:"center",...(Platform.OS==="web"?{outlineStyle:"none"} as object:{})}}/>
    </View>
    <View style={[shadow,{backgroundColor:c.card,borderRadius:16,paddingVertical:12,paddingHorizontal:14,gap:12}]}>
      <View style={{flexDirection:"row",alignItems:"center",gap:12}}>
        <View style={{flex:1}}><Txt bold>{wt(t,"selectedParticipants")}</Txt>
          <Txt muted size={13}>{equalIds.length===group.people.length?wt(t,"everyoneParticipates").replace("{n}",String(group.people.length)):group.people.filter(p=>equalIds.includes(p.id)).map(p=>p.name).join(", ")||"—"}{splitMode!=="equal"?" · "+wt(t,splitMode==="amount"?"splitModeAmounts":splitMode==="percent"?"splitModePercent":"splitModeWeights"):""}</Txt></View>
        <Pill label={showPeople?wt(t,"doneLabel"):wt(t,"chooseWho")} onPress={()=>setShowPeople(v=>!v)}/>
      </View>
      {showPeople&&<>
        <Txt muted size={13}>{wt(t,"chooseParticipantsHint")}</Txt>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{group.people.map(p=>personChip(p.id,p.name,equalIds.includes(p.id),()=>setEqualIds(ids=>ids.includes(p.id)?ids.filter(id=>id!==p.id):[...ids,p.id])))}</View>
        <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{([["equal","splitEqually"],["amount","splitModeAmounts"],["percent","splitModePercent"],["weight","splitModeWeights"]] as const).map(([id,k])=>(
          <Pressable key={id} accessibilityRole="button" accessibilityState={{selected:splitMode===id}} onPress={()=>setSplitMode(id)} style={{height:40,paddingHorizontal:14,borderRadius:20,justifyContent:"center",borderWidth:2,borderColor:splitMode===id?c.accent:c.line,backgroundColor:splitMode===id?c.tint:c.card}}>
            <Text style={{fontWeight:"700",fontSize:14,color:splitMode===id?c.accent:c.muted}}>{wt(t,k)}</Text></Pressable>))}</View>
        {splitMode!=="equal"&&<>
          <Txt muted size={13}>{wt(t,splitMode==="amount"?"splitAmountHint":splitMode==="percent"?"splitPercentHint":"splitWeightHint")}</Txt>
          {group.people.filter(p=>equalIds.includes(p.id)).map(p=>(
            <View key={p.id} style={{flexDirection:"row",alignItems:"center",gap:10}}>
              <Txt bold style={{flex:1}}>{p.name} ({splitMode==="amount"?cur:splitMode==="percent"?"%":wt(t,"splitModeWeights")})</Txt>
              <TextInput accessibilityLabel={p.name} keyboardType="decimal-pad" value={splitValues[p.id]||""} onChangeText={v=>setSplitValues(x=>({...x,[p.id]:decimal(v)}))} style={[input,{width:110,textAlign:"right",fontWeight:"700"}]}/>
            </View>))}
        </>}
      </>}
    </View>
  </>);
  const scanBlock=!expense&&(<View ref={tourRef("bill.scan")} collapsable={false} style={{backgroundColor:c.tint,borderRadius:22,padding:14,gap:10}}>
    <View style={{flexDirection:"row",gap:10}}>
      <View style={{flex:1}}><BigButton white label={useBusy?wt(t,"readingBill"):wt(t,scanCount?"scanAnother":"scanShort")} icon={<Camera size={18} color={c.accent}/>} onPress={()=>chooseScan(true)}/></View>
      <View style={{flex:1}}><BigButton white label={wt(t,scanCount?"uploadAnother":"uploadBillImage")} icon={<ImagePlus size={18} color={c.accent}/>} onPress={()=>chooseScan(false)}/></View>
    </View>
    {scanCount>0&&<Txt muted size={12}>{wt(t,"scannedBills").replace("{n}",String(scanCount))}</Txt>}
    {currencyNotice&&<View accessibilityLiveRegion="polite" style={{flexDirection:"row",alignItems:"center",gap:10,borderRadius:14,paddingVertical:10,paddingHorizontal:12,backgroundColor:currencyNotice.kind==="changed"?c.tint:c.dangerTint}}>
      <Txt bold size={13} style={{flex:1,color:currencyNotice.kind==="changed"?c.ink:c.danger}}>{wt(t,currencyNotice.kind==="changed"?"currencyDetected":currencyNotice.kind==="keep"?"currencyDetectedKeep":"scanCurrencyMismatch").replace("{c}",currencyNotice.code).replace("{sel}",currencyNotice.previous)}</Txt>
      {currencyNotice.kind==="changed"&&<Pressable accessibilityRole="button" onPress={()=>{setCurrency(currencyNotice.previous);setQuote(null);setCurrencyTouched(true);setCurrencyNotice(null)}} style={{paddingVertical:6}}><Txt bold style={{color:c.accent}}>{wt(t,"currencyUndo")}</Txt></Pressable>}
    </View>}
    {!!photo&&<BigButton white label={wt(t,"retryBillParse")} icon={<RefreshCw size={18} color={c.accent}/>} onPress={()=>ask(t("Ponoviti učitavanje?","Read again?"),t("Zadnji račun pročitat će se ponovno, ostale stavke ostaju.","The last receipt will be read again; other items stay."),()=>void scan(false,photo))}/>}
  </View>);
  const itemsBlock=(<>
    <DayHead first>{wt(t,"billItems")}</DayHead>
    {scanPreview?(
      <View style={card}>
        {!!participantId&&!assignNow&&<Txt muted bold size={12}>{wt(t,"markYoursNow")}</Txt>}
        {items.map((item,index)=>{const q=normalizedQuantity(item.quantity)||1,m=mine[item.key]??0,units=(item.splitMode??itemSplitMode(item.quantity))==="units";return(
          <View key={item.key} style={{flexDirection:"row",alignItems:"center",gap:10,paddingVertical:8,borderTopWidth:index?1:0,borderColor:c.line}}>
            {!!participantId&&!assignNow&&(units?stepper(m,()=>setMine(x=>({...x,[item.key]:Math.max(0,m-1)})),()=>setMine(x=>({...x,[item.key]:Math.min(q,m+1)})),m<=0,m>=q,item.name)
              :<Pressable accessibilityRole="checkbox" aria-checked={!!m} accessibilityLabel={item.name} onPress={()=>setMine(x=>({...x,[item.key]:m?0:1}))} style={{width:28,height:28,borderRadius:9,borderWidth:2,borderColor:m?c.accent:c.line,backgroundColor:m?c.accent:"transparent",alignItems:"center",justifyContent:"center"}}>{!!m&&<Text style={{color:c.onAccent,fontWeight:"800"}}>✓</Text>}</Pressable>)}
            <View style={{flex:1,minWidth:0}}><Txt bold>{item.name}</Txt><Txt muted size={12}>{q} × {item.price}</Txt></View>
            <Txt bold>{((Number(item.price.replace(",","."))||0)*q).toFixed(2).replace(".",",")} {sym}</Txt>
          </View>)})}
        <BigButton white label={wt(t,"editExpense")} onPress={()=>setScanPreview(false)}/>
      </View>
    ):(<>
      <View ref={tourRef("bill.assign")} collapsable={false} style={[shadow,{flexDirection:"row",alignItems:"center",gap:14,backgroundColor:c.card,borderRadius:18,paddingVertical:14,paddingHorizontal:16}]}>
        <View style={{flex:1}}><Txt bold>{wt(t,"assignNow")}</Txt><Txt muted size={12}>{wt(t,"assignNowHint")}</Txt></View>
        <Toggle on={assignNow} label={wt(t,"assignNow")} disabled={group.locked} onChange={v=>{setAssignNow(v);setScanPreview(false);if(expense)setItems(xs=>xs.map(x=>({...x,originalShares:undefined})))}}/>
      </View>
      {items.map((item,i)=>{
        const q=normalizedQuantity(item.quantity)||1,units=(item.splitMode??itemSplitMode(item.quantity))==="units";
        let lt=0;try{lt=(cents(item.price)*q)/100}catch{lt=0}
        const used=Object.values(item.claims??{}).reduce((a,b)=>a+b,0),left=Math.max(0,q-used),m=mine[item.key]??0;
        return (
          <View key={item.key} ref={i===0?tourRef("bill.mine"):undefined} collapsable={false} style={[...card,{padding:14}]}>
            <View style={{flexDirection:"row",alignItems:"center",gap:8}}>
              <View style={{width:28,height:28,borderRadius:14,backgroundColor:c.tint,alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:12,fontWeight:"800",color:c.accent}}>{i+1}</Text></View>
              <TextInput accessibilityLabel={wt(t,"itemName")} placeholder={wt(t,"itemName")} placeholderTextColor={c.muted} value={item.name} onChangeText={v=>patch(item.key,{name:v})} editable={!group.locked}
                style={[shadow,{flex:1,minWidth:0,height:48,borderRadius:16,paddingHorizontal:12,fontSize:16,fontWeight:item.name?"800":"500",color:c.ink,backgroundColor:c.card,...(Platform.OS==="web"?{outlineStyle:"none"} as object:{})}]}/>
              <Pressable accessibilityRole="button" accessibilityLabel={`${wt(t,"removeItem")}: ${item.name||i+1}`} disabled={group.locked||items.length<=1} onPress={()=>setItems(items.filter(x=>x.key!==item.key))}
                style={{width:40,height:40,borderRadius:20,backgroundColor:c.bg,alignItems:"center",justifyContent:"center",opacity:items.length<=1?0.4:1}}><Trash2 size={17} color={c.muted}/></Pressable>
            </View>
            <View style={{height:1,backgroundColor:c.line}}/>
            <View style={{flexDirection:"row",alignItems:"center",gap:8,flexWrap:narrow?"wrap":"nowrap"}}>
              <View style={{flexDirection:"row",alignItems:"center",gap:6,height:46,borderRadius:14,borderWidth:1,borderColor:c.line,backgroundColor:c.bg,paddingHorizontal:12,width:105}}>
                <TextInput accessibilityLabel={`${wt(t,"price")} (${cur})`} keyboardType="decimal-pad" placeholder="0,00" placeholderTextColor={c.muted+"99"} value={item.price} editable={!group.locked}
                  onChangeText={v=>patch(item.key,{price:decimal(v)})} onBlur={()=>{const f=fix2(item.price);if(f!==item.price)patch(item.key,{price:f})}} style={{flex:1,minWidth:0,fontSize:16,fontWeight:item.price?"800":"500",color:c.ink,textAlign:"right",...(Platform.OS==="web"?{outlineStyle:"none"} as object:{})}}/>
                <Text style={{fontSize:11,fontWeight:"700",color:c.muted}}>{cur}</Text>
              </View>
              <Text style={{color:c.muted,fontWeight:"700"}}>×</Text>
              {stepper(q,()=>patch(item.key,{quantity:Math.max(1,q-1)}),()=>patch(item.key,{quantity:Math.min(999,q+1)}),group.locked||q<=1,group.locked||q>=999,item.name||String(i+1))}
              <Txt bold size={16} style={{flex:1,textAlign:"right"}}>{lt.toFixed(2).replace(".",",")} {cur}</Txt>
            </View>
            {assignNow&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
              {group.people.filter(p=>!p.inactive).map(p=>{
                if(units){const u=item.claims?.[p.id]??0;return(
                  <View key={p.id} style={{height:40,flexDirection:"row",alignItems:"center",gap:6,paddingLeft:4,paddingRight:6,borderRadius:20,borderWidth:2,borderColor:u>0?c.accent:c.line,backgroundColor:u>0?c.tint:c.card}}>
                    <View style={{width:30,height:30,borderRadius:15,backgroundColor:u>0?c.accent:c.bg,alignItems:"center",justifyContent:"center"}}><Text style={{fontSize:12,fontWeight:"800",color:u>0?c.onAccent:c.ink}}>{p.name.charAt(0).toUpperCase()}</Text></View>
                    <Text style={{fontWeight:"700",color:u>0?c.accent:c.muted}}>{p.name}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={`− ${p.name}`} disabled={u<=0} onPress={()=>patch(item.key,{claims:{...item.claims,[p.id]:u-1}})} style={{width:28,height:32,alignItems:"center",justifyContent:"center",opacity:u<=0?0.35:1}}><Text style={{fontWeight:"800",color:c.accent,fontSize:16}}>−</Text></Pressable>
                    <Text style={{fontWeight:"800",color:c.ink}}>{u}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={`+ ${p.name}`} disabled={left<=0} onPress={()=>patch(item.key,{claims:{...item.claims,[p.id]:u+1}})} style={{width:28,height:32,alignItems:"center",justifyContent:"center",opacity:left<=0?0.35:1}}><Text style={{fontWeight:"800",color:c.accent,fontSize:16}}>+</Text></Pressable>
                  </View>)}
                const on=item.ids.includes(p.id);
                return personChip(p.id,p.name,on,()=>patch(item.key,{ids:on?item.ids.filter(id=>id!==p.id):[...item.ids,p.id]}));
              })}
              {units&&<Txt muted size={12} style={{alignSelf:"center"}}>{wt(t,"unitsLeft").replace("{n}",String(left))}</Txt>}
            </View>}
            {!assignNow&&!expense&&!!participantId&&<View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
              {units?(
                <View style={{height:40,flexDirection:"row",alignItems:"center",gap:6,paddingLeft:14,paddingRight:6,borderRadius:20,borderWidth:2,borderColor:m>0?c.accent:c.line,backgroundColor:m>0?c.tint:c.card}}>
                  <Text style={{fontWeight:"700",color:m>0?c.accent:c.muted}}>{wt(t,"mineUnits")}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`− ${wt(t,"mineUnits")}`} disabled={m<=0} onPress={()=>setMine(x=>({...x,[item.key]:Math.max(0,m-1)}))} style={{width:28,height:32,alignItems:"center",justifyContent:"center",opacity:m<=0?0.35:1}}><Text style={{fontWeight:"800",color:c.accent,fontSize:16}}>−</Text></Pressable>
                  <Text style={{fontWeight:"800",color:c.ink}}>{m}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={`+ ${wt(t,"mineUnits")}`} disabled={m>=q} onPress={()=>setMine(x=>({...x,[item.key]:Math.min(q,m+1)}))} style={{width:28,height:32,alignItems:"center",justifyContent:"center",opacity:m>=q?0.35:1}}><Text style={{fontWeight:"800",color:c.accent,fontSize:16}}>+</Text></Pressable>
                </View>
              ):personChip("mine-"+item.key,wt(t,"thisIsMine"),!!m,()=>setMine(x=>({...x,[item.key]:m?0:1})),m?"✓":"+")}
            </View>}
          </View>);
      })}
      <Pressable accessibilityRole="button" disabled={group.locked} onPress={()=>{setScanPreview(false);setItems([...items,{key:key(),name:"",price:"",ids:group.people.map(p=>p.id)}])}}
        style={{marginTop:2,height:52,borderRadius:18,borderWidth:2,borderStyle:"dashed",borderColor:c.line,flexDirection:"row",alignItems:"center",justifyContent:"center",gap:8}}>
        <Plus size={18} color={c.accent}/><Text style={{fontWeight:"800",color:c.accent,fontSize:15}}>{wt(t,"addItems")}</Text>
      </Pressable>
    </>)}
  </>);
  const previewCard=(
    <View ref={tourRef("bill.preview")} collapsable={false} style={[shadow,{backgroundColor:c.card,borderRadius:24,padding:18,gap:4,marginBottom:16}]} accessibilityLiveRegion="polite">
      <Text style={{fontSize:11,fontWeight:"800",letterSpacing:1,color:c.muted}}>{wt(t,"splitPreviewTitle").toLocaleUpperCase()}</Text>
      <Text style={{fontSize:36,fontWeight:"800",letterSpacing:-1,color:c.ink,marginTop:4}}>{money(Math.round(total*100))}</Text>
      <Txt muted size={12}>{payerName?wt(t,"paidByName").replace("{name}",payerName):wt(t,"billPayers")}{preview.rows.length>1?` · ${preview.rows.length} ${wt(t,"peopleShort")}`:""}</Txt>
      <View style={{marginTop:10,gap:8}}>
        {preview.rows.map(r=>(
          <View key={r.id} style={{flexDirection:"row",alignItems:"center",gap:10}}>
            <Av name={name(r.id)} src={avatars[r.id]} size={26}/>
            <Txt bold size={14} style={{flex:1}}>{name(r.id)}{r.id===participantId?` (${wt(t,"youShort")})`:""}</Txt>
            <Txt size={14}>{money(r.cents)}</Txt>
          </View>))}
        {preview.open>0&&<View style={{flexDirection:"row",alignItems:"center",gap:10}}>
          <Av name="?" size={26}/><Txt bold size={14} style={{flex:1,color:c.muted}}>{wt(t,"waitingForPicks")}</Txt><Txt size={14} muted>{money(preview.open)}</Txt></View>}
        {!preview.rows.length&&!preview.open&&<Txt muted size={13}>{wt(t,"splitPreviewEmpty")}</Txt>}
      </View>
      {!!participantId&&preview.rows.length>0&&<View style={{flexDirection:"row",justifyContent:"space-between",marginTop:10,paddingTop:10,borderTopWidth:1,borderColor:c.line}}>
        <Txt muted bold size={13}>{wt(t,"yourShareLabel")}</Txt><Txt bold>{money(myCents)}</Txt></View>}
      {currency!==baseCurrency&&<View style={{marginTop:8,gap:2}}>
        {rateLoading?<Txt muted size={12}>{t("Dohvaćam tečaj…","Fetching exchange rate…")}</Txt>:rateError?<Txt size={12} style={{color:c.danger}}>{rateError} {!expense&&t("Tečaj će se dohvatiti pri slanju računa.","The rate will be fetched when the bill uploads.")}</Txt>
          :quote&&<Txt muted size={12}>≈ {(total*quote.rate).toFixed(2)} {baseCurrency} · 1 {currency} = {quote.rate} {baseCurrency}</Txt>}
      </View>}
      {mode!=="equal"&&Math.abs(total-paid)>=0.01&&actualPayers.length>0&&<View style={{marginTop:8,gap:2}}>
        <Txt size={13}>{wt(t,"paidTotal")}: <Text style={{fontWeight:"800"}}>{paid.toFixed(2)}</Text> · {wt(t,"difference")}: <Text style={{fontWeight:"800",color:c.debt}}>{(total-paid).toFixed(2)}</Text></Txt>
      </View>}
      {expense?.currency&&expense.currency!==baseCurrency&&<Txt muted size={12}>{t("Uređuješ preračunate iznose u glavnoj valuti grupe. Spremanje zamjenjuje prethodni zapis tečaja.","You are editing converted amounts in the group currency. Saving replaces the previous exchange-rate record.")}</Txt>}
      <Pressable accessibilityRole="button" accessibilityState={{disabled:useBusy||group.locked}} disabled={useBusy||group.locked} onPress={()=>{if(!canSave){void run(async()=>{throw new Error(why||t("Provjeri unesene podatke.","Check the entered details."))});return}void save()}}
        style={({pressed})=>({marginTop:14,height:56,borderRadius:28,backgroundColor:c.accent,alignItems:"center",justifyContent:"center",opacity:useBusy||group.locked?0.45:pressed?0.85:1})}>
        <Text style={{color:c.onAccent,fontSize:16,fontWeight:"800"}}>{expense?wt(t,"saveChanges"):wt(t,"createExpense")}</Text>
      </Pressable>
    </View>);
  const form=(
    <View style={{gap:12}}>
      {!expense&&<View ref={tourRef("bill.mode")} collapsable={false} accessibilityRole="radiogroup" style={[shadow,{flexDirection:"row",gap:10,backgroundColor:c.card,borderRadius:24,padding:4}]}>
        {segBtn(mode==="equal",wt(t,"withoutItems"),()=>setMode("equal"),wt(t,"oneAmountForAll"))}
        {segBtn(mode==="items",wt(t,"byItems"),()=>setMode("items"),wt(t,"everyonePicksItems"))}
      </View>}
      <View ref={tourRef("bill.title")} collapsable={false} style={{gap:12}}>
      <View style={{flexDirection:"row",gap:10}}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${wt(t,"categoryFilter")}`} disabled={useBusy||group.locked} onPress={()=>setPicker("category")}
          style={{width:62,height:62,borderRadius:20,backgroundColor:c.tint,alignItems:"center",justifyContent:"center"}}><CategoryIcon category={category} size={26}/></Pressable>
        <TextInput accessibilityLabel={t("Naslov računa","Bill title")} placeholder={wt(t,"billTitlePh")} placeholderTextColor={c.muted} value={note}
          onChangeText={value=>{setNote(value);if(!manualCategory)setCategory(inferCategory(value))}} maxLength={200} editable={!useBusy&&!group.locked} autoFocus={!expense&&!startCamera}
          style={{flex:1,minWidth:0,height:62,borderRadius:20,borderWidth:2,borderColor:c.accent,backgroundColor:c.card,color:c.ink,fontSize:width<=560?(note?18:16):20,fontWeight:note?"800":"600",paddingHorizontal:width<=560?14:18,...(Platform.OS==="web"?{outlineStyle:"none"} as object:{})}}/>
      </View>
      <View style={[shadow,{flexDirection:"row",alignItems:"center",gap:12,backgroundColor:c.card,borderRadius:16,paddingVertical:8,paddingHorizontal:14}]}>
        <Text style={{flex:1,fontSize:11,fontWeight:"700",color:c.muted}}>{wt(t,"billCurrency")}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t("Odaberi valutu","Choose currency")}: ${currency}`} disabled={useBusy||group.locked} onPress={()=>setPicker("currency")}
          style={[shadow,{height:44,minWidth:150,borderRadius:16,paddingHorizontal:12,backgroundColor:c.card,flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8}]}>
          <Text style={{fontSize:12,fontWeight:"800",color:c.ink}}>{currency} · {currencySymbol(currency)}</Text><ChevronDown size={16} color={c.ink}/>
        </Pressable>
      </View>
      </View>
      {payerBlock}
      {mode==="equal"?equalBlock:<>{scanBlock}{itemsBlock}</>}
    </View>);
  return (
    <View style={{flex:1}}>
      <ScrollView ref={tourScroll.scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={pageStyle(width,"editor",false)}>
        <View ref={tourScroll.content} collapsable={false} style={{gap:12}}>
        <View style={{flexDirection:"row",alignItems:"center",gap:12,marginBottom:0}}>
          {onBack?<BackButton chevron label={wt(t,"backToGroup")} onPress={onBack}/>:<View style={{width:44}}/>}
          <Text style={{flex:1,textAlign:"center",fontSize:17,fontWeight:"800",color:c.ink}}>{expense?wt(t,"editExpense"):wt(t,"newExpense")}</Text>
          <View style={{width:44}}/>
        </View>
        {createdId||confirmed?(<View style={card}><Txt>{t("Račun je spremljen.","Bill saved.")}</Txt><BigButton label={t("Otvori grupu","Open group")} onPress={()=>void run(()=>done())}/></View>)
          :(<>{form}{previewCard}</>)/* kao web: jedan stupac i na desktopu, pregled podjele ispod */}
        </View>
      </ScrollView>
      <Sheet open={picker==="category"} onClose={()=>setPicker(null)} title={t("Kategorija računa","Bill category")}>
        <Pressable accessibilityRole="button" onPress={()=>{setManualCategory(false);setCategory(inferCategory(note));setPicker(null)}} style={{flexDirection:"row",alignItems:"center",gap:12,minHeight:52,paddingHorizontal:10,borderRadius:14,backgroundColor:!manualCategory?c.tint:"transparent"}}>
          <CategoryIcon category={inferCategory(note)}/><Txt bold style={{flex:1}}>Auto · {(()=>{const k=categories.find(x=>x.id===inferCategory(note));return k?t(k.hr,k.en):t("Ostalo","Other")})()}</Txt>{!manualCategory&&<Check size={16} color={c.accent}/>}
        </Pressable>
        {categories.map(x=><Pressable key={x.id} accessibilityRole="button" onPress={()=>{setCategory(x.id);setManualCategory(true);setPicker(null)}} style={{flexDirection:"row",alignItems:"center",gap:12,minHeight:52,paddingHorizontal:10,borderRadius:14,backgroundColor:manualCategory&&category===x.id?c.tint:"transparent"}}>
          <CategoryIcon category={x.id}/><Txt style={{flex:1}}>{t(x.hr,x.en)}</Txt>{manualCategory&&category===x.id&&<Check size={16} color={c.accent}/>}</Pressable>)}
      </Sheet>
      <CurrencyPicker visible={picker==="currency"} selected={currency} always={[baseCurrency,currencyNotice?.code]} onSelect={code=>{if(code!==currency){setCurrency(code);setQuote(null);}setCurrencyTouched(true);setCurrencyNotice(null);setPicker(null)}} onClose={()=>setPicker(null)}/>
    </View>
  );
}
