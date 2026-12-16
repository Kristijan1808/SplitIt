import React, { useEffect, useMemo, useRef, useState } from "react";
import { View, Pressable, RefreshControl, Share, Platform, useWindowDimensions } from "react-native";
import { ScrollView } from "./keyboard";
import { Text, TextInput } from "./font";
import * as Clipboard from "expo-clipboard";
import { Receipt, ArrowLeftRight, Users, Clock3, Search, SlidersHorizontal, Pencil, Copy, LogOut, ChevronRight, ChevronDown, Trash2, Camera, Plus, X } from "lucide-react-native";
import { api, WEB_URL } from "./api";
import { Txt, useUI } from "./ui";
import { OutboxPanel } from "./OutboxPanel";
import { ask } from "./WorkflowPanels";
import { GroupSettings } from "./GroupSettings";
import { cents, requestKey } from "./domain.mjs";
import { BackButton, CategoryIcon, GroupTile, Pill, StatsButton, Toggle, catLabel, money as fmtMoney, pageStyle, shadow, type Category } from "./kit";
import { BigButton } from "./HomeDash";
import { Av, DayHead, HistoryList, ReceiptItem, Sheet } from "./GroupParts";
import { wt } from "./webStrings";
import { useTourRef, useTourScroll } from "./Tour";
import type { Expense, Group, DraftExpense, SettlementResult, HistoryItem, Workflow } from "./types";

export type Snapshot = { group: Group; drafts: DraftExpense[]; settlements: SettlementResult; history: HistoryItem[]; workflow: Workflow; offline?: boolean };
export type Run = (f: () => Promise<void>) => Promise<boolean>;

/** Grupa kao na webu: zaglavlje, kartice (Troškovi/Dugovanja/Sudionici/Povijest), saldo sa Statistikom, pretraga i filtri, računi po danima. */
export function GroupScreen({ data, tab, setTab, run, refresh, participantId, guest, choose, onAdd, onEdit, onBack, onStats, onLeft, notify }: {
  data: Snapshot; tab: string; setTab: (s: string) => void; run: Run; refresh: () => Promise<void>; participantId?: string; guest: boolean;
  choose: (id: string) => Promise<void>; onAdd: (camera?: boolean) => void; onEdit: (expense: Expense) => void;
  onBack: () => void; onStats: () => void; onLeft: () => Promise<void>; notify: (msg: string) => void;
}) {
  const { c, t, busy } = useUI();
  const tourRef = useTourRef(), tourScroll = useTourScroll("group");
  const width = useWindowDimensions().width, wide = width >= 1024;
  const { group: rawGroup, settlements, workflow } = data;
  const g = { ...rawGroup, locked: rawGroup.locked || workflow.archived || !!data.offline };
  const cur = g.currency || "EUR";
  const money = (n: number) => fmtMoney(n, cur);
  const act = (f: () => Promise<unknown>) => run(async () => { await f(); await refresh(); });
  const me = g.people.find((p) => p.id === participantId);
  const balance = settlements.balances.find((p) => p.id === participantId);
  const avatarOf = (id: string) => workflow.people.find((p) => p.id === id)?.avatar ?? null;
  const personName = (id: string) => g.people.find((p) => p.id === id)?.name ?? wt(t, "someone");
  const [refreshing, setRefreshing] = useState(false);
  const pull = () => { setRefreshing(true); void run(refresh).finally(() => setRefreshing(false)); };

  // ---------- Troškovi ----------
  const [search, setSearch] = useState(""), [month, setMonth] = useState(""), [category, setCategory] = useState(""), [pendingOnly, setPendingOnly] = useState(false), [mineOnly, setMineOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false), [limit, setLimit] = useState(30), [openId, setOpenId] = useState<string | null>(null);
  const pendingCount = g.expenses.filter((e) => e.allocationComplete === false || e.paymentIncomplete).length;
  const visible = useMemo(() => g.expenses.filter((e) =>
    (!pendingOnly || e.allocationComplete === false || e.paymentIncomplete) && (!category || (e.category || "other") === category) && (!month || (e.billDate || e.createdAt).startsWith(month))
    && (!search || `${e.note} ${e.items.map((i) => i.name).join(" ")} ${e.payers.map((p) => personName(p.personId)).join(" ")}`.toLowerCase().includes(search.toLowerCase()))
    && (!mineOnly || e.shares.some((p) => p.personId === participantId) || e.payers.some((p) => p.personId === participantId)),
  ).sort((a, b) => String(b.billDate ?? b.createdAt).localeCompare(String(a.billDate ?? a.createdAt))), [g.expenses, pendingOnly, category, month, search, mineOnly, participantId]);
  const activeFilters = [month, category, pendingOnly, mineOnly].filter(Boolean).length;
  const locale = t("hr-HR", "en-GB");
  const lk = (d: Date) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const dayOf = (e: Expense) => String(e.billDate ?? e.createdAt).slice(0, 10);
  const dayLabel = (k: string) => k === lk(new Date()) ? wt(t, "today") : k === lk(new Date(Date.now() - 864e5)) ? wt(t, "yesterday") : new Date(k + "T12:00:00").toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
  const debtsCount = settlements.settlements.filter((x) => x.to === participantId || x.from === participantId).length;
  const negative = (balance?.balance ?? 0) < 0;
  const saldo = (
    <View ref={tourRef("group.saldo")} collapsable={false} style={{ backgroundColor: negative ? c.debt : c.hero, borderRadius: 28, paddingVertical: 22, paddingHorizontal: 24, gap: 2 }}>
      <StatsButton onPress={onStats} tref={tourRef("group.stats")} />
      <Text style={{ color: "rgba(255,255,255,0.9)", fontSize: 13, paddingRight: 118 }}>{me ? `${wt(t, "myBalance")} · ${me.name}` : wt(t, "selectYourParticipant")}</Text>
      <Text style={{ color: "#fff", fontSize: 36, lineHeight: 50, fontWeight: "800", letterSpacing: -1.4 }}>{balance ? `${balance.balance > 0.004 ? "+" : ""}${money(balance.balance)}` : "—"}</Text>
      {balance && Math.abs(balance.balance) >= 0.005 ? (
        <Pressable accessibilityRole="button" onPress={() => setTab("debts")} style={({ pressed }) => ({ alignSelf: "flex-start", marginTop: 8, height: 40, paddingHorizontal: 16, borderRadius: 999, justifyContent: "center", backgroundColor: pressed ? "rgba(255,255,255,0.25)" : "rgba(255,255,255,0.15)" })}>
          <Text style={{ color: "#fff", fontSize: 15, fontWeight: "700" }}>{debtsCount} {wt(t, "groupTabDebts")}</Text>
        </Pressable>
      ) : !me && g.accessType !== "REGISTERED_ONLY" ? (
        <Pressable accessibilityRole="button" onPress={() => setTab("people")} style={{ alignSelf: "flex-start", marginTop: 8, height: 40, paddingHorizontal: 16, borderRadius: 999, justifyContent: "center", backgroundColor: "rgba(255,255,255,0.15)" }}>
          <Text style={{ color: "#fff", fontSize: 15, fontWeight: "700" }}>{wt(t, "whoAreYou")}</Text>
        </Pressable>
      ) : null}
    </View>
  );
  const chip = (label: string, on: boolean, onPress: () => void, disabled = false) => (
    <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: on, disabled }} disabled={disabled} onPress={onPress}
      style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 999, justifyContent: "center", borderWidth: 1, borderColor: on ? c.accent : c.line, backgroundColor: on ? c.tint : c.card, opacity: disabled ? 0.45 : 1 }}>
      <Text style={{ fontSize: 13, fontWeight: "700", color: on ? c.accent : c.ink }}>{label}</Text>
    </Pressable>
  );
  const expenseRow = (e: Expense) => {
    const paid = e.payers.filter((p) => p.personId === participantId).reduce((a, p) => a + Number(p.amount), 0);
    const share = Number(e.shares.find((s) => s.personId === participantId)?.amount ?? 0), net = paid - share, involved = paid > 0 || share > 0;
    const cat = (e.category || "other") as Category;
    const note = !involved ? wt(t, "expenseNotInvolved") : net > 0.004 ? `${wt(t, "expenseYouLentShort")} ${money(net)}` : net < -0.004 ? `${wt(t, "expenseYouOweShort")} ${money(-net)}` : wt(t, "expenseSettled");
    const time = new Date(e.createdAt).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    return (
      <View style={[shadow, { flexDirection: "row", alignItems: "center", backgroundColor: wide && openId === e.id ? c.tint : c.card, borderRadius: 20, paddingVertical: 4, paddingLeft: 4, paddingRight: 8, gap: 6, borderWidth: 2, borderColor: wide && openId === e.id ? c.accent : "transparent" }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${e.note || wt(t, "expenses")}, ${money(Number(e.totalAmount))}`} onPress={() => setOpenId(e.id)}
          style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingLeft: 8, paddingRight: 4, borderRadius: 16, opacity: pressed ? 0.75 : 1 })}>
          <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: c.tint, alignItems: "center", justifyContent: "center" }}><CategoryIcon category={cat} size={21} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Txt bold numberOfLines={1} style={{ fontWeight: "800" }}>{e.note || t("Račun", "Bill")}</Txt>
            <Txt muted size={13}>{e.payers.map((p) => p.person?.name ?? personName(p.personId)).join(", ")} · {time}{e.items.length > 1 ? ` · ${e.items.length} ${wt(t, "itemsCount")}` : ""}</Txt>
            {(e.allocationComplete === false || e.paymentIncomplete) && (
              <View style={{ flexDirection: "row", gap: 6, marginTop: 4, flexWrap: "wrap" }}>
                {e.allocationComplete === false && <Tag label={wt(t, "expenseAwaitingSplit")} />}
                {e.paymentIncomplete && <Tag label={wt(t, "expenseCheckPayers")} />}
              </View>
            )}
          </View>
          <View style={{ alignItems: "flex-end", gap: 2 }}>
            <Txt bold style={{ fontWeight: "800" }}>{money(Number(e.totalAmount))}</Txt>
            {me && <Text style={{ fontSize: 12, fontWeight: "700", color: !involved ? c.muted : net > 0.004 ? c.success : net < -0.004 ? c.debt : c.muted }}>{note}</Text>}
          </View>
        </Pressable>
        {e.canManage && (
          <Pressable accessibilityRole="button" accessibilityLabel={`${t("Uredi račun", "Edit bill")}: ${e.note || ""}`} disabled={g.locked} onPress={() => onEdit(e)} hitSlop={6}
            style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", opacity: g.locked ? 0.4 : pressed ? 0.6 : 1 })}>
            <Pencil size={16} color={c.muted} />
          </Pressable>
        )}
      </View>
    );
  };
  const expensesList = (
    <View style={{ gap: 0 }}>
      <View style={{ flexDirection: "row", gap: 8, marginTop: wide ? 0 : 14 }}>
        <View style={[shadow, { flex: 1, height: 48, borderRadius: 24, backgroundColor: c.card, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14 }]}>
          <Search size={18} color={c.muted} />
          <TextInput value={search} onChangeText={(v) => { setSearch(v); setLimit(30); }} placeholder={wt(t, "searchExpenses")} placeholderTextColor={c.muted} accessibilityLabel={wt(t, "searchExpenses")}
            style={{ flex: 1, height: 48, fontSize: 15, color: c.ink, ...(Platform.OS === "web" ? { outlineStyle: "none" } as object : {}) }} />
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={wt(t, "filtersLabel")} accessibilityState={{ expanded: filtersOpen }} onPress={() => setFiltersOpen((v) => !v)}
          style={[shadow, { minWidth: 48, height: 48, borderRadius: 24, paddingHorizontal: wide ? 16 : 0, flexDirection: "row", gap: 8, backgroundColor: filtersOpen ? c.tint : c.card, alignItems: "center", justifyContent: "center" }]}>
          <SlidersHorizontal size={18} color={c.ink} />
          {wide && <Txt bold size={14} style={{ fontWeight: "700" }}>{wt(t, "filtersLabel")}</Txt>}
          {activeFilters > 0 && <View style={{ position: "absolute", top: 4, right: 4, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: c.accent, alignItems: "center", justifyContent: "center" }}><Text style={{ color: c.onAccent, fontSize: 11, fontWeight: "800" }}>{activeFilters}</Text></View>}
        </Pressable>
      </View>
      {filtersOpen && (
        <View style={[shadow, { marginTop: 10, backgroundColor: c.card, borderRadius: 20, padding: 14, gap: 12 }]}>
          <View style={{ gap: 6 }}>
            <Txt bold size={13}>{wt(t, "monthFilter")}</Txt>
            <TextInput value={month} onChangeText={setMonth} placeholder={t("GGGG-MM", "YYYY-MM")} placeholderTextColor={c.muted} maxLength={7} keyboardType="numbers-and-punctuation"
              style={{ height: 44, borderRadius: 14, borderWidth: 1, borderColor: c.line, paddingHorizontal: 12, color: c.ink, backgroundColor: c.bg }} />
          </View>
          <View style={{ gap: 6 }}>
            <Txt bold size={13}>{wt(t, "categoryFilter")}</Txt>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {chip(wt(t, "allCategories"), !category, () => setCategory(""))}
              {(Object.keys(catLabel) as Category[]).map((k) => chip(t(...catLabel[k]), category === k, () => setCategory(category === k ? "" : k)))}
            </View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {chip(`${wt(t, "pendingExpenses")} (${pendingCount})`, pendingOnly, () => setPendingOnly((v) => !v))}
            {chip(wt(t, "myExpenses"), mineOnly, () => setMineOnly((v) => !v), !participantId)}
          </View>
          {(search || month || category || pendingOnly || mineOnly) && (
            <Pressable accessibilityRole="button" onPress={() => { setSearch(""); setMonth(""); setCategory(""); setPendingOnly(false); setMineOnly(false); }} style={{ alignSelf: "flex-start", minHeight: 36, justifyContent: "center" }}>
              <Txt bold style={{ color: c.accent }}>{wt(t, "clearFilters")}</Txt>
            </Pressable>
          )}
        </View>
      )}
      <View style={{ marginTop: 10 }}><OutboxPanel slug={g.slug} refresh={refresh} offline={!!data.offline} /></View>
      {!g.expenses.length ? (
        <Txt muted style={{ textAlign: "center", marginTop: 24 }}>{wt(t, "noExpensesYet")}</Txt>
      ) : !visible.length ? (
        <Txt muted style={{ marginTop: 18 }}>{wt(t, "noExpensesMatch")}</Txt>
      ) : (
        <View style={{ gap: 8 }}>
          {visible.slice(0, limit).map((e, i, arr) => (
            <React.Fragment key={e.id}>
              {(i === 0 || dayOf(arr[i - 1]) !== dayOf(e)) && <DayHead>{dayLabel(dayOf(e))}</DayHead>}
              {i === 0 ? <View ref={tourRef("group.exp")} collapsable={false}>{expenseRow(e)}</View> : expenseRow(e)}
            </React.Fragment>
          ))}
          {visible.length > limit && <View style={{ marginTop: 6 }}><BigButton white label={t("Prikaži više računa", "Show more bills")} onPress={() => setLimit((n) => n + 30)} /></View>}
        </View>
      )}
    </View>
  );

  const expensesTab = <View>{saldo}{expensesList}</View>;
  // Desktop (kao web): prvi račun je odmah otvoren u desnom stupcu.
  const autoPicked = useRef(false);
  useEffect(() => {
    if (!wide || autoPicked.current || openId || tab !== "overview" || !visible.length) return;
    autoPicked.current = true;
    setOpenId(visible[0].id);
  }, [wide, openId, tab, visible.length]);

  // ---------- Detalj računa (označavanje stavki) ----------
  const open = openId ? g.expenses.find((x) => x.id === openId) : undefined;
  const activePeople = g.people.filter((p) => !workflow.people.find((m) => m.id === p.id)?.inactive);
  const detail = open && (() => {
    const items = open.items ?? [], total = Number(open.totalAmount || 0) || 1;
    const done = new Set(items.flatMap((it) => (it.shares ?? []).map((s) => s.personId)));
    const mine = items.reduce((a, it) => a + Number(it.shares.find((s) => s.personId === participantId)?.amount || 0), 0);
    const body = (
      <>
        {items.length > 0 && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: c.tint, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, marginTop: 4, marginBottom: 6 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt bold>{wt(t, "claimTitle")}</Txt>
              <Txt muted size={12}>{wt(t, "claimProgress").replace("{done}", String(done.size)).replace("{total}", String(activePeople.length))}</Txt>
            </View>
            <View style={{ flexDirection: "row" }}>{activePeople.slice(0, 5).map((p, i) => <View key={p.id} style={{ marginLeft: i ? -6 : 0 }}><Av name={p.name} src={avatarOf(p.id)} i={i} size={26} ring dim={!done.has(p.id)} /></View>)}</View>
          </View>
        )}
        {!me && g.accessType !== "REGISTERED_ONLY" && <Pill label={wt(t, "whoAreYou")} onPress={() => { setOpenId(null); setTab("people"); }} />}
        <View>
          {[...items].sort((a, b) => a.ordinalNumber - b.ordinalNumber).map((item, i, arr) => (
            <ReceiptItem key={item.id} item={item} currency={cur} people={g.people} mine={participantId} last={i === arr.length - 1} disabled={g.locked || busy || !participantId}
              onChange={(v) => void act(() => api.ownItem(g.slug, open.id, item.id, v, true))} />
          ))}
        </View>
        {participantId && items.length > 0 && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: c.tint, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, marginTop: 8 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, fontWeight: "800", letterSpacing: 1, color: c.muted }}>{wt(t, "yourShareLabel").toLocaleUpperCase()}</Text>
              <Text style={{ fontSize: 24, fontWeight: "800", letterSpacing: -0.7, color: c.ink }}>{money(mine)}</Text>
            </View>
            <Pressable accessibilityRole="button" onPress={() => setOpenId(null)} style={{ height: 44, paddingHorizontal: 20, borderRadius: 28, backgroundColor: c.accent, justifyContent: "center" }}>
              <Text style={{ color: c.onAccent, fontWeight: "800", fontSize: 14 }}>{wt(t, "doneLabel")}</Text>
            </Pressable>
          </View>
        )}
        {(open.shares ?? []).length > 0 && (<>
          <DayHead>{wt(t, "whoAteWhat")}</DayHead>
          {open.shares.map((s, si) => {
            const name = s.person?.name ?? personName(s.personId), parts = items.filter((it) => it.shares.some((x) => x.personId === s.personId)).map((it) => it.name);
            return (
              <View key={s.personId} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingHorizontal: 2 }}>
                <Av name={name} src={avatarOf(s.personId)} i={si} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt bold>{name}{s.personId === participantId ? ` (${wt(t, "youShort")})` : ""}</Txt>
                  {parts.length > 0 && <Txt muted size={12}>{parts.join(", ")}</Txt>}
                </View>
                <View style={{ alignItems: "flex-end", gap: 6, minWidth: 66 }}>
                  <Txt bold>{money(Number(s.amount))}</Txt>
                  <View style={{ height: 4, borderRadius: 2, backgroundColor: c.accent, width: `${Math.min(100, (Number(s.amount) / total) * 100)}%`, minWidth: 6 }} />
                </View>
              </View>
            );
          })}
        </>)}
        {open.canManage && (
          <View style={{ flexDirection: "row", gap: 10, marginTop: 18 }}>
            <View style={{ flex: 1 }}><BigButton secondary label={t("Uredi račun", "Edit bill")} disabled={g.locked} icon={<Pencil size={16} color={c.accent} />} onPress={() => { setOpenId(null); onEdit(open); }} /></View>
            <View style={{ flex: 1 }}><BigButton secondary danger label={t("Obriši", "Delete")} disabled={g.locked} icon={<Trash2 size={16} color={c.debt} />}
              onPress={() => ask(t("Obrisati ovaj račun?", "Delete this bill?"), t("Račun će biti uklonjen iz grupe i izračuna dugovanja.", "The bill will be removed from the group and balance calculations."), () => { setOpenId(null); void act(() => api.deleteExpense(g.slug, open.id)); })} /></View>
          </View>
        )}
      </>
    );
    return body;
  })();

  // ---------- Dugovanja ----------
  const [paySheet, setPaySheet] = useState(false), [dir, setDir] = useState<"out" | "in">("out"), [to, setTo] = useState(""), [amount, setAmount] = useState(""), [note, setNote] = useState(""), [reqId, setReqId] = useState(requestKey);
  const [remind, setRemind] = useState<{ name: string; amount: number } | null>(null);
  const startPay = (d: "out" | "in", person = "", amt = "") => { setDir(d); setTo(person); setAmount(amt); setNote(""); setPaySheet(true); };
  const savePay = () => {
    const value = cents(amount.replace(",", ".")) / 100;
    if (!participantId || !to || !(value > 0)) return;
    const from = dir === "out" ? participantId : to, toId = dir === "out" ? to : participantId;
    ask(wt(t, "saveRepayment") + "?", `${personName(from)} → ${personName(toId)} · ${money(value)}`, () => void run(async () => {
      await api.transfer(g.slug, { requestId: reqId, fromId: from, toId, amount: value, note, occurredAt: new Date().toISOString() });
      setReqId(requestKey()); setPaySheet(false); await refresh();
    }));
  };
  const balances = settlements.balances;
  const debtsTab = (
    <View style={{ gap: 14 }}>
      <View style={{ backgroundColor: c.hero, borderRadius: 28, paddingVertical: 22, paddingHorizontal: 24, gap: 2 }}>
        <Text style={{ color: "#fff", fontSize: 13 }}>{wt(t, "settleHeroLabel")}</Text>
        <Text style={{ color: "#fff", fontSize: 39, lineHeight: 43, fontWeight: "800", letterSpacing: -1.5 }}>{settlements.settlements.length} {wt(t, "settleHeroPayments")}</Text>
      </View>
      <Card>
        {!settlements.settlements.length ? <Txt bold style={{ color: c.success }}>{wt(t, "everythingBalanced")}</Txt> : settlements.settlements.map((s, i) => {
          const mine = s.from === participantId, owedToMe = s.to === participantId, off = g.locked;
          return (
            <View key={i} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.line, gap: 8 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Av name={s.fromName} src={avatarOf(s.from)} i={i} />
                <View style={{ flex: 1, minWidth: 0 }}><Txt bold>{s.fromName} → {s.toName}</Txt><Txt muted size={12}>{money(s.amount)}</Txt></View>
              </View>
              {(mine || owedToMe) && (
                <View style={{ flexDirection: "row", gap: 12, marginLeft: 46 }}>
                  {mine && !off && <Pill grow label={wt(t, "recordShort")} onPress={() => startPay("out", s.to, String(s.amount))} />}
                  {owedToMe && !off && <Pill grow label={wt(t, "receivedShort")} onPress={() => startPay("in", s.from, String(s.amount))} />}
                  {owedToMe && <Pill grow ghost label={wt(t, "remindShort")} onPress={() => setRemind({ name: s.fromName, amount: s.amount })} />}
                </View>
              )}
            </View>
          );
        })}
      </Card>
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <View style={{ flex: 1 }}><Txt bold size={21} style={{ fontWeight: "800", letterSpacing: -0.4 }}>{wt(t, "repaymentRecords")}</Txt><Txt muted size={13}>{wt(t, "repaymentRecordsHint")}</Txt></View>
          {!g.locked && <Pill label={"+ " + wt(t, "recordShort")} onPress={() => (participantId ? startPay("out") : setTab("people"))} />}
        </View>
        {!participantId && <Txt muted size={13}>{wt(t, "selectParticipantToRecordRepayment")}</Txt>}
        {!workflow.transfers.length && <Txt muted size={13}>{wt(t, "noRepaymentRecords")}</Txt>}
        {workflow.transfers.map((x) => (
          <View key={x.id} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8, borderTopWidth: 1, borderColor: c.line, opacity: x.voidedAt ? 0.5 : 1 }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Txt bold size={14}>{personName(x.fromId)} → {personName(x.toId)}</Txt>
              <Txt muted size={12}>{new Date(x.occurredAt).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}{x.voidedAt ? ` · ${wt(t, "voided")}` : ""}{x.note ? ` · ${x.note}` : ""}</Txt>
            </View>
            <Txt bold style={{ color: c.success }}>{money(Number(x.amount))}</Txt>
            {x.canManage && !x.voidedAt && !g.locked && <Pill label={wt(t, "voidRepayment")} onPress={() => ask(wt(t, "voidRepayment") + "?", `${personName(x.fromId)} → ${personName(x.toId)} · ${money(Number(x.amount))}`, () => void act(() => api.voidTransfer(g.slug, x.id)))} />}
          </View>
        ))}
      </Card>
      <Card>
        <Txt bold size={21} style={{ fontWeight: "800", letterSpacing: -0.4 }}>{wt(t, "groupBalances")}</Txt>
        <Txt muted size={13}>{wt(t, "totalSpent")}: {money(g.expenses.reduce((a, e) => a + Number(e.totalAmount), 0))}</Txt>
        {balances.map((b, i) => (
          <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.line }}>
            <Av name={b.name} src={avatarOf(b.id)} i={i} />
            <Txt bold style={{ flex: 1 }}>{b.name}</Txt>
            <Txt bold style={{ color: b.balance < -0.004 ? c.debt : c.success }}>{b.balance > 0.004 ? "+" : ""}{money(b.balance)}</Txt>
          </View>
        ))}
      </Card>
    </View>
  );
  const others = g.people.filter((p) => p.id !== participantId && !workflow.people.find((m) => m.id === p.id)?.inactive);
  const remindText = remind ? wt(t, "remindMessage").replace("{name}", remind.name).replace("{amount}", money(remind.amount)).replace("{group}", g.name) + (WEB_URL ? ` ${WEB_URL}/join?code=${g.code}` : "") : "";

  // ---------- Sudionici ----------
  const [personSheet, setPersonSheet] = useState(false), [editing, setEditing] = useState<string | null>(null), [pname, setPname] = useState("");
  const [manageOpen, setManageOpen] = useState(false);
  const accessLabel = g.accessType === "REGISTERED_ONLY" ? wt(t, "registeredAccess") : g.accessType === "MIXED" ? wt(t, "mixedAccess") : wt(t, "anonymousAccess");
  const copy = async (text: string) => { await Clipboard.setStringAsync(text); notify(wt(t, "copied")); };
  const link = WEB_URL ? `${WEB_URL}/join?code=${g.code}` : `splitit://join?code=${g.code}`;
  const peopleTab = (
    <View style={{ gap: 14 }}>
      <Txt muted size={14}>{g.people.length} {wt(t, "participantsLabel").toLocaleLowerCase()} · {accessLabel.toLocaleLowerCase()}</Txt>
      <Card>
        {g.accessType !== "REGISTERED_ONLY" && !participantId && <Txt muted size={13}>{wt(t, "selectYourParticipant")}</Txt>}
        {g.people.map((p, i) => {
          const m = workflow.people.find((x) => x.id === p.id), b = balances.find((x) => x.id === p.id), mineRow = p.id === participantId, taken = !!(m?.claimed && !m.mine && (!guest || m.accountLinked));
          return (
            <View key={p.id} style={{ paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: c.line, gap: 8, opacity: m?.inactive ? 0.55 : 1 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Av name={p.name} src={avatarOf(p.id)} i={i} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Txt bold>{p.name}{mineRow ? ` (${wt(t, "youAre").toLocaleLowerCase()})` : ""}</Txt>
                  <Txt muted size={13}>{m?.role === "ADMIN" ? "Admin" : m?.claimed ? wt(t, "participant") : wt(t, "notClaimed")}{m?.inactive ? ` · ${wt(t, "inactive")}` : ""}</Txt>
                </View>
                {b && (Math.abs(b.balance) < 0.005 ? <Txt muted size={12}>{money(0)}</Txt> : <Txt bold style={{ color: b.balance < 0 ? c.debt : c.success, fontWeight: "800" }}>{b.balance > 0 ? "+" : ""}{money(b.balance)}</Txt>)}
              </View>
              {g.accessType !== "REGISTERED_ONLY" && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, paddingLeft: 56 }}>
                  {!mineRow && !participantId && !m?.inactive && !taken && <Pill small label={wt(t, "thisIsMe")} onPress={() => void run(() => choose(p.id))} />}
                  {workflow.canAdmin && !g.locked && <Pill small label={wt(t, "edit")} onPress={() => { setEditing(p.id); setPname(p.name); setPersonSheet(true); }} />}
                  {workflow.canAdmin && !g.locked && <Pill small label={m?.inactive ? wt(t, "reactivate") : wt(t, "deactivate")} onPress={() => ask(m?.inactive ? wt(t, "reactivate") + "?" : wt(t, "deactivate") + "?", p.name, () => void act(() => api.inactive(g.slug, p.id, !m?.inactive)))} />}
                </View>
              )}
            </View>
          );
        })}
      </Card>
      {g.accessType === "REGISTERED_ONLY" ? <Txt muted size={13}>{wt(t, "registeredParticipantsAutoAdded")}</Txt>
        : <BigButton outline label={"+ " + wt(t, "addParticipant")} disabled={g.locked} onPress={() => { setEditing(null); setPname(""); setPersonSheet(true); }} />}
      {/* Kao web .zLeave: tanki crvenkasti rub, bez sjene. */}
      <View style={{ flexDirection: wide ? "row" : "column", alignItems: wide ? "center" : "stretch", gap: 14, backgroundColor: c.card, borderRadius: 20, paddingVertical: 16, paddingHorizontal: 18, borderWidth: 1.5, borderColor: c.debt + "38", marginTop: 6 }}>
        <View style={{ flex: wide ? 1 : undefined, minWidth: 0, gap: 3 }}><Txt bold style={{ fontWeight: "800" }}>{wt(t, "leaveGroup")}</Txt><Txt muted size={12.5}>{workflow.canOwn ? wt(t, "leaveOwnerHint") : wt(t, "leaveGroupHint")}</Txt></View>
        {!workflow.canOwn && <Pill tone="danger" label={wt(t, "leaveGroup")} icon={<LogOut size={15} color={c.debt} />}
          onPress={() => ask(wt(t, "leaveGroupAsk"), wt(t, "leaveGroupMsg"), () => void run(async () => { await api.leave(g.slug); await onLeft(); notify(wt(t, "leftGroup")); }))} />}
      </View>
      <View style={[shadow, { backgroundColor: c.tint, borderRadius: 22, padding: 18, gap: 10 }]}>
        <Txt muted size={13}>{wt(t, "groupCode")}</Txt>
        <Text selectable style={{ fontSize: 30, fontWeight: "800", letterSpacing: 2, color: c.ink }}>{g.code}</Text>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ flex: 1 }}><BigButton white label={wt(t, "copyCode")} onPress={() => void copy(g.code)} /></View>
          <View style={{ flex: 1 }}><BigButton label={Platform.OS === "web" ? wt(t, "copyLink") : t("Podijeli", "Share")} icon={<Copy size={16} color={c.onAccent} />}
            onPress={() => void (Platform.OS === "web" ? copy(link) : Share.share({ message: `${g.name}\n${wt(t, "groupCode")}: ${g.code}\n${link}` }))} /></View>
        </View>
      </View>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: manageOpen }} onPress={() => setManageOpen((v) => !v)} style={[shadow, { flexDirection: "row", alignItems: "center", backgroundColor: c.card, borderRadius: 22, paddingVertical: 16, paddingHorizontal: 18 }]}>
        <Txt bold style={{ flex: 1 }}>{wt(t, "groupSettings")}</Txt>
        <Txt bold style={{ fontWeight: "800" }}>{manageOpen ? "\u2303" : "\u203A"}</Txt>
      </Pressable>
      {manageOpen && <GroupSettings group={rawGroup} workflow={workflow} run={run} refresh={refresh} locked={g.locked} />}
    </View>
  );

  // ---------- Povijest ----------
  const [historyFilter, setHistoryFilter] = useState("all");
  const historyTab = (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {[["all", wt(t, "allActivity")], ["EXPENSE", wt(t, "expenses")], ["TRANSFER", wt(t, "repaymentRecords")], ["PERSON", wt(t, "participantsLabel")]].map(([id, label]) => (
          <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: historyFilter === id }} onPress={() => setHistoryFilter(id)}
            style={{ height: 38, paddingHorizontal: 16, borderRadius: 22, justifyContent: "center", backgroundColor: historyFilter === id ? c.accent : c.card }}>
            <Text style={{ fontSize: 14, fontWeight: "700", color: historyFilter === id ? c.onAccent : c.muted }}>{label}</Text>
          </Pressable>
        ))}
      </View>
      <Card><HistoryList group={g} entries={data.history.filter((h) => historyFilter === "all" || h.entity === historyFilter)} /></Card>
    </View>
  );

  const tabs: [string, string, typeof Receipt][] = [["overview", wt(t, "groupTabExpenses"), Receipt], ["debts", wt(t, "groupTabDebts"), ArrowLeftRight], ["people", wt(t, "groupTabPeople"), Users], ["history", wt(t, "groupTabHistory"), Clock3]];
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={tourScroll.scroll} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={refreshing} onRefresh={pull} tintColor={c.accent} />}
        contentContainerStyle={wide ? { paddingTop: 28, paddingHorizontal: 24, paddingBottom: 48, width: "100%", maxWidth: 1248, alignSelf: "center" } : pageStyle(width)}>
        <View ref={tourScroll.content} collapsable={false}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 16 }}>
        <View ref={tourRef("group.head")} collapsable={false} style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 12, paddingTop: 4, paddingBottom: 2, marginBottom: 4 }}>
          {!wide && <BackButton onPress={onBack} label={t("Natrag na grupe", "Back to groups")} />}
          <GroupTile avatar={workflow.avatar} name={g.name} size={wide ? 60 : 52} radius={wide ? 19 : 17} icon={24} accent />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Txt bold size={wide ? 30 : 22} style={{ fontWeight: "800", letterSpacing: wide ? -0.6 : -0.44, lineHeight: wide ? 35 : 25 }} numberOfLines={wide ? 1 : 2}>{g.name}</Txt>
            <Txt muted bold size={wide ? 14 : 13}>{g.people.length} {g.people.length === 1 ? wt(t, "memberOne") : wt(t, "memberMany")} · {cur}{rawGroup.locked ? " · " + wt(t, "groupLocked") : ""}</Txt>
          </View>
        </View>
        {/* Desktop (kao web .flActions): skeniranje i ručni unos u zaglavlju grupe */}
        {wide && !g.locked && (
          <View ref={tourRef("group.add")} collapsable={false} style={{ flexDirection: "row", gap: 12 }}>
            <Pressable accessibilityRole="button" onPress={() => onAdd(true)} style={({ pressed }) => [shadow, { minWidth: 170, height: 52, borderRadius: 26, paddingHorizontal: 22, backgroundColor: c.card, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 }]}>
              <Camera size={18} color={c.accent} /><Txt bold size={15} style={{ color: c.accent, fontWeight: "800" }}>{wt(t, "scanBill")}</Txt>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => onAdd(false)} style={({ pressed }) => ({ minWidth: 170, height: 52, borderRadius: 26, paddingHorizontal: 22, backgroundColor: c.accent, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.85 : 1 })}>
              <Plus size={18} color={c.onAccent} /><Txt bold size={15} style={{ color: c.onAccent, fontWeight: "800" }}>{wt(t, "addExpense")}</Txt>
            </Pressable>
          </View>
        )}
        </View>
        <View ref={tourRef("group.tabs")} collapsable={false} accessibilityRole="tablist" style={[shadow, { flexDirection: "row", gap: 2, padding: 4, borderRadius: 24, backgroundColor: c.card, marginTop: 12, marginBottom: wide ? 12 : 8 }, wide && { width: "100%", maxWidth: 560 }]}>
          {tabs.map(([id, label, Icon]) => (
            <Pressable key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }} onPress={() => setTab(id)}
              style={{ flex: 1, height: 40, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderRadius: 20, paddingHorizontal: 4, backgroundColor: tab === id ? c.accent : "transparent" }}>
              {wide && <Icon size={17} color={tab === id ? c.onAccent : c.muted} />}
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: "700", color: tab === id ? c.onAccent : c.muted }}>{label}</Text>
            </Pressable>
          ))}
        </View>
        {tab === "overview" && (wide ? (
          <View style={{ flexDirection: "row", gap: 24, alignItems: "flex-start" }}>
            <View style={{ flex: 1, minWidth: 0 }}>{expensesList}</View>
            <View style={{ flex: 1, minWidth: 0, gap: 16 }}>
              {saldo}
              {open && (
                <View style={[shadow, { backgroundColor: c.card, borderRadius: 24, borderWidth: 1, borderColor: c.line, paddingTop: 18, paddingHorizontal: 20, paddingBottom: 16, gap: 8 }]}>
                  <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 12 }}>
                    <View style={{ flex: 1, minWidth: 0 }}><Txt bold size={20}>{open.note || t("Račun", "Bill")}</Txt><Txt muted bold size={14}>{money(Number(open.totalAmount))}</Txt></View>
                    <Pressable accessibilityRole="button" accessibilityLabel={wt(t, "cancel")} onPress={() => setOpenId(null)} style={[shadow, { width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, alignItems: "center", justifyContent: "center" }]}><X size={18} color={c.ink} /></Pressable>
                  </View>
                  {detail}
                </View>
              )}
            </View>
          </View>
        ) : expensesTab)}
        {tab === "debts" && debtsTab}
        {tab === "people" && peopleTab}
        {tab === "history" && historyTab}
        </View>
      </ScrollView>
      {!wide && <Sheet open={!!open} onClose={() => setOpenId(null)} title={open?.note || t("Račun", "Bill")} subtitle={open ? money(Number(open.totalAmount)) : ""} closeLabel={wt(t, "cancel")}>{detail}</Sheet>}
      <Sheet open={paySheet} onClose={() => setPaySheet(false)} title={wt(t, "saveRepayment")} subtitle={wt(t, "repaymentRecordsHint")}
        footer={<><BigButton label={wt(t, "saveRepayment")} disabled={!to || !(Number(amount.replace(",", ".")) > 0)} onPress={savePay} /><BigButton white label={wt(t, "cancel")} onPress={() => setPaySheet(false)} /></>}>
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", backgroundColor: c.tint, borderRadius: 999, padding: 4, marginBottom: 8 }}>
          {([["out", wt(t, "iPaid")], ["in", wt(t, "iReceived")]] as const).map(([k, l]) => (
            <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: dir === k }} onPress={() => { setDir(k); setTo(""); setAmount(""); }} style={{ flex: 1, height: 40, borderRadius: 999, alignItems: "center", justifyContent: "center", backgroundColor: dir === k ? c.card : "transparent" }}>
              <Text style={{ fontWeight: "800", color: dir === k ? c.accent : c.muted }}>{l}</Text>
            </Pressable>
          ))}
        </View>
        <Txt bold size={13}>{dir === "in" ? wt(t, "receivedFrom") : wt(t, "paidTo")}</Txt>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
          {others.map((p) => chip(p.name, to === p.id, () => {
            setTo(p.id);
            const s = dir === "in" ? settlements.settlements.find((x) => x.to === participantId && x.from === p.id) : settlements.settlements.find((x) => x.from === participantId && x.to === p.id);
            setAmount(s ? String(s.amount) : "");
          }))}
        </View>
        <Txt bold size={13}>{wt(t, "amountPaid")} ({cur})</Txt>
        <TextInput value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder="0,00" placeholderTextColor={c.muted} style={{ height: 52, borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, fontSize: 18, fontWeight: "700", color: c.ink, backgroundColor: c.bg, marginBottom: 8 }} />
        <Txt bold size={13}>{wt(t, "note")}</Txt>
        <TextInput value={note} onChangeText={setNote} maxLength={200} style={{ height: 48, borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, fontSize: 15, color: c.ink, backgroundColor: c.bg }} />
      </Sheet>
      <Sheet open={!!remind} onClose={() => setRemind(null)} title={remind ? `${wt(t, "remindShort")} ${remind.name}` : ""}
        footer={<><BigButton label={wt(t, "shareMessage")} onPress={() => void Share.share({ message: remindText }).catch(() => {})} /><BigButton white label={wt(t, "copyText")} onPress={() => { void copy(remindText); setRemind(null); }} /></>}>
        <View style={{ backgroundColor: c.tint, borderRadius: 18, padding: 16 }}><Txt size={14} style={{ lineHeight: 21 }}>{remindText}</Txt></View>
      </Sheet>
      <Sheet open={personSheet} onClose={() => setPersonSheet(false)} title={editing ? wt(t, "editParticipant") : wt(t, "addParticipant")}
        footer={<><BigButton label={editing ? wt(t, "saveChanges") : wt(t, "addParticipant")} disabled={!pname.trim() || g.locked}
          onPress={() => void act(async () => { await api.person(g.slug, pname.trim(), editing ?? undefined); setPersonSheet(false); setEditing(null); setPname(""); })} />
          <BigButton white label={wt(t, "cancel")} onPress={() => setPersonSheet(false)} /></>}>
        <Txt bold size={13}>{wt(t, "addParticipantInput")}</Txt>
        <TextInput value={pname} onChangeText={setPname} maxLength={60} autoFocus style={{ height: 52, borderRadius: 16, borderWidth: 1, borderColor: c.line, paddingHorizontal: 14, fontSize: 16, color: c.ink, backgroundColor: c.bg }} />
      </Sheet>
    </View>
  );
}
function Card({ children }: React.PropsWithChildren) {
  const { c } = useUI();
  return <View style={[shadow, { backgroundColor: c.card, borderRadius: 22, paddingVertical: 14, paddingHorizontal: 16, gap: 8 }]}>{children}</View>;
}
function Tag({ label }: { label: string }) {
  const { c } = useUI();
  const dark = c.bg.toLowerCase() < "#808080";
  return <View style={{ height: 22, paddingHorizontal: 9, borderRadius: 11, justifyContent: "center", backgroundColor: dark ? "#3d3220" : "#FFF1D6" }}><Text style={{ fontSize: 11, fontWeight: "800", color: dark ? "#f5c66b" : "#8A5A00" }}>{label}</Text></View>;
}
