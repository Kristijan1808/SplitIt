import { beforeEach, describe, expect, it, vi } from "vitest";

// Minimalni localStorage/window za Node okruženje.
const store = new Map<string, string>();
const ls = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
  key: (i: number) => [...store.keys()][i] ?? null,
  get length() { return store.size; },
};
vi.stubGlobal("localStorage", ls);
vi.stubGlobal("window", { localStorage: ls, dispatchEvent: () => true, setTimeout: (fn: () => void) => fn() });
vi.stubGlobal("Event", class { constructor(public type: string) {} });

const { adoptAuthHeaders, getAuthToken, isLoggedIn, saveAuth } = await import("../auth");
const res = (headers: Record<string, string>) => new Response("{}", { headers });

describe("klizna prijava (web)", () => {
  beforeEach(() => { store.clear(); saveAuth("stari", { id: "u1", username: "ana" } as never); });

  it("spremi obnovljeni token sa servera", () => {
    expect(adoptAuthHeaders(res({ "X-SplitIt-Token": "novi" }), "stari")).toBe(false);
    expect(getAuthToken()).toBe("novi");
  });

  it("istekla prijava: odjava", () => {
    expect(adoptAuthHeaders(res({ "X-SplitIt-Auth": "expired" }), "stari")).toBe(true);
    expect(isLoggedIn()).toBe(false);
    expect(store.get("splitit:user")).toBeUndefined();
  });

  it("zakašnjeli odgovor za stari token ne dira noviju prijavu", () => {
    saveAuth("noviji", { id: "u1", username: "ana" } as never);
    expect(adoptAuthHeaders(res({ "X-SplitIt-Auth": "expired" }), "stari")).toBe(false);
    expect(adoptAuthHeaders(res({ "X-SplitIt-Token": "x" }), "stari")).toBe(false);
    expect(getAuthToken()).toBe("noviji");
  });

  it("bez prijave se ništa ne sprema", () => {
    store.clear();
    expect(adoptAuthHeaders(res({ "X-SplitIt-Token": "x" }), null)).toBe(false);
    expect(getAuthToken()).toBeNull();
  });
});
