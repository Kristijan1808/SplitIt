import { Link } from "react-router-dom";
import { BarChart3 } from "lucide-react";
import { useLanguage } from "../i18n";

// Odvojeno od StatsPage da se stranica statistike učitava tek kad se otvori.
const label = (lang: string) => (lang === "hr" ? "Statistika" : "Statistics");

export function StatsButton({ to, className = "" }: { to: string; className?: string }) {
  const { language } = useLanguage();
  return (
    <Link to={to} className={"zStatBtn " + className} data-tour="stats">
      <BarChart3 size={16} aria-hidden="true" />
      <span>{label(language)}</span>
    </Link>
  );
}
