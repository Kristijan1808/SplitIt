import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate } from "react-router-dom";
import { api } from "../api";
import { getAuthToken } from "../auth";
import { useLanguage } from "../i18n";

type AccessState = "checking" | "allowed" | "denied" | "error";

export function AdministrationRouteGuard({ children }: { children: ReactNode }) {
  const { t, language } = useLanguage();
  const [access, setAccess] = useState<AccessState>(() => getAuthToken() ? "checking" : "denied");
  const [failure, setFailure] = useState("");

  useEffect(() => {
    let active = true;
    let checkId = 0;
    const checkAccess = () => {
      const currentCheck = ++checkId;
      if (!getAuthToken()) {
        setAccess("denied");
        return;
      }

      setAccess("checking");
      setFailure("");
      void api.administration.checkAccess().then(() => {
        if (active && currentCheck === checkId) setAccess("allowed");
      }).catch((error: unknown) => {
        if (!active || currentCheck !== checkId) return;
        const status = error && typeof error === "object" && "status" in error
          ? Number(error.status)
          : undefined;
        if (status === 401 || status === 403) {
          setAccess("denied");
          return;
        }
        setFailure(error instanceof Error ? error.message : t("somethingWentWrong"));
        setAccess("error");
      });
    };

    checkAccess();
    window.addEventListener("splitit:auth", checkAccess);
    return () => {
      active = false;
      window.removeEventListener("splitit:auth", checkAccess);
    };
  }, [language]);

  if (access === "denied") return <Navigate to="/" replace />;
  if (access === "error") {
    return (
      <main className="page">
        <p className="toastError" role="alert">{failure || t("somethingWentWrong")}</p>
        <Link to="/">{t("home")}</Link>
      </main>
    );
  }
  if (access !== "allowed") return null;
  return children;
}
