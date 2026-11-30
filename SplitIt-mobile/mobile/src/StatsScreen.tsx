import React, { useEffect, useMemo, useState } from "react";
import { View, Pressable, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { Text } from "./font";
import { ChartColumn } from "lucide-react-native";
import { Txt, useUI } from "./ui";
import { api } from "./api";
import { storage, type SavedGroup } from "./storage";
import type { Expense, GroupSnapshot } from "./types";
import { day, ym, inPeriod, usedBy, paidBy, type Period } from "./statsMath";
import { CategoryIcon, GroupIcon, GroupTile, SubHeader, catLabel, money, pageStyle, shadow, type Category } from "./kit";

/** Statistika — ista pravila izračuna kao web (StatsPage.tsx). */
const MONTHS: Record<string, string[]> = {
  hr: ["sij", "velj", "ožu", "tra", "svi", "lip", "srp", "kol", "ruj", "lis", "stu", "pro"],
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
};
const lastMonths = (n: number, lang: string) => { const now = new Date(); return Array.from({ length: n }, (_, i) => { const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1); return { key: ym(d), label: (MONTHS[lang] ?? MONTHS.en)[d.getMonth()] }; }); };
const short = (n: number, cur = "EUR") => (Math.abs(n) >= 1000 ? (n / 1000).toLocaleString("hr-HR", { maximumFractionDigits: 1 }) + "k" : Math.round(n).toLocaleString("hr-HR")) + (cur === "EUR" ? " €" : " " + cur);
const fade = (hex: string, bg: string) => {
  // Svjetlija nijansa naglaska (42 % naglaska + 58 % podloge), kao color-mix na webu.
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  if (!/^#[0-9a-f]{6}$/i.test(hex) || !/^#[0-9a-f]{6}$/i.test(bg)) return hex;
  const a = p(hex), b = p(bg);
  return "#" + a.map((v, i) => Math.round(v * 0.42 + b[i] * 0.58).toString(16).padStart(2, "0")).join("");
};

function Card({ title, children, wide }: React.PropsWithChildren<{ title: string; wide?: boolean }>) {
  const { c } = useUI();
  return (
    <View style={[shadow, { backgroundColor: c.card, borderRadius: 22, padding: 18, gap: 14 }, wide && { flexBasis: "100%" }]}>
      <Txt bold size={16} style={{ fontWeight: "800" }}>{title}</Txt>
      {children}
    </View>
  );
}
type BarRow = { key: string; name: string; value: number; icon?: React.ReactNode };
function Bars({ rows, cur }: { rows: BarRow[]; cur: string }) {
  const { c } = useUI();
  const max = Math.max(...rows.map((r) => r.value), 0.01);
  return (
    <View style={{ gap: 14 }}>
      {rows.map((r) => (
        <View key={r.key} accessible accessibilityLabel={`${r.name}: ${money(r.value, cur)}`} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {r.icon && <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.tint, alignItems: "center", justifyContent: "center", overflow: "hidden" }}>{r.icon}</View>}
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 10 }}>
              <Txt bold size={14} style={{ flexShrink: 1 }}>{r.name}</Txt>
              <Txt bold size={14}>{money(r.value, cur)}</Txt>
            </View>
            <View style={{ height: 8, borderRadius: 4, backgroundColor: c.tint, overflow: "hidden" }}>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: c.accent, width: `${Math.max(2, (r.value / max) * 100)}%` }} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}
function Columns({ cols, cur, label }: { cols: { key: number; label: string; value: number }[]; cur: string; label: string }) {
  const { c } = useUI();
  const max = Math.max(...cols.map((x) => x.value), 0.01), now = ym(new Date()), soft = fade(c.accent, c.card);
  return (
    <View accessible accessibilityLabel={label + ": " + cols.map((x) => x.label + " " + money(x.value, cur)).join(", ")} style={{ flexDirection: "row", gap: 8, height: 180, alignItems: "stretch" }}>
      {cols.map((x) => (
        <View key={x.key} style={{ flex: 1, gap: 6, alignItems: "center" }}>
          <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: "700", color: x.key === now ? c.ink : c.muted, minHeight: 14 }}>{x.value > 0 ? short(x.value, cur) : ""}</Text>
          <View style={{ flex: 1, width: "100%", justifyContent: "flex-end", alignItems: "center", borderBottomWidth: 1, borderColor: c.line }}>
            <View style={{ width: "80%", maxWidth: 36, height: `${x.value > 0 ? Math.max(3, (x.value / max) * 100) : 0}%`, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: x.key === now ? c.accent : soft }} />
          </View>
          <Text style={{ fontSize: 12, fontWeight: "600", color: x.key === now ? c.ink : c.muted }}>{x.label.charAt(0).toUpperCase() + x.label.slice(1)}</Text>
        </View>
      ))}
    </View>
  );
}
function PaidUsed({ rows, cur }: { rows: { id: string; name: string; paid: number; used: number; me: boolean }[]; cur: string }) {
  const { c, t } = useUI();
  const max = Math.max(...rows.flatMap((r) => [r.paid, r.used]), 0.01), soft = fade(c.accent, c.card);
  const bar = (v: number, col: string, label: string) => (
    <View accessible accessibilityLabel={`${label}: ${money(v, cur)}`} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
      <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: c.tint, overflow: "hidden" }}>
        <View style={{ height: 8, borderRadius: 4, backgroundColor: col, width: `${v > 0 ? Math.max(2, (v / max) * 100) : 0}%` }} />
      </View>
      <Text style={{ minWidth: 84, textAlign: "right", fontSize: 12, fontWeight: "600", color: c.muted }}>{money(v, cur)}</Text>
    </View>
  );
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", gap: 16, marginTop: -4 }}>
        {[[t("Platio", "Paid"), c.accent], [t("Potrošio", "Used"), soft]].map(([l, col]) => (
          <View key={l} style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><View style={{ width: 12, height: 12, borderRadius: 4, backgroundColor: col }} /><Txt muted size={13} bold>{l}</Txt></View>
        ))}
      </View>
      {rows.map((r) => (
        <View key={r.id} style={{ gap: 6 }}>
          <Txt bold size={14}>{r.name}{r.me && <Text style={{ color: c.muted, fontWeight: "600" }}> · {t("ti", "you")}</Text>}</Txt>
          {bar(r.paid, c.accent, t("Platio", "Paid"))}
          {bar(r.used, soft, t("Potrošio", "Used"))}
        </View>
      ))}
    </View>
  );
}
function Tiles({ items }: { items: [string, string][] }) {
  const { c } = useUI();
  // Kao web .zStatTiles: od 720 px sve pločice u jednom retku (prva 1.4 : 1 : 1).
  const row = useWindowDimensions().width >= 720;
  const [hero, ...rest] = items;
  const heroTile = (
    <View style={{ flex: row ? 1.4 : undefined, minWidth: 0, backgroundColor: c.hero, borderRadius: 20, paddingVertical: 18, paddingHorizontal: 20, gap: 4, justifyContent: "space-between" }}>
      <Text style={{ color: "#ffffffe0", fontSize: 13, fontWeight: "600" }}>{hero[0]}</Text>
      <Text style={{ color: "#fff", fontSize: row ? 24 : 34, fontWeight: "800", letterSpacing: -0.7 }}>{hero[1]}</Text>
    </View>
  );
  const others = rest.map(([k, v]) => (
    <View key={k} style={[shadow, { flex: 1, minWidth: 0, backgroundColor: c.card, borderRadius: 20, paddingVertical: 12, paddingHorizontal: rest.length > 2 ? 12 : 16, gap: 4, justifyContent: "space-between" }]}>
      <Txt muted size={13} bold>{k}</Txt>
      <Txt bold size={rest.length > 2 ? 17 : 20} style={{ fontWeight: "800" }}>{v}</Txt>
    </View>
  ));
  return row ? (
    <View style={{ flexDirection: "row", gap: 10 }}>{heroTile}{others}</View>
  ) : (
    <View style={{ gap: 10 }}>
      {heroTile}
      <View style={{ flexDirection: "row", gap: 10 }}>{others}</View>
    </View>
  );
}
function PeriodTabs({ p, set }: { p: Period; set: (p: Period) => void }) {
  const { c, t } = useUI();
  const label: Record<Period, string> = { all: t("Sve", "All"), q: t("Zadnja 3 mj.", "Last 3 months"), month: t("Ovaj mjesec", "This month") };
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {(["all", "q", "month"] as Period[]).map((k) => (
        <Pressable key={k} accessibilityRole="tab" accessibilityState={{ selected: p === k }} onPress={() => set(k)} style={{ height: 38, paddingHorizontal: 16, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: p === k ? c.accent : c.card }}>
          <Text style={{ fontSize: 14, fontWeight: "700", color: p === k ? c.onAccent : c.muted }}>{label[k]}</Text>
        </Pressable>
      ))}
    </View>
  );
}
const catRows = (list: Expense[], val: (e: Expense) => number, lang: (hr: string, en: string) => string): BarRow[] => {
  const m = new Map<Category, number>();
  for (const e of list) { const k = (e.category || "other") as Category; m.set(k, (m.get(k) ?? 0) + val(e)); }
  return [...m].filter(([, v]) => v > 0.004).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, name: lang(...(catLabel[k] ?? catLabel.other)), value: v, icon: <CategoryIcon category={k} size={19} /> }));
};
function Grid({ children }: React.PropsWithChildren) {
  const wide = useWindowDimensions().width >= 1024;
  if (!wide) return <View style={{ gap: 14 }}>{children}</View>;
  return <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 14 }}>{React.Children.map(children, (ch) => ch ? <View style={{ flexBasis: "48%", flexGrow: 1 }}>{ch}</View> : null)}</View>;
}

export function GroupStatsScreen({ data, participantId, onBack, onOpenExpense }: { data: GroupSnapshot; participantId?: string; onBack: () => void; onOpenExpense?: (e: Expense) => void }) {
  const { c, t } = useUI();
  const width = useWindowDimensions().width;
  const lang = t("hr", "en");
  const [p, setP] = useState<Period>("all");
  const d = useMemo(() => {
    const cur = data.group.currency || "EUR", people = data.group.people || [], list = (data.group.expenses || []).filter((e) => inPeriod(e, p));
    const me = participantId ?? data.workflow?.people?.find((x) => x.mine)?.id;
    const total = list.reduce((a, e) => a + Number(e.totalAmount), 0), active = people.filter((x) => !x.inactive).length || people.length || 1;
    const pu = people.map((x) => ({ id: x.id, name: x.name, me: x.id === me, paid: list.reduce((a, e) => a + paidBy(e, x.id), 0), used: list.reduce((a, e) => a + usedBy(e, x.id), 0) }))
      .filter((r) => r.paid > 0.004 || r.used > 0.004).sort((a, b) => Number(b.me) - Number(a.me) || b.used - a.used);
    const all = data.group.expenses || [], months = lastMonths(6, lang).map((m) => ({ ...m, value: all.filter((e) => ym(day(e)) === m.key).reduce((a, e) => a + Number(e.totalAmount), 0) }));
    return { cur, list, total, perPerson: total / active, mine: me ? list.reduce((a, e) => a + usedBy(e, me), 0) : undefined, byCat: catRows(list, (e) => Number(e.totalAmount), t), pu, months,
      top: [...list].sort((a, b) => Number(b.totalAmount) - Number(a.totalAmount)).slice(0, 5) };
  }, [data, p, participantId, lang]);
  const tiles: [string, string][] = [[t("Ukupno potrošeno", "Total spent"), money(d.total, d.cur)], [t("Računa", "Bills"), String(d.list.length)], [t("Prosjek po osobi", "Average per person"), money(d.perPerson, d.cur)]];
  if (d.mine !== undefined) tiles.push([t("Tvoj udio", "Your share"), money(d.mine, d.cur)]);
  return (
    <ScrollView contentContainerStyle={[pageStyle(width), { gap: 16 }]}>
      <SubHeader onBack={onBack} title={t("Statistika", "Statistics")} subtitle={data.group.name} tile={<GroupTile avatar={data.workflow?.avatar} name={data.group.name} size={48} icon={22} accent />} />
      <PeriodTabs p={p} set={setP} />
      <Tiles items={tiles} />
      {!d.list.length ? (
        <View style={{ backgroundColor: c.card, borderRadius: 20, padding: 22 }}><Txt muted style={{ textAlign: "center" }}>{t("Nema računa u ovom razdoblju.", "No bills in this period.")}</Txt></View>
      ) : (
        <Grid>
          <Card title={t("Po kategoriji", "By category")}><Bars rows={d.byCat} cur={d.cur} /></Card>
          <Card title={t("Platio i potrošio", "Paid vs. used")}><PaidUsed rows={d.pu} cur={d.cur} /></Card>
          <Card title={t("Kroz mjesece", "Over time")}><Columns cols={d.months} cur={d.cur} label={t("Kroz mjesece", "Over time")} /></Card>
          <Card title={t("Najveći računi", "Biggest bills")}>
            <View style={{ gap: 14 }}>
              {d.top.map((e) => (
                <Pressable key={e.id} accessibilityRole={onOpenExpense ? "button" : undefined} disabled={!onOpenExpense} onPress={() => onOpenExpense?.(e)} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: c.tint, alignItems: "center", justifyContent: "center" }}><CategoryIcon category={e.category} size={19} /></View>
                  <View style={{ flex: 1, minWidth: 0 }}><Txt bold size={14} style={{ flexShrink: 1 }}>{e.note || t("Račun", "Bill")}</Txt><Txt muted size={12}>{day(e).toLocaleDateString("hr-HR")}</Txt></View>
                  <Txt bold size={14}>{money(Number(e.totalAmount), d.cur)}</Txt>
                </Pressable>
              ))}
            </View>
          </Card>
        </Grid>
      )}
    </ScrollView>
  );
}

type GroupData = { slug: string; name: string; avatar?: string; cur: string; me?: string; expenses: Expense[] };
export function OverallStatsScreen({ groups, scope, onBack }: { groups: SavedGroup[]; scope: string; onBack: () => void }) {
  const { c, t } = useUI();
  const width = useWindowDimensions().width;
  const lang = t("hr", "en");
  const [rows, setRows] = useState<GroupData[] | null>(null);
  useEffect(() => {
    let live = true;
    const list = groups.filter((g) => !g.archived);
    const pick = (g: SavedGroup, x: GroupSnapshot): GroupData => ({ slug: g.slug, name: x.group.name, avatar: x.workflow?.avatar ?? g.avatar, cur: x.group.currency || "EUR", me: g.participantId ?? x.workflow?.people?.find((p) => p.mine)?.id, expenses: x.group.expenses || [] });
    // Prvo spremljeni podaci (odmah, radi i bez interneta), zatim svježi u pozadini.
    void Promise.all(list.map(async (g) => { const x = await storage.read<GroupSnapshot | null>(`snapshot.${scope}.${g.slug}`, null); return x?.group ? pick(g, x) : null; }))
      .then((r) => { if (live) setRows((cur) => cur ?? (r.filter(Boolean) as GroupData[])); });
    void Promise.allSettled(list.map(async (g) => { const x = await api.snapshot(g.slug); await storage.write(`snapshot.${scope}.${g.slug}`, x); return pick(g, x); }))
      .then((r) => { const ok = r.flatMap((x) => (x.status === "fulfilled" ? [x.value] : [])); if (live && ok.length) setRows(ok); });
    return () => { live = false; };
  }, [groups, scope]);
  const d = useMemo(() => {
    if (!rows) return null;
    const counts = new Map<string, number>();
    rows.forEach((r) => counts.set(r.cur, (counts.get(r.cur) ?? 0) + 1));
    const cur = [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "EUR", use = rows.filter((r) => r.cur === cur && r.me), other = rows.filter((r) => r.cur !== cur);
    const now = ym(new Date()), mine = (r: GroupData, e: Expense) => usedBy(e, r.me!);
    const sum = (f: (r: GroupData, e: Expense) => number, filter: (e: Expense) => boolean) => use.reduce((a, r) => a + r.expenses.filter(filter).reduce((b, e) => b + f(r, e), 0), 0);
    const month = (e: Expense) => ym(day(e)) === now;
    const byGroup: BarRow[] = use.map((r) => ({ key: r.slug, name: r.name, value: r.expenses.filter(month).reduce((a, e) => a + mine(r, e), 0), icon: <GroupIcon avatar={r.avatar} name={r.name} size={18} color={c.accent} /> })).filter((x) => x.value > 0.004).sort((a, b) => b.value - a.value);
    const m = new Map<Category, number>();
    use.forEach((r) => r.expenses.filter(month).forEach((e) => { const k = (e.category || "other") as Category; m.set(k, (m.get(k) ?? 0) + mine(r, e)); }));
    const byCat: BarRow[] = [...m].filter(([, v]) => v > 0.004).sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ key: k, name: t(...(catLabel[k] ?? catLabel.other)), value: v, icon: <CategoryIcon category={k} size={19} /> }));
    const months = lastMonths(6, lang).map((x) => ({ ...x, value: sum(mine, (e) => ym(day(e)) === x.key) }));
    return { cur, other, thisMonth: sum(mine, month), last: sum(mine, (e) => ym(day(e)) === now - 1), paid: sum((r, e) => paidBy(e, r.me!), month), byGroup, byCat, months };
  }, [rows, lang]);
  const none = <Txt muted>{t("Nema računa u ovom razdoblju.", "No bills in this period.")}</Txt>;
  return (
    <ScrollView contentContainerStyle={[pageStyle(width), { gap: 16 }]}>
      <SubHeader onBack={onBack} title={t("Statistika", "Statistics")} subtitle={t("Ovaj mjesec", "This month")}
        tile={<View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: c.tint, alignItems: "center", justifyContent: "center" }}><ChartColumn size={22} color={c.accent} /></View>} />
      {!groups.length ? (
        <View style={{ backgroundColor: c.card, borderRadius: 20, padding: 22 }}><Txt muted style={{ textAlign: "center" }}>{t("Još nemaš grupa — statistika će se pojaviti kad dodaš prve račune.", "No groups yet — statistics appear once you add your first bills.")}</Txt></View>
      ) : !d ? <Txt muted>{t("Učitavanje…", "Loading…")}</Txt> : (<>
        <Tiles items={[[t("Tvoja potrošnja ovaj mjesec", "Your spending this month"), money(d.thisMonth, d.cur)], [t("Prošli mjesec", "Last month"), money(d.last, d.cur)], [t("Platio si ovaj mjesec", "You paid this month"), money(d.paid, d.cur)]]} />
        <Txt muted size={14}>{t("Tvoj udio je ono što si potrošio — dio računa koji je na tebi, bez obzira tko je platio.", "Your share is what you used — the part of each bill that is on you, no matter who paid.")}</Txt>
        <Grid>
          <Card title={t("Po grupi", "By group")}>{d.byGroup.length ? <Bars rows={d.byGroup} cur={d.cur} /> : none}</Card>
          <Card title={t("Po kategoriji", "By category")}>{d.byCat.length ? <Bars rows={d.byCat} cur={d.cur} /> : none}</Card>
        </Grid>
        <Card title={t("Tvoja potrošnja kroz mjesece", "Your spending over time")}><Columns cols={d.months} cur={d.cur} label={t("Tvoja potrošnja kroz mjesece", "Your spending over time")} /></Card>
        {d.other.length > 0 && <Txt muted size={14}>{t("Grupe u drugoj valuti nisu zbrojene:", "Groups in another currency are not added up:")} {d.other.map((r) => `${r.name} (${r.cur})`).join(", ")}</Txt>}
      </>)}
    </ScrollView>
  );
}
