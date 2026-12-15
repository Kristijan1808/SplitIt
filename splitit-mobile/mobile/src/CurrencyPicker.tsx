import React, { useEffect, useMemo, useState } from "react";
import { Modal, View, FlatList, Pressable } from "react-native";
import { Check, X } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { api, type CurrencyOption } from "./api";
import { Button, Field, Txt, useUI } from "./ui";
import { wt } from "./webStrings";
import { currencySections } from "./currencyOrder.mjs";
import { recentCurrencies, rememberCurrency, useMyCurrencies } from "./currencyPrefs";

let catalog: Promise<CurrencyOption[]> | null = null;
/** Popis valuta se učita jednom po pokretanju; neuspjeh se ne pamti. */
export function loadCurrencies() {
  if (!catalog) catalog = api.currencies().catch((e) => { catalog = null; throw e; });
  return catalog;
}

function useCatalog(visible: boolean) {
  const [rows, setRows] = useState<CurrencyOption[]>([]), [error, setError] = useState(""), [loading, setLoading] = useState(false), [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!visible) return;
    let alive = true; setLoading(true); setError("");
    loadCurrencies().then((x) => { if (alive) setRows(x); }).catch((e) => { if (alive) setError(e.message); }).finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [visible, retry]);
  return { rows, error, loading, retry: () => setRetry((n) => n + 1) };
}

type Row = { kind: "cur"; code: string; name: string; first: boolean; last: boolean } | { kind: "all"; n: number } | { kind: "head" } | { kind: "empty" };
const group = (list: CurrencyOption[]) => list.map((c, i) => ({ kind: "cur" as const, ...c, first: i === 0, last: i === list.length - 1 }));
const toRows = (s: { mine: CurrencyOption[]; rest: CurrencyOption[]; hidden: number }): Row[] => [
  ...group(s.mine),
  ...(s.hidden ? [{ kind: "all" as const, n: s.hidden }] : []),
  ...(s.rest.length && s.mine.length ? [{ kind: "head" as const }] : []),
  ...group(s.rest),
  ...(!s.mine.length && !s.rest.length ? [{ kind: "empty" as const }] : []),
];

function Sheet({ visible, title, onClose, children, footer }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  const { t, c } = useUI();
  const insets = useSafeAreaInsets();
  // Panel odozdo kao na webu: ručka, naslov i X, sadržaj, podnožje.
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessible={false} onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(20,16,40,0.5)", justifyContent: "flex-end", alignItems: "center" }}>
        <Pressable accessible={false} accessibilityViewIsModal onPress={() => undefined} style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 12, paddingHorizontal: 20, paddingBottom: 24 + insets.bottom, width: "100%", maxWidth: 520, height: "86%", gap: 10, cursor: "auto" } as object}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.line, alignSelf: "center", marginBottom: 6 }} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Txt bold size={20} style={{ flex: 1, fontWeight: "800" }}>{title}</Txt>
            <Pressable accessibilityRole="button" accessibilityLabel={t("Zatvori", "Close")} onPress={onClose} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }}><X size={18} color={c.ink} /></Pressable>
          </View>
          {children}
          {footer}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function List({ rows, selected, multi, onPick, onShowAll, busy }: { rows: Row[]; selected: string[]; multi?: boolean; onPick: (code: string) => void; onShowAll: () => void; busy?: boolean }) {
  const { t, c } = useUI();
  return (
    <FlatList
      data={rows}
      keyExtractor={(r, i) => (r.kind === "cur" ? r.code : r.kind + i)}
      keyboardShouldPersistTaps="handled"
      renderItem={({ item }) => {
        if (item.kind === "empty") return <Txt muted>{wt(t, "noCurrencyMatch")}</Txt>;
        if (item.kind === "head") return <Txt bold size={12} style={{ marginTop: 12, marginBottom: 8, marginLeft: 4, letterSpacing: 0.5, fontWeight: "800" }}>{wt(t, "otherCurrencies").toUpperCase()}</Txt>;
        if (item.kind === "all") return <View style={{ marginTop: 10, alignSelf: "flex-start" }}><Button secondary label={wt(t, "showAllCurrencies").replace("{n}", String(item.n))} onPress={onShowAll} /></View>;
        const on = selected.includes(item.code);
        return (
          <Pressable disabled={busy} accessibilityRole={multi ? "checkbox" : "radio"} accessibilityState={multi ? { checked: on } : { selected: on }} accessibilityLabel={`${item.code} ${item.name}`} onPress={() => onPick(item.code)}
            style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, minHeight: 52, backgroundColor: c.card, borderTopWidth: item.first ? 0 : 1, borderColor: c.line, borderTopLeftRadius: item.first ? 18 : 0, borderTopRightRadius: item.first ? 18 : 0, borderBottomLeftRadius: item.last ? 18 : 0, borderBottomRightRadius: item.last ? 18 : 0 }}>
            <Txt bold style={{ width: 48, fontWeight: "800" }}>{item.code}</Txt>
            <Txt size={14} style={{ flex: 1, color: on ? c.ink : c.muted, fontWeight: "600" }}>{item.name}</Txt>
            {on && <Check size={18} color={c.accent} />}
          </Pressable>
        );
      }}
    />
  );
}

/** Odabir valute računa ili grupe: gore moje valute, ostale iza "Prikaži sve", pretraga po svima. */
export function CurrencyPicker({ visible, selected, onSelect, onClose, always = [] }: { visible: boolean; selected: string; onSelect: (code: string) => void; onClose: () => void; always?: (string | null | undefined)[] }) {
  const { t, c, busy } = useUI();
  const { rows, error, loading, retry } = useCatalog(visible);
  const mine = useMyCurrencies();
  const [search, setSearch] = useState(""), [showAll, setShowAll] = useState(false);
  useEffect(() => { if (visible) { setSearch(""); setShowAll(false); } }, [visible]);
  const list = useMemo(() => toRows(currencySections(rows, { preferred: mine, recent: visible ? recentCurrencies() : [], always: [selected, ...always], query: search, showAll })), [rows, mine, visible, selected, always, search, showAll]);
  return (
    <Sheet visible={visible} title={wt(t, "chooseCurrency")} onClose={onClose}>
      <Field label={wt(t, "searchCurrency")} value={search} onChange={setSearch} />
      {loading && !rows.length ? <Txt muted>{t("Učitavanje valuta…", "Loading currencies…")}</Txt>
        : error && !rows.length ? <><Txt style={{ color: c.danger }}>{error}</Txt><Button label={t("Pokušaj ponovno", "Retry")} onPress={retry} /></>
        : <List rows={list} selected={[selected]} busy={busy} onShowAll={() => setShowAll(true)} onPick={(code) => { rememberCurrency(code); onSelect(code); }} />}
    </Sheet>
  );
}

/** Postavke: odabir mojih valuta (više njih). */
export function MyCurrenciesEditor({ visible, initial, onSave, onClose }: { visible: boolean; initial: string[]; onSave: (list: string[]) => Promise<void>; onClose: () => void }) {
  const { t, c } = useUI();
  const { rows, error, loading, retry } = useCatalog(visible);
  const [picked, setPicked] = useState(initial), [search, setSearch] = useState(""), [saving, setSaving] = useState(false), [saveError, setSaveError] = useState("");
  useEffect(() => { if (visible) { setPicked(initial); setSearch(""); setSaveError(""); } }, [visible]); // eslint-disable-line react-hooks/exhaustive-deps
  const list = useMemo(() => toRows(currencySections(rows, { preferred: initial, recent: [], always: [], query: search, showAll: true })), [rows, initial, search]);
  const toggle = (code: string) => setPicked((p) => (p.includes(code) ? p.filter((x) => x !== code) : [...p, code]));
  const save = async () => {
    setSaving(true); setSaveError("");
    try { await onSave(picked); onClose(); } catch (e) { setSaveError(e instanceof Error ? e.message : String(e)); } finally { setSaving(false); }
  };
  return (
    <Sheet visible={visible} title={wt(t, "myCurrencies")} onClose={onClose} footer={<View style={{ gap: 8 }}>
      {!!saveError && <Txt style={{ color: c.danger }}>{saveError}</Txt>}
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <Txt muted size={13} style={{ flex: 1 }}>{picked.length ? wt(t, "currenciesSelected").replace("{n}", String(picked.length)) : wt(t, "myCurrenciesNone")}</Txt>
        {picked.length > 0 && <Pressable accessibilityRole="button" onPress={() => setPicked([])} style={{ paddingVertical: 8 }}><Txt bold style={{ color: c.accent }}>{wt(t, "currenciesClear")}</Txt></Pressable>}
      </View>
      <Button label={wt(t, "currenciesSave")} onPress={() => void save()} disabled={saving} />
    </View>}>
      <Txt muted size={13} style={{ lineHeight: 19 }}>{wt(t, "myCurrenciesHint")}</Txt>
      <Field label={wt(t, "searchCurrency")} value={search} onChange={setSearch} />
      {loading && !rows.length ? <Txt muted>{t("Učitavanje valuta…", "Loading currencies…")}</Txt>
        : error && !rows.length ? <><Txt style={{ color: c.danger }}>{error}</Txt><Button label={t("Pokušaj ponovno", "Retry")} onPress={retry} /></>
        : <List multi rows={list} selected={picked} onShowAll={() => undefined} onPick={toggle} />}
    </Sheet>
  );
}
