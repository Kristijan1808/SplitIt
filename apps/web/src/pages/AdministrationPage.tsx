import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { api, type AdminSubscriptionOffer, type AdminSubscriptionPrice, type AdminSubscriptionScope } from "../api";
import { useLanguage } from "../i18n";
import "../styles/administration.css";

type SearchTarget = { id: string; label: string; detail: string };
type CapabilityDraft = { enabled: boolean; dailyLimit: string; weeklyLimit: string; monthlyLimit: string };
type AuditEntry = {
  id: string;
  action: string;
  details: unknown;
  createdAt: string;
  actor: { username: string } | null;
  offer: { key: string; name: string } | null;
  price: { amount: string | number; currency: string; durationDays: number } | null;
};

const errorMessage = (error: unknown) => error instanceof Error ? error.message : "Something went wrong";

export function AdministrationPage() {
  const { language } = useLanguage();
  const hr = language === "hr";
  const text = (en: string, cro: string) => hr ? cro : en;
  const [offers, setOffers] = useState<AdminSubscriptionOffer[]>([]);
  const [capabilityDrafts, setCapabilityDrafts] = useState<Record<string, CapabilityDraft>>({});
  const [subscriptions, setSubscriptions] = useState<Awaited<ReturnType<typeof api.administration.listSubscriptions>>["subscriptions"]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [offerKey, setOfferKey] = useState("");
  const [offerName, setOfferName] = useState("");
  const [offerScope, setOfferScope] = useState<AdminSubscriptionScope>("USER");
  const [offerDescription, setOfferDescription] = useState("");

  const [priceOfferId, setPriceOfferId] = useState("");
  const [priceAmount, setPriceAmount] = useState("");
  const [priceCurrency, setPriceCurrency] = useState("EUR");
  const [priceDuration, setPriceDuration] = useState("30");

  const [grantPriceId, setGrantPriceId] = useState("");
  const [targetQuery, setTargetQuery] = useState("");
  const [targets, setTargets] = useState<SearchTarget[]>([]);
  const [selectedTarget, setSelectedTarget] = useState<SearchTarget | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      await api.administration.checkAccess();
      const [offerResult, subscriptionResult, auditResult] = await Promise.all([
        api.administration.listOffers(),
        api.administration.listSubscriptions(),
        api.administration.listAudit(),
      ]);
      setOffers(offerResult.offers);
      setCapabilityDrafts(Object.fromEntries(offerResult.offers.map((offer) => {
        const capability = offer.capabilities.find((entry) => entry.action === "BILL_IMAGE_PARSE");
        return [offer.id, {
          enabled: Boolean(capability),
          dailyLimit: capability?.dailyLimit == null ? "" : String(capability.dailyLimit),
          weeklyLimit: capability?.weeklyLimit == null ? "" : String(capability.weeklyLimit),
          monthlyLimit: capability?.monthlyLimit == null ? "" : String(capability.monthlyLimit),
        }];
      })));
      setSubscriptions(subscriptionResult.subscriptions);
      setAudit(auditResult.logs);
    } catch (reason) {
      setError(errorMessage(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const selectedOffer = useMemo(
    () => offers.find((offer) => offer.prices.some((price) => price.id === grantPriceId)),
    [offers, grantPriceId],
  );
  const selectedGrantPrice: AdminSubscriptionPrice | undefined = selectedOffer?.prices.find((price) => price.id === grantPriceId);
  const activeOffers = offers.filter((offer) => offer.active && offer.prices.some((price) => price.active));

  useEffect(() => {
    if (!grantPriceId) {
      setTargets([]);
      setSelectedTarget(null);
      return;
    }
    let active = true;
    setSelectedTarget(null);
    if (targetQuery.trim().length < 2) {
      setTargets([]);
      return;
    }
    const timer = window.setTimeout(() => {
      const lookup = selectedOffer?.scope === "GROUP"
        ? api.administration.searchGroups(targetQuery)
        : api.administration.searchUsers(targetQuery);
      void lookup.then((result) => {
        if (!active) return;
        const options: SearchTarget[] = "groups" in result
          ? result.groups.map((group) => ({ id: group.id, label: group.name, detail: group.slug }))
          : result.users.map((user) => ({ id: user.id, label: user.username, detail: user.email ?? "" }));
        setTargets(options);
      }).catch((reason) => {
        if (active) setError(errorMessage(reason));
      });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [grantPriceId, selectedOffer?.scope, targetQuery]);

  const runMutation = async (action: () => Promise<unknown>, success: string): Promise<boolean> => {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await action();
      setNotice(success);
      await refresh();
      return true;
    } catch (reason) {
      setError(errorMessage(reason));
      return false;
    } finally {
      setSaving(false);
    }
  };

  const createOffer = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void runMutation(
      () => api.administration.createOffer({
        key: offerKey.trim().toLowerCase(),
        name: offerName.trim(),
        scope: offerScope,
        description: offerDescription.trim() || undefined,
      }),
      text("Offer created.", "Ponuda je stvorena."),
    ).then((succeeded) => {
      if (!succeeded) return;
      setOfferKey("");
      setOfferName("");
      setOfferDescription("");
    });
  };

  const createPrice = (event: FormEvent<HTMLFormElement>, offerId: string) => {
    event.preventDefault();
    void runMutation(
      () => api.administration.createPrice(offerId, {
        amount: Number(priceAmount),
        currency: priceCurrency.trim().toUpperCase(),
        durationDays: Number(priceDuration),
      }),
      text("New price version created; previous matching price was deactivated.", "Nova verzija cijene je stvorena; prethodna odgovarajuća cijena je deaktivirana."),
    ).then((succeeded) => { if (succeeded) setPriceAmount(""); });
  };

  const grantSubscription = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!grantPriceId || !selectedTarget) return;
    void runMutation(
      () => api.administration.grantSubscription({ priceId: grantPriceId, targetId: selectedTarget.id }),
      text("Subscription granted.", "Pretplata je aktivirana."),
    ).then((succeeded) => {
      if (!succeeded) return;
      setSelectedTarget(null);
      setTargetQuery("");
      setGrantPriceId("");
    });
  };

  const changeOfferActive = (offer: AdminSubscriptionOffer) => {
    void runMutation(
      () => api.administration.updateOffer(offer.id, { active: !offer.active }),
      offer.active ? text("Offer deactivated.", "Ponuda je deaktivirana.") : text("Offer activated.", "Ponuda je aktivirana."),
    );
  };

  const saveCapability = (event: FormEvent<HTMLFormElement>, offer: AdminSubscriptionOffer) => {
    event.preventDefault();
    const draft = capabilityDrafts[offer.id] ?? { enabled: false, dailyLimit: "", weeklyLimit: "", monthlyLimit: "" };
    const limit = (value: string) => value.trim() === "" ? null : Number(value);
    void runMutation(
      () => api.administration.updateOfferCapability(offer.id, {
        action: "BILL_IMAGE_PARSE",
        enabled: draft.enabled,
        dailyLimit: limit(draft.dailyLimit),
        weeklyLimit: limit(draft.weeklyLimit),
        monthlyLimit: limit(draft.monthlyLimit),
      }),
      text("Receipt scanning capability saved.", "Mogućnost skeniranja računa je spremljena."),
    );
  };

  const updateCapabilityDraft = (offerId: string, patch: Partial<CapabilityDraft>) => {
    const emptyDraft = { enabled: false, dailyLimit: "", weeklyLimit: "", monthlyLimit: "" };
    setCapabilityDrafts((current) => ({
      ...current,
      [offerId]: { ...(current[offerId] ?? emptyDraft), ...patch },
    }));
  };

  const togglePriceForm = (offerId: string) => {
    setPriceOfferId((current) => current === offerId ? "" : offerId);
    setPriceAmount("");
    setPriceCurrency("EUR");
    setPriceDuration("30");
  };

  const formatDate = (value: string) => new Date(value).toLocaleDateString(language);
  const scopeLabel = (scope: AdminSubscriptionScope) => scope === "USER" ? text("Account", "Račun") : text("Group", "Grupa");
  const activePriceLabel = (price: AdminSubscriptionPrice) =>
    `${Number(price.amount).toFixed(2)} ${price.currency} · ${price.durationDays} ${text("days", "dana")}`;

  return (
    <main className="page wide administrationPage">
      <header className="administrationHeader">
        <div>
          <p className="zMuted">{text("Protected administration", "Zaštićena administracija")}</p>
          <h1 className="zH1">{text("Subscriptions", "Pretplate")}</h1>
          <p className="zMuted">{text("Manage offer prices and manually grant or revoke account/group access. Payments are not connected.", "Upravljajte cijenama ponuda i ručno aktivirajte ili opozovite pristup računu/grupi. Plaćanja nisu povezana.")}</p>
        </div>
        <button type="button" className="secondaryButton" onClick={() => void refresh()} disabled={loading || saving}>{text("Refresh", "Osvježi")}</button>
      </header>

      {error && <div className="toastError" role="alert">{error}</div>}
      {notice && <p className="administrationNotice" role="status">{notice}</p>}

      <section className="card administrationCard">
        <h2>{text("Create offer", "Stvori ponudu")}</h2>
        <form className="administrationForm" onSubmit={createOffer}>
          <label>{text("Offer key", "Ključ ponude")}<input required minLength={2} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={offerKey} onChange={(event) => setOfferKey(event.target.value)} placeholder="account-premium" /></label>
          <label>{text("Name", "Naziv")}<input required maxLength={120} value={offerName} onChange={(event) => setOfferName(event.target.value)} /></label>
          <label>{text("Applies to", "Vrijedi za")}<select value={offerScope} onChange={(event) => setOfferScope(event.target.value as AdminSubscriptionScope)}><option value="USER">{text("One account", "Jedan račun")}</option><option value="GROUP">{text("One group (all members)", "Jednu grupu (sve članove)")}</option></select></label>
          <label className="administrationWideField">{text("Description (optional)", "Opis (neobavezno)")}<textarea maxLength={500} value={offerDescription} onChange={(event) => setOfferDescription(event.target.value)} /></label>
          <button type="submit" className="primaryButton" disabled={saving}>{text("Create offer", "Stvori ponudu")}</button>
        </form>
      </section>

      <section className="card administrationCard">
        <h2>{text("Offers and price versions", "Ponude i verzije cijena")}</h2>
        {!offers.length && <p className="zMuted">{text("No offers yet.", "Još nema ponuda.")}</p>}
        <div className="administrationOfferList">
          {offers.map((offer) => (
            <article className="administrationOffer" key={offer.id}>
              <div className="administrationOfferHeading">
                <div><h3>{offer.name}</h3><p className="zMuted">{offer.key} · {scopeLabel(offer.scope)} · {offer.active ? text("Active", "Aktivna") : text("Inactive", "Neaktivna")}</p>{offer.description && <p>{offer.description}</p>}</div>
                <div className="administrationOfferActions">
                  {offer.active && <button type="button" className="secondaryButton" onClick={() => togglePriceForm(offer.id)} disabled={saving}>{priceOfferId === offer.id ? text("Cancel price", "Odustani") : text("Add price", "Dodaj cijenu")}</button>}
                  <button type="button" className="secondaryButton" onClick={() => changeOfferActive(offer)} disabled={saving}>{offer.active ? text("Deactivate", "Deaktiviraj") : text("Activate", "Aktiviraj")}</button>
                </div>
              </div>
              <ul className="administrationPriceList">
                {offer.prices.map((price) => <li key={price.id}><span>{activePriceLabel(price)}{price.active ? "" : ` · ${text("inactive", "neaktivna")}`}</span><small>{formatDate(price.createdAt)}</small></li>)}
                {!offer.prices.length && <li className="zMuted">{text("No prices configured.", "Cijene nisu postavljene.")}</li>}
              </ul>
              <form className="administrationInlineForm" onSubmit={(event) => saveCapability(event, offer)}>
                <label className="administrationWideField">
                  <span>{text("Allow AI receipt scanning and image upload", "Dopusti AI prepoznavanje i prijenos slike računa")}</span>
                  <input
                    type="checkbox"
                    checked={capabilityDrafts[offer.id]?.enabled ?? false}
                    onChange={(event) => updateCapabilityDraft(offer.id, { enabled: event.target.checked })}
                  />
                </label>
                <label>{text("Daily limit (blank = unlimited)", "Dnevno ograničenje (prazno = neograničeno)")}<input type="number" min="0" step="1" value={capabilityDrafts[offer.id]?.dailyLimit ?? ""} onChange={(event) => updateCapabilityDraft(offer.id, { dailyLimit: event.target.value })} /></label>
                <label>{text("Weekly limit (blank = unlimited)", "Tjedno ograničenje (prazno = neograničeno)")}<input type="number" min="0" step="1" value={capabilityDrafts[offer.id]?.weeklyLimit ?? ""} onChange={(event) => updateCapabilityDraft(offer.id, { weeklyLimit: event.target.value })} /></label>
                <label>{text("Monthly limit (blank = unlimited)", "Mjesečno ograničenje (prazno = neograničeno)")}<input type="number" min="0" step="1" value={capabilityDrafts[offer.id]?.monthlyLimit ?? ""} onChange={(event) => updateCapabilityDraft(offer.id, { monthlyLimit: event.target.value })} /></label>
                <button type="submit" className="primaryButton" disabled={saving}>{text("Save capability", "Spremi mogućnost")}</button>
              </form>
              {offer.active && priceOfferId === offer.id && <form className="administrationInlineForm" onSubmit={(event) => createPrice(event, offer.id)}>
                <label>{text("Price", "Cijena")}<input required type="number" min="0" step="0.01" value={priceAmount} onChange={(event) => setPriceAmount(event.target.value)} /></label>
                <label>{text("Currency", "Valuta")}<input required maxLength={3} pattern="[A-Za-z]{3}" value={priceCurrency} onChange={(event) => setPriceCurrency(event.target.value)} /></label>
                <label>{text("Duration (days)", "Trajanje (dana)")}<input required type="number" min="1" max="36500" step="1" value={priceDuration} onChange={(event) => setPriceDuration(event.target.value)} /></label>
                <button type="submit" className="primaryButton" disabled={saving}>{text("Add price version", "Dodaj verziju cijene")}</button>
              </form>}
            </article>
          ))}
        </div>
      </section>

      <section className="card administrationCard">
        <h2>{text("Grant subscription", "Aktiviraj pretplatu")}</h2>
        <form className="administrationForm" onSubmit={grantSubscription}>
          <label className="administrationWideField">{text("Active offer and term", "Aktivna ponuda i trajanje")}
            <select required value={grantPriceId} onChange={(event) => { setGrantPriceId(event.target.value); setTargetQuery(""); setSelectedTarget(null); }}>
              <option value="">{text("Choose a priced offer", "Odaberite ponudu s cijenom")}</option>
              {activeOffers.map((offer) => offer.prices.filter((price) => price.active).map((price) => <option value={price.id} key={price.id}>{offer.name} · {scopeLabel(offer.scope)} · {activePriceLabel(price)}</option>))}
            </select>
          </label>
          {selectedGrantPrice && <label className="administrationWideField">{selectedOffer?.scope === "GROUP" ? text("Find group by name or slug", "Pronađi grupu po nazivu ili oznaci") : text("Find account by username or email", "Pronađi račun po korisničkom imenu ili e-pošti")}
            <input value={selectedTarget?.label ?? targetQuery} onChange={(event) => { setSelectedTarget(null); setTargetQuery(event.target.value); }} minLength={2} placeholder={selectedOffer?.scope === "GROUP" ? "Group name…" : "username or email…"} />
          </label>}
          {targets.length > 0 && <div className="administrationTargets">{targets.map((target) => <button type="button" key={target.id} onClick={() => { setSelectedTarget(target); setTargetQuery(""); setTargets([]); }}><b>{target.label}</b><small>{target.detail}</small></button>)}</div>}
          {selectedTarget && <p className="administrationSelectedTarget">{text("Selected", "Odabrano")}: {selectedTarget.label} · {selectedTarget.detail}</p>}
          <button type="submit" className="primaryButton" disabled={saving || !selectedGrantPrice || !selectedTarget}>{text("Grant for the listed term", "Aktiviraj za navedeno razdoblje")}</button>
        </form>
      </section>

      <section className="card administrationCard">
        <h2>{text("Subscriptions", "Aktivne pretplate")}</h2>
        <div className="administrationTableWrap"><table className="administrationTable">
          <thead><tr><th>{text("Offer", "Ponuda")}</th><th>{text("Target", "Korisnik/grupa")}</th><th>{text("Term", "Razdoblje")}</th><th>{text("Status", "Status")}</th><th>{text("Image scans (total)", "Skeniranja slika (ukupno)")}</th><th /></tr></thead>
          <tbody>{subscriptions.map((subscription) => {
            const expired = Date.parse(subscription.expiresAt) <= Date.now();
            const isActive = subscription.status === "ACTIVE" && !expired;
            return <tr key={subscription.id}>
              <td>{subscription.price.offer.name}<small>{activePriceLabel(subscription.price)}</small></td>
              <td>{subscription.user ? `${subscription.user.username} · ${subscription.user.email ?? ""}` : `${subscription.group?.name ?? ""} · ${subscription.group?.slug ?? ""}`}</td>
              <td>{formatDate(subscription.startsAt)} – {formatDate(subscription.expiresAt)}</td>
              <td>{isActive ? text("Active", "Aktivna") : subscription.status === "REVOKED" ? text("Revoked", "Opozvana") : text("Expired", "Istekla")}</td>
              <td>{subscription.actionCounters.filter((counter) => counter.action === "BILL_IMAGE_PARSE").reduce((total, counter) => total + counter.totalRequests, 0)}</td>
              <td>{isActive && <button type="button" className="dangerButton" disabled={saving} onClick={() => void runMutation(() => api.administration.revokeSubscription(subscription.id), text("Subscription revoked.", "Pretplata je opozvana."))}>{text("Revoke", "Opozovi")}</button>}</td>
            </tr>;
          })}</tbody>
        </table></div>
      </section>

      <section className="card administrationCard">
        <h2>{text("Audit log", "Dnevnik promjena")}</h2>
        <div className="administrationTableWrap"><table className="administrationTable">
          <thead><tr><th>{text("When", "Vrijeme")}</th><th>{text("Action", "Radnja")}</th><th>{text("Offer / price", "Ponuda / cijena")}</th><th>{text("Admin", "Administrator")}</th><th>{text("Details", "Detalji")}</th></tr></thead>
          <tbody>{audit.map((entry) => <tr key={entry.id}>
            <td>{new Date(entry.createdAt).toLocaleString(language)}</td>
            <td>{entry.action}</td>
            <td>{entry.offer?.name ?? "—"}{entry.price ? <small>{Number(entry.price.amount).toFixed(2)} {entry.price.currency} · {entry.price.durationDays} {text("days", "dana")}</small> : null}</td>
            <td>{entry.actor?.username ?? "—"}</td>
            <td className="administrationAuditDetails">{JSON.stringify(entry.details ?? {})}</td>
          </tr>)}</tbody>
        </table></div>
      </section>
      {loading && <div className="administrationLoading">{text("Loading administration data…", "Učitavanje administracijskih podataka…")}</div>}
    </main>
  );
}
