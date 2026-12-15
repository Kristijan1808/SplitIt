import React, { createContext, forwardRef, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Keyboard, Platform, ScrollView as RNScrollView, type ScrollViewProps } from "react-native";

/** Instanca ScrollViewa (RN 0.88 ga je pretvorio iz klase u funkcijsku komponentu). */
export type ScrollViewRef = React.ComponentRef<typeof RNScrollView>;

/**
 * Tipkovnica na mobitelu:
 * - polje u koje se piše pomakne se iznad tipkovnice (svaki ScrollView iz ove datoteke to zna),
 * - useKeyboardOpen() javlja je li tipkovnica otvorena (donja traka se tada skriva).
 */
type Reveal = { reveal: (node: unknown) => void };
const ScrollCtx = createContext<Reveal | null>(null);
export const useRevealInput = () => useContext(ScrollCtx);

// Na webu (preglednik mobitela) nema događaja tipkovnice: prati se fokus polja na dodirnim ekranima.
const listeners = new Set<(open: boolean) => void>();
let webFocused = false;
const coarse = () => Platform.OS === "web" && typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;
export function setInputFocused(focused: boolean) {
  if (!coarse()) return;
  webFocused = focused;
  // kratka odgoda: prelazak s jednog polja na drugo ne smije trepnuti donjom trakom
  setTimeout(() => { if (webFocused === focused) listeners.forEach((fn) => fn(focused)); }, focused ? 0 : 120);
}

export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Platform.OS === "web") {
      listeners.add(setOpen);
      return () => { listeners.delete(setOpen); };
    }
    const show = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow", () => setOpen(true));
    const hide = Keyboard.addListener(Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide", () => setOpen(false));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return open;
}

/** Pričeka da se tipkovnica pojavi (najviše ~700 ms) i vrati gornji rub tipkovnice na zaslonu. */
function keyboardTop(): Promise<number | null> {
  const now = Keyboard.metrics?.();
  if (Keyboard.isVisible?.() && now) return Promise.resolve(now.screenY);
  return new Promise((resolve) => {
    let done = false;
    const sub = Keyboard.addListener("keyboardDidShow", (e) => { if (done) return; done = true; sub.remove(); resolve(e.endCoordinates.screenY); });
    setTimeout(() => { if (done) return; done = true; sub.remove(); const m = Keyboard.metrics?.(); resolve(m ? m.screenY : null); }, 700);
  });
}

type Ref<T> = React.Ref<T> | undefined;
function assign<T>(ref: Ref<T>, value: T | null) {
  if (typeof ref === "function") ref(value);
  else if (ref && typeof ref === "object") (ref as React.MutableRefObject<T | null>).current = value;
}

export const ScrollView = forwardRef<ScrollViewRef, ScrollViewProps>(function ScrollView(props, ref) {
  const parent = useContext(ScrollCtx);
  const inner = useRef<ScrollViewRef | null>(null);
  const offset = useRef(0);
  const api = useMemo<Reveal>(() => ({
    reveal: (node) => {
      const el = node as { measureInWindow?: (cb: (x: number, y: number, w: number, h: number) => void) => void; scrollIntoView?: (o: object) => void } | null;
      if (!el) return;
      if (Platform.OS === "web") {
        if (!coarse()) return;
        // preglednik mobitela: nakon otvaranja tipkovnice polje na sredinu vidljivog dijela
        setTimeout(() => el.scrollIntoView?.({ block: "center", behavior: "smooth" }), 320);
        return;
      }
      void keyboardTop().then((top) => {
        if (top == null || !el.measureInWindow) return;
        el.measureInWindow((_x, y, _w, h) => {
          const overlap = y + h + 24 - top;
          if (overlap > 0) inner.current?.scrollTo({ y: offset.current + overlap, animated: true });
        });
      });
    },
  }), []);
  const { onScroll, horizontal } = props;
  return (
    <ScrollCtx.Provider value={horizontal ? parent : api}>
      <RNScrollView
        keyboardShouldPersistTaps="handled"
        {...props}
        ref={(r) => { inner.current = r; assign(ref, r); }}
        scrollEventThrottle={props.scrollEventThrottle ?? 16}
        onScroll={(e) => { offset.current = e.nativeEvent.contentOffset.y; onScroll?.(e); }}
      />
    </ScrollCtx.Provider>
  );
});
