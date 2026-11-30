import { dropAccountGroups } from "./storage";
import type { AuthUser } from "./types";

export function getAuthToken() {
  return localStorage.getItem("splitit:token");
}

export function getAuthUser(): AuthUser | null {
  const raw = localStorage.getItem("splitit:user");
  if (!raw) return null;

  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function saveAuth(token: string, user: AuthUser) {
  localStorage.setItem("splitit:token", token);
  localStorage.setItem("splitit:user", JSON.stringify(user));
  // Obavijesti izbornik, početnu i ostale dijelove da odmah prikažu novo ime/profilnu sliku.
  window.dispatchEvent(new Event("splitit:auth"));
}

export function clearAuth() {
  const account = getAuthUser()?.id;
  // Grupe ovog uređaja ostaju i nakon odjave; s popisa se miču samo grupe koje su došle s računa
  // (server kaže koje uređaj ima). Dok odgovor ne stigne, grupe računa su ionako skrivene.
  if (account) void import("./accountSync").then((m) => m.settleWithServer(account, null)).catch(() => dropAccountGroups());
  localStorage.removeItem("splitit:token");
  localStorage.removeItem("splitit:user");
  window.dispatchEvent(new Event("splitit:auth"));
}

export function isLoggedIn() {
  return Boolean(getAuthToken());
}

/**
 * Klizna prijava: server jednom dnevno pošalje novi token (X-SplitIt-Token), a kad je prijava
 * istekla ili opozvana (npr. promjena lozinke na drugom uređaju) javi X-SplitIt-Auth: expired.
 * Vraća true ako je prijava upravo obrisana. sentToken = token s kojim je zahtjev poslan, da
 * zakašnjeli odgovor ne prepiše noviju prijavu.
 */
export function adoptAuthHeaders(response: Response, sentToken: string | null) {
  if (!sentToken || sentToken !== getAuthToken()) return false;
  if (response.headers.get("X-SplitIt-Auth") === "expired") {
    clearAuth();
    return true;
  }
  const renewed = response.headers.get("X-SplitIt-Token");
  if (renewed) localStorage.setItem("splitit:token", renewed);
  return false;
}
