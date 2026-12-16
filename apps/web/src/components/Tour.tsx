import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useLanguage } from "../i18n";

/**
 * Kratki vodič kroz aplikaciju: zatamni ekran, osvijetli jedan element i uz njega pokaže karticu
 * s objašnjenjem. Prikazuje se jednom (početna i prva otvorena grupa); ponovno se pokreće iz Postavki.
 */

type Lang = "hr" | "en" | "de" | "ja";
type Step = {
  targets: string[];
  /** Ako je zadano, osvijetli zajednički okvir ovih elemenata (npr. samo ikona i naziv grupe, bez gumba). */
  union?: string[];
  title: Record<Lang, string>;
  body: Record<Lang, string>;
  /** Drukčiji tekst na desktopu (npr. tamo nema strelice natrag ni donje trake). */
  bodyDesk?: Record<Lang, string>;
};
export type TourId = "home" | "group" | "bill" | "billItems" | "todo" | "settings";

const STORE = "splitit:tour:";
export const tourDone = (id: TourId) => { try { return localStorage.getItem(STORE + id) === "1"; } catch { return true; } };
const markDone = (id: TourId) => { try { localStorage.setItem(STORE + id, "1"); } catch { /* privatni prozor */ } };
/** Iz Postavki: vodič se ponovno prikaže na početnoj i u sljedećoj otvorenoj grupi. */
export const resetTours = () => { try { for (const id of ["home", "group", "bill", "billItems", "todo", "settings"]) localStorage.removeItem(STORE + id); } catch { /* ignore */ } };

const STEPS: Record<TourId, Step[]> = {
  home: [
    { targets: [".dHero"],
      title: { hr: "Tvoj saldo", en: "Your balance", de: "Dein Saldo", ja: "残高" },
      body: { hr: "Zbroj iz svih tvojih grupa: zeleno je ono što tebi duguju, crveno ono što ti duguješ drugima.", en: "The total across all your groups: green is what others owe you, red is what you owe.", de: "Die Summe aus allen Gruppen: Grün schuldet man dir, Rot schuldest du.", ja: "全グループの合計です。緑は受け取る額、赤は支払う額です。" } },
    { targets: [".dHero .zStatBtn"],
      title: { hr: "Statistika", en: "Statistics", de: "Statistik", ja: "統計" },
      body: { hr: "Koliko si potrošio ovaj mjesec, u kojoj grupi i na što (hrana, put, stan…), i usporedba s prethodnim mjesecima.", en: "How much you spent this month, in which group and on what (food, travel, home…), compared with previous months.", de: "Wie viel du diesen Monat ausgegeben hast, in welcher Gruppe und wofür – im Vergleich zu den Vormonaten.", ja: "今月の支出、グループ別・カテゴリ別の内訳、前月との比較。" } },
    { targets: [".dGroups"],
      title: { hr: "Grupe", en: "Groups", de: "Gruppen", ja: "グループ" },
      body: { hr: "Svaka grupa (stan, put, večera) ima svoje troškove i sudionike. Dodirni grupu da je otvoriš, napravi novu ili se pridruži kodom koji ti je poslao prijatelj.", en: "Each group (flat, trip, dinner) has its own costs and members. Tap a group to open it, create a new one, or join with a code a friend sent you.", de: "Jede Gruppe (WG, Reise, Abendessen) hat eigene Kosten und Mitglieder. Tippe zum Öffnen, erstelle eine neue oder tritt mit einem Code bei.", ja: "グループごとに費用とメンバーがあります。タップで開く、新規作成、または友達のコードで参加できます。" } },
    { targets: [".dTabs .dFab", ".dSide .dSideAdd"],
      title: { hr: "Dodaj trošak", en: "Add an expense", de: "Ausgabe hinzufügen", ja: "費用を追加" },
      body: { hr: "Skeniraj račun kamerom pa ekipa sama označi svoje stavke, ili upiši iznos ručno i odaberi tko je sudjelovao. Ovdje bilježiš i vraćeni novac.", en: "Scan a receipt and everyone marks their own items, or type the amount and choose who took part. You can also record money paid back here.", de: "Beleg scannen und jeder markiert seine Posten – oder Betrag eintippen und Beteiligte wählen. Auch Rückzahlungen erfasst du hier.", ja: "レシートをスキャンして各自が品目を選ぶか、金額を入力して参加者を選びます。返金の記録もここから。" } },
    { targets: [".dTabs a[href=\"/activity\"]"],
      title: { hr: "Aktivnost", en: "Activity", de: "Aktivität", ja: "アクティビティ" },
      body: { hr: "Sve nedavne promjene iz tvojih grupa na jednom mjestu: novi računi, uplate i novi sudionici.", en: "All recent changes from your groups in one place: new bills, payments and new members.", de: "Alle letzten Änderungen deiner Gruppen: neue Rechnungen, Zahlungen und Mitglieder.", ja: "グループの最近の変更（新しい請求・支払い・メンバー）をまとめて表示します。" } },
    { targets: [".dTabs a[href=\"/settings\"]", ".dSide a[href=\"/settings\"]"],
      title: { hr: "Profil i postavke", en: "Profile & settings", de: "Profil & Einstellungen", ja: "プロフィールと設定" },
      body: { hr: "Profilna slika, lozinka, jezik i tema aplikacije. Odavde možeš i ponovno pokrenuti ovaj vodič.", en: "Profile photo, password, language and app theme. You can also replay this guide from here.", de: "Profilbild, Passwort, Sprache und Design. Hier kannst du die Tour auch erneut starten.", ja: "プロフィール写真・パスワード・言語・テーマ。ここからガイドを再表示できます。" } },
  ],
  group: [
    { targets: [".zGHead"], union: [".zGHead .zGBack", ".zGHead .zGIcon", ".zGHead .zGTitle h1", ".zGHead .zGTitle small"],
      bodyDesk: { hr: "Naziv grupe, broj sudionika i valuta u kojoj se vode dugovanja. Sve svoje grupe imaš u izborniku lijevo.", en: "Group name, number of members and the currency debts are kept in. All your groups are in the menu on the left.", de: "Gruppenname, Mitgliederzahl und Währung der Schulden. Alle Gruppen findest du links im Menü.", ja: "グループ名・人数・精算の通貨。すべてのグループは左のメニューにあります。" },
      title: { hr: "Tvoja grupa", en: "Your group", de: "Deine Gruppe", ja: "グループ" },
      body: { hr: "Naziv grupe, broj sudionika i valuta u kojoj se vode dugovanja. Strelica vodi natrag na popis svih grupa.", en: "Group name, number of members and the currency debts are kept in. The arrow takes you back to all groups.", de: "Gruppenname, Mitgliederzahl und Währung der Schulden. Der Pfeil führt zurück zu allen Gruppen.", ja: "グループ名・人数・精算の通貨。矢印で全グループの一覧に戻ります。" } },
    { targets: [".groupTabBar"],
      title: { hr: "Četiri kartice", en: "Four tabs", de: "Vier Tabs", ja: "4つのタブ" },
      body: { hr: "Troškovi – svi računi grupe.\nDugovanja – tko kome koliko treba platiti, s najmanje uplata.\nSudionici – članovi grupe i kod za poziv prijatelja.\nPovijest – tko je što i kada dodao, promijenio ili obrisao.", en: "Expenses – all of the group's bills.\nDebts – who pays whom and how much, with the fewest payments.\nMembers – the people in the group and the invite code.\nHistory – who added, changed or deleted what, and when.", de: "Ausgaben – alle Rechnungen der Gruppe.\nSchulden – wer wem wie viel zahlt, mit möglichst wenigen Zahlungen.\nMitglieder – die Personen und der Einladungscode.\nVerlauf – wer wann was hinzugefügt, geändert oder gelöscht hat.", ja: "費用 – グループのすべての請求。\n精算 – 誰が誰にいくら払うか（最少回数）。\nメンバー – 参加者と招待コード。\n履歴 – 誰がいつ何を追加・変更・削除したか。" } },
    { targets: [".facetStats"],
      title: { hr: "Tvoj saldo u grupi", en: "Your balance here", de: "Dein Saldo hier", ja: "このグループの残高" },
      body: { hr: "Tvoje stanje u ovoj grupi: plus znači da tebi duguju, minus da ti duguješ. Detalje vidiš u kartici Dugovanja.", en: "Your standing in this group: plus means you are owed, minus means you owe. See the details in the Debts tab.", de: "Dein Stand in dieser Gruppe: Plus schuldet man dir, Minus schuldest du. Details im Tab Schulden.", ja: "このグループでの残高。プラスは受け取り、マイナスは支払い。詳細は精算タブで。" } },
    { targets: [".facetStats .zStatBtn"],
      title: { hr: "Statistika grupe", en: "Group statistics", de: "Gruppenstatistik", ja: "グループの統計" },
      body: { hr: "Ukupna potrošnja grupe, po kategorijama i mjesecima, tko je koliko platio a koliko potrošio, te najveći računi.", en: "The group's total spending by category and month, who paid and who used how much, and the biggest bills.", de: "Gesamtausgaben der Gruppe nach Kategorie und Monat, wer wie viel bezahlt und verbraucht hat und die größten Rechnungen.", ja: "カテゴリ別・月別の合計、誰がいくら払い・使ったか、最大の請求。" } },
    { targets: [".zExp"],
      title: { hr: "Troškovi", en: "Expenses", de: "Ausgaben", ja: "費用" },
      body: { hr: "Dodirni račun za detalje. Kod računa sa stavkama svatko označi što je njegovo — dok to svi ne naprave, račun ima oznaku „Čeka podjelu”.", en: "Tap a bill for details. On itemised bills everyone marks their own items — until then the bill shows “Awaiting split”.", de: "Tippe auf eine Rechnung für Details. Bei Posten markiert jeder seine eigenen – bis dahin steht dort „Wartet auf Aufteilung“.", ja: "請求をタップして詳細へ。品目付きの請求は各自が自分の分を選び、全員が選ぶまで「分配待ち」と表示されます。" } },
    { targets: [".dTabs .dFab", ".flActions"],
      bodyDesk: { hr: "Ovdje dodaješ trošak u ovu grupu: skeniraj račun ili ga upiši ručno.", en: "Add an expense to this group here: scan a receipt or type it in.", de: "Hier fügst du eine Ausgabe hinzu: Beleg scannen oder eintippen.", ja: "ここからこのグループに費用を追加します（スキャンまたは手入力）。" },
      title: { hr: "Novi trošak", en: "New expense", de: "Neue Ausgabe", ja: "新しい費用" },
      body: { hr: "Ovdje dodaješ trošak u ovu grupu: skeniraj račun kamerom ili ga upiši ručno. Grupa je već odabrana.", en: "Add an expense to this group here: scan the receipt or type it in. The group is already selected.", de: "Hier fügst du eine Ausgabe zu dieser Gruppe hinzu: Beleg scannen oder eintippen. Die Gruppe ist schon gewählt.", ja: "ここからこのグループに費用を追加します。スキャンまたは手入力。グループは選択済みです。" } },
  ],
  todo: [
    { targets: [".zTodo"],
      title: { hr: "Čeka tebe", en: "Waiting for you", de: "Wartet auf dich", ja: "あなた待ち" },
      body: { hr: "Ovdje se pojave računi na kojima trebaš označiti svoje stavke. Dok to svi ne naprave, račun ima oznaku „Čeka podjelu”.", en: "Bills where you still need to mark your items show up here. Until everyone does, the bill is marked “Awaiting split”.", de: "Hier erscheinen Rechnungen, bei denen du deine Posten noch markieren musst. Bis alle fertig sind, steht dort „Wartet auf Aufteilung“.", ja: "自分の品目を選ぶ必要がある請求がここに表示されます。全員が選ぶまで「分配待ち」と表示されます。" } },
    { targets: [".zTodoRow .zPill"],
      title: { hr: "Označi", en: "Mark", de: "Markieren", ja: "選択" },
      body: { hr: "Otvara račun u kojem odabereš što je tvoje. Kad završiš, račun nestaje s ovog popisa.", en: "Opens the bill so you can pick what's yours. Once you're done, it disappears from this list.", de: "Öffnet die Rechnung, damit du deine Posten wählst. Danach verschwindet sie aus dieser Liste.", ja: "請求を開いて自分の分を選びます。完了するとこの一覧から消えます。" } },
  ],
  bill: [
    { targets: [".expenseModeSelector"],
      title: { hr: "Bez stavki ili po stavkama", en: "Without items or by item", de: "Ohne oder nach Positionen", ja: "項目なし／項目ごと" },
      body: { hr: "Bez stavki: upišeš ukupan iznos i podijeliš ga među sudionicima. Po stavkama: svaka stavka ide onome tko ju je imao — idealno za restoran ili dućan.", en: "Without items: enter the total and split it between people. By item: each item goes to whoever had it — ideal for restaurants or shops.", de: "Ohne Positionen: Gesamtbetrag eingeben und aufteilen. Nach Positionen: jede Position geht an die Person, die sie hatte – ideal fürs Restaurant.", ja: "項目なし：合計金額を入力して分けます。項目ごと：各品目を注文した人に割り当てます（レストラン向け）。" } },
    { targets: [".rpTitle"], union: [".rpTitle", ".zCurrency"],
      title: { hr: "Naslov i valuta", en: "Title and currency", de: "Titel und Währung", ja: "タイトルと通貨" },
      body: { hr: "Upiši kratak naziv (npr. Večera) i valutu računa. Iznos u drugoj valuti sam se preračuna u valutu grupe.", en: "Enter a short name (e.g. Dinner) and the bill's currency. Other currencies are converted to the group currency automatically.", de: "Kurzen Namen (z. B. Abendessen) und Währung eingeben. Andere Währungen werden automatisch umgerechnet.", ja: "短い名前（例：夕食）と通貨を入力。他の通貨はグループの通貨に自動換算されます。" } },
    { targets: [".zPayerBtn"],
      title: { hr: "Tko je platio", en: "Who paid", de: "Wer hat bezahlt", ja: "支払った人" },
      body: { hr: "Odaberi tko je platio račun. Ako je plaćalo više osoba, odaberi „Više osoba” i upiši koliko je tko dao.", en: "Choose who paid the bill. If several people paid, choose “Multiple people” and enter how much each gave.", de: "Wähle, wer bezahlt hat. Haben mehrere bezahlt, „Mehrere Personen“ wählen und Beträge eintragen.", ja: "支払った人を選びます。複数人なら「複数人」を選び、各自の金額を入力します。" } },
    { targets: [".zExpPreview"],
      title: { hr: "Pregled i spremanje", en: "Preview and save", de: "Vorschau und speichern", ja: "確認と保存" },
      body: { hr: "Prije spremanja vidiš koliko tko duguje. Kad je sve u redu, dodirni „Kreiraj račun”.", en: "Before saving you see who owes what. When it looks right, tap “Create expense”.", de: "Vor dem Speichern siehst du, wer was schuldet. Dann „Ausgabe erstellen“ tippen.", ja: "保存前に誰がいくら払うか確認できます。問題なければ「支出を作成」をタップ。" } },
  ],
  settings: [
    { targets: [".zSetAccount"],
      title: { hr: "Tvoj račun", en: "Your account", de: "Dein Konto", ja: "アカウント" },
      body: { hr: "Profilna slika i prijava. S računom su ti grupe, valute i postavke iste na webu i na mobitelu.", en: "Profile photo and sign-in. With an account, your groups, currencies and settings are the same on the web and on your phone.", de: "Profilbild und Anmeldung. Mit Konto sind Gruppen, Währungen und Einstellungen im Web und auf dem Handy gleich.", ja: "プロフィール画像とログイン。アカウントがあれば、グループ・通貨・設定がWebとスマホで共通になります。" } },
    { targets: [".zSetPassword"],
      title: { hr: "Lozinka", en: "Password", de: "Passwort", ja: "パスワード" },
      body: { hr: "Ovdje mijenjaš lozinku za prijavu.", en: "Change your sign-in password here.", de: "Hier änderst du dein Anmeldepasswort.", ja: "ログイン用のパスワードをここで変更します。" } },
    { targets: [".zSetLook"],
      title: { hr: "Jezik i tema", en: "Language and theme", de: "Sprache und Design", ja: "言語とテーマ" },
      body: { hr: "Jezik aplikacije, paleta boja i svijetli ili tamni prikaz.", en: "App language, colour palette and light or dark mode.", de: "App-Sprache, Farbschema und heller oder dunkler Modus.", ja: "アプリの言語、配色、ライト／ダーク表示。" } },
    { targets: [".zSetCurrencies"],
      title: { hr: "Moje valute", en: "My currencies", de: "Meine Währungen", ja: "よく使う通貨" },
      body: { hr: "Odaberi valute koje koristiš: kod unosa računa bit će na vrhu, a ostale ostaju iza „Prikaži sve valute”.", en: "Choose the currencies you use: they appear at the top when entering a bill, the rest stay under “Show all currencies”.", de: "Wähle deine Währungen: Sie stehen bei der Eingabe oben, alle anderen unter „Alle Währungen anzeigen“.", ja: "よく使う通貨を選ぶと、入力時に上に表示されます。ほかは「すべての通貨を表示」から選べます。" } },
    { targets: [".zSetTour"],
      title: { hr: "Ponovi vodič", en: "Replay the guide", de: "Anleitung wiederholen", ja: "ガイドをもう一度" },
      body: { hr: "Želiš li ponovno vidjeti objašnjenja, ovdje pokrećeš vodič iz početka.", en: "Want to see the explanations again? Restart the guide here.", de: "Erklärungen noch einmal sehen? Hier startest du die Anleitung neu.", ja: "説明をもう一度見たいときは、ここからガイドを再開します。" } },
    { targets: [".zSetLink"],
      title: { hr: "Pretplate", en: "Subscriptions", de: "Abonnements", ja: "サブスクリプション" },
      body: { hr: "Pogledaj pakete i što uključuju.", en: "See the plans and what they include.", de: "Pakete und Inhalte ansehen.", ja: "プランと内容を確認。" } },
  ],
  billItems: [
    { targets: [".billImageActions"],
      title: { hr: "Skeniraj račun", en: "Scan the receipt", de: "Beleg scannen", ja: "レシートをスキャン" },
      body: { hr: "Slikaj račun i stavke se upišu same, zajedno s nazivom trgovine. Prije spremanja ih provjeri.", en: "Take a photo and the items fill in by themselves, along with the shop name. Check them before saving.", de: "Foto machen – Posten und Geschäftsname werden automatisch ausgefüllt. Vor dem Speichern prüfen.", ja: "撮影すると品目と店名が自動入力されます。保存前に確認してください。" } },
    { targets: [".zToggleRow"],
      title: { hr: "Podijeli sada", en: "Split now", de: "Jetzt aufteilen", ja: "今すぐ分割" },
      body: { hr: "Uključeno: ti odmah odrediš tko je što imao. Isključeno: račun se sprema, a svatko sam označi svoje stavke.", en: "On: you decide right away who had what. Off: the bill is saved and everyone marks their own items.", de: "An: du teilst sofort selbst auf. Aus: die Rechnung wird gespeichert und jeder markiert seine Posten.", ja: "オン：自分ですぐ割り当てます。オフ：保存後、各自が自分の品目を選びます。" } },
    { targets: [".zDraftItem .zPChip", ".zDraftItem"],
      title: { hr: "Tvoje stavke", en: "Your items", de: "Deine Posten", ja: "自分の品目" },
      body: { hr: "Dodirni „Ovo je moje” za svoje stavke. Kod stavki s više komada u „Moji komadi” odabereš koliko je tvojih (npr. 2 od 3 piva).", en: "Tap “This is mine” for your items. For items with several pieces, use “My units” to choose how many are yours (e.g. 2 of 3 beers).", de: "Tippe „Das gehört mir“ für deine Positionen. Bei mehreren Stück wählst du unter „Meine Stück“ deine Anzahl (z. B. 2 von 3 Bier).", ja: "自分の品目は「これは自分の」をタップ。複数個の品目は「自分の数量」で個数を選びます（例：ビール3本中2本）。" } },
  ],
};

const UI: Record<Lang, { next: string; done: string; back: string; skip: string; of: string }> = {
  hr: { next: "Dalje", done: "Gotovo", back: "Natrag", skip: "Preskoči", of: "od" },
  en: { next: "Next", done: "Done", back: "Back", skip: "Skip", of: "of" },
  de: { next: "Weiter", done: "Fertig", back: "Zurück", skip: "Überspringen", of: "von" },
  ja: { next: "次へ", done: "完了", back: "戻る", skip: "スキップ", of: "/" },
};

const visibleEl = (sel: string): HTMLElement | null => {
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    if (r.width > 4 && r.height > 4 && cs.visibility !== "hidden" && cs.display !== "none") return el;
  }
  return null;
};
const findTarget = (s: Step) => { for (const t of s.targets) { const el = visibleEl(t); if (el) return el; } return null; };
// Vodič čeka dok je otvoren neki drugi prozor (npr. "Tko si ti?" u grupi ili brze opcije).
const otherModalOpen = () => !!document.querySelector(".participantsOverlay, .zOverlay, .zClaimSheet, [role=dialog]:not(.zTourCard)");

type Box = { top: number; left: number; width: number; height: number };

export function Tour({ id, after }: { id: TourId; after?: TourId }) {
  const { language } = useLanguage();
  const lang: Lang = (["hr", "en", "de", "ja"] as const).includes(language as Lang) ? (language as Lang) : "en";
  const ui = UI[lang];
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [idx, setIdx] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [cardH, setCardH] = useState(180);
  const cardRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  // Start: kad je stranica spremna (postoji prvi cilj) i nije otvoren drugi prozor.
  useEffect(() => {
    if (tourDone(id)) return;
    let stop = false, tries = 0;
    const tick = () => {
      if (stop) return;
      tries++;
      const available = STEPS[id].filter((s) => findTarget(s));
      const ready = !after || tourDone(after);
      if (ready && !document.querySelector(".zTourCard") && !otherModalOpen() && available.length >= 2 && findTarget(STEPS[id][0])) { setSteps(available); setIdx(0); return; }
      // Vodič koji čeka drugi (npr. stavke nakon osnovnog unosa) čeka dok je stranica otvorena.
      if (after || tries < 120) window.setTimeout(tick, after ? 700 : 500);
    };
    const t = window.setTimeout(tick, 700);
    return () => { stop = true; window.clearTimeout(t); };
  }, [id, after]);

  const measure = useCallback(() => {
    if (!steps) return;
    const el = findTarget(steps[idx]);
    if (!el) { setBox(null); return; }
    const parts = (steps[idx].union ?? []).map(visibleEl).filter((x): x is HTMLElement => !!x).map((x) => x.getBoundingClientRect());
    const r = parts.length
      ? { top: Math.min(...parts.map((p) => p.top)), left: Math.min(...parts.map((p) => p.left)), right: Math.max(...parts.map((p) => p.right)), bottom: Math.max(...parts.map((p) => p.bottom)) }
      : el.getBoundingClientRect();
    const pad = 6;
    setBox({ top: r.top - pad, left: r.left - pad, width: r.right - r.left + pad * 2, height: r.bottom - r.top + pad * 2 });
  }, [steps, idx]);

  // Pomakni cilj u vidno polje pa izmjeri; prati promjenu veličine i pomicanje.
  useEffect(() => {
    if (!steps) return;
    const el = findTarget(steps[idx]);
    if (el) {
      const r = el.getBoundingClientRect(), fixed = getComputedStyle(el).position === "fixed" || !!el.closest(".dTabs,.dSide");
      if (!fixed && (r.top < 70 || r.bottom > innerHeight - 220)) el.scrollIntoView({ block: "center", behavior: "smooth" });
    }
    measure();
    const t1 = window.setTimeout(measure, 380);
    addEventListener("resize", measure); addEventListener("scroll", measure, true);
    return () => { window.clearTimeout(t1); removeEventListener("resize", measure); removeEventListener("scroll", measure, true); };
  }, [steps, idx, measure]);

  useLayoutEffect(() => { if (cardRef.current) setCardH(cardRef.current.offsetHeight); }, [idx, box, steps]);
  useEffect(() => { nextRef.current?.focus({ preventScroll: true }); }, [idx, steps]);

  // Zatvaranje: kratko nestajanje pa uklanjanje (glatko kao i otvaranje).
  const [closing, setClosing] = useState(false);
  const finish = useCallback(() => {
    markDone(id);
    setClosing(true);
    window.setTimeout(() => { setSteps(null); setClosing(false); }, 180);
  }, [id]);
  const next = useCallback(() => { if (!steps) return; if (idx >= steps.length - 1) finish(); else setIdx(idx + 1); }, [steps, idx, finish]);
  const back = useCallback(() => setIdx((i) => Math.max(0, i - 1)), []);
  useEffect(() => {
    if (!steps) return;
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); finish(); }
      else if (e.key === "ArrowRight") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); back(); }
    };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [steps, next, back, finish]);

  if (!steps || !box) return null;
  const step = steps[idx], last = idx === steps.length - 1;
  const desk = window.matchMedia("(min-width: 1024px)").matches;
  const body = (desk && step.bodyDesk ? step.bodyDesk : step.body)[lang];
  const vw = innerWidth, vh = innerHeight, gap = 14, w = Math.min(340, vw - 32);
  const fitsBelow = box.top + box.height + gap + cardH <= vh - 12, fitsAbove = box.top - gap - cardH >= 12;
  const below = fitsBelow || !fitsAbove;
  // Previsok cilj (npr. dugačak popis): osvijetli samo njegov gornji dio, da kartica stane ispod i ništa ne prekrije.
  const hole = !fitsBelow && !fitsAbove
    ? { ...box, top: Math.max(box.top, 8), height: Math.max(56, vh - 12 - cardH - gap - Math.max(box.top, 8)) }
    : box;
  const top = below ? Math.min(hole.top + hole.height + gap, vh - cardH - 12) : hole.top - gap - cardH;
  const cx = hole.left + hole.width / 2;
  const left = Math.min(Math.max(16, cx - w / 2), vw - w - 16);
  const arrowX = Math.min(Math.max(22, cx - left), w - 22);

  return (
    <div className={"zTour" + (closing ? " out" : "")} aria-live="polite">
      <div className="zTourBlock" onClick={(e) => e.stopPropagation()} />
      <div className="zTourHole" style={{ top: hole.top, left: hole.left, width: hole.width, height: hole.height }} />
      <div ref={cardRef} className={"zTourCard " + (below ? "below" : "above")} role="dialog" aria-modal="true" aria-labelledby="zTourTitle" aria-describedby="zTourBody"
        style={{ top: Math.max(12, top), left, width: w }}>
        <i className="zTourArrow" style={{ left: arrowX }} aria-hidden="true" />
        <div key={idx} className="zTourStep">
        <small className="zTourCount">{idx + 1} {ui.of} {steps.length}</small>
        <b id="zTourTitle">{step.title[lang]}</b>
        <p id="zTourBody">{body}</p>
        </div>
        <div className="zTourDots" aria-hidden="true">{steps.map((_, i) => <span key={i} className={i === idx ? "on" : ""} />)}</div>
        <div className="zTourBtns">
          <button type="button" className="zTourSkip" onClick={finish}>{ui.skip}</button>
          <span className="grow" />
          {idx > 0 && <button type="button" className="zTourBack" onClick={back}>{ui.back}</button>}
          <button ref={nextRef} type="button" className="zTourNext" onClick={next}>{last ? ui.done : ui.next}</button>
        </div>
      </div>
    </div>
  );
}

/** Odabire vodič prema stranici: početna ("/") ili glavna stranica grupe. */
export function TourHost() {
  const { pathname } = useLocation();
  if (/^\/g\/[^/]+\/add-expense\/?$/.test(pathname)) return <><Tour key={"bill" + pathname} id="bill" /><Tour key={"billItems" + pathname} id="billItems" after="bill" /></>;
  // Početna: osnovni vodič, a "Čeka tebe" tek kad se taj dio prvi put pojavi (nakon osnovnog vodiča).
  if (pathname === "/settings") return <Tour key="settings" id="settings" />;
  if (pathname === "/") return <><Tour key="home" id="home" /><Tour key="todo" id="todo" after="home" /></>;
  const id: TourId | null = /^\/g\/[^/]+\/?$/.test(pathname) ? "group" : null;
  return id ? <Tour key={id + pathname} id={id} /> : null;
}
