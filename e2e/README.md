# Testovi

## Brzi testovi (bez baze i preglednika)

```bash
npm test
```

Pokreće redom:

| Dio | Što provjerava |
|---|---|
| API (`apps/api`, `node --test`) | pristup grupama, gosti, klizna prijava (token, istek, promjena lozinke), računi, tečajevi… |
| Web (`apps/web`, `vitest`) | statistika (platio/potrošio, razdoblja), **ista statistika na webu i u Expo aplikaciji**, klizna prijava u pregledniku, salda |
| Expo (`SplitIt-mobile/mobile`, `node --test`) | domena, red čekanja bez interneta, količine, vodič (isti koraci kao web, ispravni novi retci) |
| `regression/` | poravnanje dugova |

Ne trebaju bazu ni pokrenut server.

## Testovi u pregledniku (Playwright)

> **Ovi testovi STVARAJU podatke** (korisnike, grupe, račune). Pokreći ih **samo na testnoj bazi**,
> nikad na bazi s pravim korisnicima.

1. Napravi zasebnu testnu bazu i u `apps/api/.env` privremeno postavi `DATABASE_URL` na nju
   (ili pokreni drugu kopiju API-ja s tom bazom), zatim `npm run db:migrate`.
2. Pokreni API i web: `npm run dev`.
3. Za Expo dio pokreni Expo za web u drugom terminalu:
   `cd SplitIt-mobile/mobile && npx expo start --web` (adresa `http://localhost:8081`).
4. Jednom instaliraj preglednik za testove: `npx playwright install chromium`.
5. Pokreni:

```bash
# Windows (PowerShell)
$env:SPLITIT_E2E="1"; npm run test:e2e
# macOS / Linux
SPLITIT_E2E=1 npm run test:e2e
```

Samo web: `npm run test:e2e:web` · samo Expo: `npm run test:e2e:expo`.

Bez `SPLITIT_E2E=1` testovi se namjerno ne pokreću.

Druge adrese (ako ne koristiš zadane): `E2E_WEB_URL`, `E2E_EXPO_URL`, `E2E_API_URL`.
Izvještaj s greškama, snimkama zaslona i tragom: `npx playwright show-report e2e/report`.

### Što pokrivaju

**Web (mobitel 390 px):** registracija → nova grupa → odabir imena → račun jednako podijeljen (saldo +21,30 €) →
statistika grupe; gost se pridruži kodom i doda novo ime („Nema me na popisu”, provjera duplikata);
greška u formi ne sužava polje; placeholder lozinke („Najmanje 4 znaka”); istekla prijava odjavi korisnika;
vodič se prikaže i preskoči; prvo pokretanje vodi na dobrodošlicu i kad na uređaju već ima grupa;
„+” otvara i zatvara brzo dodavanje.
**Web (desktop):** sve stranice (svaka se učitava zasebno) otvaraju se bez grešaka; tamni način se primijeni i zapamti.
**Expo web:** registracija → grupa → „Tko ste vi?” → ikona grupe → brzo dodavanje → promjena lozinke (uređaj ostaje
prijavljen); gost: kod grupe, zauzeto ime, novo ime, napuštanje grupe; pretplate istim redom kao web; istekla prijava; dobrodošlica na prvom pokretanju; vodič korak po korak
(„Preskoči” i na zadnjem koraku, ne vraća se nakon „Gotovo”); „+” otvara i zatvara brzo dodavanje.
