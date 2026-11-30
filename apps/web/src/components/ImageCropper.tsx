import { useEffect, useRef, useState } from "react";
import { X, ZoomIn, ZoomOut } from "lucide-react";
import { canvasToAvatarDataUrl } from "../imageUpload";

type Labels = { title: string; hint: string; save: string; cancel: string; zoom: string };
const COPY: Record<string, Labels> = {
  hr: { title: "Namjesti sliku", hint: "Povuci sliku i zumiraj da odabereš kadar.", save: "Spremi", cancel: "Odustani", zoom: "Zum" },
  en: { title: "Adjust photo", hint: "Drag and zoom to choose the framing.", save: "Save", cancel: "Cancel", zoom: "Zoom" },
  de: { title: "Bild anpassen", hint: "Ziehen und zoomen, um den Ausschnitt zu wählen.", save: "Speichern", cancel: "Abbrechen", zoom: "Zoom" },
  ja: { title: "写真を調整", hint: "ドラッグとズームで範囲を選択します。", save: "保存", cancel: "キャンセル", zoom: "ズーム" },
};

/** Kvadratno rezanje slike (profil, grupa): povlačenje, zum klizačem/kotačićem/dva prsta, okrugli pregled. */
export function ImageCropper({ file, language, onCancel, onDone, output = 256 }: {
  file: File; language: string; onCancel: () => void; onDone: (dataUrl: string) => void; output?: number;
}) {
  const c = COPY[language] ?? COPY.hr;
  const [url, setUrl] = useState("");
  const [nat, setNat] = useState<{ w: number; h: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [error, setError] = useState("");
  const imgRef = useRef<HTMLImageElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState(300);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) { setError("Odaberi PNG, JPEG ili WebP sliku."); return; }
    const u = URL.createObjectURL(file); setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  useEffect(() => {
    const fit = () => setView(Math.min(320, Math.max(220, window.innerWidth - 72)));
    fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit);
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onCancel(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [onCancel]);

  const base = nat ? view / Math.min(nat.w, nat.h) : 1;
  const scale = base * zoom;
  const clamp = (p: { x: number; y: number }, s = scale) => nat ? {
    x: Math.min(0, Math.max(view - nat.w * s, p.x)),
    y: Math.min(0, Math.max(view - nat.h * s, p.y)),
  } : p;
  // Zum oko središta okvira, da kadar ne "pobjegne".
  const setZoomAround = (z: number) => {
    const nz = Math.min(4, Math.max(1, z));
    if (!nat) { setZoom(nz); return; }
    const cx = (view / 2 - pos.x) / scale, cy = (view / 2 - pos.y) / scale, ns = base * nz;
    setZoom(nz); setPos(clamp({ x: view / 2 - cx * ns, y: view / 2 - cy * ns }, ns));
  };
  const onLoad = () => {
    const img = imgRef.current; if (!img) return;
    const w = img.naturalWidth, h = img.naturalHeight, b = view / Math.min(w, h);
    setNat({ w, h }); setZoom(1); setPos({ x: (view - w * b) / 2, y: (view - h * b) / 2 });
  };
  const down = (e: React.PointerEvent) => { (e.target as Element).setPointerCapture?.(e.pointerId); pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (pointers.current.size === 2) { const [a, b] = [...pointers.current.values()]; pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom }; } };
  const move = (e: React.PointerEvent) => {
    const prev = pointers.current.get(e.pointerId); if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && pinch.current) { const [a, b] = [...pointers.current.values()]; setZoomAround(pinch.current.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist); return; }
    setPos((p) => clamp({ x: p.x + e.clientX - prev.x, y: p.y + e.clientY - prev.y }));
  };
  const up = (e: React.PointerEvent) => { pointers.current.delete(e.pointerId); if (pointers.current.size < 2) pinch.current = null; };
  useEffect(() => {
    const box = boxRef.current; if (!box) return;
    const wheel = (e: WheelEvent) => { e.preventDefault(); setZoomAround(zoom * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); };
    box.addEventListener("wheel", wheel, { passive: false }); return () => box.removeEventListener("wheel", wheel);
  });

  const save = () => {
    const img = imgRef.current; if (!img || !nat) return;
    try {
      const canvas = document.createElement("canvas"); canvas.width = canvas.height = output;
      const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("Slika se nije mogla pripremiti.");
      ctx.drawImage(img, -pos.x / scale, -pos.y / scale, view / scale, view / scale, 0, 0, output, output);
      onDone(canvasToAvatarDataUrl(canvas));
    } catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  };

  return (
    <div className="zOverlay zCropOverlay" onClick={onCancel}>
      <div className="zSheet zCrop" role="dialog" aria-modal="true" aria-label={c.title} onClick={(e) => e.stopPropagation()}>
        <div className="zSheetHead"><div className="grow"><b>{c.title}</b><small>{c.hint}</small></div>
          <button type="button" className="zBack" aria-label={c.cancel} onClick={onCancel}><X size={18} aria-hidden="true" /></button></div>
        {error ? <p className="zInlineError" role="alert">{error}</p> : <>
          <div ref={boxRef} className="zCropBox" style={{ width: view, height: view }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            {url && <img ref={imgRef} src={url} alt="" draggable={false} onLoad={onLoad}
              style={{ width: nat ? nat.w * scale : undefined, height: nat ? nat.h * scale : undefined, transform: `translate(${pos.x}px, ${pos.y}px)` }} />}
            <span className="zCropMask" aria-hidden="true" />
          </div>
          <label className="zCropZoom"><ZoomOut size={18} aria-hidden="true" />
            <input type="range" min={1} max={4} step={0.01} value={zoom} aria-label={c.zoom} onChange={(e) => setZoomAround(Number(e.target.value))} />
            <ZoomIn size={18} aria-hidden="true" /></label>
          <div className="zCropBtns"><button type="button" className="zBtnG" onClick={onCancel}>{c.cancel}</button><button type="button" className="zBtn" disabled={!nat} onClick={save}>{c.save}</button></div>
        </>}
      </div>
    </div>
  );
}
