import { useEffect, useState, type FormEvent } from "react";
import { api, type AdminGroupRecord } from "../api";
import { useLanguage } from "../i18n";

export function AdministrationGroupsPage() {
  const { language } = useLanguage();
  const text = (english: string, croatian: string) => language === "hr" ? croatian : english;
  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<AdminGroupRecord[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void api.administration.listGroups({ q: query }).then((result) => {
      if (!active) return;
      setGroups(result.groups);
      setNextCursor(result.nextCursor);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : text("Could not load groups.", "Nije moguće učitati grupe."));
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
      const result = await api.administration.listGroups({ q: query, cursor: nextCursor });
      setGroups((current) => [...current, ...result.groups]);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text("Could not load groups.", "Nije moguće učitati grupe."));
    } finally {
      setLoading(false);
    }
  };

  const dateLocale = language === "hr" ? "hr-HR" : "en-US";
  return (
    <section className="administrationCard">
      <div className="administrationSectionHeading">
        <div>
          <h2>{text("Groups", "Grupe")}</h2>
          <p className="zMuted">{text("Group participants and expense totals. Invite codes and private keys are never shown.", "Sudionici grupa i ukupni iznosi računa. Pozivni kodovi i privatni ključevi nisu prikazani.")}</p>
        </div>
      </div>
      <form className="administrationSearch" onSubmit={search}>
        <label>
          <span>{text("Search group name or slug", "Pretraži naziv ili oznaku grupe")}</span>
          <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
        </label>
        <button type="submit" className="secondaryButton">{text("Search", "Pretraži")}</button>
      </form>
      {error && <p className="toastError" role="alert">{error}</p>}
      <div className="administrationTableWrap">
        <table className="administrationTable">
          <thead><tr>
            <th>{text("Group", "Grupa")}</th>
            <th>{text("Owner", "Vlasnik")}</th>
            <th>{text("Participants", "Sudionici")}</th>
            <th>{text("Total expenses", "Ukupno računi")}</th>
            <th>{text("Access", "Pristup")}</th>
            <th>{text("Status", "Status")}</th>
            <th>{text("Created", "Stvorena")}</th>
          </tr></thead>
          <tbody>
            {groups.map((group) => <tr key={group.id}>
              <td><strong>{group.name}</strong><small>{group.slug}</small></td>
              <td>{group.owner?.username ?? "—"}</td>
              <td>
                <details className="administrationDetails">
                  <summary>{group.people.length} {text("participants", "sudionika")}</summary>
                  {group.people.length
                    ? <ul className="administrationDetailList">{group.people.map((person) => <li key={person.id}>
                      <strong>{person.name}</strong>
                      {person.user && <small>{person.user.username}{person.user.email ? ` · ${person.user.email}` : ""}</small>}
                      {person.inactive && <span className="administrationBadge">{text("Inactive", "Neaktivan")}</span>}
                    </li>)}</ul>
                    : <p className="zMuted">{text("No participants.", "Nema sudionika.")}</p>}
                </details>
              </td>
              <td>{new Intl.NumberFormat(dateLocale, { maximumFractionDigits: 2 }).format(group.expenseTotal.amount)} {group.expenseTotal.currency}</td>
              <td>{group.accessType}</td>
              <td><span className={`administrationBadge${group.archived || group.locked ? "" : " isActive"}`}>{group.archived ? text("Archived", "Arhivirana") : group.locked ? text("Locked", "Zaključana") : text("Active", "Aktivna")}</span></td>
              <td>{new Date(group.createdAt).toLocaleDateString(dateLocale)}</td>
            </tr>)}
            {!loading && groups.length === 0 && <tr><td colSpan={7}>{text("No groups found.", "Nema pronađenih grupa.")}</td></tr>}
          </tbody>
        </table>
      </div>
      {loading && <p className="administrationLoadingText">{text("Loading…", "Učitavanje…")}</p>}
      {nextCursor && <button type="button" className="secondaryButton administrationLoadMore" onClick={() => void loadMore()} disabled={loading}>{text("Load more", "Učitaj još")}</button>}
    </section>
  );
}
