"use client";
import { useEffect, useRef, useState } from "react";
import { useLang, type Lang } from "@/lib/i18n";
import { BUILD_ID } from "@/lib/build"; // i402 telemetry build identity
// i314 iOS Safari never fires beforeinstallprompt: small dismissible
// Add-to-Home-Screen hint, only in browser (never standalone), only
// after cookie choice so it never stacks on the cookie banner.
const L314: Record<Lang, { title: string; body: string; close: string }> = {
  en: { title: "Install Iftopia", body: "Tap Share, then Add to Home Screen — opens full-screen like an app.", close: "Not now" },
  bn: { title: "Iftopia install করুন", body: "Share চাপুন, তারপর Add to Home Screen — app-এর মতো full-screen খুলবে।", close: "এখন নয়" },
  hi: { title: "Iftopia install करें", body: "Share दबाएँ, फिर Add to Home Screen — app की तरह full-screen खुलेगा।", close: "अभी नहीं" },
  ne: { title: "Iftopia install गर्नुहोस्", body: "Share थिच्नुहोस्, त्यसपछि Add to Home Screen — app जस्तै full-screen खुल्छ।", close: "अहिले होइन" },
};
const updateDismissed241 = () => { try { return sessionStorage.getItem("iftopia-update-later241") === "1" || Date.now() - (+(localStorage.getItem("iftopia-update-later241-at") || "0")) < 12 * 60 * 60 * 1000; } catch { return false; } };
type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
export function PwaInstall() {
  useEffect(() => { // i397 global keyboard height var for modals/forms/chat
    const vv = window.visualViewport; if (!vv) return; let raf = 0;
    // i402 Android back-dismiss: keyboard closes but input keeps focus,
    // so :focus CSS alone hid the tabbar forever. Track real keyboard
    // open->closed via visualViewport; once closed while still focused,
    // suppress focus-based hiding until the field is tapped/focused again.
    let kbWasOpen402 = false;
    // i402 viewport-stability: interactiveWidget=resizes-content means
    // Android shrinks innerHeight WITH the keyboard, so innerHeight -
    // vv.height stays ~0 and open->closed was never seen (back-dismiss
    // left the tabbar hidden while focus remained). Detect against a
    // per-width baseline visual height instead; address-bar collapse
    // (~56px) stays under the 120px open threshold, hysteresis 80px
    // stops flicker, width change (rotate/split) resets the baseline.
    // --kb397 keeps layout-offset semantics (iOS visual-only resize);
    // on Android the layout already shrank, so no double lift.
    let baseH402 = vv.height; let baseW402 = window.innerWidth;
    const editable402 = (el: EventTarget | null) => el instanceof HTMLElement
      && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
    const apply = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
      if (window.innerWidth !== baseW402) { baseW402 = window.innerWidth; baseH402 = vv.height; kbWasOpen402 = false; document.body.classList.remove("kb-closed402"); }
      if (!kbWasOpen402 && !editable402(document.activeElement)) baseH402 = Math.max(baseH402, vv.height);
      const drop402 = Math.max(0, baseH402 - vv.height);
      const open402 = kbWasOpen402 ? drop402 > 80 : drop402 > 120 && editable402(document.activeElement);
      const kb = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      document.documentElement.style.setProperty("--kb397", open402 ? `${kb}px` : "0px");
      document.body.classList.toggle("kb-open402", open402);
      if (open402) { kbWasOpen402 = true; document.body.classList.remove("kb-closed402"); }
      else if (kbWasOpen402) { kbWasOpen402 = false;
        if (editable402(document.activeElement)) document.body.classList.add("kb-closed402"); }
    }); };
    const refocus402 = (e: Event) => { if (editable402(e.target)) document.body.classList.remove("kb-closed402"); };
    const focusOut402 = () => document.body.classList.remove("kb-closed402");
    vv.addEventListener("resize", apply); vv.addEventListener("scroll", apply); apply();
    document.addEventListener("focusin", refocus402); document.addEventListener("pointerdown", refocus402);
    document.addEventListener("focusout", focusOut402);
    return () => { cancelAnimationFrame(raf); vv.removeEventListener("resize", apply); vv.removeEventListener("scroll", apply);
      document.removeEventListener("focusin", refocus402); document.removeEventListener("pointerdown", refocus402);
      document.removeEventListener("focusout", focusOut402);
      document.body.classList.remove("kb-open402", "kb-closed402"); };
  }, []);
  const { t, lang } = useLang(); const l314 = L314[lang] || L314.en;
  const [deferred, setDeferred] = useState<BIP | null>(null);
  const [show, setShow] = useState(false); const close232 = useRef<HTMLButtonElement | null>(null);
  const [updateReady, setUpdateReady] = useState<ServiceWorker | null>(null); const [arm399, setArm399] = useState(false);
  const [iosHint314, setIosHint314] = useState(false);
  useEffect(() => { // i314 iOS-only, browser-only, cookie settled, not dismissed
    try {
      const ua = navigator.userAgent;
      const ios314 = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      const standalone314 = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
      const snooze314 = Date.now() - (+(localStorage.getItem("bhuiyan-ios-install314") || "0")) < 14*24*60*60*1000; // i314 dismiss snoozes 14d, never permanent
      if (false && ios314 && !standalone314 && !snooze314) { // i321 owner: no install prompt UI
        const tm = setTimeout(() => setIosHint314(true), 2500); return () => clearTimeout(tm);
      }
    } catch { /* hint is optional */ }
  }, []);
  useEffect(() => {
    // i235 SW update lifecycle: updateViaCache none + periodic/visibility
    // update checks; waiting worker shows banner; reload only when user
    // accepts or no dirty form (controllerchange guarded).
    let dirty = false; let accepted = false; let reloaded402 = false;
    const reloadOnce402 = () => { if (reloaded402) return; reloaded402 = true; window.location.reload(); }; // i402 banner double reload guard: controllerchange + fallback timer fire once
    (window as unknown as { __iftopiaReloadOnce402?: () => void }).__iftopiaReloadOnce402 = reloadOnce402;
    const onInput = (e: Event) => { if ((e.target as HTMLElement)?.closest?.("form")) { dirty = true; setArm399(false); } }; // overnight-local editing after arming needs fresh warning // i401m search/filter typing is not unsaved form data
    // i402 banner dirty custom controls: chip/switch/segmented buttons
    // and selects inside a form emit no input event, so an update
    // reload could lose them silently. change + custom-control click
    // inside a form, plus an explicit dirty event, all mark dirty.
    const onCustom402 = (e: Event) => { const el = e.target as HTMLElement;
      const hit402 = el?.closest?.('button,[role="button"],[role="option"],[role="switch"],[role="radio"],[aria-pressed],[contenteditable="true"]');
      if (el?.closest?.("form") && hit402 && !(hit402 as HTMLButtonElement).type?.includes("reset") && !hit402.closest("[data-clean402]")) dirty = true; }; // i402 local: reset/clean never marks dirty
    const onDirty402 = () => { dirty = true; setArm399(false); };
    // i402 React forms always preventDefault, so submit event can never
    // prove success. Success callbacks dispatch iftopia-form-saved402;
    // route change also clears (user intentionally left the form).
    const onSaved402 = () => { dirty = false; };
    // i402 client error telemetry: capped local ring, no PII/message text
    // beyond error name, so blank-screen causes are diagnosable on device.
    const onErr402 = (e: ErrorEvent | PromiseRejectionEvent) => { try {
      const name = ("reason" in e ? (e.reason as Error)?.name : e.error?.name) || "Error";
      const prev = JSON.parse(localStorage.getItem("iftopia-client-errors402") || "[]");
      const next = [...(Array.isArray(prev) ? prev : []), { at: Date.now(), path: window.location.pathname, name: String(name).slice(0, 60) }].slice(-10);
      localStorage.setItem("iftopia-client-errors402", JSON.stringify(next));
      // i402 server telemetry: allowlisted fields only (error name,
      // path, orientation, device class) - never message/PII. Throttled
      // + deduped per session so a crash loop cannot flood the endpoint.
      // i402 queue+cooldown: >5 distinct errors no longer lost for
      // the session; queue capped 20 (oldest dropped), flush 1/10s,
      // session send cap 30 so a crash loop cannot flood.
      // i402 queue retry/backoff + overflow counter + success ack:
      // a report counts as sent ONLY when server acks ok; failures
      // requeue with backoff (10s,20s,40s cap 120s, max 3 tries),
      // dropped reports increment overflow sent with next ack.
      const w402 = window as unknown as { __errSent402?: Set<string>; __errQueue402?: { k: string; tries: number; waits?: number }[]; __errTimer402?: number; __errCount402?: number; __errOverflow402?: number; __errInFlight402?: boolean };
      const sent402 = w402.__errSent402 ??= new Set();
      const queue402 = w402.__errQueue402 ??= [];
      if (w402.__errOverflow402 === undefined) { try { w402.__errOverflow402 = Math.min(10000, Math.max(0, +(localStorage.getItem("iftopia-err-overflow402") || "0") || 0)); } catch { w402.__errOverflow402 = 0; } } // i402 ceiling overflow survives session, sent next ack
      const bumpOverflow402 = (n: number) => { w402.__errOverflow402 = Math.min(10000, (w402.__errOverflow402 || 0) + n);
        try { localStorage.setItem("iftopia-err-overflow402", String(w402.__errOverflow402)); } catch {} };
      const path402 = window.location.pathname.replace(/\/(?:orders|campaigns|apply)\/[^/]+/g, "/$1/:id").slice(0, 200); // overnight-local no IDs in telemetry, schema length
      const key402 = String(name).replace(/\|/g, "/").slice(0, 60) + "|" + path402;
      if (!sent402.has(key402) && !queue402.some((q) => q.k === key402)) {
        queue402.push({ k: key402, tries: 0 });
        if (queue402.length > 20) { queue402.shift(); bumpOverflow402(1); } // overflow counter, never silent
      }
      const flush402 = () => { w402.__errTimer402 = undefined; if (w402.__errInFlight402) { w402.__errTimer402 = window.setTimeout(flush402, 1000); return; } // overnight-local serial flush: throttle/cap not bypassable in parallel
        // i402 ceiling count: at the 30-send session cap remaining
        // reports are counted into persisted overflow, never silently
        // shifted away; next session's first ack carries the count.
        if ((w402.__errCount402 || 0) >= 30) { if (queue402.length) { bumpOverflow402(queue402.length); queue402.length = 0; } return; }
        const item = queue402.shift(); if (!item) return;
        const [nm, pth] = item.k.split("|"); const sentOverflow402 = w402.__errOverflow402 || 0; w402.__errInFlight402 = true;
        fetch("/api/client-errors", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: nm, path: pth, build: BUILD_ID, overflow: sentOverflow402,
            orientation: window.innerWidth > window.innerHeight ? "landscape" : "portrait",
            device: window.matchMedia("(pointer:coarse)").matches ? "phone" : "desktop" }) })
          .then((r) => { if (!r.ok) { // i402 honour Retry-After (seconds or HTTP date), capped
              const ra = r.headers.get("Retry-After") || "";
              const secs = /^\d+$/.test(ra.trim()) ? +ra.trim() : Math.ceil((Date.parse(ra) - Date.now()) / 1000);
              const err402 = new Error("ack402") as Error & { wait402?: number };
              if (Number.isFinite(secs) && secs > 0) err402.wait402 = Math.min(120000, secs * 1000);
              throw err402; }
            sent402.add(item.k); w402.__errCount402 = (w402.__errCount402 || 0) + 1; w402.__errOverflow402 = Math.max(0, (w402.__errOverflow402 || 0) - sentOverflow402); // overnight-local subtract only sent overflow, in-flight bumps survive
            try { if (w402.__errOverflow402) localStorage.setItem("iftopia-err-overflow402", String(w402.__errOverflow402)); else localStorage.removeItem("iftopia-err-overflow402"); } catch {}
            if (queue402.length && !w402.__errTimer402) w402.__errTimer402 = window.setTimeout(flush402, 10000); })
          .catch((e402) => { const raWait402 = (e402 as { wait402?: number })?.wait402 || 0;
            // i402 local-accumulate: server Retry-After wait is not a
            // failed try (max 5 waits), else 429s burn all retries.
            if (raWait402 && (item.waits = (item.waits || 0) + 1) <= 5) queue402.unshift(item);
            else if (++item.tries >= 3) { bumpOverflow402(1); }
            else if (!raWait402 || (item.waits || 0) > 5) queue402.unshift(item); // retry with backoff
            const wait402 = Math.max(Math.min(120000, 10000 * 2 ** item.tries), (e402 as { wait402?: number })?.wait402 || 0); // i402 Retry-After wins over backoff
            if (queue402.length && !w402.__errTimer402) w402.__errTimer402 = window.setTimeout(flush402, wait402); }).finally(() => { w402.__errInFlight402 = false; }); };
      if (queue402.length && !w402.__errTimer402) w402.__errTimer402 = window.setTimeout(flush402, 0);
    } catch {} };
    window.addEventListener("error", onErr402, true); window.addEventListener("unhandledrejection", onErr402); // i402r12 capture: resource/chunk errors do not bubble
    window.addEventListener("iftopia-form-saved402", onSaved402);
    let path402 = window.location.pathname;
    const pathIv402 = setInterval(() => { if (window.location.pathname !== path402) { path402 = window.location.pathname; dirty = false; } }, 800);
    document.addEventListener("input", onInput, true);
    document.addEventListener("change", onInput, true); // i402 select/checkbox dirty
    document.addEventListener("click", onCustom402, true); // i402 custom-control dirty
    window.addEventListener("iftopia-form-dirty402", onDirty402);
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then((reg) => {
        const check = () => reg.update().catch(() => {});
        check(); const iv = setInterval(check, 60 * 60 * 1000);
        const onVis = () => { if (document.visibilityState === "visible") check(); };
        document.addEventListener("visibilitychange", onVis);
        if (reg.active && reg.waiting && !updateDismissed241()) setUpdateReady(reg.waiting); // overnight-local first install never shows spurious update banner
        reg.addEventListener("updatefound", () => {
          const w = reg.installing; if (!w) return;
          w.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller && !updateDismissed241()) setUpdateReady(w); });
        });
        (window as unknown as { __iftopiaSwCleanup?: () => void }).__iftopiaSwCleanup = () => { clearInterval(iv); document.removeEventListener("visibilitychange", onVis); };
      }).catch(() => {});
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (accepted) reloadOnce402(); // i323 never auto-reload mid-login/form; update banner is the only reload path
      });
    }
    (window as unknown as { __iftopiaAcceptUpdate?: () => void }).__iftopiaAcceptUpdate = () => { accepted = true; };
    (window as unknown as { __iftopiaFormDirty399?: () => boolean }).__iftopiaFormDirty399 = () => dirty; // i399 banner reads dirty
    const on = (e: Event) => { setDeferred(e as BIP); // overnight-local install UI removed: never suppress browser prompt // i314 install sheet after a value moment, not on landing: cookie settled + 8s, dismiss snoozes 14d
      const snoozed314 = Date.now() - (+(localStorage.getItem("bhuiyan-pwa-dismissed") || "0")) < 14*24*60*60*1000;
      /* i321 owner: install prompt UI removed, SW/manifest kept */ };
    window.addEventListener("beforeinstallprompt", on);
    return () => { window.removeEventListener("beforeinstallprompt", on); document.removeEventListener("input", onInput, true); document.removeEventListener("change", onInput, true); document.removeEventListener("click", onCustom402, true); window.removeEventListener("iftopia-form-dirty402", onDirty402); window.removeEventListener("iftopia-form-saved402", onSaved402); window.removeEventListener("error", onErr402, true); window.removeEventListener("unhandledrejection", onErr402); clearInterval(pathIv402); };
  }, []);
  // i241 update notice is in normal layout flow above <main> (layout.tsx),
  // never a fixed overlay — it cannot cover help topics, filters or
  // calculator controls; Later persists for this session + 12h.
  useEffect(() => { // i230 install prompt never permanently covers cards:
    // reserve bottom page space while shown so content scrolls clear of it.
    if (!show) return; document.body.classList.add("pwa-open234"); // i234 main reserve moves cards clear
    return () => document.body.classList.remove("pwa-open234");
  }, [show]);
  useEffect(() => { if (!show) return; close232.current?.focus(); // i232 dialog focus + Escape
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { localStorage.setItem("bhuiyan-pwa-dismissed", String(Date.now())); setShow(false); } };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey); }, [show]);
  if (updateReady) return (
    <div role="status" aria-label={t("updateReady240")} style={{ position: "relative", overflowWrap: "anywhere", maxWidth: 896, margin: "8px auto 0", width: "calc(100% - 16px)", background: "#fff", border: "1px solid var(--border)", borderRadius: 10, padding: "6px 10px", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}> {/* i241 in-flow bar above main, never covers controls */}
      <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 13 }}>{t("updateReady240")}</b><div style={{ color: "var(--gray)", fontSize: 12.5, lineHeight: 1.35 }}>{t("updateSub240")}</div></div>
      <button className="btn btn-lime" style={{ padding: "10px 16px", minHeight: 44 }} onClick={() => { const w399 = window as unknown as { __iftopiaAcceptUpdate?: () => void; __iftopiaFormDirty399?: () => boolean }; if (w399.__iftopiaFormDirty399?.() && !arm399) { setArm399(true); return; } w399.__iftopiaAcceptUpdate?.(); if ((window as unknown as { __iftopiaReloading402?: boolean }).__iftopiaReloading402) return; (window as unknown as { __iftopiaReloading402?: boolean }).__iftopiaReloading402 = true; updateReady.postMessage({ type: "SKIP_WAITING" }); setTimeout(() => (window as unknown as { __iftopiaReloadOnce402?: () => void }).__iftopiaReloadOnce402?.(), 1500); }}>{arm399 ? "Unsaved changes will be lost — tap again" : t("reload240")}</button>{/* i399 dirty-form two-step + dead-button fallback */}
      <button className="btn btn-ghost" style={{ padding: "10px 12px", minHeight: 44 }} onClick={() => { try { sessionStorage.setItem("iftopia-update-later241", "1"); localStorage.setItem("iftopia-update-later241-at", String(Date.now())); } catch {} setArm399(false); setUpdateReady(null); }}>{t("later240")}</button>{/* i401 Later disarms two-step */}
    </div>);
  if (iosHint314 && !show) return (
    <div className="pwa314-ios" role="dialog" aria-label={l314.title}>
      <img src="/icon.svg" alt="" width={44} height={44} loading="lazy" style={{ borderRadius: 12, flex: "none" }} />
      <div style={{ flex: 1, minWidth: 0 }}><b>{l314.title}</b><div style={{ color: "var(--gray)", fontSize: 13.5, lineHeight: 1.4 }}>{l314.body}</div></div>
      <button type="button" className="btn btn-ghost" style={{ minWidth: 44, minHeight: 44, flex: "none" }} aria-label={l314.close}
        onClick={() => { try { localStorage.setItem("bhuiyan-ios-install314", String(Date.now())); } catch {} setIosHint314(false); }}>✕</button>
    </div>);
  if (!show || !deferred) return null;
  return (
    <div className="pwa234" role="dialog" aria-modal="true" aria-label={t("installApp")} style={{ position: "fixed", left: 16, right: 16, bottom: "calc(16px + env(safe-area-inset-bottom))", zIndex: 75, maxWidth: 440, margin: "0 auto", background: "#fff", border: "1px solid var(--border)", borderRadius: 16, boxShadow: "0 18px 50px rgba(15,23,42,.22)", padding: 18, display: "flex", gap: 14, alignItems: "center" }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icon.svg" alt="" width={48} height={48} loading="lazy" style={{ borderRadius: 12 }} />
      <div style={{ flex: 1 }}><b>{t("installApp")}</b><div style={{ color: "var(--gray)", fontSize: 14 }}>{t("installSub")}</div></div>
      <button className="btn btn-lime" style={{ padding: "10px 18px" }} onClick={async () => { await deferred.prompt(); setShow(false); }}>{t("install")}</button>
      <button ref={close232} className="btn btn-ghost" style={{ padding: "10px 14px", minWidth: 44, minHeight: 44 }} aria-label={t("notNow")} onClick={() => { localStorage.setItem("bhuiyan-pwa-dismissed", String(Date.now())); setShow(false); }}>✕</button>
    </div>
  );
}

// i314 offline state in-app (worldwide must-have): honest banner while
// offline, never cached money shown as live; disappears on reconnect.
export function Offline314() {
  const { t } = useLang(); const [off314, setOff314] = useState(false);
  useEffect(() => { const f = () => setOff314(!navigator.onLine); f();
    window.addEventListener("online", f); window.addEventListener("offline", f);
    return () => { window.removeEventListener("online", f); window.removeEventListener("offline", f); }; }, []);
  if (!off314) return null;
  return <div className="offline314" role="status" aria-live="polite"><b>{t("offline")}</b><span>{t("offlineSub")}</span></div>;
}
