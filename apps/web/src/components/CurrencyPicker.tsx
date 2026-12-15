import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search, X } from "lucide-react";
import { api } from "../api";
import { useLanguage } from "../i18n";
import { currencySections, type CurrencyRow } from "../currencyOrder";
import { myCurrencies, onCurrencyPrefs, recentCurrencies, rememberCurrency } from "../currencyPrefs";

let catalog: Promise<CurrencyRow[]> | null = null;
/** Popis valuta se učita jednom po sesiji; neuspjeh se ne pamti. */
export function loadCurrencies() {
  if (!catalog) catalog = api.currencies().catch((e) => { catalog = null; throw e; });
  return catalog;
}

export function useCurrencyCatalog() {
  const [rows, setRows] = useState<CurrencyRow[]>([]);
  const [error, setError] = useState("");
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setError("");
    loadCurrencies().then((r) => { if (alive) setRows(r); }).catch((e) => { if (alive) setError(e instanceof Error ? e.message : String(e)); });
    return () => { alive = false; };
  }, [tick]);
  return { rows, error, retry: () => setTick((n) => n + 1) };
}

export function useMyCurrencies() {
  const [list, setList] = useState(myCurrencies);
  useEffect(() => onCurrencyPrefs(() => setList(myCurrencies())), []);
  return list;
}

/** Popis valuta u listu: pretraga, a ispod oznake (jedna ili više). */
function CurrencyList({ sections, selected, multi, onPick, onShowAll }: {
  sections: { mine: CurrencyRow[]; rest: CurrencyRow[]; hidden: number };
  selected: string[]; multi?: boolean; onPick: (code: string) => void; onShowAll: () => void;
}) {
  const { t } = useLanguage();
  const row = (c: CurrencyRow) => {
    const on = selected.includes(c.code);
    return (
      <li key={c.code}>
        <button type="button" role={multi ? "checkbox" : "radio"} aria-checked={on} className={"zCurRow" + (on ? " on" : "")} onClick={() => onPick(c.code)}>
          <b>{c.code}</b><span>{c.name}</span>{on && <Check size={18} aria-hidden="true" />}
        </button>
      </li>
    );
  };
  const empty = !sections.mine.length && !sections.rest.length;
  return (
    <div className="zCurLists" role={multi ? "group" : "radiogroup"} aria-label={t("chooseCurrency")}>
      {empty && <p className="zMuted zCurEmpty">{t("noCurrencyMatch")}</p>}
      {sections.mine.length > 0 && <ul className="zCurList">{sections.mine.map(row)}</ul>}
      {sections.hidden > 0 && <button type="button" className="zBtnG sm zCurAll" onClick={onShowAll}>{t("showAllCurrencies").replace("{n}", String(sections.hidden))}</button>}
      {sections.rest.length > 0 && <>
        {sections.mine.length > 0 && <h3 className="zLbl zCurHead">{t("otherCurrencies")}</h3>}
        <ul className="zCurList">{sections.rest.map(row)}</ul>
      </>}
    </div>
  );
}

function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  const { t } = useLanguage();
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="zOverlay zCurOverlay" onClick={onClose}>
      <div className="zSheet zCurSheet" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <div className="zSheetHead"><div className="grow"><b>{title}</b></div>
          <button type="button" className="zBack" aria-label={t("close")} onClick={onClose}><X size={18} aria-hidden="true" /></button></div>
        {children}
        {footer}
      </div>
    </div>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = useLanguage();
  const ref = useRef<HTMLInputElement>(null);
  // Na mobitelu tipkovnica ne iskače sama (popis je odmah vidljiv); na računalu se odmah može tipkati.
  useEffect(() => { if (!window.matchMedia?.("(pointer: coarse)").matches) ref.current?.focus(); }, []);
  return (
    <label className="zSearch zCurSearch"><Search size={18} aria-hidden="true" />
      <input ref={ref} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={t("searchCurrency")} aria-label={t("searchCurrency")} autoComplete="off" />
    </label>
  );
}

/** Odabir valute računa ili grupe: gore moje valute, ostale iza "Prikaži sve", pretraga po svima. */
export function CurrencyPicker({ value, onChange, always = [], disabled, ariaLabel }: {
  value: string; onChange: (code: string) => void; always?: (string | null | undefined)[]; disabled?: boolean; ariaLabel: string;
}) {
  const { t } = useLanguage();
  const { rows, error, retry } = useCurrencyCatalog();
  const mine = useMyCurrencies();
  const [open, setOpen] = useState(false), [query, setQuery] = useState(""), [showAll, setShowAll] = useState(false);
  const name = rows.find((c) => c.code === value)?.name;
  const sections = useMemo(() => currencySections(rows.length ? rows : [{ code: value, name: name ?? value }], {
    preferred: mine, recent: open ? recentCurrencies() : [], always: [value, ...always], query, showAll,
  }), [rows, mine, value, always, query, showAll, open, name]);
  const close = () => { setOpen(false); setQuery(""); setShowAll(false); };
  return <>
    <button type="button" className="zCurBtn" aria-haspopup="dialog" aria-label={`${ariaLabel}: ${value}${name ? " · " + name : ""}`} disabled={disabled} onClick={() => setOpen(true)}>
      <b>{value}</b>{name && <span>{name}</span>}<ChevronDown size={18} aria-hidden="true" />
    </button>
    {open && <Sheet title={t("chooseCurrency")} onClose={close}>
      <SearchBox value={query} onChange={setQuery} />
      {error && !rows.length ? <p className="zMuted">{error} <button type="button" className="zLinkBtn" onClick={retry}>{t("retryBillParse")}</button></p> : null}
      <div className="zCurScroll">
        <CurrencyList sections={sections} selected={[value]} onShowAll={() => setShowAll(true)} onPick={(code) => { rememberCurrency(code); onChange(code); close(); }} />
      </div>
    </Sheet>}
  </>;
}

/** Postavke: odabir mojih valuta (više njih). */
export function MyCurrenciesEditor({ initial, onSave, onClose }: { initial: string[]; onSave: (list: string[]) => Promise<void>; onClose: () => void }) {
  const { t } = useLanguage();
  const { rows, error, retry } = useCurrencyCatalog();
  const [picked, setPicked] = useState(initial), [query, setQuery] = useState(""), [busy, setBusy] = useState(false), [saveError, setSaveError] = useState("");
  // Odabrane su gore (redom kako su odabrane), ostale ispod; ovdje se uvijek vide sve.
  const sections = useMemo(() => currencySections(rows, { preferred: initial, recent: [], always: [], query, showAll: true }), [rows, initial, query]);
  const toggle = (code: string) => setPicked((p) => (p.includes(code) ? p.filter((c) => c !== code) : [...p, code]));
  const save = async () => {
    setBusy(true); setSaveError("");
    try { await onSave(picked); onClose(); } catch (e) { setSaveError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  return (
    <Sheet title={t("myCurrencies")} onClose={onClose} footer={
      <div className="zCurFoot">
        {saveError && <p className="zErr" role="alert">{saveError}</p>}
        <div className="zCurFootRow">
          <span className="zMuted">{picked.length ? t("currenciesSelected").replace("{n}", String(picked.length)) : t("myCurrenciesNone")}</span>
          {picked.length > 0 && <button type="button" className="zLinkBtn" onClick={() => setPicked([])}>{t("currenciesClear")}</button>}
        </div>
        <button type="button" className="zBtn" disabled={busy} onClick={() => void save()}>{t("currenciesSave")}</button>
      </div>}>
      <small className="zMuted">{t("myCurrenciesHint")}</small>
      <SearchBox value={query} onChange={setQuery} />
      {error && !rows.length ? <p className="zMuted">{error} <button type="button" className="zLinkBtn" onClick={retry}>{t("retryBillParse")}</button></p> : null}
      <div className="zCurScroll">
        <CurrencyList multi sections={sections} selected={picked} onShowAll={() => undefined} onPick={toggle} />
      </div>
    </Sheet>
  );
}
