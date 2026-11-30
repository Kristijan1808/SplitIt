// Zaštita: e2e testovi stvaraju korisnike i grupe pa se pokreću samo kad je to izričito dopušteno.
export default async function globalSetup() {
  if (process.env.SPLITIT_E2E !== "1") {
    throw new Error(
      "E2E testovi stvaraju podatke u bazi. Pokreni ih samo na TESTNOJ bazi i postavi SPLITIT_E2E=1 (vidi e2e/README.md).",
    );
  }
  const api = process.env.E2E_API_URL ?? "http://localhost:4000";
  const res = await fetch(`${api}/health`).catch(() => null);
  if (!res?.ok) throw new Error(`API nije dostupan na ${api} (postavi E2E_API_URL).`);
}
