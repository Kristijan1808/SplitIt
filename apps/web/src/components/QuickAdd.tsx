import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ScanLine, PenLine, ArrowUpRight, X } from "lucide-react";
import { useLanguage } from "../i18n";
import { useLocalGroups, tileClass } from "../overview";
import { GroupIcon } from "./GroupIcon";
import { setPendingScan } from "../pendingScan";

/** Prozor koji otvara središnji "+" gumb: izbor grupe pa vrsta unosa. */
export function QuickAdd({ onClose, initialSlug, closing = false }: { onClose: () => void; initialSlug?: string; closing?: boolean }) {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { rows } = useLocalGroups();
  const groups = rows.filter((r) => !r.archived);
  const [slug, setSlug] = useState<string>(initialSlug ?? "");
  useEffect(() => { if (!slug && groups[0]) setSlug(groups[0].slug); }, [groups, slug]);
  // Kamera se otvara izravno na dodir (preglednici ne dopuštaju otvaranje kamere nakon prelaska na drugu stranicu).
  const camera = useRef<HTMLInputElement>(null);
  const [scanError, setScanError] = useState("");
  const openCamera = () => {
    if (!navigator.onLine) { setScanError(t("offlineScan")); return; }
    camera.current?.click();
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const go = (to: string) => { onClose(); navigate(to); };
  return (
    <div className={"zOverlay zQuickOverlay" + (closing ? " out" : "")} onClick={closing ? undefined : onClose}>
      <div className="zSheet zQuick" role="dialog" aria-modal="true" aria-label={t("quickAddTitle")} onClick={(e) => e.stopPropagation()}>
        <div className="zSheetHead"><div className="grow"><b>{t("quickAddTitle")}</b><small>{groups.length ? t("quickAddWhich") : t("quickAddNoGroups")}</small></div>
          <button type="button" className="zBack" aria-label={t("cancel")} onClick={onClose}><X size={18} aria-hidden="true" /></button></div>
        {groups.length > 0 ? <>
          <div className="zQuickGroups" role="radiogroup" aria-label={t("quickAddWhich")}>
            {groups.map((g) => (
              <button key={g.slug} type="button" role="radio" aria-checked={slug === g.slug} className={`zQuickChip${slug === g.slug ? " on" : ""}`} onClick={() => setSlug(g.slug)}>
                {g.avatar && /^(data:|https?:|\/)/.test(g.avatar) ? <img src={g.avatar} alt="" /> : <i className={tileClass(g.name)}><GroupIcon avatar={g.avatar} name={g.name} size={18} /></i>}<span>{g.name}</span>
              </button>))}
          </div>
          <div className="zQuickGrid">
            <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f && slug) { setPendingScan(f); go(`/g/${slug}/add-expense?scan=1`); } }} />
            <button type="button" className="zQuickBig on" disabled={!slug} onClick={openCamera}><ScanLine size={30} aria-hidden="true" /><span><b>{t("scanBill")}</b><small>{t("quickAddScanHint")}</small></span></button>
            <button type="button" className="zQuickBig" disabled={!slug} onClick={() => go(`/g/${slug}/add-expense`)}><PenLine size={30} aria-hidden="true" /><span><b>{t("quickAddManual")}</b><small>{t("quickAddManualHint")}</small></span></button>
          </div>
          {scanError && <p className="zInlineError" role="alert">{scanError}</p>}
          <button type="button" className="zQuickRow" disabled={!slug} onClick={() => go(`/g/${slug}?tab=debts&pay=1`)}><ArrowUpRight size={22} aria-hidden="true" /><span><b>{t("quickAddPayment")}</b><small>{t("quickAddPaymentHint")}</small></span><em>›</em></button>
        </> : <div className="zQuickGrid">
          <button type="button" className="zQuickBig on" onClick={() => go("/new")}><span><b>{t("createGroup")}</b></span></button>
          <button type="button" className="zQuickBig" onClick={() => go("/join")}><span><b>{t("joinCode")}</b></span></button>
        </div>}
      </div>
    </div>
  );
}
