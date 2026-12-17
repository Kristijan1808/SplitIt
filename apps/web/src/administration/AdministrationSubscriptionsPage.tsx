import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  api,
  type AdminGroupRecord,
  type AdminSubscription,
  type AdminSubscriptionCapability,
  type AdminSubscriptionOffer,
  type AdminSubscriptionScope,
  type AdminUserRecord,
  type SubscriptionActionMetadata,
  type SubscriptionActionName,
} from "../api";
import { useLanguage } from "../i18n";

type OfferForm = {
  key: string;
  name: string;
  description: string;
  scope: AdminSubscriptionScope;
  amount: string;
  currency: string;
  durationDays: string;
};
type LimitInputs = { daily: string; weekly: string; monthly: string };
type GrantTarget = { id: string; label: string };

const initialOfferForm: OfferForm = {
  key: "",
  name: "",
  description: "",
  scope: "USER",
  amount: "",
  currency: "EUR",
  durationDays: "30",
};
const emptyLimits = (): LimitInputs => ({ daily: "", weekly: "", monthly: "" });

export function AdministrationSubscriptionsPage() {
  const { language, translateKey } = useLanguage();
  const text = (english: string, croatian: string) => language === "hr" ? croatian : english;
  const [offers, setOffers] = useState<AdminSubscriptionOffer[]>([]);
  const [actions, setActions] = useState<SubscriptionActionMetadata[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminSubscription[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [offerForm, setOfferForm] = useState<OfferForm>(initialOfferForm);
  const [selectedActions, setSelectedActions] = useState<SubscriptionActionName[]>([]);
  const [actionLimits, setActionLimits] = useState<Record<SubscriptionActionName, LimitInputs>>({
    BILL_IMAGE_PARSE: emptyLimits(),
  });
  const [creatingOffer, setCreatingOffer] = useState(false);
  const [selectedPriceId, setSelectedPriceId] = useState("");
  const [targetSearch, setTargetSearch] = useState("");
  const [targets, setTargets] = useState<GrantTarget[]>([]);
  const [selectedTargetId, setSelectedTargetId] = useState("");
  const [searchingTargets, setSearchingTargets] = useState(false);
  const [granting, setGranting] = useState(false);
  const [revokingId, setRevokingId] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      api.administration.listOffers(),
      api.administration.listActions(),
      api.administration.listSubscriptions(),
    ]).then(([offerResult, actionResult, subscriptionResult]) => {
      if (!active) return;
      setOffers(offerResult.offers);
      setActions(actionResult.actions);
      setSubscriptions(subscriptionResult.subscriptions);
      setNextCursor(subscriptionResult.nextCursor);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : text("Could not load subscription data.", "Nije moguće učitati podatke o pretplatama."));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const grantablePrices = useMemo(
    () => offers.flatMap((offer) => offer.active
      ? offer.prices.filter((price) => price.active).map((price) => ({ offer, price }))
      : []),
    [offers],
  );
  const selectedOfferPrice = grantablePrices.find(({ price }) => price.id === selectedPriceId);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setError("");
    try {
      const result = await api.administration.listSubscriptions({ cursor: nextCursor });
      setSubscriptions((current) => [...current, ...result.subscriptions]);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text("Could not load subscriptions.", "Nije moguće učitati pretplate."));
    } finally {
      setLoadingMore(false);
    }
  };

  const createOffer = async (event: FormEvent) => {
    event.preventDefault();
    setCreatingOffer(true);
    setError("");
    const toLimit = (value: string) => value.trim() ? Number(value) : null;
    const capabilities: AdminSubscriptionCapability[] = selectedActions.map((action) => ({
      action,
      dailyLimit: toLimit(actionLimits[action].daily),
      weeklyLimit: toLimit(actionLimits[action].weekly),
      monthlyLimit: toLimit(actionLimits[action].monthly),
    }));
    try {
      const result = await api.administration.createOffer({
        key: offerForm.key.trim(),
        name: offerForm.name.trim(),
        description: offerForm.description.trim() || null,
        scope: offerForm.scope,
        price: {
          amount: Number(offerForm.amount),
          currency: offerForm.currency.trim().toUpperCase(),
          durationDays: Number(offerForm.durationDays),
        },
        capabilities,
      });
      setOffers((current) => [result.offer, ...current]);
      setOfferForm(initialOfferForm);
      setSelectedActions([]);
      setActionLimits({ BILL_IMAGE_PARSE: emptyLimits() });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text("Could not create offer.", "Nije moguće stvoriti ponudu."));
    } finally {
      setCreatingOffer(false);
    }
  };

  const searchTargets = async () => {
    if (!selectedOfferPrice) return;
    setSearchingTargets(true);
    setError("");
    setTargets([]);
    setSelectedTargetId("");
    try {
      if (selectedOfferPrice.offer.scope === "USER") {
        const result = await api.administration.listUsers({ q: targetSearch.trim() });
        setTargets(result.users.map((user: AdminUserRecord) => ({
          id: user.id,
          label: user.email ? `${user.username} · ${user.email}` : user.username,
        })));
      } else {
        const result = await api.administration.listGroups({ q: targetSearch.trim() });
        setTargets(result.groups.map((group: AdminGroupRecord) => ({
          id: group.id,
          label: `${group.name} · ${group.slug}`,
        })));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text("Could not search targets.", "Nije moguće pretražiti korisnike ili grupe."));
    } finally {
      setSearchingTargets(false);
    }
  };

  const grantSubscription = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedPriceId || !selectedTargetId) return;
    setGranting(true);
    setError("");
    try {
      await api.administration.grantSubscription({ priceId: selectedPriceId, targetId: selectedTargetId });
      const result = await api.administration.listSubscriptions();
      setSubscriptions(result.subscriptions);
      setNextCursor(result.nextCursor);
      setSelectedTargetId("");
      setTargets([]);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text("Could not grant subscription.", "Nije moguće dodijeliti pretplatu."));
    } finally {
      setGranting(false);
    }
  };

  const revokeSubscription = async (subscriptionId: string) => {
    setRevokingId(subscriptionId);
    setError("");
    try {
      await api.administration.revokeSubscription(subscriptionId);
      const result = await api.administration.listSubscriptions();
      setSubscriptions(result.subscriptions);
      setNextCursor(result.nextCursor);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : text("Could not revoke subscription.", "Nije moguće opozvati pretplatu."));
    } finally {
      setRevokingId("");
    }
  };

  const dateLocale = language === "hr" ? "hr-HR" : "en-US";
  const showLimit = (value: number | null) => value === null ? text("Unlimited", "Neograničeno") : value;
  const subscriptionState = (subscription: AdminSubscription) => {
    if (subscription.status === "REVOKED") return "REVOKED";
    const now = Date.now();
    if (new Date(subscription.startsAt).getTime() > now) return "SCHEDULED";
    if (new Date(subscription.expiresAt).getTime() <= now) return "EXPIRED";
    return "ACTIVE";
  };
  const stateLabel = (state: string) => ({
    ACTIVE: text("Active", "Aktivna"),
    REVOKED: text("Revoked", "Opozvana"),
    EXPIRED: text("Expired", "Istekla"),
    SCHEDULED: text("Scheduled", "Zakazana"),
  })[state] ?? state;
  const updateLimit = (action: SubscriptionActionName, field: keyof LimitInputs, value: string) => {
    setActionLimits((current) => ({
      ...current,
      [action]: { ...current[action], [field]: value },
    }));
  };

  return (
    <div className="administrationContent">
      {error && <p className="toastError" role="alert">{error}</p>}

      <section className="administrationCard">
        <div className="administrationSectionHeading">
          <div>
            <h2>{text("Create subscription offer", "Stvori ponudu pretplate")}</h2>
            <p className="zMuted">{text("Offers are immutable after creation. Store translation keys in the name and description fields.", "Ponude se nakon stvaranja ne mogu mijenjati. U naziv i opis spremi prijevodne ključeve.")}</p>
          </div>
        </div>
        <form className="administrationOfferForm" onSubmit={(event) => void createOffer(event)}>
          <label>
            <span>{text("Offer key", "Ključ ponude")}</span>
            <input required minLength={2} maxLength={60} pattern="[a-z0-9]+(-[a-z0-9]+)*" value={offerForm.key} onChange={(event) => setOfferForm((current) => ({ ...current, key: event.target.value }))} />
          </label>
          <label>
            <span>{text("Name translation key", "Prijevodni ključ naziva")}</span>
            <input required maxLength={120} value={offerForm.name} onChange={(event) => setOfferForm((current) => ({ ...current, name: event.target.value }))} />
          </label>
          <label>
            <span>{text("Description translation key", "Prijevodni ključ opisa")}</span>
            <input maxLength={120} value={offerForm.description} onChange={(event) => setOfferForm((current) => ({ ...current, description: event.target.value }))} />
          </label>
          <div className="administrationFormGrid">
            <label>
              <span>{text("Applies to", "Vrsta pretplate")}</span>
              <select value={offerForm.scope} onChange={(event) => setOfferForm((current) => ({ ...current, scope: event.target.value as AdminSubscriptionScope }))}>
                <option value="USER">{text("User", "Korisnik")}</option>
                <option value="GROUP">{text("Group", "Grupa")}</option>
              </select>
            </label>
            <label>
              <span>{text("Price amount", "Iznos cijene")}</span>
              <input required type="number" min="0" max="1000000000" step="0.01" value={offerForm.amount} onChange={(event) => setOfferForm((current) => ({ ...current, amount: event.target.value }))} />
            </label>
            <label>
              <span>{text("Currency", "Valuta")}</span>
              <input required minLength={3} maxLength={3} pattern="[A-Za-z]{3}" value={offerForm.currency} onChange={(event) => setOfferForm((current) => ({ ...current, currency: event.target.value }))} />
            </label>
            <label>
              <span>{text("Duration in days", "Trajanje u danima")}</span>
              <input required type="number" min="1" max="36500" step="1" value={offerForm.durationDays} onChange={(event) => setOfferForm((current) => ({ ...current, durationDays: event.target.value }))} />
            </label>
          </div>
          <fieldset className="administrationActionChoices">
            <legend>{text("Included actions and limits", "Uključene akcije i ograničenja")}</legend>
            {actions.map((action) => {
              const checked = selectedActions.includes(action.action);
              return <div className="administrationActionChoice" key={action.action}>
                <label className="administrationCheckboxLabel">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => setSelectedActions((current) => event.target.checked
                      ? [...current, action.action]
                      : current.filter((entry) => entry !== action.action))}
                  />
                  <span><strong>{translateKey(action.nameKey)}</strong><small>{translateKey(action.descriptionKey)}</small></span>
                </label>
                {checked && <div className="administrationFormGrid administrationLimitGrid">
                  {(["daily", "weekly", "monthly"] as const).map((period) => <label key={period}>
                    <span>{text(period[0].toUpperCase() + period.slice(1), ({ daily: "Dnevno", weekly: "Tjedno", monthly: "Mjesečno" })[period])}</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder={text("Unlimited", "Neograničeno")}
                      value={actionLimits[action.action][period]}
                      onChange={(event) => updateLimit(action.action, period, event.target.value)}
                    />
                  </label>)}
                </div>}
              </div>;
            })}
            {!actions.length && <p className="zMuted">{text("No supported actions are registered.", "Nema registriranih akcija.")}</p>}
          </fieldset>
          <button type="submit" className="secondaryButton" disabled={creatingOffer || loading}>
            {creatingOffer ? text("Creating…", "Stvaranje…") : text("Create offer", "Stvori ponudu")}
          </button>
        </form>
      </section>

      <section className="administrationCard">
        <div className="administrationSectionHeading">
          <div>
            <h2>{text("Subscription offers", "Ponude pretplate")}</h2>
            <p className="zMuted">{text("Published offers, prices, and capabilities. Existing offers cannot be edited.", "Objavljene ponude, cijene i mogućnosti. Postojeće ponude nije moguće uređivati.")}</p>
          </div>
        </div>
        <div className="administrationOfferList">
          {offers.map((offer) => <article className="administrationOffer" key={offer.id}>
            <div className="administrationOfferHeading">
              <div>
                <h3>{translateKey(offer.name)}</h3>
                <p className="zMuted">{offer.key} · {offer.scope}</p>
                {offer.description && <p>{translateKey(offer.description)}</p>}
              </div>
              <span className={`administrationBadge${offer.active ? " isActive" : ""}`}>{offer.active ? text("Active", "Aktivna") : text("Inactive", "Neaktivna")}</span>
            </div>
            <h4>{text("Prices", "Cijene")}</h4>
            {offer.prices.length
              ? <ul className="administrationPriceList">{offer.prices.map((price) => <li key={price.id}>
                <span>{price.amount} {price.currency} · {price.durationDays} {text(price.durationDays === 1 ? "day" : "days", price.durationDays === 1 ? "dan" : "dana")}</span>
                <span className={`administrationBadge${price.active ? " isActive" : ""}`}>{price.active ? text("Active", "Aktivna") : text("Inactive", "Neaktivna")}</span>
              </li>)}</ul>
              : <p className="zMuted">{text("No prices configured.", "Nema definiranih cijena.")}</p>}
            <h4>{text("Capabilities", "Mogućnosti")}</h4>
            {offer.capabilities.length
              ? <ul className="administrationCapabilityList">{offer.capabilities.map((capability) => {
                const action = actions.find((entry) => entry.action === capability.action);
                return <li key={capability.action}>
                  <strong>{action ? translateKey(action.nameKey) : capability.action}</strong>
                  <span>{text("Daily", "Dnevno")}: {showLimit(capability.dailyLimit)} · {text("Weekly", "Tjedno")}: {showLimit(capability.weeklyLimit)} · {text("Monthly", "Mjesečno")}: {showLimit(capability.monthlyLimit)}</span>
                </li>;
              })}</ul>
              : <p className="zMuted">{text("No enabled premium actions.", "Nema uključenih premium akcija.")}</p>}
          </article>)}
          {!loading && offers.length === 0 && <p className="zMuted">{text("No offers found.", "Nema pronađenih ponuda.")}</p>}
        </div>
      </section>

      <section className="administrationCard">
        <div className="administrationSectionHeading">
          <div>
            <h2>{text("Grant subscription", "Dodijeli pretplatu")}</h2>
            <p className="zMuted">{text("Manually grant an active offer to a user or group. Checkout is not enabled.", "Ručno dodijeli aktivnu ponudu korisniku ili grupi. Kupnja još nije omogućena.")}</p>
          </div>
        </div>
        <form className="administrationOfferForm" onSubmit={(event) => void grantSubscription(event)}>
          <label>
            <span>{text("Offer and price", "Ponuda i cijena")}</span>
            <select required value={selectedPriceId} onChange={(event) => {
              setSelectedPriceId(event.target.value);
              setTargets([]);
              setSelectedTargetId("");
            }}>
              <option value="">{text("Select an active offer", "Odaberi aktivnu ponudu")}</option>
              {grantablePrices.map(({ offer, price }) => <option key={price.id} value={price.id}>
                {translateKey(offer.name)} · {offer.scope} · {price.amount} {price.currency} / {price.durationDays} {text("days", "dana")}
              </option>)}
            </select>
          </label>
          <div className="administrationTargetSearch">
            <label>
              <span>{selectedOfferPrice?.offer.scope === "GROUP" ? text("Search group name or slug", "Pretraži naziv ili oznaku grupe") : text("Search username or email", "Pretraži korisničko ime ili e-poštu")}</span>
              <input value={targetSearch} onChange={(event) => setTargetSearch(event.target.value)} />
            </label>
            <button type="button" className="secondaryButton" onClick={() => void searchTargets()} disabled={!selectedOfferPrice || searchingTargets}>
              {searchingTargets ? text("Searching…", "Pretraživanje…") : text("Search", "Pretraži")}
            </button>
          </div>
          {targets.length > 0 && <label>
            <span>{text("Target", "Primatelj")}</span>
            <select required value={selectedTargetId} onChange={(event) => setSelectedTargetId(event.target.value)}>
              <option value="">{text("Select a target", "Odaberi primatelja")}</option>
              {targets.map((target) => <option key={target.id} value={target.id}>{target.label}</option>)}
            </select>
          </label>}
          <button type="submit" className="secondaryButton" disabled={granting || !selectedPriceId || !selectedTargetId}>
            {granting ? text("Granting…", "Dodjeljivanje…") : text("Grant subscription", "Dodijeli pretplatu")}
          </button>
        </form>
      </section>

      <section className="administrationCard">
        <div className="administrationSectionHeading">
          <div>
            <h2>{text("Subscriptions", "Pretplate")}</h2>
            <p className="zMuted">{text("Review records and revoke grants. Expiration is calculated from the dates.", "Pregled zapisa i opoziv pretplata. Istek se računa prema datumima.")}</p>
          </div>
        </div>
        <div className="administrationTableWrap">
          <table className="administrationTable">
            <thead><tr>
              <th>{text("Offer", "Ponuda")}</th>
              <th>{text("Subscriber", "Pretplatnik")}</th>
              <th>{text("Status", "Status")}</th>
              <th>{text("Starts", "Početak")}</th>
              <th>{text("Expires", "Istječe")}</th>
              <th>{text("Usage", "Korištenje")}</th>
              <th>{text("Actions", "Radnje")}</th>
            </tr></thead>
            <tbody>
              {subscriptions.map((subscription) => {
                const state = subscriptionState(subscription);
                const subscriber = subscription.user?.username ?? subscription.group?.name ?? "—";
                return <tr key={subscription.id}>
                  <td>{translateKey(subscription.price.offer.name)}<small>{subscription.price.amount} {subscription.price.currency} · {subscription.price.durationDays} {text("days", "dana")}</small></td>
                  <td>{subscriber}<small>{subscription.user ? subscription.user.email : subscription.group?.slug}</small></td>
                  <td><span className={`administrationBadge${state === "ACTIVE" ? " isActive" : ""}`}>{stateLabel(state)}</span></td>
                  <td>{new Date(subscription.startsAt).toLocaleDateString(dateLocale)}</td>
                  <td>{new Date(subscription.expiresAt).toLocaleDateString(dateLocale)}</td>
                  <td>{subscription.actionCounters.length
                    ? subscription.actionCounters.map((counter) => `${counter.action}: ${counter.totalRequests}`).join(", ")
                    : "—"}</td>
                  <td>{subscription.status === "ACTIVE" && <button
                    type="button"
                    className="secondaryButton"
                    onClick={() => void revokeSubscription(subscription.id)}
                    disabled={revokingId === subscription.id}
                  >{revokingId === subscription.id ? text("Revoking…", "Opozivanje…") : text("Revoke", "Opozovi")}</button>}</td>
                </tr>;
              })}
              {!loading && subscriptions.length === 0 && <tr><td colSpan={7}>{text("No subscriptions found.", "Nema pronađenih pretplata.")}</td></tr>}
            </tbody>
          </table>
        </div>
        {loading && <p className="administrationLoadingText">{text("Loading…", "Učitavanje…")}</p>}
        {nextCursor && <button type="button" className="secondaryButton administrationLoadMore" onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore ? text("Loading…", "Učitavanje…") : text("Load more", "Učitaj još")}</button>}
      </section>
    </div>
  );
}
