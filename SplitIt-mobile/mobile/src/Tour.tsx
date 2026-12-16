import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, View, Pressable, useWindowDimensions } from "react-native";
import type { ScrollViewRef } from "./keyboard";
import { Text } from "./font";
import { useUI } from "./ui";
import { storage } from "./storage";

/** Vodič kroz aplikaciju (coach marks) — isti koraci i tekstovi kao na webu (apps/web/src/components/Tour.tsx). */
export type TourId = "home" | "todo" | "group" | "bill" | "billItems" | "settings";
type Lang = "hr" | "en" | "de" | "ja";
type Step = { target: string; title: Record<Lang, string>; body: Record<Lang, string> };
export const TOUR_STEPS: Record<TourId, Step[]> = {
 "home": [
  {
   "target": "home.hero",
   "title": {
    "hr": "Tvoj saldo",
    "en": "Your balance",
    "de": "Dein Saldo",
    "ja": "残高"
   },
   "body": {
    "hr": "Zbroj iz svih tvojih grupa: zeleno je ono što tebi duguju, crveno ono što ti duguješ drugima.",
    "en": "The total across all your groups: green is what others owe you, red is what you owe.",
    "de": "Die Summe aus allen Gruppen: Grün schuldet man dir, Rot schuldest du.",
    "ja": "全グループの合計です。緑は受け取る額、赤は支払う額です。"
   }
  },
  {
   "target": "home.stats",
   "title": {
    "hr": "Statistika",
    "en": "Statistics",
    "de": "Statistik",
    "ja": "統計"
   },
   "body": {
    "hr": "Koliko si potrošio ovaj mjesec, u kojoj grupi i na što (hrana, put, stan…), i usporedba s prethodnim mjesecima.",
    "en": "How much you spent this month, in which group and on what (food, travel, home…), compared with previous months.",
    "de": "Wie viel du diesen Monat ausgegeben hast, in welcher Gruppe und wofür – im Vergleich zu den Vormonaten.",
    "ja": "今月の支出、グループ別・カテゴリ別の内訳、前月との比較。"
   }
  },
  {
   "target": "home.groups",
   "title": {
    "hr": "Grupe",
    "en": "Groups",
    "de": "Gruppen",
    "ja": "グループ"
   },
   "body": {
    "hr": "Svaka grupa (stan, put, večera) ima svoje troškove i sudionike. Dodirni grupu da je otvoriš, napravi novu ili se pridruži kodom koji ti je poslao prijatelj.",
    "en": "Each group (flat, trip, dinner) has its own costs and members. Tap a group to open it, create a new one, or join with a code a friend sent you.",
    "de": "Jede Gruppe (WG, Reise, Abendessen) hat eigene Kosten und Mitglieder. Tippe zum Öffnen, erstelle eine neue oder tritt mit einem Code bei.",
    "ja": "グループごとに費用とメンバーがあります。タップで開く、新規作成、または友達のコードで参加できます。"
   }
  },
  {
   "target": "nav.add",
   "title": {
    "hr": "Dodaj trošak",
    "en": "Add an expense",
    "de": "Ausgabe hinzufügen",
    "ja": "費用を追加"
   },
   "body": {
    "hr": "Skeniraj račun kamerom pa ekipa sama označi svoje stavke, ili upiši iznos ručno i odaberi tko je sudjelovao. Ovdje bilježiš i vraćeni novac.",
    "en": "Scan a receipt and everyone marks their own items, or type the amount and choose who took part. You can also record money paid back here.",
    "de": "Beleg scannen und jeder markiert seine Posten – oder Betrag eintippen und Beteiligte wählen. Auch Rückzahlungen erfasst du hier.",
    "ja": "レシートをスキャンして各自が品目を選ぶか、金額を入力して参加者を選びます。返金の記録もここから。"
   }
  },
  {
   "target": "nav.activity",
   "title": {
    "hr": "Aktivnost",
    "en": "Activity",
    "de": "Aktivität",
    "ja": "アクティビティ"
   },
   "body": {
    "hr": "Sve nedavne promjene iz tvojih grupa na jednom mjestu: novi računi, uplate i novi sudionici.",
    "en": "All recent changes from your groups in one place: new bills, payments and new members.",
    "de": "Alle letzten Änderungen deiner Gruppen: neue Rechnungen, Zahlungen und Mitglieder.",
    "ja": "グループの最近の変更（新しい請求・支払い・メンバー）をまとめて表示します。"
   }
  },
  {
   "target": "nav.profile",
   "title": {
    "hr": "Profil i postavke",
    "en": "Profile & settings",
    "de": "Profil & Einstellungen",
    "ja": "プロフィールと設定"
   },
   "body": {
    "hr": "Profilna slika, lozinka, jezik i tema aplikacije. Odavde možeš i ponovno pokrenuti ovaj vodič.",
    "en": "Profile photo, password, language and app theme. You can also replay this guide from here.",
    "de": "Profilbild, Passwort, Sprache und Design. Hier kannst du die Tour auch erneut starten.",
    "ja": "プロフィール写真・パスワード・言語・テーマ。ここからガイドを再表示できます。"
   }
  }
 ],
 "group": [
  {
   "target": "group.head",
   "title": {
    "hr": "Tvoja grupa",
    "en": "Your group",
    "de": "Deine Gruppe",
    "ja": "グループ"
   },
   "body": {
    "hr": "Naziv grupe, broj sudionika i valuta u kojoj se vode dugovanja. Strelica vodi natrag na popis svih grupa.",
    "en": "Group name, number of members and the currency debts are kept in. The arrow takes you back to all groups.",
    "de": "Gruppenname, Mitgliederzahl und Währung der Schulden. Der Pfeil führt zurück zu allen Gruppen.",
    "ja": "グループ名・人数・精算の通貨。矢印で全グループの一覧に戻ります。"
   }
  },
  {
   "target": "group.tabs",
   "title": {
    "hr": "Četiri kartice",
    "en": "Four tabs",
    "de": "Vier Tabs",
    "ja": "4つのタブ"
   },
   "body": {
    "hr": "Troškovi – svi računi grupe.\nDugovanja – tko kome koliko treba platiti, s najmanje uplata.\nSudionici – članovi grupe i kod za poziv prijatelja.\nPovijest – tko je što i kada dodao, promijenio ili obrisao.",
    "en": "Expenses – all of the group's bills.\nDebts – who pays whom and how much, with the fewest payments.\nMembers – the people in the group and the invite code.\nHistory – who added, changed or deleted what, and when.",
    "de": "Ausgaben – alle Rechnungen der Gruppe.\nSchulden – wer wem wie viel zahlt, mit möglichst wenigen Zahlungen.\nMitglieder – die Personen und der Einladungscode.\nVerlauf – wer wann was hinzugefügt, geändert oder gelöscht hat.",
    "ja": "費用 – グループのすべての請求。\n精算 – 誰が誰にいくら払うか（最少回数）。\nメンバー – 参加者と招待コード。\n履歴 – 誰がいつ何を追加・変更・削除したか。"
   }
  },
  {
   "target": "group.saldo",
   "title": {
    "hr": "Tvoj saldo u grupi",
    "en": "Your balance here",
    "de": "Dein Saldo hier",
    "ja": "このグループの残高"
   },
   "body": {
    "hr": "Tvoje stanje u ovoj grupi: plus znači da tebi duguju, minus da ti duguješ. Detalje vidiš u kartici Dugovanja.",
    "en": "Your standing in this group: plus means you are owed, minus means you owe. See the details in the Debts tab.",
    "de": "Dein Stand in dieser Gruppe: Plus schuldet man dir, Minus schuldest du. Details im Tab Schulden.",
    "ja": "このグループでの残高。プラスは受け取り、マイナスは支払い。詳細は精算タブで。"
   }
  },
  {
   "target": "group.stats",
   "title": {
    "hr": "Statistika grupe",
    "en": "Group statistics",
    "de": "Gruppenstatistik",
    "ja": "グループの統計"
   },
   "body": {
    "hr": "Ukupna potrošnja grupe, po kategorijama i mjesecima, tko je koliko platio a koliko potrošio, te najveći računi.",
    "en": "The group's total spending by category and month, who paid and who used how much, and the biggest bills.",
    "de": "Gesamtausgaben der Gruppe nach Kategorie und Monat, wer wie viel bezahlt und verbraucht hat und die größten Rechnungen.",
    "ja": "カテゴリ別・月別の合計、誰がいくら払い・使ったか、最大の請求。"
   }
  },
  {
   "target": "group.exp",
   "title": {
    "hr": "Troškovi",
    "en": "Expenses",
    "de": "Ausgaben",
    "ja": "費用"
   },
   "body": {
    "hr": "Dodirni račun za detalje. Kod računa sa stavkama svatko označi što je njegovo — dok to svi ne naprave, račun ima oznaku „Čeka podjelu”.",
    "en": "Tap a bill for details. On itemised bills everyone marks their own items — until then the bill shows “Awaiting split”.",
    "de": "Tippe auf eine Rechnung für Details. Bei Posten markiert jeder seine eigenen – bis dahin steht dort „Wartet auf Aufteilung“.",
    "ja": "請求をタップして詳細へ。品目付きの請求は各自が自分の分を選び、全員が選ぶまで「分配待ち」と表示されます。"
   }
  },
  {
   "target": "nav.add",
   "title": {
    "hr": "Novi trošak",
    "en": "New expense",
    "de": "Neue Ausgabe",
    "ja": "新しい費用"
   },
   "body": {
    "hr": "Ovdje dodaješ trošak u ovu grupu: skeniraj račun kamerom ili ga upiši ručno. Grupa je već odabrana.",
    "en": "Add an expense to this group here: scan the receipt or type it in. The group is already selected.",
    "de": "Hier fügst du eine Ausgabe zu dieser Gruppe hinzu: Beleg scannen oder eintippen. Die Gruppe ist schon gewählt.",
    "ja": "ここからこのグループに費用を追加します。スキャンまたは手入力。グループは選択済みです。"
   }
  }
 ],
 "todo": [
  {
   "target": "home.todo",
   "title": {
    "hr": "Čeka tebe",
    "en": "Waiting for you",
    "de": "Wartet auf dich",
    "ja": "あなた待ち"
   },
   "body": {
    "hr": "Ovdje se pojave računi na kojima trebaš označiti svoje stavke. Dok to svi ne naprave, račun ima oznaku „Čeka podjelu”.",
    "en": "Bills where you still need to mark your items show up here. Until everyone does, the bill is marked “Awaiting split”.",
    "de": "Hier erscheinen Rechnungen, bei denen du deine Posten noch markieren musst. Bis alle fertig sind, steht dort „Wartet auf Aufteilung“.",
    "ja": "自分の品目を選ぶ必要がある請求がここに表示されます。全員が選ぶまで「分配待ち」と表示されます。"
   }
  },
  {
   "target": "home.todoBtn",
   "title": {
    "hr": "Označi",
    "en": "Mark",
    "de": "Markieren",
    "ja": "選択"
   },
   "body": {
    "hr": "Otvara račun u kojem odabereš što je tvoje. Kad završiš, račun nestaje s ovog popisa.",
    "en": "Opens the bill so you can pick what's yours. Once you're done, it disappears from this list.",
    "de": "Öffnet die Rechnung, damit du deine Posten wählst. Danach verschwindet sie aus dieser Liste.",
    "ja": "請求を開いて自分の分を選びます。完了するとこの一覧から消えます。"
   }
  }
 ],
 "bill": [
  {
   "target": "bill.mode",
   "title": {
    "hr": "Bez stavki ili po stavkama",
    "en": "Without items or by item",
    "de": "Ohne oder nach Positionen",
    "ja": "項目なし／項目ごと"
   },
   "body": {
    "hr": "Bez stavki: upišeš ukupan iznos i podijeliš ga među sudionicima. Po stavkama: svaka stavka ide onome tko ju je imao — idealno za restoran ili dućan.",
    "en": "Without items: enter the total and split it between people. By item: each item goes to whoever had it — ideal for restaurants or shops.",
    "de": "Ohne Positionen: Gesamtbetrag eingeben und aufteilen. Nach Positionen: jede Position geht an die Person, die sie hatte – ideal fürs Restaurant.",
    "ja": "項目なし：合計金額を入力して分けます。項目ごと：各品目を注文した人に割り当てます（レストラン向け）。"
   }
  },
  {
   "target": "bill.title",
   "title": {
    "hr": "Naslov i valuta",
    "en": "Title and currency",
    "de": "Titel und Währung",
    "ja": "タイトルと通貨"
   },
   "body": {
    "hr": "Upiši kratak naziv (npr. Večera) i valutu računa. Iznos u drugoj valuti sam se preračuna u valutu grupe.",
    "en": "Enter a short name (e.g. Dinner) and the bill's currency. Other currencies are converted to the group currency automatically.",
    "de": "Kurzen Namen (z. B. Abendessen) und Währung eingeben. Andere Währungen werden automatisch umgerechnet.",
    "ja": "短い名前（例：夕食）と通貨を入力。他の通貨はグループの通貨に自動換算されます。"
   }
  },
  {
   "target": "bill.payer",
   "title": {
    "hr": "Tko je platio",
    "en": "Who paid",
    "de": "Wer hat bezahlt",
    "ja": "支払った人"
   },
   "body": {
    "hr": "Odaberi tko je platio račun. Ako je plaćalo više osoba, odaberi „Više osoba” i upiši koliko je tko dao.",
    "en": "Choose who paid the bill. If several people paid, choose “Multiple people” and enter how much each gave.",
    "de": "Wähle, wer bezahlt hat. Haben mehrere bezahlt, „Mehrere Personen“ wählen und Beträge eintragen.",
    "ja": "支払った人を選びます。複数人なら「複数人」を選び、各自の金額を入力します。"
   }
  },
  {
   "target": "bill.preview",
   "title": {
    "hr": "Pregled i spremanje",
    "en": "Preview and save",
    "de": "Vorschau und speichern",
    "ja": "確認と保存"
   },
   "body": {
    "hr": "Prije spremanja vidiš koliko tko duguje. Kad je sve u redu, dodirni „Kreiraj račun”.",
    "en": "Before saving you see who owes what. When it looks right, tap “Create expense”.",
    "de": "Vor dem Speichern siehst du, wer was schuldet. Dann „Ausgabe erstellen“ tippen.",
    "ja": "保存前に誰がいくら払うか確認できます。問題なければ「支出を作成」をタップ。"
   }
  }
 ],
 "billItems": [
  {
   "target": "bill.scan",
   "title": {
    "hr": "Skeniraj račun",
    "en": "Scan the receipt",
    "de": "Beleg scannen",
    "ja": "レシートをスキャン"
   },
   "body": {
    "hr": "Slikaj račun i stavke se upišu same, zajedno s nazivom trgovine. Prije spremanja ih provjeri.",
    "en": "Take a photo and the items fill in by themselves, along with the shop name. Check them before saving.",
    "de": "Foto machen – Posten und Geschäftsname werden automatisch ausgefüllt. Vor dem Speichern prüfen.",
    "ja": "撮影すると品目と店名が自動入力されます。保存前に確認してください。"
   }
  },
  {
   "target": "bill.assign",
   "title": {
    "hr": "Podijeli sada",
    "en": "Split now",
    "de": "Jetzt aufteilen",
    "ja": "今すぐ分割"
   },
   "body": {
    "hr": "Uključeno: ti odmah odrediš tko je što imao. Isključeno: račun se sprema, a svatko sam označi svoje stavke.",
    "en": "On: you decide right away who had what. Off: the bill is saved and everyone marks their own items.",
    "de": "An: du teilst sofort selbst auf. Aus: die Rechnung wird gespeichert und jeder markiert seine Posten.",
    "ja": "オン：自分ですぐ割り当てます。オフ：保存後、各自が自分の品目を選びます。"
   }
  },
  {
   "target": "bill.mine",
   "title": {
    "hr": "Tvoje stavke",
    "en": "Your items",
    "de": "Deine Posten",
    "ja": "自分の品目"
   },
   "body": {
    "hr": "Dodirni „Ovo je moje” za svoje stavke. Kod stavki s više komada u „Moji komadi” odabereš koliko je tvojih (npr. 2 od 3 piva).",
    "en": "Tap “This is mine” for your items. For items with several pieces, use “My units” to choose how many are yours (e.g. 2 of 3 beers).",
    "de": "Tippe „Das gehört mir“ für deine Positionen. Bei mehreren Stück wählst du unter „Meine Stück“ deine Anzahl (z. B. 2 von 3 Bier).",
    "ja": "自分の品目は「これは自分の」をタップ。複数個の品目は「自分の数量」で個数を選びます（例：ビール3本中2本）。"
   }
  }
 ],
 "settings": [
  {
   "target": "settings.account",
   "title": {
    "hr": "Tvoj račun",
    "en": "Your account",
    "de": "Dein Konto",
    "ja": "アカウント"
   },
   "body": {
    "hr": "Profilna slika i prijava. S računom su ti grupe, valute i postavke iste na webu i na mobitelu.",
    "en": "Profile photo and sign-in. With an account, your groups, currencies and settings are the same on the web and on your phone.",
    "de": "Profilbild und Anmeldung. Mit Konto sind Gruppen, Währungen und Einstellungen im Web und auf dem Handy gleich.",
    "ja": "プロフィール画像とログイン。アカウントがあれば、グループ・通貨・設定がWebとスマホで共通になります。"
   }
  },
  {
   "target": "settings.password",
   "title": {
    "hr": "Lozinka",
    "en": "Password",
    "de": "Passwort",
    "ja": "パスワード"
   },
   "body": {
    "hr": "Ovdje mijenjaš lozinku za prijavu.",
    "en": "Change your sign-in password here.",
    "de": "Hier änderst du dein Anmeldepasswort.",
    "ja": "ログイン用のパスワードをここで変更します。"
   }
  },
  {
   "target": "settings.look",
   "title": {
    "hr": "Jezik i tema",
    "en": "Language and theme",
    "de": "Sprache und Design",
    "ja": "言語とテーマ"
   },
   "body": {
    "hr": "Jezik aplikacije, paleta boja i svijetli ili tamni prikaz.",
    "en": "App language, colour palette and light or dark mode.",
    "de": "App-Sprache, Farbschema und heller oder dunkler Modus.",
    "ja": "アプリの言語、配色、ライト／ダーク表示。"
   }
  },
  {
   "target": "settings.currencies",
   "title": {
    "hr": "Moje valute",
    "en": "My currencies",
    "de": "Meine Währungen",
    "ja": "よく使う通貨"
   },
   "body": {
    "hr": "Odaberi valute koje koristiš: kod unosa računa bit će na vrhu, a ostale ostaju iza „Prikaži sve valute”.",
    "en": "Choose the currencies you use: they appear at the top when entering a bill, the rest stay under “Show all currencies”.",
    "de": "Wähle deine Währungen: Sie stehen bei der Eingabe oben, alle anderen unter „Alle Währungen anzeigen“.",
    "ja": "よく使う通貨を選ぶと、入力時に上に表示されます。ほかは「すべての通貨を表示」から選べます。"
   }
  },
  {
   "target": "settings.tour",
   "title": {
    "hr": "Ponovi vodič",
    "en": "Replay the guide",
    "de": "Anleitung wiederholen",
    "ja": "ガイドをもう一度"
   },
   "body": {
    "hr": "Želiš li ponovno vidjeti objašnjenja, ovdje pokrećeš vodič iz početka.",
    "en": "Want to see the explanations again? Restart the guide here.",
    "de": "Erklärungen noch einmal sehen? Hier startest du die Anleitung neu.",
    "ja": "説明をもう一度見たいときは、ここからガイドを再開します。"
   }
  },
  {
   "target": "settings.plans",
   "title": {
    "hr": "Pretplate",
    "en": "Subscriptions",
    "de": "Abonnements",
    "ja": "サブスクリプション"
   },
   "body": {
    "hr": "Pogledaj pakete i što uključuju.",
    "en": "See the plans and what they include.",
    "de": "Pakete und Inhalte ansehen.",
    "ja": "プランと内容を確認。"
   }
  }
 ]
};
const LABELS: Record<Lang, { next: string; done: string; back: string; skip: string; of: string }> = {
  hr: { next: "Dalje", done: "Gotovo", back: "Natrag", skip: "Preskoči", of: "od" },
  en: { next: "Next", done: "Done", back: "Back", skip: "Skip", of: "of" },
  de: { next: "Weiter", done: "Fertig", back: "Zurück", skip: "Überspringen", of: "von" },
  ja: { next: "次へ", done: "完了", back: "戻る", skip: "スキップ", of: "/" },
};
export const TOUR_IDS: TourId[] = ["home", "todo", "group", "bill", "billItems", "settings"];
export const tourDone = (id: TourId) => storage.read<boolean>("tour." + id, false);
export const resetTours = () => Promise.all(TOUR_IDS.map((id) => storage.write("tour." + id, false)));

type Measurable = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => void; measureLayout?: (rel: any, ok: (x: number, y: number) => void, fail?: () => void) => void };
type Reg = { targets: Map<string, Measurable>; scrolls: Map<string, { scroll: ScrollViewRef | null; content: any }>; version: number };
const TourCtx = createContext<{ reg: React.MutableRefObject<Reg>; bump: () => void } | null>(null);
export function TourProvider({ children }: React.PropsWithChildren) {
  const reg = useRef<Reg>({ targets: new Map(), scrolls: new Map(), version: 0 });
  const [, setV] = useState(0);
  const bump = useCallback(() => { reg.current.version++; setV((v) => v + 1); }, []);
  return <TourCtx.Provider value={{ reg, bump }}>{children}</TourCtx.Provider>;
}
/** Ref za element na koji vodič pokazuje: <View ref={tourRef("home.hero")} collapsable={false}>. */
export function useTourRef() {
  const ctx = useContext(TourCtx);
  return useCallback((key: string) => (node: any) => {
    if (!ctx) return;
    if (node) ctx.reg.current.targets.set(key, node); else ctx.reg.current.targets.delete(key);
  }, [ctx]);
}
/** Ref-ovi za ScrollView ekrana da ga vodič može pomaknuti do ciljanog elementa. */
export function useTourScroll(name: string) {
  const ctx = useContext(TourCtx);
  const scroll = useCallback((node: ScrollViewRef | null) => { if (!ctx) return; const e = ctx.reg.current.scrolls.get(name) ?? { scroll: null, content: null }; e.scroll = node; ctx.reg.current.scrolls.set(name, e); }, [ctx, name]);
  const content = useCallback((node: any) => { if (!ctx) return; const e = ctx.reg.current.scrolls.get(name) ?? { scroll: null, content: null }; e.content = node; ctx.reg.current.scrolls.set(name, e); }, [ctx, name]);
  return { scroll, content };
}
type Box = { x: number; y: number; w: number; h: number };
const measure = (n: Measurable) => new Promise<Box | null>((res) => { try { n.measureInWindow((x, y, w, h) => res(w > 4 && h > 4 ? { x, y, w, h } : null)); } catch { res(null); } setTimeout(() => res(null), 400); });

const MASK = "rgba(8,10,18,0.66)";
const BIG = 2400; // debljina ruba koji zatamnjuje sve oko izreza
const RADIUS = 18; // isto kao web (.zTourHole)
const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);

/** Prikazuje jedan vodič kad su ciljevi na ekranu; nakon "Gotovo"/"Preskoči" više se ne prikazuje.
 *  Izgled i raspored kartice isti kao na webu; izrez i kartica glatko klize između koraka. */
export function Tour({ id, scroll, enabled = true, lang, after }: { id: TourId; scroll?: string; enabled?: boolean; lang: Lang; after?: TourId }) {
  const ctx = useContext(TourCtx);
  const { c } = useUI();
  const win = useWindowDimensions();
  const [steps, setSteps] = useState<Step[] | null>(null);
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [cardH, setCardH] = useState(0);
  const live = useRef(true);
  const shown = useRef(false);
  const fade = useRef(new Animated.Value(0)).current;
  const content = useRef(new Animated.Value(1)).current;
  const hx = useRef(new Animated.Value(0)).current, hy = useRef(new Animated.Value(0)).current;
  const hw = useRef(new Animated.Value(0)).current, hh = useRef(new Animated.Value(0)).current;
  const cx = useRef(new Animated.Value(0)).current, cy = useRef(new Animated.Value(0)).current;
  useEffect(() => () => { live.current = false; }, []);
  // U grupi na desktopu "Novi trošak" pokazuje gumbe u zaglavlju grupe (kao web .flActions).
  const targetOf = (s: Step) => {
    const t = ctx?.reg.current.targets;
    if (!t) return undefined;
    return (s.target === "nav.add" && id === "group" && t.get("group.add")) || t.get(s.target);
  };
  // Pričekaj da se pojave ciljevi (podaci se učitavaju), zatim pokaži dostupne korake.
  useEffect(() => {
    if (!enabled || !ctx) return;
    let stop = false, tries = 0;
    const tick = async () => {
      if (stop) return;
      if (await tourDone(id)) return;
      if (after && !(await tourDone(after))) { setTimeout(tick, 700); return; }
      const avail: Step[] = [];
      for (const s of TOUR_STEPS[id]) { const n = targetOf(s); if (n && (await measure(n))) avail.push(s); }
      const need = id === "todo" || id === "billItems" ? 1 : 2;
      if (avail.length >= need && !stop) { shown.current = false; fade.setValue(0); setSteps(avail); setI(0); return; }
      if (++tries < 1000) setTimeout(tick, 600);
    };
    const timer = setTimeout(tick, 900);
    return () => { stop = true; clearTimeout(timer); };
  }, [id, enabled, after]);
  // Izmjeri cilj trenutnog koraka (i po potrebi glatko pomakni ekran do njega).
  useEffect(() => {
    if (!steps || !ctx) return;
    let stop = false;
    const step = steps[i], node = targetOf(step);
    if (!node) { setBox(null); return; }
    void (async () => {
      let b = await measure(node);
      const sc = scroll ? ctx.reg.current.scrolls.get(scroll) : undefined;
      // Donja traka i bočni izbornik su fiksni: za njih se ekran ne pomiče (kao na webu).
      const fixed = step.target.startsWith("nav.");
      if (b && !fixed && sc?.scroll && sc.content && node.measureLayout && (b.y < 70 || b.y + b.h > win.height - 220)) {
        await new Promise<void>((res) => { try { node.measureLayout!(sc.content, (_x, y) => { sc.scroll!.scrollTo({ y: Math.max(0, y - win.height * 0.3), animated: true }); res(); }, () => res()); } catch { res(); } setTimeout(res, 300); });
        await new Promise((r) => setTimeout(r, 380));
        b = await measure(node);
      }
      if (!stop && live.current) setBox(b);
    })();
    return () => { stop = true; };
  }, [steps, i, win.height, win.width]);
  // Raspored: isti izračun kao web (apps/web/src/components/Tour.tsx).
  const vw = win.width, vh = win.height, gap = 14, w = Math.min(340, vw - 32), pad = 6;
  const layout = (() => {
    if (!box || !cardH) return null;
    const b = { top: box.y - pad, left: box.x - pad, width: box.w + pad * 2, height: box.h + pad * 2 };
    const fitsBelow = b.top + b.height + gap + cardH <= vh - 12, fitsAbove = b.top - gap - cardH >= 12;
    const below = fitsBelow || !fitsAbove;
    const hole = !fitsBelow && !fitsAbove ? { ...b, top: Math.max(b.top, 8), height: Math.max(56, vh - 12 - cardH - gap - Math.max(b.top, 8)) } : b;
    const top = Math.max(12, below ? Math.min(hole.top + hole.height + gap, vh - cardH - 12) : hole.top - gap - cardH);
    const center = hole.left + hole.width / 2;
    const left = Math.min(Math.max(16, center - w / 2), vw - w - 16);
    const arrowX = Math.min(Math.max(22, center - left), w - 22);
    return { hole, top, left, below, arrowX };
  })();
  // Glatki prijelazi: prvi put sve se postavi i vodič se pojavi; poslije izrez i kartica klize.
  useEffect(() => {
    if (!layout) return;
    const { hole, top, left } = layout;
    if (!shown.current) {
      shown.current = true;
      hx.setValue(hole.left); hy.setValue(hole.top); hw.setValue(hole.width); hh.setValue(hole.height);
      cx.setValue(left); cy.setValue(top);
      Animated.timing(fade, { toValue: 1, duration: 220, easing: EASE, useNativeDriver: false }).start();
      return;
    }
    const to = (v: Animated.Value, toValue: number) => Animated.timing(v, { toValue, duration: 280, easing: EASE, useNativeDriver: false });
    Animated.parallel([to(hx, hole.left), to(hy, hole.top), to(hw, hole.width), to(hh, hole.height), to(cx, left), to(cy, top)]).start();
  }, [layout?.hole.left, layout?.hole.top, layout?.hole.width, layout?.hole.height, layout?.top, layout?.left]);
  // Tekst kartice se pretopi pri promjeni koraka.
  const go = (next: number) => {
    Animated.timing(content, { toValue: 0, duration: 110, easing: EASE, useNativeDriver: false }).start(() => {
      setI(next);
      Animated.timing(content, { toValue: 1, duration: 200, easing: EASE, useNativeDriver: false }).start();
    });
  };
  const finish = () => {
    void storage.write("tour." + id, true);
    Animated.timing(fade, { toValue: 0, duration: 180, easing: EASE, useNativeDriver: false }).start(() => {
      if (!live.current) return;
      shown.current = false; setSteps(null); setBox(null);
    });
  };
  if (!steps || !box) return null;
  const L = LABELS[lang] ?? LABELS.en, step = steps[i], last = i === steps.length - 1;
  const btn = (label: string, onPress: () => void, kind: "primary" | "back" | "skip") => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6}
      style={({ pressed }) => ({ minHeight: 42, minWidth: kind === "primary" ? 92 : undefined, paddingHorizontal: kind === "skip" ? 6 : 16, borderRadius: 21, alignItems: "center", justifyContent: "center", backgroundColor: kind === "primary" ? c.accent : kind === "back" ? c.bg : "transparent", opacity: pressed ? 0.8 : 1 })}>
      <Text style={{ fontSize: 15, fontWeight: "800", color: kind === "primary" ? c.onAccent : kind === "back" ? c.ink : c.muted }}>{label}</Text>
    </Pressable>
  );
  const card = (
    <View style={{ gap: 6 }}>
      <Text style={{ fontSize: 11.5, fontWeight: "800", color: c.accent, letterSpacing: 0.6 }}>{`${i + 1} ${L.of} ${steps.length}`.toUpperCase()}</Text>
      <Text style={{ fontSize: 18, lineHeight: 22, fontWeight: "800", color: c.ink }}>{step.title[lang] ?? step.title.en}</Text>
      <Text style={{ fontSize: 14.5, lineHeight: 21, color: c.muted }}>{step.body[lang] ?? step.body.en}</Text>
      <View style={{ flexDirection: "row", gap: 5, marginTop: 6 }}>{steps.map((_, k) => <View key={k} style={{ height: 6, width: k === i ? 18 : 6, borderRadius: 3, backgroundColor: k === i ? c.accent : c.line }} />)}</View>
      <View style={{ flexDirection: "row", alignItems: "center", marginTop: 6, gap: 8 }}>
        {btn(L.skip, finish, "skip")}
        <View style={{ flex: 1 }} />
        {i > 0 && btn(L.back, () => go(i - 1), "back")}
        {btn(last ? L.done : L.next, () => (last ? finish() : go(i + 1)), "primary")}
      </View>
    </View>
  );
  const cardStyle = { width: w, backgroundColor: c.card, borderRadius: 20, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 14, shadowColor: "#000", shadowOpacity: 0.35, shadowRadius: 25, shadowOffset: { width: 0, height: 22 }, elevation: 12 } as const;
  return (
    <Modal visible transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={finish}>
      {/* Nevidljiva kopija kartice samo za mjerenje visine (prije prvog prikaza i pri promjeni koraka). */}
      <View pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ position: "absolute", left: 0, top: 0, opacity: 0 }}>
        <View onLayout={(e) => setCardH(Math.round(e.nativeEvent.layout.height))} style={cardStyle}>{card}</View>
      </View>
      {layout && (
        <Animated.View style={{ flex: 1, opacity: fade }} accessibilityViewIsModal>
          {/* Zatamnjenje sa zaobljenim izrezom: debeli rub oko izreza (radi i na mobitelu i na webu). */}
          <Animated.View pointerEvents="none" style={{ position: "absolute", left: Animated.subtract(hx, BIG), top: Animated.subtract(hy, BIG), width: Animated.add(hw, BIG * 2), height: Animated.add(hh, BIG * 2), borderWidth: BIG, borderRadius: RADIUS + BIG, borderColor: MASK }} />
          <Animated.View pointerEvents="none" style={{ position: "absolute", left: hx, top: hy, width: hw, height: hh, borderRadius: RADIUS, borderWidth: 2, borderColor: "rgba(255,255,255,0.9)" }} />
          <Animated.View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[cardStyle, { position: "absolute", top: cy, left: cx }]}>
            <View style={{ position: "absolute", [layout.below ? "top" : "bottom"]: -7, left: layout.arrowX - 8, width: 16, height: 16, borderRadius: 3, backgroundColor: c.card, transform: [{ rotate: "45deg" }] }} />
            <Animated.View style={{ opacity: content, transform: [{ translateY: content.interpolate({ inputRange: [0, 1], outputRange: [6, 0] }) }] }}>{card}</Animated.View>
          </Animated.View>
        </Animated.View>
      )}
    </Modal>
  );
}
