import { NavLink, Outlet } from "react-router-dom";
import { useLanguage } from "../i18n";
import "../styles/administration.css";

export function AdministrationLayout() {
  const { language } = useLanguage();
  const text = (english: string, croatian: string) => language === "hr" ? croatian : english;
  const navClass = ({ isActive }: { isActive: boolean }) =>
    `administrationNavLink${isActive ? " isActive" : ""}`;

  return (
    <main className="page administrationPage">
      <header className="administrationHeader">
        <div>
          <h1>{text("Administration", "Administracija")}</h1>
          <p className="zMuted">{text("Read-only overview of users, groups, and subscriptions.", "Pregled korisnika, grupa i pretplata samo za čitanje.")}</p>
        </div>
      </header>
      <nav className="administrationNav" aria-label={text("Administration sections", "Administracijske stranice")}>
        <NavLink end to="." className={navClass}>{text("Subscription / Offers", "Pretplate / Ponude")}</NavLink>
        <NavLink to="users" className={navClass}>{text("Users", "Korisnici")}</NavLink>
        <NavLink to="groups" className={navClass}>{text("Groups", "Grupe")}</NavLink>
      </nav>
      <Outlet />
    </main>
  );
}
