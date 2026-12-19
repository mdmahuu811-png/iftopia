// i402 unified keyboard detector: pwa.tsx (tabbar/body classes) and
// mascot.tsx (chat shell) previously ran twin baseline detectors that
// desynced (different editable sets, mount times, baselines) and both
// lost an already-open keyboard on mount/rotate because the baseline
// seeded from the keyboard-shrunk visual height. One shared detector:
// per-width baselines cached at module level (survive remount/rotate),
// mount/rotate with keyboard open inferred against screen height,
// split-screen height drops rejected (unfocused drop resets baseline;
// a drop long after focus with keyboard closed is split, not keyboard),
// and navigator.virtualKeyboard geometry used when the browser offers it.
export type Kb402State = { open: boolean; offset: number; justClosed: boolean };
type Listener402 = (s: Kb402State) => void;

const listeners402 = new Set<Listener402>();
const baselines402 = new Map<number, number>();
let started402 = false;
let open402 = false;
let offset402 = 0;
let focusAt402 = 0;
let raf402 = 0;

const editable402 = (el: EventTarget | null) => el instanceof HTMLElement
  && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);

function expectedFull402(vv: VisualViewport) {
  // Full visual height estimate from physical screen: portrait uses the
  // long side, landscape the short side. Browser chrome/status bars eat
  // roughly 10-18%, a keyboard eats 35-45%, so 72% separates them.
  const sw = window.screen?.width || vv.width;
  const sh = window.screen?.height || vv.height;
  const landscape = window.innerWidth > window.innerHeight;
  const side = landscape ? Math.min(sw, sh) : Math.max(sw, sh);
  return Math.max(vv.height, side);
}

function emit402(justClosed: boolean) {
  const s = { open: open402, offset: offset402, justClosed };
  listeners402.forEach((fn) => fn(s));
}

function apply402() {
  cancelAnimationFrame(raf402);
  raf402 = requestAnimationFrame(() => {
    const vv = window.visualViewport; if (!vv) return;
    const w = window.innerWidth;
    const focused = editable402(document.activeElement);
    let base = baselines402.get(w);
    if (base === undefined) {
      // First sight of this width (mount, rotate, split): if a field is
      // focused and the visual height is far below the screen, the
      // keyboard is already open — seed baseline from the screen, not
      // from the shrunk height, so open state is not lost.
      const full = expectedFull402(vv);
      base = focused && vv.height < full * 0.72 ? full : vv.height;
      baselines402.set(w, base);
    }
    if (!open402 && !focused) {
      if (vv.height < base - 120) { base = vv.height; baselines402.set(w, base); } // split-screen shrink while unfocused: new baseline, not keyboard
      else if (vv.height > base) { base = vv.height; baselines402.set(w, base); }
    }
    const drop = Math.max(0, base - vv.height);
    const vk = (navigator as unknown as { virtualKeyboard?: { boundingRect?: { height: number } } }).virtualKeyboard;
    const vkH = vk?.boundingRect?.height;
    let next = open402;
    if (typeof vkH === "number" && vkH > 0) next = true;
    else if (typeof vkH === "number" && vkH === 0 && open402 && drop <= 80) next = false;
    else if (open402) next = drop > 80;
    else if (drop > 120 && focused) {
      // Keyboard opens right after focus/tap; a big drop long after
      // focus while closed is split-screen/window resize, not keyboard.
      if (Date.now() - focusAt402 > 2000 && focusAt402 !== 0) {
        baselines402.set(w, vv.height);
      } else next = true;
    }
    const was = open402;
    open402 = next;
    // Layout offset only (iOS visual-only resize); Android layout
    // already shrank with the keyboard, so no double lift there.
    offset402 = open402 ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
    emit402(was && !open402 && focused);
  });
}

function start402() {
  if (started402 || typeof window === "undefined" || !window.visualViewport) return;
  started402 = true;
  const vv = window.visualViewport;
  const mark402 = (e: Event) => { if (editable402(e.target)) focusAt402 = Date.now(); };
  vv.addEventListener("resize", apply402);
  vv.addEventListener("scroll", apply402);
  window.addEventListener("orientationchange", apply402);
  document.addEventListener("focusin", mark402);
  document.addEventListener("pointerdown", mark402);
  try {
    const vk = (navigator as unknown as { virtualKeyboard?: EventTarget }).virtualKeyboard;
    vk?.addEventListener?.("geometrychange", apply402);
  } catch { /* optional API */ }
  if (editable402(document.activeElement)) focusAt402 = Date.now();
  apply402();
}

export function subscribeKeyboard402(fn: Listener402) {
  start402();
  listeners402.add(fn);
  fn({ open: open402, offset: offset402, justClosed: false });
  apply402();
  return () => { listeners402.delete(fn); };
}
