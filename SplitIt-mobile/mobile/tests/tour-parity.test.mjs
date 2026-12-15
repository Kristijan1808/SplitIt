import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Vodič: tekstovi moraju imati prave nove retke (ranije se na mobitelu vidio doslovni "\n").
const src = readFileSync(new URL("../src/Tour.tsx", import.meta.url), "utf8");

test("vodič nema doslovni \\n u tekstovima", () => {
  assert.equal(src.includes("\\\\n"), false);
});

test("vodič ima iste korake kao web", () => {
  const web = readFileSync(new URL("../../../apps/web/src/components/Tour.tsx", import.meta.url), "utf8");
  for (const title of ["Tvoj saldo", "Statistika", "Grupe", "Dodaj trošak", "Aktivnost", "Profil i postavke", "Tvoja grupa", "Četiri kartice", "Tvoj saldo u grupi", "Statistika grupe", "Troškovi", "Novi trošak", "Čeka tebe", "Označi", "Bez stavki ili po stavkama", "Naslov i valuta", "Tko je platio", "Pregled i spremanje", "Skeniraj račun", "Podijeli sada", "Tvoje stavke", "Tvoj račun", "Lozinka", "Jezik i tema", "Moje valute", "Ponovi vodič", "Pretplate"]) {
    assert.ok(src.includes(`"${title}"`), "Expo: " + title);
    assert.ok(web.includes(title), "web: " + title);
  }
});
