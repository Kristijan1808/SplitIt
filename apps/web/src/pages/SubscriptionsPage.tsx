import { Check, Sparkles, Users, UserRound } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, type SubscriptionActionMetadata, type SubscriptionCatalogOffer } from "../api";
import { useLanguage } from "../i18n";

export function SubscriptionsPage() {
  const { language, t, translateKey, locale } = useLanguage();
  const [offers, setOffers] = useState<SubscriptionCatalogOffer[]>([]);
  const [actions, setActions] = useState<SubscriptionActionMetadata[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void api.subscriptionCatalog().then((result) => {
      if (!active) return;
      setOffers(result.offers);
      setActions(result.actions);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : t("subscriptionCatalogError"));
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [language]);

  const actionLabels = useMemo(() => new Map(actions.map((action) => [action.action, action])), [actions]);
  const offersByScope = (scope: "USER" | "GROUP") => offers.filter((offer) => offer.scope === scope);
  const limitText = (limit: number | null) => limit === null ? t("subscriptionUnlimited") : limit.toLocaleString(locale);
  const formatPrice = (amount: string | number, currency: string) =>
    `${new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(amount))} ${currency}`;

  const renderOffers = (scope: "USER" | "GROUP") => {
    const scopedOffers = offersByScope(scope);
    if (!scopedOffers.length) return <p className="zMuted">{t("subscriptionCatalogEmpty")}</p>;

    return <div className="subscriptionPlans">
      {scopedOffers.map((offer) => (
        <article className="subscriptionPlan card" key={offer.id}>
          <div className="subscriptionPlanHeading">
            <h3>{translateKey(offer.name)}</h3>
            <span className="subscriptionPlanIcon" aria-hidden="true"><Sparkles size={19} /></span>
          </div>
          {offer.description && <p className="muted subscriptionPlanDescription">{translateKey(offer.description)}</p>}
          <ul className="subscriptionFeatureList">
            {offer.prices.map((price) => (
              <li key={price.id}>
                <Check size={17} aria-hidden="true" />
                <span>
                  <strong>{formatPrice(price.amount, price.currency)}</strong>
                  {" · "}
                  {t("subscriptionPriceDuration").replace("{days}", price.durationDays.toLocaleString(locale))}
                </span>
              </li>
            ))}
          </ul>
          {offer.capabilities.length > 0 && <>
            <h4>{t("subscriptionIncludedActions")}</h4>
            <ul className="subscriptionFeatureList">
              {offer.capabilities.map((capability) => {
                const action = actionLabels.get(capability.action);
                return <li key={capability.action}>
                  <Check size={17} aria-hidden="true" />
                  <span>
                    <strong>{action ? translateKey(action.nameKey) : capability.action}</strong>
                    {action && <small className="subscriptionActionDescription">{translateKey(action.descriptionKey)}</small>}
                    <small className="subscriptionActionLimits">
                      {t("subscriptionDailyLimitSummary").replace("{value}", limitText(capability.dailyLimit))}
                      {" · "}
                      {t("subscriptionWeeklyLimitSummary").replace("{value}", limitText(capability.weeklyLimit))}
                      {" · "}
                      {t("subscriptionMonthlyLimitSummary").replace("{value}", limitText(capability.monthlyLimit))}
                    </small>
                  </span>
                </li>;
              })}
            </ul>
          </>}
          <p className="subscriptionComingSoon">{t("subscriptionComingSoon")}</p>
        </article>
      ))}
    </div>;
  };

  return (
    <main className="page subscriptionsPage">
      <div className="zTop"><Link className="zBack" to="/" aria-label={t("home")}>&#8249;</Link><h1 className="zH2" style={{ flex: 1, textAlign: "center" }}>{t("subscriptions")}</h1><span style={{ width: 44 }} /></div>
      <h1 className="zH1" style={{ fontSize: 24 }}>{t("subscriptionsTitle")}</h1>
      <p className="zMuted" style={{ margin: 0 }}>{t("subscriptionsIntro")}</p>

      {error && <p className="toastError" role="alert">{error}</p>}
      {loading
        ? <p className="zMuted" aria-live="polite">{t("subscriptionCatalogLoading")}</p>
        : <div className="subscriptionCatalog" aria-live="polite">
          <section className="subscriptionScope card">
            <h2><UserRound size={20} aria-hidden="true" /> {t("subscriptionPerUser")}</h2>
            {renderOffers("USER")}
          </section>
          <section className="subscriptionScope card">
            <h2><Users size={20} aria-hidden="true" /> {t("subscriptionPerGroup")}</h2>
            {renderOffers("GROUP")}
          </section>
        </div>}

      <p className="muted">{t("subscriptionScopeDescription")}</p>
    </main>
  );
}
