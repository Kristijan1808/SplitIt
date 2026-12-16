import { useEffect, useState } from "react";
import { api, type AdminSubscription, type AdminSubscriptionOffer } from "../api";
import { useLanguage } from "../i18n";

export function AdministrationSubscriptionsPage() {
  const { language } = useLanguage();
  const text = (english: string, croatian: string) => language === "hr" ? croatian : english;
  const [offers, setOffers] = useState<AdminSubscriptionOffer[]>([]);
  const [subscriptions, setSubscriptions] = useState<AdminSubscription[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void Promise.all([
      api.administration.listOffers(),
      api.administration.listSubscriptions(),
    ]).then(([offerResult, subscriptionResult]) => {
      if (!active) return;
      setOffers(offerResult.offers);
      setSubscriptions(subscriptionResult.subscriptions);
      setNextCursor(subscriptionResult.nextCursor);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : text("Could not load subscription data.", "Nije moguće učitati podatke o pretplatama."));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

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

  const showLimit = (value: number | null) => value === null ? text("Unlimited", "Neograničeno") : value;
  const dateLocale = language === "hr" ? "hr-HR" : "en-US";
  const targetName = (subscription: AdminSubscription) =>
    subscription.user?.username ?? subscription.group?.name ?? "—";

  return (
    <div className="administrationContent">
      {error && <p className="toastError" role="alert">{error}</p>}
      <section className="administrationCard">
        <div className="administrationSectionHeading">
          <div>
            <h2>{text("Subscription offers", "Ponude pretplate")}</h2>
            <p className="zMuted">{text("Current offers, versioned prices, and enabled action limits.", "Trenutne ponude, verzije cijena i omogućena ograničenja.")}</p>
          </div>
        </div>
        <div className="administrationOfferList">
          {offers.map((offer) => <article className="administrationOffer" key={offer.id}>
            <div className="administrationOfferHeading">
              <div>
                <h3>{offer.name}</h3>
                <p className="zMuted">{offer.key} · {offer.scope}</p>
                {offer.description && <p>{offer.description}</p>}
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
              ? <ul className="administrationCapabilityList">{offer.capabilities.map((capability) => <li key={capability.action}>
                <strong>{capability.action}</strong>
                <span>{text("Daily", "Dnevno")}: {showLimit(capability.dailyLimit)} · {text("Weekly", "Tjedno")}: {showLimit(capability.weeklyLimit)} · {text("Monthly", "Mjesečno")}: {showLimit(capability.monthlyLimit)}</span>
              </li>)}</ul>
              : <p className="zMuted">{text("No enabled premium actions.", "Nema omogućenih premium radnji.")}</p>}
          </article>)}
          {!loading && offers.length === 0 && <p className="zMuted">{text("No offers found.", "Nema pronađenih ponuda.")}</p>}
        </div>
      </section>

      <section className="administrationCard">
        <div className="administrationSectionHeading">
          <div>
            <h2>{text("Subscriptions", "Pretplate")}</h2>
            <p className="zMuted">{text("Read-only account and group subscription records.", "Pregled zapisa pretplata računa i grupa.")}</p>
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
            </tr></thead>
            <tbody>
              {subscriptions.map((subscription) => <tr key={subscription.id}>
                <td>{subscription.price.offer.name}<small>{subscription.price.amount} {subscription.price.currency} · {subscription.price.durationDays} {text("days", "dana")}</small></td>
                <td>{targetName(subscription)}<small>{subscription.user ? subscription.user.email : subscription.group?.slug}</small></td>
                <td><span className={`administrationBadge${subscription.status === "ACTIVE" ? " isActive" : ""}`}>{subscription.status}</span></td>
                <td>{new Date(subscription.startsAt).toLocaleDateString(dateLocale)}</td>
                <td>{new Date(subscription.expiresAt).toLocaleDateString(dateLocale)}</td>
                <td>{subscription.actionCounters.length
                  ? subscription.actionCounters.map((counter) => `${counter.action}: ${counter.totalRequests}`).join(", ")
                  : "—"}</td>
              </tr>)}
              {!loading && subscriptions.length === 0 && <tr><td colSpan={6}>{text("No subscriptions found.", "Nema pronađenih pretplata.")}</td></tr>}
            </tbody>
          </table>
        </div>
        {loading && <p className="administrationLoadingText">{text("Loading…", "Učitavanje…")}</p>}
        {nextCursor && <button type="button" className="secondaryButton administrationLoadMore" onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore ? text("Loading…", "Učitavanje…") : text("Load more", "Učitaj još")}</button>}
      </section>
    </div>
  );
}
