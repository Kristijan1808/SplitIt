import { useEffect, useState, type FormEvent } from "react";
import { api, type AdminUserRecord } from "../api";
import { useLanguage } from "../i18n";

export function AdministrationUsersPage() {
  const { language } = useLanguage();
  const text = (english: string, croatian: string) => language === "hr" ? croatian : english;
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void api.administration.listUsers({ q: query }).then((result) => {
      if (!active) return;
      setUsers(result.users);
      setNextCursor(result.nextCursor);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : text("Could not load users.", "Nije moguće učitati korisnike."));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [query]);

  const search = (event: FormEvent) => {
    event.preventDefault();
    setQuery(searchInput.trim());
  };

  const loadMore = async () => {
    if (!nextCursor || loading) return;
    setLoading(true);
    setError("");
    try {
      const result = await api.administration.listUsers({ q: query, cursor: nextCursor });
      setUsers((current) => [...current, ...result.users]);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text("Could not load users.", "Nije moguće učitati korisnike."));
    } finally {
      setLoading(false);
    }
  };

  const dateLocale = language === "hr" ? "hr-HR" : "en-US";
  return (
    <section className="administrationCard">
      <div className="administrationSectionHeading">
        <div>
          <h2>{text("Users", "Korisnici")}</h2>
          <p className="zMuted">{text("Account details and admin access. Passwords and credentials are never shown.", "Podaci o računima i administratorskom pristupu. Lozinke i vjerodajnice nisu prikazane.")}</p>
        </div>
      </div>
      <form className="administrationSearch" onSubmit={search}>
        <label>
          <span>{text("Search username or email", "Pretraži korisničko ime ili e-poštu")}</span>
          <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        </label>
        <button type="submit" className="secondaryButton">{text("Search", "Pretraži")}</button>
      </form>
      {error && <p className="toastError" role="alert">{error}</p>}
      <div className="administrationTableWrap">
        <table className="administrationTable">
          <thead><tr>
            <th>{text("Username", "Korisničko ime")}</th>
            <th>{text("Email", "E-pošta")}</th>
            <th>{text("Role", "Uloga")}</th>
            <th>{text("Created", "Stvoren")}</th>
          </tr></thead>
          <tbody>
            {users.map((user) => <tr key={user.id}>
              <td>{user.username}</td>
              <td>{user.email || "—"}</td>
              <td><span className={`administrationBadge${user.isAdmin ? " isActive" : ""}`}>{user.isAdmin ? text("Admin", "Admin") : text("User", "Korisnik")}</span></td>
              <td>{new Date(user.createdAt).toLocaleDateString(dateLocale)}</td>
            </tr>)}
            {!loading && users.length === 0 && <tr><td colSpan={4}>{text("No users found.", "Nema pronađenih korisnika.")}</td></tr>}
          </tbody>
        </table>
      </div>
      {loading && <p className="administrationLoadingText">{text("Loading…", "Učitavanje…")}</p>}
      {nextCursor && <button type="button" className="secondaryButton administrationLoadMore" onClick={() => void loadMore()} disabled={loading}>{text("Load more", "Učitaj još")}</button>}
    </section>
  );
}
