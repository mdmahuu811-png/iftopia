// Firestore wiring with graceful demo fallback (iteration 3).
// Reads: creators/campaigns collections when present; else labelled demo data.
// Writes throw on failure so UI can show honest demo/error states.
import { creators as demoCreators, campaigns as demoCampaigns, safeInternalHref311, type Creator, type Campaign } from "@/lib/data";
import { normalizeRights, type RightsMap, type ProofState } from "@/lib/proof";
import { mergeShortlist, normaliseDigest, type DigestPrefs, type HoldRequest } from "@/lib/growth";
import { normaliseNotifPrefs, type NotifPrefs } from "@/lib/ops";
import { normalisePortfolio, type PortfolioItem } from "@/lib/showcase";
import { normaliseAssetPack } from "@/lib/control";
import { normaliseRevisions, normaliseExtensions, normaliseRevisionsIncluded, type RevisionRequest, type ExtensionRequest } from "@/lib/delivery";
import { parseDeadline402 } from "@/lib/deadline402"; // i402 consumers agree: one deadline parser everywhere
import { parseProofLink314 } from "@/lib/prooflink314"; // i402 multi-link proof canonical dedupe

const timeout = <T,>(p: Promise<T>, ms = 6000) =>
  Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error("firestore-timeout")), ms))]);
// i314 deadlines are Asia/Dhaka end-of-day (UI promise), not UTC today
export const todayDhaka314 = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
// i402r59 view-ledger entry date is the Asia/Dhaka calendar day the
// owner counted the views (was UTC slice: an approve/recount at
// 00:00-05:59 Dhaka stamped yesterday). Date-only, no time stored,
// so legacy entries cannot be re-dated at display; fix is writer-side.
export const viewLedgerDate402r59 = (now: Date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(now);


// ---- i311 shared helpers ----
export const isoOf311 = (v: unknown): string => {
  const t = v as { toDate?: () => Date } | string | undefined;
  if (typeof t === "string") return t;
  try { return t?.toDate ? t.toDate().toISOString() : ""; } catch { return ""; }
};
// Firestore rejects undefined anywhere nested (channels.followersUpdatedAt
// broke profile save). Strip recursively; FieldValue sentinels are leaves.
export function stripUndefined311<T>(v: T): T {
  if (Array.isArray(v)) return v.map((x) => stripUndefined311(x)) as T;
  if (v && typeof v === "object") {
    const proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) return v; // serverTimestamp etc.
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>))
      if (x !== undefined) out[k] = stripUndefined311(x);
    return out as T;
  }
  return v;
}
const hash311 = (text: string) => {
  let h1 = 0x811c9dc5, h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    h1 = Math.imul(h1 ^ text.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + text.charCodeAt(i), 31) >>> 0;
  }
  return h1.toString(36) + h2.toString(36);
};
// i402r27 notify transition token: stamped in the SAME tx as the
// transition and returned to act(), which keys the promoter
// notification deterministically on it. A timeout/failure after the
// transition committed can be retried: the store returns the SAME
// token from the already-transitioned doc, so the retry re-notifies
// exactly once (createNotification308 dedupes) instead of the notice
// being lost forever or duplicated. Legacy docs without a token get
// a deterministic legacy token from their transition evidence.
const notifyToken402r27 = () => `ntok402r27-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
const notifyTokenOf402r27 = (v: unknown, legacySeed: string): string =>
  typeof v === "string" && v.startsWith("ntok402r27-") ? v
    : `ntok402r27-legacy-${hash311(legacySeed)}`;
// i311 canonical brief version bv2-: terms a promoter applies under.
// funded/status deliberately excluded (funding flip is not a terms change).
export type BriefParts311 = { title: string; brand: string; category: string; desc: string;
  budgetCents: number; slots: number; rateCents: number; platform: string;
  deadlineDate: string; assetPack?: unknown; rights?: unknown };
export function briefVersion311(b: BriefParts311): string {
  const pack = normaliseAssetPack(b.assetPack as never);
  const rights = b.rights ? normalizeRights(b.rights) : null;
  const text = [b.title.trim(), b.brand.trim(), b.category.trim(), b.desc.trim(),
    Math.round(b.budgetCents) || 0, Math.floor(b.slots) || 0, Math.round(b.rateCents) || 0,
    b.platform.trim(), String(b.deadlineDate || "").slice(0, 10),
    pack ? JSON.stringify(pack) : "", rights ? JSON.stringify(rights) : ""].join("|");
  return "bv2-" + hash311(text);
}
export function briefVersionOfDoc311(d: Record<string, unknown>): string {
  const budgetCents = Number.isInteger(d.budgetCents) ? Number(d.budgetCents)
    : Math.round((Number.isFinite(Number(d.budget)) ? Number(d.budget) : 0) * 100);
  const rateCents = Number.isInteger(d.rateCents) ? Number(d.rateCents)
    : Number.isInteger(d.ratePerMillionCents) ? Number(d.ratePerMillionCents)
    : Math.round((Number.isFinite(Number(d.ratePerMillion)) ? Number(d.ratePerMillion) : 0) * 100);
  return briefVersion311({ title: String(d.title || ""), brand: String(d.brand || ""),
    category: String(d.category || ""), desc: String(d.desc || d.brief || ""),
    budgetCents, slots: Number.isFinite(Number(d.creatorsNeeded)) ? Number(d.creatorsNeeded) : 0,
    rateCents, platform: String(d.platform || ""), deadlineDate: String(d.deadlineDate || ""),
    assetPack: d.assetPack, rights: d.rights });
}
// i311 ONE money classifier (Earnings semantics) for earnings/wallet/admin:
// approved = pending (not withdrawable), pending payment/completed/paid =
// available gross, in-flight = checking, dispute/excluded/unknown separate.
export type OrderMoney311 = "checking" | "pending" | "available" | "disputed" | "excluded" | "unknown";
export function orderMoneyState311(status: string): OrderMoney311 {
  const v = String(status || "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (["cancelled", "canceled", "rejected", "declined", "expired", "withdrawn"].includes(v)) return "excluded";
  if (v.includes("disput")) return "disputed";
  if (["approved", "proof approved"].includes(v)) return "pending";
  if (["completed", "complete", "pending payment", "payment pending", "paid", "paid out", "payment sent", "payout sent", "disbursed", "transferred", "settled", "released"].includes(v)) return "available"; // i402r14 paid synonyms agree with orderMoneyState98
  if (["", "open", "active", "in progress", "proof submitted", "submitted", "under review", "review", "revision", "revision requested", "counting", "selected", "working"].some((x) => v === x || v.includes("proof") || v.includes("revision"))) return "checking";
  return "unknown";
}
// i311 pure FIFO allocation of a payout over allocatable orders.
export function allocatePayout311(orders: { id: string; status: string; amountCents: number; paidCents311?: number; createdAt?: string }[],
  payoutCents: number): { alloc: { id: string; addCents: number; newPaidCents: number; fullyPaid: boolean }[]; totalRemaining: number } {
  const eligible = orders
    .filter((o) => ["pending payment", "payment pending", "completed", "complete"].includes(
      String(o.status || "").trim().toLowerCase().replace(/[_-]+/g, " ")))
    .map((o) => ({ ...o, remaining: Math.max(0, (o.amountCents || 0) - (o.paidCents311 || 0)) }))
    .filter((o) => o.remaining > 0)
    .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")) || a.id.localeCompare(b.id));
  const totalRemaining = eligible.reduce((sum, o) => sum + o.remaining, 0);
  const alloc: { id: string; addCents: number; newPaidCents: number; fullyPaid: boolean }[] = [];
  let left = payoutCents;
  for (const o of eligible) {
    if (left <= 0) break;
    const add = Math.min(o.remaining, left);
    alloc.push({ id: o.id, addCents: add, newPaidCents: (o.paidCents311 || 0) + add, fullyPaid: add >= o.remaining });
    left -= add;
  }
  return { alloc, totalRemaining };
}
// i402r14 ONE views×rate rule for approve + upward recount.
// Orders snapshot rate as ratePerMillionCents239 at select time;
// legacy docs may carry ratePerMillionCents / rateCents / decimal
// ratePerMillion. Unknown rate fails closed (override required),
// never silently skips the amount check.
export function rateCentsOfOrder402r14(d: Record<string, unknown>): number {
  for (const k402r14 of ["ratePerMillionCents239", "ratePerMillionCents", "rateCents"]) {
    const v402r14 = d?.[k402r14];
    if (Number.isInteger(v402r14) && Number(v402r14) > 0) return Number(v402r14);
  }
  const dec402r14 = Number(d?.ratePerMillion);
  return Number.isFinite(dec402r14) && dec402r14 > 0
    ? Math.round(dec402r14 * 100) : 0;
}
export function suggestedAmountCents402r14(views: number, rateCents: number): number {
  return views > 0 && rateCents > 0
    ? Math.ceil(views * rateCents / 1000000) : 0;
}
export function amountRateGate402r14(input: { views: number;
    amountCents: number; rateCents: number; overrideReason?: string;
    capCents402r25?: number }): {
  ok: boolean; suggestedCents: number; rateCents: number } {
  const suggestedCents = suggestedAmountCents402r14(input.views, input.rateCents);
  const override402r14 = String(input.overrideReason || "").trim();
  // i402r25 formula EQUALITY, not just a ceiling: underpaying below
  // views x rate passed silently before. Either direction beyond
  // 1c rounding needs the typed override (cap-capped amounts pass
  // capCents402r25 so amount == min(suggested, cap) is the formula).
  const formula402r25 = (input as { capCents402r25?: number }).capCents402r25
    && (input as { capCents402r25?: number }).capCents402r25! > 0
    ? Math.min(suggestedCents, (input as { capCents402r25?: number }).capCents402r25!)
    : suggestedCents;
  const ok = input.amountCents <= 0 || override402r14.length >= 3
    || (input.rateCents > 0 && suggestedCents > 0
      && Math.abs(input.amountCents - formula402r25) <= 1); // +-1c rounding
  return { ok, suggestedCents, rateCents: input.rateCents };
}
export type Trunc311<T> = T[] & { truncated311?: boolean };
const trunc311 = <T,>(items: T[], fetched: number, limitN: number): Trunc311<T> =>
  Object.assign(items.slice(0, limitN), { truncated311: fetched > limitN });
const byCreatedAsc311 = <T extends { createdAt?: string; id?: string }>(a: T, b: T) =>
  String(a.createdAt || "9999").localeCompare(String(b.createdAt || "9999")) || String(a.id || "").localeCompare(String(b.id || ""));

function mapCreator(id: string, d: Record<string, unknown>): Creator {
  const s = (k: string, fb: string) => (typeof d[k] === "string" && d[k] ? (d[k] as string) : fb);
  const n = (k: string, fb: number) => (typeof d[k] === "number" ? (d[k] as number) : fb);
  return {
    id, username: s("username", id).replace(/^\/+/, "").replace(/^profile\//, "").split("/").filter(Boolean).pop() || id, name: s("name", "Creator"), category: s("category", "Comedy & Entertainment"), // i314 username never carries profile/ prefix into card hrefs
    location: s("location", "Dhaka"), followers: s("followers", "—"), reach: s("reach", "—"),
    fromPrice: n("fromPrice", 1000), rating: n("rating", 0), jobs: n("jobs", 0),
    platforms: Array.isArray(d.platforms) ? (d.platforms as string[]) : ["Facebook"],
    verified: d.verified === true, hue: n("hue", 261), tagline: s("tagline", s("bio", "Logo promotion creator.")),
    avgViews: n("avgViews", 0) || undefined, bio: s("bio", ""),
    packages: Array.isArray(d.packages) ? (d.packages as Creator["packages"]) : undefined,
    portfolio: normalisePortfolio(d.portfolio),
  };
}
function mapCampaign(id: string, d: Record<string, unknown>): Campaign {
  const s = (k: string, fb: string) => (typeof d[k] === "string" && d[k] ? (d[k] as string) : fb);
  const n = (k: string, fb: number) => (typeof d[k] === "number" && Number.isFinite(d[k] as number) ? Math.max(0, d[k] as number) : fb); // i309 NaN/Infinity/negative never poison KPIs/caps
  const budgetCents311 = Number.isInteger(d.budgetCents) ? Math.max(0, Number(d.budgetCents)) : Math.round(n("budget", 0) * 100); // i311 integer cents canonical
  const rateCents311 = Number.isInteger(d.rateCents) ? Math.max(0, Number(d.rateCents))
    : Number.isInteger(d.ratePerMillionCents) ? Math.max(0, Number(d.ratePerMillionCents))
    : typeof d.ratePerMillion === "number" && Number.isFinite(d.ratePerMillion) ? Math.round(d.ratePerMillion * 100) : 0;
  return {
    id, title: s("title", "Campaign"), brand: s("brand", "Brand"), category: s("category", "Comedy & Entertainment"),
    budget: budgetCents311 / 100, budgetCents: budgetCents311, rateCents: rateCents311,
    creatorsNeeded: Math.max(1, Math.floor(n("creatorsNeeded", 1))), applied: n("applied", 0),
    selected: Number.isInteger(d.selectedCount239) ? Math.max(0, Number(d.selectedCount239)) : n("selected", 0), // i308 selected slots were dropped in mapping
    ratePerMillion: rateCents311 > 0 ? rateCents311 / 100 : undefined, // i311 cents/100, no float drift
    deadline: s("deadline", "Open"), desc: s("desc", s("brief", "")), funded: d.funded === true,
    platform: s("platform", "Facebook"), status: s("status","live"), deadlineDate: s("deadlineDate",""), rights: d.rights ? normalizeRights(d.rights) : undefined, assetPack: normaliseAssetPack(d.assetPack),
    createdAt: isoOf311(d.createdAt) || undefined, briefVersion: briefVersionOfDoc311(d), // i311 canonical bv2, never stale stored string
  };
}

export async function fetchCreators(): Promise<{ items: Creator[]; live: boolean }> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "creators"), where("publicVisible", "==", true), limit(100))));
    const items = snap.docs.map((x) => mapCreator(x.id, x.data()));
    return { items, live: true }; // i348 empty stays empty, no demo fallback
  } catch { return { items: [], live: false }; } // i348 error stays error/empty
}
export async function fetchCreator(username: string): Promise<{ item: Creator | null; live: boolean; error291?: boolean }> { // i291 failure distinct from unknown promoter
  const demo = demoCreators.find((c) => c.username === username || c.id === username) || null;
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "creators"), where("username", "==", username), where("publicVisible", "==", true), limit(1)))); // i268 rules are not filters: unconstrained list is denied, public profile query must constrain publicVisible
    if (!snap.empty) return { item: mapCreator(snap.docs[0].id, snap.docs[0].data()), live: true };
    // i314 card may link by doc id when stored username was profile/<id>:
    // resolve the public doc directly instead of Page not found.
    const { doc, getDoc } = await import("firebase/firestore");
    const byId314 = await timeout(getDoc(doc(db, "creators", username)));
    if (byId314.exists() && byId314.data().publicVisible === true) return { item: mapCreator(byId314.id, byId314.data()), live: true };
  } catch { return { item: demo, live: false, error291: !demo }; } // i291 query failure/timeout is unavailable, never proof of not-found
  return { item: demo, live: false };
}
export async function fetchCampaigns(): Promise<{ items: Campaign[]; live: boolean; error270?: boolean }> { // i270 failure vs empty-live distinct, never claim none exist on error
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    // i315 rules are not filters: public read covers only these statuses,
    // so the query itself must constrain status or one draft/hidden/
    // cancelled doc denies the whole list. Legacy docs with NO status
    // field cannot match an `in` query and drop out of the public list
    // (admin create always writes status; admin list stays unconstrained).
    const snap = await timeout(getDocs(query(collection(db, "campaigns"),
      where("status", "in", ["live", "paused", "completed", "closed", "expired"]), limit(100))));
    const items = snap.docs.map((x) => mapCampaign(x.id, x.data())).filter((c) => !["draft","paused","hidden","cancelled","canceled","closed","completed","expired"].includes(String(c.status||"live").toLowerCase())) // i309 closed/completed never public/applicable; // i251 draft containment, never public list
    if (items.length) return { items, live: true }; // i232 demo never mixed into live totals
    return { items: demoCampaigns, live: false }; // live list empty: samples labelled, funded view says no funded live (known empty)
  } catch { return { items: demoCampaigns, live: false, error270: true }; } // i270 unknown, not empty
}
export async function fetchCampaign(id: string): Promise<{ item: Campaign | null; live: boolean; error398?: boolean }> {
  const demo = demoCampaigns.find((c) => c.id === id) || null;
  if (demo) return { item: demo, live: false };
  try {
    const { db } = await import("@/lib/firebase");
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await timeout(getDoc(doc(db, "campaigns", id)));
    if (snap.exists()) { const item252 = mapCampaign(snap.id, snap.data()); if (["draft","hidden","paused","cancelled","canceled"].includes(String(item252.status||"live").toLowerCase())) return { item: null, live: false }; return { item: item252, live: true }; } // i314 closed/completed/expired detail shows closed state, never Campaign not found for a listed card; i252 draft containment stays
  } catch (e) { const code398 = String((e as {code?:string})?.code || ""); if (!code398.includes("permission-denied")) return { item: null, live: false, error398: true }; }
  return { item: null, live: false }; // i398 network != not found, permission-denied graceful
}

async function addDocTo(col: string, data: Record<string, unknown>): Promise<string> {
  const { db } = await import("@/lib/firebase");
  const { collection, addDoc, serverTimestamp } = await import("firebase/firestore");
  const ref = await timeout(addDoc(collection(db, col), { ...data, createdAt: serverTimestamp() }), 8000);
  return ref.id;
}
// i232 promoter-only: campaigns are posted by Iftopia admin, never clients.
export const createCampaignDoc = (_uid: string, _f: Record<string, unknown>): Promise<string> =>
  Promise.reject(new Error("promoter-only: campaigns are posted by Iftopia"));
// i226 duplicate prevention: deterministic doc id + transaction, so two
// tabs/devices cannot create two live applications for one campaign.
export async function submitApplicationDoc(uid: string, f: Record<string, unknown>): Promise<string> {
  const campaignId = String(f.campaignId || "");
  // i402 select-only: audience/avg ranges + pitch chips are enums, never free text.
  const AUD402 = ["Under 10K","10K–50K","50K–100K","100K–500K","500K–1M","1M+"];
  const AVG402 = ["Under 5K","5K–20K","20K–50K","50K–100K","100K–500K","500K–1M","1M+"];
  const CHIP402 = ["logoEvery","pinned","mention","daily","weekly3"];
  if (!AUD402.includes(String(f.audience402 || "")) || !AVG402.includes(String(f.avgViews402 || ""))
    || !Array.isArray(f.pitchChips402) || !f.pitchChips402.length
    || (f.pitchChips402 as unknown[]).some((k) => !CHIP402.includes(String(k))))
    throw new Error("select-only-apply402");
  if (!campaignId || campaignId.startsWith("demo-") || campaignId.startsWith("sample-")) throw new Error("sample-or-missing-campaign"); // i314 sample-* never applicable
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  const id = `app-${uid}-${campaignId}`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 140);
  const ref = doc(db, "applications", id);
  await timeout(runTransaction(db, async (tx) => {
    const campSnap309 = await tx.get(doc(db, "campaigns", campaignId)); // i309 apply only to a live, in-deadline campaign
    if (!campSnap309.exists()) throw new Error("campaign-not-found");
    const camp309 = campSnap309.data();
    if (campaignStatus386(camp309.status, true) !== "live") throw new Error("campaign-not-open"); // i387 "Closed"/"archived" variants blocked too
    const dlState387 = deadlineState387(camp309.deadlineDate, todayDhaka314());
    if (dlState387 === "passed") throw new Error("campaign-deadline-passed");
    if (dlState387 === "invalid") throw new Error("campaign-deadline-invalid"); // i387 malformed date never string-compares open
    const me315 = await tx.get(doc(db, "users", uid)); // i315 suspended promoters cannot apply (rules enforce too; this gives a friendly error under both rule sets)
    if (me315.exists() && me315.data().suspended === true) throw new Error("account-suspended315");
    const kill324 = await tx.get(doc(db, "siteConfig", "killSwitch324")); // i324 (2.3) fresh kill-switch read
    if (kill324.exists() && normaliseKillSwitch324(kill324.data()).applies)
      throw new Error("kill-switch-applies324"); // owner paused new applications
    const snap = await tx.get(ref);
    if (snap.exists() && !["withdrawn", "rejected"].includes(appStatus387(snap.data().status)))
      throw new Error("duplicate-application"); // i387 canonical: "Declined" reapplies, unknown never duplicates
    // i236 allowlist producer: legacy brandUid/caller extras never stored
    tx.set(ref, { campaignId, campaignTitle: String(f.campaignTitle || "Campaign").slice(0,160),
      pitch: String(f.pitch || "").slice(0,2000), price: 0, // i248 rate is Iftopia-set per million counted views; promoter never declares a price
      platformLink: String(f.platformLink || "").slice(0,300), // i273 required form link actually stored, capped
      platform: ["Facebook","TikTok","YouTube"].includes(String(f.platform || "")) ? String(f.platform) : "", // i402 promoter's chosen platform, admin + proof check
      expectedViews: typeof f.expectedViews === "number" ? f.expectedViews : 0,
      deliveryDate: String(f.deliveryDate || "").slice(0,40), briefVersion: briefVersionOfDoc311(camp309), // i311 computed from campaign snapshot in tx, client string ignored
      creatorUid: uid, status: "applied",
      createdAt: snap.exists() ? snap.data().createdAt : serverTimestamp(), updatedAt: serverTimestamp() });
  }), 8000);
  return id;
}
export const createOrderDoc = (_uid: string, _f: Record<string, unknown>): Promise<string> =>
  Promise.reject(new Error("promoter-only: orders are created by Iftopia ops")); // i232
export const saveSearchDoc = (uid: string, f: Record<string, unknown>) =>
  addDocTo("savedSearches", { ...f, ownerUid: uid });

export async function sendMessageDoc(uid: string, threadKey: string, threadName: string, text: string) {
  const clean239 = text.trim().slice(0, 4000);
  if (!clean239) throw new Error("empty-message");
  const { db } = await import("@/lib/firebase");
  const { doc, collection, runTransaction, serverTimestamp } = await import("firebase/firestore");
  const threadId = `${uid}_${threadKey}`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 140);
  const ref239 = doc(db, "threads", threadId);
  const msgRef239 = doc(collection(db, "threads", threadId, "messages"));
  await timeout(runTransaction(db, async (tx) => { // i239 participants immutable, message+metadata atomic
    const snap = await tx.get(ref239);
    if (!snap.exists()) tx.set(ref239, { ownerUid: uid, participants: [uid], name: threadName.slice(0,160), lastMessage: clean239, updatedAt: serverTimestamp() });
    else {
      const parts = snap.data().participants;
      if (!Array.isArray(parts) || !parts.includes(uid)) throw new Error("thread-not-participant");
      tx.update(ref239, { name: threadName.slice(0,160), lastMessage: clean239, updatedAt: serverTimestamp() });
    }
    tx.set(msgRef239, { senderUid: uid, text: clean239, createdAt: serverTimestamp() });
  }), 8000);
  return threadId;
}
export async function fetchMyThreads(uid: string): Promise<{ id: string; name: string; last: string }[]> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "threads"), where("participants", "array-contains", uid), limit(50))));
    return snap.docs.map((x) => ({ id: x.id, name: String(x.data().name || "Thread"), last: String(x.data().lastMessage || "") }));
  } catch { return []; }
}
export async function fetchThreadMessages(threadId: string, uid = ""): Promise<{ me: boolean; text: string }[]> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, orderBy, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "threads", threadId, "messages"), orderBy("createdAt", "asc"), limit(100))));
    return snap.docs.map((x) => ({ me: uid !== "" && x.data().senderUid === uid, text: String(x.data().text || "") })).filter((m) => m.text);
  } catch { return []; }
}
// ---- i315 username registry + trust-field compatibility ----
// New rules: usernames/{username} = {uid, createdAt} must exist (getAfter)
// whenever a profile username is non-empty; creators trust fields are
// owner-blocked; users.suspended blocks applying / re-publishing and the
// owner cannot clear it. Until those rules deploy, the usernames
// collection is denied by the old catch-all, so every registry claim is
// best-effort: on permission-denied the same write retries WITHOUT the
// registry part (profile save never breaks in the deploy gap; the next
// save after deploy claims). A registry doc owned by someone else is
// NOT best-effort — that blocks with username-taken315.
export const normUsername315 = (v: unknown): string =>
  typeof v === "string" ? v.toLowerCase().replace(/[^a-z0-9_]/g, "") : "";
const validUsername315 = (u: string) => /^[a-z0-9_]{3,30}$/.test(u);
// Top-level creators fields only the platform may set. channels.*.followers
// is the promoter's self-reported per-channel count and is NOT stripped.
const TRUST_FIELDS315 = ["rating", "jobs", "followers", "reach", "avgViews",
  "reviewCount", "reviewsCount", "subscribers"] as const;
function stripTrust315<T extends Record<string, unknown>>(o: T): T {
  const out = { ...o };
  for (const k of TRUST_FIELDS315) delete out[k];
  return out;
}
const isPermissionDenied315 = (e: unknown) =>
  String((e as { code?: string })?.code || "").includes("permission-denied");
// Registry owner uid, null = no registry doc, undefined = could not read
// (old rules deny the collection; caller falls back to creators query).
export async function usernameRegistryOwner315(username: string): Promise<string | null | undefined> {
  const un315 = normUsername315(username);
  if (!validUsername315(un315)) return undefined;
  try {
    const { db } = await import("@/lib/firebase");
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await timeout(getDoc(doc(db, "usernames", un315)), 4000); // i315 public get
    return snap.exists() ? String(snap.data().uid || "") : null;
  } catch { return undefined; }
}
export async function usernameTaken(username: string): Promise<boolean | null> {
  const un315 = normUsername315(username);
  const owner315 = await usernameRegistryOwner315(un315); // i315 registry first
  if (owner315) return true;
  try { // legacy holder without a registry doc yet
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "creators"), where("username", "==", un315), limit(1))), 4000);
    return !snap.empty;
  } catch { return owner315 === null ? false : null; } // registry read OK + absent = free; both unreadable = unknown
}

// Iteration 98: username availability must not claim "free" from the
// reserved list alone — check Firestore, ignoring the owner's own doc.
export async function usernameTakenByOther98(username: string, uid?: string): Promise<boolean | null> {
  const un315 = normUsername315(username);
  const owner315 = await usernameRegistryOwner315(un315); // i315 registry first
  if (owner315) return owner315 !== uid;
  try { // legacy holder without a registry doc yet
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "creators"), where("username", "==", un315), limit(5))), 4000);
    return snap.docs.some((x) => x.id !== uid);
  } catch { return owner315 === null ? false : null; }
}

type Fs315 = typeof import("firebase/firestore");
export type OwnerWriteCtx315 = { prevUsername: string; effectiveUsername: string; suspended: boolean;
  userData324: Record<string, unknown>; // i324 fresh users doc inside the tx (wallet stamp)
  creatorData402: Record<string, unknown>;
  registry402: "claimed" | "owned" | "foreign" | "none" | "skipped" }; // i402 profile-save repair context
// i315 one owner write path for creators/users: claims/releases the
// username registry in the SAME transaction as the profile write, so
// getAfter in the new rules sees it. opts.username undefined = keep the
// existing username (legacy claim); "" = clear + release. strictTaken
// (profile save) throws username-taken315; other writes skip a foreign
// claim and let the rules decide. Registry permission-denied (old rules
// before deploy) retries the write without the registry part.
async function ownerWrite315(uid: string,
  opts: { username?: string; strictTaken?: boolean },
  write: (tx: import("firebase/firestore").Transaction, fs: Fs315,
    db: import("firebase/firestore").Firestore, ctx: OwnerWriteCtx315) => void) {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const attempt315 = (withRegistry: boolean) => timeout(fs.runTransaction(db, async (tx) => {
    const cSnap = await tx.get(fs.doc(db, "creators", uid));
    const uSnap = await tx.get(fs.doc(db, "users", uid));
    const cData = cSnap.exists() ? cSnap.data() : {};
    const uData = uSnap.exists() ? uSnap.data() : {};
    const prevUsername = normUsername315(cData.username)
      || normUsername315(uData.username)
      || normUsername315((uData.profile as Record<string, unknown> | undefined)?.username);
    const effectiveUsername = opts.username !== undefined
      ? normUsername315(opts.username) : prevUsername;
    // All transaction reads first (Firestore forbids read-after-write).
    const reg315 = withRegistry && validUsername315(effectiveUsername)
      ? await tx.get(fs.doc(db, "usernames", effectiveUsername)) : null;
    const old315 = withRegistry && prevUsername && prevUsername !== effectiveUsername
      && validUsername315(prevUsername)
      ? await tx.get(fs.doc(db, "usernames", prevUsername)) : null;
    // i402 a foreign registry claim blocks ONLY an explicit username
    // change. Keeping a legacy handle (profile UI has no username
    // field) must never lock every profile/photo save forever when
    // the registry doc belongs to another uid (old/duplicate account).
    const registry402 = !withRegistry ? "skipped" as const
      : !validUsername315(effectiveUsername) ? "none" as const
      : reg315?.exists() ? (String(reg315.data().uid || "") === uid ? "owned" as const : "foreign" as const)
      : "claimed" as const;
    if (registry402 === "foreign" && opts.username !== undefined
      && opts.strictTaken) throw new Error("username-taken315");
    if (reg315 && !reg315.exists())
      tx.set(fs.doc(db, "usernames", effectiveUsername),
        { uid, createdAt: fs.serverTimestamp() }); // already mine: createdAt untouched
    if (old315?.exists() && String(old315.data().uid || "") === uid)
      tx.delete(fs.doc(db, "usernames", prevUsername)); // i315 release on rename/clear
    write(tx, fs, db, { prevUsername, effectiveUsername,
      suspended: uData.suspended === true, userData324: uData,
      creatorData402: cData, registry402 }); // i324/i402
  }), 20000); // i402 slow phone networks: 8s race reported save-fail while tx still committing
  try { await attempt315(true); }
  catch (e) {
    if ((e as Error)?.message === "username-taken315") throw e; // i315 taken always blocks
    if (!isPermissionDenied315(e)) throw e;
    // Old rules deny usernames/* (pre-deploy gap): re-check taken via the
    // creators fallback, then save without the registry claim.
    if (opts.strictTaken && opts.username) {
      const taken315 = await usernameTakenByOther98(opts.username, uid).catch(() => null);
      if (taken315) throw new Error("username-taken315");
    }
    await attempt315(false);
  }
}

// ---- Iteration 4: profile/packages persistence, pipeline, orders, admin ----
export type ProfileForm = { name: string; username?: string; category: string; district?: string; bio: string; facebook: string; tiktok: string; youtube: string; instagram?: string; portfolio?: PortfolioItem[]; tagline?: string; dob?: string; gender?: string; x?: string; payoutMethod?: string; payoutNumber?: string; [k: string]: unknown };
export type PkgForm = { name: string; price: number; days: number; desc: string; rights?: RightsMap; revisions?: number };

export async function saveCreatorProfile(uid: string, f: ProfileForm, visible: boolean | null, pct: number) {
  const { serverTimestamp } = await import("firebase/firestore");
  // i150 no-wipe: keys the caller did not pass are OMITTED, never written
  // as "" — username/district/instagram/tagline/portfolio survive a save.
  const platforms = [["Facebook", f.facebook], ["TikTok", f.tiktok], ["YouTube", f.youtube], ["Instagram", f.instagram || ""]]
    .filter(([, v]) => v.trim()).map(([k]) => k);
  const socials: Record<string, string> = { facebook: f.facebook, tiktok: f.tiktok, youtube: f.youtube };
  if (f.instagram !== undefined) socials.instagram = f.instagram;
  if (f.x !== undefined) socials.x = f.x;
  const creatorDoc: Record<string, unknown> = {
    uid, // i402 align legacy uid field with doc id (rules identity bind)
    name: f.name.slice(0, 120), category: f.category, bio: f.bio.slice(0, 1000),
    platforms, // i152 no fake Facebook claim when no channel added
    socials, profileComplete: pct, ownerUid: uid, updatedAt: serverTimestamp(), // i150 publicVisible omitted when unknown (fetch failure)
    avatarUrl: typeof (f as Record<string, unknown>).avatarUrl === "string" ? (f as Record<string, unknown>).avatarUrl : "", // i149 removal persists
    categories: Array.isArray((f as Record<string, unknown>).categories) ? (f as Record<string, unknown>).categories : [],
    contentLanguages: Array.isArray((f as Record<string, unknown>).contentLanguages) ? (f as Record<string, unknown>).contentLanguages : [],
    primaryPlatform: typeof (f as Record<string, unknown>).primaryPlatform === "string" ? (f as Record<string, unknown>).primaryPlatform : "",
    channels: (f as Record<string, unknown>).channels && typeof (f as Record<string, unknown>).channels === "object" ? (f as Record<string, unknown>).channels : {},
  };
  if (f.username !== undefined) { const un268 = f.username.toLowerCase().replace(/[^a-z0-9_]/g, "");
    if (un268 && !/^[a-z0-9_]{3,30}$/.test(un268)) throw new Error("invalid-username268");
    const { isReservedUsername } = await import("@/lib/ops18");
    if (un268 && isReservedUsername(un268)) throw new Error("reserved-username268"); // i268 producer never claims reserved handle
    creatorDoc.username = un268; }
  if (f.district !== undefined) creatorDoc.location = f.district;
  if (f.tagline !== undefined) creatorDoc.tagline = f.tagline;
  if (f.portfolio !== undefined) creatorDoc.portfolio = normalisePortfolio(f.portfolio);
  if (visible !== null) creatorDoc.publicVisible = visible;
  // i315 trust fields never written by the owner (rules block them too);
  // the nested users.profile copy is stripped the same way.
  const cleanCreator315 = stripTrust315(creatorDoc);
  const profileCopy315 = stripTrust315({ ...(f as Record<string, unknown>) });
  delete profileCopy315.avatarUrl; // i402 photo data-URL lives once (creators), not duplicated in users.profile
  if (f.username !== undefined) profileCopy315.username = normUsername315(f.username);
  const userDoc: Record<string, unknown> = { profile: profileCopy315, profileComplete: pct };
  if (f.username !== undefined) userDoc.username = normUsername315(f.username); // i315 users copy never goes stale on rename
  if (visible !== null) userDoc.publicVisible = visible;
  // i315 atomic creators+users+username-registry in one transaction.
  // Username not passed (current profile UI has no username field):
  // the existing handle is claimed for legacy accounts. Passed empty:
  // cleared + registry released. Taken by another uid: username-taken315.
  const { isReservedUsername: reserved402 } = await import("@/lib/ops18");
  await ownerWrite315(uid, { username: f.username, strictTaken: true },
    (tx, fs, db, ctx) => {
      if (f.username === undefined && ctx.effectiveUsername) {
        // i402 only a valid, non-reserved, registry-owned handle may
        // stay on the public doc. Invalid/reserved/foreign/unclaimed
        // legacy handles made rules deny EVERY save (incl. photo);
        // remove the poisoned field (users copy keeps the value, so a
        // later save can re-claim once rules/registry allow).
        if (validUsername315(ctx.effectiveUsername) && !reserved402(ctx.effectiveUsername)
            && (ctx.registry402 === "claimed" || ctx.registry402 === "owned"))
          cleanCreator315.username = ctx.effectiveUsername;
        else cleanCreator315.username = fs.deleteField();
      }
      // i402 legacy private fields on the PUBLIC creators doc denied
      // every merged update; delete them here (they belong in users).
      for (const k402 of ["email","phone","contactPhone","payoutWallet177","payoutWallet","account","holderName","password","earnings","balance","availableCents","pendingCents","paidCents","payoutReservedCents234","termsVersion281","termsAcceptedAt281","ageAttested","ageAttestedAt"])
        if (k402 in ctx.creatorData402) cleanCreator315[k402] = fs.deleteField();
      // i402 legacy over-cap tagline/fromPrice also poisoned merged updates.
      if (typeof ctx.creatorData402.tagline === "string" && ctx.creatorData402.tagline.length > 200)
        cleanCreator315.tagline = ctx.creatorData402.tagline.slice(0, 200);
      if (typeof ctx.creatorData402.fromPrice === "number"
          && (ctx.creatorData402.fromPrice < 0 || ctx.creatorData402.fromPrice > 1000000))
        cleanCreator315.fromPrice = Math.min(1000000, Math.max(0, ctx.creatorData402.fromPrice));
      // i402 publicVisible=true without verified denied every save;
      // visibility is verification-granted, so unpoison to hidden.
      const verified402 = ctx.creatorData402.verified === true || ctx.userData324.verified === true;
      if (!verified402 && (cleanCreator315.publicVisible === true
          || ctx.creatorData402.publicVisible === true || ctx.userData324.publicVisible === true)) {
        cleanCreator315.publicVisible = false;
        userDoc.publicVisible = false;
      }
      // i402 legacy over-cap users fields poisoned merged updates.
      if (typeof ctx.userData324.contactPhone === "string" && ctx.userData324.contactPhone.length > 20)
        userDoc.contactPhone = ctx.userData324.contactPhone.slice(0, 20);
      // termsVersion281 is immutable in rules: never rewrite it here.
      if (ctx.suspended) { // i315 suspended can never re-publish via a stale tab; save still succeeds, stays hidden
        cleanCreator315.publicVisible = false;
        userDoc.publicVisible = false;
      }
      tx.set(fs.doc(db, "creators", uid), stripUndefined311(cleanCreator315), { merge: true }); // i311 undefined never reaches Firestore
      tx.set(fs.doc(db, "users", uid), stripUndefined311(userDoc), { merge: true });
    });
}
export async function fetchMyCreator(uid: string): Promise<Record<string, unknown> | null> {
  try {
    const { db } = await import("@/lib/firebase");
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await timeout(getDoc(doc(db, "creators", uid)));
    if (snap.exists()) return snap.data();
    const u = await timeout(getDoc(doc(db, "users", uid)));
    return u.exists() ? u.data() : null;
  } catch { return null; }
}
export async function requestVerification(uid: string) {
  // i315 ownerWrite315: legacy username registry claimed in the same tx,
  // so this creators write is not denied by the getAfter rule.
  await ownerWrite315(uid, {}, (tx, fs, db) => {
    tx.set(fs.doc(db, "users", uid), { verificationStatus: "pending", verificationRequestedAt: fs.serverTimestamp() }, { merge: true });
    // i384 request time on creators too (admin queue ages/orders by it,
    // was account signup) + stale appeal cleared on a fresh request
    tx.set(fs.doc(db, "creators", uid), { verificationStatus: "pending",
      verificationRequestedAt: fs.serverTimestamp(), verificationAppeal: null }, { merge: true });
  });
}
export async function savePackages(uid: string, rawPkgs: PkgForm[]) {
  const pkgs = rawPkgs.map((p) => ({ ...p, revisions: normaliseRevisionsIncluded(p.revisions) }));
  const fromPrice = pkgs.length ? Math.min(...pkgs.map((p) => p.price || 0)) : 0;
  await ownerWrite315(uid, {}, (tx, fs, db) => { // i315 registry claim rides along, atomic packages
    tx.set(fs.doc(db, "creators", uid), { packages: pkgs, fromPrice, updatedAt: fs.serverTimestamp() }, { merge: true });
    tx.set(fs.doc(db, "users", uid), { packages: pkgs }, { merge: true });
  });
}

// i236 duplicate audit guard: legacy duplicate docs for one campaign
// collapse to deterministic/live record in UI (server id already unique).
export function dedupeApps236(items: AppDoc[]): AppDoc[] {
  const by = new Map<string, AppDoc>();
  for (const a of items) { const k = a.campaignId || a.id, old = by.get(k);
    const score = (x: AppDoc) => (x.id.startsWith("app-") ? 2 : 0) + (/withdraw|reject|declin/i.test(x.status) ? 0 : 1);
    if (!old || score(a) > score(old)) by.set(k, a); }
  return [...by.values()];
}
export type AppDoc = { id: string; campaignId: string; campaignTitle: string; creatorUid: string; creatorName: string; status: string; quote: number; expectedViews: string; reason?: string; pitch?: string; audience402?: string; avgViews402?: string; pitchChips402?: string[]; orderId?: string; platformLink?: string; deliveryDate?: string; shortlisted308?: boolean; briefVersion?: string; createdAt?: string; statusMissing402?: boolean }; // i402 admin recovery flag
function mapApp(id: string, d: Record<string, unknown>): AppDoc {
  const s = (k: string, fb = "") => (typeof d[k] === "string" ? (d[k] as string) : fb);
  return { id, campaignId: s("campaignId"), campaignTitle: s("campaignTitle", "Campaign"), creatorUid: s("creatorUid"), creatorName: s("creatorName", "Creator"), status: appStatus387(s("status")) || s("status").trim().toLowerCase() || "applied", /* i387 canonical waiting/selected/rejected/withdrawn; unknown stays visible as-is */ quote: typeof d.quote === "number" ? d.quote : typeof d.price === "number" ? d.price : 0, expectedViews: String(d.expectedViews ?? ""), reason: s("reason") || s("rejectionReason"), pitch: s("pitch"), audience402: s("audience402") || (s("pitch").match(/^Audience (.+?) · Average views /)?.[1] ?? ""), avgViews402: s("avgViews402") || (s("pitch").match(/Average views (.+?) · /)?.[1] ?? ""), pitchChips402: Array.isArray(d.pitchChips402) ? d.pitchChips402.map(String) : s("pitch").split(" · ").slice(2), orderId: s("orderId"), platformLink: channelLinkNorm402r51(d.platformLink), deliveryDate: searchTraceNorm402r48(d.deliveryDate) /* i402r49 */, shortlisted308: d.shortlisted308 === true, briefVersion: s("briefVersion") || undefined, createdAt: isoOf311(d.createdAt) || undefined, statusMissing402: !s("status").trim() }; // i402 missing status LOOKS waiting above but store refuses it — admin needs the truth to offer recovery
}
async function queryApps(field: string, uid: string): Promise<AppDoc[]> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "applications"), where(field, "==", uid), limit(100))));
    return dedupeApps236(snap.docs.map((x) => mapApp(x.id, x.data())));
  } catch { return []; }
}
export const fetchMyApplications = (uid: string) => queryApps("creatorUid", uid);
export async function updateApplicationStatus(id: string, status: string) {
  if (status !== "withdrawn") throw new Error("promoter-can-only-withdraw"); // i226 selection is private ops/admin
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => { // i311 selected withdraw would orphan slot+order
    const snap = await tx.get(doc(db, "applications", id));
    if (!snap.exists()) throw new Error("application-not-found");
    const cur311 = appStatus387(snap.data().status); // i387 variants canonical
    if (cur311 === "selected") throw new Error("application-selected-cannot-withdraw311");
    if (cur311 !== "applied") // i315 waiting only; shortlist flag never revives rejected
      throw new Error("application-not-withdrawable311");
    tx.update(doc(db, "applications", id), { status, updatedAt: serverTimestamp() });
  }), 8000);
}

// i239 admin selection: slot reservation + selected + exactly one order +
// two-way application/order link + audit in ONE transaction. Applying
// never consumes a slot; concurrent selections serialize on campaign doc.
export async function selectApplication239(adminUid: string, applicationId: string,
  opts311?: { overrideBrief311?: boolean; unfundedOverrideReason334?: string }): Promise<string> {
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp, collection, query,
    where, limit } = await import("firebase/firestore"); // i387 drift count
  const appRef = doc(db, "applications", applicationId);
  const baseOrderId314 = `ord-${applicationId}`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 130);
  let orderId = baseOrderId314; // i314 may gain -rN suffix if a cancelled order exists
  await timeout(runTransaction(db, async (tx) => {
    const appSnap = await tx.get(appRef);
    if (!appSnap.exists()) throw new Error("application-not-found");
    const app = appSnap.data();
    if (appStatus387(app.status) === "selected") {
      // i402r24 A1: idempotent retry must VERIFY the linked order
      // in-tx — selected+orderId alone returned Done even when the
      // order was missing/mismatched/cancelled (false success, the
      // promoter stranded with no usable order).
      const linkedId402r24 = typeof app.orderId === "string"
        ? app.orderId.trim() : "";
      if (!linkedId402r24) throw new Error("selected-order-broken402r24");
      const linkedSnap402r24 = await tx.get(doc(db, "orders", linkedId402r24));
      const linked402r24 = linkedSnap402r24.exists()
        ? linkedSnap402r24.data() : null;
      if (!linked402r24
          || String(linked402r24.applicationId || "") !== applicationId
          || String(linked402r24.campaignId || "") !== String(app.campaignId || "")
          || String(linked402r24.creatorUid || "") !== String(app.creatorUid || "")
          || ["cancelled", "canceled", "rejected", "declined",
            "expired", "withdrawn"].includes(
            normStatus98(String(linked402r24.status || ""))))
        throw new Error("selected-order-broken402r24");
      orderId = linkedId402r24; return; } // verified idempotent retry
    if (appStatus387(app.status) !== "applied") throw new Error("application-not-selectable"); // i387 "Applied"/"pending" decidable
    const campRef = doc(db, "campaigns", String(app.campaignId || ""));
    const campSnap = await tx.get(campRef);
    if (!campSnap.exists()) throw new Error("campaign-not-found");
    const camp = campSnap.data();
    // i386 canonical status, fail closed: "Closed"/"Paused"/
    // "archived" used to slip the raw blocklist and stay selectable;
    // missing status keeps the legacy live meaning.
    if (campaignStatus386(camp.status, true) !== "live")
      throw new Error("campaign-not-open");
    const dlSel387 = deadlineState387(camp.deadlineDate, todayDhaka314());
    if (dlSel387 === "passed") throw new Error("campaign-deadline-passed"); // i309
    if (dlSel387 === "invalid") throw new Error("campaign-deadline-invalid"); // i387
    // i334+i376 unfunded/partial selection = warn + override with an
    // audited reason. Truth comes from the campaignFunding RECORD read
    // in-tx, never the bare funded flag (a legacy/manual label with $0
    // recorded must not bypass the override at the store layer).
    const fundSnap376 = await tx.get(doc(db, "campaignFunding", String(app.campaignId || "")));
    // i402r24 A2 one funded truth: UI total = instalments377 sum
    // (attachFunding334); select read only top-level amountCents, so
    // a drifted mirror said Funded in UI but blocked here (or the
    // reverse bypass). Same derivation both places now.
    const fundInst402r24 = fundSnap376.exists()
      ? mapFundingInstalments377(fundSnap376.data().instalments377,
          fundSnap376.data()) : [];
    const fundRec376 = fundSnap376.exists()
      ? { amountCents: fundInst402r24.length
            ? fundingInstalmentsTotal377(fundInst402r24)
            : (Number.isInteger(fundSnap376.data().amountCents)
              ? Number(fundSnap376.data().amountCents) : 0),
          receivedDate: String(fundSnap376.data().receivedDate || ""),
          method: String(fundSnap376.data().method || ""),
          reference: String(fundSnap376.data().reference || "") } : null;
    const unfundedReason334 = String(opts311?.unfundedOverrideReason334 || "").trim();
    if (fundedTruth334({ budgetCents: Number.isInteger(camp.budgetCents)
          ? Number(camp.budgetCents) : Math.round((Number(camp.budget) || 0) * 100),
        fundedFlag: camp.funded, record: fundRec376 }).state !== "funded"
        && unfundedReason334.length < 3)
      throw new Error("unfunded-override-required334");
    const appBv311 = String(app.briefVersion || "");
    if (appBv311.startsWith("bv2-") && appBv311 !== briefVersionOfDoc311(camp) && !opts311?.overrideBrief311)
      throw new Error("brief-changed-since-application"); // i311 terms changed after apply; admin confirms override
    const capacity = Number.isFinite(Number(camp.creatorsNeeded)) ? Math.floor(Number(camp.creatorsNeeded)) : 0;
    const counter387 = Number.isInteger(camp.selectedCount239) ? Number(camp.selectedCount239)
      : Number.isFinite(Number(camp.selected)) ? Math.floor(Number(camp.selected)) : 0; // i309 legacy selected counts too
    // i387 counter drift guard: selectedCount239 is trusted for the
    // slot cap, so a drifted-low counter (manual edit, legacy doc,
    // lost increment) would over-select past slots/budget. Count
    // real selected applications in-tx (bounded at capacity+1) and
    // take the HIGHER figure; the write below heals the counter.
    let counted387 = 0;
    let existingCap402r27 = 0; // i402r27 A9 live-order cap sum
    if (capacity > 0) {
      const txGet387 = tx.get as unknown as (q: unknown) =>
        Promise<{ docs: { id: string;
          data: () => Record<string, unknown> }[] }>;
      // i402r9 padded spellings (" selected") are canonically
      // selected but the old exact-match list missed them, so a
      // drifted-low counter + padded doc overfilled the slots.
      const selSnap387 = await txGet387(query(collection(db, "applications"),
        where("campaignId", "==", String(app.campaignId || "")),
        where("status", "in", expandedStatusVariants402r9(["selected"])),
        limit(capacity + 1)));
      counted387 = selSnap387.docs
        .filter((x) => appStatus387(x.data().status) === "selected").length;
      // i402r9 orders floor + same-promoter guard: a selected doc in
      // an unknown spelling (or a legacy duplicate application doc
      // for the same promoter+campaign) still minted an order, so
      // non-excluded orders are a slot floor, and this promoter
      // holding any other live order / selected application on the
      // campaign blocks a second selection (double slot + double
      // cap for one promoter). Cancelled orders never block
      // reselection (i314 -rN path unchanged).
      const excluded402r9 = ["cancelled", "canceled", "rejected",
        "declined", "expired", "withdrawn"];
      const liveOrder402r9 = (d: Record<string, unknown>) =>
        !excluded402r9.includes(normStatus98(String(d.status || "")));
      const campOrders402r9 = await txGet387(query(
        collection(db, "orders"),
        where("campaignId", "==", String(app.campaignId || "")),
        limit(Math.max(501, capacity + 1))));
      counted387 = Math.max(counted387, campOrders402r9.docs
        .filter((x) => liveOrder402r9(x.data())).length);
      // i402r27 A9: cap already committed to live orders (recorded
      // cap, legacy fallback = recorded amount) for the budget guard.
      existingCap402r27 = campOrders402r9.docs
        .filter((x) => liveOrder402r9(x.data()))
        .reduce((sum402r27, x) => { const od402r27 = x.data();
          return sum402r27 + (Number.isInteger(od402r27.capCents309)
            && Number(od402r27.capCents309) > 0
            ? Number(od402r27.capCents309) : centsOf250(od402r27)); }, 0);
      const myOrders402r9 = await txGet387(query(
        collection(db, "orders"),
        where("creatorUid", "==", String(app.creatorUid || "")),
        where("campaignId", "==", String(app.campaignId || "")),
        limit(20)));
      const myApps402r9 = await txGet387(query(
        collection(db, "applications"),
        where("creatorUid", "==", String(app.creatorUid || "")),
        where("campaignId", "==", String(app.campaignId || "")),
        limit(20)));
      if (myOrders402r9.docs.some((x) => liveOrder402r9(x.data())
            && String(x.data().applicationId || "") !== applicationId)
          || myApps402r9.docs.some((x) => x.id !== applicationId
            && appStatus387(x.data().status) === "selected"))
        throw new Error("promoter-already-selected402r9");
    }
    const heal388 = selectedHeal388(counter387, counted387); // i388 named in audit below
    const selected = heal388.selected;
    if (capacity <= 0 || selected >= capacity) throw new Error("campaign-full");
    // i383 legacy campaign whose budget < slots would mint a $0-cap
    // order (promoter works, approve blocked above $0): refuse select
    // until budget/slots are fixed, instead of stranding the promoter.
    const budgetCents383 = Number.isInteger(camp.budgetCents)
      ? Number(camp.budgetCents) : Math.round((Number(camp.budget) || 0) * 100);
    if (budgetCents383 < capacity) throw new Error("campaign-cap-zero383");
    // i402r27 A9: a legacy campaign with rate <= 0 / non-finite minted
    // an order that could never earn (approve formula = $0 forever);
    // and slots/budget edited after earlier selections could make
    // live cap-sum + this new cap exceed the whole campaign budget.
    // Refuse both here, amounts named, before any order exists.
    const rateCents402r27 = Number.isInteger(camp.rateCents) && Number(camp.rateCents) > 0 ? Number(camp.rateCents)
      : Number.isInteger(camp.ratePerMillionCents) && Number(camp.ratePerMillionCents) > 0 ? Number(camp.ratePerMillionCents)
      : Number.isFinite(Number(camp.ratePerMillion)) ? Math.round(Number(camp.ratePerMillion) * 100) : 0;
    if (!Number.isFinite(rateCents402r27) || rateCents402r27 <= 0)
      throw new Error(`select-rate-invalid402r27|${budgetCents383}|${capacity}`);
    const newCap402r27 = Math.floor(budgetCents383 / capacity);
    if (existingCap402r27 + newCap402r27 > budgetCents383)
      throw new Error(`select-cap-over-budget402r27|${existingCap402r27}|${newCap402r27}|${budgetCents383}`);
    // i314 a cancelled order (cancel approved / dispute closed) must not
    // block reselection forever: supersede it with a fresh order id.
    for (let r314 = 1; ; r314++) {
      const cand314 = r314 === 1 ? baseOrderId314 : `${baseOrderId314}-r${r314}`;
      const candSnap314 = await tx.get(doc(db, "orders", cand314));
      if (!candSnap314.exists()) { orderId = cand314; break; }
      const candStatus314 = String(candSnap314.data().status || "").toLowerCase();
      if (!["cancelled", "canceled", "rejected", "declined", "expired", "withdrawn"].includes(candStatus314) || r314 >= 6)
        throw new Error("order-already-exists");
    }
    const orderRef = doc(db, "orders", orderId);
    // i402r27 ghost select: empty creatorUid / missing promoter user
    // doc minted an order nobody can ever be paid for. Fail closed.
    if (!String(app.creatorUid || "").trim())
      throw new Error("select-ghost-promoter402r27");
    const userSnap314 = await tx.get(doc(db, "users", String(app.creatorUid || "")));
    if (!userSnap314.exists()) throw new Error("select-ghost-promoter402r27");
    // i319 (0.6) suspended promoter can never be selected, even if they
    // applied before suspension; rules mirror this cross-doc check.
    if (userSnap314.exists() && userSnap314.data().suspended === true)
      throw new Error("promoter-suspended-select319");
    // i402r24 A3 kill-switch preflight: deciding an existing
    // application is never blocked by paused payouts/withdraws
    // (owner can still select), but minting liability while money
    // legs are paused must be visible in the audit, not silent.
    const killSnap402r24 = await tx.get(doc(db, "siteConfig", "killSwitch324"));
    const killNote402r24 = killPaused402(
        killSnap402r24.exists() ? killSnap402r24.data() : null, "payouts")
      ? " kill-payouts-paused402r24" : "";
    const promoterName314 = String(userSnap314.data()?.name || app.creatorName || "Promoter");
    const promoterUsername314 = String(userSnap314.data()?.username || "");
    tx.update(campRef, { selectedCount239: selected + 1, updatedAt: serverTimestamp() });
    tx.update(appRef, { status: "selected", orderId, selectedAt: serverTimestamp(), updatedAt: serverTimestamp() });
    tx.set(orderRef, { applicationId, campaignId: String(app.campaignId), campaignTitle: String(app.campaignTitle || camp.title || "Campaign"),
      title: String(camp.title || app.campaignTitle || "Logo promotion order"), creatorUid: String(app.creatorUid),
      creatorName: promoterName314, creatorUsername: promoterUsername314, status: "selected", amountCents: 0,
      deadlineDate314: String(camp.deadlineDate || ""), deliveryDate: String(app.deliveryDate || camp.deadlineDate || ""),
      desc314: String(camp.desc || camp.brief || "").slice(0, 4000),
      ...(camp.assetPack ? { assetPack314: camp.assetPack } : {}),
      ...(camp.rights ? { rights: normalizeRights(camp.rights) } : {}), // i314 snapshot terms/logo so pause/close never strands promoter
      ratePerMillionCents239: rateCents402r27, // i402r27 A9 validated > 0 above (i309 legacy decimal rate included)
      countedViews: 0, proofLink: "", brand311: String(camp.brand || ""), platform311: String(app.platform || camp.platform || ""), // i402 chosen platform, fallback campaign list
      // i338 (1.3) promoter's own expected views snapshot for the >3x
      // verdict warning; additive, absent on legacy orders.
      ...(typeof app.expectedViews === "number" && app.expectedViews > 0
        ? { expectedViews338: Math.floor(app.expectedViews) } : {}),
      briefVersion311: briefVersionOfDoc311(camp), paidCents311: 0,
      capCents309: newCap402r27, // i402r27 A9 cap-sum checked vs budget above
      createdAt: serverTimestamp(), updatedAt: serverTimestamp() }); // i311 snapshots + per-slot cap from integer cents
    // i319 audit id keyed by ORDER, not application: reselection after a
    // cancelled order (-rN) previously collided with the first selection's
    // audit doc, and auditLogs update is rules-denied, killing the whole tx.
    tx.set(doc(db, "auditLogs", `audit-select-${hash311(orderId)}`),
      { actorUid: adminUid, actor: "admin", action: "application.select239", target: applicationId,
        detail: `order ${orderId} slot ${selected + 1}/${capacity}`
          + heal388.detail // i388 drift correction never silent
          + (unfundedReason334 ? ` unfunded-override334: ${cutSafe384(unfundedReason334, 300)}` : "")
          + killNote402r24,
        createdAt: serverTimestamp() }); // i334 override reason audited in-tx
  }), 8000);
  return orderId;
}

// i402 multi-link proof (owner lock 2026-12-19): max 20 video links
// per order, views summed across links, amount capped at the campaign
// max per promoter (capCents309), links accepted until campaign
// deadline. Legacy single proofLink reads as a one-link list.
export type ProofLink402 = { url: string; platform: string; id: string; countedViews: number };
export const PROOF_LINKS_MAX402 = 20;
export function normalizeProofLinks402(raw: unknown, legacyLink = ""): ProofLink402[] {
  const out: ProofLink402[] = []; const seen = new Set<string>();
  const push = (urlRaw: unknown, countedRaw: unknown) => {
    const parsed = parseProofLink314(String(urlRaw || ""));
    if (!parsed) return;
    const key = parsed.platform + ":" + parsed.id;
    if (seen.has(key) || out.length >= PROOF_LINKS_MAX402) return;
    seen.add(key);
    // i402r38 https proof canonical: i100 https-only guard was dropped in
    // the multi-link rewrite; FB/TikTok-short canonical kept raw http://
    // (accepted but never viewable). Upgrade here so every surface
    // (admin card/registry, promoter list, stored doc) sees https.
    out.push({ url: parsed.canonical.replace(/^http:\/\//i, "https://"), platform: parsed.platform, id: parsed.id,
      countedViews: Number.isInteger(countedRaw) && Number(countedRaw) > 0 ? Number(countedRaw) : 0 });
  };
  if (Array.isArray(raw)) for (const x of raw) {
    if (x && typeof x === "object") push((x as Record<string, unknown>).url, (x as Record<string, unknown>).countedViews);
    else push(x, 0);
  }
  if (!out.length && legacyLink) push(legacyLink, 0);
  return out;
}
export const proofLinksOf402 = (d: Record<string, unknown>): ProofLink402[] => {
  const links402r36 = normalizeProofLinks402(d.proofLinks
    ?? (d.proof && typeof d.proof === "object" ? (d.proof as Record<string, unknown>).links402 : undefined),
    proofLinkTruth402r25(d));
  // i402r36 divergent truth: proofLink (the card/registry truth) not
  // inside proofLinks (stale list after a single-link correction /
  // legacy write) was never author-checked or registry-claimed on
  // approve — only the stale extras were. Prepend the truth link so
  // EVERY surface judges the same set (21 only in divergent legacy;
  // submission cap stays 20 in updateOrder).
  const truth402r36 = normalizeProofLinks402(
    [{ url: proofLinkTruth402r25(d) }])[0];
  if (truth402r36 && !links402r36.some((l) =>
      l.platform === truth402r36.platform && l.id === truth402r36.id))
    return [truth402r36, ...links402r36];
  return links402r36;
}
export type OrderDoc = { id: string; title: string; withName: string; status: string; amount: number; creatorUid: string; proofLink: string; proofLinks?: ProofLink402[]; deadlineDate314?: string; creatorUsername: string; rights?: RightsMap; rightsFrozenAt?: string; proof?: ProofState; deliveryDate?: string; ratePerMillion?: number; countedViews?: number; campaignId?: string; applicationId?: string; amountCents?: number; revisionsIncluded: number; revisions: RevisionRequest[]; extensions: ExtensionRequest[]; campaignTitle?: string; adminNote?: string; adminNote319?: string; adminNoteHistory402r44?: { note: string; at: string; views: number; amountCents: number; approve: boolean }[]; adminFlag?: string; viewLedger308?: { date: string; views: number; note: string }[]; cancelRequestStatus?: string; capCents309?: number; paidCents311?: number; lastPayoutId311?: string; brand311?: string; platform311?: string; createdAt?: string; proofVersions324?: ProofVersion324[]; expectedViews338?: number; logoLink338?: string; recount341?: { status: string; note: string; at: string }; recountHistory385?: { status: string; note: string; at: string; prevStatus: string; prevAmountCents386?: number; newAmountCents386?: number; registry387?: string; prevViews402r19?: number; newViews402r19?: number }[]; revisionHistory387?: { note: string; at: string; prevStatus: string; amountCents: number }[]; proofApprovedAt308?: string; proofSubmittedAt402?: string; amountKnown402r25?: boolean; proofStatus402r50?: string }; // i402r50 legacy proof.status, admin display only // i324 (0.2) version history; i338 (1.3) expected-views snapshot + logo thumbnail
// i402r46 adminFlag was a dead field: no writer anywhere, never shown
// on the admin order card, yet in ADMIN_SEARCH_KEYS380 — a legacy/manual
// value matched search invisibly (phantom match, no way to see/clear).
// Fix: card now displays it (page.tsx); whitespace-only normalises away
// so no blank flag line/search noise. Setting/clearing stays owner call.
// i402r46-pure-start (adminFlag normalise; selftest sims)
export function adminFlagNorm402r46(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const t402r46 = raw.trim();
  return t402r46 ? t402r46 : undefined;
}
// i402r46-pure-end
// i402r47 brand311/platform311 were searchable but never shown on the
// admin order card (phantom match when title differs from brand), and
// lastPayoutId311 (written at payout allocation) was neither shown nor
// searchable — paid badge named the amount but not which payout paid it.
// Fix: card shows Brand/Platform + Last payout id; id joins search keys;
// whitespace-only values normalise away like adminFlag.
// i402r47-pure-start (order trace normalise; selftest sims)
export function orderTraceNorm402r47(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const t402r47 = raw.trim();
  return t402r47 ? t402r47 : undefined;
}
// i402r47-pure-end
// i402r48 verificationStatus (promoter card showed only the verified
// badge), cancelRequestStatus approved/rejected (only "requested"
// showed), reporterUid (report card) and senderUid (contact card,
// guest badge only) were searchable but never displayed — phantom
// matches with no visible reason. Fix: cards show the value;
// whitespace-only normalises away like adminFlag/order trace.
// i402r48-pure-start (search trace normalise; selftest sims)
export function searchTraceNorm402r48(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const t402r48 = raw.trim();
  return t402r48 ? t402r48 : undefined;
}
// i402r48-pure-end
// i402r50 three display gaps: campaign desc was searchable but shown
// only inside Edit/preview (card never named the brief promoters work
// under); socials rendered key + host only, so the actual handle/URL
// value that search matched stayed invisible; legacy proof.status is
// not in ProofState and no writer sets it, yet admin search indexes
// it — a legacy "submitted" with no link read as "Not yet" on the
// card. Fix is display/normalise only: brief + socials trim/blank-
// drop in the admin mappers, proof status surfaces as its own
// admin-only field; no money path, approve gate or writer changes.
// i402r50-pure-start (brief/socials/proof-status normalise; selftest sims)
export function briefTextNorm402r50(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const t402r50 = raw.trim();
  return t402r50 ? t402r50 : undefined;
}
export function socialsNorm402r50(raw: unknown): Record<string, string> {
  const out402r50: Record<string, string> = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return out402r50;
  for (const [k402r50, v402r50] of Object.entries(
      raw as Record<string, unknown>)) {
    const t402r50 = briefTextNorm402r50(v402r50);
    if (t402r50) out402r50[k402r50] = t402r50;
  }
  return out402r50;
}
export function proofStatusNorm402r50(raw: unknown): string | undefined {
  return briefTextNorm402r50(raw);
}
// i402r50-pure-end
// i402r51 two display gaps: application platformLink is in
// ADMIN_SEARCH_KEYS380 yet the admin card rendered only the words
// "Channel link" — no value, no host/warn chip, so a search match
// on the handle stayed invisible and a lookalike host hid behind
// the label; mapper also kept surrounding whitespace. Campaign
// assetPack colour/tagline/donts existed only inside the Edit
// form (card showed just the logo thumb), so the terms promoters
// work under were invisible without opening Edit. Fix is
// display/normalise only: channel link trim/blank-drop in mapApp,
// asset pack re-trimmed in the admin campaign mapper (shape kept,
// blank fields stay "" so Edit/validate never see undefined), card
// shows value + host chip and a collapsed logo-pack details; no
// writer, money path or approve gate changes.
// i402r51-pure-start (channel-link/asset-pack normalise; selftest sims)
export function channelLinkNorm402r51(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const t402r51 = raw.trim();
  return t402r51 ? t402r51 : undefined;
}
export function assetPackNorm402r51(raw: unknown):
    { logoLink: string; colour: string; tagline: string;
      donts: string } | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return undefined;
  const o402r51 = raw as Record<string, unknown>;
  const pack402r51 = {
    logoLink: channelLinkNorm402r51(o402r51.logoLink) || "",
    colour: channelLinkNorm402r51(o402r51.colour) || "",
    tagline: channelLinkNorm402r51(o402r51.tagline) || "",
    donts: channelLinkNorm402r51(o402r51.donts) || "" };
  if (!pack402r51.logoLink && !pack402r51.colour
      && !pack402r51.tagline && !pack402r51.donts) return undefined;
  return pack402r51;
}
// i402r51-pure-end
// i402r52 helpers live inside the i380 pure block below (search extraction).
// i319 (0.8) adminNote/adminFlag are admin-only surface: promoter-facing
// reads never carry them in the mapped object (internal notes now live in
// the admin-only adminNotes collection; legacy order.adminNote values are
// promoter-visible outcome/revision text only — see resolveDispute308).
// i391 admin never sees a fake demo state for a missing-status order
function mapOrder(id: string, d: Record<string, unknown>, admin319 = false): OrderDoc {
  const s = (k: string, fb = "") => (typeof d[k] === "string" ? (d[k] as string) : fb);
  return { id, title: s("packageName", s("title", "Logo promotion order")), withName: s("creatorName", "Creator"), status: s("status") || (admin319 ? "unknown (no status)" : "demo-pending-payment"), amount: Number.isInteger(d.amountCents) ? Number(d.amountCents) / 100 : typeof d.amount === "number" ? d.amount : 0, amountCents: Number.isInteger(d.amountCents) ? Number(d.amountCents) : undefined, amountKnown402r25: moneyKnown402r25(d), applicationId: s("applicationId") || undefined, creatorUid: s("creatorUid"), proofLink: linkValueNorm402r52(d.proofLink) || "" /* i402r52 trim/blank-drop */, proofLinks: proofLinksOf402(d), deadlineDate314: s("deadlineDate314") || undefined, creatorUsername: searchTraceNorm402r48(d.creatorUsername) || "" /* i402r49 */, rights: d.rights ? normalizeRights(d.rights) : undefined, rightsFrozenAt: s("rightsFrozenAt"), proof: (admin319 ? proofNorm402r53(d.proof) : d.proof) as ProofState | undefined, /* i402r53 admin links trimmed string-only, promoter path unchanged */ deliveryDate: s("deliveryDate") || undefined, ratePerMillion: typeof d.ratePerMillion === "number" && Number.isFinite(d.ratePerMillion) && d.ratePerMillion > 0 ? d.ratePerMillion
      : Number.isInteger(d.ratePerMillionCents239) && Number(d.ratePerMillionCents239) > 0 ? Number(d.ratePerMillionCents239) / 100 : undefined, // i308 order stores cents239
      countedViews: typeof d.countedViews === "number" && Number.isFinite(d.countedViews) ? Math.max(0, d.countedViews) : undefined, campaignId: s("campaignId") || undefined, revisionsIncluded: normaliseRevisionsIncluded(d.revisionsIncluded), revisions: normaliseRevisions(d.revisionRequests), extensions: normaliseExtensions(d.extensionRequests), campaignTitle: s("campaignTitle") || undefined,
    adminNote: admin319 ? s("adminNote") || undefined : undefined,
    adminFlag: admin319 ? adminFlagNorm402r46(d.adminFlag) : undefined, // i319 admin-only; i402r46 trim/blank-drop
    proofStatus402r50: admin319 ? proofStatusNorm402r50(
      (d.proof && typeof d.proof === "object"
        ? (d.proof as Record<string, unknown>).status : undefined))
      : undefined, // i402r50 legacy proof.status display only, never a gate
    cancelRequestStatus: searchTraceNorm402r48(d.cancelRequestStatus), // i402r48 trim/blank-drop
    capCents309: Number.isInteger(d.capCents309) ? Math.max(0, Number(d.capCents309)) : undefined,
    paidCents311: Number.isInteger(d.paidCents311) ? Math.max(0, Number(d.paidCents311)) : 0,
    lastPayoutId311: orderTraceNorm402r47(d.lastPayoutId311), brand311: orderTraceNorm402r47(d.brand311),
    platform311: orderTraceNorm402r47(d.platform311), // i402r47 trim/blank-drop
    createdAt: isoOf311(d.createdAt) || undefined, // i402r54 was swallowed by r47 line comment
    proofSubmittedAt402: isoOf311(d.proofSubmittedAt402) || undefined, // i402r54 proof age/submitted truth
    proofVersions324: admin319 ? proofVersionLinksNorm402r53(mapProofVersions324(d.proofVersions324)) : mapProofVersions324(d.proofVersions324), // i324 tolerant; i402r53 admin blank/padded version links normalised
    expectedViews338: typeof d.expectedViews338 === "number" && d.expectedViews338 > 0
      ? Math.floor(d.expectedViews338) : undefined, // i338 (1.3)
    logoLink338: normaliseAssetPack(d.assetPack314)?.logoLink || undefined, // i338 logo snapshot thumb
    revisionHistory387: Array.isArray(d.revisionHistory387)
      ? (d.revisionHistory387 as Record<string, unknown>[])
          .filter((x) => x && typeof x === "object")
          .map((x) => ({ note: String(x.note || ""), at: String(x.at || ""),
            prevStatus: String(x.prevStatus || ""),
            amountCents: Number.isInteger(x.amountCents) ? Number(x.amountCents) : 0 }))
      : undefined, // i387 revision trail
    proofApprovedAt308: s("proofApprovedAt308") || undefined, // i384 dispute close-block truth in UI
    recount341: (d.recount341 && typeof d.recount341 === "object") ? { status: String((d.recount341 as Record<string, unknown>).status || ""), note: String((d.recount341 as Record<string, unknown>).note || ""), at: String((d.recount341 as Record<string, unknown>).at || "") } : undefined,
    recountHistory385: Array.isArray(d.recountHistory385)
      ? (d.recountHistory385 as Record<string, unknown>[])
        .filter((x) => x && typeof x === "object")
        .map((x) => ({ status: String(x.status || ""),
          note: String(x.note || ""), at: String(x.at || ""),
          prevStatus: String(x.prevStatus || ""),
          prevAmountCents386: Number.isInteger(x.prevAmountCents386)
            ? Number(x.prevAmountCents386) : undefined,
          newAmountCents386: Number.isInteger(x.newAmountCents386)
            ? Number(x.newAmountCents386) : undefined,
          prevViews402r19: Number.isInteger(x.prevViews402r19)
            ? Number(x.prevViews402r19) : undefined, // i402r19
          newViews402r19: Number.isInteger(x.newViews402r19)
            ? Number(x.newViews402r19) : undefined })) : undefined,
    viewLedger308: Array.isArray(d.viewLedger308) ? (d.viewLedger308 as Record<string, unknown>[])
      .filter((l) => l && typeof l === "object")
      .map((l) => ({ date: String(l.date || ""), views: Number.isFinite(Number(l.views)) ? Math.max(0, Math.floor(Number(l.views))) : 0, note: String(l.note || "") })) : undefined }; // i309 malformed ledger never crashes render
}
export async function fetchMyOrders(uid: string): Promise<OrderDoc[]> {
  try { // i236 creatorUid only; legacy brandUid never grants access
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "orders"), where("creatorUid", "==", uid), limit(100))));
    return snap.docs.map((x) => mapOrder(x.id, x.data()));
  } catch { return []; }
}
export async function fetchOrder(id: string): Promise<OrderDoc | null> {
  try {
    const { db } = await import("@/lib/firebase");
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await timeout(getDoc(doc(db, "orders", id)));
    return snap.exists() ? mapOrder(snap.id, snap.data()) : null;
  } catch { return null; }
}
export async function updateOrder(id: string, patch: Record<string, unknown>) {
  // i226 promoter-scoped transitions only: proof/revision/dispute/requests.
  // Amount, counted views, approval and paid state are admin/ops-only.
  const allowed = new Set(["status","proofLink","proofLinks","proof","disputeId","extensionRequests","revisionRequests","cancelRequestedAt","cancelRequestStatus","rights","rightsFrozenAt"]);
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(patch)) if (allowed.has(k)) clean[k] = v;
  if ("status" in clean && !["Proof submitted","proof_submitted","Dispute open"].includes(String(clean.status))) // i371 Revision requested is admin-only, never a promoter freeze escape
    throw new Error("order-status-not-promoter-settable");
  if (!Object.keys(clean).length) throw new Error("order-patch-not-allowed");
  // i402 multi-link: 1-20 canonical, deduped platform:id; promoter
  // never sets countedViews (admin-only) — stripped here.
  let nextLinks402: ProofLink402[] | null = null;
  if ("proofLinks" in clean) {
    if (!Array.isArray(clean.proofLinks) || !clean.proofLinks.length
        || clean.proofLinks.length > PROOF_LINKS_MAX402)
      throw new Error("proof-links-count402");
    nextLinks402 = normalizeProofLinks402(clean.proofLinks);
    if (nextLinks402.length !== clean.proofLinks.length)
      throw new Error("proof-links-invalid402"); // unparseable or duplicate link
    clean.proofLinks = nextLinks402;
    if (!clean.proofLink) clean.proofLink = nextLinks402[0].url;
    else if (typeof clean.proofLink === "string") // i402r38 truth field https-canonical too, never raw http
      clean.proofLink = normalizeProofLinks402([{ url: clean.proofLink }])[0]?.url
        || clean.proofLink.replace(/^http:\/\//i, "https://");
  }
  const { auth, db } = await import("@/lib/firebase"); // i324 version author = signed-in uid
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  let appendOnlyOuter402 = false;
  const runTx402 = () => timeout(runTransaction(db, async (tx) => { // i311 proof/rights lock store-side, fresh status
    const snap = await tx.get(doc(db, "orders", id));
    if (!snap.exists()) throw new Error("order-not-found");
    const cur311 = String(snap.data().status || "").trim().toLowerCase().replace(/[_-]+/g, " ");
    // i319 (0.7) terminal order cannot be flipped back to Dispute open
    // through the promoter patch path either (createDisputeDoc is the gate).
    if (String(clean.status || "") === "Dispute open"
        && (orderMoneyState98(cur311) === "paid" // i402r14 all paid synonyms terminal
            || ["cancelled", "canceled", "rejected", "declined",
              "expired", "withdrawn", "refunded"].includes(cur311)))
      throw new Error("dispute-order-terminal319");
    // i324 (0.2) proof freeze: approved/pending-payment/paid/completed
    // AND dispute-open are frozen for the promoter (proofFrozen324);
    // only opening a dispute (status+disputeId) stays allowed.
    const submitted402 = ["proof submitted", "submitted", "under review"].includes(cur311);
    const existingLinks402 = proofLinksOf402(snap.data());
    // i402 append-only while under review: existing links can never be
    // removed/swapped, new links may be added until campaign deadline.
    const appendOnly402 = submitted402 && !!nextLinks402
      && existingLinks402.every((l) => nextLinks402!.some((n) => n.platform === l.platform && n.id === l.id))
      && !("proof" in clean) && !("rights" in clean);
    appendOnlyOuter402 = appendOnly402;
    if (appendOnly402) delete clean.proofLink; // i402 first link unchanged
    const locked311 = proofFrozen324(cur311)
      || (submitted402 && ["proofLink", "proof", "proofLinks"].some((k) => k in clean) && !appendOnly402); // i371 under-review proof cannot be swapped, no status escape
    const proofTouch311 = ["proofLink", "proofLinks", "proof", "rights", "rightsFrozenAt"].some((k) => k in clean)
      || ("status" in clean && String(clean.status) !== "Dispute open"); // i311 pass2: no status escape from locked states
    if (locked311 && proofTouch311) throw new Error("order-proof-locked311"); // i324 frozen proof, friendly bn/en in UI
    // i402m deny-by-default: proof may change ONLY from a canonical
    // open status. "approved  " (trailing space), "paid out" or any
    // unknown spelling is NOT open — freeze lists alone missed them.
    const openProof402 = ["selected", "revision requested", "revision",
      "in progress", "waiting proof", "awaiting proof", "pending proof"]
      .includes(cur311.replace(/\s+/g, " "));
    if (proofTouch311 && !openProof402 && !appendOnly402)
      throw new Error("order-proof-locked311");
    // i402 links until campaign deadline (snapshot, else campaign doc).
    if (nextLinks402 && nextLinks402.length > existingLinks402.length) {
      let dl402 = String(snap.data().deadlineDate314 || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dl402) && typeof snap.data().campaignId === "string" && snap.data().campaignId) {
        const campSnap402 = await tx.get(doc(db, "campaigns", String(snap.data().campaignId)));
        if (campSnap402.exists()) dl402 = String(campSnap402.data().deadlineDate || "").slice(0, 10);
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(dl402) && todayDhaka314() > dl402)
        throw new Error("proof-deadline-passed402");
    }
    // i324 (0.2) every proof submission appends a version (link,
    // screenshot, at, by) in the SAME transaction — history can never
    // be silently swapped; identical resubmit adds no duplicate.
    const proofPatch324 = (clean.proof && typeof clean.proof === "object")
      ? clean.proof as Record<string, unknown> : null;
    const nextLink324 = typeof clean.proofLink === "string" ? clean.proofLink
      : proofPatch324 ? String(proofPatch324.liveLink || "") : null;
    const nextShot324 = proofPatch324 ? String(proofPatch324.screenshotLink || "") : null;
    const versions324 = (nextLink324 !== null || nextShot324 !== null)
      ? appendProofVersion324(snap.data().proofVersions324, {
          link: nextLink324 || String(snap.data().proofLink || ""),
          screenshot: nextShot324 ?? String((snap.data().proof as Record<string, unknown> | undefined)?.screenshotLink || ""),
          at: new Date().toISOString(), by: auth.currentUser?.uid || "promoter" })
      : null;
    // i402 submitted proofLink is truth: sync proof.liveLink in same tx
    // (stale pack link must never override the submitted post), and
    // stamp proofSubmittedAt for honest queue age.
    const sync402: Record<string, unknown> = {};
    if (nextLinks402) { // keep admin-counted views on links that stay
      nextLinks402 = nextLinks402.map((l) => ({ ...l,
        countedViews: existingLinks402.find((e) => e.platform === l.platform && e.id === l.id)?.countedViews || 0 }));
      clean.proofLinks = nextLinks402;
    }
    if (typeof clean.proofLink === "string" && clean.proofLink) {
      const prev402 = (snap.data().proof && typeof snap.data().proof === "object")
        ? snap.data().proof as Record<string, unknown> : {};
      if (!appendOnly402) sync402.proof = { ...prev402, ...(proofPatch324 || {}), liveLink: clean.proofLink,
        ...(nextLinks402 ? { links402: nextLinks402 } : {}) };
    } else if (proofPatch324 && String(proofPatch324.liveLink || "").trim()) {
      // i402r25 liveLink-only submit: stamp the ONE truth field too,
      // so no surface ever reads a different post than the registry.
      sync402.proofLink = String(proofPatch324.liveLink).trim().replace(/^http:\/\//i, "https://"); // i402r38 https truth
    }
    if (["Proof submitted", "proof_submitted"].includes(String(clean.status || "")))
      sync402.proofSubmittedAt402 = serverTimestamp();
    tx.update(doc(db, "orders", id), { ...stripUndefined311(clean), ...sync402,
      ...(versions324 ? { proofVersions324: versions324 } : {}),
      updatedAt: serverTimestamp() });
  }), 8000);
  try { await runTx402(); }
  catch (e402) { // deployed rules may predate top-level proofLinks:
    // proof.links402 in the allowed proof map carries the same list.
    const code402 = String((e402 as { code?: string })?.code || (e402 as Error)?.message || "");
    if (!/permission-denied|PERMISSION_DENIED/.test(code402) || !("proofLinks" in clean)
        || appendOnlyOuter402) throw e402; // append needs new rules, never silently drop links
    delete clean.proofLinks;
    await runTx402();
  }
}
export type PendingUser = { uid: string; name: string; username: string; category: string; location: string; status: string; createdAt?: string; appeal314?: string };
function mapPending329(id: string, d: Record<string, unknown>): PendingUser {
  // i384 appeal is stored as {reason, at} (requestVerificationAppeal);
  // String(object) rendered "[object Object]" and admin decided
  // appeals blind. Show the reason only while an appeal is actually
  // pending (a stale appeal must not haunt a fresh request), and age
  // the queue row from the REQUEST/appeal time, not account signup.
  const appeal384 = d.verificationAppeal && typeof d.verificationAppeal === "object"
    ? d.verificationAppeal as Record<string, unknown> : null;
  const appealPending384 = String(d.verificationStatus || "")
    .trim().toLowerCase().replace(/[\s-]+/g, "_") === "appeal_pending";
  const appealReason384 = appealPending384
    ? String(appeal384?.reason || d.appealReason || "") : "";
  return { uid: id, name: String(d.name || "Creator"), username: String(d.username || ""),
    category: String(d.category || ""), location: String(d.location || ""),
    status: appealPending384 ? "Appeal pending" : "Pending review",
    appeal314: cutSafe384(appealReason384, 500) || undefined, // i314 admin sees why
    createdAt: isoOf311(d.verificationRequestedAt)
      || (appealPending384 ? isoOf311(appeal384?.at) : "")
      || isoOf311(d.createdAt) || undefined };
}
// i329 (0.9) verification queue: ordered, 50/page, cursor.
export async function fetchPendingUsers(cursor329?: AdminCursor329 | null,
  totalHint329?: number | null): Promise<AdminPage329<PendingUser>> {
  return adminPage329({ col: "creators", totalHint: totalHint329,
    // i385 FIFO by REQUEST time, not account signup: orderBy
    // createdAt buried an old request from a new account behind
    // fresh requests from old accounts. Legacy docs without
    // verificationRequestedAt switch the queue to the unordered
    // legacy path (client-sorted by request/appeal/signup fallback)
    // so they never vanish or sink to the last page.
    orderField385: "verificationRequestedAt",
    baseWhere: [["verificationStatus", "in", VERIFY_PENDING_VARIANTS384]], // i308 appeals join; i384 spelling variants too
    map: mapPending329, key: (u) => u.uid,
    sort: (a, b) => byCreatedAsc311({ ...a, id: a.uid }, { ...b, id: b.uid }) }, cursor329); // i311 FIFO
}
export async function setVerification(uid: string, approved: boolean,
    expect392?: "pending" | "unverified" | "verified") { // i392 CAS vs stale tab
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  // i268 rejection/revocation also unpublishes: a rejected promoter must
  // not stay publicVisible from an earlier approval. Approval alone does
  // not auto-publish (visibility stays a separate state).
  // i384 transaction with existence + suspension preconditions: the old
  // blind merge-write resurrected deleted promoters as zombie partial
  // docs and could verify a suspended promoter from All-promoters,
  // bypassing the queue guard. Manual verify from All-promoters stays
  // allowed (any non-suspended status), stale/deleted does not.
  await timeout(runTransaction(db, async (tx) => {
    const cRef384 = doc(db, "creators", uid), uRef384 = doc(db, "users", uid);
    const [cSnap384, uSnap384] = await Promise.all([tx.get(cRef384), tx.get(uRef384)]);
    if (!cSnap384.exists()) throw new Error("verification-doc-missing384");
    // i392 stale-tab guard: queue approve/reject expects a still-
    // pending request, manual verify expects not-yet-verified,
    // revoke expects verified — a decision landing in another tab
    // is never silently overwritten by this one.
    if (expect392 && !verifyExpect392(cSnap384.data().verificationStatus,
        cSnap384.data().verified, expect392))
      throw new Error("verification-changed392");
    if (approved && (cSnap384.data().suspended === true
        || (uSnap384.exists() && uSnap384.data().suspended === true)))
      throw new Error("promoter-suspended-verify384");
    const patch = { verified: approved, verificationStatus: approved ? "approved" : "rejected",
      verificationReviewedAt: serverTimestamp(), verificationAppeal: null,
      ...(approved ? {} : { publicVisible: false }) };
    tx.update(cRef384, patch);
    if (uSnap384.exists()) tx.update(uRef384, patch); // never mint a partial users doc
  }), 8000);
}
export type AdminCampaign = { id: string; title: string; brand: string; budget: number; status: string; category?: string; desc?: string; creatorsNeeded?: number; selected?: number; applied?: number; ratePerMillion?: number; platform?: string; deadlineDate?: string; funded?: boolean; assetPack?: import("@/lib/control").AssetPack; rights?: RightsMap; briefVersion?: string; createdAt?: string; budgetCents?: number; rateCents?: number;
  funding334?: FundedRecord334 | null; fundingKnown334?: boolean }; // i334 admin-only brand money record (campaignFunding/{id}); i377 kill-fee phantom field removed (no payer/event defined, never moved money)
// i334 brand money record lives in admin-only campaignFunding/{id},
// NEVER on the public-readable campaign doc (method/reference would
// leak to promoters). Reads = records that exist (documentId-in);
// failure (rules not yet published) => known=false, chip says unknown,
// never a fake Unfunded.
async function attachFunding334(camps: AdminCampaign[]): Promise<AdminCampaign[]> {
  if (!camps.length) return camps;
  try {
    const docs = await fetchDocsByIds329("campaignFunding", camps.map((c) => c.id), 50);
    return camps.map((c) => { const d = docs.get(c.id);
      if (!d) return { ...c, fundingKnown334: true, funding334: null };
      // i377 instalments are the history; total = their sum (top-level
      // amountCents mirrors it for aggregates). Legacy doc = 1 instalment.
      const instalments377 = mapFundingInstalments377(d.instalments377, d);
      const last377 = instalments377[instalments377.length - 1];
      return { ...c, fundingKnown334: true, funding334: {
        // i379 raw sum, never clamped: a negative instalment sum is
        // corrupt/over-corrected money and must show as-is (funded
        // truth clamps for state only); clamping here made the form
        // plan a different delta than the store appended.
        amountCents: instalments377.length
          ? fundingInstalmentsTotal377(instalments377)
          : (Number.isInteger(d.amountCents) ? Number(d.amountCents) : 0),
        receivedDate: last377 ? last377.receivedDate : String(d.receivedDate || "").slice(0, 10),
        method: last377 ? last377.method : String(d.method || "").slice(0, 60),
        reference: last377 ? last377.reference : String(d.reference || "").slice(0, 120),
        instalments377 } }; });
  } catch { return camps.map((c) => ({ ...c, fundingKnown334: false, funding334: null })); }
}
function mapAdminCampaign329(id: string, d: Record<string, unknown>): AdminCampaign {
  const m = mapCampaign(id, d);
  return { id, title: m.title, brand: m.brand, budget: m.budget,
    status: campaignStatus386(d.status) || String(d.status || "draft").trim().toLowerCase() || "draft", category: m.category, desc: briefTextNorm402r50(m.desc), // i386 desc was dropped in mapping: Edit/Clone loaded an empty brief and a draft/paused save wiped it; i402r50 trim/blank-drop for card display
    creatorsNeeded: m.creatorsNeeded, selected: m.selected, applied: m.applied,
    ratePerMillion: m.ratePerMillion, platform: m.platform,
    deadlineDate: m.deadlineDate, funded: m.funded,
    assetPack: assetPackNorm402r51(m.assetPack), // i402r51 trim/blank-drop for card display
    rights: m.rights, briefVersion: m.briefVersion, createdAt: m.createdAt,
    budgetCents: m.budgetCents, rateCents: m.rateCents };
}
// i329 (0.9) campaigns: draft/paused (needs a decision) segment first,
// then the rest oldest-first; 50/page cursor.
export async function fetchAdminCampaigns(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<AdminCampaign>> {
  const page = await adminPage329({ col: "campaigns",
    actionable: { field: "status", values: expandedStatusVariants402r9(["draft", "paused"]) }, // i402r19
    map: mapAdminCampaign329, key: (c) => c.id,
    sort: (a, b) => (a.status === "live" ? 0 : 1) - (b.status === "live" ? 0 : 1)
      || String(a.deadlineDate || "9999").localeCompare(String(b.deadlineDate || "9999"))
      || byCreatedAsc311(a, b) }, cursor329); // i311 live first within page, deadline asc
  return { ...page, items: await attachFunding334(page.items) }; // i334 funded truth per card
}
// i360 targeted campaign lookups for a queue page (cap 50, chunked).
export async function fetchAdminCampaignsByIds329(ids: string[]): Promise<AdminCampaign[]> {
  const docs = await fetchDocsByIds329("campaigns", ids, 50);
  return attachFunding334([...docs.entries()].map(([id, d]) => mapAdminCampaign329(id, d)));
}
// i360 legal campaign transitions; completed is final, closed/
// cancelled reopen as draft only (never straight back to live).
export const CAMPAIGN_TRANSITIONS360: Record<string, string[]> = {
  draft: ["live", "paused", "closed", "cancelled"],
  live: ["paused", "closed", "completed", "cancelled"],
  paused: ["live", "closed", "completed", "cancelled"],
  closed: ["draft"], completed: [], cancelled: ["draft"] };
export async function setCampaignStatus(id: string, status: string) {
  if (!["draft", "live", "paused", "closed", "completed", "cancelled"].includes(status))
    throw new Error("campaign-status-invalid313"); // i313 closed enum
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => { // i313 Go-live cannot bypass live validation
    const snap = await tx.get(doc(db, "campaigns", id));
    if (!snap.exists()) throw new Error("campaign-not-found");
    const curStatus360 = campaignStatus386(snap.data().status); // i386 legacy spellings
    if (curStatus360 !== status
        && !(CAMPAIGN_TRANSITIONS360[curStatus360] || []).includes(status)
        && !(curStatus360 === "" && status === "draft")) // i386 unknown legacy status recovers to draft only
      throw new Error("campaign-transition-invalid360"); // i360 fresh-state guard
    if (status === "live") {
      const d = snap.data();
      const budgetCents = Number.isInteger(d.budgetCents) ? Number(d.budgetCents) : Math.round(Number(d.budget || 0) * 100);
      const rateCents = Number.isInteger(d.rateCents) ? Number(d.rateCents)
        : Number.isInteger(d.ratePerMillionCents) ? Number(d.ratePerMillionCents) : Math.round(Number(d.ratePerMillion || 0) * 100);
      if (!String(d.title || "").trim() || !String(d.brand || "").trim()) throw new Error("campaign-title-brand-required");
      if (budgetCents <= 0 || !Number.isInteger(d.creatorsNeeded) || Number(d.creatorsNeeded) < 1 || rateCents < 1
          || budgetCents < Number(d.creatorsNeeded)) // i383 cap/promoter at least 1c, never a $0-cap live campaign
        throw new Error("campaign-numbers-required");
      if (!String(d.desc || d.brief || "").trim()) throw new Error("campaign-brief-required-live");
      const dl = String(d.deadlineDate || "").slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dl) || dl < todayDhaka314())
        throw new Error("campaign-deadline-required-live");
      const pack = normaliseAssetPack(d.assetPack);
      if (!pack?.logoLink?.trim()) throw new Error("campaign-logo-required-live");
    }
    tx.update(doc(db, "campaigns", id), { status, updatedAt: serverTimestamp() });
  }), 8000);
}

// ---- Iteration 5: notifications, saved-search matching, tickets, reviews,
// disputes, payout requests. All reads fall back to [] (labelled demo in UI);
// writes throw so UI can show honest sync-failed states. Rules NOT deployed yet.
export type NotifDoc = { id: string; icon: string; text: string; href: string; read: boolean; when: string; at402?: number };
// i402 notification ordering: sort client-side newest first
// (fetch order is server-side since i402r28); unread before read
// at equal time; undated legacy docs last.
export function notifTime402(v: unknown): number {
  const d = v as { toDate?: () => Date; seconds?: number } | string | number | null;
  if (!d) return 0;
  if (typeof d === "object" && typeof d.toDate === "function") {
    const t = d.toDate().getTime(); return Number.isFinite(t) ? t : 0; }
  if (typeof d === "object" && typeof d.seconds === "number")
    return d.seconds * 1000;
  const t = typeof d === "number" ? d : Date.parse(String(d));
  return Number.isFinite(t) ? t : 0;
}
export function sortNotifs402<T extends { read: boolean; at402?: number }>(items: T[]): T[] {
  return [...items].sort((a, b) => (b.at402 || 0) - (a.at402 || 0)
    || Number(a.read) - Number(b.read));
}
function mapNotif402(id: string, d: Record<string, unknown>) {
  const at402 = notifTime402(d.createdAt);
  return { id, icon: String(d.icon || "🔔"), text: String(d.text || "Update"),
    href: safeInternalHref311(d.href), read: d.read === true, at402,
    when: at402 ? new Date(at402).toLocaleDateString("en-GB") : "" };
}
// i402r28 R36: the fetch was unordered limit(100) + client sort —
// past 100 notifications Firestore returned an ARBITRARY 100, so the
// newest payout notice could never appear and the unread badge lied.
// Now: orderBy createdAt desc (composite index ownerUid+createdAt in
// firestore.indexes.json — publish needed) with the i385 legacy
// merge (docs without createdAt are invisible to orderBy) and an
// unordered fallback until the index is live, so nothing regresses
// pre-publish. Truncated = a 101st doc exists in either read.
async function fetchNotifs402r28(uid: string):
  Promise<{ items: NotifDoc[]; truncated: boolean }> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const col402r28 = fs.collection(db, "notifications");
  const rows402r28 = (docs: { id: string;
    data: () => Record<string, unknown> }[]) =>
    docs.map((x) => mapNotif402(x.id, x.data()));
  try {
    const snap = await timeout(fs.getDocs(fs.query(col402r28,
      fs.where("ownerUid", "==", uid), fs.orderBy("createdAt", "desc"),
      fs.limit(101)))); // i402r28 newest 100 + sentinel, server-side
    const ordered402r28 = rows402r28(snap.docs as never);
    if (ordered402r28.length > 100)
      return { items: sortNotifs402(ordered402r28.slice(0, 100)),
        truncated: true };
    try { // i402r28 legacy no-createdAt docs never vanish (i385 merge)
      const extra402r28 = await timeout(fs.getDocs(fs.query(col402r28,
        fs.where("ownerUid", "==", uid), fs.limit(101))));
      const seen402r28 = new Set(ordered402r28.map((x) => x.id));
      const merged402r28 = [...ordered402r28,
        ...rows402r28(extra402r28.docs as never)
          .filter((x) => !seen402r28.has(x.id))];
      return { items: sortNotifs402(merged402r28).slice(0, 100),
        truncated: merged402r28.length > 100 };
    } catch {
      return { items: sortNotifs402(ordered402r28), truncated: false };
    }
  } catch { // index not published yet: old unordered read, no worse
    const snap = await timeout(fs.getDocs(fs.query(col402r28,
      fs.where("ownerUid", "==", uid), fs.limit(101))));
    return { items: sortNotifs402(rows402r28(snap.docs as never)
        .slice(0, 100)),
      truncated: snap.docs.length > 100 };
  }
}
export async function fetchNotifications(uid: string): Promise<NotifDoc[]> {
  try { return (await fetchNotifs402r28(uid)).items; }
  catch { return []; }
}
// i238 query failure is not empty: callers can show error + retry.
export async function fetchNotifications238(uid: string): Promise<{ items: NotifDoc[]; ok: boolean; truncated: boolean }> {
  try {
    const r402r28 = await fetchNotifs402r28(uid);
    return { items: r402r28.items, ok: true,
      truncated: r402r28.truncated };
  } catch { return { items: [], ok: false, truncated: false }; }
}
export async function markNotificationRead(id: string) {
  const { db } = await import("@/lib/firebase");
  const { doc, updateDoc } = await import("firebase/firestore");
  await timeout(updateDoc(doc(db, "notifications", id), { read: true }), 8000);
}
export async function markAllNotificationsRead(ids: string[]) {
  // i232 one writeBatch per 400 (Firestore cap 500), not N sequential writes
  const { db } = await import("@/lib/firebase");
  const { doc, writeBatch } = await import("firebase/firestore");
  for (let i = 0; i < ids.length; i += 400) {
    const b = writeBatch(db);
    ids.slice(i, i + 400).forEach((id) => b.update(doc(db, "notifications", id), { read: true }));
    await timeout(b.commit(), 8000);
  }
}

export type SavedSearch = { id: string; kind: string; q: string; cats: string[]; plats: string[]; locs: string[]; maxBudget: number; minFollowers: number; minViews: number };
export async function fetchSavedSearches(uid: string): Promise<SavedSearch[]> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "savedSearches"), where("ownerUid", "==", uid), limit(50))));
    return snap.docs.map((x) => { const d = x.data(); const a = (k: string) => Array.isArray(d[k]) ? (d[k] as string[]) : [];
      return { id: x.id, kind: String(d.kind || "creators"), q: String(d.q || ""), cats: a("cats"), plats: a("plats"), locs: a("locs"),
        maxBudget: typeof d.maxBudget === "number" ? d.maxBudget : 0,
        minFollowers: typeof d.minFollowers === "number" ? d.minFollowers : 0,
        minViews: typeof d.minViews === "number" ? d.minViews : 0 }; });
  } catch { return []; }
}
export async function deleteSavedSearch(id: string) {
  const { db } = await import("@/lib/firebase");
  const { doc, deleteDoc } = await import("firebase/firestore");
  await timeout(deleteDoc(doc(db, "savedSearches", id)), 8000);
}
// Client-side alert matching (honest label in UI): counts current creators /
// campaigns that fit a saved search. No server push until rules+functions deploy.
export function matchSavedSearch(s: SavedSearch, creatorList: Creator[], campaignList: Campaign[]) {
  const parseN = (v: string) => { const m = v.match(/([\d.]+)\s*([KM])?/i); return m ? parseFloat(m[1]) * (m[2]?.toUpperCase() === "M" ? 1e6 : m[2] ? 1e3 : 1) : 0; };
  const creatorsMatched = creatorList.filter((c) =>
    (!s.q || `${c.name} ${c.category} ${c.location}`.toLowerCase().includes(s.q.toLowerCase())) &&
    (!s.cats.length || s.cats.includes(c.category)) &&
    (!s.plats.length || s.plats.some((p) => c.platforms.includes(p))) &&
    (!s.locs.length || s.locs.includes(c.location)) &&
    (!s.maxBudget || c.fromPrice <= s.maxBudget) &&
    (!s.minFollowers || parseN(c.followers) >= s.minFollowers) &&
    (!s.minViews || (c.avgViews ?? 0) >= s.minViews));
  const campaignsMatched = campaignList.filter((c) =>
    (!s.q || `${c.title} ${c.category} ${c.brand}`.toLowerCase().includes(s.q.toLowerCase())) &&
    (!s.cats.length || s.cats.includes(c.category)) &&
    (!s.plats.length || !c.platform || s.plats.includes(c.platform)));
  return { creators: creatorsMatched, campaigns: campaignsMatched };
}

export type TicketDoc = { id: string; subject: string; category: string; status: string; body: string; ownerUid: string; replies: { from: string; text: string }[]; createdAt?: string; updatedAt?: string };
function mapTicket(id: string, d: Record<string, unknown>): TicketDoc {
  const s = (k: string, fb = "") => (typeof d[k] === "string" ? (d[k] as string) : fb);
  // i384 replies sanitised entry-by-entry: one legacy/corrupt entry
  // (null, object text) used to throw at render and kill the whole
  // support tab. Status normalised so "Open" sorts/badges as open.
  const replies384 = (Array.isArray(d.replies) ? d.replies : [])
    .filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => ({ from: String(r.from || "Promoter"), text: String(r.text || "") }))
    .filter((r) => r.text);
  return { id, subject: s("subject", "Support ticket"), category: s("category", "General"),
    status: s("status", "open").trim().toLowerCase() || "open",
    body: s("body"), ownerUid: s("ownerUid"),
    replies: replies384,
    createdAt: isoOf311(d.createdAt) || undefined,
    updatedAt: isoOf311(d.updatedAt) || undefined }; // i402 recent-activity sort
}
export async function createTicketDoc(uid: string, f: Record<string, unknown>): Promise<string> {
  // i234 allowlist only: caller can never set status/replies/owner.
  // i267 empty subject/body rejected here and in rules, never saved blank.
  const subject = String(f.subject || "").trim().slice(0, 160), body = String(f.body || "").trim().slice(0, 4000);
  if (!subject || !body) throw new Error("empty-ticket");
  return addDocTo("tickets", { subject, category: String(f.category || "General").slice(0, 60),
    body, ownerUid: uid, status: "open", replies: [] });
}
async function queryTickets(field: string | null, uid: string, throwOnError309 = false): Promise<TicketDoc[]> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const q = field ? query(collection(db, "tickets"), where(field, "==", uid), limit(101))
      : query(collection(db, "tickets"), limit(101)); // i311 limit+1, no orderBy (legacy docs)
    const snap = await timeout(getDocs(q));
    return trunc311(snap.docs.map((x) => mapTicket(x.id, x.data()))
      .sort((a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1) || byCreatedAsc311(a, b)), snap.docs.length, 100);
  } catch (e) { if (throwOnError309) throw e; return []; } // i309 admin queue failure is not empty
}
export const fetchMyTickets = (uid: string) => queryTickets("ownerUid", uid);
export async function fetchMyTickets98(uid: string): Promise<{ items: TicketDoc[]; ok: boolean }> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "tickets"), where("ownerUid", "==", uid), limit(100))));
    return { items: snap.docs.map((x) => mapTicket(x.id, x.data())), ok: true };
  } catch { return { items: [], ok: false }; } // i232 load error is not empty
}
// i329 (0.9) admin tickets: open segment first, ordered, 50/page.
// i402 support recent-activity: last reply/update wins over
// original creation, so a fresh promoter reply resurfaces.
export function ticketActivity402(t: { createdAt?: string; updatedAt?: string }): number {
  return Math.max(notifTime402(t.updatedAt), notifTime402(t.createdAt));
}
export async function fetchAdminTickets(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<TicketDoc>> {
  return adminPage329({ col: "tickets",
    actionable: { field: "status", values: expandedStatusVariants402r9(["open"]) }, // i402r19
    map: (id, d) => mapTicket(id, d), key: (t) => t.id,
    sort: (a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1)
      || ticketActivity402(b) - ticketActivity402(a)
      || byCreatedAsc311(a, b) }, cursor329); // i402 open first, recent activity next
}
// i319 (0.8) sole admin identity for support replies: verified owner
// Gmail only (mirrors auth.tsx OWNER_ADMIN_EMAIL304 + rules isAdmin email
// arm). Caller-supplied status/from can never mint a Support reply.
export const OWNER_ADMIN_EMAIL319 = "mdmahuu811@gmail.com";
export async function replyTicket(id: string, _from: string, text: string, status313?: string,
    opts384?: { expectedReplies384?: number; replyId384?: string }) {
  // i234 sender identity is derived from Firebase Auth, never caller text.
  // i319 previously `from` keyed off caller-passed status313, so any
  // promoter passing "answered" forged a Support reply in the client.
  if (status313 && !["open", "answered", "closed"].includes(status313))
    throw new Error("ticket-status-invalid313");
  const { auth, db } = await import("@/lib/firebase");
  const me = auth.currentUser; if (!me) throw new Error("not-signed-in");
  const isSupport319 = me.emailVerified === true
    && (me.email || "").trim().toLowerCase() === OWNER_ADMIN_EMAIL319;
  if (!isSupport319 && status313 && status313 !== "open")
    throw new Error("ticket-status-admin-only319"); // i319 answered/closed are admin transitions
  // i384 over-limit reply throws, never silently cut at 4000 (admin
  // textarea shows the count and blocks first; promoter keeps draft)
  const clean239 = text.trim();
  if (!clean239) throw new Error("empty-reply");
  if (clean239.length > 4000) throw new Error("reply-too-long384");
  // i319 a display name like "Support"/"Admin"/"Iftopia" is not identity.
  const rawName319 = cutSafe384((me.displayName || "").trim(), 80);
  const from319 = isSupport319 ? "Support"
    : (!rawName319 || /(support|admin|iftopia|official|staff|moderator)/i.test(rawName319) // i319 contains-based, mirrors rules
      ? "Promoter" : rawName319);
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  const ref239 = doc(db, "tickets", id);
  await timeout(runTransaction(db, async (tx) => { // i239 append exactly one, duplicate text still appends
    const snap = await tx.get(ref239); if (!snap.exists()) throw new Error("ticket-not-found");
    if (!isSupport319 && String(snap.data().ownerUid || "") !== me.uid)
      throw new Error("ticket-not-yours319"); // i319 friendly mirror of rules owner check
    const replies = Array.isArray(snap.data().replies) ? snap.data().replies : [];
    // i384 idempotent retry: same draft id already appended (timeout
    // after save) = success without a duplicate Support reply.
    const replyId384 = String(opts384?.replyId384 || "").slice(0, 80);
    if (replyId384 && replies.some((r: unknown) => !!r && typeof r === "object"
        && String((r as Record<string, unknown>).id384 || "") === replyId384)) return;
    // i398 rules cap replies at 200: an admin reply at/near the cap
    // would brick the promoter's own follow-up forever. Admin stops
    // at 190 (promoter keeps room); anyone stops before 200.
    if (replies.length >= (isSupport319 ? 190 : 199))
      throw new Error("ticket-replies-full398");
    // i384 admin saw N replies; a promoter follow-up since then must
    // not be silently answered/closed unseen — abort for a refresh.
    if (isSupport319 && typeof opts384?.expectedReplies384 === "number") {
      const seen384 = replies.filter((r: unknown) => !!r && typeof r === "object"
        && String((r as Record<string, unknown>).text || "")).length;
      if (seen384 !== opts384.expectedReplies384)
        throw new Error("ticket-changed384");
    }
    // i315 owner reply reopens a closed/answered ticket to "open" in the
    // same update (replies preserved); admin reply keeps its status313.
    const cur315 = String(snap.data().status || "open").trim().toLowerCase();
    // i402r11 stale admin tab must not reply into a closed ticket
    // (UI blocks it; another tab may have closed it since load).
    if (isSupport319 && cur315 === "closed")
      throw new Error("ticket-closed402r11");
    const next315 = isSupport319 && status313 ? status313
      : (["closed", "answered"].includes(cur315) ? "open" : cur315);
    tx.update(ref239, { replies: [...replies, { from: from319, fromUid: me.uid, // i314 never expose admin email to promoters
      ...(replyId384 ? { id384: replyId384 } : {}),
      text: clean239, at: new Date().toISOString() }],
      status: next315, updatedAt: serverTimestamp() }); // i313 reply+status atomic, retry never duplicates
  }), 8000);
}
export async function setTicketStatus(id: string, status: string,
    expectedReplies384?: number, expectedStatus402r11?: string): Promise<string> { // i402r12 "already402r12" = no transition, caller skips duplicate notify
  if (!["open", "answered", "closed"].includes(status)) throw new Error("ticket-status-invalid313");
  const { auth, db } = await import("@/lib/firebase");
  const me319 = auth.currentUser; // i319 answered/closed are admin-only transitions
  if (status !== "open" && !(me319?.emailVerified === true
      && (me319.email || "").trim().toLowerCase() === OWNER_ADMIN_EMAIL319))
    throw new Error("ticket-status-admin-only319");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  // i384 close/reopen against the reply count admin actually saw: a
  // promoter follow-up since load must not be closed unseen.
  let already402r12 = false;
  let token402r27 = ""; // i402r27 transition token for exactly-once notify
  await timeout(runTransaction(db, async (tx) => {
    const ref384 = doc(db, "tickets", id);
    const snap384 = await tx.get(ref384);
    if (!snap384.exists()) throw new Error("ticket-not-found");
    // i402r11 status CAS: stale tab close/reopen must not overwrite
    // a transition another session already made (reply count alone
    // cannot see close->reopen with no new reply).
    const curStatus402r11 = String(snap384.data().status || "open").trim().toLowerCase();
    if (expectedStatus402r11
        && curStatus402r11 !== expectedStatus402r11.trim().toLowerCase()
        && curStatus402r11 !== status)
      throw new Error("ticket-changed384");
    if (typeof expectedReplies384 === "number") {
      const replies384 = Array.isArray(snap384.data().replies)
        ? snap384.data().replies : [];
      const seen384 = replies384.filter((r: unknown) => !!r
        && typeof r === "object"
        && String((r as Record<string, unknown>).text || "")).length;
      if (seen384 !== expectedReplies384) throw new Error("ticket-changed384");
    }
    already402r12 = curStatus402r11 === status; // i402r12 repeat tap / other tab already did it
    // i402r27: already-in-state is NOT "skip notify" any more — the
    // first attempt may have committed then lost its notification.
    // Return the stamped token (legacy: deterministic from updatedAt)
    // so act() re-notifies deduped exactly once.
    token402r27 = already402r12
      ? notifyTokenOf402r27(snap384.data().statusToken402r27,
          `ticket:${id}:${status}:${isoOf311(snap384.data().updatedAt)}`)
      : notifyToken402r27();
    if (!already402r12)
      tx.update(ref384, { status, statusToken402r27: token402r27,
        updatedAt: serverTimestamp() });
  }), 8000);
  return token402r27; // i402r27 act() keys notify on this token
}

export type ReviewDoc = { id: string; name: string; stars: number; text: string; when: string; createdAt?: string };
export const createReviewDoc = (_uid: string, _f: Record<string, unknown>): Promise<string> =>
  Promise.reject(new Error("promoter-only: reviews are admin/ops only")); // i236 no brand reviews
export async function fetchReviewsForCreator(username: string): Promise<ReviewDoc[]> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "reviews"), where("creatorUsername", "==", username), limit(50))));
    return snap.docs.map((x) => { const d = x.data(); return {
      id: x.id, name: String(d.brandName || "Brand"), stars: typeof d.stars === "number" ? d.stars : 5,
      text: String(d.text || ""),
      when: d.createdAt?.toDate ? d.createdAt.toDate().toLocaleDateString("en-GB") : "recently",
    }; }).filter((r) => r.text);
  } catch { return []; }
}

export type DisputeDoc = { id: string; orderId: string; reason: string; detail: string; evidenceLink: string; status: string; raisedBy: string; createdAt?: string;
  updatedAt?: string; resolutionReason319?: string; resolvedAmountCents319?: number }; // i319 outcome discipline record
export async function createDisputeDoc(uid: string, f: Record<string, unknown>): Promise<string> {
  const orderId = String(f.orderId || ""), reason = String(f.reason || "").trim().slice(0, 160),
    detail = String(f.detail || "").trim().slice(0, 4000);
  if (!orderId || !reason || !detail) throw new Error("invalid-dispute");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  const id = `disp-${uid}-${orderId}`.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 140); // i239 one open dispute per promoter+order
  const ref = doc(db, "disputes", id);
  await timeout(runTransaction(db, async (tx) => { // i314 dispute + money freeze atomic, never half-applied
    const snap = await tx.get(ref);
    if (snap.exists() && String(snap.data().status || "open") === "open") return; // idempotent retry
    if (snap.exists()) throw new Error("dispute-already-decided");
    const oRef314 = doc(db, "orders", orderId);
    const oSnap314 = await tx.get(oRef314);
    if (!oSnap314.exists() || String(oSnap314.data().creatorUid || "") !== uid) throw new Error("dispute-order-not-yours314");
    // i319 (0.7) terminal orders cannot re-enter dispute: paid money is
    // already out, cancelled/closed orders already freed their slot.
    // (completed/pending-payment = unpaid available money, still disputable.)
    const oStatus319 = normStatus98(String(oSnap314.data().status || ""));
    if (orderMoneyState98(oStatus319) === "paid" // i402r14 paid synonyms cannot re-enter dispute
        || ["cancelled", "canceled", "rejected", "declined",
          "expired", "withdrawn", "refunded"].includes(oStatus319))
      throw new Error("dispute-order-terminal319");
    tx.set(ref, { orderId, reason, detail, evidenceLink: String(f.evidenceLink || "").slice(0, 500),
      raisedBy: uid, status: "open", createdAt: serverTimestamp() });
    tx.update(oRef314, { status: "Dispute open", disputeId: id, updatedAt: serverTimestamp() });
  }), 8000);
  return id;
}
function mapDispute329(id: string, d: Record<string, unknown>): DisputeDoc {
  const str = (k: string) => String(d[k] || "");
  return { id, orderId: str("orderId"), reason: str("reason"), detail: str("detail"),
    evidenceLink: linkValueNorm402r52(d.evidenceLink) || "", // i402r52 trim/blank-drop; i384 "Open" sorts/badges as open
    status: str("status").trim().toLowerCase() || "open",
    raisedBy: str("raisedBy"),
    resolutionReason319: str("resolutionReason319") || undefined, // i319
    resolvedAmountCents319: Number.isInteger(d.resolvedAmountCents319)
      ? Number(d.resolvedAmountCents319) : undefined,
    createdAt: isoOf311(d.createdAt) || undefined,
    updatedAt: isoOf311(d.updatedAt) || undefined }; // i402 recent-activity sort
}
// i329 (0.9) disputes: open segment first, ordered, 50/page.
export async function fetchAdminDisputes(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<DisputeDoc>> {
  return adminPage329({ col: "disputes",
    actionable: { field: "status", values: expandedStatusVariants402r9(["open"]) }, // i402r19
    map: mapDispute329, key: (d) => d.id,
    sort: (a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1)
      || byCreatedAsc311(a, b) }, cursor329); // i311 open FIFO
}
// i319 (0.7) bare status setter removed: it bypassed every resolve guard
// (open-only, money checks, slot-free, reason). resolveDispute308 is the
// only dispute-outcome path. Export kept so stale imports fail loudly.
export async function setDisputeStatus(_id: string, _status: string): Promise<never> {
  throw new Error("dispute-use-resolve319");
}

// i250 shared ledger cents: integer amountCents is canonical; legacy
// decimal amount converts ONCE here, never re-rounded per page.
export const centsOf250 = (d: { amountCents?: unknown; amount?: unknown }): number =>
  Number.isInteger(d.amountCents) ? Math.max(0, Number(d.amountCents))
  : Math.round(Math.max(0, Number.isFinite(Number(d.amount)) ? Number(d.amount) : 0) * 100);
// i402r25 unknown money is NOT $0.00: a record with neither integer
// amountCents nor a finite amount has UNKNOWN money (display
// "Unknown"), a recorded 0 is a confirmed $0.00, N/A stays "—".
export const moneyKnown402r25 = (d: { amountCents?: unknown; amount?: unknown }): boolean =>
  Number.isInteger(d.amountCents)
  || (typeof d.amount === "number" && Number.isFinite(d.amount));
export type PayoutReceipt322 = { trxId: string; paidAt: string; bdtPaisa: number; fxRate: number;
  method: string; usdCents: number; nameMatch: boolean; accountLast3: string }; // i322 (0.3) one sent payment
export type PayoutDoc = { id: string; amount: number; amountCents?: number; method: string; account: string; status: string; createdAt?: string; reference?: string; holderName?: string; ownerUid?: string;
  paidCents322?: number; receipts322?: PayoutReceipt322[]; grossCents234?: number; amountKnown402r25?: boolean }; // i324 declared snapshot (recomputed at create); i152 no fee field: gross is the amount; i322 paid-so-far + receipts
// Iteration 98 strict status enums (AI Studio/Duck brainstorm): exact
// normalised tokens only — "unpaid" is not paid, "incomplete" is not
// completed, "not selected" is not selected. One money definition:
// approved/pending-payment/completed = available, in-flight = held,
// paid = already paid out (NOT available again), cancelled/rejected
// excluded from lifetime. Unknown stays held so money is never lost.
export const normStatus98 = (s: string) => s.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
export type OrderMoney98 = "available" | "held" | "paid" | "excluded";
export function orderMoneyState98(status: string): OrderMoney98 {
  const v = normStatus98(status);
  if (["paid", "paid out", "payment sent", "payout sent", "disbursed", "transferred", "settled", "released"].includes(v)) return "paid"; // i402m terminal synonyms: "paid out" is PAID, never unknown/restorable
  if (["pending payment", "payment pending", "completed", "complete"].includes(v)) return "available"; // i311 approved=pending/held, Earnings semantics
  if (["cancelled", "canceled", "rejected", "declined", "expired", "withdrawn"].includes(v)) return "excluded";
  return "held";
}
export const isHeldOrder98 = (status: string) => orderMoneyState98(status) === "held";
// i402 ONE deletion-active definition (admin confirm + store check
// share this, never two status lists): paid/excluded are finished;
// a fully-paid legacy completed/pending-payment order (known
// amounts, paid >= gross) is finished too and must not brick
// deletion forever. Everything else blocks — checking/approved/
// disputed/unknown work can still earn or be owed — and unknown
// amounts fail closed (counted, flagged, never treated as $0 paid).
export function deletionActiveOrders398(
  orders: { status?: unknown; amountCents?: unknown; amount?: unknown;
    paidCents311?: unknown }[]):
  { count: number; grossCents: number; paidCents: number;
    remainingCents: number; unknownCount: number } {
  let count = 0, grossCents = 0, paidCents = 0, remainingCents = 0,
    unknownCount = 0;
  for (const o of orders || []) {
    const st398 = orderMoneyState98(String(o?.status || ""));
    if (st398 === "paid" || st398 === "excluded"
        || orderMoneyState311(String(o?.status || "")) === "excluded") continue;
    const grossKnown398 = o.amountCents !== undefined && o.amountCents !== null
      ? Number.isInteger(o.amountCents) && Number(o.amountCents) >= 0
      : (typeof o.amount === "number" && Number.isFinite(o.amount)
          && o.amount >= 0)
        || (typeof o.amount === "string" && o.amount.trim() !== ""
          && Number.isFinite(Number(o.amount)) && Number(o.amount) >= 0);
    const paidKnown398 = o.paidCents311 === undefined || o.paidCents311 === null
      || (Number.isInteger(o.paidCents311) && Number(o.paidCents311) >= 0);
    const gross398 = grossKnown398 ? centsOf250(o as never) : 0;
    const paid398 = paidKnown398 && Number.isInteger(o.paidCents311)
      ? Number(o.paidCents311) : 0;
    if (st398 === "available" && grossKnown398 && paidKnown398
        && paid398 >= gross398) continue; // fully-paid legacy spelling
    count++; grossCents += gross398; paidCents += paid398;
    if (grossKnown398 && paidKnown398)
      remainingCents += Math.max(0, gross398 - paid398);
    else unknownCount++; // unknown amount: block, never fake $0
  }
  return { count, grossCents, paidCents, remainingCents, unknownCount };
}
export type PayoutState98 = "paid" | "pending" | "failed" | "unknown";
export function payoutStatus98(status: string): PayoutState98 {
  const v = normStatus98(status).replace(/\(demo\)/g, "").trim();
  if (["paid", "paid out", "completed", "complete", "success", "successful", "sent", "disbursed", "payment sent", "payout sent", "transferred", "settled", "released"].includes(v)) return "paid"; // i402m terminal synonyms never unknown
  if (["requested", "pending", "processing", "scheduled", "in progress", "approved"].includes(v)) return "pending";
  if (["failed", "failure", "returned", "rejected", "declined", "cancelled", "canceled"].includes(v)) return "failed";
  return "unknown";
}
// i322-pure-start (0.3+0.4 receipt + partial-pay; selftest extracts this block)
// Legacy tolerant: no paidCents322 field = paid status means full gross
// was sent (pre-receipt era), anything else means nothing sent yet.
export function payoutPaidCents322(p: { status?: unknown; amountCents?: unknown; amount?: unknown; paidCents322?: unknown }): number {
  const gross = centsOf250(p);
  if (Number.isInteger(p.paidCents322)) return Math.min(gross, Math.max(0, Number(p.paidCents322)));
  return payoutStatus98(String(p.status || "")) === "paid" ? gross : 0;
}
export const payoutRemainingCents322 = (p: Parameters<typeof payoutPaidCents322>[0]): number =>
  Math.max(0, centsOf250(p) - payoutPaidCents322(p));
// i376 open (still-owed) remainder across a promoter's payout requests:
// pending/unknown hold their remainder; paid remainder is 0 and failed
// remainder was refunded, so both are excluded. Unknown fails closed.
export const openPayoutRemaining376 = (ps: Parameters<typeof payoutPaidCents322>[0][]): number =>
  ps.reduce((sum, p) => ["pending", "unknown"].includes(payoutStatus98(String(p.status || "")))
    ? sum + payoutRemainingCents322(p) : sum, 0);
// Money that must stay out of "available": pending/unknown hold the full
// request, paid holds full gross, failed holds ONLY the part already
// sent (0.4: failed partial refunds only the unpaid remainder).
export function payoutHeldCents322(p: Parameters<typeof payoutPaidCents322>[0]): number {
  const st = payoutStatus98(String(p.status || ""));
  if (st === "failed") return payoutPaidCents322(p);
  return centsOf250(p); // pending / unknown / paid: full request held
}
export const failedRefundCents322 = (grossCents: number, paidCents: number): number =>
  Math.max(0, grossCents - Math.max(0, paidCents)); // i322 remainder only
export function planPartialPay322(grossCents: number, alreadyPaidCents: number, payCents: number):
  { newPaidCents: number; remainingCents: number; completes: boolean } {
  if (!Number.isInteger(grossCents) || grossCents <= 0 || !Number.isInteger(alreadyPaidCents)
      || alreadyPaidCents < 0 || alreadyPaidCents >= grossCents)
    throw new Error("payout-not-payable322");
  if (!Number.isInteger(payCents) || payCents <= 0) throw new Error("payout-amount-invalid322");
  if (payCents > grossCents - alreadyPaidCents) throw new Error("payout-overpay322"); // never mark-full-after-partial / overpay
  const newPaidCents = alreadyPaidCents + payCents;
  return { newPaidCents, remainingCents: grossCents - newPaidCents, completes: newPaidCents === grossCents };
}
// TrxID format: warn-not-block (owner default). bKash/Nagad alphanumeric
// 8-12, Binance free-text (tx hash / UID) at least 8.
// i371 one canonical TrxID: spaces/hyphens stripped, bKash/Nagad
// uppercased — "abc-1234 5678" and "ABC12345678" are the SAME TrxID
// for duplicate + registry checks, never two payments.
export const normalizeTrx371 = (method: string, trxId: string): string => {
  const s = String(trxId || "").trim().replace(/[\s-]+/g, "");
  return method === "Binance" ? s : s.toUpperCase();
};
export const trxWarn322 = (method: string, trxId: string): boolean => {
  const t = normalizeTrx371(method, trxId);
  return method === "Binance" ? t.length < 8 : !/^[A-Z0-9]{8,12}$/.test(t);
};
export type ReceiptInput322 = { trxId: string; paidAt: string; bdtPaisa: number; fxRate: number;
  method: string; usdCents: number; nameMatch: boolean; accountLast3: string };
// i376 canonical last-3: email accounts verify the local part tail
// (typing "com" verified nothing); everything lowercased so a stored
// "COM"/"ABC" never false-rejects. bKash/Nagad digits unchanged.
export const accountTail376 = (account: string): string => {
  const a = account.replace(/\s+/g, "");
  const local = a.includes("@") ? a.split("@")[0] : a;
  return local.replace(/[^A-Za-z0-9]/g, "").slice(-3).toLowerCase();
};
export function validateReceipt322(r: ReceiptInput322, ctx: { method: string; account: string;
  enforceFx376?: boolean; createdAtMs376?: number | null }): string[] {
  const errs: string[] = []; // error codes, UI maps to bn/en
  if (!["bKash", "Nagad", "Binance"].includes(r.method)) errs.push("receipt-method322");
  else if (r.method !== ctx.method) errs.push("receipt-method-mismatch322"); // paid rail must be the requested rail
  // i398 mirror rules receiptOk322 charset exactly (was length-only:
  // a symbol TrxID passed the sheet, then rules denied the whole tx)
  const trx398 = normalizeTrx371(r.method, r.trxId);
  if (!(r.method === "Binance" ? /^[A-Za-z0-9]{8,80}$/ : /^[A-Z0-9]{8,80}$/).test(trx398))
    errs.push("receipt-trxid322"); // i371 normalized
  const at = Date.parse(r.paidAt);
  // i376 paidAt bounded both ways: not future, not ancient, and never
  // before the payout request existed (24h clock-skew grace).
  if (!r.paidAt || Number.isNaN(at) || at > Date.now() + 24 * 3600 * 1000
      || at < Date.now() - 90 * 24 * 3600 * 1000
      || (ctx.createdAtMs376 != null && at < ctx.createdAtMs376 - 24 * 3600 * 1000))
    errs.push("receipt-paidat322");
  if (!Number.isInteger(r.bdtPaisa) || r.bdtPaisa <= 0) errs.push("receipt-bdt322");
  if (!Number.isFinite(r.fxRate) || r.fxRate <= 0 || r.fxRate >= 100000) errs.push("receipt-fx322");
  if (!Number.isInteger(r.usdCents) || r.usdCents <= 0) errs.push("payout-amount-invalid322");
  if (r.nameMatch !== true) errs.push("receipt-namematch322");
  // i376 BDT must match USD x FX within 1% (min ৳1 slack) when enforced
  // (store, unless the owner recorded an audited override reason).
  // i402r28 R97: the override is capped at 5% HARD — rules carried a
  // ±50% band, so a stale/buggy client could record BDT 50% off the
  // USD x FX truth. Client + rules now share the same ±5% ceiling
  // (min ৳1 slack); 1-5% stays overridable with an audited reason
  // (fees/spread), beyond 5% the BDT or FX figure itself is wrong.
  if (Number.isInteger(r.bdtPaisa) && r.bdtPaisa > 0
      && Number.isFinite(r.fxRate) && r.fxRate > 0
      && Number.isInteger(r.usdCents) && r.usdCents > 0) {
    const expected376 = Math.round(r.usdCents * r.fxRate);
    if (Math.abs(r.bdtPaisa - expected376) > Math.max(100, expected376 * 0.05))
      errs.push("receipt-fx-hard402r28");
    else if (ctx.enforceFx376
        && Math.abs(r.bdtPaisa - expected376) > Math.max(100, expected376 * 0.01))
      errs.push("receipt-fx-mismatch376");
  }
  const tail = accountTail376(ctx.account);
  if (!tail || r.accountLast3.trim().toLowerCase() !== tail) errs.push("receipt-last3-322");
  return errs;
}
// ৳ echo with lakh grouping (en-IN): ৳1,23,456.50 — display only.
export const bdtEcho322 = (paisa: number): string =>
  "৳" + (Math.max(0, paisa) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
// Account grouped for reading aloud / copy-check: BD wallet 01XXX-XXX-XXX,
// other digit strings in 4s, email/UID left as-is.
export function groupAccount322(account: string): string {
  const a = account.replace(/\s+/g, "");
  if (/^01[3-9]\d{8}$/.test(a)) return `${a.slice(0, 5)}-${a.slice(5, 8)}-${a.slice(8)}`;
  if (/^\d{7,}$/.test(a)) return a.replace(/(\d{4})(?=\d)/g, "$1-");
  return a;
}
export function maskAccount322(account: string): string { // i322 CSV/history masking
  const a = account.replace(/\s+/g, "");
  if (a.includes("@")) { const [u, d] = a.split("@"); return `${(u || "").slice(0, 1)}•••@${d || ""}`; }
  return a.length <= 3 ? "•••" : `•••${a.slice(-3)}`;
}
export const maskTrx322 = (trxId: string): string =>
  trxId.trim().length <= 4 ? "••••" : `••••${trxId.trim().slice(-4)}`;
// i322-pure-end
// i338-pure-start (1.3 proof verdict + 1.4 payout run; selftest extracts
// centsOf250..i338-pure-end). Pure only: parse/canonicalise/group/CSV.
// Money figures are never invented here — views/amounts/FX stay
// admin-entered; these helpers only read, echo and guard them.
// Counted-views input the owner actually types on a phone: Bangla digits
// (১.৫ লাখ), lakh/crore/hajar words, comma grouping (1,500,000 and
// 15,00,000), M/K suffixes (1.5M). Returns a whole view count or null —
// null is "cannot read this", never silently 0.
export function parseViews338(input: unknown): number | null {
  if (typeof input === "number")
    return Number.isInteger(input) && input >= 0 && input <= 1e12 ? input : null;
  if (typeof input !== "string") return null;
  let s = input.trim()
    .replace(/[০-৯]/g, (d) => String("০১২৩৪৫৬৭৮৯".indexOf(d))) // Bangla digits
    .replace(/।/g, ".") // Bangla danda typed as decimal point
    .toLowerCase();
  if (!s) return null;
  s = s.replace(/\s*(views?|ভিউ)\s*$/, "").trim(); // trailing unit word
  const units338: [RegExp, number][] = [
    [/\s*(কোটি|crores?|cr)$/, 1e7],
    [/\s*(লাখ|lakhs?|lacs?)$/, 1e5],
    [/\s*(মিলিয়ন|millions?|m)$/, 1e6],
    [/\s*(হাজার|hajars?|thousands?|k)$/, 1e3],
    [/\s*(বিলিয়ন|billions?|b)$/, 1e9],
  ];
  let mult338 = 1;
  for (const [re, m] of units338) if (re.test(s)) { mult338 = m; s = s.replace(re, "").trim(); break; }
  if (!s || /[^\d.,]/.test(s)) return null; // signs/letters/junk never parse
  if ((s.match(/\./g) || []).length > 1) return null;
  if (s.includes(",")) { // comma grouping must be well-formed, either style
    const [intPart, ...fracParts] = s.split(".");
    if (fracParts.length > 1 || (fracParts[0] !== undefined && !/^\d+$/.test(fracParts[0]))) return null;
    if (!/^\d{1,3}(,\d{2,3})+$/.test(intPart)) return null; // 1,500,000 / 15,00,000 ok; 1,,5 / ,5 / 5, not
    s = intPart.replace(/,/g, "") + (fracParts[0] ? "." + fracParts[0] : "");
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n338 = Number(s) * mult338;
  if (!Number.isFinite(n338) || n338 < 0 || n338 > 1e12) return null;
  const rounded338 = Math.round(n338);
  // 1.5 with no unit is not a view count; 1.5 lakh / 1500000.0 are exact.
  return Math.abs(n338 - rounded338) < 1e-6 ? rounded338 : null;
}
// One-glance echo: 1,500,000 (15 লাখ · 1.5M) — display only.
export function viewsEcho338(views: number): string {
  const v = Math.max(0, Math.floor(Number.isFinite(views) ? views : 0));
  const trim338 = (x: number) => String(Math.round(x * 100) / 100);
  const parts338 = v >= 1e7 ? [`${trim338(v / 1e7)} কোটি`, `${trim338(v / 1e6)}M`]
    : v >= 1e5 ? [`${trim338(v / 1e5)} লাখ`, `${trim338(v / 1e6)}M`]
    : v >= 1e3 ? [`${trim338(v / 1e3)} হাজার`] : [];
  return v.toLocaleString("en-US") + (parts338.length ? ` (${parts338.join(" · ")})` : "");
}
// >3x the promoter's own expected views = stop and re-check the proof
// (warn + confirm in UI, never auto-block: a post can genuinely blow up).
export const viewsOverExpected338 = (views: number, expected: number): boolean =>
  Number.isFinite(views) && Number.isFinite(expected) && expected > 0 && views > expected * 3;
// Canonical proof link for duplicate detection: same post pasted with
// tracking params / www / m. / youtu.be-vs-watch / trailing slash must
// compare equal. Unparseable or non-http(s) links canonicalise to ""
// (never flagged as duplicates of each other).
export function canonicalProofUrl338(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  let u: URL;
  try { u = new URL(s); } catch { return ""; }
  if (!/^https?:$/.test(u.protocol)) return "";
  let host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, "");
  let path = u.pathname.replace(/\/+$/, "") || "/";
  try { path = decodeURIComponent(path); } catch { /* keep raw path */ }
  const params = new URLSearchParams(u.search);
  // YouTube: youtu.be/ID, /watch?v=ID, /shorts/ID, /live/ID, /embed/ID are one post.
  const yt338 = host === "youtu.be" ? path.slice(1).split("/")[0]
    : (host === "youtube.com" || host === "youtube-nocookie.com")
      ? (path === "/watch" ? params.get("v") || ""
        : (path.match(/^\/(?:shorts|live|embed|v)\/([^/]+)/) || [])[1] || "")
      : "";
  if (yt338) return `youtube.com/watch?v=${yt338}`;
  if (host === "youtu.be") host = "youtube.com";
  const drop338 = /^(utm_\w+|fbclid|igsh|igshid|si|feature|ref|ref_src|ref_url|share_id|s|t|_r|_t|checksum|mibextid|rdid|wtsid)$/i;
  const kept338 = [...params.entries()].filter(([k]) => !drop338.test(k))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`).join("&");
  return host + path + (kept338 ? "?" + kept338 : "");
}
// orderId -> other orderIds sharing its canonical proof link (loaded set).
export function duplicateProof338(
  orders: { id: string; proofLink?: string; liveLink?: string; proofLinks?: ProofLink402[] }[]):
  Map<string, string[]> {
  const byCanon338 = new Map<string, string[]>();
  for (const o of orders) {
    const urls402 = o.proofLinks?.length ? o.proofLinks.map((l) => l.url)
      : [o.liveLink || o.proofLink || ""]; // i402 every submitted link dedupes
    for (const u402 of urls402) {
      const c = proofFingerprint378(u402); // i378 platform:id variants group together
      if (!c) continue;
      const ids402 = byCanon338.get(c) || [];
      if (!ids402.includes(o.id)) byCanon338.set(c, [...ids402, o.id]);
    }
  }
  const out338 = new Map<string, string[]>();
  for (const ids of byCanon338.values())
    if (ids.length > 1) for (const id of ids)
      out338.set(id, ids.filter((x) => x !== id));
  return out338;
}
// i378 platform content-id fingerprint: the same post shared via
// different URL shapes (TikTok @user/video vs share params, Facebook
// watch?v= vs /videos/ vs /reel/, YouTube shorts vs watch vs youtu.be,
// Instagram reel vs p) must be ONE registry claim. Extractable
// platform:id wins; anything else falls back to the canonical URL.
// Shortlinks that hide the id (vm./vt.tiktok.com, fb.watch, FB
// /share/v/ codes) cannot be resolved client-side, so they claim by
// canonical shortlink only — a shortlink and its long form of the
// same post still differ (documented remainder, loaded-duplicate
// banner + owner override are the soft net).
export function proofFingerprint378(raw: unknown): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  let u: URL;
  try { u = new URL(s); } catch { return ""; }
  if (!/^https?:$/.test(u.protocol)) return "";
  const host = u.hostname.toLowerCase().replace(/^(www|m|mobile)\./, "");
  const path = u.pathname.replace(/\/+$/, "") || "/";
  const params = new URLSearchParams(u.search);
  const yt378 = host === "youtu.be" ? path.slice(1).split("/")[0]
    : (host === "youtube.com" || host.endsWith(".youtube.com")
        || host === "youtube-nocookie.com")
      ? (path === "/watch" ? params.get("v") || ""
        : (path.match(/^\/(?:shorts|live|embed|v)\/([^/]+)/) || [])[1] || "")
      : "";
  if (/^[A-Za-z0-9_-]{6,20}$/.test(yt378)) return `youtube:${yt378}`;
  if (host === "tiktok.com") {
    const m378 = path.match(/\/(?:video|photo)\/(\d{6,25})(?:\/|$)/)
      || path.match(/^\/embed\/v2\/(\d{6,25})/)
      || path.match(/^\/share\/video\/(\d{6,25})/);
    if (m378) return `tiktok:${m378[1]}`;
    const item378 = params.get("item_id") || params.get("aweme_id") || "";
    if (/^\d{6,25}$/.test(item378)) return `tiktok:${item378}`;
  }
  if (host === "facebook.com" || host.endsWith(".facebook.com")
      || host === "fb.com") {
    const v378 = params.get("v") || params.get("video_id") || "";
    if (/^\d{6,25}$/.test(v378) && (path === "/watch" || path.startsWith("/watch/")))
      return `facebook:${v378}`;
    const m378 = path.match(/\/(?:videos|reel|reels)\/(\d{6,25})(?:\/|$)/)
      || path.match(/\/posts\/(\d{6,25})(?:\/|$)/);
    if (m378) return `facebook:${m378[1]}`;
    const fbid378 = params.get("story_fbid") || params.get("fbid") || "";
    if (/^\d{6,25}$/.test(fbid378)) return `facebook:${fbid378}`;
  }
  if (host === "instagram.com") {
    const m378 = path.match(/^\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]{5,30})(?:\/|$)/);
    if (m378) return `instagram:${m378[1]}`;
  }
  const c378 = canonicalProofUrl338(s);
  return c378 ? `url:${c378}` : "";
}
// i379 weak fingerprint: shortlinks / platform links with no
// extractable post id claim by canonical URL only, so the same post
// via its long form would NOT collide in the registry. Client-side
// mitigation (no server resolve): admin UI warns + confirms with the
// amount before money releases on a weak link. Generic url: links on
// unknown hosts are NOT weak (canonical URL is their identity).
export function proofFingerprintWeak379(raw: unknown): boolean {
  const fp379 = proofFingerprint378(raw);
  if (!fp379.startsWith("url:")) return false;
  let u379: URL;
  try { u379 = new URL(String(raw || "").trim()); } catch { return true; }
  const host379 = u379.hostname.toLowerCase().replace(/^(www|m|mobile)\./, "");
  const path379 = u379.pathname.toLowerCase();
  if (["vm.tiktok.com", "vt.tiktok.com", "fb.watch", "bit.ly",
       "tinyurl.com", "t.co", "goo.gl", "rb.gy", "cutt.ly",
       "shorturl.at", "is.gd", "s.id"].includes(host379)) return true;
  if (host379 === "tiktok.com" && /^\/t\//.test(path379)) return true;
  if ((host379 === "facebook.com" || host379.endsWith(".facebook.com")
       || host379 === "instagram.com") && path379.startsWith("/share/"))
    return true;
  // known platform host but no post id extracted = identity unknown
  return ["tiktok.com", "facebook.com", "instagram.com", "youtube.com",
    "youtu.be", "fb.com"].some((h379) => host379 === h379
    || host379.endsWith("." + h379));
}
// i378 synchronous SHA-256 (pure, selftest-vector-verified): registry
// doc ids must not collide on long/encoded URLs the way the short
// i377 hash could; sync so transaction write phases stay sync.
export function sha256Hex378(text: string): string {
  const K378 = [0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const bytes378 = new TextEncoder().encode(text);
  const bitLen378 = bytes378.length * 8;
  const padded378 = new Uint8Array(((bytes378.length + 9 + 63) >> 6) << 6);
  padded378.set(bytes378); padded378[bytes378.length] = 0x80;
  const dv378 = new DataView(padded378.buffer);
  dv378.setUint32(padded378.length - 4, bitLen378 >>> 0);
  dv378.setUint32(padded378.length - 8, Math.floor(bitLen378 / 4294967296));
  let h378 = [0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const w378 = new Uint32Array(64);
  const rotr378 = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off378 = 0; off378 < padded378.length; off378 += 64) {
    for (let i378 = 0; i378 < 16; i378++)
      w378[i378] = dv378.getUint32(off378 + i378 * 4);
    for (let i378 = 16; i378 < 64; i378++) {
      const s0378 = rotr378(w378[i378 - 15], 7) ^ rotr378(w378[i378 - 15], 18)
        ^ (w378[i378 - 15] >>> 3);
      const s1378 = rotr378(w378[i378 - 2], 17) ^ rotr378(w378[i378 - 2], 19)
        ^ (w378[i378 - 2] >>> 10);
      w378[i378] = (w378[i378 - 16] + s0378 + w378[i378 - 7] + s1378) >>> 0;
    }
    let [a378, b378, c378, d378, e378, f378, g378, hh378] = h378;
    for (let i378 = 0; i378 < 64; i378++) {
      const t1378 = (hh378 + (rotr378(e378, 6) ^ rotr378(e378, 11) ^ rotr378(e378, 25))
        + ((e378 & f378) ^ (~e378 & g378)) + K378[i378] + w378[i378]) >>> 0;
      const t2378 = ((rotr378(a378, 2) ^ rotr378(a378, 13) ^ rotr378(a378, 22))
        + ((a378 & b378) ^ (a378 & c378) ^ (b378 & c378))) >>> 0;
      hh378 = g378; g378 = f378; f378 = e378; e378 = (d378 + t1378) >>> 0;
      d378 = c378; c378 = b378; b378 = a378; a378 = (t1378 + t2378) >>> 0;
    }
    h378 = h378.map((x378, i378) =>
      (x378 + [a378, b378, c378, d378, e378, f378, g378, hh378][i378]) >>> 0);
  }
  return h378.map((x378) => x378.toString(16).padStart(8, "0")).join("");
}
// i377 durable duplicate-proof registry, i378 fingerprint-keyed:
// duplicateProof338 only sees LOADED orders, so the same post approved
// on two campaigns/promoters (one unloaded) could be paid twice.
// proofRegistry377/{pr2-sha256(fingerprint)} is written in the SAME
// transaction that releases money (proof approve, dispute release,
// frozen-proof correction): first approval registers the fingerprint;
// a later approval of the same fingerprint on a DIFFERENT order blocks
// with the first order + amount shown, unless the owner records an
// audited override reason (appended to overrides377, first
// registration never overwritten). Legacy i377 entries
// (pr-hash(canonical)) are read in the same tx and honoured as claims,
// so pre-i378 registrations still block; own legacy entries migrate
// to the pr2 doc on touch. Claims are NEVER deleted (i378): a
// corrected-away proof stays claimed forever, so the old post can
// never be paid again on another order; legitimate reuse goes through
// the audited override reason. Registry failure fails the tx closed.
export const proofRegistryId377 = (canonical: string): string =>
  `pr-${hash311(canonical)}`; // i378 legacy i377 doc id (read-only compat)
export const proofRegistryId378 = (fingerprint: string): string =>
  `pr2-${sha256Hex378(fingerprint)}`;
// i402r25 ONE proof-link truth everywhere (registry, dispute,
// card): the submitted proofLink wins; proof.liveLink is only the
// legacy fallback. Before, registry read liveLink first while
// dispute read proofLink first — two posts could be judged.
export const proofLinkTruth402r25 = (d: Record<string, unknown>): string =>
  String(d.proofLink || "").trim()
  || (d.proof && typeof d.proof === "object"
    ? String((d.proof as Record<string, unknown>).liveLink || "").trim() : "");
const proofLinkOf378 = proofLinkTruth402r25;
export const proofCanonicalOf377 = (d: Record<string, unknown>): string =>
  canonicalProofUrl338(proofLinkOf378(d));
export const proofFingerprintOf378 = (d: Record<string, unknown>): string =>
  proofFingerprint378(proofLinkOf378(d));
type ProofRegArgs377 = { orderId: string; creatorUid: string; campaignId: string;
  amountCents: number; views: number; canonical: string; fingerprint: string;
  overrideReason?: string; actorUid?: string };
type ProofRegSnap378 = { exists: () => boolean;
  data: () => Record<string, unknown> };
type ProofRegSnaps378 = { snap: ProofRegSnap378 | null;
  legacySnap: ProofRegSnap378 | null };
// Read phase (before any tx write): new pr2 doc + legacy i377 doc.
async function readProofRegistry377(tx: { get: (r: never) => Promise<never> },
  db: unknown, doc: (...a: never[]) => never,
  canonical: string, fingerprint: string): Promise<ProofRegSnaps378> {
  if (!fingerprint) return { snap: null, legacySnap: null };
  const snap = await tx.get(doc(db as never, "proofRegistry377" as never,
    proofRegistryId378(fingerprint) as never) as never) as ProofRegSnap378;
  const legacySnap = canonical ? await tx.get(doc(db as never,
    "proofRegistry377" as never,
    proofRegistryId377(canonical) as never) as never) as ProofRegSnap378 : null;
  return { snap, legacySnap };
}
// Write phase: register / refresh own entry / audited override / block.
function applyProofRegistry377(tx: {
    set: (r: never, d: never) => void; update: (r: never, d: never) => void },
  db: unknown, doc: (...a: never[]) => never,
  serverTimestamp: () => unknown,
  snaps: ProofRegSnaps378 | null,
  a: ProofRegArgs377): void {
  if (!a.fingerprint) return;
  const ref = doc(db as never, "proofRegistry377" as never,
    proofRegistryId378(a.fingerprint) as never);
  const create378 = () => tx.set(ref as never, {
    canonical377: a.canonical.slice(0, 500),
    fingerprint378: a.fingerprint.slice(0, 600),
    orderId: a.orderId, creatorUid: a.creatorUid.slice(0, 128),
    campaignId: a.campaignId.slice(0, 200), amountCents: a.amountCents,
    views377: a.views, overrides377: [],
    createdAt: serverTimestamp(), updatedAt: serverTimestamp() } as never);
  const blocker378 = snaps?.snap?.exists() ? snaps.snap
    : snaps?.legacySnap?.exists() ? snaps.legacySnap : null;
  if (!blocker378) { create378(); return; }
  const reg = blocker378.data();
  const isNew378 = blocker378 === snaps?.snap;
  if (isNew378 && String(reg.fingerprint378 || "") !== a.fingerprint)
    throw new Error("proof-registry-collision377"); // hash collision: fail closed
  if (!isNew378 && String(reg.canonical377 || "") !== a.canonical)
    throw new Error("proof-registry-collision377"); // legacy hash collision
  // i379 re-approve must not loop: an order already recorded as an
  // audited override (or the legacy first owner after an override
  // created the pr2 doc under the other order) releases again
  // without re-typing the reason. No write: first registration and
  // the append-only overrides list stay untouched (rules prefix).
  const regs379 = [snaps?.snap, snaps?.legacySnap]
    .filter((x379) => x379?.exists())
    .map((x379) => x379!.data());
  if (regs379.some((r379) => Array.isArray(r379.overrides377)
      && r379.overrides377.some((x379) => x379 && typeof x379 === "object"
        && String((x379 as Record<string, unknown>).orderId || "") === a.orderId)))
    return; // i379 already-overridden order: audited once, no loop
  if (String(reg.orderId || "") === a.orderId) {
    if (isNew378) tx.update(ref as never, { amountCents: a.amountCents,
      views377: a.views, updatedAt: serverTimestamp() } as never);
    else create378(); // i378 own legacy claim migrates to pr2 doc
    return;
  }
  if (regs379.some((r379) => String(r379.orderId || "") === a.orderId))
    return; // i379 legacy first owner; pr2 doc belongs to the override
  const reason = cutSafe384(String(a.overrideReason || "").trim(), 300);
  const prevOverrides = Array.isArray(reg.overrides377) ? reg.overrides377 : [];
  if (reason.length < 3 || prevOverrides.length >= 20)
    throw new Error(`proof-duplicate-registry377|${String(reg.orderId || "")}`
      + `|${Number.isInteger(reg.amountCents) ? Number(reg.amountCents) : 0}`
      + `|${String(reg.campaignId || "")}|${String(reg.creatorUid || "")}`
      + `|${a.amountCents}`);
  if (isNew378) {
    if (!prevOverrides.some((x) => x && typeof x === "object"
        && String((x as Record<string, unknown>).orderId || "") === a.orderId))
      tx.update(ref as never, { overrides377: [...prevOverrides,
        { orderId: a.orderId, amountCents: a.amountCents, reason,
          at: new Date().toISOString() }], updatedAt: serverTimestamp() } as never);
  } else create378(); // i378 override vs legacy claim: pr2 doc + audit below
  tx.set(doc(db as never, "auditLogs" as never,
    `audit-proof-dup-override377-${hash311(a.orderId + "|" + a.fingerprint)}` as never) as never,
    { actorUid: a.actorUid || "admin", actor: "admin",
      action: "proof.duplicate-override377", target: a.orderId.slice(0, 160),
      detail: `${reason} · first ${String(reg.orderId || "")} `
        + `${Number.isInteger(reg.amountCents) ? Number(reg.amountCents) : 0}c `
        + `· this ${a.amountCents}c · ${a.fingerprint.slice(0, 120)}`.slice(0, 500),
      createdAt: serverTimestamp() } as never);
}
// 1.4 payout run: pending only, grouped bKash -> Nagad -> Binance (owner
// does one app at a time), oldest first inside a group. Unknown legacy
// methods go last, labelled as-is, never silently dropped.
export const PAYOUT_RUN_ORDER338 = ["bKash", "Nagad", "Binance"];
export type PayoutRunRow338 = { id: string; method: string; status: string;
  createdAt?: string; amountCents?: unknown; amount?: unknown; paidCents322?: unknown };
export function payoutRunGroups338<T extends PayoutRunRow338>(payouts: T[]):
  { method: string; items: T[]; remainingCents: number }[] {
  const pending338 = payouts.filter((p) => payoutStatus98(p.status) === "pending")
    .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || ""))
      || a.id.localeCompare(b.id));
  const groups338 = new Map<string, T[]>();
  for (const p of pending338) {
    const m = PAYOUT_RUN_ORDER338.includes(p.method) ? p.method : (p.method || "Unknown");
    groups338.set(m, [...(groups338.get(m) || []), p]);
  }
  const rank338 = (m: string) => { const i = PAYOUT_RUN_ORDER338.indexOf(m); return i < 0 ? 99 : i; };
  return [...groups338.entries()].sort(([a], [b]) => rank338(a) - rank338(b) || a.localeCompare(b))
    .map(([method, items]) => ({ method, items,
      remainingCents: items.reduce((sum, p) => sum + payoutRemainingCents322(p), 0) }));
}
// Spreadsheet formula-injection-safe cell: a holder named "=2+5" or
// " @SUM(...)" must open as text, never execute. Quotes/newlines escaped.
export const csvCell338 = (v: unknown): string => {
  const s = String(v ?? "");
  const guarded338 = /^\s*[=+\-@\t\r|%]/.test(s) ? "'" + s : s;
  return `"${guarded338.replace(/"/g, '""')}"`;
};
export type PayoutCsvRow338 = PayoutRunRow338 & { ownerUid?: string; account: string;
  holderName?: string; receipts322?: { trxId: string; bdtPaisa: number; paidAt: string;
    method?: string }[] }; // i402r55 receipt method rides along for the BDT rule below
// Masked, filtered payout CSV (1.4): account + TrxID never leave in full,
// filter is status (all|pending|paid|failed) x method (all|bKash|Nagad|
// Binance). Returns the CSV text and how many data rows it carries.
export function payoutCsv338(rows: PayoutCsvRow338[],
  filter: { status?: string; method?: string } = {}): { csv: string; count: number } {
  const kept338 = rows.filter((p) =>
    (!filter.status || filter.status === "all" || payoutStatus98(p.status) === filter.status)
    && (!filter.method || filter.method === "all" || p.method === filter.method));
  const head338 = ["id", "promoterUid", "method", "accountMasked", "holder", "amountUSD",
    "paidUSD", "remainingUSD", "status", "createdAt", "receiptsTrxMasked", "bdtTotal", "lastPaidAt"];
  const body338 = kept338.map((p) => [p.id, p.ownerUid || "", p.method,
    maskAccount322(p.account || ""), p.holderName || "",
    (centsOf250(p) / 100).toFixed(2), (payoutPaidCents322(p) / 100).toFixed(2),
    (payoutRemainingCents322(p) / 100).toFixed(2), p.status, p.createdAt || "",
    (p.receipts322 || []).map((r) => maskTrx322(r.trxId)).join(" "),
    // i402r55 Binance pays USD, no BDT sent: a blank-FX Binance
    // receipt stores bdtPaisa = usdCents (fx 1 placeholder), so
    // summing it here exported an invented taka figure ($100
    // Binance read as bdtTotal 100.00) while the BDT tile, 360
    // and receipt card all exclude Binance. Same rule here:
    // receipt-method OR payout-method Binance never counts as BDT
    // (legacy receipts may lack a method; valid ones must match).
    ((p.receipts322 || []).filter((r) => r.method !== "Binance"
      && p.method !== "Binance")
      .reduce((sum, r) => sum + (r.bdtPaisa || 0), 0) / 100).toFixed(2),
    (p.receipts322 || []).length ? p.receipts322![p.receipts322!.length - 1].paidAt : ""]);
  return { csv: "\uFEFF" + [head338, ...body338].map((r) => r.map(csvCell338).join(",")).join("\r\n"), // i381 CRLF
    count: kept338.length }; // BOM: Bengali names open correctly in Excel
}
// Masked run summary for share/copy (1.4): counts + remaining per method,
// no account numbers at all. Figures come from the loaded requests only.
export function payoutRunSummary338(payouts: PayoutRunRow338[],
  doneCount: number, totalCount: number): string {
  const groups338 = payoutRunGroups338(payouts);
  const usd338 = (c: number) => "$" + (c / 100).toFixed(2);
  const lines338 = groups338.map((g) =>
    `${g.method}: ${g.items.length} waiting · ${usd338(g.remainingCents)} remaining`);
  const total338 = groups338.reduce((s, g) => s + g.remainingCents, 0);
  return [`Iftopia payout run — ${doneCount}/${totalCount} done`,
    ...(lines338.length ? lines338 : ["Nothing waiting."]),
    `Total remaining: ${usd338(total338)}`].join("\n");
}
// i338-pure-end
// i339-pure-start (1.2 needs-me-now triage + queue age/SLA + safe bulk;
// selftest extracts centsOf250..i339-pure-end). Pure only. SLA hours are
// an INTERNAL working aim for the owner queue, never a promise shown to
// promoters. Age comes from the record's createdAt; an undated legacy
// record says "age unknown" — an age is never guessed or invented.
export type TriageKind339 = "payout" | "proof" | "application" | "dispute"
  | "ticket" | "verification" | "report" | "contact";
export const TRIAGE_SLA_HOURS339: Record<TriageKind339, number> = {
  dispute: 24, ticket: 24, report: 24, payout: 48, proof: 48,
  contact: 48, application: 72, verification: 72 };
const TRIAGE_WEIGHT339: Record<TriageKind339, number> = {
  dispute: 3, payout: 3, proof: 2, report: 2, ticket: 1.5,
  contact: 1.25, application: 1, verification: 1 };
export type AgeBand339 = "fresh" | "waiting" | "overdue" | "critical" | "unknown";
// Band vs the kind's SLA aim: <½ SLA fresh, <SLA waiting, <2×SLA
// overdue, ≥2×SLA critical. A future stamp (clock skew) is age 0.
export function queueAge339(kind: TriageKind339, createdAt: string | undefined,
  nowMs: number): { ageMs: number | null; band: AgeBand339; slaHours: number } {
  const slaHours = TRIAGE_SLA_HOURS339[kind];
  const at = createdAt ? Date.parse(createdAt) : NaN;
  if (!Number.isFinite(at)) return { ageMs: null, band: "unknown", slaHours };
  const ageMs = Math.max(0, nowMs - at);
  const slaMs = slaHours * 3600e3;
  const band: AgeBand339 = ageMs < slaMs / 2 ? "fresh"
    : ageMs < slaMs ? "waiting" : ageMs < slaMs * 2 ? "overdue" : "critical";
  return { ageMs, band, slaHours };
}
// Compact age: 12m / 5h / 3d 4h / 9d. Unknown stays unknown.
export function ageText339(ageMs: number | null): string {
  if (ageMs === null || !Number.isFinite(ageMs)) return "unknown";
  const mins = Math.floor(Math.max(0, ageMs) / 60e3);
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24), restH = hours % 24;
  return restH ? `${days}d ${restH}h` : `${days}d`;
}
export type TriageRow339 = { kind: TriageKind339; id: string; tab: string;
  title: string; detail: string; status: string; createdAt?: string;
  moneyCents: number | null; // null = no recorded money figure, never invented
  moneyNote402r34?: string }; // i402r34 application money is a CAP, never owed; "cap unknown" when enrichment failed
// Age × money score: kind weight × (1 + age hours + money-as-age),
// where recorded money adds 12h per 10× dollars ($9→+12h, $99→+24h,
// $999→+36h). An old small item, a fresh big payout and a $0 ticket
// all surface in a sane order; nothing is buried forever. Undated
// rows score as exactly at their SLA aim: visible, never top.
export function triageScore339(row: TriageRow339, nowMs: number): number {
  const { ageMs, slaHours } = queueAge339(row.kind, row.createdAt, nowMs);
  const ageHours = ageMs === null ? slaHours : ageMs / 3600e3;
  const moneyHours = 12 * Math.log10(1 + Math.max(0, row.moneyCents || 0) / 100);
  return TRIAGE_WEIGHT339[row.kind] * (1 + ageHours + moneyHours);
}
// Deterministic: score desc, then oldest first (undated last), kind, id.
// Non-mutating — the caller's array order is never changed.
export function sortTriage339(rows: TriageRow339[], nowMs: number): TriageRow339[] {
  return [...rows].sort((a, b) => triageScore339(b, nowMs) - triageScore339(a, nowMs)
    || String(a.createdAt || "9999").localeCompare(String(b.createdAt || "9999"))
    || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
}
// Safe bulk allowlist (owner default): verify / shortlist / processing
// ONLY. NEVER bulk mark-paid or record-payment, select, approve-proof,
// reject, mark-failed, suspend, dispute outcome or close — those stay
// one-by-one with their own confirm/reason/receipt sheet.
export const BULK_SAFE339 = ["verify", "shortlist", "processing"] as const;
export type BulkAction339 = (typeof BULK_SAFE339)[number];
export const bulkSafe339 = (action: unknown): action is BulkAction339 =>
  (BULK_SAFE339 as readonly unknown[]).includes(action);
export const BULK_CAP339 = 25; // one bulk run never touches more than this
// Oldest-first display order; undated legacy records go last (their age
// is unknown, not zero), id breaks ties. Non-mutating.
export function oldestFirst339<T extends { createdAt?: string; id?: string }>(items: T[]): T[] {
  return [...items].sort((a, b) =>
    String(a.createdAt || "9999").localeCompare(String(b.createdAt || "9999"))
    || String(a.id || "").localeCompare(String(b.id || "")));
}
// i339-pure-end
// i322 tolerant receipt read: malformed/legacy entries dropped, never crash.



// i345 completeness: every amount/count admin needs, aggregate reads.
export type AdminMoney345 = Record<string, number | null>;
export async function fetchAdminMoney345(): Promise<AdminMoney345> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const agg = async (col: string, field: string | null, statuses: string[] | null,
    sumField?: string, extra?: [string, string]): Promise<number | null> => {
    // i402r9 expanded spelling lists exceed the 30-value `in` cap:
    // chunk and sum; any chunk failing nulls the tile (never a
    // partial sum shown as the total).
    if (field && statuses && statuses.length > 30) {
      const chunks402r9: string[][] = [];
      for (let i = 0; i < statuses.length; i += 30)
        chunks402r9.push(statuses.slice(i, i + 30));
      const vals402r9 = await Promise.all(chunks402r9.map((c) =>
        agg(col, field, c, sumField, extra)));
      return vals402r9.some((v) => v === null) ? null
        : vals402r9.reduce<number>((a, v) => a + (v as number), 0);
    }
    try {
      const cons = [...(field && statuses ? [fs.where(field, "in", statuses)] : []),
        ...(extra ? [fs.where(extra[0], "==", extra[1])] : [])]; // i355 method+status
      const spec: Record<string, unknown> = { n: fs.count() };
      if (sumField) spec.s = fs.sum(sumField);
      const snap = await timeout(fs.getAggregateFromServer(
        fs.query(fs.collection(db, col), ...(cons as never[])) as never, spec as never));
      const d = snap.data() as Record<string, number>;
      return Math.round(sumField ? (d.s || 0) : (d.n || 0)); // i371 no clamp, negative truth shown
    } catch { return null; }
  };
  // i402r9 expanded spellings (padded / UPPER_ / Title- forms the
  // queue lists miss) + canonical synonyms, chunked in agg above:
  // owed/reserved/available must not silently drop a legacy doc
  // whose status spelling every canonicaliser accepts.
  const pend = expandedStatusVariants402r9(
    ["requested", "processing", "pending", "pending payment", "approved", "scheduled",
     "in progress"]);
  const avail = expandedStatusVariants402r9(
    ["pending payment", "payment pending", "completed", "complete"]);
  const pendOrder402r9 = expandedStatusVariants402r9(
    ["approved", "proof approved"]);
  const disp402r9 = expandedStatusVariants402r9(
    ["dispute open", "disputed", "dispute"]);
  const payPaid402r9 = expandedStatusVariants402r9(
    ["paid", "paid out", "completed", "complete", "success",
     "successful", "sent", "disbursed", "payment sent", "payout sent",
     "transferred", "settled", "released"]); // i402r9 payoutStatus98 synonyms: were landing in unknown-reserved owed
  const payFailed402r9 = expandedStatusVariants402r9(
    ["failed", "failure", "returned", "rejected", "declined",
     "cancelled", "canceled"]);
  const campLive402r9 = expandedStatusVariants402r9(
    ["live", "active", "open", "published"]); // i402r9 campaignStatus386 synonyms
  const campClosed402r9 = expandedStatusVariants402r9(
    ["closed", "expired", "archived", "completed", "complete",
     "cancelled", "canceled"]);
  const entries: [string, Promise<number | null>][] = [
    ["budgetAll", agg("campaigns", null, null, "budgetCents")],
    ["budgetLive", agg("campaigns", "status", campLive402r9, "budgetCents")],
    ["budgetPaused", agg("campaigns", "status", expandedStatusVariants402r9(["paused"]), "budgetCents")],
    ["budgetDraft", agg("campaigns", "status", expandedStatusVariants402r9(["draft", "hidden"]), "budgetCents")],
    ["budgetClosed", agg("campaigns", "status", campClosed402r9, "budgetCents")],
    ["campsAll", agg("campaigns", null, null)], ["campsLive", agg("campaigns", "status", campLive402r9)],
    ["campsDraft", agg("campaigns", "status", expandedStatusVariants402r9(["draft", "hidden"]))], ["campsPaused", agg("campaigns", "status", expandedStatusVariants402r9(["paused"]))],
    ["campsClosed", agg("campaigns", "status", campClosed402r9)],
    ["funded", agg("campaignFunding", null, null, "amountCents")],
    ["ordersAll", agg("orders", null, null)],
    ["ordersAmount", agg("orders", null, null, "amountCents")],
    ["ordersPaid", agg("orders", null, null, "paidCents311")],
    ["ordersViews", agg("orders", null, null, "countedViews")],
    ["availAmount", agg("orders", "status", avail, "amountCents")],
    ["pendAmount360", agg("orders", "status", pendOrder402r9, "amountCents")],
    ["pendPaid360", agg("orders", "status", pendOrder402r9, "paidCents311")],
    ["availPaid", agg("orders", "status", avail, "paidCents311")],
    ["proofWaiting", agg("orders", "status", expandedStatusVariants402r9(["proof submitted", "submitted", "under review"]))],
    // i375 disputed at-stake (same status set as liability board;
    // orders status+amountCents / status+paidCents311 indexes exist)
    ["disputedCount375", agg("orders", "status", disp402r9)],
    ["disputedAmount375", agg("orders", "status", disp402r9, "amountCents")],
    ["disputedPaid375", agg("orders", "status", disp402r9, "paidCents311")],
    ["selectedApps", agg("applications", "status", expandedStatusVariants402r9(["selected"]))],
    ["appliedApps", agg("applications", "status", expandedStatusVariants402r9(["applied", "pending", "shortlisted", "waiting", "new"]))],
    ["rejectedApps", agg("applications", "status", expandedStatusVariants402r9(["rejected", "declined", "not selected"]))],
    ["withdrawnApps384", agg("applications", "status", expandedStatusVariants402r9(["withdrawn"]))],
    ["appsAll384", agg("applications", null, null)],
    ["payoutPaidGross384", agg("payoutRequests", "status", payPaid402r9, "amountCents")],
    ["payoutPaidStatusPaid384", agg("payoutRequests", "status", payPaid402r9, "paidCents322")],
    ["payoutGross", agg("payoutRequests", null, null, "amountCents")],
    ["payoutPaid", agg("payoutRequests", null, null, "paidCents322")],
    ["payoutPendingGross", agg("payoutRequests", "status", pend, "amountCents")],
    ["payoutPendingPaid", agg("payoutRequests", "status", pend, "paidCents322")],
    ["payoutFailed", agg("payoutRequests", "status", payFailed402r9)],
    ["payoutFailedGross", agg("payoutRequests", "status", payFailed402r9, "amountCents")],
    ["payoutFailedPaid", agg("payoutRequests", "status", payFailed402r9, "paidCents322")], // i368 sent part of failed
    ["bkashPaid", agg("payoutRequests", "method", ["bKash"], "paidCents322")], // i368 method paid USD
    ["nagadPaid", agg("payoutRequests", "method", ["Nagad"], "paidCents322")],
    ["binancePaid", agg("payoutRequests", "method", ["Binance"], "paidCents322")],
    ["payoutPaidCount", agg("payoutRequests", "status", payPaid402r9)],
    ["bkashPendingGross", agg("payoutRequests", "status", pend, "amountCents", ["method", "bKash"])],
    ["bkashPendingPaid", agg("payoutRequests", "status", pend, "paidCents322", ["method", "bKash"])],
    ["bkashGross", agg("payoutRequests", "method", ["bKash"], "amountCents")],
    ["nagadPendingGross", agg("payoutRequests", "status", pend, "amountCents", ["method", "Nagad"])],
    ["nagadPendingPaid", agg("payoutRequests", "status", pend, "paidCents322", ["method", "Nagad"])],
    ["nagadGross", agg("payoutRequests", "method", ["Nagad"], "amountCents")],
    ["binancePendingGross", agg("payoutRequests", "status", pend, "amountCents", ["method", "Binance"])],
    ["binancePendingPaid", agg("payoutRequests", "status", pend, "paidCents322", ["method", "Binance"])],
    ["binanceGross", agg("payoutRequests", "method", ["Binance"], "amountCents")],
    ["verified", agg("creators", "verified", [true] as never)],
    ["publicVisible", agg("creators", "publicVisible", [true] as never)],
    ["suspended", agg("users", "suspended", [true] as never)],
  ];
  const vals = await Promise.all(entries.map(([, v]) => v));
  const out: AdminMoney345 = {};
  entries.forEach(([k], i) => { out[k] = vals[i]; });
  const sub = (a: string, b: string) => out[a] !== null && out[b] !== null ? out[a]! - out[b]! : null; // i371 no clamp
  out.available = sub("availAmount", "availPaid"); // gross, INCL. reserved slice
  out.pendingApproved = sub("pendAmount360", "pendPaid360"); // i360 approved, not available
  out.reserved = sub("payoutPendingGross", "payoutPendingPaid");
  // i384 Σ owed = liability board formula exactly (owed/coverage are
  // finalised below, after the i385 unknown-status remainder joins
  // reserved — both boards must count the same claims).
  out.ordersRemaining = sub("ordersAmount", "ordersPaid");
  out.disputed375 = sub("disputedAmount375", "disputedPaid375"); // i375 at stake, not in Σ owed
  out.payoutRemaining = sub("payoutPendingGross", "payoutPendingPaid"); // i355 failed/paid never counted remaining
  out.payoutFailedReturned = sub("payoutFailedGross", "payoutFailedPaid"); // i368 remainder returned to balance
  out.bkashPending = sub("bkashPendingGross", "bkashPendingPaid");
  out.nagadPending = sub("nagadPendingGross", "nagadPendingPaid");
  out.binancePending = sub("binancePendingGross", "binancePendingPaid");
  // i384 residual buckets so every tile reconciles: unknown-status
  // payout money (held as owed by the loaded fallback, previously
  // invisible here), other-method money, other-status order amount
  const resid384 = (total: string, parts: string[]) =>
    out[total] !== null && parts.every((k) => out[k] !== null)
      ? out[total]! - parts.reduce((a, k) => a + out[k]!, 0) : null;
  out.payoutUnknownGross384 = resid384("payoutGross",
    ["payoutPendingGross", "payoutFailedGross", "payoutPaidGross384"]);
  out.payoutUnknownPaid384 = resid384("payoutPaid",
    ["payoutPendingPaid", "payoutFailedPaid", "payoutPaidStatusPaid384"]);
  out.payoutUnknownRemaining384 = out.payoutUnknownGross384 !== null
      && out.payoutUnknownPaid384 !== null
    ? out.payoutUnknownGross384 - out.payoutUnknownPaid384 : null;
  out.otherMethodPending384 = out.payoutRemaining !== null
      && [out.bkashPending, out.nagadPending, out.binancePending]
        .every((v) => v !== null)
    ? out.payoutRemaining - out.bkashPending! - out.nagadPending!
      - out.binancePending! : null;
  out.otherMethodPaid384 = resid384("payoutPaid",
    ["bkashPaid", "nagadPaid", "binancePaid"]);
  out.otherMethodGross384 = resid384("payoutGross",
    ["bkashGross", "nagadGross", "binanceGross"]);
  out.ordersOtherAmount384 = resid384("ordersAmount",
    ["availAmount", "pendAmount360", "disputedAmount375"]);
  // i385 reserved = pending + unknown-status remainder, exactly the
  // liability board + loaded fallback; Σ owed/coverage from that.
  out.reserved = out.reserved !== null && out.payoutUnknownRemaining384 !== null
    ? out.reserved + out.payoutUnknownRemaining384 : null;
  out.owedTotal = out.available !== null && out.pendingApproved !== null
      && out.reserved !== null
    ? Math.max(out.available, out.reserved) + out.pendingApproved : null;
  out.availableUnrequested = out.available !== null && out.reserved !== null
    ? out.available - out.reserved : null; // negative = over-reserved, shown
  out.coverage = out.funded !== null && out.owedTotal !== null && out.payoutPaid !== null
    ? out.funded - out.payoutPaid - out.owedTotal : null; // i371 funded - paid - owed
  return out;
}

// i343 (2.2) backup: bounded 500/collection, admin-read only rules.
// i368: every admin-relevant collection is included (contact, reviews,
// notifications, siteConfig, ledger, TrxID registry, admin notes, mail
// queue); one collection failing (e.g. rules not yet published) never
// kills the whole backup — it is named in `failed`, counts per
// collection ride along, truncation stays explicit.
export const BACKUP_CAP380 = 5000; // i380 per-collection export cap
// i381 one collection list for export + count preflight + UI scope
// picker, so the three can never drift apart.
export const BACKUP_COLS381 = ["campaigns", "applications", "orders", "payoutRequests", "creators", "users",
  "tickets", "disputes", "reports", "auditLogs", "campaignFunding", "promoterAdmin341",
  "contactMessages", "reviews", "notifications", "siteConfig", "payoutLedger353",
  "payoutTrxIds353", "adminNotes", "mailQueue343", "proofRegistry377",
  "fundingRefRegistry402r37", // i402r37 funding TxID claims in backup (admin-read rules)
  "reportStatus", "usernames", "creatorProfiles", "payoutClaims402"] as const; // i402r11 claims in backup (admin-read rules), never silently excluded // i368+i377+i379+i398 creatorProfiles (admin read in rules); savedSearches+threads stay excluded (owner/participant-only rules)
// i381 count-only preflight: warn BEFORE downloading a huge JSON on
// a phone (23 collections × 5000 cap). Aggregates only, no doc reads;
// a failed count is null = unknown, never guessed as 0.
export async function fetchBackupCounts381(only381?: string):
    Promise<Record<string, number | null>> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const cols = BACKUP_COLS381.filter((c) => !only381 || c === only381);
  const out: Record<string, number | null> = {};
  await Promise.all(cols.map(async (col) => {
    try { const c = await timeout(
        fs.getCountFromServer(fs.collection(db, col)));
      out[col] = c.data().count;
    } catch { out[col] = null; }
  }));
  return out;
}
export async function exportAdminBackup343(opts381?: {
    only381?: string; // i381 single-collection chunk (phone-safe)
    part402?: number; // i402 part N (1-based): skip (N-1)*cap docs so >cap collections export fully in parts
    onProgress381?: (col: string, doneCols: number, totalCols: number) => void;
  }): Promise<{ at: string; startedAt402r14: string; truncated: string[];
  failed: string[]; partial402r11: string[]; excluded398: string[];
  counts: Record<string, number>;
  totals380: Record<string, number | null>; cap380: number;
  scope381: string; part402: number; manifest402r11: { included: string[]; excluded: { col: string; reason: string }[] }; data: Record<string, unknown[]> }> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const cols = BACKUP_COLS381.filter((c) =>
    !opts381?.only381 || c === opts381.only381);
  const startedAt402r14 = new Date().toISOString(); // i402r14 sequential reads are not a point-in-time snapshot
  const data: Record<string, unknown[]> = {}; const truncated: string[] = [];
  const failed: string[] = []; const partial402r11: string[] = []; const counts: Record<string, number> = {};
  const totals380: Record<string, number | null> = {};
  for (const col of cols) {
    const rows380: unknown[] = []; // i402r11 outside try: pagination failure keeps fetched rows
    try {
      // i380 deterministic documentId order + cursor pagination to
      // the cap (was: unordered first-500, arbitrary subset, silent
      // beyond the name). Total from count aggregate so truncation
      // carries the real missing count, not just a collection name.
      try { const c380 = await timeout(
          fs.getCountFromServer(fs.collection(db, col)));
        totals380[col] = c380.data().count;
      } catch { totals380[col] = null; } // unknown total, named below
      let after380: unknown = null;
      // i402 part export: cursor-skip earlier parts (reads only,
      // discarded) so part 2+ reaches docs beyond the cap instead
      // of the newest money records being unreachable forever.
      let skip402 = Math.max(0, (Math.floor(opts381?.part402 || 1) - 1)) * BACKUP_CAP380;
      while (skip402 > 0) {
        const wantSkip402 = Math.min(500, skip402);
        const consSkip402: unknown[] = [fs.orderBy(fs.documentId())];
        if (after380) consSkip402.push(fs.startAfter(after380 as never));
        consSkip402.push(fs.limit(wantSkip402));
        const snapSkip402 = await timeout(fs.getDocs(
          fs.query(fs.collection(db, col), ...(consSkip402 as never[]))));
        if (!snapSkip402.size) break;
        after380 = snapSkip402.docs[snapSkip402.docs.length - 1];
        skip402 -= snapSkip402.size;
        if (snapSkip402.size < wantSkip402) break;
      }
      while (rows380.length < BACKUP_CAP380) {
        const want380 = Math.min(500, BACKUP_CAP380 - rows380.length);
        const cons380: unknown[] = [fs.orderBy(fs.documentId())];
        if (after380) cons380.push(fs.startAfter(after380 as never));
        cons380.push(fs.limit(want380));
        const snap = await timeout(fs.getDocs(
          fs.query(fs.collection(db, col), ...(cons380 as never[]))));
        rows380.push(...snap.docs.map((d) => ({ ...d.data(), id: d.id }))); // i398 doc id wins over any stored id field
        if (snap.size < want380) break; // exhausted
        after380 = snap.docs[snap.docs.length - 1];
      }
      data[col] = rows380;
      counts[col] = rows380.length;
      if (backupTruncated380(totals380[col], rows380.length, BACKUP_CAP380,
          Math.max(0, (Math.floor(opts381?.part402 || 1) - 1)) * BACKUP_CAP380)) // i402r13 complete part != PARTIAL
        truncated.push(col);
    } catch { failed.push(col); data[col] = rows380; counts[col] = rows380.length;
      if (rows380.length) partial402r11.push(col); // i402r11 partial rows kept + named, never zeroed
      if (!(col in totals380)) totals380[col] = null; } // i368 named, never silent
    // i381 progress per finished collection (phone never looks frozen)
    try { opts381?.onProgress381?.(col,
      Object.keys(counts).length, cols.length); } catch {}
  }
  return { at: new Date().toISOString(), startedAt402r14, truncated, failed, partial402r11, counts,
    totals380, cap380: BACKUP_CAP380,
    excluded398: ["threads", "threads/messages", "savedSearches", "Firebase Auth accounts", "Firebase Storage files", "adminClaims"], // i402r14 complete exclusion honesty
    part402: Math.max(1, Math.floor(opts381?.part402 || 1)),
    // i402r13 manifest included EXCLUDES failed collections (a
    // failed col in "included" claimed completeness it never had)
    manifest402r11: { included: cols.filter((c) => !failed.includes(c)), excluded: [{ col: "threads", reason: "participant-only rules" }, { col: "threads/messages", reason: "subcollection not exported" }, { col: "savedSearches", reason: "owner-only rules" }, { col: "Firebase Auth accounts", reason: "not Firestore data" }, { col: "Firebase Storage files", reason: "files not exported" }, { col: "adminClaims", reason: "legacy deny-all collection" }] }, scope381: opts381?.only381 || "all", data };
}
// i402r14 production reconciliation (read-only): cross-check the
// two aggregate boards + payout/order paid drift. Never rewrites.
export function reconCheck402r14(input: {
    liabilityOwed: number | null; moneyOwed: number | null;
    liabilityCoverage: number | null; moneyCoverage: number | null;
    payoutPaid: number | null; ordersPaid: number | null;
    capExposure: number | null }): {
  owedDiff: number | null; coverageDiff: number | null;
  paidDrift: number | null; coverageAfterCap: number | null;
  warnings: string[] } {
  const diff402r14 = (a: number | null, b: number | null) =>
    a === null || b === null ? null : a - b;
  const owedDiff = diff402r14(input.liabilityOwed, input.moneyOwed);
  const coverageDiff = diff402r14(input.liabilityCoverage, input.moneyCoverage);
  const paidDrift = diff402r14(input.payoutPaid, input.ordersPaid);
  const coverageAfterCap = input.liabilityCoverage === null
      || input.capExposure === null ? null
    : input.liabilityCoverage - input.capExposure;
  const warnings: string[] = [];
  if (owedDiff) warnings.push("owed boards disagree");
  if (coverageDiff) warnings.push("coverage boards disagree");
  if (paidDrift) warnings.push("payout/order paid drift");
  if (coverageAfterCap !== null && coverageAfterCap < 0)
    warnings.push("cap exposure exceeds coverage");
  return { owedDiff, coverageDiff, paidDrift, coverageAfterCap, warnings };
}
// i343 (2.2) reconciliation over loaded rows: paid vs paidCents vs held.
export function reconcile343(payouts: { status?: unknown; amountCents?: unknown; amount?: unknown; paidCents322?: unknown }[],
  orders: { status: string; amountCents?: number; paidCents311?: number }[]) {
  const gross = payouts.reduce((a, p) => a + centsOf250(p), 0);
  const paid = payouts.reduce((a, p) => a + payoutPaidCents322(p), 0);
  const held = payouts.reduce((a, p) => a + payoutHeldCents322(p), 0);
  const orderPaid = orders.reduce((a, o) => a + (o.paidCents311 || 0), 0);
  return { gross, paid, held, orderPaid, drift: paid - orderPaid };
}
// i368 audit CSV: header row + csvCell338 escaping/formula guard on
// every cell (detail text with commas/quotes/newlines can never break
// columns or execute as a spreadsheet formula).
export function auditCsv368(rows: { when?: string; actor?: string; action: string;
  target: string; detail?: string }[]): string {
  const head368 = ["when", "actor", "action", "target", "detail"];
  const body368 = rows.map((e) => [e.when || "", e.actor || "", e.action, e.target, e.detail || ""]);
  return "\uFEFF" + [head368, ...body368].map((r) => r.map(csvCell338).join(",")).join("\r\n"); // i381 CRLF
}
// i380-pure-start (accumulate R8: admin search / self-guard /
// announcement draft-vs-live / backup truncation). Pure only —
// selftest extracts this block standalone.
// i380 admin search: match VISIBLE meaningful fields only. The old
// JSON.stringify match hit hidden/internal fields (wallet numbers,
// rights maps, brief versions, funding internals) and missed what
// the owner actually sees/types: "$1,250.50" vs amountCents 125050,
// "@md_mahuu" vs "md mahuu", promoter name looked up outside the
// payout row, Dhaka calendar date vs UTC stamp.
// i402r56 Bangla digits fold to ASCII here (the one norm behind
// haystack + query): the owner types ১২৫০ / ২০২৬-১২-১৮ / ৬৭৮ on a
// Bangla keyboard and parseViews338/parseAmt150 already accept
// Bangla digits, but search compared them against ASCII amount/
// date/last-3 forms and matched nothing; record text carrying
// Bangla digits ("৫০০ টাকা") was likewise unfindable as "500".
const norm380 = (s: unknown): string => String(s ?? "")
  .normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[০-৯]/g, (d402r56) =>
    String("০১২৩৪৫৬৭৮৯".indexOf(d402r56))); // i402r56 Bangla digits
const compact380 = (s: string): string =>
  s.replace(/[^a-z0-9\u0980-\u09ff]+/g, "");
const spaced380 = (s: string): string =>
  s.replace(/[@_.\-/]+/g, " ").replace(/\s+/g, " ").trim();
const moneyForms380 = (cents: number): string[] => {
  if (!Number.isFinite(cents)) return [];
  const d = cents / 100;
  return [String(cents), d.toFixed(2),
    d.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    "$" + d.toFixed(2),
    "$" + d.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    ...(Number.isInteger(d) ? [String(d),
      d.toLocaleString("en-US")] : [])];
};
const countForms380 = (n: number): string[] => {
  if (!Number.isFinite(n)) return [];
  const out = [String(n), n.toLocaleString("en-US")];
  if (n >= 1000) out.push((n / 1000).toFixed(n % 1000 ? 1 : 0) + "k");
  if (n >= 1e6) out.push((n / 1e6).toFixed(n % 1e6 ? 1 : 0) + "m");
  return out;
};
const dhakaDate380 = (iso: string): string => {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "";
  try { return new Intl.DateTimeFormat("en-CA",
    { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(t)); } catch { return ""; }
};
// i402r52 link-value display/search gaps: campaign/order "Logo"
// was label-only when no thumbnail rendered (value invisible, and
// assetPack.logoLink was not search-indexed at all — nested object
// never flattened); order live post / Video N / screenshot showed
// only a host chip while proofLink/proof.liveLink were searchable
// (phantom match: search hit, value nowhere on card), and
// screenshot/proofLinks urls were not indexed; assetPack
// colour/tagline/donts became visible in r51 but stayed
// unsearchable (reverse gap). Same label-only family: dispute /
// report evidence and dispute submitted links had no value and
// no host chip. Fix is display/search/normalise only: values +
// host chips on card, nested assetPack/proof/proofLinks flattened
// into admin search text, proofLink/evidenceLink trimmed in
// mappers; no writer, money path or approve gate changes.
// i402r52-pure-start (link-value / asset-pack search normalise; selftest sims)
export function linkValueNorm402r52(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const t402r52 = raw.trim();
  return t402r52 ? t402r52 : undefined;
}
export function assetPackSearchParts402r52(raw: unknown): string[] {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const o402r52 = raw as Record<string, unknown>;
  return ["logoLink", "colour", "tagline", "donts"]
    .map((k402r52) => linkValueNorm402r52(o402r52[k402r52]))
    .filter((v402r52): v402r52 is string => !!v402r52);
}
export function proofLinkSearchParts402r52(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out402r52: string[] = [];
  for (const x402r52 of raw) {
    if (!x402r52 || typeof x402r52 !== "object") continue;
    const y402r52 = x402r52 as Record<string, unknown>;
    const url402r52 = linkValueNorm402r52(y402r52.url);
    if (url402r52) out402r52.push(url402r52);
    const plat402r52 = linkValueNorm402r52(y402r52.platform);
    if (plat402r52) out402r52.push(plat402r52);
  }
  return out402r52;
}
// i402r52-pure-end
// i402r53 proof-pack raw cast: mapOrder passed d.proof through
// untrimmed, so a legacy/manual non-string liveLink/screenshotLink
// crashed admin render at .trim() and the screenshot thumb used
// the raw padded value while its text link used the trimmed one;
// proof-version link/screenshot were String()-cast untrimmed, so
// a blank-space screenshot rendered a blank label + unreadable
// host chip. Fix is admin-display normalise only (promoter mapper
// path unchanged): trimmed string links, non-object proof pack
// dropped, blank version links dropped; no writer/money/gate.
// i402r53-pure-start (proof pack / version link normalise; selftest sims)
export function proofNorm402r53(raw: unknown):
    Record<string, unknown> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    return undefined;
  const o402r53 = raw as Record<string, unknown>;
  const t402r53 = (v: unknown) =>
    typeof v === "string" ? v.trim() : "";
  return { ...o402r53, liveLink: t402r53(o402r53.liveLink),
    screenshotLink: t402r53(o402r53.screenshotLink) };
}
export function proofVersionLinksNorm402r53<
    T extends { link: string; screenshot: string }>(list: T[]): T[] {
  return list.map((v402r53) => ({ ...v402r53,
      link: (v402r53.link || "").trim(),
      screenshot: (v402r53.screenshot || "").trim() }))
    .filter((v402r53) => v402r53.link || v402r53.screenshot);
}
// i402r53-pure-end
// Top-level string fields shown on admin cards (or in their detail).
export const ADMIN_SEARCH_KEYS380 = ["id", "uid", "ownerUid", "creatorUid",
  "campaignId", "orderId", "applicationId", "targetId", "raisedBy",
  "reporterUid", "senderUid", "name", "username", "creatorName",
  "creatorUsername", "withName", "holderName", "title", "campaignTitle",
  "brand", "category", "location", "status", "method", "reference",
  "subject", "body", "topic", "email", "message", "reason", "detail",
  "text", "targetName", "targetType", "contact", "urgency", "platform",
  "platformLink", "proofLink", "logoLink338", "evidenceLink", "pitch", "expectedViews", "deliveryDate", // i402r52 logo/evidence values now on card
  "deadlineDate", "desc", "bio", "followers", "appeal314", "adminNote",
  "adminFlag", "brand311", "platform311", "lastPayoutId311", "cancelRequestStatus", // i402r47 payout trace searchable
  "verificationStatus", "actor", "action", "target"] as const;
const CENTS_KEYS380 = ["amountCents", "budgetCents", "rateCents",
  "paidCents322", "paidCents311", "capCents309", "grossCents234",
  "resolvedAmountCents319", "payoutReservedCents234"];
const DOLLAR_KEYS380 = ["amount", "budget", "quote", "ratePerMillion"];
export function adminSearchText380(o: unknown, extra380: unknown[] = []): string {
  const parts: string[] = [];
  const add = (v: unknown) => {
    if (v === null || v === undefined || v === "") return;
    const s = norm380(v);
    parts.push(s, spaced380(s), compact380(s));
  };
  extra380.forEach(add);
  if (!o || typeof o !== "object") { add(o); return parts.join("\n"); }
  const r = o as Record<string, unknown>;
  for (const k of ADMIN_SEARCH_KEYS380) add(r[k]);
  for (const k of CENTS_KEYS380)
    if (typeof r[k] === "number") moneyForms380(r[k] as number).forEach(add);
  for (const k of DOLLAR_KEYS380)
    if (typeof r[k] === "number")
      moneyForms380(Math.round((r[k] as number) * 100)).forEach(add);
  for (const k of ["countedViews", "expectedViews338", "creatorsNeeded",
      "selected", "applied", "stars"])
    if (typeof r[k] === "number") countForms380(r[k] as number).forEach(add);
  // Visible badge words for boolean state (never the raw true/false).
  if (r.suspended === true) add("suspended");
  if (r.verified === true) add("verified");
  if (r.publicVisible === true) add("public");
  if (r.publicVisible === false && "publicVisible" in r) add("hidden");
  if (r.funded === true) add("funded");
  if (r.shortlisted308 === true) add("shortlisted");
  if (r.blockRequested === true) add("block requested");
  if (r.freezeRequested === true) add("freeze requested");
  // Account: masked-visible parts only (last 3 / email domain) — the
  // full number is reveal/copy territory, not a search key.
  if (typeof r.account === "string" && r.account) {
    const a = r.account.replace(/\s+/g, "");
    add(a.includes("@") ? a.split("@")[1] : a.slice(-3));
  }
  if (Array.isArray(r.platforms)) r.platforms.forEach(add);
  if (r.socials && typeof r.socials === "object")
    Object.entries(r.socials as Record<string, unknown>)
      .forEach(([k, v]) => { if (v) { add(k); add(v); } });
  const proof = r.proof as Record<string, unknown> | undefined;
  if (proof) { add(proof.liveLink); add(proof.status);
    add(proof.screenshotLink); } // i402r52 screenshot value on card
  // i402r52 nested logo pack + per-video proof links: values are
  // on the card (colour/tagline/donts since r51, logo/video urls
  // now), so search must find them — never phantom, never blind.
  assetPackSearchParts402r52(r.assetPack).forEach(add);
  proofLinkSearchParts402r52(r.proofLinks).forEach(add);
  if (Array.isArray(r.proofVersions324))
    r.proofVersions324.forEach((x) => { const y = x as Record<string, unknown>;
      add(y.link); add(y.screenshot); });
  if (Array.isArray(r.replies))
    r.replies.forEach((x) => { const y = x as Record<string, unknown>;
      add(y.from); add(y.text); });
  if (Array.isArray(r.receipts322))
    r.receipts322.forEach((x) => { const y = x as Record<string, unknown>;
      add(y.trxId); add(y.method); add(y.accountLast3);
      if (typeof y.usdCents === "number") moneyForms380(y.usdCents).forEach(add);
      if (typeof y.bdtPaisa === "number") moneyForms380(y.bdtPaisa).forEach(add); });
  const fund = r.funding334 as Record<string, unknown> | null | undefined;
  if (fund) { add(fund.method); add(fund.reference); add(fund.receivedDate);
    if (typeof fund.amountCents === "number")
      moneyForms380(fund.amountCents).forEach(add);
    if (Array.isArray(fund.instalments377))
      fund.instalments377.forEach((x) => { const y = x as Record<string, unknown>;
        add(y.method); add(y.reference); add(y.receivedDate);
        if (typeof y.amountCents === "number")
          moneyForms380(y.amountCents).forEach(add); }); }
  const recount = r.recount341 as Record<string, unknown> | undefined;
  if (recount) { add(recount.status); add(recount.note); }
  for (const k of ["createdAt", "when", "at"])
    if (typeof r[k] === "string" && r[k]) {
      add((r[k] as string).slice(0, 10)); add(dhakaDate380(r[k] as string)); }
  return parts.join("\n");
}
// i402r57 lakh/hajar search phrases: parseViews338 accepts
// "১.৫ লাখ" / "15 lakh" / "5 hajar" for views entry, but admin
// search tokenised them ("15"+"lakh") and matched nothing on a
// countedViews row (only "1.5m"/"5k" worked, via countForms380).
// A number+unit phrase (same unit words as parseViews338) now
// means that exact view count: it matches a count field
// (countedViews/expectedViews338/creatorsNeeded/selected/
// applied/stars, or a whole-string expectedViews/followers that
// parses to it) or the literal phrase in visible text (same
// multiplier, word synonyms only, digit/letter boundaries so
// "115 lakh"/"lakhan" never hit). It never matches an amount:
// $150,000/$1.5M rows and cross-field token mixes ("$15" + name
// "Lakhan") that the old token-AND allowed no longer match
// "15 lakh". No valid phrase ("lakh" alone, "1.5" alone,
// "15 lakhan", "$15 lakh" money, bad grouping, non-integer
// result) = old behaviour untouched. The unit table is copied
// locally because parseViews338 sits outside this pure block
// (selftest extracts i380 standalone).
const VIEW_UNITS402r57: [number, string[]][] = [
  [1e3, ["hajar", "hajars", "thousand", "thousands", "হাজার"]],
  [1e5, ["lakh", "lakhs", "lac", "lacs", "লাখ"]],
  [1e6, ["million", "millions", "মিলিয়ন"]],
  [1e7, ["crore", "crores", "কোটি"]], // i402r57 decomposed NFKD form (norm380)
  [1e9, ["billion", "billions", "বিলিয়ন"]],
];
const VIEW_MULT402r57: Record<string, number> = {
  k: 1e3, hajar: 1e3, hajars: 1e3, thousand: 1e3, thousands: 1e3,
  "হাজার": 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5,
  "লাখ": 1e5, m: 1e6, million: 1e6, millions: 1e6, "মিলিয়ন": 1e6,
  cr: 1e7, crore: 1e7, crores: 1e7, "কোটি": 1e7,
  "কোটি": 1e7, // i402r57 norm380 NFKD decomposes the ো above
  b: 1e9,
  billion: 1e9, billions: 1e9, "বিলিয়ন": 1e9,
};
const VIEW_UNIT_RE402r57 =
  "(কোটি|কোটি|crores?|লাখ|lakhs?|lacs?|মিলিয়ন|millions?|হাজার|hajars?|thousands?|বিলিয়ন|billions?|cr|k|m|b)";
// parseViews338 value rules for one "num unit" phrase, or null.
const viewPhraseValue402r57 = (num: string, mult: number):
    number | null => {
  let s = num.replace(/।/g, "."); // Bangla danda as decimal point
  if ((s.match(/\./g) || []).length > 1) return null;
  if (s.includes(",")) { // grouping must be well-formed, either style
    const [intPart, ...frac] = s.split(".");
    if (frac.length > 1 ||
        (frac[0] !== undefined && !/^\d+$/.test(frac[0]))) return null;
    if (!/^\d{1,3}(,\d{2,3})+$/.test(intPart)) return null;
    s = intPart.replace(/,/g, "") + (frac[0] ? "." + frac[0] : "");
  }
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s) * mult;
  if (!Number.isFinite(n) || n < 0 || n > 1e12) return null;
  const r = Math.round(n);
  return Math.abs(n - r) < 1e-6 ? r : null;
};
type ViewPhrase402r57 = { value: number; literals: string[] };
const viewPhrases402r57 = (raw: string):
    { phrases: ViewPhrase402r57[]; rest: string } | null => {
  const re = new RegExp(
    `(\\d[\\d,]*(?:[.।]\\d+)?)[\\s-]*${VIEW_UNIT_RE402r57}`, "g");
  const phrases: ViewPhrase402r57[] = [];
  let rest = "", last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(raw))) {
    const before = m.index ? raw[m.index - 1] : "";
    const after = raw[m.index + m[0].length] || "";
    // "$15 lakh" is money, "-5 lakh"/"2026-12 lakh" not a phrase,
    // and the unit must end the word ("15 lakhan", "5 kings").
    if ((before && !/[\s("']/.test(before)) ||
        (after && /[a-z0-9\u0980-\u09ff]/.test(after))) continue;
    const mult = VIEW_MULT402r57[m[2]];
    const value = viewPhraseValue402r57(m[1], mult);
    if (value === null) continue; // invalid phrase = old behaviour
    const syns = VIEW_UNITS402r57.find(([x]) => x === mult)?.[1] || [];
    const canon = String(Math.round((value / mult) * 1e6) / 1e6);
    const literals = [...new Set([m[1].replace(/।/g, "."), canon])]
      .flatMap((n) => syns.flatMap((u) => [`${n} ${u}`, `${n}${u}`]));
    phrases.push({ value, literals });
    rest += raw.slice(last, m.index) + " ";
    last = m.index + m[0].length;
  }
  if (!phrases.length) return null;
  rest = (rest + raw.slice(last)).replace(/\s+/g, " ").trim()
    .split(" ").filter((t) => t && !/^(views?|ভিউ)$/.test(t)).join(" ");
  return { phrases, rest };
};
const countValues402r57 = (o: unknown): number[] => {
  if (!o || typeof o !== "object") return [];
  const r = o as Record<string, unknown>;
  const out: number[] = [];
  for (const k of ["countedViews", "expectedViews338", "creatorsNeeded",
      "selected", "applied", "stars"])
    if (typeof r[k] === "number" && Number.isFinite(r[k] as number))
      out.push(r[k] as number);
  for (const k of ["expectedViews", "followers"]) {
    const v = r[k];
    if (typeof v === "number" && Number.isFinite(v)) out.push(v);
    else if (typeof v === "string") {
      const s = norm380(v).trim()
        .replace(/\s*(views?|ভিউ)\s*$/, "").trim();
      const m = new RegExp(
        `^(\\d[\\d,]*(?:[.।]\\d+)?)[\\s-]*${VIEW_UNIT_RE402r57}?$`)
        .exec(s);
      if (m) {
        const value = viewPhraseValue402r57(m[1],
          m[2] ? VIEW_MULT402r57[m[2]] : 1);
        if (value !== null) out.push(value);
      }
    }
  }
  return out;
};
const literalHit402r57 = (hay: string, lit: string): boolean =>
  new RegExp(`(^|[^a-z0-9\\u0980-\\u09ff.])` +
    lit.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
    `([^a-z0-9\\u0980-\\u09ff]|$)`).test(hay);
export function adminSearchMatch380(o: unknown, q: string,
    extra380: unknown[] = []): boolean {
  const raw = norm380(q).trim();
  if (!raw) return true;
  const hay = adminSearchText380(o, extra380);
  // i402r57 number+unit phrase = exact view count (see above);
  // the rest of the query still matches the old way.
  const vp402r57 = viewPhrases402r57(raw);
  if (vp402r57) {
    if (vp402r57.rest &&
        !adminSearchMatch380(o, vp402r57.rest, extra380)) return false;
    const counts402r57 = countValues402r57(o);
    return vp402r57.phrases.every((p) =>
      counts402r57.includes(p.value) ||
      p.literals.some((lit) => literalHit402r57(hay, lit)));
  }
  // i381 single-char guard: "5" / "a" / "$" as a substring matches
  // nearly every row (ids, dates, amounts) — useless and misleading.
  // A lone character matches only an EXACT visible token/part: an
  // exact $5 amount form, a 1-char name/status token. Two+ chars
  // keep substring behaviour (partial amounts/ids stay findable).
  if (raw.length === 1) {
    const parts381 = hay.split("\n");
    if (parts381.some((p) => p === raw)) return true;
    return hay.split(/[^a-z0-9\u0980-\u09ff$]+/)
      .some((t) => t === raw);
  }
  // i386 two-digit numeric query: substring matched ids/dates/
  // interiors ("12" hit $512, abc12, every December row). Now a
  // 2-digit query matches an exact numeric token or a numeric
  // token it PREFIXES — partial-amount search as typed from the
  // start ("12" -> $12, $12.50, $125, $1,250.50, 12k views) and
  // exact parts ("50" -> the .50 of $1,250.50) still work; the
  // interior of $150 for "50" deliberately no longer matches.
  if (/^\d{2}$/.test(raw))
    // date lines skipped: "12" must not match every December row
    // (full-date search "2026-12" still works via substring below)
    return hay.split("\n")
      .filter((line386) => !/^\d{4}[- ]\d{2}[- ]\d{2}$/.test(line386.trim()))
      .join("\n").split(/[^a-z0-9\u0980-\u09ff]+/)
      .some((t) => /^\d+$/.test(t) && t.startsWith(raw));
  const variants = [raw, spaced380(raw), compact380(raw)];
  const amt = raw.replace(/[$,\s]/g, "");
  if (/^\d+(\.\d{1,2})?$/.test(amt))
    variants.push(...moneyForms380(Math.round(Number(amt) * 100)), amt);
  if (variants.some((v) => v && hay.includes(v))) return true;
  // Multi-word: every token must appear somewhere visible
  // ("rahim bkash", "logo pending") — phrase adjacency not required.
  const tokens = spaced380(raw).split(" ")
    .filter((t) => t.length >= 2 || /^\d$/.test(t));
  return tokens.length > 1 && tokens.every((t) =>
    hay.includes(t) || hay.includes(compact380(t)));
}
// i380 self-guard: the sole owner must never warn/hold/suspend
// themselves, by uid OR by owner email (a second doc with the owner
// email is still the owner). Pure so UI + store share one rule.
export function isSelfTarget380(targetUid: unknown, targetEmail: unknown,
    myUid: unknown, myEmail: unknown): boolean {
  const tu = String(targetUid || ""), mu = String(myUid || "");
  if (tu && mu && tu === mu) return true;
  const te = norm380(targetEmail).trim(), me = norm380(myEmail).trim();
  return !!te && !!me && te === me;
}
// i380 announcement: draft (being typed) vs live (saved) are
// different truths. Dirty = draft differs from live; over = chars
// past the 300 cap (blocked visibly, never silently truncated).
export const ANNOUNCEMENT_MAX380 = 300;
export function announcementState380(
    live: { on: boolean; text: string; expiresAt342?: string; target342?: string } | null,
    draft: { text: string; expiresAt342?: string; target342?: string }):
    { dirty: boolean; chars: number; over: number } {
  const chars = draft.text.trim().length;
  const dirty = !live || live.text.trim() !== draft.text.trim()
    || (live.expiresAt342 || "") !== (draft.expiresAt342 || "")
    || (live.target342 || "all") !== (draft.target342 || "all");
  return { dirty, chars, over: Math.max(0, chars - ANNOUNCEMENT_MAX380) };
}
// i380 backup truncation truth: known total decides; unknown total
// at the cap is reported truncated (might be more), never complete.
export function backupTruncated380(total: number | null,
    exported: number, cap: number, offset402r13 = 0): boolean {
  // i402r13 part-aware: a COMPLETE final part (offset+exported
  // covers the total) is not truncated/PARTIAL; part 1 of a
  // >cap collection still is. Unknown total at cap stays truncated.
  return total !== null ? total > offset402r13 + exported
    : exported >= cap;
}
// i380-pure-end
// i381-pure-start (accumulate R9: backup size estimate / announcement
// live-kind label / manual-notification guard / Enter-key rule).
// Pure only — selftest extracts this block standalone.
// i381 backup estimate from count preflight: docs actually exported
// = Σ min(total, cap); unknown totals stay unknown (never 0). Size
// is a labelled RANGE (~0.5–2.5 KB/doc compact JSON), not a promise.
// Warn threshold: >8000 docs or any unknown total on a full backup.
export function backupEstimate381(
    totals: Record<string, number | null>, cap: number,
    part402r14 = 1): {
  docs: number; unknownCols: string[]; truncatedCols: string[];
  lowBytes: number; highBytes: number; needsWarn: boolean } {
  let docs = 0; const unknownCols: string[] = [];
  const truncatedCols: string[] = [];
  const offset402r14 = Math.max(0, Math.floor(part402r14 || 1) - 1) * cap;
  for (const [col, total] of Object.entries(totals)) {
    if (total === null || !Number.isFinite(total)) {
      unknownCols.push(col); docs += cap; // worst case at cap
    } else { const inPart402r14 = Math.max(0,
        Math.min(total - offset402r14, cap));
      docs += inPart402r14;
      if (total > offset402r14 + inPart402r14) truncatedCols.push(col); }
  }
  return { docs, unknownCols, truncatedCols,
    lowBytes: docs * 512, highBytes: docs * 2560,
    needsWarn: docs > 8000 || unknownCols.length > 0 };
}
export function formatBytes381(n: number): string {
  if (!Number.isFinite(n) || n < 0) return "?";
  if (n < 1024) return `${Math.round(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
// i381 announcement live truth: doc-missing (nothing ever saved) is
// NOT fetch-failed (unknown — a live banner may exist unseen), and
// expired-ON is not manually-OFF. One label rule for the admin UI.
export type AnnouncementKind381 = "unknown" | "live" | "missing" | "failed";
export function announcementLiveLabel381(kind: AnnouncementKind381,
    live: { on: boolean } | null, expired: boolean,
    hasStaleLive: boolean): string {
  if (kind === "missing") return "OFF — nothing saved yet / এখনো কিছু সেভ নেই";
  if (kind === "failed") return hasStaleLive
    ? "⚠️ refresh failed — showing last known / রিফ্রেশ ব্যর্থ — আগের জানা অবস্থা"
    : "… unknown — load failed, Refresh / অজানা — লোড ব্যর্থ, Refresh করুন";
  if (kind === "live" && live)
    return live.on ? "ON" : expired ? "OFF (expired / মেয়াদ শেষ)" : "OFF";
  return "… unknown / অজানা";
}
// i381 manual notification: same 300 cap the store slices to, but
// surfaced BEFORE send — owner text is never silently cut.
export const NOTIFICATION_MAX381 = 300;
export function notificationGuard381(text: string):
    { chars: number; over: number } {
  const chars = text.trim().length;
  return { chars, over: Math.max(0, chars - NOTIFICATION_MAX381) };
}
// i381 Enter key: no <form> wraps admin, so Enter never submitted —
// verified. Rule now explicit: search/announcement Enter only
// dismisses the keyboard (blur, never Turn-on); notification Enter
// = deliberate send (confirm-gated by caller). IME composition
// (Bangla keyboard) Enter never triggers either.
export function adminEnter381(key: string, isComposing: boolean,
    mode: "blur" | "send"): "blur" | "send" | null {
  if (key !== "Enter" || isComposing) return null;
  return mode;
}
// i381-pure-end
// i382-pure-start (accumulate R10: templated-notification cap truth /
// backup verify-only check). Pure only — selftest extracts standalone.
// i382 internal templated notices (reject/revision/warn/dispute
// reasons) were silently slice(0,300): a long reason lost its tail
// with no sign to admin or promoter. Firestore rules cap NOTHING on
// notifications (create is admin-only, no text size rule), and the
// promoter notifications page renders full text — so the store cap
// rises to 1000 for templated notices, truncation (past 1000) ends
// with a visible … and is reported back to the admin result line.
// Manual send keeps its stricter 300 owner-facing cap (i381).
export const NOTIFICATION_STORE_MAX382 = 1000;
export function notificationText382(text: string): {
  text: string; truncated: boolean; originalChars: number; cap: number } {
  const trimmed = String(text ?? "").trim();
  const cap = NOTIFICATION_STORE_MAX382;
  if (trimmed.length <= cap)
    return { text: trimmed, truncated: false,
      originalChars: trimmed.length, cap };
  // i383 cut on a code-point boundary: slice(cap-1) could split an
  // emoji surrogate pair at the boundary, storing a lone surrogate.
  let cut383 = trimmed.slice(0, cap - 1);
  const last383 = cut383.charCodeAt(cut383.length - 1);
  if (last383 >= 0xd800 && last383 <= 0xdbff) cut383 = cut383.slice(0, -1);
  return { text: cut383 + "…", truncated: true,
    originalChars: trimmed.length, cap };
}
// i382 backup VERIFY-ONLY: parse-check a backup JSON the owner picks
// (collections/counts/schema problems) with ZERO writes — there is
// deliberately no restore/import-write path (destructive restore
// needs its own owner-approved design). Shape = exportAdminBackup343
// output {at, truncated, failed, counts, totals380, cap380, scope381,
// data:{col:[{id,...}]}}. Problems = would make a future restore
// unsafe/incomplete; warnings = readable but noteworthy.
export function verifyBackup382(parsed: unknown,
    knownCols: readonly string[], nowMs382?: number): {
  ok: boolean; partial398: boolean;
  at: string; scope: string; totalDocs: number; part402: number;
  drill402r14: { ordersAmountCents: number; ordersPaidCents: number;
    payoutGrossCents: number; payoutPaidCents: number;
    campaignBudgetCents: number; fundingCents: number;
    typedValues: number; orphanOrders: number;
    orphanApplications: number; orphanDisputes: number };
  collections: { name: string; docs: number }[];
  problems: string[]; warnings: string[] } {
  const problems: string[] = []; const warnings: string[] = [];
  let partial398 = false;
  const drill402r14 = { ordersAmountCents: 0, ordersPaidCents: 0,
    payoutGrossCents: 0, payoutPaidCents: 0, campaignBudgetCents: 0,
    fundingCents: 0, typedValues: 0, orphanOrders: 0,
    orphanApplications: 0, orphanDisputes: 0 };
  let part402 = 1;
  const done382 = (at: string, scope: string,
      collections: { name: string; docs: number }[]) => ({
    // i398 truncated/failed export is PARTIAL, never a plain ✔
    ok: problems.length === 0 && !partial398, partial398, at, scope,
    totalDocs: collections.reduce((s, c) => s + c.docs, 0), part402,
    drill402r14, collections, problems: problems.slice(0, 50),
    warnings: warnings.slice(0, 50) });
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    problems.push("not a backup object / backup object নয়");
    return done382("", "", []);
  }
  const b = parsed as Record<string, unknown>;
  const at = typeof b.at === "string" ? b.at : "";
  if (!at || !Number.isFinite(Date.parse(at)))
    warnings.push("backup time (at) missing/invalid / backup-এর সময় নেই");
  else if (nowMs382 !== undefined && Date.parse(at) > nowMs382 + 86400e3)
    warnings.push(`backup time is in the future: ${at} / ভবিষ্যতের সময়`);
  const scope = typeof b.scope381 === "string" ? b.scope381 : "";
  if (!scope) warnings.push("scope missing (older backup?) / scope নেই");
  else if (scope !== "all" && !knownCols.includes(scope))
    warnings.push(`unknown scope: ${scope} / অজানা scope`);
  const data = b.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    problems.push("data missing — no collections / data নেই");
    return done382(at, scope, []);
  }
  const dataRec = data as Record<string, unknown>;
  const counts = (b.counts && typeof b.counts === "object"
    && !Array.isArray(b.counts))
    ? b.counts as Record<string, unknown> : null;
  if (!counts) warnings.push("counts missing (older backup?) / counts নেই");
  const totals = (b.totals380 && typeof b.totals380 === "object"
    && !Array.isArray(b.totals380))
    ? b.totals380 as Record<string, unknown> : null;
  const truncated = Array.isArray(b.truncated)
    ? b.truncated.filter((x): x is string => typeof x === "string") : [];
  const failed = Array.isArray(b.failed)
    ? b.failed.filter((x): x is string => typeof x === "string") : [];
  // i402r13 cross-check manifest/partial/part fields against
  // failed/truncated/data — each field alone used to be trusted.
  const part402r13 = Number.isInteger(b.part402)
    && Number(b.part402) >= 1 ? Number(b.part402) : 1;
  part402 = part402r13;
  if (part402r13 > 1) { partial398 = true;
    warnings.push(`part ${part402r13} is a slice, not a full backup / part ${part402r13} আংশিক অংশ`); }
  if (typeof b.startedAt402r14 === "string" && b.startedAt402r14)
    warnings.push("sequential export — not a point-in-time snapshot / এক মুহূর্তের snapshot নয়");
  if (b.part402 !== undefined && part402r13 !== b.part402)
    warnings.push(`part field invalid: ${String(b.part402)} / part ঠিক নেই`);
  const cap402r13 = Number.isInteger(b.cap380)
    && Number(b.cap380) > 0 ? Number(b.cap380) : 0;
  const partialCols402r13 = Array.isArray(b.partial402r11)
    ? b.partial402r11.filter((x): x is string => typeof x === "string")
    : [];
  if (partialCols402r13.length) { partial398 = true;
    warnings.push(`PARTIAL rows kept for failed collections: ${partialCols402r13.join(", ")} / আংশিক row আছে`);
    for (const c of partialCols402r13)
      if (!failed.includes(c))
        problems.push(`${c}: marked partial but not failed — inconsistent / partial অথচ failed নয়`); }
  const manifest402r13 = (b.manifest402r11
    && typeof b.manifest402r11 === "object"
    && !Array.isArray(b.manifest402r11))
    ? b.manifest402r11 as Record<string, unknown> : null;
  if (!manifest402r13 && scope)
    warnings.push("manifest missing (older backup?) — included/excluded cannot be cross-checked / manifest নেই");
  if (manifest402r13) {
    const inc402r13 = Array.isArray(manifest402r13.included)
      ? manifest402r13.included.filter(
          (x): x is string => typeof x === "string") : null;
    const exc402r13 = Array.isArray(manifest402r13.excluded)
      ? manifest402r13.excluded.flatMap((x) =>
          x && typeof x === "object"
            && typeof (x as Record<string, unknown>).col === "string"
            ? [String((x as Record<string, unknown>).col)] : []) : null;
    if (!inc402r13 || !exc402r13)
      problems.push("manifest included/excluded malformed / manifest ঠিক নেই");
    else {
      for (const c of inc402r13) {
        if (failed.includes(c))
          problems.push(`${c}: manifest says included but export failed / manifest-এ included অথচ failed`);
        if (!(c in dataRec))
          problems.push(`${c}: manifest says included but no data in file / manifest-এ আছে, data নেই`);
        if (exc402r13.includes(c))
          problems.push(`${c}: manifest lists it included AND excluded / দুই জায়গাতেই আছে`);
      }
      for (const c of exc402r13)
        if (c in dataRec)
          warnings.push(`${c}: manifest says excluded but data is present / excluded অথচ data আছে`);
      for (const c of Object.keys(dataRec))
        if (!inc402r13.includes(c) && !failed.includes(c)
            && !exc402r13.includes(c))
          warnings.push(`${c}: data present but manifest does not list it included / manifest-এ নেই`);
      const exc398_402r13 = Array.isArray(b.excluded398)
        ? b.excluded398.filter((x): x is string => typeof x === "string")
        : null;
      if (exc398_402r13 && exc398_402r13.join(",") !== exc402r13.join(","))
        warnings.push(`excluded lists disagree: excluded398=${exc398_402r13.join(",")} manifest=${exc402r13.join(",")} / excluded তালিকা মিলছে না`);
    }
  }
  if (failed.length) { partial398 = true;
    problems.push(`collections failed at export: ${failed.join(", ")} / export-এ ব্যর্থ`); }
  if (truncated.length) { partial398 = true;
    warnings.push(`PARTIAL (partial) backup — truncated at cap: ${truncated.join(", ")} / আংশিক backup`); }
  // i402 old-format honesty: a backup with NO scope predates the
  // scope field (and collections added since, e.g. proofRegistry377,
  // cannot be in it) — calling those "missing collection" problems
  // told the owner a good old backup was broken. Missing = warning
  // naming them; only an explicit scope=all (or a named chunk)
  // promises completeness. An unknown scope (newer chunk name)
  // likewise promises only what the file actually carries.
  const legacy402 = !scope;
  const expected382 = scope && scope !== "all" && knownCols.includes(scope)
    ? [scope] : scope === "all" ? [...knownCols]
    : Object.keys(dataRec);
  for (const col of expected382)
    if (!(col in dataRec))
      problems.push(`missing collection: ${col} / collection নেই`);
  if (legacy402) {
    const absent402 = knownCols.filter((c) => !(c in dataRec));
    if (absent402.length)
      warnings.push(`older backup format — ${absent402.length} collection(s) not in this file (added later or not exported then): ${absent402.join(", ")} / পুরনো backup — এই collectionগুলো ফাইলে নেই`);
    if (!Array.isArray(b.truncated) || !Array.isArray(b.failed))
      warnings.push("older backup format — truncated/failed markers absent, completeness of each collection cannot be confirmed / পুরনো backup — সম্পূর্ণ কিনা নিশ্চিত করা যায় না");
  }
  const collections: { name: string; docs: number }[] = [];
  const ordered382 = [...knownCols.filter((c) => c in dataRec),
    ...Object.keys(dataRec).filter((c) => !knownCols.includes(c))];
  for (const col of ordered382) {
    if (!knownCols.includes(col))
      warnings.push(`unknown collection (newer backup?): ${col} / অজানা collection`);
    const rows = dataRec[col];
    if (!Array.isArray(rows)) {
      problems.push(`${col}: not a list / list নয়`);
      collections.push({ name: col, docs: 0 }); continue;
    }
    collections.push({ name: col, docs: rows.length });
    if (counts && counts[col] !== undefined && counts[col] !== rows.length)
      problems.push(`${col}: counts says ${String(counts[col])}, data has ${rows.length} / হিসাব মিলছে না`);
    const total382 = totals?.[col];
    if (typeof total382 === "number") {
      // i402r13 part-aware: part N covers docs
      // [(N-1)*cap, N*cap); a complete final part legitimately
      // exports fewer than the total and is NOT truncated.
      const offset402r13 = cap402r13
        ? (part402r13 - 1) * cap402r13 : 0;
      if (rows.length > 0 && total382 < offset402r13 + rows.length
          && !(part402r13 > 1 && !cap402r13)) // rows=0 past the offset = complete small collection
        problems.push(`${col}: total ${total382} < part offset+exported ${offset402r13 + rows.length} / total কম`);
      else if (cap402r13 && total382 > offset402r13 + rows.length
          && !truncated.includes(col)
          && rows.length < Math.min(cap402r13,
            Math.max(0, total382 - offset402r13)))
        warnings.push(`${col}: part ${part402r13} exported ${rows.length} of ${total382} total but not marked truncated / truncated চিহ্ন নেই`);
      else if (!cap402r13 && total382 > rows.length
          && !truncated.includes(col) && part402r13 === 1)
        warnings.push(`${col}: exported ${rows.length} of ${total382} but not marked truncated / truncated চিহ্ন নেই`);
      if (cap402r13 && truncated.includes(col)
          && total382 <= offset402r13 + rows.length)
        warnings.push(`${col}: marked truncated but part ${part402r13} covers the total ${total382} — stale flag / truncated চিহ্ন পুরনো`);
    }
    // i402r13 failed+rows is the r11 partial-rows shape, valid
    // ONLY when named in partial402r11; otherwise inconsistent.
    if (failed.includes(col) && rows.length > 0
        && !partialCols402r13.includes(col))
      problems.push(`${col}: marked failed but has ${rows.length} docs and is not named partial / failed অথচ doc আছে, partial বলা নেই`);
    const seen382 = new Set<string>(); let badId382 = 0; let dup382 = 0;
    let badMoney382 = 0;
    for (const row of rows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) {
        badId382++; continue; }
      const r = row as Record<string, unknown>;
      if (typeof r.id !== "string" || !r.id) badId382++;
      else if (seen382.has(r.id)) dup382++;
      else seen382.add(r.id);
      const int402r14 = (v: unknown) => Number.isInteger(v) ? Number(v) : 0;
      if (col === "orders") { drill402r14.ordersAmountCents += int402r14(r.amountCents);
        drill402r14.ordersPaidCents += int402r14(r.paidCents311); }
      if (col === "payoutRequests") { drill402r14.payoutGrossCents += int402r14(r.amountCents);
        drill402r14.payoutPaidCents += int402r14(r.paidCents322); }
      if (col === "campaigns") drill402r14.campaignBudgetCents += int402r14(r.budgetCents);
      if (col === "campaignFunding") drill402r14.fundingCents += int402r14(r.amountCents);
      const scanTyped402r14 = (v: unknown, depth402r14: number): void => {
        if (!v || typeof v !== "object" || depth402r14 > 8) return;
        if (!Array.isArray(v) && typeof (v as Record<string, unknown>).type === "string"
            && String((v as Record<string, unknown>).type).startsWith("firestore/"))
          drill402r14.typedValues++;
        for (const x402r14 of Object.values(v as Record<string, unknown>))
          scanTyped402r14(x402r14, depth402r14 + 1); };
      scanTyped402r14(r, 0);
      for (const f382 of ["amountCents", "paidCents322", "paidCents311"])
        if (r[f382] !== undefined
            && (!Number.isInteger(r[f382]) || (r[f382] as number) < 0))
          badMoney382++;
      if (r.receipts322 !== undefined && !Array.isArray(r.receipts322))
        badMoney382++;
    }
    if (badId382) problems.push(`${col}: ${badId382} doc(s) without a valid id / id ছাড়া doc`);
    if (dup382) problems.push(`${col}: ${dup382} duplicate id(s) / একই id একাধিকবার`);
    if (badMoney382) problems.push(`${col}: ${badMoney382} bad money field(s) (non-integer/negative cents) / টাকার field খারাপ`);
  }
  if (part402r13 === 1 && scope === "all") {
    const ids402r14 = (col: string) => new Set((Array.isArray(dataRec[col])
      ? dataRec[col] as Record<string, unknown>[] : [])
      .map((r) => String(r?.id || "")).filter(Boolean));
    const campIds402r14 = ids402r14("campaigns");
    const appIds402r14 = ids402r14("applications");
    const orderIds402r14 = ids402r14("orders");
    const rows402r14 = (col: string) => Array.isArray(dataRec[col])
      ? dataRec[col] as Record<string, unknown>[] : [];
    drill402r14.orphanOrders = rows402r14("orders").filter((r) =>
      (typeof r.campaignId === "string" && r.campaignId && !campIds402r14.has(r.campaignId))
      || (typeof r.applicationId === "string" && r.applicationId
        && !appIds402r14.has(r.applicationId))).length;
    drill402r14.orphanApplications = rows402r14("applications").filter((r) =>
      typeof r.campaignId === "string" && r.campaignId
        && !campIds402r14.has(r.campaignId)).length;
    drill402r14.orphanDisputes = rows402r14("disputes").filter((r) =>
      typeof r.orderId === "string" && r.orderId
        && !orderIds402r14.has(r.orderId)).length;
    const orphans402r14 = drill402r14.orphanOrders
      + drill402r14.orphanApplications + drill402r14.orphanDisputes;
    if (orphans402r14) warnings.push(`restore drill: ${orphans402r14} orphan reference(s) inside file / orphan reference আছে`);
  }
  if (drill402r14.typedValues)
    warnings.push(`restore drill: ${drill402r14.typedValues} Firestore typed value(s) need conversion on restore / typed value রূপান্তর লাগবে`);
  if (part402r13 > 1 && cap402r13
      && collections.reduce((sum, c) => sum + c.docs, 0) === 0) {
    const offset402r14 = (part402r13 - 1) * cap402r13;
    const totalsKnown402r14 = collections.every((c) =>
      typeof totals?.[c.name] === "number");
    if (totalsKnown402r14 && collections.every((c) =>
        Number(totals?.[c.name]) <= offset402r14))
      problems.push(`part ${part402r13} is beyond the end — 0 docs in every collection / part শেষের বাইরে`);
  }
  return done382(at, scope, collections);
}
// i382-pure-end

// i383-pure-start (accumulate R11: grapheme-safe icon / Dhaka paidAt
// wall time / backup-vs-live drift / campaign number+text guards).
// Pure only — selftest extracts this block standalone.
// i383 notification icon: slice(0,8) could split a ZWJ/flag/skin-tone
// emoji into a lone surrogate. Keep the FIRST grapheme cluster only
// (all current callers pass one emoji); empty/junk falls back to 🔔.
export function notificationIcon383(icon: string): string {
  const t = String(icon ?? "").trim();
  if (!t) return "🔔";
  try {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    const first = seg.segment(t)[Symbol.iterator]().next().value;
    if (first?.segment) return first.segment;
  } catch { /* older engine: code-point fallback below */ }
  const cps = Array.from(t);
  let out = cps[0] || "🔔";
  for (let i = 1; i < cps.length; i++) {
    const cp = cps[i].codePointAt(0) || 0;
    // variation selector, skin tone, ZWJ chain, regional-indicator pair
    if (cp === 0xfe0f || (cp >= 0x1f3fb && cp <= 0x1f3ff)) { out += cps[i]; continue; }
    if (cp === 0x200d && cps[i + 1]) { out += cps[i] + cps[i + 1]; i++; continue; }
    if (cp >= 0x1f1e6 && cp <= 0x1f1ff
        && (out.codePointAt(0) || 0) >= 0x1f1e6
        && Array.from(out).length === 1) { out += cps[i]; continue; }
    break;
  }
  return out;
}
// i383 paidAt entry is Asia/Dhaka wall time, matching the Dhaka label
// receipts are displayed with. The old device-tz interpretation meant
// a phone outside Dhaka stored a shifted paidAt (entered 14:00, shown
// 20:00 Dhaka). Bangladesh is UTC+6 year-round (no DST since 2009),
// so wall->UTC is a fixed -6h once the date itself is validated.
export function dhakaWall383(ms: number): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(ms));
  const g = (t: string) => parts.find((x) => x.type === t)?.value || "00";
  const hh = g("hour") === "24" ? "00" : g("hour"); // some engines emit 24
  return `${g("year")}-${g("month")}-${g("day")}T${hh}:${g("minute")}`;
}
export function dhakaWallToIso383(wall: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/
    .exec(String(wall || "").trim());
  if (!m) return "";
  const [y, mo, d, h, mi, sec] = [m[1], m[2], m[3], m[4], m[5], m[6] || "00"]
    .map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi, sec);
  const back = new Date(utc); // reject 2026-02-31 / 25:00 rollovers
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1
      || back.getUTCDate() !== d || back.getUTCHours() !== h
      || back.getUTCMinutes() !== mi) return "";
  return new Date(utc - 6 * 3600e3).toISOString();
}
// i383 backup verify vs LIVE counts: drift is information, not a
// problem (data legitimately changed since export). Unknown live
// counts stay unknown, never read as 0/deleted.
export function backupDrift383(
    collections: { name: string; docs: number }[],
    live: Record<string, number | null>): {
  rows: { name: string; backup: number; live: number; delta: number }[];
  unknown: string[]; changed: number } {
  const rows: { name: string; backup: number; live: number; delta: number }[] = [];
  const unknown: string[] = [];
  for (const c of collections) {
    const lv = live[c.name];
    if (typeof lv !== "number" || !Number.isFinite(lv)) { unknown.push(c.name); continue; }
    if (lv !== c.docs) rows.push({ name: c.name, backup: c.docs, live: lv, delta: lv - c.docs });
  }
  return { rows, unknown, changed: rows.length };
}
// i383 campaign numbers: exact cents only (10.005 silently rounding
// to $10.00/$10.01 is a money lie), sane bounds, and budget must give
// every slot a cap of at least 1 cent (budget $0.01 x 100000 slots
// used to go live with a $0.00 cap/promoter).
export function campaignNumbers383(f: { budget: number;
    creatorsNeeded: number; ratePerMillion: number }): string | null {
  const exactCents383 = (n: number) => Number.isFinite(n)
    && Math.abs(n * 100 - Math.round(n * 100)) < 1e-6;
  if (!exactCents383(f.budget) || Math.round(f.budget * 100) < 1
      || f.budget > 10000000
      || !Number.isInteger(f.creatorsNeeded) || f.creatorsNeeded < 1
      || f.creatorsNeeded > 100000
      || !exactCents383(f.ratePerMillion)
      || Math.round(f.ratePerMillion * 100) < 1 || f.ratePerMillion > 1000000)
    return "campaign-numbers-required";
  if (Math.round(f.budget * 100) < f.creatorsNeeded)
    return "campaign-cap-zero383";
  return null;
}
// i383 campaign text limits (the lengths campaignDoc308 stores):
// over-limit throws with live counts in the form, never a silent cut
// of the title/brief/logo link promoters work from.
export const CAMPAIGN_TEXT_MAX383: Record<string, number> = {
  title: 160, brand: 100, category: 80, platform: 80, desc: 4000,
  logoLink: 300, tagline: 80, donts: 200 };
export function campaignText383(f: { title: string; brand: string;
    category: string; platform: string; desc: string;
    assetPack?: { logoLink: string; tagline: string; donts: string } })
    : string | null {
  const vals: Record<string, string> = { title: f.title.trim(),
    brand: f.brand.trim(), category: f.category, platform: f.platform,
    desc: f.desc.trim(), logoLink: (f.assetPack?.logoLink || "").trim(),
    tagline: (f.assetPack?.tagline || "").trim(),
    donts: (f.assetPack?.donts || "").trim() };
  for (const k of Object.keys(CAMPAIGN_TEXT_MAX383))
    if (vals[k].length > CAMPAIGN_TEXT_MAX383[k]) return k;
  return null;
}
// i383-pure-end
// i384-pure-start (accumulate R12: grapheme-safe caps). Pure only —
// selftest extracts this block standalone.
// i384 raw .slice(0, cap) cuts UTF-16 code units: an emoji/Bangla
// conjunct straddling the cap leaves a lone surrogate (�) in audit
// details and decision reasons. cutSafe384 keeps whole grapheme
// clusters while the total stays within cap code units, so existing
// size caps (incl. rules mirrors) still hold exactly.
export function cutSafe384(s: unknown, cap: number): string {
  const t = String(s ?? "");
  if (t.length <= cap) return t;
  try {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    let out = "";
    for (const part of seg.segment(t)) {
      if (out.length + part.segment.length > cap) break;
      out += part.segment;
    }
    return out;
  } catch { // older engine: at least never leave a lone high surrogate
    const cut = t.slice(0, cap);
    const last = cut.charCodeAt(cut.length - 1);
    return last >= 0xd800 && last <= 0xdbff ? cut.slice(0, -1) : cut;
  }
}
// i384-pure-end
// i368 announcement target probe: is this signed-in promoter verified?
// One creators read, only when a verified-only banner is live.
export async function fetchMyVerified368(uid: string): Promise<boolean> {
  try {
    const { db } = await import("@/lib/firebase");
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await timeout(getDoc(doc(db, "creators", uid)), 4000);
    return snap.exists() && snap.data().verified === true;
  } catch { return false; } // unknown = not shown, never guessed verified
}
// i343 (2.7) money-moment email hook: queue only, sending OFF until
// owner provider/domain exists. Never blocks a money action.
export async function queueMoneyEmail343(kind: string, uid: string, detail: string) {
  const { db } = await import("@/lib/firebase");
  const { collection, addDoc, serverTimestamp } = await import("firebase/firestore");
  await timeout(addDoc(collection(db, "mailQueue343"),
    { kind: kind.slice(0, 40), uid, detail: detail.slice(0, 500), status: "queued-off343",
      createdAt: serverTimestamp() }), 8000);
}

// i342 (1.8) support macros (labels only in UI) + contact->ticket.
export const SUPPORT_MACROS342 = [
  "ধন্যবাদ! আমরা দেখছি, শীঘ্রই জানাচ্ছি। / Thanks, checking now.",
  "Proof link-টা আবার পাঠান। / Please resend the proof link.",
  "Payout queue-তে আছে। / Your payout is in the queue.",
  "Payment method নম্বরটা মিলিয়ে জানান। / Please confirm your wallet number.",
] as const;
export async function contactToTicket342(m: { id: string; topic: string; message: string; senderUid: string }) {
  // i371 guest contact has no account: a ticket owned by "guest" is an
  // orphan nobody can read/reply to — block it, email reply only.
  if (!m.senderUid || m.senderUid === "guest") throw new Error("contact-guest371");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  const id = `ct-${m.id}`.slice(0, 200); // i371 deterministic: retry never duplicates
  // i390 ONE transaction over contact + ticket, fresh-read: ticket
  // creation and contact closure were separate writes (close could
  // fail after create -> Failed + retry + duplicate notification),
  // and a stale card could convert a contact closed/reassigned/
  // deleted in another tab. Fresh topic/message/sender win; an
  // over-long legacy message blocks instead of silently truncating.
  let transition390 = "already-open";
  await timeout(runTransaction(db, async (tx) => {
    const cRef = doc(db, "contactMessages", m.id);
    const cSnap = await tx.get(cRef);
    if (!cSnap.exists()) throw new Error("contact-missing390");
    const c = cSnap.data() as Record<string, unknown>;
    if (String(c.senderUid || "") !== m.senderUid)
      throw new Error("contact-changed390");
    const topic390 = String(c.topic || "Contact").trim();
    const message390 = String(c.message || "").trim();
    if (topic390.length > 119 || message390.length > 4000)
      throw new Error("contact-too-long390");
    if (!message390) throw new Error("empty-ticket");
    const ref = doc(db, "tickets", id);
    const existing = await tx.get(ref);
    const contactClosed390 = contactStatus390(c.status) === "closed";
    if (!existing.exists()) {
      tx.set(ref, { subject: topic390 || "Contact", category: "contact",
        body: message390, ownerUid: m.senderUid, status: "open",
        replies: [], createdAt: serverTimestamp(),
        updatedAt: serverTimestamp() });
      transition390 = "created";
    } else if (String(existing.data().status || "open").trim().toLowerCase() !== "open") {
      // i384 re-converting after the ticket was closed used to no-op
      const replies384 = Array.isArray(existing.data().replies)
        ? existing.data().replies : [];
      // i402r17 never append past the 200-reply cap (bricks ticket):
      // near cap reopen status-only, parity with replyTicket 190.
      tx.update(ref, { status: "open", updatedAt: serverTimestamp(),
        ...(replies384.length < 190
          ? { replies: [...replies384, { from: "Support",
              text: "Reopened from your contact message. / আপনার contact message থেকে আবার খোলা হয়েছে।",
              at: new Date().toISOString() }] }
          : {}) });
      transition390 = "reopened";
    } else if (contactClosed390) transition390 = "already-open";
    else transition390 = "already-open";
    if (!contactClosed390)
      tx.update(cRef, { status: "closed", updatedAt: serverTimestamp() });
  }), 8000);
  return { id, transition390 };
}
// i341 (1.5) Promoter 360 duplicate signals: warn-only, never
// auto-suspend. Canonical channel/wallet identity across loaded users.
export const canonicalChannel341 = (raw: unknown): string => {
  let t = String(raw || "").trim().toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^(www\.|m\.|mobile\.|l\.)/, "")
    .replace(/\/+$/, "");
  // i385 identity segment only: the same channel pasted as
  // facebook.com/name, m.facebook.com/name/posts/123 or
  // facebook.com/profile.php?id=123 is ONE channel; a video/post
  // URL is not a channel identity (youtu.be/<video> flagged two
  // promoters sharing one video as "same channel").
  // i402r8 namespace segment is NOT identity: youtube /channel/UC..A
  // vs /channel/UC..B, /c/name, /user/name, instagram /stories/name,
  // tiktok /discover, x /home all collapsed to one false identity
  // (youtube.com/@channel etc). Identity = the segment AFTER the
  // namespace, kept namespaced so /c/rahim != /@rahim != /user/rahim.
  const fbId385 = t.match(/^facebook\.com\/profile\.php\?id=(\d+)/);
  if (fbId385) return "facebook.com/id:" + fbId385[1];
  t = t.replace(/[?#].*$/, "");
  const seg385 = t.split("/").filter(Boolean);
  const host385 = seg385[0] || "";
  const first385 = (seg385[1] || "").replace(/^@/, "");
  const second385 = (seg385[2] || "").replace(/^@/, "");
  if (host385 === "youtube.com") {
    if ((seg385[1] || "").startsWith("@"))
      return first385 ? "youtube.com/@" + first385 : "";
    if (["channel", "c", "user"].includes(first385))
      return second385 ? `youtube.com/${first385}:${second385}` : "";
    return ""; // watch/shorts/live/embed/results/feed/playlist = content, not channel
  }
  if (host385 === "tiktok.com") // only /@handle is a channel
    return (seg385[1] || "").startsWith("@") && first385
      ? "tiktok.com/@" + first385 : "";
  if (host385 === "youtu.be" || host385 === "vm.tiktok.com"
      || host385 === "vt.tiktok.com" || host385 === "fb.watch") return "";
  if (host385 === "instagram.com") {
    if (first385 === "stories") // stories/<name>/... = that account
      return second385 ? "instagram.com/" + second385 : "";
    return first385 && !["p", "reel", "reels", "explore", "accounts",
      "direct", "tv", "about", "developer"].includes(first385)
      ? "instagram.com/" + first385 : "";
  }
  if (host385 === "facebook.com") {
    if (["pages", "people"].includes(first385)) {
      const id402r8 = [...seg385.slice(2)].reverse()
        .find((x) => /^\d{5,}$/.test(x));
      return id402r8 ? "facebook.com/id:" + id402r8
        : second385 ? `facebook.com/${first385}:${second385}` : "";
    }
    return first385 && !["p", "reel", "reels", "posts", "videos",
      "watch", "share", "groups", "profile.php", "events", "marketplace",
      "gaming", "login", "help", "settings", "photo", "photos",
      "story.php", "permalink.php", "sharer"].includes(first385)
      ? "facebook.com/" + first385 : "";
  }
  if (host385 === "x.com" || host385 === "twitter.com")
    return first385 && !["home", "explore", "notifications", "messages",
      "search", "i", "intent", "settings", "login", "signup", "hashtag"]
      .includes(first385) ? "x.com/" + first385 : "";
  return t.length >= 4 ? t : "";
};
// i385 wallet identity: +8801… and 01… are the same BD wallet;
// an email keeps its dots/@ (stripping them merged a.b@ and ab@
// into a false duplicate); a bare numeric UID stays digits.
export const canonicalWallet385 = (raw: unknown): string => {
  const t = String(raw || "").trim().toLowerCase().replace(/\s+/g, "");
  if (t.includes("@")) return t.length >= 6 ? t : "";
  const digits385 = t.replace(/[^0-9]/g, "");
  if (/^8801[3-9]\d{8}$/.test(digits385)) return "0" + digits385.slice(3);
  if (/^01[3-9]\d{8}$/.test(digits385)) return digits385;
  return digits385.length >= 6 ? digits385 : "";
};
export function duplicateFlags341(users: { uid: string; socials?: Record<string, string>;
  walletNums324?: Record<string, string> }[]): Map<string, string[]> {
  const seen = new Map<string, string[]>(); const out = new Map<string, string[]>();
  const crossRail402r8: Record<string, { uid: string; rail: string }[]> = {}; // i402r8
  const push = (key: string, uid: string, label: string) => {
    const prev = seen.get(key) || [];
    if (prev.length && !prev.includes(uid)) {
      for (const other of [...prev, uid]) {
        const cur = out.get(other) || [];
        if (!cur.includes(label)) out.set(other, [...cur, label]);
      }
    }
    if (!prev.includes(uid)) seen.set(key, [...prev, uid]);
  };
  for (const u of users) {
    for (const [k, v] of Object.entries(u.socials || {})) {
      const c = canonicalChannel341(v);
      // i385 a bare handle carries no host, so it only matches the
      // same platform field — @rahim on Facebook vs @rahim on
      // TikTok is not evidence of one channel.
      // i402r8 bare @handle in a handle-unique field (youtube/
      // tiktok/instagram/x) IS the URL identity, so @rahim matches
      // youtube.com/@rahim; facebook bare @name stays field-scoped
      // (a display handle need not be the profile username).
      const bare402r8 = c && !c.includes(".") && !c.includes("/")
        ? c.replace(/^@/, "") : "";
      const host402r8 = { youtube: "youtube.com/@", tiktok: "tiktok.com/@",
        instagram: "instagram.com/", x: "x.com/", twitter: "x.com/" }
        [k.toLowerCase()];
      if (c) push("ch:" + (c.includes(".") ? c
          : bare402r8 && host402r8 ? host402r8 + bare402r8
          : k.toLowerCase() + ":" + c),
        u.uid, `⚠️ Same channel (${k})`);
    }
    for (const [k, v] of Object.entries(u.walletNums324 || {})) {
      const n = canonicalWallet385(v);
      const label385 = { bkash: "bKash", nagad: "Nagad",
        binance: "Binance" }[k.toLowerCase()] || k; // i385 one casing
      if (n) push("wal:" + k.toLowerCase() + ":" + n, u.uid,
        `⚠️ Same ${label385} destination`);
      // i402r8 same BD mobile on bKash for one promoter and Nagad
      // for another was invisible (key included the rail). Warn-only
      // cross-rail signal, only when the rails actually differ.
      if (/^01[3-9]\d{8}$/.test(n)
          && ["bkash", "nagad"].includes(k.toLowerCase()))
        (crossRail402r8[n] ||= []).push({ uid: u.uid, rail: k.toLowerCase() });
    }
  }
  for (const rows402r8 of Object.values(crossRail402r8))
    for (const a402r8 of rows402r8) for (const b402r8 of rows402r8)
      if (a402r8.uid !== b402r8.uid && a402r8.rail !== b402r8.rail) {
        const cur402r8 = out.get(a402r8.uid) || [];
        const label402r8 = "⚠️ Same mobile on bKash/Nagad (cross-rail)";
        if (!cur402r8.includes(label402r8))
          out.set(a402r8.uid, [...cur402r8, label402r8]);
      }
  return out;
}
export type Promoter360_341 = { applications: { id: string; status: string; campaignId: string; createdAt?: string }[];
  orders: { id: string; status: string; amountCents: number; countedViews: number; createdAt?: string; paidCents311: number }[]; // i368
  payouts: { id: string; status: string; amountCents: number; method: string; createdAt?: string;
    paidCents322: number; bdtPaisa: number }[]; // i368 paid-so-far + BDT receipts
  disputes: { id: string; status: string; createdAt?: string }[];
  tickets: { id: string; status: string; subject: string; createdAt?: string }[];
  admin: { ownershipCode341: string; ownershipVerified341: boolean; ownershipChannel402: string; ownershipAt402: string; strikes341: number;
    lastWarning341: string; suspendReason341: string; payoutHold343: boolean; reservePct343: number;
    holdReason391: string; holdAt391: string; lastStrikeChange391: string } | null; // i391 hold/strike record
  approx385?: boolean; // i385 a list hit the bound without true newest-first order
  // i386 truncation truth: true totals (null = count failed, never
  // shown as the loaded length) + per-list truncated flags from a
  // cap+1 sentinel (exactly-at-cap is NOT partial any more).
  totals386?: Record<string, number | null>;
  truncated386?: Record<string, boolean>;
  moneyPartial386?: boolean; // orders/payouts past the money cap
  moneyCap387?: number }; // i387 cap actually read (load-more)
// i341 (1.5) bounded 360: 20 newest per collection, admin-only doc.
// i402r13 totals>loaded forces partial even when the sentinel
// said complete (count/rows can disagree after concurrent writes
// or a merged legacy page): money must never badge "exact" then.
export function promoter360Partial402r13(
    totals: Record<string, number | null> | undefined,
    loaded: Record<string, number>,
    truncated: Record<string, boolean> | undefined):
    { truncated: Record<string, boolean>; moneyPartial: boolean;
      anyPartial: boolean } {
  const out: Record<string, boolean> = {};
  for (const k of Object.keys(loaded)) {
    const t = totals?.[k];
    out[k] = !!(truncated?.[k] || (t != null && t > loaded[k]));
  }
  return { truncated: out,
    moneyPartial: !!(out.orders || out.payouts),
    anyPartial: Object.values(out).some(Boolean) };
}
export async function fetchPromoter360_341(uid: string,
    moneyCap387 = 500): Promise<Promoter360_341> {
  // i387 bounded load-more: owner can raise the money cap in 500
  // steps (UI caps at 2000); totals/partial flags recompute over
  // the larger set, so amounts only get MORE exact, never break.
  const cap387 = Math.min(2000, Math.max(500,
    Math.floor(moneyCap387) || 500));
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  let approx385 = false;
  // i386 list cap 20, money cap 500 (orders/payouts): 360 amounts
  // were computed over the latest 20 only, so a promoter with 21+
  // orders showed understated available/paid as if they were
  // totals. Money now reads up to 500 (same bound family as the
  // ledger sync 1000) and anything past that is labelled partial
  // with true counts; the cap+1 sentinel makes truncation exact.
  const q = async (col: string, field: string, cap386: number) => {
    // i371 newest by createdAt desc (composite indexes in repo);
    // until indexes publish, fall back to unordered + client sort.
    // i385 legacy docs without createdAt are invisible to the
    // ordered query: merge an unordered page (dedupe) so legacy
    // orders/payouts never vanish from the 360 money.
    const rows385 = (docs: { id: string;
      data: () => Record<string, unknown> }[]) =>
      docs.map((d) => ({ id: d.id, ...d.data() } as
        Record<string, unknown> & { id: string }));
    try {
      const snap = await timeout(fs.getDocs(fs.query(fs.collection(db, col),
        fs.where(field, "==", uid), fs.orderBy("createdAt", "desc"),
        fs.limit(cap386 + 1)))); // i386 sentinel
      const ordered385 = rows385(snap.docs as never);
      if (ordered385.length > cap386)
        return { rows: ordered385.slice(0, cap386), truncated: true };
      try {
        const extra385 = await timeout(fs.getDocs(fs.query(
          fs.collection(db, col), fs.where(field, "==", uid),
          fs.limit(cap386 + 1))));
        const seen385 = new Set(ordered385.map((x) => x.id));
        const merged385 = [...ordered385,
          ...rows385(extra385.docs as never).filter((x) => !seen385.has(x.id))];
        if (merged385.length > cap386) approx385 = true;
        return { rows: merged385.slice(0, cap386),
          truncated: merged385.length > cap386 };
      } catch { return { rows: ordered385, truncated: false }; }
    } catch {
      const snap = await timeout(fs.getDocs(fs.query(fs.collection(db, col),
        fs.where(field, "==", uid), fs.limit(cap386 + 1))));
      if (snap.docs.length > cap386) approx385 = true;
      return { rows: rows385(snap.docs as never).slice(0, cap386),
        truncated: snap.docs.length > cap386 };
    }
  };
  const count386 = async (col: string, field: string) => {
    try {
      const snap = await timeout(fs.getCountFromServer(fs.query(
        fs.collection(db, col), fs.where(field, "==", uid))));
      return snap.data().count;
    } catch { return null; } // unknown total, never loaded length
  };
  const [appsQ, ordersQ, payoutsQ, disputesQ, ticketsQ, adm,
    totApps, totOrders, totPayouts, totDisputes, totTickets] =
    await Promise.all([
    q("applications", "creatorUid", 20), q("orders", "creatorUid", cap387),
    q("payoutRequests", "ownerUid", cap387), // i387 load-more cap
    q("disputes", "raisedBy", 20),
    q("tickets", "ownerUid", 20),
    timeout(fs.getDoc(fs.doc(db, "promoterAdmin341", uid))).catch(() => null),
    count386("applications", "creatorUid"), count386("orders", "creatorUid"),
    count386("payoutRequests", "ownerUid"), count386("disputes", "raisedBy"),
    count386("tickets", "ownerUid"),
  ]);
  const apps = appsQ.rows, orders = ordersQ.rows, payouts = payoutsQ.rows,
    disputes = disputesQ.rows, tickets = ticketsQ.rows;
  const byNew = <T extends { createdAt?: string }>(x: T[]) =>
    x.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  const ad = adm && adm.exists() ? adm.data() : null;
  return {
    applications: byNew(apps.map((d) => ({ id: d.id, status: String(d.status || ""),
      campaignId: String(d.campaignId || ""), createdAt: isoOf311(d.createdAt) || undefined }))),
    orders: byNew(orders.map((d) => ({ id: d.id, status: String(d.status || ""),
      amountCents: centsOf250(d as { amountCents?: unknown; amount?: unknown }), countedViews: Number(d.countedViews) || 0,
      paidCents311: Number.isInteger(d.paidCents311) ? Math.max(0, Number(d.paidCents311)) : 0, // i368
      createdAt: isoOf311(d.createdAt) || undefined }))),
    payouts: byNew(payouts.map((d) => ({ id: d.id, status: String(d.status || ""),
      amountCents: centsOf250(d as { amountCents?: unknown; amount?: unknown }), method: String(d.method || ""),
      paidCents322: payoutPaidCents322(d as never), // i368 partials count as paid-so-far
      bdtPaisa: mapReceipts322(d.receipts322).reduce((a, r) => a + r.bdtPaisa, 0), // i368
      createdAt: isoOf311(d.createdAt) || undefined }))),
    disputes: byNew(disputes.map((d) => ({ id: d.id, status: String(d.status || ""),
      createdAt: isoOf311(d.createdAt) || undefined }))),
    tickets: byNew(tickets.map((d) => ({ id: d.id, status: String(d.status || ""),
      subject: String(d.subject || ""), createdAt: isoOf311(d.createdAt) || undefined }))),
    admin: ad ? { ownershipCode341: String(ad.ownershipCode341 || ""),
      ownershipVerified341: ad.ownershipVerified341 === true,
      ownershipChannel402: String(ad.ownershipChannel402 || ""),
      ownershipAt402: String(ad.ownershipAt402 || ""),
      strikes341: Number.isInteger(ad.strikes341) ? Number(ad.strikes341) : 0,
      lastWarning341: String(ad.lastWarning341 || ""),
      suspendReason341: String(ad.suspendReason341 || ""), payoutHold343: ad.payoutHold343 === true, reservePct343: Number(ad.reservePct343) || 0,
      holdReason391: String(ad.holdReason391 || ""), holdAt391: String(ad.holdAt391 || ""),
      lastStrikeChange391: String(ad.lastStrikeChange391 || "") } : null,
    approx385,
    totals386: { applications: totApps, orders: totOrders,
      payouts: totPayouts, disputes: totDisputes, tickets: totTickets },
    // i402r13 totals>loaded forces truncated/money-partial
    ...(() => { const pp402r13 = promoter360Partial402r13(
      { applications: totApps, orders: totOrders, payouts: totPayouts,
        disputes: totDisputes, tickets: totTickets },
      { applications: apps.length, orders: orders.length,
        payouts: payouts.length, disputes: disputes.length,
        tickets: tickets.length },
      { applications: appsQ.truncated, orders: ordersQ.truncated,
        payouts: payoutsQ.truncated, disputes: disputesQ.truncated,
        tickets: ticketsQ.truncated });
      return { truncated386: pp402r13.truncated,
        moneyPartial386: pp402r13.moneyPartial }; })(),
    moneyCap387: cap387,
  };
}
// i402r41-pure-start (ownership CAS plan; selftest extracts this block)
// i402r41 ownership verify/revoke/code was a blind setDoc merge with
// no read at all: a stale tab could re-verify after a revoke, verify
// a code that had already been rotated away (never seen on the
// channel), un-verify a fresh verification by re-issuing a code, or
// revoke a fresh re-verification — and set-merge recreated a deleted
// promoterAdmin341 doc as an ownership-only zombie. Compare-and-set
// against the exact ownership state the owner saw (exists + verified
// + code + channel + at), like suspendPlan402r39. The only create
// allowed is first code issue when the owner saw no admin doc AND it
// is still missing; verify/revoke on a missing doc never recreates.
export type OwnershipSeen402r41 = { exists: boolean; verified: boolean;
  code: string; channel: string; at: string };
export function ownershipPlan402r41(currentExists: boolean,
    current: { verified?: unknown; code?: unknown;
      channel?: unknown; at?: unknown } | null,
    expected: OwnershipSeen402r41, creating: boolean):
    "apply" | "create" | "conflict" | "missing" {
  if (!currentExists)
    return expected.exists ? "missing"
      : creating ? "create" : "missing";
  if (!expected.exists) return "conflict"; // appeared since owner saw none
  const same402r41 = (current?.verified === true) === expected.verified
    && String(current?.code || "") === expected.code
    && String(current?.channel || "") === expected.channel
    && String(current?.at || "") === expected.at;
  return same402r41 ? "apply" : "conflict";
}
// i402r41-pure-end
export async function setPromoterAdmin341(uid: string,
    patch: Record<string, unknown>, expected402r41: OwnershipSeen402r41) {
  // i402r41 ownership-only: every caller is an ownership action;
  // any other field (hold/strikes/…) has its own CAS path and must
  // never ride this write blind. Value shapes mirror firestore.rules.
  const keys402r41 = Object.keys(patch);
  const allowed402r41 = ["ownershipCode341", "ownershipVerified341",
    "ownershipChannel402", "ownershipAt402"];
  if (!keys402r41.length
      || keys402r41.some((k) => !allowed402r41.includes(k))
      || (patch.ownershipVerified341 !== undefined
        && typeof patch.ownershipVerified341 !== "boolean")
      || (patch.ownershipCode341 !== undefined
        && (typeof patch.ownershipCode341 !== "string"
          || patch.ownershipCode341.length > 20))
      || (patch.ownershipChannel402 !== undefined
        && (typeof patch.ownershipChannel402 !== "string"
          || patch.ownershipChannel402.length > 600))
      || (patch.ownershipAt402 !== undefined
        && (typeof patch.ownershipAt402 !== "string"
          || patch.ownershipAt402.length > 40)))
    throw new Error("ownership-patch-invalid402r41");
  // i402r41 first code issue is the only legitimate create.
  const creating402r41 = typeof patch.ownershipCode341 === "string"
    && patch.ownershipCode341.length > 0
    && patch.ownershipVerified341 === false;
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } =
    await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => {
    const ref402r41 = doc(db, "promoterAdmin341", uid);
    // i402r42 the promoter account itself must still exist: a stale
    // tab could otherwise first-code-create (or keep updating) an
    // ownership record for a deleted promoter.
    const [snap402r41, uSnap402r42] = await Promise.all([
      tx.get(ref402r41), tx.get(doc(db, "users", uid))]);
    if (!uSnap402r42.exists())
      throw new Error("promoter-target-missing402r42");
    const d402r41 = snap402r41.exists() ? snap402r41.data() : null;
    const plan402r41 = ownershipPlan402r41(snap402r41.exists(),
      d402r41 ? { verified: d402r41.ownershipVerified341,
        code: d402r41.ownershipCode341,
        channel: d402r41.ownershipChannel402,
        at: d402r41.ownershipAt402 } : null,
      expected402r41, creating402r41);
    if (plan402r41 === "missing")
      throw new Error("ownership-target-missing402r41");
    if (plan402r41 === "conflict")
      throw new Error("ownership-changed402r41");
    if (plan402r41 === "create")
      tx.set(ref402r41, { uid, ...patch,
        updatedAt: serverTimestamp() }); // i402r41 first code only
    else // i402r41 update only — a deleted doc is never recreated
      tx.update(ref402r41, { ...patch, updatedAt: serverTimestamp() });
  }), 8000);
}
// i402r42-pure-start (promoterAdmin341 target/CAS plan; selftest
// extracts this block)
// i402r42 warn/hold read only promoterAdmin341 and tx.set-merged:
// a stale tab acting on a DELETED promoter recreated the admin doc
// as a strike/hold-only zombie, and warn/remove-strike had no CAS
// against the strike count the owner saw in the confirm (a stale
// remove could undo a fresh strike; a stale warn landed a different
// count than the notification/audit claimed). The users doc is the
// existence gate: missing users = missing, never recreated; missing
// promoterAdmin341 for an EXISTING promoter is the legitimate
// first create; current must equal the seen state or it conflicts.
export function promoterAdminPlan402r42(userExists: boolean,
    adminExists: boolean, current: number | boolean,
    expected: number | boolean):
    "create" | "apply" | "conflict" | "missing" {
  if (!userExists) return "missing";
  if (current !== expected) return "conflict";
  return adminExists ? "apply" : "create";
}
// i402r42-pure-end
// i379 warn/strike atomic: fresh-read increment in a transaction,
// never a stale 360 snapshot overwrite (two tabs/devices lost a
// strike + lastWarning while both notifications/audits recorded).
export async function warnPromoter379(uid: string, reason: string,
    expected402r42: number): Promise<number> {
  // i380 self-guard: owner can never warn/strike themselves.
  const { auth } = await import("@/lib/firebase");
  if (isSelfTarget380(uid, "", auth.currentUser?.uid, ""))
    throw new Error("cannot-warn-self380");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } =
    await import("firebase/firestore");
  let strikes379 = 0;
  await timeout(runTransaction(db, async (tx) => {
    const ref379 = doc(db, "promoterAdmin341", uid);
    const [snap379, uSnap402r42] = await Promise.all([
      tx.get(ref379), tx.get(doc(db, "users", uid))]); // i402r42
    const cur379 = snap379.exists()
      && Number.isInteger(snap379.data().strikes341)
      ? Number(snap379.data().strikes341) : 0;
    const gate402r42 = promoterAdminPlan402r42(uSnap402r42.exists(),
      snap379.exists(), cur379, expected402r42);
    if (gate402r42 === "missing")
      throw new Error("promoter-target-missing402r42");
    if (gate402r42 === "conflict")
      throw new Error("strike-changed402r42");
    const plan391 = strikeChange391(cur379, 1); // i391 rules cap 99
    if (!plan391.ok) throw new Error(plan391.error);
    strikes379 = plan391.next;
    const patch402r42 = { uid, strikes341: strikes379,
      lastWarning341: cutSafe384(reason, 500),
      lastStrikeChange391: cutSafe384(
        `+1 strike (${cur379}→${strikes379}): ${reason}`, 500),
      updatedAt: serverTimestamp() };
    // i402r42 create only for an existing promoter with no admin
    // doc yet; an existing doc is updated, never set-merge revived.
    if (gate402r42 === "create") tx.set(ref379, patch402r42);
    else tx.update(ref379, patch402r42);
  }), 8000);
  return strikes379;
}
// i391 strike mistake-correction: a warn was permanent — no path
// ever removed a strike, even a mis-tap on the wrong promoter.
// Atomic decrement, reason recorded, never below zero.
export async function removeStrike391(uid: string, reason: string,
    expected402r42: number): Promise<number> {
  const { auth } = await import("@/lib/firebase");
  if (isSelfTarget380(uid, "", auth.currentUser?.uid, ""))
    throw new Error("cannot-warn-self380");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } =
    await import("firebase/firestore");
  let next391 = 0;
  await timeout(runTransaction(db, async (tx) => {
    const ref = doc(db, "promoterAdmin341", uid);
    const [snap, uSnap402r42] = await Promise.all([
      tx.get(ref), tx.get(doc(db, "users", uid))]); // i402r42
    const cur = snap.exists()
      && Number.isInteger(snap.data().strikes341)
      ? Number(snap.data().strikes341) : 0;
    // i402r42 a missing admin doc could never create here (cur 0
    // fails strike-none391), but an orphan doc of a deleted
    // promoter could still be decremented, and a stale tab could
    // remove a strike another tab had just added. Gate + CAS.
    const gate402r42 = promoterAdminPlan402r42(uSnap402r42.exists(),
      snap.exists(), cur, expected402r42);
    if (gate402r42 === "missing")
      throw new Error("promoter-target-missing402r42");
    if (gate402r42 === "conflict" || gate402r42 === "create")
      throw new Error("strike-changed402r42"); // create: doc vanished
    const plan = strikeChange391(cur, -1);
    if (!plan.ok) throw new Error(plan.error);
    next391 = plan.next;
    tx.update(ref, { uid, strikes341: next391,
      lastStrikeChange391: cutSafe384(
        `-1 strike (${cur}→${next391}): ${reason}`, 500),
      updatedAt: serverTimestamp() }); // i402r42 update only
  }), 8000);
  return next391;
}
// i391 payout hold with compare-and-set + recorded reason: the old
// toggle flipped a stale 360 snapshot with no confirm, no reason,
// no promoter notice and an empty audit detail.
export async function setPayoutHold391(uid: string, on: boolean,
    expected: boolean, reason = ""): Promise<"applied" | "noop"> {
  const { auth } = await import("@/lib/firebase");
  if (on && isSelfTarget380(uid, "", auth.currentUser?.uid, ""))
    throw new Error("cannot-hold-self380");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } =
    await import("firebase/firestore");
  let result: "applied" | "noop" = "applied";
  await timeout(runTransaction(db, async (tx) => {
    const ref = doc(db, "promoterAdmin341", uid);
    const [snap, uSnap402r42] = await Promise.all([
      tx.get(ref), tx.get(doc(db, "users", uid))]); // i402r42
    const cur = snap.exists() && snap.data().payoutHold343 === true;
    // i402r42 hold CAS existed, but hold ON for a deleted promoter
    // still set-merge created a hold-only zombie admin doc.
    const gate402r42 = promoterAdminPlan402r42(uSnap402r42.exists(),
      snap.exists(), cur, expected);
    if (gate402r42 === "missing")
      throw new Error("promoter-target-missing402r42");
    if (gate402r42 === "conflict") throw new Error("hold-changed391");
    const plan = holdPlan391(cur, on, expected);
    if (plan === "conflict") throw new Error("hold-changed391");
    if (plan === "noop") { result = "noop"; return; } // OFF never creates
    const patch402r42 = { uid, payoutHold343: on,
      holdReason391: on ? cutSafe384(reason, 500) : "",
      holdAt391: on ? new Date().toISOString() : "",
      updatedAt: serverTimestamp() };
    if (gate402r42 === "create") tx.set(ref, patch402r42);
    else tx.update(ref, patch402r42); // i402r42 update only
  }), 8000);
  return result;
}
// i353 admin syncs the payout ledger anchor from recomputed truth.
export async function syncPayoutLedger353(uid: string) {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  // i398 orders/payouts read INSIDE the transaction: the old
  // pre-tx snapshot could overwrite anchors/counter with stale
  // truth if a payment landed between query and commit.
  let integ!: ReturnType<typeof payoutIntegrity324>;
  await timeout(fs.runTransaction(db, async (tx) => {
    const txGet398 = tx.get as unknown as (q: unknown) =>
      Promise<{ docs: { data: () => Record<string, unknown> }[]; size: number }>;
    const [oSnap, pSnap] = await Promise.all([
      txGet398(fs.query(fs.collection(db, "orders"), fs.where("creatorUid", "==", uid), fs.limit(1000))),
      txGet398(fs.query(fs.collection(db, "payoutRequests"), fs.where("ownerUid", "==", uid), fs.limit(1000)))]);
    if (oSnap.size >= 1000 || pSnap.size >= 1000) throw new Error("payout-integrity-unverifiable324");
    integ = payoutIntegrity324({ orders: oSnap.docs.map((x) => x.data()),
      payouts: pSnap.docs.map((x) => x.data()) });
    // i374 repair BOTH anchors together: ledger + reservation counter,
    // so one Ledger-sync click heals counter drift (was ledger-only)
    const uRef = fs.doc(db, "users", uid);
    const uSnap = await tx.get(uRef);
    tx.set(fs.doc(db, "payoutLedger353", uid), { uid,
      grossCents353: integ.recomputedGrossCents, heldCents353: integ.heldCents,
      updatedAt: fs.serverTimestamp() }, { merge: true });
    if (uSnap.exists()) tx.update(uRef,
      { payoutReservedCents234: integ.heldCents, updatedAt: fs.serverTimestamp() });
  }), 8000);
  return integ;
}
// i385 crypto code, always 8 chars: Math.random().toString(36)
// can return a 1-2 char tail ("0.5" -> "5"), a guessable code.
export const newOwnershipCode341 = (): string => {
  const alphabet385 = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const buf385 = new Uint8Array(8);
  globalThis.crypto.getRandomValues(buf385);
  return "IFT-" + [...buf385].map((b) => alphabet385[b % alphabet385.length]).join("");
};
// i386-pure-start (accumulate R14: recount money adjustment plan +
// campaign status canonicalisation). Pure only — selftest extracts.
// i386 recount "views-adjusted" used to be a LABEL ONLY: amount,
// earned/held/available never moved, and after approval the amount
// was frozen (pending payment) with no downward path at all. The
// plan below is the one gate for a real adjustment: approved /
// available orders only, never below already-paid, never while a
// payout request is open (its declared gross would go stale and
// mark-paid would block), never making gross < held (already-paid
// money cannot be un-earned), cap + views rules mirror the rules
// orderMoneyGuard338 so the write is never rules-denied.
export function recountAdjustPlan386(input: { status: string;
  oldCents: number; newCents: number; paidCents311: number;
  countedViews: number; capCents: number; openRemainingCents: number;
  grossCents: number; heldCents: number;
  viewsChanged402r19?: boolean }): // i402r19 views-typo correction
  { ok: true; deltaCents: number; newGrossCents: number;
    availableAfterCents: number } | { ok: false; error: string } {
  const bad = (error: string) => ({ ok: false as const, error });
  if (!Number.isInteger(input.newCents) || input.newCents < 0)
    return bad("recount-amount-invalid386");
  if (input.newCents === input.oldCents && !input.viewsChanged402r19)
    return bad("recount-amount-unchanged386"); // i402r19 views-only fix allowed
  const money386 = orderMoneyState311(input.status);
  if (money386 === "disputed") return bad("order-in-dispute309");
  if (orderMoneyState98(input.status) === "paid")
    return bad("order-already-paid");
  if (money386 === "excluded") return bad("order-closed309");
  if (money386 !== "available" && money386 !== "pending")
    return bad("recount-not-approved386"); // checking/unknown: approve form owns the amount
  if (input.newCents < Math.max(0, input.paidCents311 || 0))
    return bad("amount-below-paid311");
  if (input.newCents > 0 && !(input.countedViews > 0))
    return bad("amount-needs-views309");
  if (input.capCents > 0 && input.newCents > input.capCents)
    return bad("amount-above-cap309");
  if (input.newCents > input.oldCents && input.capCents <= 0)
    return bad("cap-unknown311"); // upward with no ceiling: never
  if (input.openRemainingCents > 0)
    return bad("recount-payout-open386");
  const deltaCents = input.newCents - input.oldCents;
  // i386 only available orders sit in gross; a pending (approved)
  // order adjustment changes pending owed, not gross/held yet.
  const newGrossCents = input.grossCents
    + (money386 === "available" ? deltaCents : 0);
  if (newGrossCents < input.heldCents)
    return bad("recount-below-held386");
  return { ok: true, deltaCents, newGrossCents,
    availableAfterCents: newGrossCents - input.heldCents };
}
// i386 campaign status canonicalisation: legacy spellings ("Live",
// "closed ", "expired", "archived", "active", "hidden", "canceled")
// used to strand a campaign — card buttons keyed on the normalised
// status while the store transition map keyed on the raw string, so
// Pause/Reopen/edit all threw transition-invalid; selectApplication
// blocklist missed "Closed"/"Paused" entirely (selectable when
// closed). One canonical form everywhere; unknown = "" (fail
// closed), missing = draft for admin, live only where the caller
// passes the legacy no-status-means-live rule.
export function campaignStatus386(raw: unknown,
    missingAsLive386 = false): string {
  const v = String(raw ?? "").trim().toLowerCase()
    .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (!v) return missingAsLive386 ? "live" : "draft";
  const map386: Record<string, string> = { draft: "draft", live: "live",
    active: "live", open: "live", published: "live", paused: "paused",
    closed: "closed", expired: "closed", archived: "closed",
    completed: "completed", complete: "completed",
    cancelled: "cancelled", canceled: "cancelled", hidden: "draft" };
  return map386[v] || "";
}
// i386-pure-end

// i387-pure-start (accumulate R15: application status canonical,
// deadline state, revision plan, recount registry decision).
// Pure only — selftest extracts this block.
// i387 legacy application spellings ("Applied", "APPLIED", "pending",
// "shortlisted" as a STATUS, "Declined") were fetched/shown as
// waiting (mapApp lowercased, queue query uses spelling variants)
// but select/reject/shortlist compared the RAW string to "applied",
// so those promoters could never be decided — every click failed
// "no longer waiting" forever. One canonical form for every
// application transition; unknown = "" (fail closed, never waiting).
export function appStatus387(raw: unknown): string {
  const v = String(raw ?? "").trim().toLowerCase()
    .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (["applied", "pending", "shortlisted", "waiting", "new"].includes(v))
    return "applied";
  if (v === "selected") return "selected";
  if (["rejected", "declined", "not selected"].includes(v)) return "rejected";
  if (v === "withdrawn") return "withdrawn";
  return "";
}
// i387 deadline truth in one place: a malformed legacy deadline
// ("2026-13-99", "18/12/2026") string-compared GREATER than today,
// so select/apply stayed open on a nonsense date. Invalid is its
// own state and blocks like passed; empty = no deadline recorded.
export function deadlineState387(raw: unknown, today: string):
    "none" | "invalid" | "passed" | "today" | "open" {
  // i402 consumers agree: Jan5/slash forms lifecycle accepts are
  // accepted here too (was ISO-only, so store blocked what UI opened);
  // 2026-02-31 still invalid, never rolled over.
  const p402 = parseDeadline402(typeof raw === "string" ? raw : "");
  if (p402.kind === "none") return String(raw ?? "").trim() ? "invalid" : "none";
  if (p402.kind === "invalid") return "invalid";
  const dl = p402.iso;
  if (dl < today) return "passed";
  if (dl === today) return "today";
  return "open";
}
// i387 revision gate: only a submitted proof can be sent back, and
// the promoter-visible reason is 3..500 chars — over-limit used to
// be silently cut at 500 in the store while the notification
// carried the full text, so promoter and order disagreed.
export function revisionPlan387(status: string, note: string):
    { ok: true } | { ok: false; error: string } {
  const v = String(status || "").trim().toLowerCase()
    .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (!["proof submitted", "submitted", "under review",
      "revision requested"].includes(v))
    return { ok: false, error: "proof-not-submitted309" };
  const n = String(note || "").trim();
  if (n.length < 3) return { ok: false, error: "revision-note-required" };
  if (n.length > 500)
    return { ok: false, error: "revision-note-too-long387" };
  return { ok: true };
}
// i387 recount registry decision: the registry stores amountCents,
// so a recount adjustment must move it in the same tx or the next
// duplicate block quotes a stale amount. Own pr2 entry: update.
// Own legacy entry only: migrate to pr2 with the new amount (and
// refresh the legacy amount too). This order is an audited
// override on someone else's claim: overrides are rules
// prefix-immutable, so append a recount entry with the new amount
// (cap 20). Foreign claim with no override (pre-registry approval
// / seed gap): never touch another order's claim.
export function registryRecount387(input: {
  orderId: string;
  pr2: { orderId: string; overrideOrderIds: string[] } | null;
  legacy: { orderId: string } | null;
}): "update-pr2" | "migrate-legacy" | "update-legacy"
  | "append-override" | "foreign-claim" | "none" {
  const { orderId, pr2, legacy } = input;
  if (pr2 && pr2.orderId === orderId) return "update-pr2";
  if (pr2 && pr2.overrideOrderIds.includes(orderId))
    return "append-override";
  if (!pr2 && legacy && legacy.orderId === orderId)
    return "migrate-legacy";
  if (pr2 && legacy && legacy.orderId === orderId)
    return "update-legacy"; // pr2 belongs to the override order
  if (pr2 || legacy) return "foreign-claim";
  return "none";
}
// i402 unknown/missing-status recovery (orders + applications):
// payouts/disputes/campaigns already had a residual path, but an
// order with an unknown status ("verified", "review", "", junk)
// matched NO admin action — approve/revision/correction all refuse
// it, so its money sat held forever with no button to free it. An
// application with unknown/missing status was the same (select/
// reject/shortlist all require waiting; missing status even LOOKED
// waiting in the UI while every click failed in the store).
// Recovery only ever moves an UNKNOWN status into the normal queue
// (proof on file -> proof review, no proof -> waiting for proof);
// every known status returns null and is never touched.
export function orderStatusRecovery402(raw: unknown,
    hasProof: boolean): "Proof submitted" | "selected" | null {
  const v = String(raw ?? "").trim().toLowerCase()
    .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (v.includes("disput")) return null; // dispute flow owns it
  if (["paid", "paid out", "disbursed", "transferred", "settled", "released", "payment sent", "payout sent", "pending payment",
      "payment pending", "completed", "complete", "approved",
      "proof approved", "cancelled", "canceled", "rejected",
      "declined", "expired", "withdrawn", "refunded", "closed",
      "proof submitted", "submitted", "under review",
      "revision requested", "revision"].includes(v)) return null;
  if (v === "selected") // normal waiting — unless proof already
    return hasProof ? "Proof submitted" : null; // sits unreviewed
  return hasProof ? "Proof submitted" : "selected";
}
export function appStatusRecovery402(raw: unknown,
    orderId: unknown): "applied" | null {
  if (appStatus387(raw) !== "") return null; // known status: untouched
  // An order already exists: restoring to waiting could double-order
  // on select. Owner decides that one by hand, never auto-recovery.
  if (typeof orderId === "string" && orderId.trim()) return null;
  return "applied";
}
// i387-pure-end

// i388-pure-start (accumulate R16: payout-run checklist persistence,
// campaign clone plan, selected-counter heal audit, revision notice,
// macro append, announcement turn-off, lite preference).
// Pure only — selftest extracts this block.
// i388 payout-run ticks lived in useState only: a refresh (phone
// browser reclaim, accidental reload) mid-run wiped copied/name/
// amount ticks AND the run snapshot, so the owner could re-copy /
// re-check from zero with no memory of what was already verified
// in the payment app — double-pay confusion risk. Ticks now persist
// on-device keyed by payout id + a fingerprint of method+remaining+
// account (hash only, never the account itself); if amount/account
// changed since the tick, the fingerprint mismatches and the tick
// is invalid — re-check, never silently trusted. 48h expiry.
export type RunCheck388 = { fp: string; copied?: boolean;
  name?: boolean; amount?: boolean; at: number };
export function runCheckFingerprint388(method: string,
    remainingCents: number, account: string, holder402r8 = ""): string {
  // i402r8 holder name is part of what the name tick verified: a
  // holder change must invalidate ticks like amount/account changes.
  const s = `${String(method || "")}|${Math.round(remainingCents)}|`
    + String(account || "").replace(/\s+/g, "").toLowerCase()
    + "|" + String(holder402r8 || "").trim().toLowerCase().replace(/\s+/g, " ");
  let h = 5381;
  for (let i = 0; i < s.length; i++)
    h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return "fp388-" + h.toString(36);
}
export function parseRunChecks388(raw: unknown, nowMs: number):
    Record<string, RunCheck388> {
  const out: Record<string, RunCheck388> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!v || typeof v !== "object") continue;
    const e = v as Record<string, unknown>;
    const at = Number(e.at);
    if (typeof e.fp !== "string" || !e.fp || !Number.isFinite(at)
        || nowMs - at > 48 * 3600e3 || at > nowMs + 3600e3) continue;
    out[id] = { fp: e.fp, copied: e.copied === true,
      name: e.name === true, amount: e.amount === true, at };
  }
  return out;
}
export function runCheckValid388(entry: RunCheck388 | undefined,
    method: string, remainingCents: number, account: string,
    holder402r8 = ""): boolean {
  return !!entry && entry.fp
    === runCheckFingerprint388(method, remainingCents, account, holder402r8);
}
// i388 clone: funded/selected already reset (i334/i311), but the
// deadline copied verbatim — cloning an expired campaign silently
// produced a draft that could never go live, and " (copy)" on a
// 160-char title made the clone unsavable (over-limit throw with
// no hint why). Passed/invalid deadline clears (owner re-picks,
// confirm says so); title is fitted inside the cap.
export function cloneTitle388(title: string, max: number): string {
  const suffix = " (copy)";
  const t = String(title || "").trim();
  if ((t + suffix).length <= max) return t + suffix;
  return t.slice(0, Math.max(0, max - suffix.length)).trimEnd() + suffix;
}
export function cloneDeadline388(deadline: string, today: string):
    { deadline: string; cleared: "" | "passed" | "invalid" } {
  const st = deadlineState387(deadline, today);
  if (st === "passed" || st === "invalid")
    return { deadline: "", cleared: st };
  const p402 = parseDeadline402(deadline); // i402 clone keeps normalized ISO, agrees with consumers
  return { deadline: p402.kind === "date" ? p402.iso : "", cleared: "" };
}
// i388 selected-counter heal (i387) was silent: the audit said only
// "slot N/cap", so a drifted counter healed (or a high-drift counter
// kept blocking slots) with no trace. One detail string for the
// in-tx audit; high drift stays conservative (max) but is named.
export function selectedHeal388(counter: number, counted: number):
    { selected: number; drift: number; detail: string } {
  const selected = Math.max(counter, counted);
  const drift = counted - counter;
  const detail = drift > 0
    ? ` counter-heal388 counter ${counter} counted ${counted} healed to ${counted}`
    : drift < 0
      ? ` counter-high388 counter ${counter} counted ${counted} kept ${counter} (conservative)`
      : "";
  return { selected, drift, detail };
}
// i388 revision notification carried the reason but no amount /
// revision number — the promoter could not tell which money was
// held or whether this was round 1 or 5. Notice now carries both.
export function revisionNotice388(input: { title: string;
    reason: string; amountCents: number; countedViews: number;
    capCents: number; revisionNo: number }): string {
  const usd = (c: number) => "$" + (Math.max(0, Math.round(c)) / 100)
    .toFixed(2);
  return `Revision #${input.revisionNo} requested for "${input.title}": `
    + `${input.reason.trim()} · Amount held ${usd(input.amountCents)}`
    + ` · counted views ${Math.max(0, Math.floor(input.countedViews)).toLocaleString("en-US")}`
    + (input.capCents > 0 ? ` · cap ${usd(input.capCents)}` : "")
    + ". Fix and resubmit proof from your order.";
}
// i388 support macro double-tap appended the same macro twice into
// the reply draft (sent duplicated to the promoter). Appending a
// macro the draft already ends with is a no-op.
export function macroAppend388(draft: string, macro: string): string {
  const d = String(draft || "");
  if (d.trimEnd().endsWith(macro)) return d;
  return d.trim() ? d.replace(/\s+$/, "") + "\n" + macro : macro;
}
// i388 announcement Turn-off was disabled whenever the live state
// had not loaded as ON — if the fetch failed while a banner WAS
// live, the owner had no way to turn it off. Unknown/failed can
// turn off (confirm first); known-off stays disabled.
export function announcementTurnOff388(kind: string,
    liveOn: boolean | null): { can: boolean; confirm: boolean } {
  if (liveOn === true) return { can: true, confirm: false };
  if (kind === "failed" || kind === "unknown")
    return { can: true, confirm: true };
  return { can: false, confirm: false };
}
// i388 lite mode was useState only: manual choice lost on refresh,
// and the slow-network auto-enable re-fired. Stored "1"/"0" wins;
// absent = auto-detect as before.
export function litePref388(stored: string | null,
    autoSlow: boolean): boolean {
  if (stored === "1") return true;
  if (stored === "0") return false;
  return autoSlow;
}
// i388-pure-end
// i389-pure-start (accumulate R17: triage exact waiting counts,
// dispute money breakdown, ticket-close draft guard, audit CSV
// scope, orphan-dispute close gate). Pure only — selftest extracts
// this block.
// i389 triage showed capped queues by name only (i388) and a
// "Top 12 of N fetched" footer that reads like the waiting total.
// Exact waiting per queue already exists via getCountFromServer
// (fetchAdminCounts329, same status variants); triage now pairs
// exact waiting with shown-oldest per queue. A missing/stale count
// (null, or below the rows actually shown) is disclosed as "N+",
// never presented as exact.
export type TriageQueue389 = { label: string; waiting: number | null;
  shown: number; failed?: boolean };
export function triageWaiting389(queues: TriageQueue389[]):
    { lines: string[]; totalShown: number; unknown: string[];
      totalWaiting: number | null; totalLine: string } {
  const lines: string[] = [], unknown: string[] = [];
  let totalShown = 0, lower389 = 0; // exact sum + shown for unknown
  for (const q of queues) {
    const shown = Math.max(0, Math.floor(q.shown) || 0);
    totalShown += shown;
    const exact = q.waiting !== null && Number.isFinite(q.waiting)
      && q.waiting >= shown ? Math.floor(q.waiting) : null;
    if (exact === null) { unknown.push(q.label); lower389 += shown; }
    else lower389 += exact;
    if (q.failed) lines.push(`${q.label}: ${exact !== null ? exact : shown + "+"} waiting, triage load failed — open the tab / tab খুলুন`);
    else if (exact !== null && exact > shown)
      lines.push(`${q.label}: ${exact} waiting, triage shows ${shown} oldest / মোট ${exact}, triage-তে ${shown}`);
    else if (exact === null && shown > 0)
      lines.push(`${q.label}: ${shown}+ waiting (exact count unavailable), triage shows ${shown} / সঠিক হিসাব পাওয়া যায়নি`);
  }
  return { lines, totalShown, unknown,
    totalWaiting: unknown.length ? null : lower389,
    totalLine: unknown.length
      ? `Waiting: ${lower389}+ (exact total unknown — ${unknown.join(", ")}) · triage shows ${totalShown} oldest / মোট waiting সঠিক জানা নেই`
      : `Waiting total: ${lower389} exact · triage shows ${totalShown} oldest / মোট waiting ${lower389} (সঠিক)` };
}
// i389 dispute confirms showed only remaining (release) or gross
// (close): cap, views, already-paid and held were invisible at the
// decision moment, and paid was hidden on the card when $0. One
// breakdown line now carries every amount for card + all confirms.
// Held = remaining frozen by the dispute (not available to payout).
export function disputeMoney389(input: { grossCents: number;
    paidCents: number; capCents?: number | null;
    countedViews?: number; ratePerMillion?: number }) {
  const grossCents = Math.max(0, Math.floor(input.grossCents) || 0);
  const paidCents = Math.max(0, Math.floor(input.paidCents) || 0);
  const remainingCents = Math.max(0, grossCents - paidCents);
  const capCents = input.capCents && input.capCents > 0
    ? Math.floor(input.capCents) : null;
  return { grossCents, paidCents, remainingCents,
    heldCents: remainingCents,
    overpaidCents: Math.max(0, paidCents - grossCents),
    capCents, capLeftCents: capCents === null ? null : capCents - grossCents,
    countedViews: Math.max(0, Math.floor(input.countedViews || 0)),
    ratePerMillion: input.ratePerMillion && input.ratePerMillion > 0
      ? input.ratePerMillion : null };
}
export function disputeMoneyLine389(
    b: ReturnType<typeof disputeMoney389>): string {
  const usd389 = (c: number) => (c < 0 ? "-$" : "$")
    + (Math.abs(c) / 100).toLocaleString("en-US",
      { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `Gross ${usd389(b.grossCents)} · already paid ${usd389(b.paidCents)}`
    + ` · held (frozen by dispute) ${usd389(b.heldCents)}`
    + ` · remaining ${usd389(b.remainingCents)}`
    + (b.capCents !== null
      ? ` · cap ${usd389(b.capCents)} (cap left ${usd389(b.capLeftCents ?? 0)})`
      : " · cap unknown")
    + ` · counted views ${b.countedViews.toLocaleString("en-US")}`
    + (b.ratePerMillion !== null
      ? ` · rate $${b.ratePerMillion.toFixed(2)} per 1M views` : "")
    + (b.overpaidCents > 0
      ? ` · ⚠️ OVERPAID by ${usd389(b.overpaidCents)}` : "");
}
// i389 ticket Close had no confirm at all: an unsent draft reply
// closed silently (draft survives only in page state, lost on
// reload, promoter never sees it). Close with a draft now confirms
// with the draft length and exactly what happens to it.
export function ticketCloseGuard389(draft: string):
    { chars: number; needsConfirm: boolean; message: string } {
  const chars = String(draft || "").trim().length;
  return { chars, needsConfirm: chars > 0,
    message: chars
      ? `Close this ticket with an UNSENT draft reply (${chars} chars)?\nThe draft is NOT sent. It stays in the reply box on this screen only and is lost on reload.\n/ খসড়া reply (${chars} অক্ষর) পাঠানো হয়নি — তবু Close করবেন? Reload হলে খসড়া হারাবে।`
      : "" };
}
// i389 audit CSV exported filter+search rows but recorded only
// "N rows filter=X" and never confirmed truncation (payout CSV
// does both). Scope line now feeds confirm + audit entry alike.
export function auditExportScope389(input: { rows: number;
    filter: string; search: string; loaded: number;
    total: number | null; hasMore: boolean }) {
  const search = String(input.search || "").trim().slice(0, 80);
  const scope = `${input.rows} rows · filter=${input.filter}`
    + ` · search=${search ? `"${search}"` : "none"}`
    + ` · loaded ${input.loaded} of ${input.total ?? "unknown total"}`
    + (input.hasMore ? " · TRUNCATED (more in queue)" : "");
  return { scope, truncated: input.hasMore,
    needsConfirm: input.hasMore || !!search,
    confirmText: `Export audit CSV?\n${scope}\n`
      + (input.hasMore
        ? "Load more first for a fuller export, or continue with loaded rows only.\n/ শুধু লোড করা row যাবে — চালিয়ে যাবেন?"
        : "Only rows matching the search are exported.\n/ শুধু search-এ মেলা row যাবে।"),
    auditDetail: scope };
}
// i389 a dispute whose order record is missing/deleted (or legacy
// with no orderId) could never be decided: both buttons required a
// loaded order, forever. Close-without-release is safe only once
// the queue + order lookup actually finished clean — the store tx
// still fail-closes (confirmed $0 must equal fresh cents, so a
// real amount appearing throws dispute-amount-changed319).
export function disputeOrphanClose389(input: { hasOrder: boolean;
    queueLoaded: boolean; queueLoading: boolean;
    lookupFailed: boolean }): boolean {
  return !input.hasOrder && input.queueLoaded && !input.queueLoading
    && !input.lookupFailed;
}
// i389-pure-end

// i390-pure-start (accumulate R18: payout-run progress truth, stale
// aggregate merge, contact/report status canonical, announcement
// expiry/target validity, review stars, mailto). Pure only —
// selftest extracts this block standalone.
// i390 run progress counted every snapshot id missing from the
// loaded page as "done": a FAILED item (money returned, not paid)
// and an item merely beyond the loaded page both inflated done.
// Progress now splits paid / failed / waiting / unknown (not in
// loaded queue — never counted done), with waiting+failed amounts.
export type RunRow390 = { id: string; state: string;
  remainingCents: number; paidCents?: number };
export function runProgress390(ids: string[], rows: RunRow390[]):
    { total: number; paid: number; failed: number; waiting: number;
      unknown: number; other: number; waitingCents: number;
      failedCents: number; paidCents: number } {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const uniq = [...new Set(ids.filter(Boolean))];
  let paid = 0, failed = 0, waiting = 0, unknown = 0, other = 0;
  let waitingCents = 0, failedCents = 0, paidCents = 0;
  for (const id of uniq) {
    const r = byId.get(id);
    if (!r) { unknown++; continue; }
    const cents = Math.max(0, Math.round(r.remainingCents) || 0);
    // i402r8 sent money counts in every known state: a partially
    // paid waiting/failed row already sent real money, "paid in run"
    // understated it by counting only fully-paid rows.
    paidCents += Math.max(0, Math.round(r.paidCents || 0));
    if (r.state === "paid") paid++;
    else if (r.state === "failed") { failed++; failedCents += cents; }
    else if (r.state === "pending") { waiting++; waitingCents += cents; }
    else other++;
  }
  return { total: uniq.length, paid, failed, waiting, unknown, other,
    waitingCents, failedCents, paidCents };
}
// i390 persisted run restore accepted a future timestamp (age
// negative = never expires), duplicate ids (denominator inflated)
// and non-string ids (0-item run shown "complete"). Validate all.
export function runSnapshot390(raw: unknown, nowMs: number):
    { ids: string[]; checks: unknown } | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const at = Number(r.at);
  if (!Number.isFinite(at) || at > nowMs + 3600e3
      || nowMs - at > 48 * 3600e3) return null;
  if (!Array.isArray(r.ids)) return null;
  const ids = [...new Set(r.ids.filter((x): x is string =>
    typeof x === "string" && x.trim().length > 0))].slice(0, 500);
  if (!ids.length) return null;
  return { ids, checks: r.checks };
}
// i390 aggregate fetches (liability / all-amounts / counts) catch
// per-query and return null fields — they never reject, so the
// stale-on-failure label never fired and a partial refresh replaced
// good figures with "—" (or a truncated loaded-queue fallback).
// Merge: a null new field keeps the previous figure and is named
// stale; a real new figure always wins.
export function mergeStale390<T extends Record<string, unknown>>(
    prev: T | null, next: T): { merged: T; staleKeys: string[] } {
  if (!prev) return { merged: next,
    staleKeys: Object.keys(next).filter((k) => next[k] == null) };
  const merged = { ...next } as Record<string, unknown>;
  const staleKeys: string[] = [];
  for (const k of Object.keys(next))
    if (next[k] == null && prev[k] != null) {
      merged[k] = prev[k]; staleKeys.push(k);
    } else if (next[k] == null) staleKeys.push(k);
  return { merged: merged as T, staleKeys };
}
const norm390 = (s: unknown) => String(s || "").trim().toLowerCase()
  .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
// i390 contact statuses were trim/lower only: "new"/"pending"/
// "unread" sat in the done segment with no age chip, uncounted;
// "resolved" still offered Ticket/Mark-closed. Canonicalise.
export function contactStatus390(raw: unknown): string {
  const v = norm390(raw);
  if (!v || ["open", "new", "pending", "unread"].includes(v))
    return "open";
  if (["closed", "resolved", "done", "complete", "completed"]
      .includes(v)) return "closed";
  return v;
}
// i390 report status was raw: "Open"/"under_review" missed the
// open segment and every action button stayed enabled. Canonical.
export function reportStatus390(raw: unknown): string {
  const v = norm390(raw);
  if (!v || ["open", "new", "pending"].includes(v)) return "open";
  if (["under review", "reviewing", "in review"].includes(v))
    return "under-review";
  if (["action taken", "resolved", "done"].includes(v))
    return "action-taken";
  if (["dismissed", "rejected", "closed"].includes(v))
    return "dismissed";
  return v;
}
// i390 announcement expiry regex accepted 2026-13-99 / 2026-02-30:
// string-compare never expires those, banner lives forever. Real
// calendar dates only (leap-aware).
export function validDate390(s: unknown): boolean {
  const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1) return false;
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30,
    31][mo - 1];
}
// i390 unknown announcement target (legacy/manual doc) fell through
// every consumer check = shown to ALL, while admin labelled it as
// stored. Fail closed to verified-only and flag it for admin.
export function announcementTarget390(raw: unknown):
    { target: string; invalid: boolean } {
  const v = String(raw || "all").trim().toLowerCase();
  if (["all", "promoters", "verified"].includes(v))
    return { target: v, invalid: false };
  return { target: "verified", invalid: true };
}
// i390 review stars: NaN rendered zero stars, 4.7 rendered four.
// Integer 1-5, anything unusable = 0 (shown as no rating, never
// invented as 5).
export function reviewStars390(n: unknown): number {
  const v = typeof n === "number" ? n : NaN;
  if (!Number.isFinite(v)) return 0;
  return Math.max(1, Math.min(5, Math.round(v)));
}
// i390 contact Reply-by-email used encodeURIComponent on the whole
// address (%40 for @ — some mail clients open an empty To) and no
// subject. Validated address verbatim + encoded Re: subject.
export function mailto390(email: unknown, topic: unknown):
    string | null {
  const e = String(email || "").trim();
  if (!/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(e)) return null;
  const t = String(topic || "").trim();
  return "mailto:" + e + (t
    ? "?subject=" + encodeURIComponent("Re: " + t.slice(0, 120)) : "");
}
// i390-pure-end

// i391-pure-start (accumulate R19: report target execution plan,
// missing-status canonical defaults, refresh page preservation,
// capped-read exactness, strike/hold lifecycle plans).
// Pure only — selftest extracts this block standalone.
// i391 a report targetId is GUEST-typed free text (public page sends
// username / campaign id / order id; manual reports can type
// anything). It is never trusted as a uid: kind+id shape is checked
// here, identity is resolved against real docs before any action,
// and an unresolved/ambiguous target can only be status-decided.
export function reportTarget391(targetType: unknown, targetId: unknown):
    { kind: "promoter" | "campaign" | "order" | "other"; id: string;
      valid: boolean } {
  const kind = ["promoter", "campaign", "order"].includes(
    String(targetType || "").trim().toLowerCase())
    ? String(targetType).trim().toLowerCase() as
      "promoter" | "campaign" | "order" : "other";
  const id = String(targetId || "").trim();
  return { kind, id, valid: kind !== "other" && id.length > 0
    && id.length <= 160 && !id.includes("/") };
}
// i391 which enforcement a resolved report target can receive.
// Order freeze = payout hold on its creator (no fake order status);
// campaign = pause only; promoter = suspend or payout hold.
export function reportActions391(kind: string): string[] {
  if (kind === "promoter") return ["suspend", "payout-hold"];
  if (kind === "campaign") return ["pause-campaign"];
  if (kind === "order") return ["payout-hold"];
  return [];
}
// i391 missing/empty status canonical default per admin queue: the
// doc must land in the actionable segment with an honest label,
// never vanish and never invent a decided state. Unknown non-empty
// spellings stay visible as-is (lowercased) for owner decision.
export function queueStatus391(col: string, raw: unknown): string {
  const v = String(raw ?? "").trim().toLowerCase()
    .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (v) return v;
  const dflt: Record<string, string> = { campaigns: "draft",
    applications: "applied", orders: "unknown", payoutRequests: "unknown",
    tickets: "open", disputes: "open", contactMessages: "open",
    reports: "open", creators: "pending", users: "requested" };
  return dflt[col] || "unknown";
}
export function deletionStatus391(raw: unknown): string {
  const v = String(raw ?? "").trim().toLowerCase()
    .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (["requested", "pending", "open", "new"].includes(v))
    return "requested";
  if (["handled", "done", "closed", "completed"].includes(v))
    return "handled";
  return v;
}
// i391 refresh must not collapse a queue the owner paged deep into
// back to page 1 mid-work: refetch enough pages to cover the rows
// already loaded, bounded so a huge queue cannot turn every action
// into an unbounded reread (footer still shows loaded/total).
export function refreshPages391(loadedRows: number, pageSize = 50,
    capRows = 500): number {
  const n = Number.isFinite(loadedRows) ? Math.max(0,
    Math.floor(loadedRows)) : 0;
  const size = pageSize > 0 ? Math.floor(pageSize) : 50;
  return Math.max(1, Math.min(Math.ceil(capRows / size),
    Math.ceil(n / size)));
}
// i391 a capped read is exact ONLY below its cap: at/above the cap
// the figure is a floor, never a total a money decision may use.
export function cappedExact391(size: number, cap: number):
    { exact: boolean; truncated: boolean } {
  const exact = Number.isInteger(size) && Number.isInteger(cap)
    && cap > 0 && size >= 0 && size < cap;
  return { exact, truncated: !exact };
}
// i391 strike lifecycle: warn +1 (rules cap 99), mistake-correction
// -1 never below 0; anything else is refused, never clamped silently.
export function strikeChange391(current: unknown, delta: number):
    { ok: true; next: number } | { ok: false; error: string } {
  const cur = Number.isInteger(current) ? Number(current) : 0;
  if (delta !== 1 && delta !== -1)
    return { ok: false, error: "strike-delta-invalid391" };
  if (delta === 1 && cur >= 99)
    return { ok: false, error: "strike-cap391" };
  if (delta === -1 && cur <= 0)
    return { ok: false, error: "strike-none391" };
  return { ok: true, next: cur + delta };
}
// i391 payout-hold toggle was a blind stale-snapshot flip: two tabs
// could both "toggle" to the same state while both audits claimed a
// change. Compare-and-set against the state the owner actually saw.
export function holdPlan391(current: boolean, desired: boolean,
    expected: boolean): "apply" | "noop" | "conflict" {
  if (current !== expected) return "conflict";
  return current === desired ? "noop" : "apply";
}
// i391-pure-end
// i392-pure-start (accumulate R20: verify CAS expectation, deletion
// residual, announcement audience, triage missing-status, budget
// commitment parity, payout-run missing ids, proof-link host).
// Pure only — selftest extracts this block; no outside references.
export function verifyExpect392(verificationStatus: unknown,
    verified: unknown, expect: string): boolean {
  const v = String(verificationStatus ?? "").trim().toLowerCase()
    .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (expect === "pending")
    return ["pending", "appeal pending", "under review", "requested"]
      .includes(v) && verified !== true;
  if (expect === "unverified") return verified !== true;
  if (expect === "verified") return verified === true;
  return true; // no expectation stated: legacy callers unchanged
}
// i392 deletionRequest present but status missing/unknown (or a
// spelling the queue query never matches, e.g. "open"): the doc was
// unreachable in queue+count+triage. Residual = owner must see it;
// handled/requested spellings the queue already covers are not.
export function deletionResidual392(raw: unknown): boolean {
  const v = String(raw ?? "").trim().toLowerCase()
    .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (["requested", "pending"].includes(v)) return false;
  if (["handled", "done", "closed", "completed"].includes(v))
    return false;
  return true; // missing, empty, "open"/"new", anything unknown
}
// i392 missing-status count = total - docs carrying a non-null
// status; either count failing stays unknown (null), never a fake 0.
export function missingStatus392(total: number | null,
    withStatus: number | null): number | null {
  if (total === null || withStatus === null
      || !Number.isInteger(total) || !Number.isInteger(withStatus)
      || withStatus > total) return null;
  return total - withStatus;
}
// i392 announcement audience line: exact counts where countable.
// "all" includes guests (uncountable, said so); promoters = signed-in
// accounts (users docs); verified = creators.verified. Null = the
// count failed, shown unknown — never the loaded-page size.
export function announcementAudience392(target: string,
    a: { users: number | null; verified: number | null } | null): string {
  if (target === "verified")
    return a && a.verified !== null
      ? `${a.verified} verified promoter(s) / ${a.verified} verified`
      : "verified promoters (count unknown / সংখ্যা জানা নেই)";
  if (target === "promoters")
    return a && a.users !== null
      ? `${a.users} signed-in account(s) / ${a.users} signed-in`
      : "signed-in accounts (count unknown / সংখ্যা জানা নেই)";
  return "everyone incl. guests / সবাই (guest সহ)";
}
// i392 ONE budget-commitment formula for the edit confirm AND the
// tx sentinel (was: confirm showed budget/cap only, tx enforced
// caps+future-cap+approved the owner never saw). Orders are raw
// docs or mapped rows; cents mirror centsOf250 exactly.
export function budgetCommitments392(
    orders: { status?: unknown; capCents309?: unknown;
      amountCents?: unknown; amount?: unknown;
      proofApprovedAt308?: unknown }[],
    newBudgetCents: number, slots: number, selected: number):
    { capsCents: number; approvedCents: number; futureCapCents: number;
      totalCents: number; headroomCents: number; ok: boolean } {
  let capsCents = 0, approvedCents = 0;
  for (const od of orders) {
    const st = String(od.status || "").trim().toLowerCase()
      .replace(/[_-]+/g, " ").replace(/\s+/g, " ");
    if (["cancelled", "canceled", "rejected", "declined",
      "expired", "withdrawn"].includes(st)) continue;
    const cents = Number.isInteger(od.amountCents)
      ? Math.max(0, Number(od.amountCents))
      : Math.round(Math.max(0, Number.isFinite(Number(od.amount))
        ? Number(od.amount) : 0) * 100);
    capsCents += Math.max(
      Number.isInteger(od.capCents309) ? Number(od.capCents309) : 0,
      cents);
    if (od.proofApprovedAt308
        || ["approved", "pending payment", "payment pending",
          "completed", "complete", "paid", "payment sent",
          "payout sent", "paid out", "disbursed", "transferred",
          "settled", "released"].includes(st)) approvedCents += cents; // i402r12 paid synonyms = committed money
  }
  const futureCapCents = Math.floor(newBudgetCents
      / Math.max(1, slots)) * Math.max(0, slots - selected);
  const totalCents = capsCents + futureCapCents;
  return { capsCents, approvedCents, futureCapCents, totalCents,
    headroomCents: newBudgetCents - totalCents,
    ok: newBudgetCents >= approvedCents
      && totalCents <= newBudgetCents }; // i398 no +slots over-budget allowance
}
// i392 payout-run snapshot ids absent from the loaded queue (paid
// rows fall out of the preserved refresh pages): fetch exactly
// these by id so progress never strands at "unknown".
export function runMissingIds392(ids: string[],
    loadedIds: string[]): string[] {
  const loaded = new Set(loadedIds);
  return [...new Set(ids.filter(Boolean))].filter((id) => !loaded.has(id));
}
// i392 proof/social link destination truth for the admin tap: host
// shown before opening; http, embedded credentials and private /
// loopback hosts are warned, never silently trusted. Parsing only.
export function linkHost392(raw: unknown):
    { host: string; warn: "" | "http" | "credentials" | "private"
      | "invalid" } {
  const v = typeof raw === "string" ? raw.trim() : "";
  let u: URL;
  try { u = new URL(v); } catch { return { host: "", warn: "invalid" }; }
  if (u.protocol !== "https:" && u.protocol !== "http:")
    return { host: "", warn: "invalid" };
  const host = u.hostname.toLowerCase();
  if (u.username || u.password) return { host, warn: "credentials" };
  const priv = host === "localhost" || host.endsWith(".local")
    || /^127\./.test(host) || /^10\./.test(host)
    || /^192\.168\./.test(host) || /^169\.254\./.test(host)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || host === "::1"
    || host.startsWith("[::1") || /^0\./.test(host);
  if (priv) return { host, warn: "private" };
  if (u.protocol === "http:") return { host, warn: "http" };
  return { host, warn: "" };
}
// i392-pure-end
// i341 (1.6) recount case: separate from dispute, never freezes money.
// Stored on order (admin-write path); graduated fake-view outcome label.
export const RECOUNT_OUTCOMES341 = ["recount-ok", "views-adjusted", "fake-views-warning", "fake-views-strike"] as const;
export async function setRecount341(orderId: string, status: string, note: string,
    newAmountCents386?: number, overrideReason402r13?: string,
    newCountedViews402r19?: number) { // i386 views-adjusted moves real money; i402r13 upward override; i402r19 counted-views typo correction
  // i402r19 corrected counted views: whole number >= 0, only with
  // views-adjusted (a label outcome never rewrites the views truth).
  if (newCountedViews402r19 !== undefined
      && (!Number.isInteger(newCountedViews402r19)
        || newCountedViews402r19 < 0 || status !== "views-adjusted"))
    throw new Error("recount-views-invalid402r19");
  if (!["open", ...RECOUNT_OUTCOMES341].includes(status)) throw new Error("recount-status-invalid341");
  // i385 an outcome (incl. fake-views strike) needs a recorded
  // reason; reopening must not erase the previous outcome.
  if (status !== "open" && cutSafe384(note, 500).trim().length < 3)
    throw new Error("recount-note-required385");
  // i386 views-adjusted without an amount was the old label-only
  // trap: refuse it so a stale tab can never record a fake fix.
  if (status === "views-adjusted"
      && !Number.isInteger(newAmountCents386))
    throw new Error("recount-amount-required386");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp, collection, query,
    where, limit } = await import("firebase/firestore");
  let creator386 = "";
  await timeout(runTransaction(db, async (tx) => {
    const ref385 = doc(db, "orders", orderId);
    const snap385 = await tx.get(ref385);
    if (!snap385.exists()) throw new Error("recount-order-missing385");
    const d386 = snap385.data();
    // i402r18 views-adjusted moves money: not under a live cancel
    // request (approve/revision/dispute parity; label outcomes
    // stay allowed, they move no money).
    if (status === "views-adjusted"
        && String(d386.cancelRequestStatus || "") === "requested")
      throw new Error("cancel-pending402r15");
    // i402r19 label outcomes need a KNOWN order state: a fake-views
    // strike / recount-ok recorded on an unknown/missing-status order
    // looked decided while money state was unrecoverable — restore
    // the status first. Paid/closed orders may still carry the label
    // (that is when fake views are usually proven); it moves no money
    // and applies no strike/hold by itself (page confirm says so).
    if (status !== "views-adjusted" && status !== "open"
        && orderMoneyState311(String(d386.status || "")) === "unknown")
      throw new Error("recount-status-unknown402r19");
    const prev385 = d386.recount341 as
      Record<string, unknown> | undefined;
    const history385 = Array.isArray(d386.recountHistory385)
      ? d386.recountHistory385 as unknown[] : [];
    const entry385: Record<string, unknown> = { status,
      note: cutSafe384(note, 500),
      at: new Date().toISOString(),
      prevStatus: String(prev385?.status || "") };
    const patch386: Record<string, unknown> = {};
    if (status === "views-adjusted") {
      creator386 = String(d386.creatorUid || "");
      if (!creator386) throw new Error("recount-payout-open386");
      const txGet386 = tx.get as unknown as (q: unknown) =>
        Promise<{ docs: { id: string;
          data: () => Record<string, unknown> }[]; size: number }>;
      const [oSnap386, pSnap386] = await Promise.all([
        txGet386(query(collection(db, "orders"),
          where("creatorUid", "==", creator386), limit(1000))),
        txGet386(query(collection(db, "payoutRequests"),
          where("ownerUid", "==", creator386), limit(1000)))]);
      if (oSnap386.size >= 1000 || pSnap386.size >= 1000)
        throw new Error("payout-integrity-unverifiable324");
      const integ386 = payoutIntegrity324({
        orders: oSnap386.docs.map((x) => x.data()),
        payouts: pSnap386.docs.map((x) => x.data()) });
      const prevViews402r19 = typeof d386.countedViews === "number"
        ? d386.countedViews : 0;
      const effViews402r19 = newCountedViews402r19 !== undefined
        ? newCountedViews402r19 : prevViews402r19;
      const plan386 = recountAdjustPlan386({
        status: String(d386.status || ""),
        oldCents: centsOf250(d386),
        newCents: Number(newAmountCents386),
        paidCents311: Number.isInteger(d386.paidCents311)
          ? Number(d386.paidCents311) : 0,
        countedViews: effViews402r19, // i402r19 corrected views gate the amount
        viewsChanged402r19: effViews402r19 !== prevViews402r19,
        capCents: Number.isInteger(d386.capCents309)
          ? Number(d386.capCents309) : 0,
        openRemainingCents: openPayoutRemaining376(
          pSnap386.docs.map((x) => x.data())),
        grossCents: integ386.recomputedGrossCents,
        heldCents: integ386.heldCents });
      if (!plan386.ok) throw new Error(plan386.error);
      // i402r19 lowering counted views while RAISING the amount is
      // never a typo fix — refuse (rules mirror this exact shape).
      if (effViews402r19 < prevViews402r19
          && Number(newAmountCents386) > centsOf250(d386))
        throw new Error("recount-views-down-amount-up402r19");
      // i402r13 UPWARD adjustment is new money: it needs a
      // canonical proof link + own registry presence + amount
      // within countedViews x rate, or a typed override reason
      // (legacy missing link/registry, bonus above rate). The
      // registry-presence half is checked after the registry
      // read below; downward adjustments are unchanged.
      const upward402r13 = Number(newAmountCents386) > centsOf250(d386);
      const override402r13 = cutSafe384(
        String(overrideReason402r13 || "").trim(), 500);
      if (upward402r13 && override402r13.length < 3) {
        // i402r14 orders store ratePerMillionCents239, NOT decimal
        // ratePerMillion — the old read was always 0 on real orders
        // and the views×rate gate never fired (bypass to cap).
        const gate402r14 = amountRateGate402r14({
          views: effViews402r19, // i402r19
          amountCents: Number(newAmountCents386),
          rateCents: rateCentsOfOrder402r14(d386) });
        if (!proofCanonicalOf377(d386)
            || !proofFingerprintOf378(d386)
            || !gate402r14.ok)
          throw new Error("recount-upward-override-required402r13");
      }
      // i402r22 ONE proof/views rule: correcting counted views
      // re-decides the money truth, so the FINAL amount must fit
      // corrected views x rate (or typed override) — before, views
      // 10M->1M with amount unchanged/down-a-little kept money far
      // above views x rate with no override, while approve and
      // dispute release both gate exactly that state.
      if (effViews402r19 !== prevViews402r19
          && override402r13.length < 3
          && !amountRateGate402r14({ views: effViews402r19,
            amountCents: Number(newAmountCents386),
            rateCents: rateCentsOfOrder402r14(d386) }).ok)
        throw new Error("recount-upward-override-required402r13");
      // i402r26 downward recount staying ABOVE views x rate saved
      // ungated (rate gate fired only on amount-up or views-changed):
      // the FINAL amount is always checked against the cap-aware
      // formula, downward included. Below-formula downward stays a
      // deliberate penalty correction, no override needed.
      const cap402r26 = Number.isInteger(d386.capCents309)
        && Number(d386.capCents309) > 0 ? Number(d386.capCents309) : 0;
      const formula402r26 = cap402r26 > 0
        ? Math.min(suggestedAmountCents402r14(effViews402r19,
            rateCentsOfOrder402r14(d386)), cap402r26)
        : suggestedAmountCents402r14(effViews402r19,
            rateCentsOfOrder402r14(d386));
      if (!upward402r13 && effViews402r19 === prevViews402r19
          && Number(newAmountCents386) > formula402r26 + 1
          && override402r13.length < 3)
        throw new Error(`recount-above-rate402r26|${Number(newAmountCents386)}|${formula402r26}|${rateCentsOfOrder402r14(d386)}|${effViews402r19}`);
      if (override402r13.length >= 3)
        entry385.override402r13 = override402r13; // audited in history (i402r26 downward too)
      entry385.prevAmountCents386 = centsOf250(d386);
      entry385.newAmountCents386 = Number(newAmountCents386);
      patch386.amountCents = Number(newAmountCents386);
      if (effViews402r19 !== prevViews402r19) { // i402r19 in-tx views truth
        entry385.prevViews402r19 = prevViews402r19;
        entry385.newViews402r19 = effViews402r19;
        patch386.countedViews = effViews402r19;
        // i402r26 recount views correction appends the view ledger
        // in the same tx (was: countedViews moved, ledger did not —
        // the dated views history silently disagreed). Admin rules
        // guard only countedViews/amountCents, no rules change.
        patch386.viewLedger308 = [...(Array.isArray(d386.viewLedger308)
          ? d386.viewLedger308 : []),
          { date: viewLedgerDate402r59(), // i402r59 Dhaka day, not UTC
            views: effViews402r19, note: "" }].slice(-50);
      }
      // i402r36 recount keeps per-link truth: corrected total is
      // redistributed proportionally (remainder to the largest
      // link) so sum(per-link) == countedViews always; before, the
      // per-link sum silently disagreed and the next approve was
      // blocked by views-decreased or re-paid stale views.
      const recountLinks402r36 = proofLinksOf402(d386);
      if (effViews402r19 !== prevViews402r19
          && recountLinks402r36.length) {
        const oldSum402r36 = recountLinks402r36
          .reduce((a, l) => a + l.countedViews, 0);
        const scaled402r36 = recountLinks402r36.map((l, i) => ({
          ...l, countedViews: oldSum402r36 > 0
            ? Math.floor(l.countedViews * effViews402r19 / oldSum402r36)
            : (i === 0 ? effViews402r19 : 0) }));
        const drift402r36 = effViews402r19
          - scaled402r36.reduce((a, l) => a + l.countedViews, 0);
        if (drift402r36 && scaled402r36.length) {
          const big402r36 = scaled402r36.reduce((bi, l, i) =>
            l.countedViews > scaled402r36[bi].countedViews ? i : bi, 0);
          scaled402r36[big402r36] = { ...scaled402r36[big402r36],
            countedViews: Math.max(0,
              scaled402r36[big402r36].countedViews + drift402r36) };
        }
        patch386.proofLinks = scaled402r36;
        recountLinks402r36.forEach((l, i) => {
          l.countedViews = scaled402r36[i].countedViews; });
      }
      // i387 registry amountCents must move with the recount in the
      // SAME tx (reads before writes): a stale registry amount is
      // what the next duplicate-proof block quotes to the owner.
      // i402r36 every link's registry entry moves, not only primary.
      let regAction387 = "none";
      const regTargets402r36 = recountLinks402r36.length
        ? recountLinks402r36.map((l) => ({
            canonical: canonicalProofUrl338(l.url),
            fingerprint: proofFingerprint378(l.url),
            views: l.countedViews }))
        : [{ canonical: proofCanonicalOf377(d386),
            fingerprint: proofFingerprintOf378(d386),
            views: effViews402r19 }];
      const regActions402r36: string[] = [];
      // i402r36 ALL registry reads before ANY write (Firestore tx)
      const regSnaps402r36 = await Promise.all(regTargets402r36.map(
        (t402r36) => t402r36.fingerprint
          ? readProofRegistry377(tx as never, db, doc as never,
              t402r36.canonical, t402r36.fingerprint)
          : Promise.resolve(null)));
      for (const [ti402r36, target402r36] of regTargets402r36.entries()) {
        const fp387 = target402r36.fingerprint;
        const can387 = target402r36.canonical;
        if (!fp387) { regActions402r36.push("none"); continue; }
        const snaps387 = regSnaps402r36[ti402r36]!;
        const pr2_387 = snaps387.snap?.exists() ? snaps387.snap.data() : null;
        const leg387 = snaps387.legacySnap?.exists()
          ? snaps387.legacySnap.data() : null;
        const decision387 = registryRecount387({ orderId,
          pr2: pr2_387 ? { orderId: String(pr2_387.orderId || ""),
            overrideOrderIds: (Array.isArray(pr2_387.overrides377)
              ? pr2_387.overrides377 : [])
              .filter((x) => x && typeof x === "object")
              .map((x) => String((x as Record<string, unknown>).orderId || "")) }
            : null,
          legacy: leg387 ? { orderId: String(leg387.orderId || "") } : null });
        let action402r36: string = decision387;
        const newCents387 = Number(newAmountCents386);
        const views387 = target402r36.views; // i402r36 per-link views
        if (decision387 === "update-pr2")
          tx.update(doc(db, "proofRegistry377", proofRegistryId378(fp387)),
            { amountCents: newCents387, views377: views387,
              updatedAt: serverTimestamp() });
        else if (decision387 === "migrate-legacy") {
          tx.set(doc(db, "proofRegistry377", proofRegistryId378(fp387)), {
            canonical377: can387.slice(0, 500),
            fingerprint378: fp387.slice(0, 600), orderId,
            creatorUid: creator386.slice(0, 128),
            campaignId: String(d386.campaignId || "").slice(0, 200),
            amountCents: newCents387, views377: views387,
            overrides377: [], createdAt: serverTimestamp(),
            updatedAt: serverTimestamp() });
          tx.update(doc(db, "proofRegistry377", proofRegistryId377(can387)),
            { amountCents: newCents387, views377: views387,
              updatedAt: serverTimestamp() });
        } else if (decision387 === "update-legacy")
          tx.update(doc(db, "proofRegistry377", proofRegistryId377(can387)),
            { amountCents: newCents387, views377: views387,
              updatedAt: serverTimestamp() });
        else if (decision387 === "append-override" && pr2_387) {
          const prev387 = Array.isArray(pr2_387.overrides377)
            ? pr2_387.overrides377 : [];
          if (prev387.length < 20) // rules cap; full = documented stale
            tx.update(doc(db, "proofRegistry377",
              proofRegistryId378(fp387)),
              { overrides377: [...prev387, { orderId,
                  amountCents: newCents387, reason: "recount387",
                  at: new Date().toISOString() }],
                updatedAt: serverTimestamp() });
          else action402r36 = "append-override-full387";
        }
        // foreign-claim / none: another order's claim is never
        // rewritten; recorded in history for the owner to see.
        regActions402r36.push(action402r36);
      }
      regAction387 = regActions402r36.join("+") || "none";
      entry385.registry387 = regAction387;
      // i402r13 registry presence: upward without THIS order's
      // registry claim (none/foreign) needs the typed override.
      // Throwing here aborts the whole tx — no registry/order
      // write above commits.
      if (upward402r13 && override402r13.length < 3
          && !regAction387.split("+").some((a402r36) =>
            ["update-pr2", "migrate-legacy", "update-legacy",
              "append-override"].includes(a402r36))) // i402r36 joined
        throw new Error("recount-upward-override-required402r13");
    }
    tx.update(ref385, { ...patch386,
      recount341: { status: entry385.status,
        note: entry385.note, at: entry385.at },
      recountHistory385: [...history385.slice(-19), entry385],
      updatedAt: serverTimestamp() });
  }), 8000);
  if (status === "views-adjusted" && creator386) {
    // i386 gross moved: re-anchor ledger + reservation counter, or
    // the next payout create/mark-paid sees a stale anchor.
    try { await syncPayoutLedger353(creator386); }
    catch { throw new Error("ledger-sync-failed362"); }
  }
}
export const mapReceipts322 = (v: unknown): PayoutReceipt322[] =>
  (Array.isArray(v) ? v : []).filter((r): r is Record<string, unknown> => !!r && typeof r === "object")
    .map((r) => ({ trxId: String(r.trxId || ""), paidAt: String(r.paidAt || ""),
      bdtPaisa: Number.isInteger(r.bdtPaisa) ? Number(r.bdtPaisa) : 0,
      fxRate: Number.isFinite(Number(r.fxRate)) ? Number(r.fxRate) : 0,
      method: String(r.method || ""), usdCents: Number.isInteger(r.usdCents) ? Number(r.usdCents) : 0,
      nameMatch: r.nameMatch === true, accountLast3: String(r.accountLast3 || "") }))
    .filter((r) => r.trxId && r.usdCents > 0);
// i324-pure-start (0.1 integrity + 0.2 proof freeze + 0.5 wallet cooling
// + 2.3 owner-only admin + kill switch; selftest extracts this block).
// Client-declared gross is DEAD: gross/held/available are always
// recomputed from the promoter's own orders + payout docs. A declared
// snapshot above the recomputed gross, a reservation counter that does
// not equal recomputed held, or a remainder above recomputed available
// is a hard mismatch — Mark Paid blocks, NO override (owner default).
export const WALLET_COOLING_MS324 = 48 * 3600 * 1000; // i324 (0.5) 48h
export type KillSwitch324 = { applies: boolean; withdraws: boolean; payouts: boolean };
export const normaliseKillSwitch324 = (v: unknown): KillSwitch324 => {
  const d = (v && typeof v === "object") ? v as Record<string, unknown> : {};
  return { applies: d.applies === true, withdraws: d.withdraws === true, payouts: d.payouts === true };
};
// i402 fail-closed money legs: missing doc/flag or malformed value
// pauses withdraws+payouts (only explicit false opens). Applies
// stays tolerant (only explicit true pauses) so a missing doc can
// never silently stop applications.
export const killPaused402 = (v: unknown, key: keyof KillSwitch324): boolean => {
  const d = (v && typeof v === "object") ? v as Record<string, unknown> : null;
  if (key === "applies") return d?.applies === true;
  return !d || d[key] !== false;
};
// i324 (2.3) sole admin identity: verified owner Gmail ONLY. A
// Firestore role="admin" field grants nothing anywhere any more.
export const isOwnerAdmin324 = (email: unknown, verified: unknown): boolean =>
  verified === true && String(email || "").trim().toLowerCase() === "mdmahuu811@gmail.com";
export function walletCooling324(input: { changedAtMs?: number | null; firstAtMs?: number | null;
  changeCount?: number | null; nowMs: number }):
  { cooling: boolean; firstWallet: boolean; ageMs: number | null; remainingMs: number } {
  const changed = typeof input.changedAtMs === "number" && Number.isFinite(input.changedAtMs)
    ? input.changedAtMs : null;
  if (changed === null) return { cooling: false, firstWallet: false, ageMs: null, remainingMs: 0 };
  // First-ever wallet is exempt (owner default): change #1, or the
  // first stamp is the change stamp (legacy docs without a counter).
  const firstWallet = typeof input.changeCount === "number" && Number.isFinite(input.changeCount)
    ? input.changeCount <= 1
    : typeof input.firstAtMs === "number" && Number.isFinite(input.firstAtMs)
      && changed <= input.firstAtMs + 1000;
  const ageMs = Math.max(0, input.nowMs - changed); // future stamp = age 0, still cooling
  const cooling = !firstWallet && ageMs < WALLET_COOLING_MS324;
  return { cooling, firstWallet, ageMs, remainingMs: cooling ? WALLET_COOLING_MS324 - ageMs : 0 };
}
// i324 (0.2) proof freezes once money is decided: approved onward,
// dispute included (evidence). Revision-requested reopens it.
export function proofFrozen324(status: string): boolean {
  const v = String(status || "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  return ["approved", "proof approved", "pending payment", "payment pending", "paid", "paid out",
    "payment sent", "payout sent", "disbursed", "transferred", "settled", "released",
    "completed", "complete"].includes(v) || v.includes("disput");
}
export type ProofVersion324 = { link: string; screenshot: string; at: string; by: string; reason402r19?: string;
  prevViews402r27?: number; prevAmountCents402r27?: number; prevPaidCents402r27?: number }; // i402r19 reason; i402r27 P9 reset audit
export const mapProofVersions324 = (v: unknown): ProofVersion324[] =>
  (Array.isArray(v) ? v : []).filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .map((x) => ({ link: String(x.link || "").slice(0, 500), screenshot: String(x.screenshot || "").slice(0, 500),
      at: String(x.at || "").slice(0, 40), by: String(x.by || "").slice(0, 80),
      ...(typeof x.reason402r19 === "string" && x.reason402r19
        ? { reason402r19: x.reason402r19.slice(0, 500) } : {}),
      ...(Number.isInteger(x.prevViews402r27) ? { prevViews402r27: Number(x.prevViews402r27) } : {}),
      ...(Number.isInteger(x.prevAmountCents402r27) ? { prevAmountCents402r27: Number(x.prevAmountCents402r27) } : {}),
      ...(Number.isInteger(x.prevPaidCents402r27) ? { prevPaidCents402r27: Number(x.prevPaidCents402r27) } : {}) })) // i402r19+i402r27
    .filter((x) => x.link || x.screenshot).slice(-20); // i324 tolerant read, capped
export function appendProofVersion324(prev: unknown, v: ProofVersion324): ProofVersion324[] {
  const list = mapProofVersions324(prev);
  const clean: ProofVersion324 = { link: v.link.trim().slice(0, 500),
    screenshot: v.screenshot.trim().slice(0, 500), at: v.at.slice(0, 40), by: v.by.slice(0, 80),
    ...(v.reason402r19?.trim() ? { reason402r19: v.reason402r19.trim().slice(0, 500) } : {}),
    ...(Number.isInteger(v.prevViews402r27) ? { prevViews402r27: v.prevViews402r27 } : {}),
    ...(Number.isInteger(v.prevAmountCents402r27) ? { prevAmountCents402r27: v.prevAmountCents402r27 } : {}),
    ...(Number.isInteger(v.prevPaidCents402r27) ? { prevPaidCents402r27: v.prevPaidCents402r27 } : {}) }; // i402r19+i402r27
  if (!clean.link && !clean.screenshot) return list;
  const last = list[list.length - 1];
  if (last && last.link === clean.link && last.screenshot === clean.screenshot) return list; // resubmit same = no new version
  return [...list, clean].slice(-20);
}
// i324 wallet identity compare: any destination/holder change counts.
export function walletRecordChanged324(prev: Record<string, string>, next: Record<string, string>): boolean {
  const keys = new Set([...Object.keys(prev), ...Object.keys(next)]);
  for (const k of keys) if ((prev[k] || "") !== (next[k] || "")) return true;
  return false;
}
export type PayoutIntegrity324 = { declaredGrossCents: number | null; recomputedGrossCents: number;
  heldCents: number; availableCents: number; counterCents: number | null;
  counterDriftCents: number | null; mismatch: boolean; reasons: string[] };
export function payoutIntegrity324(input: { declaredGrossCents?: unknown; counterCents?: unknown;
  orders: { status?: unknown; amountCents?: unknown; amount?: unknown }[];
  payouts: { status?: unknown; amountCents?: unknown; amount?: unknown; paidCents322?: unknown }[];
  thisRemainingCents?: number }): PayoutIntegrity324 {
  // i402r12 admin gross list = orderMoneyState311 "available" PLUS
  // paid synonyms (paid out/disbursed/transferred/settled/released):
  // a legacy order already paid under a synonym spelling is real
  // gross; excluding it understated gross and could hard-block a
  // legitimate payout as declared-gross mismatch. orderMoneyState311
  // itself (Earnings/Wallet display) is unchanged — owner call.
  const availStatus324 = ["completed", "complete", "pending payment", "payment pending",
    "paid", "payment sent", "payout sent",
    "paid out", "disbursed", "transferred", "settled", "released"];
  const recomputedGrossCents = input.orders
    .filter((o) => availStatus324.includes(String(o.status || "").trim().toLowerCase()
      .replace(/[_-]+/g, " ").replace(/\s+/g, " ")))
    .reduce((s, o) => s + centsOf250(o as never), 0);
  const heldCents = input.payouts.reduce((s, p) => s + payoutHeldCents322(p as never), 0);
  const thisRemaining = Number.isInteger(input.thisRemainingCents)
    ? Math.max(0, Number(input.thisRemainingCents)) : 0;
  const availableCents = Math.max(0, recomputedGrossCents - heldCents + thisRemaining);
  const declaredGrossCents = Number.isInteger(input.declaredGrossCents)
    ? Math.max(0, Number(input.declaredGrossCents)) : null;
  const counterCents = Number.isInteger(input.counterCents)
    ? Math.max(0, Number(input.counterCents)) : null;
  const reasons: string[] = [];
  if (declaredGrossCents !== null && declaredGrossCents > recomputedGrossCents)
    reasons.push("declared-gross324"); // snapshot claims more gross than orders prove
  if (counterCents !== null && counterCents !== heldCents)
    reasons.push("counter-drift324"); // reservation counter inflated/deflated vs payout docs
  if (thisRemaining > availableCents) reasons.push("remaining-exceeds-available324");
  return { declaredGrossCents, recomputedGrossCents, heldCents, availableCents, counterCents,
    counterDriftCents: counterCents === null ? null : counterCents - heldCents,
    mismatch: reasons.length > 0, reasons };
}
// i324-pure-end
// i329-pure-start (0.9 ordered paginated queues + read budget, 0.10
// money-UX safety; selftest extracts this block). Pure only: badge
// truth, webview detect, URL tab/item parse, page merge, read model.
export const ADMIN_PAGE_SIZE329 = 50; // i329 (0.9) 50/page, cursor
// i329 (0.10) status colour truth: exact tokens, never substring traps
// ("unpaid" is NOT paid-green, dispute is NOT grey, failed/suspended
// are red). Icon + text always together (colour-blind safe).
export type AdminBadge329 = { cls: "green" | "amber" | "red" | "blue" | "gray"; icon: string };
export function adminStatusBadge329(status: string): AdminBadge329 {
  const v = String(status || "").trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
  if (v.includes("disput")) return { cls: "red", icon: "⚖️" };
  if (["failed", "failure", "suspended", "rejected", "declined", "cancelled", "canceled",
       "expired", "withdrawn", "returned", "refunded", "blocked"].includes(v))
    return { cls: "red", icon: "⛔" };
  if (["paid", "payment sent", "payout sent", "approved", "proof approved", "verified",
       "selected", "completed", "complete", "live", "funded", "public", "resolved promoter",
       "action taken", "answered"].includes(v)) return { cls: "green", icon: "✔" };
  if (["proof submitted", "submitted", "under review", "review", "shortlisted"].includes(v))
    return { cls: "blue", icon: "🔎" };
  if (["unpaid", "pending payment", "payment pending", "pending", "pending review",
       "appeal pending", "requested", "processing", "scheduled", "in progress", "applied",
       "open", "revision requested", "revision", "not funded", "appeal"].includes(v))
    return { cls: "amber", icon: "⏳" };
  if (["draft", "paused", "closed", "hidden", "dismissed", "resolved closed"].includes(v))
    return { cls: "gray", icon: "🗄" };
  return { cls: "gray", icon: "•" };
}
// i329 (0.10) in-app webviews (Facebook/Instagram/Line/TikTok/Android
// WebView) break Google sign-in + downloads: banner says open in Chrome.
export function isWebviewUa329(ua: string): boolean {
  const s = String(ua || "");
  return /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|TikTok|musical_ly|Snapchat|Twitter|; wv\)|WebView/i.test(s);
}
// i329 (0.10) ?tab=&item= deep link parse: unknown tab falls back to
// overview, item is a bounded doc-id-ish token only.
export function adminUrlState329(search: string, tabs: readonly string[]):
  { tab: string; item: string } {
  const p = new URLSearchParams(String(search || "").replace(/^\?/, ""));
  const tab = p.get("tab") || "";
  const item = (p.get("item") || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 140);
  return { tab: tabs.includes(tab) ? tab : "overview", item };
}
// i329 (0.9) append a page without duplicates (status can change
// between pages; the same doc must never render twice / double-pay UI).
export function mergeAdminPage329<T>(existing: T[], next: T[], key: (x: T) => string): T[] {
  const seen = new Set(existing.map(key));
  return [...existing, ...next.filter((x) => !seen.has(key(x)))];
}
// i329 (0.9) read-budget model: worst-case document reads for one
// refresh of a tab (page = 50; hasMore from the count query, no probe
// doc; supporting lookups capped, counts = 1 aggregation read each).
// Target: every tab ≤150,
// overview (counts only) ≤30. Today before i329: ~2,618 (all queues).
export const ADMIN_READ_MODEL329: Record<string, number> = {
  overview: 15 + 3 + 1 + 1 + 6, // counts + health + announcement + kill + i334 liability aggregates
  payouts: 50 + 30 + 50 + 2, // +1 count query per queue // page + promoter lookups (cap) + orders page for integrity display
  orders: 50 + 50 + 20 + 1, // page + adminNotes for page + campaign lookups (cap)
  applications: 50 + 30 + 20 + 1, // page + promoter lookups + campaign lookups (caps)
  campaigns: 50 + 50 + 2, // page + applications page; i334 funding lookup reads only records that exist
  promoters: 50 + 50 + 50, // verification + promoters + users merge; totals from counts, no extra count query
  support: 50 + 50 + 2, // tickets page + contact page
  more: 50 + 50 + 2, // disputes + reports first; reviews/audit/deletions lazy on open
};
export const ADMIN_READ_BUDGET329 = 150;
// i329-pure-end
// i334-pure-start (Phase 1.1 liability board + brand money record;
// selftest extracts this block). Pure only: funded truth derived from
// the recorded brand money vs budget (never the bare boolean alone),
// record validation, and liability sums with NO double counting:
// reserved (payout requested, unpaid remainder) is a slice of the
// available gross, so available-unrequested = gross - reserved.
export type FundingInstalment377 = { amountCents: number; receivedDate: string;
  method: string; reference: string }; // i377 one brand-money instalment (delta; negative = correction/clear)
export type FundedRecord334 = { amountCents: number; receivedDate: string;
  method: string; reference: string; instalments377?: FundingInstalment377[] };
export type FundedState334 = "unfunded" | "partial" | "funded" | "legacy" | "unknown";
export function fundedTruth334(input: { budgetCents?: unknown; fundedFlag?: unknown;
  record?: FundedRecord334 | null; recordKnown?: boolean }):
  { state: FundedState334; recordedCents: number; budgetCents: number;
    shortfallCents: number; pct: number | null } {
  const budgetCents = Number.isInteger(input.budgetCents)
    ? Math.max(0, Number(input.budgetCents)) : 0;
  if (input.recordKnown === false) // funding doc unreadable (rules pending)
    return { state: "unknown", recordedCents: 0, budgetCents,
      shortfallCents: budgetCents, pct: null };
  const recordedCents = input.record && Number.isInteger(input.record.amountCents)
    ? Math.max(0, input.record.amountCents) : 0;
  if (recordedCents > 0) {
    const state: FundedState334 = budgetCents > 0 && recordedCents < budgetCents
      ? "partial" : "funded";
    return { state, recordedCents, budgetCents,
      shortfallCents: Math.max(0, budgetCents - recordedCents),
      pct: budgetCents > 0 ? Math.min(999, Math.round(recordedCents * 1000 / budgetCents) / 10) : null };
  }
  // No money record: a bare legacy funded=true is labelled legacy,
  // never presented as recorded brand money.
  return { state: input.fundedFlag === true ? "legacy" : "unfunded",
    recordedCents: 0, budgetCents, shortfallCents: budgetCents,
    pct: budgetCents > 0 ? 0 : null };
}
// Record validation (client mirror of firestore.rules campaignFunding).
// amount 0 + all-empty = clear the record. amount > 0 needs a real
// received date (not future, Asia/Dhaka today passed in) + method.
export function validateFundedRecord334(r: { amountCents: number;
  receivedDate: string; method: string; reference: string }, todayDhaka: string): string[] {
  const errs: string[] = [];
  const date = String(r.receivedDate || "").slice(0, 10);
  const method = String(r.method || "").trim(), reference = String(r.reference || "").trim();
  if (!Number.isInteger(r.amountCents) || r.amountCents < 0 || r.amountCents > 1000000000)
    errs.push("funded-amount334");
  if (r.amountCents === 0 && (date || method || reference)) errs.push("funded-amount334");
  if (r.amountCents > 0) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)
        || new Date(date + "T00:00:00Z").toISOString().slice(0, 10) !== date
        || date > todayDhaka) errs.push("funded-date334");
    if (method.length < 2) errs.push("funded-method334");
  }
  if (method.length > 60) errs.push("funded-method334");
  if (reference.length > 120) errs.push("funded-reference334");
  return [...new Set(errs)];
}
// i402r28 R23 duplicate funding reference: the same Binance/bKash
// TxID pasted into two campaigns recorded the same brand money
// twice and the coverage board lied green — nothing scanned other
// campaigns. Reference identity is alphanumeric-uppercase (spaces,
// hyphens, case never make a second receipt). A reference CLAIMS
// money on a campaign only while its instalments net positive, so
// clearing/moving a record (net $0) frees the TxID legitimately.
export const fundingRefNorm402r28 = (ref: unknown): string =>
  String(ref || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export function fundingRefNet402r28(
  instalments: { amountCents: number; reference: string }[],
  refNorm402r28: string): number {
  if (!refNorm402r28) return 0;
  return instalments.reduce((sum402r28, x402r28) =>
    fundingRefNorm402r28(x402r28.reference) === refNorm402r28
      ? sum402r28 + (Number.isInteger(x402r28.amountCents)
          ? x402r28.amountCents : 0) : sum402r28, 0);
}
export function fundingRefDup402r28(
  docs402r28: { campaignId: string;
    instalments: { amountCents: number; reference: string }[] }[],
  ownCampaignId402r28: string, reference402r28: string):
  { campaignId: string; netCents: number } | null {
  const norm402r28 = fundingRefNorm402r28(reference402r28);
  if (norm402r28.length < 4) return null; // too short to be a TxID
  for (const d402r28 of docs402r28) {
    if (d402r28.campaignId === ownCampaignId402r28) continue;
    const net402r28 = fundingRefNet402r28(d402r28.instalments, norm402r28);
    if (net402r28 > 0)
      return { campaignId: d402r28.campaignId, netCents: net402r28 };
  }
  return null;
}
// i402r28 R23 reference required on traceable rails when NEW money
// is recorded (delta > 0): "$7,000, method: Binance, ref: —" was a
// valid funded record, unprovable months later. Corrections down
// and metadata notes keep the blank-reference path (form inherits
// method, not reference), so only the delta decides.
export function fundingRefRequired402r28(method: string,
  reference: string, deltaCents: number): boolean {
  return deltaCents > 0
    && /binance|bkash|nagad/i.test(String(method || ""))
    && fundingRefNorm402r28(reference).length < 4;
}
// i402r37 R23 funding reference registry: the r28 cross-campaign
// scan runs BEFORE the tx (web tx cannot query), so two tabs saving
// the same TxID into two campaigns in the same second both passed
// the scan and double-recorded one receipt (disjoint campaign docs,
// no tx contention). fundingRefRegistry402r37/{fr-sha256(refNorm)}
// is read+written in the SAME tx as the funding save: concurrent
// claims on one doc contend, the loser retries, sees the winner's
// claim and blocks. Key is the normalized reference ALONE, exactly
// mirroring r28 scan identity (method is a stored label only) -- a
// method-scoped key would reopen the race across method spellings
// ("Binance" vs "binance usdt") that the scan blocks. Claim mirrors
// net-positive semantics: netCents402r37 is the holder campaign's
// instalment net for the reference; correction/clear carrying the
// same reference drives it <= 0 and frees the TxID (takeover by the
// next campaign), never a delete (doc + rules deny delete, so a
// freed claim can never vanish and reopen double-record). Legacy
// funding with no claim stays blocked by the r28 scan (kept as the
// net), and any later save touching that reference backfills its
// claim in-tx -- so no seed button is needed: the scan covers every
// pre-registry record, the registry closes only the same-second
// race the scan cannot see. Corrections down are never trapped by
// another campaign's claim (correcting an old duplicate is the fix).
export const fundingRefRegistryId402r37 = (refNorm402r37: string): string =>
  `fr-${sha256Hex378("funding-ref402r37|" + refNorm402r37)}`;
export type FundingRefClaim402r37 = { campaignId: string;
  netCents: number; refNorm: string } | null;
export function fundingRefClaimPlan402r37(input402r37: {
  campaignId: string; appendedCents: number; netAfterCents: number;
  refNorm: string; claim: FundingRefClaim402r37 }):
  { action402r37: "create" | "update" | "takeover" | "none"
      | "block" | "collision"; netCents: number } {
  const { campaignId, appendedCents, netAfterCents, refNorm, claim }
    = input402r37;
  if (refNorm.length < 4)
    return { action402r37: "none", netCents: netAfterCents };
  if (!claim)
    return netAfterCents > 0
      ? { action402r37: "create", netCents: netAfterCents }
      : { action402r37: "none", netCents: netAfterCents };
  if (claim.refNorm !== refNorm) // hash collision: fail closed on add
    return appendedCents > 0
      ? { action402r37: "collision", netCents: claim.netCents }
      : { action402r37: "none", netCents: netAfterCents };
  if (claim.campaignId === campaignId)
    return claim.netCents === netAfterCents
      ? { action402r37: "none", netCents: netAfterCents }
      : { action402r37: "update", netCents: netAfterCents };
  if (claim.netCents > 0) // held elsewhere: add blocks, correction frees own
    return appendedCents > 0
      ? { action402r37: "block", netCents: claim.netCents }
      : { action402r37: "none", netCents: netAfterCents };
  return netAfterCents > 0 // freed claim: legitimate move takes over
    ? { action402r37: "takeover", netCents: netAfterCents }
    : { action402r37: "none", netCents: netAfterCents };
}
// i377 append-only funding instalments: the record total is the SUM of
// instalments377; top-level amountCents stays that sum so aggregates /
// liability / funded truth are unchanged. The admin form still edits
// the TOTAL; saving diffs against history and appends only the delta
// (positive = new money, negative = correction, clear = full reversal,
// metadata-only edit = zero-amount note). History is never rewritten:
// a legacy single-record doc synthesises instalment #1 from its fields
// on first save, so prior money is preserved, not overwritten.
export const FUNDING_INSTALMENTS_MAX377 = 50;
export function mapFundingInstalments377(raw: unknown,
  legacy?: { amountCents?: unknown; receivedDate?: unknown; method?: unknown;
    reference?: unknown } | null): FundingInstalment377[] {
  const list = (Array.isArray(raw) ? raw : [])
    .filter((x): x is Record<string, unknown> => !!x && typeof x === "object")
    .filter((x) => Number.isInteger(x.amountCents))
    .map((x) => ({ amountCents: Number(x.amountCents),
      receivedDate: String(x.receivedDate || "").slice(0, 10),
      method: String(x.method || "").slice(0, 60),
      reference: String(x.reference || "").slice(0, 120) }))
    .slice(0, FUNDING_INSTALMENTS_MAX377);
  if (!list.length && legacy && Number.isInteger(legacy.amountCents)
      && Number(legacy.amountCents) > 0)
    return [{ amountCents: Number(legacy.amountCents),
      receivedDate: String(legacy.receivedDate || "").slice(0, 10),
      method: String(legacy.method || "").slice(0, 60),
      reference: String(legacy.reference || "").slice(0, 120) }];
  return list;
}
export const fundingInstalmentsTotal377 = (list: FundingInstalment377[]): number =>
  list.reduce((sum, x) => sum + x.amountCents, 0);
export function planFundingSave377(existing: FundingInstalment377[],
  rec: FundedRecord334, today: string):
  { instalments: FundingInstalment377[]; totalCents: number;
    appended: FundingInstalment377 | null } {
  const existingTotal = fundingInstalmentsTotal377(existing);
  const delta = rec.amountCents - existingTotal;
  const last = existing[existing.length - 1];
  let appended: FundingInstalment377 | null = null;
  if (delta !== 0) {
    appended = { amountCents: delta,
      receivedDate: (rec.receivedDate || today).slice(0, 10),
      method: rec.method.trim().slice(0, 60)
        || (rec.amountCents === 0 ? "cleared" : "correction"),
      reference: rec.reference.trim().slice(0, 120) };
  } else if (rec.amountCents > 0 && last
      && (last.receivedDate !== rec.receivedDate.slice(0, 10)
        || last.method !== rec.method.trim().slice(0, 60)
        || last.reference !== rec.reference.trim().slice(0, 120))) {
    appended = { amountCents: 0, receivedDate: rec.receivedDate.slice(0, 10),
      method: rec.method.trim().slice(0, 60),
      reference: rec.reference.trim().slice(0, 120) }; // metadata note, $0
  }
  if (appended && existing.length >= FUNDING_INSTALMENTS_MAX377)
    throw new Error("funded-instalments-full377"); // history full: never truncate money history
  const instalments = appended ? [...existing, appended] : existing;
  return { instalments, totalCents: fundingInstalmentsTotal377(instalments), appended };
}
// i379 funding save guard (pure, page + selftest): every invalid
// combination is decided BEFORE the correction-reason prompt, and an
// add-instalment on a negative existing sum is blocked (the appended
// delta would silently exceed the typed instalment); Correct total
// is the only path out of a negative sum. Returns error code|null.
export function fundingSaveGuard379(input: { existingTotalCents: number;
  addCents: number; correctionCents: number | null;
  recordKnown: boolean; isEdit: boolean }): string | null {
  if (!Number.isFinite(input.addCents) || input.addCents < 0
      || (input.correctionCents !== null
        && (!Number.isFinite(input.correctionCents)
          || input.correctionCents < 0)))
    return "funded-add-negative378";
  if (input.addCents !== 0 && input.correctionCents !== null)
    return "funded-add-or-correction378";
  if (input.isEdit && !input.recordKnown)
    return "funded-record-unknown378";
  if (input.existingTotalCents < 0 && input.addCents !== 0)
    return "funded-negative-existing379";
  return null;
}
// i402 funding idempotency marker amount: the audit detail carries
// the attempted total (recorded total on markers written before the
// attempted field existed). Null = unreadable marker, fail closed —
// a retry must never silently succeed on an unverifiable amount.
export function fundingMarkerAmount398(detail: unknown): number | null {
  const text398 = String(detail || "");
  const m398 = /\battempted (-?\d+)c\b/.exec(text398)
    || /\brecorded (-?\d+)c\b/.exec(text398);
  return m398 ? Number(m398[1]) : null;
}
export type Liability334 = { availableCents: number; pendingCents: number;
  reservedCents: number; disputedCents: number | null; totalOwedCents: number;
  overReservedCents: number };
export function liability334(input: { availableGrossCents: number;
  pendingCents: number; reservedCents: number; disputedCents?: number | null }): Liability334 {
  // i371 NO clamp: negative remainder = corrupt/over-paid data, shown
  // as-is (money308 renders -$), never silently floored to $0.
  const gross = Math.round(input.availableGrossCents) || 0;
  const pendingCents = Math.round(input.pendingCents) || 0;
  const reservedCents = Math.round(input.reservedCents) || 0;
  const disputedCents = input.disputedCents === null || input.disputedCents === undefined
    ? null : Math.round(input.disputedCents) || 0; // i371 unknown stays null, never fake $0
  const availableCents = gross - reservedCents; // unrequested slice (negative = over-reserved)
  return { availableCents, pendingCents, reservedCents, disputedCents,
    // disputed is money at stake, NOT owed yet: excluded from the total.
    // i377 over-reserved: total owed = the FULL claim (max of gross /
    // reserved) + pending. available+pending+reserved collapsed to
    // gross+pending and understated owed by the over-reserved slice.
    totalOwedCents: Math.max(gross, reservedCents) + pendingCents,
    overReservedCents: Math.max(0, reservedCents - gross) }; // data inconsistency, shown not hidden
}
// Same sums from loaded admin docs (orders + payouts). Available =
// pending-payment/completed remainder (amount - paidCents311); pending
// = approved-not-available remainder; reserved = pending/unknown
// payout requests' unpaid remainder; paid/failed/excluded never owed.
export function liabilityFromDocs334(
  orders: { status?: unknown; amountCents?: unknown; amount?: unknown; paidCents311?: unknown }[],
  payouts: { status?: unknown; amountCents?: unknown; amount?: unknown; paidCents322?: unknown }[]):
  Liability334 & { counts: { available: number; pending: number; reserved: number; disputed: number } } {
  let gross = 0, pending = 0, disputed = 0;
  const counts = { available: 0, pending: 0, reserved: 0, disputed: 0 };
  // i385 aggregate parity: the board's aggregate sums are RAW field
  // sums (negative/corrupt cents included, i371 no clamp), so the
  // loaded fallback must do the same raw arithmetic — per-doc
  // clamping here made the two boards disagree exactly when data is
  // corrupt, hiding the corruption in the fallback. Legacy decimal
  // amount still converts via centsOf250 (aggregates exclude it;
  // the disclosure line says so). Disputed = the aggregate's exact
  // status set, not any status containing "disput".
  const rawCents385 = (v: unknown, d: { amountCents?: unknown; amount?: unknown }) =>
    Number.isInteger(v) ? Number(v) : centsOf250(d as never);
  for (const o of orders) {
    const st = orderMoneyState311(String(o.status || ""));
    const paid311 = Number.isInteger(o.paidCents311) ? Number(o.paidCents311) : 0;
    const rest = rawCents385(o.amountCents, o) - paid311; // i385 raw, no clamp
    if (orderMoneyState98(String(o.status || "")) === "available") { gross += rest; counts.available++; }
    else if (st === "pending") { pending += rest; counts.pending++; }
    else if (["dispute open", "disputed", "dispute"].includes(normStatus98(String(o.status || ""))))
      { disputed += rest; counts.disputed++; }
  }
  let reserved = 0;
  for (const p of payouts) {
    const st = payoutStatus98(String(p.status || ""));
    if (st === "pending" || st === "unknown") {
      const grossP385 = rawCents385(p.amountCents, p);
      const paidP385 = Number.isInteger(p.paidCents322)
        ? Number(p.paidCents322) : 0; // pending/unknown: no legacy paid
      reserved += grossP385 - paidP385; counts.reserved++; // i385 raw remainder
    }
  }
  return { ...liability334({ availableGrossCents: gross, pendingCents: pending,
    reservedCents: reserved, disputedCents: disputed }), counts };
}
// i334-pure-end
// i385-pure-start (legacy cents backfill planner; selftest extracts
// this block). Pure only: given raw docs, decide the ONLY patches
// that are safely derivable — a canonical cents field is filled
// from the legacy decimal/status/receipts the code already
// interprets today, never guessed. Anything ambiguous (unknown
// status, unknown allocation, corrupt/non-numeric money, receipts
// that do not reconcile) is counted and reported, never written.
// $0-derivable fields are counted but not written (no aggregate
// changes; writing them is pure churn/risk). Existing integer
// cents are never overwritten; a decimal that disagrees with the
// canonical cents is a reported mismatch, not a rewrite.
export type BackfillWrite385 = { col: string; id: string;
  patch: Record<string, number> };
export type BackfillReport385 = {
  scanned: Record<string, number>; writes: BackfillWrite385[];
  fieldCounts: Record<string, { n: number; cents: number }>;
  zeroSkip385: number; subCent385: number; mismatch385: number;
  corrupt385: number;
  unknownAlloc385: { n: number; cents: number };
  unknownStatus385: { n: number; cents: number };
  bdtKnownPaisa385: number;
  bdtUnknown385: { n: number; usdCents: number };
  fundingReport385: { n: number; cents: number };
  truncated385: string[] };
export const BACKFILL_COLS385 = ["campaigns", "orders",
  "payoutRequests", "campaignFunding"] as const;
export const BACKFILL_SCAN_CAP385 = 2000; // per collection, dry-run
export const BACKFILL_APPLY_CAP385 = 500; // docs per apply run
export function planLegacyBackfill385(
  docs385: { col: string; id: string; data: Record<string, unknown> }[],
  truncated385: string[] = []): BackfillReport385 {
  const rep: BackfillReport385 = { scanned: {}, writes: [],
    fieldCounts: {}, zeroSkip385: 0, subCent385: 0, mismatch385: 0,
    corrupt385: 0, unknownAlloc385: { n: 0, cents: 0 },
    unknownStatus385: { n: 0, cents: 0 }, bdtKnownPaisa385: 0,
    bdtUnknown385: { n: 0, usdCents: 0 },
    fundingReport385: { n: 0, cents: 0 }, truncated385 };
  const dec385 = (v: unknown): { cents: number; sub: boolean } | null =>
    typeof v === "number" && Number.isFinite(v) && v >= 0
      ? { cents: Math.round(v * 100),
          sub: Math.abs(v * 100 - Math.round(v * 100)) > 0.01 } : null;
  const badNum385 = (v: unknown) => v !== undefined && v !== null
    && !(typeof v === "number" && Number.isFinite(v) && v >= 0);
  // Fill `field` from legacy decimal `legacyField` (or an integer
  // alias). Returns the effective cents, or null when unknown.
  const fill385 = (patch: Record<string, number>, d: Record<string, unknown>,
    field: string, legacyField: string, aliasInt?: unknown): number | null => {
    const cur = d[field];
    const dec = dec385(d[legacyField]);
    if (Number.isInteger(cur)) {
      if (dec && dec.cents !== Number(cur)) rep.mismatch385++;
      return Number(cur);
    }
    if (cur !== undefined && cur !== null) rep.corrupt385++; // float/string cents
    if (Number.isInteger(aliasInt) && Number(aliasInt) >= 0) {
      if (Number(aliasInt) > 0) patch[field] = Number(aliasInt);
      else rep.zeroSkip385++;
      return Number(aliasInt);
    }
    if (!dec) {
      if (badNum385(d[legacyField])) rep.corrupt385++;
      return null;
    }
    if (dec.sub) rep.subCent385++; // rounded exactly as readers do
    if (dec.cents > 0) patch[field] = dec.cents; else rep.zeroSkip385++;
    return dec.cents;
  };
  for (const { col, id, data: d } of docs385) {
    rep.scanned[col] = (rep.scanned[col] || 0) + 1;
    const patch: Record<string, number> = {};
    if (col === "campaigns") {
      fill385(patch, d, "budgetCents", "budget");
      fill385(patch, d, "rateCents", "ratePerMillion",
        d.ratePerMillionCents);
    } else if (col === "orders") {
      const amount = fill385(patch, d, "amountCents", "amount");
      if (!Number.isInteger(d.paidCents311)) {
        if (d.paidCents311 !== undefined && d.paidCents311 !== null)
          rep.corrupt385++;
        // Only a paid-status order's allocation is derivable (full).
        // A completed/approved order may carry a legacy partial
        // allocation nobody recorded — unknown, never written as 0.
        if (amount !== null && amount > 0
            && orderMoneyState98(String(d.status || "")) === "paid")
          patch.paidCents311 = amount;
        else if (amount !== null && amount > 0) {
          rep.unknownAlloc385.n++; rep.unknownAlloc385.cents += amount;
        } else if (amount === 0) rep.zeroSkip385++;
      }
    } else if (col === "payoutRequests") {
      const gross = fill385(patch, d, "amountCents", "amount");
      const st = payoutStatus98(String(d.status || ""));
      const receipts = Array.isArray(d.receipts322) ? d.receipts322 : [];
      // i402r55 Binance pays USD, no BDT sent (blank-FX receipt
      // bdtPaisa = usdCents placeholder): its placeholder is not
      // "BDT receipts recorded", and a Binance remainder is BDT
      // not-applicable, never "BDT unknown" to hunt for. Same
      // exclusion as the BDT tile / 360 / payout CSV.
      const binance402r55 = String(d.method || "") === "Binance";
      let receiptUsd = 0, receiptBdt = 0, receiptsOk = true;
      for (const r of receipts as Record<string, unknown>[]) {
        if (!r || typeof r !== "object"
            || !Number.isInteger(r.usdCents) || Number(r.usdCents) <= 0
            || !Number.isInteger(r.bdtPaisa) || Number(r.bdtPaisa) < 0)
          { receiptsOk = false; break; }
        receiptUsd += Number(r.usdCents);
        if (!binance402r55 && String(r.method || "") !== "Binance")
          receiptBdt += Number(r.bdtPaisa);
      }
      if (receiptsOk && !(gross !== null && receiptUsd > gross))
        rep.bdtKnownPaisa385 += receiptBdt; // i385 corrupt receipts excluded
      if (!Number.isInteger(d.paidCents322)) {
        if (d.paidCents322 !== undefined && d.paidCents322 !== null)
          rep.corrupt385++;
        if (!receiptsOk || (gross !== null && receiptUsd > gross)) {
          rep.corrupt385++; // receipts do not reconcile: report only
        } else if (gross !== null && gross > 0 && receiptUsd > 0) {
          // Receipts prove the sent part; a paid status proves the
          // full gross, with the unreceipted remainder's BDT unknown.
          patch.paidCents322 = st === "paid" ? gross : receiptUsd;
          if (st === "paid" && receiptUsd < gross && !binance402r55) {
            rep.bdtUnknown385.n++;
            rep.bdtUnknown385.usdCents += gross - receiptUsd;
          }
        } else if (gross !== null && gross > 0 && st === "paid") {
          patch.paidCents322 = gross; // pre-receipt era: BDT unknown
          if (!binance402r55) { // i402r55 Binance BDT is N/A, not unknown
            rep.bdtUnknown385.n++; rep.bdtUnknown385.usdCents += gross; }
        } else if (gross !== null && gross > 0 && st === "unknown") {
          // Writing 0 here would erase the legacy paid interpretation
          // if the status is later corrected — report, never write.
          rep.unknownStatus385.n++; rep.unknownStatus385.cents += gross;
        } else if (gross !== null) rep.zeroSkip385++; // pending/failed, $0 sent
      }
    } else if (col === "campaignFunding") {
      // Report-only: rules bind the whole funding shape (instalment
      // prefix/sum/metadata), so a cents-only patch is not safely
      // writable from here; the card reader already derives the sum.
      if (!Number.isInteger(d.amountCents)) {
        const inst = Array.isArray(d.instalments377)
          ? d.instalments377 as Record<string, unknown>[] : [];
        if (inst.length && inst.every((x) => x && typeof x === "object"
            && Number.isInteger(x.amountCents))) {
          rep.fundingReport385.n++;
          rep.fundingReport385.cents += inst.reduce(
            (s, x) => s + Number(x.amountCents), 0);
        } else rep.corrupt385++;
      }
    }
    if (Object.keys(patch).length) {
      rep.writes.push({ col, id, patch });
      for (const [f, v] of Object.entries(patch)) {
        const key = col + "." + f;
        rep.fieldCounts[key] = rep.fieldCounts[key] || { n: 0, cents: 0 };
        rep.fieldCounts[key].n++; rep.fieldCounts[key].cents += v;
      }
    }
  }
  return rep;
}
// i385 promoter money from 360 lists: a legacy paid-status order
// (no paidCents311) contributes $0 available — it was already paid,
// never available again; unknown-status payout remainder is
// reserved, exactly like the liability board.
export function promoterMoney385(
  orders: { status: string; amountCents: number; paidCents311: number }[],
  payouts: { status: string; amountCents: number; paidCents322: number }[]):
  { availGrossCents: number; reservedCents: number; pendingCents: number;
    paidCents: number; disputedCents: number; checkingCents: number } {
  let availGrossCents = 0, pendingCents = 0, reservedCents = 0, paidCents = 0;
  let disputedCents = 0, checkingCents = 0; // i402r8 360 line hid these
  for (const o of orders) {
    const st98 = orderMoneyState98(o.status);
    const effPaid = st98 === "paid"
      ? o.amountCents : o.paidCents311; // i385 paid status = fully paid
    const rest = Math.max(0, o.amountCents - effPaid);
    if (st98 === "available" || st98 === "paid") availGrossCents += rest;
    else if (orderMoneyState311(o.status) === "pending") pendingCents += rest;
    else if (orderMoneyState311(o.status) === "disputed") disputedCents += rest;
    else if (orderMoneyState311(o.status) === "checking") checkingCents += rest;
  }
  for (const p of payouts) {
    paidCents += p.paidCents322;
    const st = payoutStatus98(p.status);
    if (st === "pending" || st === "unknown")
      reservedCents += Math.max(0, p.amountCents - p.paidCents322);
  }
  return { availGrossCents, reservedCents, pendingCents, paidCents,
    disputedCents, checkingCents };
}
// i385-pure-end
// i385 legacy backfill runner: owner-admin only, dry-run first
// (bounded scan, no writes), apply re-plans every doc inside its
// own transaction so a doc changed since the dry-run is never
// overwritten with a stale patch. Idempotent: a second dry-run
// after apply plans zero writes for the same docs.
async function assertOwnerAdmin385() {
  const { auth } = await import("@/lib/firebase");
  if (!isOwnerAdmin324(auth.currentUser?.email,
      auth.currentUser?.emailVerified))
    throw new Error("backfill-admin-only385");
}
export async function dryRunLegacyBackfill385(): Promise<BackfillReport385> {
  await assertOwnerAdmin385();
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const docs385: { col: string; id: string;
    data: Record<string, unknown> }[] = [];
  const truncated385: string[] = [];
  for (const col of BACKFILL_COLS385) {
    let cursor385: unknown = null, scanned385 = 0;
    for (;;) {
      const want385 = Math.min(500, BACKFILL_SCAN_CAP385 - scanned385);
      if (want385 <= 0) { truncated385.push(col); break; }
      const cons385: unknown[] = [fs.orderBy(fs.documentId())];
      if (cursor385) cons385.push(fs.startAfter(cursor385 as never));
      cons385.push(fs.limit(want385 + 1)); // +1 probe = truncation truth
      const snap385 = await timeout(fs.getDocs(fs.query(
        fs.collection(db, col), ...(cons385 as never[]))), 15000);
      const page385 = snap385.docs.slice(0, want385);
      for (const d385 of page385)
        docs385.push({ col, id: d385.id,
          data: d385.data() as Record<string, unknown> });
      scanned385 += page385.length;
      if (snap385.docs.length <= want385) break; // exhausted
      cursor385 = page385[page385.length - 1];
      if (scanned385 >= BACKFILL_SCAN_CAP385) {
        truncated385.push(col); break;
      }
    }
  }
  return planLegacyBackfill385(docs385, truncated385);
}
export async function applyLegacyBackfill385(
  writes385: BackfillWrite385[]): Promise<{ applied: number;
    skippedChanged: number; failed: number; remaining: number;
    firstError: string }> {
  await assertOwnerAdmin385();
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const batch385 = writes385.slice(0, BACKFILL_APPLY_CAP385);
  let applied = 0, skippedChanged = 0, failed = 0, firstError = "";
  for (let i385 = 0; i385 < batch385.length; i385 += 10) {
    await Promise.all(batch385.slice(i385, i385 + 10).map(async (w385) => {
      try {
        const did385 = await timeout(fs.runTransaction(db, async (tx) => {
          const ref385 = fs.doc(db, w385.col, w385.id);
          const snap385 = await tx.get(ref385);
          if (!snap385.exists()) return false;
          const fresh385 = planLegacyBackfill385([{ col: w385.col,
            id: w385.id, data: snap385.data() as Record<string, unknown> }]);
          const patch385 = fresh385.writes[0]?.patch;
          if (!patch385 || !Object.keys(patch385).length) return false;
          // i398 write ONLY the exact patch the owner approved in
          // the dry-run: a doc changed since then (different cents)
          // is skipped-changed, never written with new figures.
          const approved398 = w385.patch || {};
          const same398 = Object.keys(patch385).length
              === Object.keys(approved398).length
            && Object.entries(patch385).every(([k398, v398]) =>
              approved398[k398] === v398);
          if (!same398) return false;
          tx.update(ref385, { ...patch385,
            updatedAt: fs.serverTimestamp() });
          return true;
        }), 15000);
        if (did385) applied++; else skippedChanged++;
      } catch (e385) {
        failed++;
        if (!firstError)
          firstError = String((e385 as Error)?.message || e385).slice(0, 160);
      }
    }));
  }
  return { applied, skippedChanged, failed,
    remaining: writes385.length - batch385.length, firstError };
}
// i329 (0.9) ordered cursor pagination engine for every admin queue:
// orderBy createdAt (oldest first = FIFO), 50/page, actionable segment
// first where statuses are canonical (a pending payout can never hide
// past the cap behind paid history), count-query total for
// "showing n of total", hasMore without a probe doc when total known.
// Fallbacks stay honest and hide nothing: composite index not yet
// published -> unordered cursor page + indexPending329 flag; legacy
// docs without createdAt (total > ordered total) -> unordered cursor
// page + legacy329 flag. Load more always reaches every doc.
export type AdminCursor329 = { seg: number; snap: unknown; seen: string[];
  mode: "ordered" | "unordered"; total: number | null;
  indexPending329?: boolean; legacy329?: boolean;
  chunk402r19?: number }; // i402r19 actionable seg0 chunk (>30 spellings)
export type AdminPage329<T> = { items: T[]; cursor: AdminCursor329 | null;
  hasMore: boolean; total: number | null; indexPending329?: boolean;
  legacy329?: boolean; truncated311?: boolean;
  partial398?: boolean }; // i398 remote failed, local/partial only
type AdminQueueCfg329<T> = { col: string; totalHint?: number | null;
  baseWhere?: [string, string, unknown][];
  actionable?: { field: string; values: string[] };
  orderField385?: string; // i385 order field override (default createdAt)
  dir?: "asc" | "desc";
  map: (id: string, d: Record<string, unknown>) => T;
  key: (x: T) => string; sort?: (a: T, b: T) => number };
async function adminPage329<T>(cfg: AdminQueueCfg329<T>,
  cursorIn?: AdminCursor329 | null): Promise<AdminPage329<T>> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const dir = cfg.dir || "asc";
  const baseCons = () => (cfg.baseWhere || []).map(([f, op, v]) =>
    fs.where(f, op as never, v as never));
  const countOf = async (cons: unknown[]): Promise<number | null> => {
    try { const s = await timeout(fs.getCountFromServer(
      fs.query(fs.collection(db, cfg.col), ...(cons as never[]))));
      return s.data().count; } catch { return null; } };
  let total = cursorIn ? cursorIn.total
    : cfg.totalHint !== undefined ? cfg.totalHint : await countOf(baseCons());
  let mode: "ordered" | "unordered" = cursorIn?.mode || "ordered";
  let legacy329 = !!cursorIn?.legacy329;
  // i385 custom order field: docs missing it are invisible to the
  // ordered query. Detect them UP FRONT (count with field != null
  // vs total) and go unordered+legacy immediately, instead of
  // burying them after every dated doc. Count failure (index not
  // published yet) falls through to the ordered fetch, whose index
  // error switches to unordered+indexPending as before.
  if (!cursorIn && cfg.orderField385 && total !== null && total > 0) {
    const dated385 = await countOf([...baseCons(),
      fs.where(cfg.orderField385, "!=", null)]);
    if (dated385 !== null && dated385 < total) {
      mode = "unordered"; legacy329 = true;
    }
  }
  let indexPending329 = !!cursorIn?.indexPending329;
  const seen = new Set(cursorIn?.seen || []);
  let seg = cursorIn?.seg ?? (cfg.actionable ? 0 : 1);
  let snap: unknown = cursorIn?.snap ?? null;
  // i402r19 actionable spellings are EXPANDED (padded/UPPER_/Title-)
  // like counts/triage/money: a padded pending payout/proof used to
  // sit in segment 1 behind all history. Expanded lists exceed the
  // 30-value in cap, so segment 0 walks 30-value chunks (cursor
  // carries the chunk); segment 1 scan-drops every spelling.
  const actChunks402r19: string[][] = [];
  if (cfg.actionable) for (let i = 0; i < cfg.actionable.values.length; i += 30)
    actChunks402r19.push(cfg.actionable.values.slice(i, i + 30));
  let chunk402r19 = Math.min(cursorIn?.chunk402r19 || 0,
    Math.max(0, actChunks402r19.length - 1));
  const items: T[] = [];
  let exhausted = false, probeMore = false, naturalExhausted402r21 = false;
  // i396 Firestore not-in cap is 10 values (in cap is 30): orders /
  // payouts actionable lists carry 21 spellings, so segment 1's
  // not-in was invalid-argument and the whole queue died ("Could
  // not load: orders"). Lists >10 now scan ordered and drop
  // actionable docs client-side (seen-dedupe already guards).
  const scanFilter396 = () => mode === "ordered" && !!cfg.actionable
    && seg === 1 && cfg.actionable.values.length > 10;
  const actionableSet396 = new Set(cfg.actionable?.values || []);
  const fetchSeg = async (want: number) => {
    const cons: unknown[] = [...baseCons()];
    if (mode === "ordered") {
      if (cfg.actionable && seg === 0)
        cons.push(fs.where(cfg.actionable.field, "in",
          actChunks402r19[chunk402r19] || cfg.actionable.values)); // i402r19
      if (cfg.actionable && seg === 1 && !scanFilter396()) {
        // not-in is an inequality (<=10 values only, i396):
        cons.push(fs.where(cfg.actionable.field, "not-in", cfg.actionable.values));
        cons.push(fs.orderBy(cfg.actionable.field)); // first orderBy = inequality field
      }
      cons.push(fs.orderBy(cfg.orderField385 || "createdAt", dir)); // i385
    }
    if (snap) cons.push(fs.startAfter(snap as never));
    cons.push(fs.limit(want + 1)); // i398 always probe: a doc arriving after page 1 must not hide behind a stale total
    const s = await timeout(fs.getDocs(
      fs.query(fs.collection(db, cfg.col), ...(cons as never[]))));
    return s.docs;
  };
  // i396 scan-filter segment may pass many actionable docs before
  // the page fills; cursor persists, so total scan stays linear.
  for (let round = 0; round < (scanFilter396() || cfg.actionable ? 40 : 8) // i402r19 empty chunks consume rounds
      && items.length < ADMIN_PAGE_SIZE329 && !exhausted; round++) {
    const want = ADMIN_PAGE_SIZE329 - items.length;
    let docs;
    try { docs = await fetchSeg(want); }
    catch (e) {
      const code = String((e as { code?: string })?.code || (e as Error)?.message || "");
      if (mode === "ordered" && /failed-precondition|index|invalid-argument/i.test(code)) { // i396 query-shape errors degrade, never kill the queue
        // Composite index not published yet: unordered cursor page,
        // nothing hidden, UI flags it. Restart scan; dedupe vs seen.
        mode = "unordered"; indexPending329 = true; seg = 9; snap = null; continue;
      }
      throw e;
    }
    const fetched = docs.length;
    if (fetched > want) { probeMore = true; docs = docs.slice(0, want); } // i398 probe doc proves more, whatever total says
    for (const d of docs) {
      const data396 = d.data() as Record<string, unknown>;
      // i396 actionable docs already served in segment 0 (or a
      // later page of it): skip here, snap still advances past them
      if (scanFilter396() && actionableSet396.has(
        String(data396[cfg.actionable!.field] ?? ""))) continue;
      const item = cfg.map(d.id, data396);
      if (!seen.has(cfg.key(item))) { seen.add(cfg.key(item)); items.push(item); }
    }
    if (docs.length) snap = docs[docs.length - 1];
    const segDone = fetched < want + 1; // i398 probe-aware
    if (segDone) {
      if (mode === "ordered" && cfg.actionable && seg === 0
          && chunk402r19 < actChunks402r19.length - 1) {
        chunk402r19++; snap = null; // i402r19 next spelling chunk
      } else if (mode === "ordered" && cfg.actionable && seg === 0) { seg = 1; snap = null; }
      else if (mode === "ordered" && total !== null && seen.size < total) {
        // Legacy docs without createdAt/status are invisible to the
        // ordered segments: rescan unordered (dedupe vs seen) so
        // nothing hides. Flagged honestly in the UI.
        mode = "unordered"; legacy329 = true; seg = 9; snap = null;
      } else if (mode === "ordered" && total === null) {
        // i391 count query failed: total unknown, so seen<total can
        // never prove the ordered segments saw everything — docs
        // missing status/createdAt (excluded by in/not-in/orderBy)
        // were silently unreachable with hasMore=false. Rescan
        // unordered once (dedupe vs seen) before declaring done.
        mode = "unordered"; legacy329 = true; seg = 9; snap = null;
      } else { exhausted = true; naturalExhausted402r21 = true; } // i402r21 scan itself finished
    }
  }
  if (cfg.sort) items.sort(cfg.sort);
  const loadedCount = seen.size;
  // i379 exact-multiple queue (50/100/...): everything is loaded,
  // never report truncated / demand an empty Load-more click.
  if (total !== null && loadedCount >= total) exhausted = true;
  if (exhausted && total !== null && loadedCount < total) legacy329 = true; // status/date-less legacy docs exist
  // i402r21 natural exhaustion beats an earlier probe: if later
  // segments finished in this same call, the probe doc was served
  // or already seen — probeMore alone kept hasMore stuck true and
  // Load more looped empty. A probe past a stale total (forced
  // exhaustion only) still proves one more doc exists (i398).
  const hasMore = !exhausted || (probeMore && !naturalExhausted402r21);
  return { items, total, hasMore, indexPending329, legacy329,
    truncated311: hasMore, // i313 compat: truncated queues never hard-block
    cursor: hasMore ? { seg, snap, seen: [...seen], mode, total,
      indexPending329, legacy329, chunk402r19 } : null }; // i402r19
}
// i329 (0.9) KPI + tab-badge counts via aggregation queries (1 read
// each), never by loading queues. Money sums are recorded-figure sums
// (amountCents / paidCents322); a failed query is null -> UI shows
// "—", never a fake zero.
export type AdminCounts329 = { promoters: number | null; liveCamps: number | null;
  draftCamps: number | null; pendingApps: number | null; pendingProofs: number | null;
  pendingPayouts: number | null; pendingPayoutCents: number | null;
  paidCents: number | null; openTickets: number | null; openContact: number | null;
  openDisputes: number | null; openReports: number | null;
  pendingVerify: number | null; deletions: number | null;
  // i392 docs with NO status: invisible to triage/count variants
  missing392: { orders: number | null; payouts: number | null;
    disputes: number | null; applications: number | null } }; // i402 applications joined the probe
export async function fetchAdminCounts329(): Promise<AdminCounts329> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const cnt = async (col: string, cons: unknown[] = []): Promise<number | null> => {
    try { const s = await timeout(fs.getCountFromServer(
      fs.query(fs.collection(db, col), ...(cons as never[]))));
      return s.data().count; } catch { return null; } };
  // i402r17 counts/triage use EXPANDED spellings chunked <=30, like
  // money/liability aggregates: padded/UPPER_/Title- legacy docs were
  // counted in All-amounts but invisible to badges/triage/KPIs.
  const cntVar402r17 = async (col: string, field: string,
      bases: string[]): Promise<number | null> => {
    const vars = expandedStatusVariants402r9(bases);
    const chunks: string[][] = [];
    for (let i = 0; i < vars.length; i += 30) chunks.push(vars.slice(i, i + 30));
    const vals = await Promise.all(chunks.map((c) =>
      cnt(col, [fs.where(field, "in", c)])));
    return vals.some((v) => v === null) ? null
      : vals.reduce<number>((a, v) => a + (v as number), 0);
  };
  const pendingBases402r17 = ["requested", "processing", "pending",
    "pending payment", "approved", "scheduled", "in progress"];
  const pendingStatus329 = expandedStatusVariants402r9(pendingBases402r17);
  const agg = async (): Promise<{ pending: number | null; paid: number | null }> => {
    try {
      // i374 one sum per query: two sums in one aggregate needs a
      // composite index that does not exist -> both totals were null
      const one374 = async (cons: unknown[], field: string) =>
        (await timeout(fs.getAggregateFromServer(fs.query(
          fs.collection(db, "payoutRequests"), ...(cons as never[])),
          { v: fs.sum(field) }))).data().v || 0;
      const chunks402r17: string[][] = [];
      for (let i = 0; i < pendingStatus329.length; i += 30)
        chunks402r17.push(pendingStatus329.slice(i, i + 30));
      const sumChunks402r17 = async (field: string) => {
        const vals = await Promise.all(chunks402r17.map((c) =>
          one374([fs.where("status", "in", c)], field)));
        return vals.reduce((a, v) => a + v, 0);
      };
      // i402r17 legacy paid docs without paidCents322 contribute 0
      // to sum() but per-doc truth is full gross: correction term
      // paidStatusGross - paidStatusPaid (no scan needed).
      const paidVars402r17 = expandedStatusVariants402r9(
        ["paid", "paid out", "completed", "complete", "success",
         "successful", "sent", "disbursed", "payment sent", "payout sent",
         "transferred", "settled", "released"]);
      const paidChunks402r17: string[][] = [];
      for (let i = 0; i < paidVars402r17.length; i += 30)
        paidChunks402r17.push(paidVars402r17.slice(i, i + 30));
      const sumPaid402r17 = async (field: string) => {
        const vals = await Promise.all(paidChunks402r17.map((c) =>
          one374([fs.where("status", "in", c)], field)));
        return vals.reduce((a, v) => a + v, 0);
      };
      const [amt374, paidPart374, paid374, paidGross402r17, paidPaid402r17] =
        await Promise.all([
          sumChunks402r17("amountCents"), sumChunks402r17("paidCents322"),
          one374([], "paidCents322"),
          sumPaid402r17("amountCents"), sumPaid402r17("paidCents322")]);
      const legacyPaid402r17 = Math.max(0, paidGross402r17 - paidPaid402r17);
      return { pending: amt374 - paidPart374,
        paid: paid374 + legacyPaid402r17 }; // i371 no clamp
    } catch { return { pending: null, paid: null }; } };
  const [promoters, liveCamps, draftCamps, pendingApps, pendingProofs,
    pendingPayouts, openTickets, openContact, openDisputes, openReports,
    pendingVerify, deletions, sums, delAll392, delHandled392,
    ordAll392, ordStatus392, payAll392, payStatus392,
    disAll392, disStatus392, appAll402, appStatus402] = await Promise.all([
    cnt("creators"), cntVar402r17("campaigns", "status", ["live", "active", "open", "published"]),
    cntVar402r17("campaigns", "status", ["draft", "hidden"]), // i402r22 hidden = draft everywhere else (campaignStatus386, budgetDraft) but badge missed it
    cntVar402r17("applications", "status", ["applied", "pending", "shortlisted", "waiting", "new"]),
    cntVar402r17("orders", "status", ["proof submitted", "submitted", "under review"]),
    cntVar402r17("payoutRequests", "status", pendingBases402r17),
    cntVar402r17("tickets", "status", ["open"]),
    cntVar402r17("contactMessages", "status", ["open", "new", "pending", "unread"]),
    cntVar402r17("disputes", "status", ["open"]),
    cntVar402r17("reports", "status", ["open", "under review", "new", "pending", "reviewing", "in review"]),
    cntVar402r17("creators", "verificationStatus", ["pending", "appeal pending", "under review", "requested"]),
    cntVar402r17("users", "deletionRequest.status",
      ["requested", "pending"]), // i402r17 expanded spellings too
    agg(),
    // i392 deletion residual: every deletionRequest doc minus the
    // handled spellings minus the queue-covered requested spellings
    cnt("users", [fs.where("deletionRequest", "!=", null)]),
    cntVar402r17("users", "deletionRequest.status",
      ["handled", "done", "closed", "completed"]),
    // i392 missing-status probes (total vs status-carrying)
    cnt("orders"), cnt("orders", [fs.where("status", "!=", null)]),
    cnt("payoutRequests"),
    cnt("payoutRequests", [fs.where("status", "!=", null)]),
    cnt("disputes"), cnt("disputes", [fs.where("status", "!=", null)]),
    cnt("applications"), // i402 missing-status applications were unprobed
    cnt("applications", [fs.where("status", "!=", null)]),
  ]);
  const delResidual392 = delAll392 === null || delHandled392 === null
      || deletions === null ? null
    : Math.max(0, delAll392 - delHandled392 - deletions);
  return { promoters, liveCamps, draftCamps, pendingApps, pendingProofs,
    pendingPayouts, pendingPayoutCents: sums.pending, paidCents: sums.paid,
    openTickets, openContact, openDisputes, openReports, pendingVerify,
    // i392 residual deletion docs count as waiting too; a failed
    // probe keeps the queue count (never inflated, never fake-zero)
    deletions: deletions === null ? null
      : deletions + (delResidual392 ?? 0),
    missing392: { orders: missingStatus392(ordAll392, ordStatus392),
      payouts: missingStatus392(payAll392, payStatus392),
      disputes: missingStatus392(disAll392, disStatus392),
      applications: missingStatus392(appAll402, appStatus402) } };
}
// i339 (1.2) needs-me-now triage feed: the OLDEST actionable items of
// every waiting queue, bounded (≤58 docs + ≤6 dispute orders) so
// Overview stays inside the 0.9 read budget — never whole queues.
// Money is recorded figures only (payout remainder, order/dispute
// amount); queues with no recorded figure carry null, never a guess.
// A queue whose composite index is not published yet falls back to an
// unordered bounded read flagged approximate; a failed queue is named
// in `failed`, never shown as empty. Undated legacy records cannot
// join an ordered read — they stay visible in their own tab (the UI
// says so) and the count badges still include them.
export type AdminTriage339 = { rows: TriageRow339[]; failed: string[];
  approximate: boolean }; // i390 capped388 removed: stored, never shown; i389 exact waiting supersedes
export async function fetchAdminTriage339(): Promise<AdminTriage339> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  let approximate = false;
  type Cfg339 = { label: string; col: string; field: string;
    values: string[]; limit: number;
    map: (id: string, d: Record<string, unknown>) => TriageRow339 };
  const cfgs339: Cfg339[] = [
    { label: "payouts", col: "payoutRequests", field: "status",
      values: expandedStatusVariants402r9(["requested", "processing", "pending", "pending payment", "approved", "scheduled", "in progress"]), // i402r17 expanded
      limit: 12, map: (id, d) => { const p = mapPayout329(id, d); return {
        kind: "payout", id, tab: "payouts", title: `${p.method || "Payout"} payout`,
        detail: p.holderName || "holder name not recorded",
        status: p.status, createdAt: p.createdAt,
        moneyCents: payoutRemainingCents322(p) }; } },
    { label: "proofs", col: "orders", field: "status",
      values: expandedStatusVariants402r9(["proof submitted", "submitted", "under review"]),
      limit: 8, map: (id, d) => { const o = mapOrder(id, d, true);
        const cents = Math.max(0, centsOf250(o) - (o.paidCents311 || 0)); return { // i384 remaining, not gross
        kind: "proof", id, tab: "orders",
        title: o.campaignTitle || o.title || "Order",
        detail: `${o.withName || "promoter"}${o.countedViews
          ? ` · counted views ${o.countedViews.toLocaleString("en-US")}` : ""}`,
        status: o.status, createdAt: o.createdAt,
        moneyCents: cents > 0 ? cents : null }; } },
    { label: "applications", col: "applications", field: "status",
      values: expandedStatusVariants402r9(["applied", "pending", "shortlisted", "waiting", "new"]), limit: 8, map: (id, d) => { const a = mapApp(id, d); return {
        kind: "application", id, tab: "applications",
        title: a.creatorName || "Promoter", detail: a.campaignTitle
          + (a.expectedViews ? ` · expected views ${a.expectedViews}` : "")
          + (a.shortlisted308 ? " · ⭐ shortlisted" : ""),
        status: a.status, createdAt: a.createdAt, moneyCents: null }; } },
    { label: "disputes", col: "disputes", field: "status",
      values: expandedStatusVariants402r9(["open"]), limit: 6, map: (id, d) => { const x = mapDispute329(id, d); return {
        kind: "dispute", id, tab: "more", title: x.reason || "Dispute",
        detail: cutSafe384(x.detail, 120), status: x.status,
        createdAt: x.createdAt, moneyCents: null }; } },
    { label: "tickets", col: "tickets", field: "status",
      values: expandedStatusVariants402r9(["open"]), limit: 6, map: (id, d) => { const t = mapTicket(id, d); return {
        kind: "ticket", id, tab: "support", title: t.subject,
        detail: t.category, status: t.status, createdAt: t.createdAt,
        moneyCents: null }; } },
    { label: "verification", col: "creators", field: "verificationStatus",
      values: expandedStatusVariants402r9(["pending", "appeal pending", "under review", "requested"]), limit: 6,
      map: (id, d) => { const u = mapPending329(id, d); return {
        kind: "verification", id, tab: "promoters", title: u.name,
        detail: `${u.username ? "@" + u.username : "no username"} · ${u.category} · ${u.location}`,
        status: u.status, createdAt: u.createdAt, moneyCents: null }; } },
    { label: "reports", col: "reports", field: "status",
      values: expandedStatusVariants402r9(["open", "under review", "new", "pending", "reviewing", "in review"]), limit: 6,
      map: (id, d) => { const r = mapReport(id, d); return {
        kind: "report", id, tab: "more", title: r.reason || "Report",
        detail: (r.targetName || r.targetId)
          + (r.urgency && r.urgency !== "normal" ? ` · ⚠️ ${r.urgency}` : "")
          + (r.freezeRequested ? " · ❄ freeze requested" : ""),
        status: r.status, createdAt: r.createdAt, moneyCents: null }; } },
    { label: "contact inbox", col: "contactMessages", field: "status",
      values: expandedStatusVariants402r9(["open", "new", "pending", "unread"]), limit: 6, map: (id, d) => ({
        kind: "contact", id, tab: "support",
        title: String(d.topic || "Contact message"), detail: "contact inbox",
        status: String(d.status || "open"),
        createdAt: isoOf311(d.createdAt) || undefined, moneyCents: null }) },
  ];
  // i390 capped388 probe removed (dead: never rendered; i389 exact
  // per-queue waiting counts disclose caps truthfully).
  const run339 = async (cfg: Cfg339): Promise<TriageRow339[]> => {
    // i402r17 expanded lists exceed the 30-value in cap: chunk,
    // merge + dedupe by id, oldest first, slice to limit.
    const chunks402r17: string[][] = [];
    for (let i = 0; i < cfg.values.length; i += 30)
      chunks402r17.push(cfg.values.slice(i, i + 30));
    const runChunk402r17 = async (vals: string[]) => {
      const base339 = () => fs.query(fs.collection(db, cfg.col),
        fs.where(cfg.field, "in", vals));
      try {
        const snap = await timeout(fs.getDocs(fs.query(base339(),
          fs.orderBy("createdAt", "asc"), fs.limit(cfg.limit))));
        return snap.docs as { id: string; data: () => Record<string, unknown> }[];
      } catch (e) {
        const code = String((e as { code?: string })?.code
          || (e as Error)?.message || "");
        if (!/failed-precondition|index/i.test(code)) throw e;
        approximate = true;
        const snap = await timeout(fs.getDocs(fs.query(base339(), fs.limit(cfg.limit))));
        return snap.docs as { id: string; data: () => Record<string, unknown> }[];
      }
    };
    const parts402r17 = await Promise.all(chunks402r17.map(runChunk402r17));
    const seen402r17 = new Set<string>();
    const docs402r17 = parts402r17.flat().filter((x) =>
      !seen402r17.has(x.id) && (seen402r17.add(x.id), true));
    const rows402r17 = docs402r17.map((x) => cfg.map(x.id, x.data()));
    rows402r17.sort((a, b) =>
      String(a.createdAt || "9999").localeCompare(String(b.createdAt || "9999")));
    return rows402r17.slice(0, cfg.limit);
  };
  const settled339 = await Promise.allSettled(cfgs339.map(run339));
  const rows: TriageRow339[] = [], failed: string[] = [];
  settled339.forEach((r, i) => {
    if (r.status === "fulfilled") rows.push(...r.value);
    else failed.push(cfgs339[i].label);
  });
  // Dispute money at stake = its order's recorded amount (≤6 reads);
  // failure leaves null ("unknown"), never a guessed figure.
  const disputeIds339 = rows.filter((r) => r.kind === "dispute").map((r) => r.id);
  if (disputeIds339.length) {
    try {
      const disputeDocs339 = await fetchDocsByIds329("disputes", disputeIds339, 6);
      const orderIds339 = [...disputeDocs339.values()]
        .map((d) => String(d.orderId || "")).filter(Boolean);
      const orders339 = await fetchAdminOrdersByIds329(orderIds339);
      const byOrder339 = new Map(orders339.map((o) => [o.id,
        Math.max(0, centsOf250(o) - (o.paidCents311 || 0))])); // i384 at-stake remaining = liability disputed tile
      for (const row of rows) if (row.kind === "dispute") {
        const oid = String(disputeDocs339.get(row.id)?.orderId || "");
        const cents = byOrder339.get(oid);
        if (cents !== undefined && cents > 0) row.moneyCents = cents;
      }
    } catch { /* money stays unknown; the dispute row itself still shows */ }
  }
  // i402r24 R71.1 triage surfaces waiting applications: they had
  // moneyCents null + lowest weight, so real applications sank
  // under $0 tickets. Attach cap/promoter (money at stake) and
  // deadline from the campaign (<=8 reads); failure = unknown.
  const appRows402r24 = rows.filter((r) => r.kind === "application");
  if (appRows402r24.length) {
    try {
      const appDocs402r24 = await fetchDocsByIds329("applications",
        appRows402r24.map((r) => r.id), 8);
      const campIds402r24 = [...new Set([...appDocs402r24.values()]
        .map((d) => String(d.campaignId || "")).filter(Boolean))];
      const campDocs402r24 = await fetchDocsByIds329("campaigns",
        campIds402r24, 8);
      for (const row of appRows402r24) {
        // i402r34 default first: enrichment missing/invalid must
        // read "cap unknown", never a silent blank that sinks.
        row.moneyNote402r34 = "cap unknown";
        const camp402r24 = campDocs402r24.get(String(
          appDocs402r24.get(row.id)?.campaignId || ""));
        if (!camp402r24) continue;
        const slots402r24 = Number(camp402r24.creatorsNeeded) || 0;
        const budget402r24 = Number.isInteger(camp402r24.budgetCents)
          ? Number(camp402r24.budgetCents)
          : Math.round((Number(camp402r24.budget) || 0) * 100);
        if (slots402r24 > 0 && budget402r24 > 0) {
          row.moneyCents = Math.floor(budget402r24 / slots402r24);
          row.moneyNote402r34 = "cap";
        }
        if (camp402r24.deadlineDate)
          row.detail += ` · deadline ${String(camp402r24.deadlineDate).slice(0, 10)}`;
      }
    } catch { // i402r34 enrichment failed: say cap unknown, row stays
      for (const row of appRows402r24)
        if (row.moneyCents === null) row.moneyNote402r34 = "cap unknown";
    }
  }
  return { rows, failed, approximate };
}
// i334 (1.1) save/clear the brand money record + sync the public
// funded flag from record-vs-budget truth, audit in the SAME tx
// (flip and every record change). i377 append-only instalments: the
// form edits the TOTAL; the tx reads existing history and appends
// only the delta, so a second brand payment never overwrites the
// first. Clearing appends a full reversal (history kept, total $0);
// only a never-funded record deletes. Rules-not-published surfaces as
// funded-record-rules-pending334, never a silent half-save claim.
export async function saveCampaignFunding334(adminUid: string, campaignId: string,
  rec: FundedRecord334, nonce334: string,
  // i402r9 add-instalment guard: the page sends the instalment it
  // typed (addCents402r9, negative = correction delta) AND the
  // recorded total it saw (expectedTotalCents402r9). rec.amountCents
  // is expected+add. Without this, a stale tab's total diffed
  // against fresh history silently CANCELLED another tab's
  // instalment (delta = add - otherTabAdd). Mismatch aborts in-tx.
  opts402r9?: { addCents402r9: number;
    expectedTotalCents402r9: number;
    correctionReason402r19?: string }): // i402r19 reason in-tx audit
  Promise<{ state: FundedState334; recordedCents: number; flipped: boolean }> {
  const errs = validateFundedRecord334(rec, todayDhaka314());
  if (errs.length) throw new Error(errs[0]);
  if (opts402r9 && (!Number.isInteger(opts402r9.addCents402r9)
      || !Number.isInteger(opts402r9.expectedTotalCents402r9)
      || rec.amountCents !== opts402r9.expectedTotalCents402r9
        + opts402r9.addCents402r9))
    throw new Error("funding-add-total-mismatch402r9|"
      + `${opts402r9.expectedTotalCents402r9}|${opts402r9.addCents402r9}`
      + `|${rec.amountCents}`); // i402r9 caller arithmetic, never stored
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  // i402r28 R23 cross-campaign reference scan BEFORE the tx (web tx
  // cannot query): new money under a TxID that already nets positive
  // on ANOTHER campaign is the same receipt counted twice — block
  // with both amounts named. Scan failure/truncation fails closed:
  // unverified brand money is never recorded. i402r37: the scan
  // stays as the legacy net (pre-registry records have no claim);
  // the same-second two-tab race it cannot see is closed by the
  // fundingRefRegistry402r37 claim read+written inside the tx.
  const deltaHint402r28 = opts402r9 ? opts402r9.addCents402r9
    : rec.amountCents;
  if (fundingRefRequired402r28(rec.method, rec.reference,
      opts402r9 ? opts402r9.addCents402r9 : 0))
    throw new Error("funded-reference-required402r28");
  if (deltaHint402r28 > 0
      && fundingRefNorm402r28(rec.reference).length >= 4) {
    const fs402r28 = await import("firebase/firestore");
    let fundDocs402r28;
    try {
      fundDocs402r28 = await timeout(fs402r28.getDocs(fs402r28.query(
        fs402r28.collection(db, "campaignFunding"), fs402r28.limit(501))));
    } catch { throw new Error("funding-ref-check-failed402r28"); }
    if (fundDocs402r28.size > 500)
      throw new Error("funding-ref-check-failed402r28");
    const dup402r28 = fundingRefDup402r28(
      fundDocs402r28.docs.map((d402r28) => ({
        campaignId: d402r28.id,
        instalments: mapFundingInstalments377(
          d402r28.data().instalments377, d402r28.data()) })),
      campaignId, rec.reference);
    if (dup402r28)
      throw new Error(`funding-ref-duplicate402r28|${dup402r28.campaignId}`
        + `|${dup402r28.netCents}|${deltaHint402r28}`);
  }
  let out = { state: "unfunded" as FundedState334, recordedCents: 0, flipped: false };
  try {
    await timeout(runTransaction(db, async (tx) => {
      const campSnap = await tx.get(doc(db, "campaigns", campaignId));
      if (!campSnap.exists()) throw new Error("campaign-not-found");
      const camp = campSnap.data();
      const budgetCents = Number.isInteger(camp.budgetCents) ? Math.max(0, Number(camp.budgetCents))
        : Math.round(Math.max(0, Number(camp.budget) || 0) * 100);
      // i398 idempotency: the deterministic audit doc is the
      // applied-marker. A timeout+retry with the same nonce finds
      // it and returns current truth WITHOUT re-adding the
      // instalment (page keeps one stable nonce per form attempt).
      const auditRef398 = doc(db, "auditLogs",
        `audit-funded334-${hash311(campaignId + "|" + nonce334)}`);
      const auditSnap398 = await tx.get(auditRef398);
      const fundSnap377 = await tx.get(doc(db, "campaignFunding", campaignId));
      if (auditSnap398.exists()) {
        const cur398 = fundSnap377.exists()
          ? mapFundingInstalments377(fundSnap377.data().instalments377,
              fundSnap377.data())
              .reduce((sum398, x398) => sum398 + x398.amountCents, 0)
          : 0;
        // i402 same nonce + CHANGED amount must never silently
        // succeed (new instalment lost on form reset) nor double-add.
        const marker398 = fundingMarkerAmount398(
          auditSnap398.data().detail);
        if (marker398 === null || marker398 !== rec.amountCents)
          throw new Error("funding-nonce-amount-mismatch398|"
            + `${marker398 === null ? -1 : marker398}|${rec.amountCents}|${cur398}`);
        const truth398 = fundedTruth334({ budgetCents,
          fundedFlag: camp.funded,
          record: cur398 > 0 ? { ...rec, amountCents: cur398 } : null,
          recordKnown: true });
        out = { state: truth398.state, recordedCents: cur398,
          flipped: false };
        return;
      }
      const existing377 = fundSnap377.exists()
        ? mapFundingInstalments377(fundSnap377.data().instalments377, fundSnap377.data())
        : [];
      // i402r9 stale-total abort BEFORE delta math (marker path
      // above already returned, so an idempotent retry of an
      // applied save is never blocked by a later instalment).
      if (opts402r9) {
        const freshTotal402r9 = fundingInstalmentsTotal377(existing377);
        if (freshTotal402r9 !== opts402r9.expectedTotalCents402r9)
          throw new Error("funding-stale-total402r9|"
            + `${opts402r9.expectedTotalCents402r9}|${freshTotal402r9}`
            + `|${opts402r9.addCents402r9}`);
      }
      // i402r28 R23 exact-delta guards in-tx (own doc is race-free):
      // new money on a traceable rail needs its TxID, and the same
      // TxID already netting positive HERE cannot add money again —
      // that is one receipt counted twice. Correct-total with an
      // audited reason is the legitimate same-receipt adjustment.
      const delta402r28 = rec.amountCents
        - fundingInstalmentsTotal377(existing377);
      if (fundingRefRequired402r28(rec.method, rec.reference, delta402r28))
        throw new Error("funded-reference-required402r28");
      if (delta402r28 > 0
          && fundingRefNorm402r28(rec.reference).length >= 4
          && !opts402r9?.correctionReason402r19) {
        const ownNet402r28 = fundingRefNet402r28(existing377,
          fundingRefNorm402r28(rec.reference));
        if (ownNet402r28 > 0)
          throw new Error(`funding-ref-duplicate402r28|${campaignId}`
            + `|${ownNet402r28}|${delta402r28}`);
      }
      const plan377 = planFundingSave377(existing377, rec, todayDhaka314());
      // i378 funding docs are never deleted (rules deny): a legacy
      // zero doc with no instalments gets a $0 cleared note instead;
      // a never-funded campaign simply writes no funding doc.
      const instalments378 = plan377.instalments.length ? plan377.instalments
        : fundSnap377.exists() ? [{ amountCents: 0,
            receivedDate: todayDhaka314(), method: "cleared", reference: "" }]
        : [];
      const last377 = instalments378[instalments378.length - 1];
      // i402r37 R23 claim sync (read before ANY tx write): the
      // appended instalment is the only net change, so syncing its
      // reference claim here mirrors scan semantics exactly. A
      // concurrent claim on the same doc contends and retries this
      // tx, which then sees the winner and blocks -- one receipt
      // can never land on two campaigns. Registry failure fails
      // the whole save closed (permission -> rules-pending below).
      const refNorm402r37 = plan377.appended
        ? fundingRefNorm402r28(plan377.appended.reference) : "";
      if (plan377.appended && refNorm402r37.length >= 4) {
        const claimRef402r37 = doc(db, "fundingRefRegistry402r37",
          fundingRefRegistryId402r37(refNorm402r37));
        const claimSnap402r37 = await tx.get(claimRef402r37);
        const claimData402r37 = claimSnap402r37.exists()
          ? claimSnap402r37.data() : null;
        const plan402r37 = fundingRefClaimPlan402r37({
          campaignId, appendedCents: plan377.appended.amountCents,
          netAfterCents: fundingRefNet402r28(instalments378,
            refNorm402r37),
          refNorm: refNorm402r37,
          claim: claimData402r37 ? {
            campaignId: String(claimData402r37.campaignId || ""),
            netCents: Number.isInteger(claimData402r37.netCents402r37)
              ? Number(claimData402r37.netCents402r37) : 0,
            refNorm: String(claimData402r37.refNorm402r37 || "") }
            : null });
        if (plan402r37.action402r37 === "block")
          throw new Error(`funding-ref-duplicate402r28|`
            + `${String(claimData402r37?.campaignId || "?")}`
            + `|${plan402r37.netCents}|${plan377.appended.amountCents}`);
        if (plan402r37.action402r37 === "collision")
          throw new Error("funding-ref-registry-collision402r37");
        if (plan402r37.action402r37 === "create")
          tx.set(claimRef402r37, { refNorm402r37,
            method402r37: plan377.appended.method.slice(0, 60),
            campaignId: campaignId.slice(0, 200),
            netCents402r37: plan402r37.netCents,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp() });
        else if (plan402r37.action402r37 === "update"
            || plan402r37.action402r37 === "takeover")
          tx.update(claimRef402r37, {
            method402r37: plan377.appended.method.slice(0, 60),
            campaignId: campaignId.slice(0, 200),
            netCents402r37: plan402r37.netCents,
            updatedAt: serverTimestamp() }); // i402r37 never delete: net<=0 frees, doc stays
      }
      const truth = fundedTruth334({ budgetCents, fundedFlag: camp.funded,
        record: plan377.totalCents > 0
          ? { ...rec, amountCents: plan377.totalCents } : null, recordKnown: true });
      const newFunded = truth.state === "funded"; // partial/legacy never public-funded
      const flipped = (camp.funded === true) !== newFunded;
      if (instalments378.length)
        tx.set(doc(db, "campaignFunding", campaignId), { campaignId,
          amountCents: plan377.totalCents, // i377 = instalments sum, aggregates unchanged
          receivedDate: last377.receivedDate, method: last377.method,
          reference: last377.reference, instalments377: instalments378,
          updatedBy: String(adminUid || "admin").slice(0, 128), updatedAt: serverTimestamp() });
      // i378 no instalments + no existing doc = no write (never delete)
      if (flipped) tx.update(doc(db, "campaigns", campaignId),
        { funded: newFunded, updatedAt: serverTimestamp() });
      tx.set(auditRef398,
        { actorUid: adminUid, actor: "admin",
          action: flipped ? "campaign.funded-flip334" : "campaign.funded-record334",
          target: campaignId,
          detail: `state ${truth.state} recorded ${plan377.totalCents}c attempted ${rec.amountCents}c budget ${budgetCents}c`
            + ` instalments ${instalments378.length}`
            + (plan377.appended ? ` delta ${plan377.appended.amountCents}c ${plan377.appended.method} ${plan377.appended.receivedDate}` : " no-delta")
            + (opts402r9 ? ` add402r9 ${opts402r9.addCents402r9}c expected402r9 ${opts402r9.expectedTotalCents402r9}c` : "")
            + (opts402r9?.correctionReason402r19
              ? ` correction402r19 ${cutSafe384(opts402r9.correctionReason402r19.trim(), 300)}` : ""), // i402r19 commits with the money, not audit-after-commit only
          createdAt: serverTimestamp() }); // i334 reference stays out of audit detail
      out = { state: truth.state, recordedCents: plan377.totalCents, flipped };
    }), 8000);
  } catch (e) {
    if (isPermissionDenied315(e)) throw new Error("funded-record-rules-pending334");
    throw e;
  }
  return out;
}
// i334 (1.1) liability board figures via aggregation sums (1 read
// each, true totals — not the loaded page). Recorded-cents fields
// only: legacy amount-only docs are excluded and the UI says so.
// Any failed aggregate is null -> tile shows "—", never fake zero.
export type LiabilityBoard334 = { liability: Liability334 | null;
  availableGrossCents: number | null; fundedRecordedCents: number | null;
  fundedRecords: number | null; liveBudgetCents: number | null;
  coverageCents: number | null;
  payoutPaidCents402r14: number | null;
  ordersPaidCents402r14: number | null;
  paidDriftCents402r14: number | null;
  unknownRemainCents402r14: number | null };
export async function fetchLiability334(): Promise<LiabilityBoard334> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  // i362: ONE sum field per aggregate query. Two sums in one query
  // (amountCents + paidCents311/322) needs a composite index carrying
  // status+both sum fields, never published — aggregates failed and
  // the board showed "—" even after single-field indexes went live.
  const aggOne = async (col: string, statuses: string[] | null,
    field: string): Promise<number | null> => {
    // i402r9 chunk expanded spelling lists past the 30-value cap;
    // any chunk failing nulls the sum, never a partial total.
    if (statuses && statuses.length > 30) {
      const chunks402r9: string[][] = [];
      for (let i = 0; i < statuses.length; i += 30)
        chunks402r9.push(statuses.slice(i, i + 30));
      const vals402r9 = await Promise.all(chunks402r9.map((c) =>
        aggOne(col, c, field)));
      return vals402r9.some((v) => v === null) ? null
        : vals402r9.reduce<number>((a, v) => a + (v as number), 0);
    }
    try {
      const q = statuses
        ? fs.query(fs.collection(db, col), fs.where("status", "in", statuses))
        : fs.collection(db, col);
      const s = await timeout(fs.getAggregateFromServer(q as never,
        { v362: fs.sum(field) } as never));
      const d = s.data() as Record<string, number>;
      return Math.round(d.v362 || 0); // i371 no clamp
    } catch { return null; } };
  const agg = async (col: string, statuses: string[] | null,
    fields: string[]): Promise<Record<string, number> | null> => {
    const vals = await Promise.all(fields.map((f) => aggOne(col, statuses, f)));
    if (vals.some((v) => v === null)) return null;
    const out: Record<string, number> = {};
    fields.forEach((f, i) => { out[f] = vals[i] as number; });
    if (!statuses) {
      try {
        const s = await timeout(fs.getAggregateFromServer(
          fs.collection(db, col) as never, { n334: fs.count() } as never));
        out.n334 = Math.max(0, Math.round((s.data() as Record<string, number>).n334 || 0));
      } catch { out.n334 = -1; } // i385 count failure never nulls the money sum
    }
    return out; };
  const [avail, pend, disp, reserved, funded, liveBudget, paidOut371,
    ordersPaid402r14, payAll385, payFailed385, payPaid385, fundedNonZero385] = await Promise.all([
    // i402r9 expanded spellings + canonical synonyms (see
    // fetchAdminMoney345): padded/UPPER_/Title- legacy statuses
    // were silently missing from owed/pending/disputed/reserved.
    agg("orders", expandedStatusVariants402r9(
      ["pending payment", "payment pending", "completed", "complete"]),
      ["amountCents", "paidCents311"]),
    agg("orders", expandedStatusVariants402r9(
      ["approved", "proof approved"]), ["amountCents", "paidCents311"]),
    agg("orders", expandedStatusVariants402r9(
      ["dispute open", "disputed", "dispute"]),
      ["amountCents", "paidCents311"]),
    agg("payoutRequests", expandedStatusVariants402r9(
      ["requested", "processing", "pending", "pending payment", "approved", "scheduled",
       "in progress"]),
      ["amountCents", "paidCents322"]), // i384 every pending spelling reserved
    agg("campaignFunding", null, ["amountCents"]),
    agg("campaigns", expandedStatusVariants402r9(
      ["live", "active", "open", "published", "paused"]), ["budgetCents"]),
    agg("payoutRequests", null, ["paidCents322"]), // i371 already-paid for coverage
    agg("orders", null, ["paidCents311"]), // i402r14 paid drift vs payouts
    // i385 unknown-status payout remainder (residual) is reserved too:
    // the loaded fallback always held it as owed, the aggregate board
    // silently excluded it, so Σ owed changed with the data path.
    agg("payoutRequests", null, ["amountCents", "paidCents322"]),
    agg("payoutRequests", expandedStatusVariants402r9(
      ["failed", "failure", "returned", "rejected", "declined",
       "cancelled", "canceled"]), ["amountCents", "paidCents322"]),
    // i402r9 paid synonyms (paid out/disbursed/settled/...) were
    // missing here, so they fell into the unknown residual below
    // and their remainder was counted as still-owed reserved.
    agg("payoutRequests", expandedStatusVariants402r9(
      ["paid", "paid out", "completed", "complete", "success",
       "successful", "sent", "disbursed", "payment sent",
       "payout sent", "transferred", "settled", "released"]),
      ["amountCents", "paidCents322"]),
    // i385 "(N records)" counts records carrying money, not $0
    // cleared docs; a failed count nulls only the count, not the sum.
    (async (): Promise<number | null> => { try {
      const s = await timeout(fs.getCountFromServer(fs.query(
        fs.collection(db, "campaignFunding"),
        fs.where("amountCents", "!=", 0)) as never));
      return s.data().count; } catch { return null; } })(),
  ]);
  const gross = avail ? avail.amountCents - avail.paidCents311 : null; // i371 no clamp
  const unknownRemain385 = payAll385 && reserved && payFailed385 && payPaid385
    ? (payAll385.amountCents - reserved.amountCents - payFailed385.amountCents
        - payPaid385.amountCents)
      - (payAll385.paidCents322 - reserved.paidCents322 - payFailed385.paidCents322
        - payPaid385.paidCents322) : null;
  const liability = gross !== null && pend && reserved && unknownRemain385 !== null
      && unknownRemain385 >= 0 // i402r14 negative residual = boards moved mid-refresh; unknown, never too-low owed
    ? liability334({ availableGrossCents: gross,
        pendingCents: pend.amountCents - pend.paidCents311,
        reservedCents: (reserved.amountCents - reserved.paidCents322)
          + unknownRemain385, // i385 pending + unknown, like loaded
        disputedCents: disp ? disp.amountCents - disp.paidCents311 : null }) // i371 disputed unknown = null
    : null;
  const fundedRecordedCents = funded ? funded.amountCents : null;
  return { liability, availableGrossCents: gross, fundedRecordedCents,
    fundedRecords: fundedNonZero385,
    liveBudgetCents: liveBudget ? liveBudget.budgetCents : null,
    coverageCents: liability && fundedRecordedCents !== null && paidOut371
      ? fundedRecordedCents - paidOut371.paidCents322 - liability.totalOwedCents : null,
    payoutPaidCents402r14: paidOut371 ? paidOut371.paidCents322 : null,
    ordersPaidCents402r14: ordersPaid402r14 ? ordersPaid402r14.paidCents311 : null,
    paidDriftCents402r14: paidOut371 && ordersPaid402r14
      ? paidOut371.paidCents322 - ordersPaid402r14.paidCents311 : null,
    unknownRemainCents402r14: unknownRemain385 }; // i371 funded-paid-owed
}
// i329 (0.10) unconfirmed-action recheck: exactly 1 document read.
export async function fetchAdminDoc329(col: string, id: string):
  Promise<{ exists: boolean; status: string; updatedAt: string }> {
  const { db } = await import("@/lib/firebase");
  const { doc, getDoc } = await import("firebase/firestore");
  const snap = await timeout(getDoc(doc(db, col, id)));
  if (!snap.exists()) return { exists: false, status: "", updatedAt: "" };
  const d = snap.data() as Record<string, unknown>;
  return { exists: true, status: String(d.status || d.verificationStatus || "—"),
    updatedAt: isoOf311(d.updatedAt) || isoOf311(d.createdAt) || "" };
}
// i329 (0.9) targeted supporting lookups by id (documentId in-chunks,
// reads = docs that exist), capped so a tab refresh stays in budget.
async function fetchDocsByIds329(col: string, ids: string[], cap: number):
  Promise<Map<string, Record<string, unknown>>> {
  const out = new Map<string, Record<string, unknown>>();
  // i398 cap is a floor for intentional small lookups, not a silent
  // truncation: chunk through up to 500 ids (30/query) so dispute
  // orders / expected views / verification rows past 50 still load.
  const uniq = [...new Set(ids.filter(Boolean))]
    .slice(0, Math.max(cap, 500));
  if (!uniq.length) return out;
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  for (let i = 0; i < uniq.length; i += 30) {
    const s = await timeout(fs.getDocs(fs.query(fs.collection(db, col),
      fs.where(fs.documentId(), "in", uniq.slice(i, i + 30)))));
    s.docs.forEach((d) => out.set(d.id, d.data() as Record<string, unknown>));
  }
  return out;
}
// Iteration 98 stale-vs-zero: a failed load is NOT an empty account.
export async function fetchMyApplications98(uid: string): Promise<{ items: AppDoc[]; ok: boolean; truncated?: boolean }> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "applications"), where("creatorUid", "==", uid), limit(100))));
    return { items: dedupeApps236(snap.docs.map((x) => mapApp(x.id, x.data()))), ok: true, truncated: snap.size >= 100 }; // i232 truncation honest
  } catch { return { items: [], ok: false }; }
}
export async function fetchMyOrders98(uid: string): Promise<{ items: OrderDoc[]; ok: boolean; truncated?: boolean }> {
  try { // i236 creatorUid only
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "orders"), where("creatorUid", "==", uid), limit(500))));
    return { items: snap.docs.map((x) => mapOrder(x.id, x.data())), ok: true, truncated: snap.size >= 500 };
  } catch { return { items: [], ok: false }; }
}
// Iteration 98 atomic/idempotent payout reservation: deterministic doc
// id from a per-open request key — double click / retry creates ONE doc.
export async function createPayoutDocIdempotent98(uid: string, key: string, f: Record<string, unknown>):
  Promise<{ id: string; existed: boolean; doc?: PayoutDoc }> {
  // i324 (0.1) client-declared gross is DEAD: caller gross/held fields
  // are ignored for every decision. ONE transaction re-reads the
  // promoter's orders + payout docs + user doc + kill switch and
  // recomputes gross/held/available fresh (payoutIntegrity324), so a
  // forged amount, inflated counter or double-withdraw cannot pass:
  // amount must fit recomputed available, and the reservation counter
  // is rewritten to the exact recomputed held + amount (self-healing,
  // never inflatable). Canonical money is integer amountCents ONLY.
  // i324 (0.5) suspended promoters cannot withdraw; a wallet changed
  // <48h ago (first-ever wallet exempt) cools the withdraw; the
  // destination must match the saved wallet for that method.
  const { validDest150, holderOk150, normDest150, sanitizeWallet177 } = await import("@/lib/wallet150");
  const method234 = String(f.method || "");
  const amountCents234 = Number.isInteger(f.amountCents) ? Number(f.amountCents)
    : Math.round(Number(f.amount) * 100);
  const account234 = normDest150(method234, String(f.account || ""));
  if (!["bKash", "Nagad", "Binance"].includes(method234) || !Number.isInteger(amountCents234) || amountCents234 <= 0
      || !validDest150(method234, account234)
      || (method234 !== "Binance" && !holderOk150(f.holderName))
      || !/^[A-Za-z0-9_-]{16,80}$/.test(key))
    throw new Error("invalid-payout-request");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp, collection, query, where, limit } =
    await import("firebase/firestore");
  const id = `pay-${uid}-${key}`; // i250 never truncate: rules bind id to uid+key exactly
  if (!/^[A-Za-z0-9_-]+$/.test(uid) || id.length > 200) throw new Error("invalid-payout-request");
  const ref = doc(db, "payoutRequests", id);
  const userRef = doc(db, "users", uid);
  let existedDoc: PayoutDoc | undefined;
  await timeout(runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (snap.exists()) { const d = snap.data();
      if (d.amountCents !== amountCents234 || d.method !== method234 || d.account !== account234 || d.ownerUid !== uid
          || (d.holderName || "") !== (typeof f.holderName === "string" ? f.holderName.slice(0, 80) : "")
          || (d.reference || "") !== (typeof f.reference === "string" ? f.reference.slice(0, 40) : ""))
        throw new Error("payout-idempotency-mismatch"); // i239 same key, different payload (gross is recomputed, never caller-bound)
      const ca = d.createdAt as { toDate?: () => Date } | string | undefined;
      const cents234 = Number.isInteger(d.amountCents) ? Number(d.amountCents) : Math.round(Number(d.amount || 0) * 100);
      existedDoc = { id, amount: cents234 / 100, amountCents: cents234, method: String(d.method || ""),
        account: String(d.account || ""), status: String(d.status || "requested"),
        createdAt: typeof ca === "string" ? ca : ca?.toDate ? ca.toDate().toISOString() : undefined,
        reference: typeof d.reference === "string" ? d.reference : undefined,
        holderName: typeof d.holderName === "string" ? d.holderName : undefined,
        grossCents234: Number.isInteger(d.grossCents234) ? Number(d.grossCents234) : undefined };
      return; }
    // i324 ALL reads before ANY write, all fresh inside the transaction.
    const uSnap = await tx.get(userRef);
    const ledgerSnap353 = await tx.get(doc(db, "payoutLedger353", uid)); // i353 admin-anchored gross
    const killSnap324 = await tx.get(doc(db, "siteConfig", "killSwitch324"));
    const txGet324 = tx.get as unknown as (q: unknown) =>
      Promise<{ docs: { id: string; data: () => Record<string, unknown> }[]; size: number }>;
    const oSnap324 = await txGet324(query(collection(db, "orders"), where("creatorUid", "==", uid), limit(1000)));
    const pSnap324 = await txGet324(query(collection(db, "payoutRequests"), where("ownerUid", "==", uid), limit(1000)));
    if (oSnap324.size >= 1000 || pSnap324.size >= 1000)
      throw new Error("payout-integrity-unverifiable324"); // truncated ledger is never spendable
    const u324 = uSnap.exists() ? uSnap.data() : {};
    if (u324.suspended === true) throw new Error("promoter-suspended-withdraw324"); // i324 (0.5)
    if (killPaused402(killSnap324.exists() ? killSnap324.data() : null, "withdraws"))
      throw new Error("kill-switch-withdraw324"); // i324 (2.3) owner paused withdraws
    const tsMs324 = (v: unknown): number | null => {
      const t = v as { toMillis?: () => number } | string | undefined;
      if (typeof t === "string") { const n = Date.parse(t); return Number.isNaN(n) ? null : n; }
      try { return t?.toMillis ? t.toMillis() : null; } catch { return null; } };
    const cooling324 = walletCooling324({ changedAtMs: tsMs324(u324.walletChangedAt324),
      firstAtMs: tsMs324(u324.walletFirstAt324),
      changeCount: Number.isInteger(u324.walletChangeCount324) ? Number(u324.walletChangeCount324) : null,
      nowMs: Date.now() });
    if (cooling324.cooling) throw new Error("wallet-cooling324"); // i324 (0.5) 48h, first wallet exempt
    const saved324 = sanitizeWallet177(u324.payoutWallet177);
    const savedNum324 = saved324.nums[method234] || "";
    if (savedNum324 && normDest150(method234, savedNum324) !== account234)
      throw new Error("wallet-account-mismatch324"); // drain guard: pay only the saved wallet
    const integrity324 = payoutIntegrity324({
      orders: oSnap324.docs.map((x) => x.data()), payouts: pSnap324.docs.map((x) => x.data()) });
    if (amountCents234 > integrity324.availableCents)
      throw new Error("insufficient-available"); // i324 recomputed available is the only truth
    // i402r14 allocatable ceiling: gross can include legacy paid-
    // status orders allocation can never pay; reserving against
    // them stuck the real balance too. Same rows, same tx.
    const alloc402r14 = allocatePayout311(oSnap324.docs.map((x) => {
      const d402r14 = x.data();
      return { id: x.id, status: String(d402r14.status || ""),
        amountCents: centsOf250(d402r14),
        paidCents311: Number.isInteger(d402r14.paidCents311)
          ? Number(d402r14.paidCents311) : 0,
        createdAt: typeof d402r14.createdAt === "string" ? d402r14.createdAt : undefined };
    }), amountCents234);
    if (amountCents234 > alloc402r14.totalRemaining)
      throw new Error("insufficient-available"); // i402r14 never reserve unallocatable money
    if (!ledgerSnap353.exists()) throw new Error("payout-ledger-not-seeded353"); // i353 admin syncs ledger first
    const ledger353 = ledgerSnap353.data();
    const ledgerGross353 = Number.isInteger(ledger353.grossCents353) ? Number(ledger353.grossCents353) : -1;
    const ledgerHeld353 = Number.isInteger(ledger353.heldCents353) ? Number(ledger353.heldCents353) : -1;
    if (ledgerGross353 < 0 || ledgerHeld353 < 0 || amountCents234 > ledgerGross353 - ledgerHeld353)
      throw new Error("insufficient-available"); // i353 ledger ceiling binds withdraw
    tx.set(ref, { amountCents: amountCents234, method: method234, account: account234,
      ...(typeof f.holderName === "string" && f.holderName ? { holderName: f.holderName.slice(0, 80) } : {}),
      ...(typeof f.reference === "string" && f.reference ? { reference: f.reference.slice(0, 40) } : {}),
      ownerUid: uid, status: "requested", idempotencyKey: key,
      grossCents234: ledgerGross353, // i353 admin-anchored ledger gross (rules equality)
      createdAt: serverTimestamp() });
    const counterBefore353 = Number.isInteger(u324.payoutReservedCents234) ? Number(u324.payoutReservedCents234) : integrity324.heldCents;
    tx.set(userRef, { payoutReservedCents234: counterBefore353 + amountCents234 },
      { merge: true }); // i353 exact increase (rules-bound)
    tx.set(doc(db, "payoutLedger353", uid),
      { heldCents353: ledgerHeld353 + amountCents234, updatedAt: serverTimestamp() }, { merge: true }); // i353
  }), 8000);
  return existedDoc ? { id, existed: true, doc: existedDoc } : { id, existed: false };
}
// i322 (0.3+0.4) THE only way money is marked sent: a receipt (TrxID +
// paidAt + BDT + FX snapshot + method + name-match + last-3 re-entry) is
// mandatory, paidCents322 accumulates, status flips to paid ONLY when
// cumulative == gross, remainder stays payable. Allocation to orders is
// for the delta only, in the same transaction.
// i402m pre-transfer payout claim: two admin sessions must never
// both send the same payout externally before a receipt exists.
// i402r9 DURABLE claim (ChatGPT debate): expiry must NEVER silently
// return an uncertain payout to payable — the first session may
// already have sent money externally. Another session is blocked at
// sheet-open AND record time regardless of claim age; release needs
// explicit confirm the transfer did NOT happen.
export async function claimPayout402(id: string, session402: string) {
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  let orphan402r18 = ""; // throw AFTER commit or the delete rolls back
  await timeout(runTransaction(db, async (tx) => {
    const ref402 = doc(db, "payoutClaims402", id);
    // i402r15 claim only a real pending-class payout: a stale card
    // claiming a paid/failed/missing payout left a durable orphan
    // claim that blocked nothing useful and polluted backup/audit.
    const paySnap402r15 = await tx.get(doc(db, "payoutRequests", id));
    const snap402 = await tx.get(ref402);
    if (!paySnap402r15.exists()
        || payoutStatus98(String(paySnap402r15.data().status || "")) !== "pending") {
      // i402r18 orphan claim on a paid/failed/missing payout was
      // unreachable (sheet never opens, force-release never shows):
      // clear it here — the payout can never be sent again, so the
      // claim guards nothing.
      if (snap402.exists()) tx.delete(ref402);
      orphan402r18 = paySnap402r15.exists()
        ? "payout-not-payable402r15" : "payout-not-found";
      return;
    }
    const now402 = Date.now();
    if (snap402.exists()) {
      const c402 = snap402.data();
      const held402r25 = String(c402.session402 || "");
      // i402r25 claim generation: session402 = "<pageLoad>.<sheetGen>".
      // Same page load re-claiming (sheet reopened) replaces its own
      // generation; a different page load is blocked, and the error
      // names the exact held generation so force-release can only
      // delete THAT claim, never a newer one.
      const sameLoad402r25 = held402r25.split(".")[0]
        === session402.split(".")[0] && held402r25 !== "";
      if (held402r25 !== session402 && !sameLoad402r25)
        throw new Error("payout-claimed402|" + held402r25); // i402r9 no expiry takeover
    }
    tx.set(ref402, { payoutId: id, session402,
      expiresMs402: now402 + 365 * 24 * 60 * 60e3 /* i402r9 durable */, updatedAt: serverTimestamp() });
  }), 8000);
  if (orphan402r18) throw new Error(orphan402r18); // i402r18
}
// i402r25 release deletes ONLY the exact sheet generation named:
// an old close-confirm resolving after the sheet reopened (new
// generation) can no longer release the live claim (double-send).
export async function releasePayoutClaim402(id: string, session402: string,
    confirmNotSent402r9 = false) {
  if (!confirmNotSent402r9) return; // i402r9 explicit confirm only
  try {
    const { db } = await import("@/lib/firebase");
    const { doc, runTransaction } = await import("firebase/firestore");
    await timeout(runTransaction(db, async (tx) => {
      const ref402 = doc(db, "payoutClaims402", id);
      const snap402 = await tx.get(ref402);
      if (snap402.exists()
          && String(snap402.data().session402 || "") === session402)
        tx.delete(ref402);
    }), 8000);
  } catch { /* i402r9 claim stays durable on failure */ }
}
// i402r9 explicit takeover release: caller MUST have confirmed with
// the owner that the earlier transfer did NOT happen.
export async function forceReleasePayoutClaim402r9(id: string,
    expectedSession402r25 = "") {
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction } = await import("firebase/firestore");
  // i402r25 conditional: only the claim generation the owner
  // confirmed about may be force-released. If a newer claim landed
  // meanwhile (another takeover already sending), refuse instead
  // of deleting it unconditionally.
  await timeout(runTransaction(db, async (tx) => {
    const ref402r25 = doc(db, "payoutClaims402", id);
    const snap402r25 = await tx.get(ref402r25);
    if (!snap402r25.exists()) return;
    if (expectedSession402r25
        && String(snap402r25.data().session402 || "") !== expectedSession402r25)
      throw new Error("payout-claimed402|"
        + String(snap402r25.data().session402 || ""));
    tx.delete(ref402r25);
  }), 8000);
}
// i402r25 own-claim test: exact sheet generation, or the page-load
// base that owns any of its sheet generations (status buttons
// outside the sheet pass the base).
export const claimOwns402r25 = (held: string, mine: string): boolean =>
  !!held && !!mine && (held === mine || held.startsWith(mine + "."));
export async function recordPayoutPayment322(id: string, input: ReceiptInput322,
  opts324?: { walletOverrideReason324?: string; fxOverrideReason376?: string;
    walletChangedReason378?: string; claimSession402?: string }) { // i378 request-vs-saved wallet ack
  // i324 (0.1) integrity mismatch = hard block, NO override exists.
  // i324 (0.5) wallet cooling blocks unless the owner overrides with a
  // written reason, audited in the SAME transaction. Suspended owner
  // and kill-switch payouts pause also block recording a payment.
  const { auth, db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp, collection, query, where, limit } = await import("firebase/firestore");
  const ref = doc(db, "payoutRequests", id);
  const receipt: PayoutReceipt322 = { trxId: normalizeTrx371(input.method, input.trxId), paidAt: input.paidAt, // i371 canonical stored
    bdtPaisa: input.bdtPaisa, fxRate: input.fxRate, method: input.method,
    usdCents: input.usdCents, nameMatch: input.nameMatch === true, accountLast3: input.accountLast3.trim().toLowerCase() }; // i353+i376 canonical tail
  try {
    await timeout(runTransaction(db, async (tx) => {
      const snap = await tx.get(ref); if (!snap.exists()) throw new Error("payout-not-found");
      const d = snap.data();
      const holdSnap343 = d.ownerUid ? await tx.get(doc(db, "promoterAdmin341", String(d.ownerUid))) : null; // i353 fail-closed
      if (holdSnap343?.exists() && holdSnap343.data().payoutHold343 === true)
        throw new Error("payout-hold343"); // i343 (2.4) admin hold blocks payment
      // i402m claim guard in-tx: another session's live claim blocks
      // recording (it may be sending externally right now).
      const claimSnap402 = await tx.get(doc(db, "payoutClaims402", id));
      // i402r15 receipt recording REQUIRES the sheet claim: an
      // unclaimed record (old cached client / direct call) bypassed
      // the two-session double-send guard entirely. Sheet flow
      // always claims first; missing claim = reopen the sheet.
      if (!claimSnap402.exists())
        throw new Error("payout-claim-required402r15");
      if (claimSnap402.exists()) {
        const c402 = claimSnap402.data();
        if (!claimOwns402r25(String(c402.session402 || ""),
            String(opts324?.claimSession402 || "")))
          throw new Error("payout-claimed402"); // i402r9 original session only, any age; i402r25 sheet generation
      }
      const st371 = payoutStatus98(String(d.status || "")); // i371 legacy variants too
      if (st371 === "paid") throw new Error("payout-terminal-paid268"); // completed/success/sent
      if (st371 === "failed") throw new Error("payout-terminal-failed309"); // failure/declined/...
      // i402r8 unknown status was payable (only paid/failed blocked):
      // money moves only from a known pending-class request.
      if (st371 !== "pending")
        throw new Error("payout-status-unknown402r8|"
          + `${String(d.status || "").slice(0, 40)}|${receipt.usdCents}`);
      const fxOverride376 = cutSafe384(String(opts324?.fxOverrideReason376 || "").trim(), 300);
      const createdMs376 = (() => { const t = d.createdAt as { toMillis?: () => number } | string | undefined;
        if (typeof t === "string") { const n = Date.parse(t); return Number.isNaN(n) ? null : n; }
        try { return t?.toMillis ? t.toMillis() : null; } catch { return null; } })();
      const errs = validateReceipt322(receipt, { method: String(d.method || ""), account: String(d.account || ""),
        enforceFx376: fxOverride376.length < 3, createdAtMs376: createdMs376 }); // i376
      if (errs.length) throw new Error(errs[0]);
      const gross = centsOf250(d);
      const already = payoutPaidCents322(d as never);
      let plan: ReturnType<typeof planPartialPay322>;
      try { plan = planPartialPay322(gross, already, receipt.usdCents); }
      catch (e377) { // i377 amounts shown on block, never generic
        if ((e377 as Error)?.message === "payout-overpay322")
          throw new Error(`payout-overpay322|${receipt.usdCents}|${gross - already}|${gross}|${already}`);
        throw e377;
      }
      const oldReceipts = Array.isArray(d.receipts322) ? (d.receipts322 as PayoutReceipt322[]) : [];
      if (oldReceipts.some((r) => normalizeTrx371(String(d.method || ""), String(r?.trxId || "")).toLowerCase()
          === receipt.trxId.toLowerCase())) // i371+i376 Binance case variant is the SAME TrxID
        throw new Error(`payout-duplicate-trxid322|${id}|${receipt.usdCents}`); // retry after timeout never double-allocates
      if (oldReceipts.length >= 20) throw new Error("payout-receipts-full322");
      const owner = typeof d.ownerUid === "string" ? d.ownerUid : "";
      if (!owner) throw new Error("payout-allocation-stale");
      // i324 ALL reads before ANY write: orders + payouts + user + kill.
      const txGet324 = tx.get as unknown as (q: unknown) =>
        Promise<{ docs: { id: string; data: () => Record<string, unknown> }[]; size: number }>;
      const oSnap = await txGet324(query(collection(db, "orders"), where("creatorUid", "==", owner), limit(1000)));
      const pSnap324 = await txGet324(query(collection(db, "payoutRequests"), where("ownerUid", "==", owner), limit(1000)));
      const uSnap324 = await tx.get(doc(db, "users", owner));
      const killSnap324 = await tx.get(doc(db, "siteConfig", "killSwitch324"));
      const trxKey353 = String(d.method || "") + "-" + hash311(normalizeTrx371(String(d.method || ""), receipt.trxId).toLowerCase()); // i371
      const trxSnap353 = await tx.get(doc(db, "payoutTrxIds353", trxKey353)); // i353 global TrxID uniqueness
      const ledgerSnap378 = await tx.get(doc(db, "payoutLedger353", owner)); // i378 anchor vs recomputed
      if (trxSnap353.exists()) // i376 ANY registry hit = already recorded (incl. same payout retry in another case)
        throw new Error(`payout-duplicate-trxid322|${String(trxSnap353.data().payoutId || "")}|${receipt.usdCents}`); // i377 existing payout shown
      if (oSnap.size >= 1000 || pSnap324.size >= 1000)
        throw new Error("payout-integrity-unverifiable324"); // truncated ledger never pays
      if (killPaused402(killSnap324.exists() ? killSnap324.data() : null, "payouts"))
        throw new Error("kill-switch-payouts324"); // i324 (2.3) owner paused payouts
      const u324 = uSnap324.exists() ? uSnap324.data() : {};
      if (u324.suspended === true) throw new Error("promoter-suspended-payout324"); // i324 unsuspend to pay
      const integrity324 = payoutIntegrity324({ declaredGrossCents: d.grossCents234,
        counterCents: u324.payoutReservedCents234,
        orders: oSnap.docs.map((x) => x.data()), payouts: pSnap324.docs.map((x) => x.data()),
        thisRemainingCents: gross - already });
      if (integrity324.mismatch) // i324 hard block, no override; i377 exact figures shown
        throw new Error(`payout-integrity-mismatch324|${integrity324.declaredGrossCents ?? -1}`
          + `|${integrity324.recomputedGrossCents}|${integrity324.heldCents}`
          + `|${integrity324.counterCents ?? -1}|${gross - already}|${receipt.usdCents}`);
      const tsMs324 = (v: unknown): number | null => {
        const t = v as { toMillis?: () => number } | string | undefined;
        if (typeof t === "string") { const n = Date.parse(t); return Number.isNaN(n) ? null : n; }
        try { return t?.toMillis ? t.toMillis() : null; } catch { return null; } };
      const cooling324 = walletCooling324({ changedAtMs: tsMs324(u324.walletChangedAt324),
        firstAtMs: tsMs324(u324.walletFirstAt324),
        changeCount: Number.isInteger(u324.walletChangeCount324) ? Number(u324.walletChangeCount324) : null,
        nowMs: Date.now() });
      const overrideReason324 = cutSafe384(String(opts324?.walletOverrideReason324 || "").trim(), 300);
      if (cooling324.cooling && overrideReason324.length < 3)
        throw new Error("wallet-cooling324"); // i324 (0.5) override needs a written reason
      const coolingOverride324 = cooling324.cooling && overrideReason324.length >= 3;
      // i378 ledger anchor must never claim MORE gross than orders
      // prove, and anchor held must equal recomputed held exactly
      // (every withdraw/pay/fail/sync maintains it). Anchor gross
      // BELOW recomputed is normal new earnings, not a block. Drift
      // blocks until the owner taps Ledger sync (repairs both).
      if (ledgerSnap378.exists()) {
        const anchor378 = ledgerSnap378.data();
        const ag378 = Number.isInteger(anchor378.grossCents353)
          ? Number(anchor378.grossCents353) : -1;
        const ah378 = Number.isInteger(anchor378.heldCents353)
          ? Number(anchor378.heldCents353) : -1;
        if (ag378 < 0 || ah378 < 0
            || ag378 > integrity324.recomputedGrossCents
            || ah378 !== integrity324.heldCents)
          throw new Error(`ledger-anchor-mismatch378|${ag378}`
            + `|${integrity324.recomputedGrossCents}|${ah378}`
            + `|${integrity324.heldCents}|${receipt.usdCents}`);
      }
      // i378 request account vs promoter's CURRENT saved wallet: a
      // wallet swapped after the request must be explicitly
      // acknowledged with a typed reason (audited in this tx) —
      // paying the stale request account blind is how drains land.
      const savedWallet378 = sanitizeWallet177(u324.payoutWallet177);
      const savedNum378 = savedWallet378.nums[String(d.method || "")] || "";
      const walletChanged378 = !!savedNum378
        && normDest150(String(d.method || ""), savedNum378)
          !== normDest150(String(d.method || ""), String(d.account || ""));
      const walletChangedReason378 =
        cutSafe384(String(opts324?.walletChangedReason378 || "").trim(), 300);
      if (walletChanged378 && walletChangedReason378.length < 3)
        throw new Error(`wallet-changed378|${maskAccount322(String(d.account || ""))}`
          + `|${maskAccount322(savedNum378)}|${receipt.usdCents}`);
      const rows = oSnap.docs.map((x) => { const od = x.data(); return {
        id: x.id, status: String(od.status || ""), amountCents: centsOf250(od),
        paidCents311: Number.isInteger(od.paidCents311) ? Number(od.paidCents311) : 0,
        createdAt: isoOf311(od.createdAt) }; });
      const res = allocatePayout311(rows, receipt.usdCents); // delta only
      if (res.totalRemaining < receipt.usdCents) // i377 exact figures shown
        throw new Error(`payout-allocation-stale|${receipt.usdCents}|${res.totalRemaining}|${integrity324.recomputedGrossCents}|${integrity324.heldCents}`);
      (tx as unknown as { create: (r: unknown, d: unknown) => void }).create(doc(db, "payoutTrxIds353", trxKey353),
        { payoutId: id, ownerUid: owner, method: String(d.method || ""), createdAt: serverTimestamp() }); // i353 create-only registry
      tx.set(doc(db, "payoutLedger353", owner), { uid: owner,
        grossCents353: integrity324.recomputedGrossCents, heldCents353: integrity324.heldCents,
        updatedAt: serverTimestamp() }, { merge: true }); // i353 admin re-anchors ledger at payment
      tx.update(ref, { status: plan.completes ? "paid" : "processing", // i322 paid only when paidCents == gross
        paidCents322: plan.newPaidCents, receipts322: [...oldReceipts, receipt],
        // i402r18 claim session stamped so rules can mirror the
        // claim guard on the receipt shape too (was: status moves
        // mirrored, receipt shape not — a stale tab could record a
        // second send while another session held the claim).
        claimSession402: String(claimSnap402.data().session402 || opts324?.claimSession402 || "").slice(0, 80), // i402r25 stamp held generation (rules mirror)
        updatedAt: serverTimestamp() });
      if (!Number.isInteger(u324.payoutReservedCents234)
          && uSnap324.exists()) // i324 legacy counter seeded exact; i402r43 never mint a counter-only zombie users doc for a deleted promoter (payment itself unchanged)
        tx.update(doc(db, "users", owner), { payoutReservedCents234: integrity324.heldCents });
      // i402r15 every recorded payment audits IN this tx (was:
      // page logAudit after commit — a dead tab lost the audit
      // for real money). Deterministic id = retry-safe.
      tx.set(doc(db, "auditLogs", `audit-payout-pay402r15-${hash311(id + "|" + receipt.trxId)}`),
        { actorUid: auth.currentUser?.uid || "admin", actor: "admin",
          action: plan.completes ? "payout.paid" : "payout.partial",
          target: id.slice(0, 160),
          detail: cutSafe384(`${receipt.usdCents}c ${receipt.method} ${maskAccount322(String(d.account || ""))} Trx ${maskTrx322(receipt.trxId)} paid ${plan.newPaidCents}c of ${gross}c`, 500),
          createdAt: serverTimestamp() });
      if (fxOverride376.length >= 3) // i376 BDT/FX mismatch override audited in-tx
        tx.set(doc(db, "auditLogs", `audit-fx-override376-${hash311(id + "|" + receipt.trxId)}`),
          { actorUid: auth.currentUser?.uid || "admin", actor: "admin",
            action: "payout.fx-mismatch-override376", target: id.slice(0, 160),
            detail: cutSafe384(`${fxOverride376} · ${receipt.usdCents}c @${receipt.fxRate} = ${receipt.bdtPaisa} paisa`, 500),
            createdAt: serverTimestamp() });
      if (walletChanged378) // i378 wallet-changed ack audited in-tx, masked
        tx.set(doc(db, "auditLogs", `audit-wallet-changed378-${hash311(id + "|" + receipt.trxId)}`),
          { actorUid: auth.currentUser?.uid || "admin", actor: "admin",
            action: "payout.wallet-changed-ack378", target: id.slice(0, 160),
            detail: cutSafe384(`${walletChangedReason378} · request ${maskAccount322(String(d.account || ""))}`
              + ` · saved ${maskAccount322(savedNum378)} · ${receipt.usdCents}c`, 500), // i384 cap whole detail (rules 500)
            createdAt: serverTimestamp() });
      if (coolingOverride324) // i324 override audit in the SAME transaction
        tx.set(doc(db, "auditLogs", `audit-wallet-override324-${hash311(id + "|" + receipt.trxId)}`),
          { actorUid: auth.currentUser?.uid || "admin", actor: "admin",
            action: "payout.wallet-cooling-override324", target: id.slice(0, 160),
            detail: cutSafe384(overrideReason324, 500), createdAt: serverTimestamp() });
      for (const a of res.alloc)
        tx.update(doc(db, "orders", a.id), { paidCents311: a.newPaidCents,
          lastPayoutId311: id, status: a.fullyPaid ? "paid" : "pending payment",
          updatedAt: serverTimestamp() });
    }), 8000);
  } catch (e) {
    // i322 tolerant deploy window: new client + not-yet-published rules =
    // clean denial, nothing written (atomic tx). Tell owner what to do.
    if ((e as { code?: string })?.code === "permission-denied")
      throw new Error("payout-receipt-rules-pending322");
    throw e;
  }
}
export async function updatePayoutStatus98(id: string, status: string, opts402?: { typedOverride402?: string; claimSession402?: string }) { // i402r12 claim session
  // i234 failed transition releases the reservation counter atomically.
  // i322 (0.3) bare mark-paid is SEALED: money-sent goes through
  // recordPayoutPayment322 with a mandatory receipt. An old cached
  // client calling paid here fails cleanly and writes nothing; after
  // the i322 rules publish, rules deny the same write server-side.
  if (status.toLowerCase() === "paid") throw new Error("payout-receipt-required322");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp, collection, query, where, limit } = await import("firebase/firestore");
  const ref = doc(db, "payoutRequests", id);
  if (!["requested","processing","approved","failed","returned","rejected","cancelled","canceled"].includes(status.toLowerCase()))
    throw new Error("invalid-payout-status"); // i250 closed status enum (paid removed i322)
  await timeout(runTransaction(db, async (tx) => {
    // i250 ALL reads before ANY write (Firestore transaction rule).
    const snap = await tx.get(ref); if (!snap.exists()) throw new Error("payout-not-found");
    const d = snap.data();
    // i402r12 mark-failed must not bypass a payout claim: another
    // session may already have sent money externally; failing here
    // returns the balance for a second send. Own session only;
    // same-session fail deletes its own claim in this tx below.
    // Rules mirror: failed-class move needs no claim, or
    // claimSession402 matching the claim doc.
    const claimSnap402r12 = await tx.get(doc(db, "payoutClaims402", id));
    // i402r15 parity: ANY status move (processing included) by a
    // non-claimant session blocks — flipping a claimed payout to
    // processing under the sender hid the in-flight state.
    if (claimSnap402r12.exists()
        && !claimOwns402r25(String(claimSnap402r12.data().session402 || ""),
            String(opts402?.claimSession402 || ""))) // i402r25 own sheet generation
      throw new Error("payout-claimed402");
    const wasFailed = payoutStatus98(String(d.status || "")) === "failed"; // i371 legacy failure/declined terminal
    const nowFailed = ["failed", "returned", "rejected", "cancelled", "canceled"].includes(status.toLowerCase());
    // i268/i322 paid is terminal (receipt-sealed); failed is terminal.
    if (payoutStatus98(String(d.status || "")) === "paid") // i371 completed/success/sent never re-failed
      throw new Error("payout-terminal-paid268");
    if (wasFailed && !nowFailed) throw new Error("payout-terminal-failed309"); // i309 balance already returned, resurrecting can double-pay
    // i402m unknown status + money evidence: receipts/paid-so-far mean
    // money may already have moved under a spelling we do not know.
    // Marking failed returns the remainder = double-pay risk, and
    // canonicalising a fully-paid unknown makes it payable again.
    // Both need a typed override (owner types FAIL in admin).
    const paidEv402 = payoutPaidCents322(d as never);
    const receipts402 = Array.isArray(d.receipts322) && d.receipts322.length > 0;
    if (payoutStatus98(String(d.status || "")) === "unknown"
        && (receipts402 || paidEv402 > 0)
        && opts402?.typedOverride402 !== "FAIL")
      throw new Error("payout-unknown-receipts402");
    if (payoutStatus98(String(d.status || "")) === "unknown"
        && centsOf250(d) > 0 && paidEv402 >= centsOf250(d)
        && !nowFailed)
      throw new Error("payout-terminal-paid268"); // fully paid: never payable again
    const release250 = !wasFailed && nowFailed && typeof d.ownerUid === "string";
    const uRef = release250 ? doc(db, "users", d.ownerUid as string) : null;
    // i324 (0.1) counter is rewritten to the EXACT recomputed held
    // after this failure (failed partial holds only the sent part,
    // i322 0.4) — a drifted/inflated counter heals here, never carries.
    const txGet371 = tx.get as unknown as (q: unknown) =>
      Promise<{ docs: { id: string; data: () => Record<string, unknown> }[]; size: number }>;
    const pSnap324 = release250 ? await txGet371(
      query(collection(db, "payoutRequests"), where("ownerUid", "==", d.ownerUid), limit(1000))) : null;
    const oSnap371 = release250 ? await txGet371( // i371 ledger gross recomputed, full shape
      query(collection(db, "orders"), where("creatorUid", "==", d.ownerUid), limit(1000))) : null;
    // i402r43 counter mirror is update-only (see write below)
    const uSnap402r43 = uRef ? await tx.get(uRef) : null;
    // i374 truncated set must never rewrite counter/ledger (heal would corrupt)
    if ((pSnap324 && pSnap324.size >= 1000) || (oSnap371 && oSnap371.size >= 1000))
      throw new Error("payout-integrity-unverifiable324");
    tx.update(ref, { status, updatedAt: serverTimestamp(),
      // i402r12 rules read this to match the claim doc pre-write;
      // written only on failed-class moves, never on processing
      ...((nowFailed || claimSnap402r12.exists()) && opts402?.claimSession402
        ? { claimSession402: String(claimSnap402r12.exists()
            ? claimSnap402r12.data().session402 || opts402.claimSession402
            : opts402.claimSession402).slice(0, 80) } : {}) }); // i402r25 stamp held generation // i402r15 session written when a claim exists (rules mirror); unclaimed moves stay old-rules compatible
    if (nowFailed && claimSnap402r12.exists())
      tx.delete(doc(db, "payoutClaims402", id)); // i402r12 own claim consumed by the fail
    if (uRef && release250 && pSnap324) {
      const heldAfter324 = pSnap324.docs.reduce((sum, x) => sum + payoutHeldCents322(
        (x.id === id ? { ...x.data(), status } : x.data()) as never), 0);
      if (uSnap402r43?.exists()) // i402r43 deleted promoter: no counter-only zombie users doc; release/ledger still exact
        tx.update(uRef, { payoutReservedCents234: heldAfter324 });
      const integ371 = payoutIntegrity324({ orders: (oSnap371?.docs || []).map((x) => x.data()),
        payouts: pSnap324.docs.map((x) => x.id === id ? { ...x.data(), status } : x.data()) });
      tx.set(doc(db, "payoutLedger353", String(d.ownerUid)),
        { uid: String(d.ownerUid), grossCents353: integ371.recomputedGrossCents,
          heldCents353: heldAfter324, updatedAt: serverTimestamp() },
        { merge: true }); // i371 legacy ledger gets FULL shape, never held-only
    }
  }), 8000);
}

// ---- Iteration 7: site config, admin bootstrap claims, public health ----
// siteConfig/announcement: public read, admin write (rules file updated;
// redeploy rules in Firebase console for server-wide banner + claims).
export type Announcement381 = { on: boolean; text: string;
  expiresAt342?: string; target342?: string };
// i381 doc-missing vs fetch-failed are different truths (admin must
// not show "unknown" for never-saved, nor "OFF" for a failed load
// that may hide a live banner). expired381 = saved ON but past its
// Dhaka expiry date. fetchAnnouncement keeps the old null contract
// for banner/health consumers.
// i402r13 expired-aware CAS: value.on is the EFFECTIVE state
// (expired stored-ON reads off), so CAS must compare the RAW
// stored on/expiry/target — comparing effective-off against
// stored-on bricked Turn on/off forever after an expiry. A save
// whose desired state already equals stored (ambiguous-timeout
// retry) passes; any other drift in on/text/expiry/target blocks.
export function announcementCasOk402r13(
    cur: { on: boolean; text: string; expiresAt342: string;
      target342: string },
    expected: { on?: boolean; text?: string;
      expiresAt342?: string; target342?: string },
    desired: { on: boolean; text: string; expiresAt342: string;
      target342: string }): boolean {
  if (cur.on === desired.on && cur.text === desired.text
      && cur.expiresAt342 === desired.expiresAt342
      && cur.target342 === desired.target342) return true;
  return (expected.on === undefined || cur.on === expected.on)
    && (expected.text === undefined || cur.text === expected.text)
    && (expected.expiresAt342 === undefined
      || cur.expiresAt342 === expected.expiresAt342)
    && (expected.target342 === undefined
      || cur.target342 === expected.target342);
}
export async function fetchAnnouncementState381(): Promise<{
    kind: AnnouncementKind381; value: Announcement381 | null;
    expired381: boolean; invalidExpiry390?: boolean;
    targetInvalid390?: boolean; rawOn402r13: boolean }> {
  try {
    const { db } = await import("@/lib/firebase");
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await timeout(getDoc(doc(db, "siteConfig", "announcement")), 4000);
    if (!snap.exists()) return { kind: "missing", expired381: false,
      rawOn402r13: false, // i402r13 raw stored state for CAS
      value: { on: false, text: "", expiresAt342: "", target342: "all" } };
    const d = snap.data(); const exp = String(d.expiresAt342 || "");
    // i368 expiry is an Asia/Dhaka calendar date, enforced here for
    // every consumer (banner + admin + health), never UTC-shifted.
    // i390 an impossible date (2026-13-99) never string-expires:
    // fail closed (banner off) and flag it; unknown target fails
    // closed to verified-only instead of leaking to all.
    const invalidExpiry390 = !!exp && !validDate390(exp);
    const tgt390 = announcementTarget390(d.target342);
    const expired381 = d.on === true && !!exp
      && (invalidExpiry390 || exp < todayDhaka314());
    return { kind: "live", expired381, invalidExpiry390,
      rawOn402r13: d.on === true, // i402r13 expired ON is still stored ON
      targetInvalid390: tgt390.invalid,
      value: { on: d.on === true && !expired381, text: String(d.text || ""),
        expiresAt342: exp, target342: tgt390.target } };
  } catch { return { kind: "failed", value: null, expired381: false,
    rawOn402r13: false }; }
}
export async function fetchAnnouncement(): Promise<Announcement381 | null> {
  const s381 = await fetchAnnouncementState381();
  return s381.kind === "live" ? s381.value : null;
}
// i392 exact announcement audience counts (aggregation, 1 read
// each); failure = null = "count unknown", never loaded-page size.
export async function fetchAnnouncementAudience392():
    Promise<{ users: number | null; verified: number | null }> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const cnt392 = async (col: string, cons: unknown[] = []) => {
    try { return (await timeout(fs.getCountFromServer(
      fs.query(fs.collection(db, col), ...(cons as never[])))))
      .data().count; } catch { return null; } };
  const [users, verified] = await Promise.all([
    cnt392("users"),
    cnt392("creators", [fs.where("verified", "==", true)])]);
  return { users, verified };
}
// i402r34 exact waiting applications for ONE campaign (Close/Pause
// confirm): server count over campaignId + the canonical waiting
// spellings (same set as appStatus387 / counts / triage), chunked
// under the 30-value `in` cap. Any chunk failing = null = unknown,
// never a partial sum and never a false 0. Uses the existing
// applications campaignId+status composite index; no new index.
// Read-only: no auto-reject, no notify (owner decision pending).
export async function fetchCampaignWaitingCount402r34(
    campaignId: string): Promise<number | null> {
  if (!campaignId) return null;
  try {
    const { db } = await import("@/lib/firebase");
    const fs = await import("firebase/firestore");
    const variants402r34 = expandedStatusVariants402r9(
      ["applied", "pending", "shortlisted", "waiting", "new"]);
    const chunks402r34: string[][] = [];
    for (let i = 0; i < variants402r34.length; i += 30)
      chunks402r34.push(variants402r34.slice(i, i + 30));
    const counts402r34 = await Promise.all(chunks402r34.map(
      async (chunk402r34): Promise<number | null> => {
        try {
          const snap402r34 = await timeout(fs.getCountFromServer(
            fs.query(fs.collection(db, "applications"),
              fs.where("campaignId", "==", campaignId),
              fs.where("status", "in", chunk402r34)) as never));
          const n402r34 = snap402r34.data().count;
          return Number.isInteger(n402r34) && n402r34 >= 0
            ? n402r34 : null;
        } catch { return null; }
      }));
    if (counts402r34.some((n) => n === null)) return null;
    return counts402r34.reduce<number>((a, n) => a + (n as number), 0);
  } catch { return null; }
}
export async function saveAnnouncement(on:boolean, text:string, opts342?: { expiresAt342?: string; target342?: string; expectedOn402r11?: boolean; expectedText402r11?: string; expectedExpires402r13?: string; expectedTarget402r13?: string }) {
  // i368 a past expiry can never be saved as ON (banner would be born
  // dead while admin shows ON); invalid date strings rejected too.
  const exp368 = String(opts342?.expiresAt342 || "").slice(0, 10);
  if (exp368 && !validDate390(exp368)) throw new Error("announcement-expiry-invalid368"); // i390 real calendar date
  if (on && exp368 && exp368 < todayDhaka314()) throw new Error("announcement-expiry-past368");
  // i380 over-limit text is rejected, never silently truncated to
  // 300 (owner saw the full draft, promoters saw a cut sentence).
  if (text.trim().length > ANNOUNCEMENT_MAX380)
    throw new Error("announcement-too-long380");
  if (opts342?.target342
      && !["all", "promoters", "verified"].includes(opts342.target342))
    throw new Error("announcement-target-invalid390"); // i390 never coerce to all
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => { // i402r11 CAS
    const ref402r11 = doc(db, "siteConfig", "announcement");
    if (opts342?.expectedOn402r11 !== undefined) {
      const cur402r11 = await tx.get(ref402r11);
      const curD402r13 = cur402r11.exists() ? cur402r11.data() : {};
      // i402r13 CAS over RAW on + text + expiry + target (target
      // normalised the same way fetch does, so an invalid stored
      // target compares as its effective verified-only form)
      if (!announcementCasOk402r13(
        { on: curD402r13.on === true,
          text: String(curD402r13.text || ""),
          expiresAt342: String(curD402r13.expiresAt342 || "").slice(0, 10),
          target342: announcementTarget390(curD402r13.target342).target },
        { on: opts342.expectedOn402r11,
          text: opts342.expectedText402r11,
          expiresAt342: opts342.expectedExpires402r13,
          target342: opts342.expectedTarget402r13 },
        { on, text: text.trim(),
          expiresAt342: String(opts342?.expiresAt342 || "").slice(0, 10),
          target342: opts342?.target342 || "all" }))
        throw new Error("announcement-changed402r11");
    }
    tx.set(ref402r11, { on, text: text.trim(),
      expiresAt342: String(opts342?.expiresAt342 || "").slice(0, 10),
      target342: opts342?.target342 || "all", updatedAt: serverTimestamp() }, { merge: true });
  }), 8000);
}
// i324 (2.3) adminClaims grant path REMOVED: there is no admin
// application, request or approval anywhere. The sole admin is the
// verified owner Gmail (isOwnerAdmin324 / rules isAdmin). Any legacy
// adminClaims docs are deny-all in rules and grant nothing.
// i324 (2.3) kill switch: owner pauses applies / withdraws / payouts
// separately (siteConfig/killSwitch324, public read, admin write).
// Every money/apply transaction re-reads it fresh — a stale UI can
// never slip past a pause. i402r12 missing/malformed doc = money
// legs PAUSED (fail-closed); only explicit false opens a leg.
export async function fetchKillSwitch324(): Promise<KillSwitch324> {
  const { db } = await import("@/lib/firebase");
  const { doc, getDoc } = await import("firebase/firestore");
  const snap = await timeout(getDoc(doc(db, "siteConfig", "killSwitch324")), 4000);
  const kd402 = snap.exists() ? snap.data() : null;
  return { applies: killPaused402(kd402, "applies"), withdraws: killPaused402(kd402, "withdraws"), payouts: killPaused402(kd402, "payouts") };
}
export async function saveKillSwitch324(next: KillSwitch324, onlyKey374?: keyof KillSwitch324) {
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  // i374 fresh-read transaction; single-key toggle can never reopen
  // another leg from stale UI state
  await timeout(runTransaction(db, async (tx) => {
    const ref = doc(db, "siteConfig", "killSwitch324");
    const raw402r12 = (await tx.get(ref)).data() || null;
    // i402r12 fail-closed preserve: current legs FAIL-CLOSED
    // (killPaused402), never the tolerant normalise: toggling one
    // leg on a missing/malformed doc used to write explicit false
    // to the other money legs, silently REOPENING withdraws/payouts.
    // Full save likewise: a leg opens only on explicit false in
    // `next` (== killPaused402(next, leg)); single-key save coerces
    // the toggled leg the same way instead of writing it raw.
    const cur402r12: KillSwitch324 = {
      applies: killPaused402(raw402r12, "applies"),
      withdraws: killPaused402(raw402r12, "withdraws"),
      payouts: killPaused402(raw402r12, "payouts") };
    const merged = onlyKey374
      ? { ...cur402r12, [onlyKey374]: onlyKey374 === "applies"
          ? next.applies === true : next[onlyKey374] !== false }
      : { applies: next.applies === true,
          withdraws: next.withdraws !== false,
          payouts: next.payouts !== false };
    tx.set(ref, { ...merged, updatedAt: serverTimestamp() }, { merge: true });
  }), 8000);
}
// i324 (0.2) admin-only proof correction on a FROZEN order: reason is
// mandatory, the corrected link appends a version (by="admin") and the
// admin page act() helper writes the audit entry. Promoters can never
// call this — rules orders update is admin-or-owner-scoped and the
// owner scope excludes proofVersions324/frozen proof fields.
export async function adminCorrectProof324(orderId: string, link: string, reason: string, dupOverrideReason377 = "", paidAck402r27 = "") { // i377 registry; i402r27 P9 paid typed ack
  const cleanLink324 = link.trim().slice(0, 500);
  if (!/^https:\/\/[^\s]+$/.test(cleanLink324)) throw new Error("proof-correction-link324");
  if (reason.trim().length < 3) throw new Error("proof-correction-reason324");
  const { auth, db } = await import("@/lib/firebase");
  const me324 = auth.currentUser;
  if (!isOwnerAdmin324(me324?.email, me324?.emailVerified)) throw new Error("admin-only324");
  const { doc, runTransaction, serverTimestamp, collection, query, where, limit } = await import("firebase/firestore"); // i402r27 open-payout check
  let creator371 = "";
  await timeout(runTransaction(db, async (tx) => {
    const snap = await tx.get(doc(db, "orders", orderId));
    if (!snap.exists()) throw new Error("order-not-found");
    const d = snap.data();
    creator371 = String(d.creatorUid || ""); // i371
    if (!proofFrozen324(String(d.status || "")))
      throw new Error("proof-not-frozen362"); // i362 correction only on frozen proof
    // i402r27 P9: correcting onto a NEW post must not silently carry
    // the old post's counted views/amount (incl. already-paid money)
    // onto it. The correction resets views+amount to 0 and returns
    // the order to proof review for re-verification; paid orders
    // additionally need the typed ack naming the paid amount, and a
    // disputed order / open payout request blocks the reset outright
    // (dispute freeze + reservation truth must not be rewritten).
    const prevViews402r27 = typeof d.countedViews === "number" && Number.isFinite(d.countedViews) ? d.countedViews : 0;
    const prevAmount402r27 = centsOf250(d);
    const prevPaid402r27 = Number.isInteger(d.paidCents311) ? Number(d.paidCents311) : 0;
    if (String(d.status || "").toLowerCase().includes("disput"))
      throw new Error(`proof-correction-disputed402r27|${prevViews402r27}|${prevAmount402r27}|${prevPaid402r27}`);
    if (prevPaid402r27 > 0
        && paidAck402r27.trim() !== `RESET ${(prevPaid402r27 / 100).toFixed(2)}`)
      throw new Error(`proof-correction-paid-ack402r27|${prevViews402r27}|${prevAmount402r27}|${prevPaid402r27}`);
    if (prevAmount402r27 > 0 && String(d.creatorUid || "")) {
      const txGet402r27 = tx.get as unknown as (q: unknown) =>
        Promise<{ docs: { data: () => Record<string, unknown> }[]; size: number }>;
      const pSnap402r27 = await txGet402r27(query(collection(db, "payoutRequests"),
        where("ownerUid", "==", String(d.creatorUid)), limit(1000)));
      if (pSnap402r27.size >= 1000) throw new Error("payout-integrity-unverifiable324");
      if (openPayoutRemaining376(pSnap402r27.docs.map((x) => x.data())) > 0)
        throw new Error(`proof-correction-payout-open402r27|${prevViews402r27}|${prevAmount402r27}|${prevPaid402r27}`);
    }
    const curLink362 = String((d.proof as Record<string, unknown> | undefined)?.liveLink || d.proofLink || "");
    // i402r36 same-post check covers EVERY submitted link, not only
    // the primary: correcting onto video #2 was a silent no-op reset.
    const newFp402r36 = proofFingerprint378(cleanLink324);
    if (curLink362.trim() === cleanLink324
        || (newFp402r36 && proofLinksOf402(d).some((l) =>
          proofFingerprint378(l.url) === newFp402r36)))
      throw new Error("proof-correction-same362"); // i362 no-op correction is an error, not a version
    // i377+i378 registry follows the correction: new link must not
    // belong to another order (block/override). The OLD proof's claim
    // is deliberately NOT deleted or released (i378): it stays claimed
    // forever so the corrected-away post can never be paid again on
    // another order; legitimate reuse needs the audited override.
    const newCanonical377 = canonicalProofUrl338(cleanLink324);
    const newFingerprint378 = proofFingerprint378(cleanLink324);
    if (!newCanonical377 || !newFingerprint378)
      throw new Error("proof-link-required377");
    const newReg377 = await readProofRegistry377(tx as never, db, doc as never,
      newCanonical377, newFingerprint378);
    const versions324 = appendProofVersion324(d.proofVersions324, {
      link: cleanLink324,
      screenshot: String((d.proof as Record<string, unknown> | undefined)?.screenshotLink || ""),
      at: new Date().toISOString(), by: "admin",
      reason402r19: cutSafe384(reason.trim(), 500),
      prevViews402r27, prevAmountCents402r27: prevAmount402r27,
      prevPaidCents402r27: prevPaid402r27 }); // i402r19+i402r27 P9 reset evidence commits WITH the correction
    // i402r36 correction replaces the WHOLE link set: the old
    // proofLinks array survived, so card/approve/author/registry
    // kept judging the OLD videos while proofLink showed the new
    // post. New set = the one corrected link, views 0 (unparseable
    // legacy link: empty list, proofLinksOf402 falls back to truth).
    const correctedLinks402r36 = normalizeProofLinks402(
      [{ url: cleanLink324 }]);
    const proofObj362 = (d.proof && typeof d.proof === "object")
      ? { ...(d.proof as Record<string, unknown>), liveLink: cleanLink324,
          links402: correctedLinks402r36 } : undefined;
    applyProofRegistry377(tx as never, db, doc as never, serverTimestamp,
      newReg377, { orderId, creatorUid: String(d.creatorUid || ""),
        campaignId: String(d.campaignId || ""), amountCents: 0, // i402r27 P9 new post starts unverified
        views: 0,
        canonical: newCanonical377, fingerprint: newFingerprint378,
        overrideReason: dupOverrideReason377,
        actorUid: me324?.uid || "admin" }); // i377 throws on other-order duplicate
    tx.update(doc(db, "orders", orderId), { proofLink: cleanLink324,
      proofLinks: correctedLinks402r36, // i402r36 old videos never ride along
      ...(proofObj362 ? { proof: proofObj362 } : {}), // i362 liveLink corrected too (UI reads it first)
      // i402r27 P9 reset: old views/amount never ride onto the new
      // post; re-verify from proof review. paidCents311 stays as the
      // money-out record (typed ack above); proofApprovedAt cleared.
      status: "proof submitted", countedViews: 0, amountCents: 0, amount: 0,
      // i402r27 rules orderMoneyGuard338: counted views may go DOWN
      // only inside a recount-history append that does not raise the
      // amount — record the reset there or rules deny the correction.
      recountHistory385: [...(Array.isArray(d.recountHistory385)
          ? d.recountHistory385 as unknown[] : []).slice(-19),
        { status: "proof-correction402r27",
          note: cutSafe384(reason.trim(), 500),
          at: new Date().toISOString(),
          prevStatus: String(d.status || ""),
          prevAmountCents386: prevAmount402r27, newAmountCents386: 0,
          prevViews402r19: prevViews402r27, newViews402r19: 0 }],
      proofApprovedAt308: "", proofSubmittedAt402: serverTimestamp(),
      proofVersions324: versions324, updatedAt: serverTimestamp() });
  }), 8000);
  if (creator371) { // i371 correction re-anchors ledger truth
    try { await syncPayoutLedger353(creator371); }
    catch { throw new Error("ledger-sync-failed362"); } // correction saved, ledger stale
  }
}
// Public health probe used by /status self-test: campaigns+reviews are
// public-read in rules; private collections must stay denied to guests.
export async function fetchPublicHealth():Promise<{campaigns:boolean;promoters:boolean;announcement:boolean}>{
  const probe=async(col:string)=>{ try{
    const { db } = await import("@/lib/firebase");
    const { collection,getDocs,query,limit } = await import("firebase/firestore");
    await timeout(getDocs(query(collection(db,col),limit(1))),5000); return true;
  }catch{ return false; } };
  // i278 promoters probe must constrain publicVisible (rules are not filters)
  const promoters=await (async()=>{ try{
    const { db } = await import("@/lib/firebase");
    const { collection,getDocs,query,where,limit } = await import("firebase/firestore");
    await timeout(getDocs(query(collection(db,"creators"),where("publicVisible","==",true),limit(1))),5000); return true;
  }catch{ return false; } })();
  const campaigns=await probe("campaigns");
  const announcement=(await fetchAnnouncement())!==null;
  return {campaigns,promoters,announcement};
}

// ---- Iteration 9: guest reports, admin audit log ----
// Reports: anyone (guest included) may file; receipt reference is the doc id
// (long random, keep private). Rules additions for `reports` + `auditLogs`
// are in firestore.rules — REDEPLOY NEEDED in Firebase console before server
// sync works; until then writes are denied and UI keeps an honest local copy.
export type ReportDoc = { id: string; targetType: string; targetId: string; targetName: string;
  reason: string; detail: string; evidenceLink: string; contact: string; blockRequested: boolean;
  urgency?: string; freezeRequested?: boolean; // i314 admin must see urgent_money/freeze flags
  status: string; reporterUid: string; when: string; createdAt?: string; updatedAt?: string };
function mapReport(id: string, d: Record<string, unknown>): ReportDoc {
  const s = (k: string) => String(d[k] || "");
  return { id, targetType: s("targetType"), targetId: s("targetId"), targetName: s("targetName"),
    reason: s("reason"), detail: s("detail"), evidenceLink: linkValueNorm402r52(d.evidenceLink) || "", contact: s("contact"), // i402r52 trim/blank-drop
    blockRequested: d.blockRequested === true, urgency: s("urgency") || "normal",
    freezeRequested: d.freezeRequested === true,
    status: reportStatus390(d.status), // i390 canonical variants
    reporterUid: searchTraceNorm402r48(d.reporterUid) || "", // i402r48 trim/blank-drop
    when: (d.createdAt as { toDate?: () => Date })?.toDate ? (d.createdAt as { toDate: () => Date }).toDate().toLocaleDateString("en-GB") : "",
    createdAt: isoOf311(d.createdAt) || undefined,
    updatedAt: isoOf311(d.updatedAt) || undefined }; // i402 recent-activity sort
}
export function newReportRef(): string {
  const c = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; let r = "RPT-";
  const buf = new Uint32Array(10); crypto.getRandomValues(buf);
  for (const n of buf) r += c[n % c.length];
  return r;
}
export async function createReportDoc(ref: string, _reporterUid: string, f: Record<string, unknown>) {
  const { auth, db } = await import("@/lib/firebase");
  const { doc, writeBatch, serverTimestamp } = await import("firebase/firestore");
  // i234 signed-in reporterUid comes from Auth (unspoofable); guest = "guest".
  const reporterUid = auth.currentUser?.uid || "guest";
  const clean = { targetType: ["promoter","campaign","order","other"].includes(String(f.targetType)) ? String(f.targetType) : "other", // i278 promoter-only allowlist, legacy creator never stored targetId: String(f.targetId || "").slice(0, 160),
    targetName: String(f.targetName || "").slice(0, 160), reason: String(f.reason || "").slice(0, 199),
    detail: String(f.detail || "").slice(0, 3999), evidenceLink: String(f.evidenceLink || "").slice(0, 500),
    contact: String(f.contact || "").slice(0, 160), blockRequested: f.blockRequested === true,
    urgency: ["normal", "urgent_money", "urgent_safety"].includes(String(f.urgency)) ? String(f.urgency) : "normal", // i278 producer values preserved, rules match
    freezeRequested: f.freezeRequested === true };
  // i287 privacy split: full report (detail/contact/evidence) is private;
  // only a minimal status doc is readable by receipt-reference holders.
  const batch = writeBatch(db);
  batch.set(doc(db, "reports", ref), { ...clean, reporterUid, status: "open", createdAt: serverTimestamp() });
  batch.set(doc(db, "reportStatus", ref), { targetType: clean.targetType, reason: clean.reason, status: "open", createdAt: serverTimestamp() });
  await timeout(batch.commit(), 8000);
  return ref;
}
export async function fetchReportStatus(ref: string): Promise<ReportDoc | null> {
  try {
    const { db } = await import("@/lib/firebase");
    const { doc, getDoc } = await import("firebase/firestore");
    const id = ref.trim().toUpperCase();
    if (!/^RPT-[A-Z0-9]{10}$/.test(id)) return null; // i287 never probe arbitrary doc ids
    const snap = await timeout(getDoc(doc(db, "reportStatus", id)), 5000);
    return snap.exists() ? mapReport(snap.id, snap.data()) : null;
  } catch { return null; }
}
// i329 (0.9) reports: open/under-review segment first, ordered, 50/page.
export async function fetchAdminReports(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<ReportDoc>> {
  return adminPage329({ col: "reports",
    actionable: { field: "status", values: expandedStatusVariants402r9(["open", "under review", "new", "pending", "reviewing", "in review"]) }, // i402r19 counts/triage parity
    map: (id, d) => mapReport(id, d), key: (r) => r.id,
    sort: (a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1)
      || byCreatedAsc311(a, b) }, cursor329); // i311
}
export async function setReportStatus(id: string, status: string,
    expected390?: string) {
  if (!["open", "under-review", "action-taken", "dismissed"].includes(status)) throw new Error("report-status-invalid313");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  // i390 compare-and-set: a stale tab silently overwrote a newer
  // decision; same-status click now resyncs the public doc with
  // FULL public fields (a missing reportStatus was recreated
  // sparse — reason/target/createdAt lost in the public view).
  await timeout(runTransaction(db, async (tx) => {
    const ref = doc(db, "reports", id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("report-missing390");
    const d = snap.data() as Record<string, unknown>;
    if (expected390 !== undefined
        && reportStatus390(d.status) !== reportStatus390(expected390)
        && reportStatus390(d.status) !== status)
      throw new Error("report-status-changed390");
    tx.update(ref, { status, updatedAt: serverTimestamp() });
    tx.set(doc(db, "reportStatus", id), { status,
      targetType: String(d.targetType || "other"),
      reason: String(d.reason || ""),
      ...(d.createdAt ? { createdAt: d.createdAt } : {}),
      updatedAt: serverTimestamp() }, { merge: true });
  }), 8000);
}
// i391 report block/freeze EXECUTION. Until now "action-taken" was
// status-only: a freeze/block request changed nothing on the target
// and the owner was never shown the target's amounts. Resolution is
// read-only and fail-closed (guest-typed targetId is untrusted):
// promoter by uid doc, else username registry, else a UNIQUE
// creators username match (2+ = ambiguous, no action); campaign /
// order by exact doc id. Amounts are bounded reads with a 501
// sentinel — partial is labelled, never presented as a total.
export type ReportTarget391 = { kind: string; id: string;
  found: boolean; ambiguous: boolean; uid: string; name: string;
  username: string; status: string; suspended: boolean;
  payoutHold: boolean; strikes: number;
  availGrossCents: number; reservedCents: number;
  pendingCents: number; paidCents: number; partial: boolean;
  budgetCents: number; selected: number; slots: number;
  rateCents: number; orderAmountCents: number;
  orderPaidCents: number; orderViews: number; capCents: number };
const emptyTarget391 = (kind: string, id: string): ReportTarget391 => ({
  kind, id, found: false, ambiguous: false, uid: "", name: "",
  username: "", status: "", suspended: false, payoutHold: false,
  strikes: 0, availGrossCents: 0, reservedCents: 0, pendingCents: 0,
  paidCents: 0, partial: false, budgetCents: 0, selected: 0,
  slots: 0, rateCents: 0, orderAmountCents: 0, orderPaidCents: 0,
  orderViews: 0, capCents: 0 });
async function promoterSummary391(uid: string):
    Promise<Partial<ReportTarget391>> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const [oSnap, pSnap, admSnap] = await Promise.all([
    timeout(fs.getDocs(fs.query(fs.collection(db, "orders"),
      fs.where("creatorUid", "==", uid), fs.limit(501)))),
    timeout(fs.getDocs(fs.query(fs.collection(db, "payoutRequests"),
      fs.where("ownerUid", "==", uid), fs.limit(501)))),
    timeout(fs.getDoc(fs.doc(db, "promoterAdmin341", uid)))]);
  const money = promoterMoney385(
    oSnap.docs.slice(0, 500).map((x) => { const d = x.data();
      return { status: String(d.status || ""),
        amountCents: centsOf250(d as never),
        paidCents311: Number.isInteger(d.paidCents311)
          ? Number(d.paidCents311) : 0 }; }),
    pSnap.docs.slice(0, 500).map((x) => { const d = x.data();
      return { status: String(d.status || ""),
        amountCents: centsOf250(d as never),
        paidCents322: payoutPaidCents322(d as never) }; }));
  const adm = admSnap.exists() ? admSnap.data() : {};
  return { ...money, partial: oSnap.size > 500 || pSnap.size > 500,
    payoutHold: adm.payoutHold343 === true,
    strikes: Number.isInteger(adm.strikes341)
      ? Number(adm.strikes341) : 0 };
}
export async function fetchReportTarget391(targetType: string,
    targetId: string): Promise<ReportTarget391> {
  const t391 = reportTarget391(targetType, targetId);
  const out = emptyTarget391(t391.kind, t391.id);
  if (!t391.valid) return out;
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  if (t391.kind === "promoter") {
    let uid = "";
    const [uSnap, cSnap] = await Promise.all([
      timeout(fs.getDoc(fs.doc(db, "users", t391.id))),
      timeout(fs.getDoc(fs.doc(db, "creators", t391.id)))]);
    if (uSnap.exists() || cSnap.exists()) uid = t391.id;
    else {
      const un = normUsername315(t391.id.replace(/^@/, ""));
      if (un) {
        const reg = await timeout(fs.getDoc(
          fs.doc(db, "usernames", un))).catch(() => null);
        if (reg?.exists() && String(reg.data().uid || ""))
          uid = String(reg.data().uid);
        else {
          const q = await timeout(fs.getDocs(fs.query(
            fs.collection(db, "creators"),
            fs.where("username", "==", un), fs.limit(2))));
          if (q.size > 1) return { ...out, ambiguous: true };
          if (q.size === 1) uid = q.docs[0].id;
        }
      }
    }
    if (!uid) return out;
    const [u2, c2] = uid === t391.id ? [uSnap, cSnap]
      : await Promise.all([
        timeout(fs.getDoc(fs.doc(db, "users", uid))),
        timeout(fs.getDoc(fs.doc(db, "creators", uid)))]);
    if (!u2.exists() && !c2.exists()) return out;
    const u = u2.exists() ? u2.data() : {};
    const c = c2.exists() ? c2.data() : {};
    return { ...out, found: true, uid,
      name: String(c.name || u.name || "Promoter"),
      username: String(c.username || u.username || ""),
      suspended: u.suspended === true,
      status: u.suspended === true ? "suspended"
        : String(c.verificationStatus || u.verificationStatus || ""),
      ...(await promoterSummary391(uid)) };
  }
  if (t391.kind === "campaign") {
    const snap = await timeout(fs.getDoc(
      fs.doc(db, "campaigns", t391.id)));
    if (!snap.exists()) return out;
    const d = snap.data();
    const oSnap = await timeout(fs.getDocs(fs.query(
      fs.collection(db, "orders"),
      fs.where("campaignId", "==", t391.id), fs.limit(501))));
    let amt = 0, paid = 0;
    for (const x of oSnap.docs.slice(0, 500)) {
      const od = x.data(); amt += centsOf250(od as never);
      paid += Number.isInteger(od.paidCents311)
        ? Number(od.paidCents311) : 0;
    }
    return { ...out, found: true, uid: "",
      name: String(d.title || "Campaign"),
      status: campaignStatus386(d.status) || String(d.status || "unknown"),
      budgetCents: Number.isInteger(d.budgetCents)
        ? Number(d.budgetCents)
        : Math.round((Number(d.budget) || 0) * 100),
      selected: Number.isInteger(d.selectedCount239)
        ? Number(d.selectedCount239)
        : Math.floor(Number(d.selected) || 0),
      slots: Math.floor(Number(d.creatorsNeeded) || 0),
      rateCents: Number.isInteger(d.rateCents)
        ? Number(d.rateCents)
        : Math.round((Number(d.ratePerMillion) || 0) * 100),
      orderAmountCents: amt, orderPaidCents: paid,
      partial: oSnap.size > 500 };
  }
  // order
  const snap = await timeout(fs.getDoc(fs.doc(db, "orders", t391.id)));
  if (!snap.exists()) return out;
  const d = snap.data();
  const uid = String(d.creatorUid || "");
  return { ...out, found: true, uid,
    name: String(d.campaignTitle || d.title || "Order"),
    username: String(d.creatorUsername || ""),
    status: String(d.status || "unknown"),
    orderAmountCents: centsOf250(d as never),
    orderPaidCents: Number.isInteger(d.paidCents311)
      ? Number(d.paidCents311) : 0,
    orderViews: typeof d.countedViews === "number"
      ? Math.max(0, d.countedViews) : 0,
    capCents: Number.isInteger(d.capCents309)
      ? Number(d.capCents309) : 0,
    ...(uid ? await promoterSummary391(uid) : {}) };
}
// i391 execute one enforcement from a report, atomically with the
// report decision: target change + report action-taken + public
// status in ONE transaction, re-reading report and target fresh.
// Dismissed reports cannot execute (reopen first); the owner can
// never be the target; already-suspended/held/paused is a labelled
// no-op state, still recorded on the report.
export async function executeReportAction391(reportId: string,
    action: "suspend" | "payout-hold" | "pause-campaign",
    reason391 = "",
    expected398?: { uid: string; kind: string; id: string }):
    Promise<{ uid: string; already: boolean }> {
  const { auth, db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const rSnap = await timeout(fs.getDoc(fs.doc(db, "reports", reportId)));
  if (!rSnap.exists()) throw new Error("report-missing390");
  const rd = rSnap.data();
  const target = await fetchReportTarget391(
    String(rd.targetType || ""), String(rd.targetId || ""));
  if (!target.found || target.ambiguous)
    throw new Error("report-target-unresolved391");
  // i398 CAS: execute ONLY the target the owner checked/confirmed;
  // a re-resolve landing on someone else fails closed.
  if (expected398 && (expected398.uid !== target.uid
      || expected398.kind !== target.kind
      || expected398.id !== target.id))
    throw new Error("report-target-changed391");
  if (!reportActions391(target.kind).includes(action))
    throw new Error("report-action-invalid391");
  if (target.uid && auth.currentUser?.uid === target.uid)
    throw new Error("report-target-self391");
  let already = false;
  await timeout(fs.runTransaction(db, async (tx) => {
    const rRef = fs.doc(db, "reports", reportId);
    const fresh = await tx.get(rRef);
    if (!fresh.exists()) throw new Error("report-missing390");
    const fd = fresh.data();
    if (String(fd.targetType || "") !== String(rd.targetType || "")
        || String(fd.targetId || "") !== String(rd.targetId || ""))
      throw new Error("report-target-changed391");
    const st = reportStatus390(fd.status);
    if (st === "dismissed") throw new Error("report-dismissed391");
    // i398 repeat execution from action-taken is blocked unless it
    // is the SAME action already recorded (already-state no-op is
    // decided below per target state; a different action needs a
    // reopen + fresh target check first).
    if (st === "action-taken"
        && String(fd.action391 || "") !== action)
      throw new Error("report-already-actioned398");
    const note = cutSafe384(
      `Report ${reportId}: ${String(fd.reason || "")}`
      + (reason391.trim() ? ` — ${reason391.trim()}` : ""), 500);
    if (action === "pause-campaign") {
      const cRef = fs.doc(db, "campaigns", target.id);
      const cSnap = await tx.get(cRef);
      if (!cSnap.exists()) throw new Error("report-target-unresolved391");
      const cur = campaignStatus386(cSnap.data().status);
      if (cur === "paused") already = true;
      else if (st === "action-taken")
        throw new Error("report-already-actioned398"); // i398 repeat only as already-state no-op
      else if (cur !== "live") throw new Error("report-campaign-not-live391");
      else tx.update(cRef, { status: "paused",
        updatedAt: fs.serverTimestamp() });
    } else {
      const uid = target.uid;
      if (!uid) throw new Error("report-target-unresolved391");
      const uRef = fs.doc(db, "users", uid);
      const cRef = fs.doc(db, "creators", uid);
      const aRef = fs.doc(db, "promoterAdmin341", uid);
      const [uSnap, cSnap, aSnap] = await Promise.all(
        [tx.get(uRef), tx.get(cRef), tx.get(aRef)]);
      if (!uSnap.exists() && !cSnap.exists())
        throw new Error("report-target-unresolved391");
      if (action === "suspend") {
        // i402r39 report suspend needs the real users doc: with only
        // a creators doc left, tx.set merge resurrected a partial
        // zombie users doc. Fail closed, status decision only.
        if (!uSnap.exists())
          throw new Error("report-target-unresolved391");
        else if (uSnap.data().suspended === true)
          already = true;
        else if (st === "action-taken")
          throw new Error("report-already-actioned398"); // i398
        else {
          tx.update(uRef, { suspended: true, publicVisible: false,
            suspendedUpdatedAt: fs.serverTimestamp() }); // i402r42
          if (cSnap.exists()) tx.update(cRef, { publicVisible: false });
          // i402r42 users doc verified above, so first-create of the
          // admin doc is legitimate; existing doc updates only.
          if (aSnap.exists()) tx.update(aRef,
            { uid, suspendReason341: note,
              updatedAt: fs.serverTimestamp() });
          else tx.set(aRef, { uid, suspendReason341: note,
            updatedAt: fs.serverTimestamp() });
        }
      } else { // payout-hold freeze
        // i402r42 same gate as report suspend: with only a creators
        // doc left (users deleted) the set-merge created a hold-only
        // zombie promoterAdmin341. Fail closed, status decision only.
        if (!uSnap.exists())
          throw new Error("report-target-unresolved391");
        else if (aSnap.exists() && aSnap.data().payoutHold343 === true)
          already = true;
        else if (st === "action-taken")
          throw new Error("report-already-actioned398"); // i398
        else if (aSnap.exists()) tx.update(aRef,
          { uid, payoutHold343: true, holdReason391: note,
            holdAt391: new Date().toISOString(),
            updatedAt: fs.serverTimestamp() });
        else tx.set(aRef, { uid, payoutHold343: true,
          holdReason391: note, holdAt391: new Date().toISOString(),
          updatedAt: fs.serverTimestamp() }); // i402r42 legit first create
      }
    }
    tx.update(rRef, { status: "action-taken",
      action391: action, actionTarget391: target.uid || target.id,
      actionAlready391: already, actionAt391: fs.serverTimestamp(),
      updatedAt: fs.serverTimestamp() });
    tx.set(fs.doc(db, "reportStatus", reportId),
      { status: "action-taken", updatedAt: fs.serverTimestamp() },
      { merge: true });
  }), 8000);
  return { uid: target.uid, already };
}
// i391 orphan public status: reportStatus doc whose private report
// is gone (deleted/legacy) sat "open" on the public page forever
// with NO admin surface — the queue reads reports only. Bounded
// scan (501 sentinel, truncation disclosed), existence checked by
// id chunks; close is tx-guarded so a live report can never be
// closed through the orphan path.
export async function fetchOrphanReportStatus391(): Promise<{
    orphans: { id: string; status: string; reason: string;
      targetType: string }[]; scanned: number; truncated: boolean }> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  // i402r22 cursor continuation: the old single limit(501) scan
  // could never reach orphans past the first 500 public statuses
  // (if those were all live, zero orphans showed forever). Walk
  // to exhaustion, cap 5000, truncation stays disclosed.
  const rows: { id: string;
    data: () => Record<string, unknown> }[] = [];
  let cursor402r22: unknown = null, truncated402r22 = false;
  for (;;) {
    const cons402r22: unknown[] = [];
    if (cursor402r22) cons402r22.push(fs.startAfter(cursor402r22 as never));
    cons402r22.push(fs.limit(501));
    const snap402r22 = await timeout(fs.getDocs(fs.query(
      fs.collection(db, "reportStatus"), ...(cons402r22 as never[]))), 15000);
    rows.push(...(snap402r22.docs as never[]));
    if (snap402r22.docs.length < 501) break;
    if (rows.length >= 5000) { truncated402r22 = true; break; }
    cursor402r22 = snap402r22.docs[snap402r22.docs.length - 1];
  }
  const live = await fetchDocsByIds329("reports",
    rows.map((x) => x.id), rows.length); // i402r22 cover every row
  return { scanned: rows.length, truncated: truncated402r22,
    orphans: rows.filter((x) => !live.has(x.id)).map((x) => {
      const d = x.data();
      return { id: x.id, status: reportStatus390(d.status),
        reason: String(d.reason || ""),
        targetType: String(d.targetType || "other") }; }) };
}
export async function closeOrphanReportStatus391(id: string) {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  await timeout(fs.runTransaction(db, async (tx) => {
    const sRef = fs.doc(db, "reportStatus", id);
    const [sSnap, rSnap] = await Promise.all(
      [tx.get(sRef), tx.get(fs.doc(db, "reports", id))]);
    if (!sSnap.exists()) throw new Error("report-missing390");
    if (rSnap.exists()) throw new Error("report-not-orphan391");
    tx.update(sRef, { status: "dismissed",
      updatedAt: fs.serverTimestamp() });
  }), 8000);
}
// Audit log: every admin action is recorded who/when/what. Local copy always;
// Firestore `auditLogs` best-effort (admin-only create/read in rules file).
export type AuditEntry = { id: string; actor: string; action: string; target: string; detail: string; when: string; remoteOk362?: boolean }; // i362 remote audit save truth
const AUDIT_KEY = "bhuiyan-audit";
export function localAudit(): AuditEntry[] {
  try { return JSON.parse(localStorage.getItem(AUDIT_KEY) || "[]") as AuditEntry[]; } catch { return []; }
}
async function writeAuditRemote402r11(e: AuditEntry & { actorUid: string }) {
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => {
    const ref402r11 = doc(db, "auditLogs", e.id);
    if ((await tx.get(ref402r11)).exists()) return;
    tx.set(ref402r11, { actorUid: e.actorUid, actor: e.actor, action: e.action, target: e.target, detail: e.detail, createdAt: serverTimestamp() });
  }), 8000);
}
export async function flushAuditOutbox402r11(): Promise<number> {
  let q402r11: (AuditEntry & { actorUid: string })[] = [];
  try { const raw402r11 = JSON.parse(localStorage.getItem("bhuiyan-audit-outbox402r11") || "[]");
    q402r11 = Array.isArray(raw402r11) ? raw402r11 : []; } catch { return 0; }
  let done402r11 = 0; const left402r11: typeof q402r11 = [];
  const doneIds402r12 = new Set<string>();
  // i402r14 oldest-first: newest-first starved entries 21-100
  // forever behind failing newer entries.
  for (const e402r11 of [...q402r11].reverse().slice(0, 20)) {
    try { const age402r14 = Date.now() - Date.parse(e402r11.when || "");
      await writeAuditRemote402r11(age402r14 > 60000
        ? { ...e402r11, detail: cutSafe384(`[clientWhen ${e402r11.when}] ${e402r11.detail}`, 500) }
        : e402r11); done402r11++;
      doneIds402r12.add(e402r11.id);
      try { localStorage.setItem(AUDIT_KEY, JSON.stringify(localAudit().map((x) => x.id === e402r11.id ? { ...x, remoteOk362: true } : x))); } catch {}
    } catch { left402r11.push(e402r11); }
  }
  // i402r12 merge by id on the final write: entries logAudit added
  // DURING the flush (prepended) must not be clobbered by the
  // stale snapshot; only ids proven remote-done are dropped.
  try { const cur402r12 = JSON.parse(localStorage.getItem("bhuiyan-audit-outbox402r11") || "[]");
    const curList402r12 = (Array.isArray(cur402r12) ? cur402r12 : [])
      .filter((e: { id?: string }) => e.id && !doneIds402r12.has(e.id)
        && !left402r11.some((x) => x.id === e.id));
    localStorage.setItem("bhuiyan-audit-outbox402r11",
      JSON.stringify([...left402r11, ...curList402r12].slice(0, 100))); } catch {}
  return done402r11;
}
export async function logAudit(actorUid: string, actor: string, action: string, target: string, detail = "") {
  // i384 grapheme-safe caps, local copy identical to remote (was:
  // raw slice could split an emoji, local kept the uncapped text)
  const entry: AuditEntry = { id: "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10),
    actor: cutSafe384(actor, 80), action: cutSafe384(action, 80),
    target: cutSafe384(target, 160), detail: cutSafe384(detail, 500),
    when: new Date().toISOString() };
  try { const prev402r14 = localAudit();
    const failed402r14 = prev402r14.filter((e) => e.remoteOk362 === false);
    const ok402r14 = prev402r14.filter((e) => e.remoteOk362 !== false);
    localStorage.setItem(AUDIT_KEY, JSON.stringify(
      [entry, ...failed402r14, ...ok402r14].slice(0, 200)));
  } catch { /* device full */ } // i402r14 never evict remote-failed first
  const outbox402r11 = { ...entry, actorUid };
  try { const q402r11 = JSON.parse(localStorage.getItem("bhuiyan-audit-outbox402r11") || "[]");
    const arr402r12 = Array.isArray(q402r11) ? q402r11 : [];
    // i402r12 audit outbox overflow marker: cap 100 must never silently
    // drop the oldest unsent audit entries - overflow is recorded as a
    // marker entry (count + oldest id) that itself flushes remotely.
    const dropped402r12 = arr402r12.slice(98);
    const kept402r12 = arr402r12.slice(0, 98); // i402r14 marker+entry fit cap 100
    if (dropped402r12.length) kept402r12.push({ id: "a-overflow402r12-" + entry.id, actorUid,
      actor: "system", action: "audit-outbox-overflow402r12", target: cutSafe384(`${dropped402r12[0]?.id || "?"}..${dropped402r12[dropped402r12.length - 1]?.id || "?"}`, 160),
      detail: dropped402r12.length + " unsent audit entries dropped at outbox cap 100; oldest ids in target",
      when: entry.when });
    localStorage.setItem("bhuiyan-audit-outbox402r11", JSON.stringify([outbox402r11, ...kept402r12].slice(0, 100))); } catch {}
  // i402 audit atomicity: one immediate retry on remote failure (caps; i362)
  // (r11: outbox-backed, idempotent doc id, flush on load)
  entry.remoteOk362 = false;
  for (let try402r11 = 0; try402r11 < 2 && !entry.remoteOk362; try402r11++) {
    try { await writeAuditRemote402r11(outbox402r11); entry.remoteOk362 = true; } catch {}
  }
  if (entry.remoteOk362) try {
    const q402r11 = JSON.parse(localStorage.getItem("bhuiyan-audit-outbox402r11") || "[]");
    localStorage.setItem("bhuiyan-audit-outbox402r11", JSON.stringify((Array.isArray(q402r11) ? q402r11 : []).filter((e: { id?: string }) => e.id !== entry.id))); } catch {}
  // i379 persist remote truth locally: fetchAuditLogs merges ONLY
  // known-failed local entries, so remote-backed ones never
  // duplicate on Load more and same-minute entries never suppress.
  try { localStorage.setItem(AUDIT_KEY, JSON.stringify(
    localAudit().map((e379) => e379.id === entry.id
      ? { ...e379, remoteOk362: entry.remoteOk362 } : e379))); } catch { /* device full */ }
  return entry;
}
// i381 a blocked sensitive attempt (audit-first, remote save failed,
// action NOT done) must read as blocked in the local copy forever —
// never as a successful reveal/copy/export. Remote copy does not
// exist in this path, so local is the only record to mark.
export function markAuditBlocked381(id: string, suffix: string) {
  try { localStorage.setItem(AUDIT_KEY, JSON.stringify(
    localAudit().map((e) => e.id === id
      ? { ...e, detail: cutSafe384(e.detail + suffix, 500),
          remoteOk362: false } : e))); } catch { /* device full */ }
  // i402r14 outbox copy must carry BLOCKED too — otherwise the next
  // flush writes a clean remote record of an action NOT done.
  try { const q402r14 = JSON.parse(
      localStorage.getItem("bhuiyan-audit-outbox402r11") || "[]");
    if (Array.isArray(q402r14)) localStorage.setItem(
      "bhuiyan-audit-outbox402r11", JSON.stringify(q402r14.map(
        (e: AuditEntry & { actorUid: string }) => e.id === id
          ? { ...e, detail: cutSafe384(e.detail + suffix, 500) } : e)));
  } catch { /* device full */ }
}
function mapAudit329(id: string, d: Record<string, unknown>): AuditEntry {
  const str = (k: string) => String(d[k] || "");
  return { id, actor: str("actor"), action: str("action"), target: str("target"),
    detail: str("detail"),
    when: (d.createdAt as { toDate?: () => Date })?.toDate
      ? (d.createdAt as { toDate: () => Date }).toDate().toISOString() : "" };
}
// i329 (0.9) audit log: newest first, 50/page; local copy merged on
// the first page only (remote failure keeps the honest local copy);
// truncation surfaced in admin via showing-n-of-total + Load more.
export async function fetchAuditLogs(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<AuditEntry>> {
  try {
    const page = await adminPage329({ col: "auditLogs", dir: "desc",
      map: mapAudit329, key: (e) => e.id,
      sort: (a, b) => b.when.localeCompare(a.when) }, cursor329);
    if (!cursor329) {
      // i379 merge known-failed local entries only (remoteOk362 ===
      // false); legacy entries without the flag merge only when
      // newer than the oldest remote row, so they cannot duplicate
      // a remote row sitting beyond page 1.
      const oldest379 = page.items.length
        ? page.items[page.items.length - 1].when : "";
      const local = localAudit().filter((e) => e.remoteOk362 === false
        || (e.remoteOk362 === undefined && (!page.hasMore
          || e.when > oldest379)));
      page.items = [...page.items, ...local]
        .sort((a, b) => b.when.localeCompare(a.when));
    }
    return page;
  } catch {
    if (cursor329) throw new Error("audit-load-failed329");
    const local = localAudit();
    // i398 never fake a complete total from the local copy alone
    return { items: local, cursor: null, hasMore: false, total: null,
      partial398: true };
  }
}

// ---- Iteration 10: shortlist-through-auth, digest prefs, availability holds ----
// All three live on the owner's own users/{uid} doc, which the deployed rules
// already permit (owner update, role untouched) — no rules redeploy needed.
async function myUserDoc(uid: string): Promise<Record<string, unknown>> {
  const { db } = await import("@/lib/firebase");
  const { doc, getDoc } = await import("firebase/firestore");
  const snap = await timeout(getDoc(doc(db, "users", uid)));
  return (snap.data() as Record<string, unknown>) || {};
}
async function patchMyUserDoc(uid: string, patch: Record<string, unknown>) {
  // i315 same claim-riding transaction as profile writes, so a legacy
  // username never makes an unrelated users write fail the getAfter
  // rule. Owner can never clear suspended or re-publish while suspended.
  const clean315 = { ...patch };
  delete clean315.suspended;
  await ownerWrite315(uid, {}, (tx, fs, db, ctx) => {
    if (ctx.suspended && clean315.publicVisible === true)
      clean315.publicVisible = false;
    tx.set(fs.doc(db, "users", uid), stripUndefined311(clean315), { merge: true });
  });
}

// Merge the guest device shortlist into the account shortlist; returns the
// merged list and how many guest entries were newly added. Throws on sync
// failure so the UI can keep the honest device-only label.
export async function mergeGuestShortlist(uid: string, guest: string[]):
  Promise<{ merged: string[]; added: number }> {
  const d = await myUserDoc(uid);
  const account = Array.isArray(d.shortlist) ? (d.shortlist as string[]) : [];
  const merged = mergeShortlist(account, guest);
  const added = merged.filter((u) => !account.includes(u)).length;
  if (added || merged.length !== account.length) await patchMyUserDoc(uid, { shortlist: merged });
  return { merged, added };
}
export async function saveShortlist(uid: string, list: string[]) {
  await patchMyUserDoc(uid, { shortlist: mergeShortlist(list, []) });
}

export async function fetchDigestPrefs(uid: string): Promise<DigestPrefs> {
  return normaliseDigest((await myUserDoc(uid)).digestPrefs);
}
export async function saveDigestPrefs(uid: string, prefs: DigestPrefs) {
  await patchMyUserDoc(uid, { digestPrefs: normaliseDigest(prefs) });
}

// Hold requests are recorded on the requester's doc and messaged to the
// creator thread; a hold reserves nothing until confirmed in an order.
export async function fetchMyHolds(uid: string): Promise<HoldRequest[]> {
  const d = await myUserDoc(uid);
  return Array.isArray(d.holds) ? (d.holds as HoldRequest[]) : [];
}
export async function addHoldRequest(uid: string, hold: HoldRequest) {
  const existing = await fetchMyHolds(uid).catch(() => [] as HoldRequest[]);
  await patchMyUserDoc(uid, { holds: [hold, ...existing].slice(0, 50) });
  await sendMessageDoc(uid, hold.creatorUsername, hold.creatorName,
    `Availability hold request for ${hold.date}. ${hold.note || ""} ` +
    `This reserves nothing and takes no payment — please confirm in an order if the slot works.`.trim());
}

// Iteration 11: notification preference tiers on the owner's users/{uid} doc
// (already permitted by deployed rules — no redeploy). Critical alerts are
// always-on by design and cannot be switched off in normaliseNotifPrefs.
export async function fetchNotifPrefs(uid: string): Promise<NotifPrefs> {
  return normaliseNotifPrefs((await myUserDoc(uid)).notificationPrefs);
}
export async function saveNotifPrefs(uid: string, prefs: NotifPrefs) {
  await patchMyUserDoc(uid, { notificationPrefs: normaliseNotifPrefs(prefs) });
}

// Iteration 13: structured offers + account data rights. Both live on the
// owner's users/{uid} doc (already permitted by deployed rules — no
// redeploy). An offer also goes to the creator message thread.
import { offerMessage, type OfferRecord } from "@/lib/deals";
export async function fetchMyOffers(uid: string): Promise<OfferRecord[]> {
  const d = await myUserDoc(uid);
  return Array.isArray(d.offersSent) ? (d.offersSent as OfferRecord[]) : [];
}
export async function recordOffer(uid: string, offer: OfferRecord) {
  const existing = await fetchMyOffers(uid).catch(() => [] as OfferRecord[]);
  await patchMyUserDoc(uid, { offersSent: [offer, ...existing].slice(0, 50) });
  await sendMessageDoc(uid, offer.creatorUsername, offer.creatorName, offerMessage(offer));
}
export async function fetchMyAccountDoc(uid: string): Promise<Record<string, unknown>> {
  return myUserDoc(uid);
}
export async function requestAccountDeletion(uid: string, reason: string) {
  await patchMyUserDoc(uid, {
    deletionRequest: { status: "requested", reason: reason.trim().slice(0, 500), at: new Date().toISOString() },
  });
}

// Iteration 15: payout-method registry on the owner's users/{uid} doc
// (already permitted by deployed rules — no redeploy). Masked copies only;
// the full account number is never stored in this list.
import { normalisePayoutMethods, type PayoutMethod } from "@/lib/account";
export async function fetchMyPayoutMethods(uid: string): Promise<PayoutMethod[]> {
  return normalisePayoutMethods((await myUserDoc(uid)).payoutMethods);
}
// i324 (0.5) ONE wallet write path: compares the fresh server wallet
// inside the transaction; a real destination/holder change stamps
// walletChangedAt324 with serverTimestamp (never client-settable to a
// past time — rules require == request.time), increments
// walletChangeCount324, and sets walletFirstAt324 only for the
// first-ever wallet (cooling-exempt). Suspended accounts cannot
// change wallet. No-change writes never re-stamp (sync is not a change).
async function walletWrite324(uid: string,
  build324: (cur: Record<string, unknown>) => { patch: Record<string, unknown>; changed: boolean },
  opts324?: { sync324?: boolean }): Promise<boolean> {
  const { serverTimestamp } = await import("firebase/firestore");
  let wrote324 = false;
  await ownerWrite315(uid, {}, (tx, fs, db, ctx) => {
    const cur = ctx.userData324;
    const { patch, changed } = build324(cur);
    if (!changed && opts324?.sync324) return; // sync no-op writes nothing
    if (changed && ctx.suspended) {
      if (opts324?.sync324) return; // suspended sync keeps server wallet, never throws on page load
      throw new Error("account-suspended-wallet324"); // i324 (0.5)
    }
    const stamp324: Record<string, unknown> = {};
    if (changed) {
      const hadWallet324 = !!cur.walletFirstAt324
        || Object.keys(sanitizeWallet177(cur.payoutWallet177).nums).length > 0
        || (Array.isArray(cur.payoutMethods) && cur.payoutMethods.length > 0);
      const prevCount324 = Number.isInteger(cur.walletChangeCount324)
        ? Number(cur.walletChangeCount324) : null;
      stamp324.walletChangedAt324 = serverTimestamp();
      stamp324.walletChangeCount324 = !hadWallet324 ? 1
        : prevCount324 !== null ? prevCount324 + 1 : 2; // legacy wallet = not first
      if (!hadWallet324) stamp324.walletFirstAt324 = serverTimestamp();
    }
    tx.set(fs.doc(db, "users", uid), stripUndefined311({ ...patch, ...stamp324 }), { merge: true });
    wrote324 = true;
  });
  return wrote324;
}
export async function saveMyPayoutMethods(uid: string, list: PayoutMethod[]) {
  const next324 = normalisePayoutMethods(list);
  await walletWrite324(uid, (cur) => ({ patch: { payoutMethods: next324 },
    changed: JSON.stringify(normalisePayoutMethods(cur.payoutMethods)) !== JSON.stringify(next324) }));
}

// Iteration 16 addendum (Qwen): verification appeal + brand verification
// request on the owner's users/{uid} doc (deployed rules permit).
export async function requestVerificationAppeal(uid: string, reason: string) {
  if (reason.trim().length < 10) throw new Error("appeal-reason-too-short268"); // i268 evidence-bearing appeal only
  const patch311 = { verificationStatus: "appeal_pending",
    verificationAppeal: { reason: cutSafe384(reason.trim(), 500), at: new Date().toISOString() } };
  await ownerWrite315(uid, {}, (tx, fs, db) => { // i311 admin reads creators, appeal must land there too; i315 registry claim rides along
    tx.set(fs.doc(db, "users", uid), patch311, { merge: true });
    tx.set(fs.doc(db, "creators", uid), patch311, { merge: true });
  });
}
export async function requestBrandVerification(uid: string) {
  await patchMyUserDoc(uid, {
    brandVerification: { status: "pending", requestedAt: new Date().toISOString() },
    brandVerificationStatus: "pending",
  });
}

// Iteration 149: contact phone + payout load honesty (error != empty).
export async function fetchContactPhone149(uid: string): Promise<string> {
  const d = await myUserDoc(uid); return typeof d.contactPhone === "string" ? d.contactPhone : "";
}
export async function saveContactPhone149(uid: string, phone: string) {
  // i268 producer validates too (UI check alone is bypassable): empty
  // clears, otherwise BD 01[3-9]xxxxxxxx or +intl 7-15 digits. Saved is
  // not verified — no OTP claim anywhere.
  if (phone && !/^01[3-9]\d{8}$/.test(phone) && !/^\+\d{7,15}$/.test(phone))
    throw new Error("invalid-contact-phone268");
  await patchMyUserDoc(uid, { contactPhone: phone });
}
// i177 payout wallet account sync (Binance/Fiverr bar: methods follow
// the account, not one device). Private users/{uid} field only —
// owner + admin read under deployed rules, never on public creators doc.
import { mergeWallet177, sanitizeWallet177, normDest150, type Wallet150 } from "@/lib/wallet150"; // i378 normDest for wallet-changed compare
export async function syncPayoutWallet177(uid: string, local: Wallet150): Promise<Wallet150> {
  const d = await myUserDoc(uid);
  const server = sanitizeWallet177(d.payoutWallet177);
  const merged = mergeWallet177(local, server);
  if (JSON.stringify(merged) === JSON.stringify(server)) return merged;
  // i324 (0.5) sync that really changes a destination stamps cooling;
  // a suspended account's sync writes nothing and keeps the server copy.
  const wrote324 = await walletWrite324(uid, (cur) => {
    const curWallet324 = sanitizeWallet177(cur.payoutWallet177);
    const merged324 = mergeWallet177(local, curWallet324); // fresh merge inside tx
    return { patch: { payoutWallet177: merged324 },
      changed: walletRecordChanged324({ ...Object.fromEntries(Object.entries(curWallet324.nums).map(([k,v])=>["n:"+k,v])), ...Object.fromEntries(Object.entries(curWallet324.holders).map(([k,v])=>["h:"+k,v])) },
        { ...Object.fromEntries(Object.entries(merged324.nums).map(([k,v])=>["n:"+k,v])), ...Object.fromEntries(Object.entries(merged324.holders).map(([k,v])=>["h:"+k,v])) }) };
  }, { sync324: true });
  return wrote324 ? merged : server;
}
export async function savePayoutWallet177(uid: string, next: Wallet150): Promise<Wallet150> {
  // Read-merge-write: a save from a stale tab/device cannot drop a
  // method added elsewhere (tombstones still win by timestamp).
  // i324 (0.5) a real destination/holder change stamps the 48h cooling
  // clock server-side; suspended accounts cannot change wallet.
  const d = await myUserDoc(uid);
  const merged = mergeWallet177(next, sanitizeWallet177(d.payoutWallet177));
  await walletWrite324(uid, (cur) => {
    const curWallet324 = sanitizeWallet177(cur.payoutWallet177);
    const merged324 = mergeWallet177(next, curWallet324);
    return { patch: { payoutWallet177: merged324 },
      changed: walletRecordChanged324({ ...Object.fromEntries(Object.entries(curWallet324.nums).map(([k,v])=>["n:"+k,v])), ...Object.fromEntries(Object.entries(curWallet324.holders).map(([k,v])=>["h:"+k,v])) },
        { ...Object.fromEntries(Object.entries(merged324.nums).map(([k,v])=>["n:"+k,v])), ...Object.fromEntries(Object.entries(merged324.holders).map(([k,v])=>["h:"+k,v])) }) };
  });
  return merged;
}
export async function fetchMyPayouts98(uid: string): Promise<{ items: PayoutDoc[]; ok: boolean; truncated?: boolean }> {
  try {
    const { db } = await import("@/lib/firebase");
    const { collection, getDocs, query, where, limit } = await import("firebase/firestore");
    const snap = await timeout(getDocs(query(collection(db, "payoutRequests"), where("ownerUid", "==", uid), limit(200))));
    return { ok: true, truncated: snap.size >= 200, items: snap.docs.map((x) => { const d = x.data(); const ca = d.createdAt as { toDate?: () => Date } | string | undefined; return {
      id: x.id, amountCents: Number.isInteger(d.amountCents) ? Number(d.amountCents) : undefined,
      amount: Number.isInteger(d.amountCents) ? Number(d.amountCents) / 100 : typeof d.amount === "number" ? d.amount : 0, // i234 cents canonical
      method: String(d.method || ""), account: String(d.account || ""), status: String(d.status || "requested"),
      createdAt: typeof ca === "string" ? ca : ca?.toDate ? ca.toDate().toISOString() : undefined,
      reference: typeof d.reference === "string" ? d.reference : undefined,
      holderName: typeof d.holderName === "string" ? d.holderName : undefined,
      paidCents322: Number.isInteger(d.paidCents322) ? Number(d.paidCents322) : undefined, // i322 partial truth
      grossCents234: Number.isInteger(d.grossCents234) ? Number(d.grossCents234) : undefined, // i324
      receipts322: mapReceipts322(d.receipts322) }; }) };
  } catch { return { items: [], ok: false }; }
}

// Iteration 150: fetch honesty — error is not "no profile".
export async function fetchMyCreator150(uid: string): Promise<{ data: Record<string, unknown> | null; ok: boolean }> {
  try {
    const { db } = await import("@/lib/firebase");
    const { doc, getDoc } = await import("firebase/firestore");
    const snap = await timeout(getDoc(doc(db, "creators", uid)));
    const u = await timeout(getDoc(doc(db, "users", uid)));
    if (!snap.exists()) return { data: u.exists() ? { ...u.data(), suspended315: u.data().suspended === true } : null, ok: true }; // i315
    const data = { ...snap.data() };
    // i152 verification may live on users/{uid} (partial write / appeal):
    // surface the most advanced status, never re-offer a pending request.
    // i268 approved is terminal-good, never outranked by pending
    const rank = (v: unknown) => v === "verified" || v === "approved" || v === true ? 3 : /pending|review|appeal/i.test(String(v || "")) ? 2 : /reject|declin/i.test(String(v || "")) ? 1 : 0;
    const uStatus = u.exists() ? u.data().verificationStatus : undefined;
    if (rank(uStatus) > rank(data.verificationStatus) && data.verified !== true) data.verificationStatus = uStatus;
    data.suspended315 = u.exists() && u.data().suspended === true; // i315 suspension lives on users, surface for profile banner
    return { data, ok: true };
  } catch { return { data: null, ok: false }; }
}

// i235 contact persistence: real Firestore contactMessages, deterministic
// idempotency doc id (same key+payload retry = same doc), success only
// after save; caller preserves form on failure. No firebase-admin.
export async function submitContactMessage(f: { topic: string; email: string; reference: string; message: string; idempotencyKey: string }): Promise<string> {
  const email = f.email.trim().toLowerCase(), message = f.message.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("invalid-email");
  if (message.length < 10 || message.length > 4000) throw new Error("invalid-message");
  const { db, auth } = await import("@/lib/firebase");
  const { doc, setDoc, serverTimestamp } = await import("firebase/firestore");
  const id = `cm-${f.idempotencyKey}`;
  const ref = doc(db, "contactMessages", id);
  // i236 retry of same key+payload is idempotent in rules (only
  // createdAt may change); no admin-only read precheck. Client cooldown
  // is an abuse brake only — true per-IP limit needs trusted server.
  try { const last = Number(localStorage.getItem("iftopia-contact236") || 0);
    if (Date.now() - last < 15000 && localStorage.getItem("iftopia-contact-key236") !== f.idempotencyKey)
      throw new Error("contact-cooldown"); } catch (e) { if ((e as Error).message === "contact-cooldown") throw e; }
  await timeout(setDoc(ref, {
    topic: f.topic.slice(0, 60), email, reference: f.reference.trim().slice(0, 80),
    message, status: "open", senderUid: auth.currentUser?.uid || "guest",
    idempotencyKey: f.idempotencyKey, createdAt: serverTimestamp(),
  }));
  try { localStorage.setItem("iftopia-contact236", String(Date.now())); localStorage.setItem("iftopia-contact-key236", f.idempotencyKey); } catch {}
  return id;
}

// ---- i308 Admin Control: full A-to-Z admin operations ----
// Rules already grant isAdmin() these writes; this layer is UI-facing
// store functions only. Money figures are always admin-entered real
// values — nothing here invents a rate, fee, minimum or timeline.
export type CampaignForm308 = {
  title: string; brand: string; category: string; desc: string;
  budget: number; creatorsNeeded: number; ratePerMillion: number;
  platform: string; deadlineDate: string; funded: boolean; status: string;
  assetPack?: import("@/lib/control").AssetPack; rights?: RightsMap;
  // i334 brand money record (admin-only collection, never written to
  // the campaign doc by campaignDoc308); amount as typed USD string.
  // i378 amountUsd = ADD-instalment amount (blank = no change);
  // correctionUsd = explicit correct-total-to (blank = none, reason
  // prompted in admin page). Never a silent total overwrite.
  fundedRecord334?: { amountUsd: string; correctionUsd?: string;
    receivedDate: string; method: string; reference: string };
};
const briefVersion308 = (f: CampaignForm308) => briefVersion311({ // i311 canonical bv2, same truncation as stored doc
  title: f.title.trim().slice(0, 160), brand: f.brand.trim().slice(0, 100),
  category: f.category.slice(0, 80), desc: f.desc.trim().slice(0, 4000),
  budgetCents: Math.round(f.budget * 100), slots: f.creatorsNeeded,
  rateCents: Math.round(f.ratePerMillion * 100), platform: f.platform.slice(0, 80),
  deadlineDate: f.deadlineDate, assetPack: f.assetPack, rights: f.rights });
function campaignDoc308(f: CampaignForm308): Record<string, unknown> {
  const title = f.title.trim(), brand = f.brand.trim();
  if (!title || !brand) throw new Error("campaign-title-brand-required");
  // i383 over-limit text throws instead of silently truncating the
  // brief/title/logo promoters rely on (form shows live counts).
  if (campaignText383(f)) throw new Error("campaign-text-too-long383");
  const numErr383 = campaignNumbers383(f);
  if (numErr383) throw new Error(numErr383); // i309+i314+i383 exact cents, cap >= 1c/slot
  const dl309 = (f.deadlineDate || "").slice(0, 10);
  if (dl309 && (!/^\d{4}-\d{2}-\d{2}$/.test(dl309)
      || new Date(dl309 + "T00:00:00Z").toISOString().slice(0, 10) !== dl309))
    throw new Error("campaign-deadline-invalid"); // i313 2026-02-31 is not a date
  if (f.status === "live") { // i309 a live campaign must be complete and in date
    if (!f.desc.trim()) throw new Error("campaign-brief-required-live");
    if (!dl309 || dl309 < todayDhaka314()) throw new Error("campaign-deadline-required-live");
    if (!f.assetPack?.logoLink?.trim()) throw new Error("campaign-logo-required-live");
  }
  const pack = normaliseAssetPack(f.assetPack);
  if (f.assetPack && (f.assetPack.logoLink || f.assetPack.colour || f.assetPack.tagline || f.assetPack.donts) && !pack)
    throw new Error("campaign-assetpack-invalid"); // i309 never silently drop/break the logo pack
  return {
    title, brand, category: f.category.slice(0, 80), desc: f.desc.trim().slice(0, 4000),
    budgetCents: Math.round(f.budget * 100), // i311 integer cents canonical
    budget: Math.round(f.budget * 100) / 100, creatorsNeeded: f.creatorsNeeded,
    rateCents: Math.round(f.ratePerMillion * 100),
    ratePerMillion: Math.round(f.ratePerMillion * 100) / 100,
    ratePerMillionCents: Math.round(f.ratePerMillion * 100), // i308 both forms: selectApplication239 reads cents
    platform: f.platform.slice(0, 80), deadlineDate: f.deadlineDate.slice(0, 10),
    deadline: f.deadlineDate ? f.deadlineDate : "Open",
    funded: false, // i376 label never writes funded; only the brand-money record derives it
    status: ["draft", "live", "paused", "closed", "completed", "cancelled"].includes(f.status) ? f.status : "draft",
    briefVersion: briefVersion308(f),
    ...(pack ? { assetPack: pack } : {}),
    ...(f.rights ? { rights: normalizeRights(f.rights) } : {}),
  };
}
export async function adminCreateCampaign308(f: CampaignForm308, idempotencyKey311?: string): Promise<string> {
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  if (!["draft", "live", "paused"].includes(f.status))
    throw new Error("campaign-transition-invalid360"); // i360 create only draft/live/paused
  const data311 = campaignDoc308(f);
  const key311 = String(idempotencyKey311 || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 80);
  const id311 = key311 ? `camp-${key311}` : `camp-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  await timeout(runTransaction(db, async (tx) => { // i311 create-if-absent, retry never duplicates
    const ref311 = doc(db, "campaigns", id311);
    const snap311 = await tx.get(ref311);
    if (snap311.exists()) {
      const cur311 = snap311.data();
      const canon311 = (v: unknown): string => v && typeof v === "object"
        ? Array.isArray(v) ? "[" + v.map(canon311).join(",") + "]"
          : "{" + Object.keys(v as object).sort().map((k) => k + ":" + canon311((v as Record<string, unknown>)[k])).join(",") + "}"
        : JSON.stringify(v ?? null);
      const same311 = Object.entries(data311).every(([k, v]) => canon311(cur311[k]) === canon311(v)); // i311 pass2 key-order proof
      if (!same311) throw new Error("campaign-idempotency-mismatch311");
      return;
    }
    tx.set(ref311, { ...data311, selectedCount239: 0, applied: 0, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }), 8000);
  return id311;
}
// i402r7 campaign edit stale-base guard: the edit form is a full
// snapshot; saving it after another ID/device changed budget,
// rate, slots, deadline or status would silently revert their
// change. A field conflicts only when current moved away from the
// loaded base AND the form value is not already the new current
// (owner re-typing the new value is fine). Pure for selftest sims.
export type CampaignBase402 = { budgetCents: number; rateCents: number;
  slots: number; deadlineDate: string; status: string;
  briefVersion402r12: string }; // i402r12 title/brand/category/desc/assetPack/rights too
export function campaignBaseConflict402(cur: CampaignBase402,
    base: CampaignBase402, form: CampaignBase402): string[] {
  return (Object.keys(base) as (keyof CampaignBase402)[])
    .filter((k) => cur[k] !== base[k] && form[k] !== cur[k]);
}
export async function adminUpdateCampaign308(id: string, f: CampaignForm308, selectedCount: number,
    base402: CampaignBase402) { // i402r12 base REQUIRED: no base = no guard = fail closed at compile time
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp, collection, query,
    where, limit: lim314 } = await import("firebase/firestore");
  const data309 = campaignDoc308(f);
  await timeout(runTransaction(db, async (tx) => { // i309 re-read selected count, never trust stale UI
    const snap = await tx.get(doc(db, "campaigns", id));
    if (!snap.exists()) throw new Error("campaign-not-found");
    const d = snap.data();
    { // i402r7+i402r12 refuse stale-form overwrite, name fields
      const cur402: CampaignBase402 = {
        budgetCents: Number.isInteger(d.budgetCents) ? Number(d.budgetCents)
          : Math.round((Number(d.budget) || 0) * 100),
        rateCents: Number.isInteger(d.rateCents) ? Number(d.rateCents)
          : Number.isInteger(d.ratePerMillionCents)
            ? Number(d.ratePerMillionCents) // i402r12 legacy cents-only doc
            : Math.round((Number(d.ratePerMillion) || 0) * 100),
        slots: Math.max(1, Math.floor(Number(d.creatorsNeeded) || 1)), // i402r12 map/form floor
        deadlineDate: String(d.deadlineDate || "").slice(0, 10),
        status: campaignStatus386(d.status),
        // i402r12 brief recomputed from the doc with the SAME
        // defaults/truncation the edit form loads (mapCampaign +
        // loaded form): a legacy doc missing rights/category/
        // platform must not false-conflict against form defaults,
        // while a real title/brief/pack/rights change by another
        // ID still moves this hash away from the loaded base.
        briefVersion402r12: briefVersion311({
          title: String(d.title || "Campaign").trim().slice(0, 160),
          brand: String(d.brand || "Brand").trim().slice(0, 100),
          category: String(d.category || "Comedy & Entertainment").slice(0, 80),
          desc: String(d.desc || d.brief || "").trim().slice(0, 4000),
          budgetCents: Number.isInteger(d.budgetCents) ? Number(d.budgetCents)
            : Math.round((Number(d.budget) || 0) * 100),
          slots: Math.max(1, Math.floor(Number(d.creatorsNeeded) || 1)),
          rateCents: Number.isInteger(d.rateCents) ? Number(d.rateCents)
            : Number.isInteger(d.ratePerMillionCents)
              ? Number(d.ratePerMillionCents)
              : Math.round((Number(d.ratePerMillion) || 0) * 100),
          platform: String(d.platform || "Facebook").slice(0, 80),
          deadlineDate: String(d.deadlineDate || ""),
          assetPack: d.assetPack,
          rights: normalizeRights(d.rights) }) };
      const form402: CampaignBase402 = {
        budgetCents: Number(data309.budgetCents || 0),
        rateCents: Number(data309.rateCents || 0),
        slots: f.creatorsNeeded,
        deadlineDate: String(data309.deadlineDate || "").slice(0, 10),
        status: f.status,
        briefVersion402r12: String(data309.briefVersion || "") };
      // canonicalise status spellings on all three sides: a legacy
      // "Live" base must not false-conflict against canonical cur
      const conflict402 = campaignBaseConflict402(cur402,
        { ...base402, status: campaignStatus386(base402.status) },
        { ...form402, status: campaignStatus386(form402.status) });
      if (conflict402.length)
        throw new Error("campaign-changed402:" + conflict402.join(","));
    }
    const curStatus360 = campaignStatus386(d.status); // i386 legacy spellings
    if (curStatus360 !== f.status
        && !(CAMPAIGN_TRANSITIONS360[curStatus360] || []).includes(f.status)
        && !(curStatus360 === "" && f.status === "draft")) // i386 unknown -> draft recovery
      throw new Error("campaign-transition-invalid360"); // i360 edit cannot jump states
    const counter309 = Number.isInteger(d.selectedCount239) ? Number(d.selectedCount239)
      : Number.isFinite(Number(d.selected)) ? Math.floor(Number(d.selected)) : selectedCount;
    // i402r9 counter 0/missing used to SKIP the whole commitments
    // check (and slots-below-selected), so a drifted/legacy counter
    // let a budget/slots cut land under real selected promoters and
    // live orders. Always count real selected applications (padded
    // spellings too) + non-excluded orders in-tx; the counter is
    // only a floor, never the gate. i386: reads inside the tx, a
    // select/approve landing mid-edit cannot slip under the cut.
    const txGet386 = tx.get as unknown as (q: unknown) =>
      Promise<{ docs: { data: () => Record<string, unknown> }[];
        size: number }>;
    const orders314 = await txGet386(query(collection(db, "orders"),
      where("campaignId", "==", id), lim314(501))); // i386 sentinel
    const selApps402r9 = await txGet386(query(collection(db, "applications"),
      where("campaignId", "==", id),
      where("status", "in", expandedStatusVariants402r9(["selected"])),
      lim314(501)));
    if (orders314.size > 500 || selApps402r9.size > 500)
      throw new Error("campaign-commitments-unverifiable374");
    const sel309 = Math.max(counter309,
      selApps402r9.docs.filter((x) =>
        appStatus387(x.data().status) === "selected").length,
      orders314.docs.filter((x) => !["cancelled", "canceled",
        "rejected", "declined", "expired", "withdrawn"]
        .includes(normStatus98(String(x.data().status || "")))).length);
    if (f.creatorsNeeded < sel309) throw new Error("slots-below-selected");
    if (sel309 > 0) { // i314 edit cannot break budget: existing caps + future slots must fit
      // i392 same pure formula the edit confirm shows the owner
      // (caps incl. i386 legacy-amount floor, approved, future cap)
      const newBudget314 = Number(data309.budgetCents || 0);
      const commit392 = budgetCommitments392(
        orders314.docs.map((o) => o.data()), newBudget314,
        f.creatorsNeeded, sel309);
      if (!commit392.ok)
        throw new Error("campaign-budget-below-commitments314");
    }
    // i376 funded re-derived from the record vs the NEW budget on every
    // edit: budget raise / legacy label self-corrects, never stale-true.
    const fundSnap376 = await tx.get(doc(db, "campaignFunding", id));
    // i402r8 funded truth from the INSTALMENT SUM (the history),
    // not the top-level mirror: a drifted mirror re-derived a wrong
    // funded flag on every budget edit. Legacy doc = 1 instalment.
    const fundData402r8 = fundSnap376.exists() ? fundSnap376.data() : null;
    const fundInst402r8 = fundData402r8
      ? mapFundingInstalments377(fundData402r8.instalments377,
          fundData402r8) : [];
    const fundRec376 = fundInst402r8.length && fundData402r8
      ? { amountCents: fundingInstalmentsTotal377(fundInst402r8),
          receivedDate: String(fundData402r8.receivedDate || ""),
          method: String(fundData402r8.method || ""),
          reference: String(fundData402r8.reference || "") } : null;
    // i402r8 clearing every logo-pack field omitted assetPack from
    // the update, so the old pack silently survived. Write explicit
    // null on update (create keeps the field absent).
    if (!data309.assetPack) data309.assetPack = null;
    data309.funded = fundedTruth334({ budgetCents: Number(data309.budgetCents || 0),
      record: fundRec376 }).state === "funded";
    // i402r9 heal a drifted/missing counter in the same write
    tx.update(doc(db, "campaigns", id), { ...data309,
      ...(d.selectedCount239 !== sel309
        ? { selectedCount239: sel309 } : {}),
      updatedAt: serverTimestamp() });
  }), 8000);
}
// i308 applied count: promoters cannot write campaigns (admin-only rules),
// so the counter cannot be incremented on apply. Admin UI computes the
// real applied count from the applications list instead of trusting it.
// i402r24 A4: duplicate check never looked at the application's
// OWN channel link — same channel under two accounts showed green.
// Cross-check platformLink against other promoters' socials and
// other applications' platformLinks (different creatorUid only).
export function applicationChannelDup402r24(
  apps: { id: string; creatorUid: string; platformLink?: string }[],
  users: { uid: string; socials?: Record<string, string> }[]):
  Map<string, string[]> {
  const out = new Map<string, string[]>();
  const owner402r24 = new Map<string, Set<string>>();
  const claim402r24 = (link: unknown, uid: string) => {
    const c = canonicalChannel341(link);
    if (c && c.includes(".")) // host identity only, bare handle = weak
      (owner402r24.get(c) || owner402r24.set(c, new Set()).get(c)!).add(uid);
  };
  for (const u of users)
    for (const v of Object.values(u.socials || {})) claim402r24(v, u.uid);
  for (const a of apps) claim402r24(a.platformLink, a.creatorUid);
  for (const a of apps) {
    const c = canonicalChannel341(a.platformLink);
    if (!c || !c.includes(".")) continue;
    const others402r24 = [...(owner402r24.get(c) || [])]
      .filter((uid) => uid !== a.creatorUid);
    if (others402r24.length)
      out.set(a.id, [`⚠️ Same channel as another account (${c})`]);
  }
  return out;
}
// i402r25 proof author/channel truth: another person's viral post
// must not be paid. The proof link's own channel identity (TikTok
// @handle, FB page, YT @channel) is compared with the promoter's
// application channel link + saved socials, and the proof platform
// with the order's chosen platform. Mismatch blocks approve until
// a typed override reason; unknowable author (YT watch link) is
// "unknown", never a false green — the checklist tick covers it.
export function proofAuthorVerdict402r25(proofLink: string,
    channelLinks: (string | undefined)[], platform311?: string):
    { state: "match" | "mismatch" | "unknown"; proofChannel: string;
      channels: string[]; reason: string } {
  const known402r25 = (c: string) =>
    /^(facebook|tiktok|youtube|instagram)\.com\//.test(c) ? c : "";
  const proofChannel = known402r25(canonicalChannel341(proofLink));
  const channels = [...new Set(channelLinks
    .map((l) => known402r25(canonicalChannel341(l || "")))
    .filter(Boolean))];
  const host402r25 = proofChannel.split("/")[0].replace(".com", "");
  const want402r25 = String(platform311 || "").trim().toLowerCase();
  if (host402r25 && want402r25
      && ["facebook", "tiktok", "youtube", "instagram"].includes(want402r25)
      && host402r25 !== want402r25)
    return { state: "mismatch", proofChannel, channels,
      reason: `platform ${host402r25} != chosen ${want402r25}` };
  if (!proofChannel || !channels.length)
    return { state: "unknown", proofChannel, channels, reason: "" };
  if (channels.includes(proofChannel))
    return { state: "match", proofChannel, channels, reason: "" };
  // same host, different handle = another person's post
  const sameHost402r25 = channels.some((c) =>
    c.split("/")[0] === proofChannel.split("/")[0]);
  return sameHost402r25
    ? { state: "mismatch", proofChannel, channels,
        reason: `author ${proofChannel} != promoter channel ${channels.join(", ")}` }
    : { state: "unknown", proofChannel, channels, reason: "" };
}
// i402r26 logo placement truth: emptyProof defaults logoSeconds 0
// ("full duration") + a standard placement string, so a defaulted /
// absent proof pack rendered GREEN and passed the approve gate
// without the promoter ever recording anything. Recorded means: a
// proof object with a non-empty placement AND a numeric logoSeconds
// (string numbers normalised), where 0 counts as the promoter's
// full-duration CLAIM only when a proof was actually submitted
// (proofSubmittedAt402 stamp or a canonical proof link on record).
// Anything else is "not recorded" — amber in admin, typed placement
// override on approve. Standard = recorded + upper-left + 0.
export function placementVerdict402r26(d: Record<string, unknown>):
    { recorded: boolean; standard: boolean; placement: string;
      logoSeconds: number | null } {
  const proof402r26 = (d.proof && typeof d.proof === "object")
    ? d.proof as Record<string, unknown> : null;
  const placement = proof402r26
    ? String(proof402r26.placement || "").trim() : "";
  const raw402r26 = proof402r26 ? proof402r26.logoSeconds : undefined;
  const logoSeconds = typeof raw402r26 === "number"
      && Number.isFinite(raw402r26) && raw402r26 >= 0 ? raw402r26
    : typeof raw402r26 === "string"
      && /^\d+(\.\d+)?$/.test(raw402r26.trim())
      ? Number(raw402r26.trim()) : null; // i402r26 "0" normalised
  const submitted402r26 = !!d.proofSubmittedAt402
    || !!proofLinkTruth402r25(d);
  const recorded = !!proof402r26 && !!placement
    && logoSeconds !== null
    && (logoSeconds > 0 || submitted402r26);
  return { recorded, placement, logoSeconds,
    standard: recorded && logoSeconds === 0
      && /upper.?left|top.?left/i.test(placement) };
}
// i329 (0.9) applications: waiting (applied) segment first oldest,
// then decided; shortlisted first within page. 50/page cursor.
export async function fetchAdminApplications308(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<AppDoc>> {
  return adminPage329({ col: "applications",
    actionable: { field: "status", values: expandedStatusVariants402r9(["applied", "pending", "shortlisted", "waiting", "new"]) }, // i402r19
    map: (id, d) => mapApp(id, d), key: (a) => a.id,
    sort: (a, b) => (a.status === "applied" ? (a.shortlisted308 ? 0 : 1) : 2)
      - (b.status === "applied" ? (b.shortlisted308 ? 0 : 1) : 2)
      || byCreatedAsc311(a, b) }, cursor329); // i311 actionable FIFO
}
export async function rejectApplication308(id: string, reason: string): Promise<string> { // i402r27 returns notify token
  if (reason.trim().length > 500) // i387 was silently cut; notification carried full text
    throw new Error("reject-reason-too-long387");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  // rejected promoter may reapply (submitApplicationDoc allows it);
  // i309 only an applied application can be rejected (never a selected one)
  let token402r27 = "";
  await timeout(runTransaction(db, async (tx) => {
    const snap = await tx.get(doc(db, "applications", id));
    if (!snap.exists()) throw new Error("application-not-found");
    const cur402r27 = appStatus387(snap.data().status);
    // i402r27 timeout-retry: already rejected = return the stamped
    // token so act() re-notifies deduped exactly once (the first
    // attempt may have committed then lost its notification).
    if (cur402r27 === "rejected") {
      token402r27 = notifyTokenOf402r27(snap.data().rejectToken402r27,
        `reject:${id}:${isoOf311(snap.data().updatedAt)}:${String(snap.data().rejectionReason || "")}`);
      return;
    }
    if (cur402r27 !== "applied") throw new Error("application-not-rejectable"); // i387 variants
    token402r27 = notifyToken402r27();
    tx.update(doc(db, "applications", id),
      { status: "rejected", shortlisted308: false, // i387 no stale star on a rejected card
        rejectionReason: cutSafe384(reason.trim(), 500),
        rejectToken402r27: token402r27, updatedAt: serverTimestamp() });
  }), 8000);
  return token402r27;
}
export async function shortlistApplication308(id: string, on: boolean) {
  const { db } = await import("@/lib/firebase");
  const { doc, updateDoc, serverTimestamp } = await import("firebase/firestore");
  // flag only — status stays "applied" so selectApplication239 still works
  const { runTransaction } = await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => { // i309 shortlist only while applied
    const snap = await tx.get(doc(db, "applications", id));
    if (!snap.exists() || appStatus387(snap.data().status) !== "applied") throw new Error("application-not-shortlistable"); // i387 variants
    // i402r27 shortlist respects suspension like select does: a
    // suspended promoter must not be starred toward selection
    // (un-shortlisting stays allowed so the star can be removed).
    if (on && String(snap.data().creatorUid || "").trim()) {
      const u402r27 = await tx.get(doc(db, "users", String(snap.data().creatorUid)));
      if (u402r27.exists() && u402r27.data().suspended === true)
        throw new Error("promoter-suspended-shortlist402r27");
    }
    tx.update(doc(db, "applications", id), { shortlisted308: on, updatedAt: serverTimestamp() });
  }), 8000);
}
// i329 (0.9) orders: proof-waiting/dispute segment first oldest, then
// the rest; adminNotes merged for THIS page's ids only (documentId
// in-chunks, reads = notes that exist), never a 301-doc scan.
// i402 unknown/missing-status recovery writes: fresh state in-tx,
// only an unknown status moves (known = error, never a silent
// flip), no money field is touched. Admin rules already allow
// these status-only updates — no rules publish needed.
export async function restoreApplication402(id: string) {
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => {
    const snap = await tx.get(doc(db, "applications", id));
    if (!snap.exists()) throw new Error("application-not-found");
    const d = snap.data();
    if (appStatus387(d.status) !== "")
      throw new Error("application-status-known402");
    if (typeof d.orderId === "string" && d.orderId.trim())
      throw new Error("application-has-order402");
    tx.update(doc(db, "applications", id),
      { status: "applied", shortlisted308: false,
        updatedAt: serverTimestamp() });
  }), 8000);
}
export async function restoreOrderStatus402(id: string) {
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => {
    const snap = await tx.get(doc(db, "orders", id));
    if (!snap.exists()) throw new Error("order-not-found");
    const d = snap.data();
    const proof402 = (d.proof && typeof d.proof === "object")
      ? String((d.proof as Record<string, unknown>).liveLink || "") : "";
    const target402 = orderStatusRecovery402(d.status,
      !!(String(d.proofLink || "").trim() || proof402.trim()));
    if (!target402) throw new Error("order-status-known402");
    // i402m paid evidence blocks restore even when status text is
    // unknown junk: money already moved/approved can never re-enter
    // proof review and be released a second time.
    if ((Number.isInteger(d.paidCents311) && Number(d.paidCents311) > 0)
        || String(d.lastPayoutId311 || "").trim()
        || String(d.proofApprovedAt308 || "").trim())
      throw new Error("order-restore-paid402");
    // No proofSubmittedAt402 stamp: the proof is not new, queue age
    // keeps falling back to labelled order age — never a fake fresh.
    tx.update(doc(db, "orders", id),
      { status: target402, updatedAt: serverTimestamp() });
  }), 8000);
}
export async function fetchAdminOrders308(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<OrderDoc>> {
  const rank311 = (o: OrderDoc) => /proof submitted|submitted|under review/i.test(o.status) ? 0
    : orderMoneyState311(o.status) === "disputed" ? 1 : o.cancelRequestStatus === "requested" ? 2 : 3;
  const page = await adminPage329({ col: "orders",
    actionable: { field: "status", values: // i402r19 expanded proof/dispute spellings
      expandedStatusVariants402r9(["proof submitted", "submitted", "under review", "dispute open", "disputed", "dispute"]) },
    map: (id, d) => mapOrder(id, d, true), key: (o) => o.id, // i319 admin read keeps adminNote/adminFlag
    sort: (a, b) => rank311(a) - rank311(b) || byCreatedAsc311(a, b) }, cursor329); // i311 proof queue FIFO
  try { // i319 internal counted-views notes live in admin-only adminNotes;
    // tolerant fallback: rules not yet published / read denied keeps the
    // legacy order.adminNote already mapped above, never fails the queue.
    const notes319 = await fetchDocsByIds329("adminNotes", page.items.map((o) => o.id), 50);
    for (const o of page.items) {
      const doc319 = notes319.get(o.id);
      const n319 = String(doc319?.countedViewsNote319 || "");
      // i402r44 seen-state for the note CAS: adminNotes truth kept
      // separate from legacy order.adminNote ("" = no note doc seen);
      // history rides along so prior notes stay visible in admin.
      o.adminNote319 = n319;
      o.adminNoteHistory402r44 =
        adminNoteHistorySanitize402r44(doc319?.noteHistory402r44);
      if (n319) o.adminNote = n319;
    }
  } catch { /* i319 tolerant fallback: legacy adminNote stands */ }
  return page;
}
// i360 targeted order lookups (dispute amount-at-stake, cap 50, chunked).
export async function fetchAdminOrdersByIds329(ids: string[]): Promise<OrderDoc[]> {
  const docs = await fetchDocsByIds329("orders", ids, 500);
  return [...docs.entries()].map(([id, d]) => mapOrder(id, d, true));
}
// i338 (1.3) legacy orders have no expectedViews338 snapshot: fill the
// verdict warning from their applications (documentId in-chunks, cap 50,
// supporting lookup only — failure leaves "expected unknown", never 0).
export async function fetchAdminExpectedViews338(applicationIds: string[]):
  Promise<Map<string, number>> {
  const docs = await fetchDocsByIds329("applications", applicationIds, 500);
  const out338 = new Map<string, number>();
  for (const [id, d] of docs) {
    const v = typeof d.expectedViews === "number" ? d.expectedViews
      : parseViews338(String(d.expectedViews ?? "")) ?? 0;
    if (v > 0) out338.set(id, Math.floor(v));
  }
  return out338;
}
// i311 adminUpdateOrder308 deleted: dead unguarded writer, setCountedViews308 is the only amount path
// i402r44-pure-start (adminNotes note CAS/history plan; selftest
// extracts this block)
// i402r44 countedViewsNote319 was a blind tx.set merge: the note
// doc was never read in the tx and no history field existed, so
// every approve (attestation always composes a note) and every
// views-only save with a typed note silently overwrote the prior
// internal note — including rate/author/placement override audit
// text. The expectedPrev CAS covered amount/views/status only, so
// a stale tab with matching money state still wiped a newer note.
// Fix: read adminNotes in the tx, CAS against the note the owner
// saw (undefined = seen-state unknown, history append still
// protects), append every note to a capped history, identical
// retry is a no-op. Create only for an existing order (checked
// in-tx) with no note doc yet; an existing doc is update-only, so
// a deleted order can never zombie-create an orphan note.
export type AdminNoteEntry402r44 = { note: string; at: string;
  views: number; amountCents: number; approve: boolean };
export function adminNotePlan402r44(orderExists: boolean,
    noteExists: boolean, currentNote: string,
    expectedNote: string | undefined, newNote: string):
    "create" | "apply" | "noop" | "conflict" | "missing" {
  if (!orderExists) return "missing";
  if (noteExists && newNote && currentNote === newNote) return "noop";
  if (expectedNote !== undefined && currentNote !== expectedNote)
    return "conflict";
  return noteExists ? "apply" : "create";
}
export function adminNoteHistorySanitize402r44(raw: unknown):
    AdminNoteEntry402r44[] {
  if (!Array.isArray(raw)) return [];
  const out402r44: AdminNoteEntry402r44[] = [];
  for (const x402r44 of raw) {
    if (!x402r44 || typeof x402r44 !== "object") continue;
    const e402r44 = x402r44 as Record<string, unknown>;
    const note402r44 = String(e402r44.note || "").slice(0, 500);
    if (!note402r44) continue;
    out402r44.push({ note: note402r44,
      at: String(e402r44.at || "").slice(0, 40),
      views: Number.isInteger(e402r44.views) ? Number(e402r44.views) : -1,
      amountCents: Number.isInteger(e402r44.amountCents)
        ? Number(e402r44.amountCents) : -1,
      approve: e402r44.approve === true });
  }
  return out402r44.slice(-20);
}
export function adminNoteHistory402r44(prevRaw: unknown,
    currentNote: string, entry: AdminNoteEntry402r44):
    AdminNoteEntry402r44[] {
  const prev402r44 = adminNoteHistorySanitize402r44(prevRaw);
  // i402r44 legacy current note (pre-history doc) is preserved as
  // its own entry before the new one — views/amount unknown = -1,
  // never invented. Already-last current is not duplicated.
  const legacy402r44 = currentNote && currentNote !== entry.note
      && prev402r44[prev402r44.length - 1]?.note !== currentNote
    ? [{ note: currentNote.slice(0, 500), at: "", views: -1,
        amountCents: -1, approve: false }] : [];
  return [...prev402r44, ...legacy402r44, entry].slice(-20);
}
// i402r44-pure-end
// i402r45-pure-start (order.adminNote preserve plan; selftest
// extracts this block)
// i402r45 the two remaining order.adminNote writers — dispute
// outcome (resolveDispute308) and revision request
// (requestRevision308) — overwrote the prior order.adminNote with
// no trail. The adminNotes doc / countedViewsNote319 /
// noteHistory402r44 were never touched by dispute (verified: the
// only countedViewsNote319 writer is setCountedViews308), so the
// internal note + override attestation survive there; but a
// LEGACY pre-i319 internal note lives ONLY in order.adminNote,
// and a prior dispute outcome / revision ask likewise had its
// only order-side copy there (revisionHistory387 keeps revision
// asks, the dispute doc keeps its reason — the legacy internal
// note had no second copy). Fix: before overwriting, append the
// prior order.adminNote to the admin-only noteHistory402r44 in
// the SAME tx, reading adminNotes in-tx and never writing
// countedViewsNote319 on an existing doc (no r44 CAS bypass: the
// current internal note is untouched, tx contention retries).
// Recount neighbour verified clean: recount341 overwrite already
// appends recountHistory385 (note + prevStatus, cap 20).
export function orderAdminNotePreservePlan402r45(orderExists: boolean,
    noteExists: boolean, currentNote: string, lastHistoryNote: string,
    priorOrderNote: string, newOrderNote: string):
    "create" | "apply" | "noop" | "missing" {
  if (!orderExists) return "missing"; // never zombie-create a note
  if (!priorOrderNote || priorOrderNote === newOrderNote
      || priorOrderNote === currentNote
      || priorOrderNote === lastHistoryNote) return "noop";
  return noteExists ? "apply" : "create";
}
// i402r45-pure-end
// i402r45 read phase (before any tx write): plan + history for
// preserving the prior order.adminNote; returns the write-phase
// closure, or null when there is nothing to preserve. The entry
// reuses the r44 history builder, so a pre-history current
// internal note is preserved as its own legacy entry too;
// views/amount unknown = -1, never invented.
async function readOrderAdminNotePreserve402r45(
    tx: { get: (r: never) => Promise<never>;
      set: (r: never, d: never) => void;
      update: (r: never, d: never) => void },
    db: unknown, doc: (...a: never[]) => never,
    serverTimestamp: () => unknown,
    orderId: string, priorOrderNote: string, newOrderNote: string,
    attempted402r45: { yes: boolean }): Promise<(() => void) | null> {
  if (!priorOrderNote || priorOrderNote === newOrderNote) return null;
  const snap402r45 = await tx.get(doc(db as never, "adminNotes" as never,
    orderId as never) as never) as {
      exists: () => boolean;
      data: () => Record<string, unknown> };
  const noteDoc402r45 = snap402r45.exists() ? snap402r45.data() : null;
  const current402r45 = String(noteDoc402r45?.countedViewsNote319 || "");
  const hist402r45 = adminNoteHistorySanitize402r44(
    noteDoc402r45?.noteHistory402r44);
  const plan402r45 = orderAdminNotePreservePlan402r45(true,
    snap402r45.exists(), current402r45,
    hist402r45[hist402r45.length - 1]?.note || "",
    priorOrderNote, newOrderNote);
  if (plan402r45 === "noop" || plan402r45 === "missing") return null;
  attempted402r45.yes = true;
  const history402r45 = adminNoteHistory402r44(
    noteDoc402r45?.noteHistory402r44, current402r45,
    { note: priorOrderNote.slice(0, 500), at: "", views: -1,
      amountCents: -1, approve: false });
  const ref402r45 = doc(db as never, "adminNotes" as never,
    orderId as never);
  // i402r45 create only the first note doc (current note stays
  // empty, legacy order.adminNote display stands); an existing
  // doc is update-only and countedViewsNote319 is never written.
  return plan402r45 === "create"
    ? () => tx.set(ref402r45 as never, { orderId,
        countedViewsNote319: "", noteHistory402r44: history402r45,
        updatedAt: serverTimestamp() } as never)
    : () => tx.update(ref402r45 as never, { orderId,
        noteHistory402r44: history402r45,
        updatedAt: serverTimestamp() } as never);
}
// i308 counted views + amount: admin confirms real counted views; amount
// is integer cents, capped by caller at budget/creatorsNeeded. Ledger
// entry appended every time; correction allowed only before paid.
export async function setCountedViews308(order: OrderDoc, views: number, amountCents: number, note: string, approve: boolean, capCents309 = 0, overrideCap311 = false, dupOverrideReason377 = "", rateOverrideReason402r14 = "",
    opts402r25?: { proofLinkViews402?: number[]; // i402 per-link counted, sum = views
      authorOverrideReason402r25?: string;
      placementOverrideReason402r25?: string;
      attestation402r25?: string;
      expectedPrev402r25?: { amountCents: number; countedViews: number;
        status: string };
      expectedNote402r44?: string }) { // i402r44 seen adminNotes note CAS // i402r25 author/placement/attestation/CAS // i376 freeze; i377 registry override; i402r14 rate override
  if (!Number.isInteger(views) || views < 0 || !Number.isInteger(amountCents) || amountCents < 0)
    throw new Error("invalid-views-amount");
  // i375 amount-needs-views is enforced in-tx: a views-only save that
  // leaves a legacy amount untouched must not be blocked by it.
  if (approve && amountCents <= 0) throw new Error("approve-amount-zero362"); // i362 approve never releases $0
  if (approve && amountCents > 0 && views === 0) throw new Error("amount-needs-views309"); // i309 approve never releases money for zero counted views
  const { auth, db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp, collection, query, where, limit } = await import("firebase/firestore");
  const note319 = cutSafe384(note.trim(), 500);
  let approveToken402r27 = ""; // i402r27 returned to act() for exactly-once notify
  const run319 = (withNote319: boolean) => timeout(runTransaction(db, async (tx) => { // i309 fresh state + ledger, never stale UI
    const snap = await tx.get(doc(db, "orders", order.id));
    if (!snap.exists()) throw new Error("order-not-found");
    const d = snap.data();
    const st309 = normStatus98(String(d.status || ""));
    if (orderMoneyState98(st309) === "paid") throw new Error("order-already-paid");
    if (["cancelled", "canceled", "rejected", "declined", "expired", "withdrawn"].includes(st309))
      throw new Error("order-closed309");
    if (st309.includes("disput")) throw new Error("order-in-dispute309"); // dispute freeze cannot be bypassed
    // i402r15 approve/revision under a pending promoter cancel
    // request released money the promoter asked to cancel and left
    // the cancel stuck (approve-cancel then money-blocked forever).
    // Reject the cancel first, then approve.
    if (approve && String(d.cancelRequestStatus || "") === "requested")
      throw new Error("cancel-pending402r15");
    // i402r25 stale-tab CAS: approving from an old tab whose saved
    // amount/views/status no longer match the live order must not
    // silently re-decide money another session already moved.
    // i402r26 the CAS binds views-only saves too: a stale tab's
    // views write poisons the canonical countedViews + ledger and
    // the monotonic lock then blocks lowering it back.
    const exp402r25 = opts402r25?.expectedPrev402r25;
    if (exp402r25
        && (centsOf250(d) !== exp402r25.amountCents
          || (typeof d.countedViews === "number" ? d.countedViews : 0)
            !== exp402r25.countedViews
          || normStatus98(String(d.status || ""))
            !== normStatus98(exp402r25.status)))
      throw new Error(`order-stale402r25|${centsOf250(d)}|${typeof d.countedViews === "number" ? d.countedViews : 0}|${String(d.status || "").slice(0, 40)}`);
    // i402r26 views-only poison guard: counted views may only be
    // recorded against a real submitted proof in a checking /
    // approved-family state. Before, views could be saved on a
    // selected/open order with no proof at all, and the monotonic
    // lock made the poisoned number permanent.
    if (!approve && (!proofLinkTruth402r25(d)
        || !["proof submitted", "submitted", "under review",
          "revision requested", "revision", "approved",
          "proof approved", "pending payment", "payment pending",
          "completed", "complete"].includes(st309)))
      throw new Error(`views-only-proof-required402r26|${String(d.status || "unknown").slice(0, 40)}|${views}|${centsOf250(d)}`);
    // i402r25 proof author + placement gates (approve only): read
    // the application channel + promoter socials fresh in-tx.
    if (approve) {
      const appSnap402r25 = typeof d.applicationId === "string" && d.applicationId
        ? await tx.get(doc(db, "applications", d.applicationId)) : null;
      const userSnap402r25 = typeof d.creatorUid === "string" && d.creatorUid
        ? await tx.get(doc(db, "users", d.creatorUid)) : null;
      // i402r27 author gate never checked the application BELONGS to
      // this order: a mismatched applicationId borrowed another
      // promoter/campaign's channel to pass the author check and
      // release money. Hard block, no override.
      if (typeof d.applicationId === "string" && d.applicationId) {
        if (!appSnap402r25?.exists())
          throw new Error(`proof-application-missing402r27|${amountCents}|${views}`);
        const app402r27 = appSnap402r25.data();
        if (String(app402r27.creatorUid || "") !== String(d.creatorUid || "")
            || String(app402r27.campaignId || "") !== String(d.campaignId || ""))
          throw new Error(`proof-application-mismatch402r27|${amountCents}|${views}`);
      }
      const socials402r25 = userSnap402r25?.exists()
        && userSnap402r25.data().socials
        && typeof userSnap402r25.data().socials === "object"
        ? Object.values(userSnap402r25.data().socials as Record<string, unknown>)
            .map((v) => String(v || "")) : [];
      const verdicts402 = proofLinksOf402(d).map((l) => proofAuthorVerdict402r25(
        l.url,
        [appSnap402r25?.exists()
          ? String(appSnap402r25.data().platformLink || "") : "",
          ...socials402r25],
        String(d.platform311 || ""))); // i402 every link author-checked
      const verdict402r25 = verdicts402.find((v) => v.state === "mismatch")
        || verdicts402.find((v) => v.state === "unknown")
        || verdicts402[0] || proofAuthorVerdict402r25("", [], "");
      if (verdict402r25.state === "mismatch"
          && String(opts402r25?.authorOverrideReason402r25 || "").trim().length < 3)
        throw new Error(`proof-author-mismatch402r25|${verdict402r25.proofChannel}|${verdict402r25.channels.join(",")}|${verdict402r25.reason}|${amountCents}`);
      // i402r26 unknown author (shortlink / watch link / no channel
      // on record) is the same other-person's-post risk as a
      // mismatch: a checklist tick alone no longer passes it, the
      // same audited typed override reason is required.
      if (verdict402r25.state === "unknown"
          && String(opts402r25?.authorOverrideReason402r25 || "").trim().length < 3)
        throw new Error(`proof-author-unknown402r26|${verdict402r25.proofChannel}|${verdict402r25.channels.join(",")}|${amountCents}|${views}`);
      // i402r26 placement gate uses the recorded/standard truth:
      // proof object absent, placement/logoSeconds not recorded, or
      // recorded-but-nonstandard all need the typed override
      // (before, an absent proof object skipped the gate entirely
      // and defaulted logoSeconds 0 read as full-duration green).
      const place402r26 = placementVerdict402r26(d);
      if (!place402r26.standard
          && String(opts402r25?.placementOverrideReason402r25 || "").trim().length < 3)
        throw new Error(`proof-placement-override-required402r25|${(place402r26.placement || "not recorded").slice(0, 40)}|${place402r26.recorded && place402r26.logoSeconds !== null ? place402r26.logoSeconds : "not recorded"}|${amountCents}`);
    }
    if (approve && !["proof submitted", "submitted", "under review", "approved", "proof approved", "pending payment", "payment pending"].includes(st309)) // i402 "proof approved" = approved everywhere else (pending/frozen/seed) but approve refused it — money held with no release path; dead "proof_submitted" dropped (normStatus98 already spaced it)
      throw new Error("proof-not-submitted309"); // approve only real submitted proof (or correction)
    // i377 approve releases money: canonical proof link must register
    // durably in this tx (duplicate across ALL orders, not just loaded).
    const links402w = proofLinksOf402(d);
    const canonical377 = approve ? proofCanonicalOf377(d) : "";
    const fingerprint378 = approve ? proofFingerprintOf378(d) : "";
    if (approve && (!canonical377 || !fingerprint378 || !links402w.length))
      throw new Error("proof-link-required377");
    // i402 per-link counted views must sum to the total counted views.
    const perLink402 = opts402r25?.proofLinkViews402;
    if (perLink402 !== undefined) {
      if (!Array.isArray(perLink402) || perLink402.length !== links402w.length
          || perLink402.some((v) => !Number.isInteger(v) || v < 0)
          || perLink402.reduce((a, b) => a + b, 0) !== views)
        throw new Error("proof-link-views402");
    }
    const regSnaps402 = approve
      ? await Promise.all(links402w.map((l) => readProofRegistry377(
          tx as never, db, doc as never,
          canonicalProofUrl338(l.url), proofFingerprint378(l.url)))) : [];
    const regSnap377 = regSnaps402[0] || null;
    const prevViews338 = typeof d.countedViews === "number" && Number.isFinite(d.countedViews)
      ? d.countedViews : 0;
    if (views < prevViews338) throw new Error("views-decreased338"); // i338 (1.3) counted views monotonic — lower the amount instead, never rewrite counted history
    const paidCents311 = Number.isInteger(d.paidCents311) ? Number(d.paidCents311) : 0;
    if (approve && amountCents < paidCents311) throw new Error("amount-below-paid311"); // i402m views-only amount is stale UI, never judged // i311 already-paid money cannot be un-earned
    // i371 approved amount freezes once pending payment / reserved for
    // a payout request: changing it would break the declared gross /
    // reservation the promoter already withdrew against.
    if (approve && amountCents !== centsOf250(d)
        && ["pending payment", "payment pending"].includes(st309))
      throw new Error("amount-frozen371");
    // i376 freeze truth = the promoter's actual payout REQUESTS, not
    // the reserved counter (counter includes paid gross forever =
    // permanent over-freeze; missing/drifted counter = under-freeze).
    if (approve && amountCents !== centsOf250(d)) {
      if (typeof d.creatorUid !== "string" || !d.creatorUid)
        throw new Error("amount-frozen371"); // owner unknown: fail closed
      const txGet376 = tx.get as unknown as (q: unknown) =>
        Promise<{ docs: { data: () => Record<string, unknown> }[]; size: number }>;
      const pSnap376 = await txGet376(query(collection(db, "payoutRequests"),
        where("ownerUid", "==", d.creatorUid), limit(1000)));
      if (pSnap376.size >= 1000) throw new Error("payout-integrity-unverifiable324");
      if (openPayoutRemaining376(pSnap376.docs.map((x) => x.data())) > 0)
        throw new Error("amount-frozen371");
    }
    // i375 views-only save (amount unchanged, no approve) never moves
    // money, so cap / zero-views guards must not block it — they bind
    // only when the amount changes or money is released (approve).
    // i402m views-only save NEVER writes amountCents: the caller
    // passes its stale UI amount, and a recount that lowered the
    // amount meanwhile must not be silently re-raised by this save.
    const amountMoves375 = approve;
    if (amountMoves375 && amountCents > 0 && views === 0)
      throw new Error("amount-needs-views309"); // i309 no money for zero counted views
    let cap309 = Number.isInteger(d.capCents309) && Number(d.capCents309) > 0 ? Number(d.capCents309) : capCents309;
    // i402m capless legacy order: derive per-slot cap from the
    // campaign INSIDE the tx (budget/slots), never trust a caller
    // cap that may be the full budget when slots were missing.
    let derivedCap402 = 0;
    if (approve && !(Number.isInteger(d.capCents309) && Number(d.capCents309) > 0)
        && typeof d.campaignId === "string" && d.campaignId) {
      const campSnap402 = await tx.get(doc(db, "campaigns", d.campaignId));
      if (campSnap402.exists()) {
        const camp402 = campSnap402.data();
        const slots402 = Number(camp402.creatorsNeeded);
        const budget402 = Number.isInteger(camp402.budgetCents)
          ? Number(camp402.budgetCents)
          : Math.round(Number(camp402.budget || 0) * 100);
        if (Number.isInteger(slots402) && slots402 >= 1 && budget402 > 0) {
          derivedCap402 = Math.floor(budget402 / slots402);
          cap309 = derivedCap402; // tx truth beats caller cap
        } else cap309 = 0; // slots/budget unknown: cap unknown, fail closed
      }
    }
    if (amountMoves375 && cap309 <= 0 && amountCents > 0 && !overrideCap311) throw new Error("cap-unknown311"); // i311 unknown cap is not unlimited
    if (amountMoves375 && cap309 > 0 && amountCents > cap309) throw new Error("amount-above-cap309"); // per-slot cap is a hard cap
    // i402r14 amount bound to views×rate IN the tx (was UI-only
    // confirm, skipped when rate missing): above suggested+1c or
    // unknown rate needs a typed override reason, recorded below.
    const rateGate402r14 = approve ? amountRateGate402r14({ views,
      amountCents, rateCents: rateCentsOfOrder402r14(d),
      overrideReason: rateOverrideReason402r14,
      capCents402r25: cap309 > 0 ? cap309 : undefined }) : null; // i402r25 formula = min(views x rate, cap)
    if (rateGate402r14 && !rateGate402r14.ok)
      throw new Error(`approve-rate-override-required402r14|${amountCents}|${rateGate402r14.suggestedCents}|${rateGate402r14.rateCents}|${views}`);
    // i402r12 typed cap-override (owner typed the exact amount, act
    // label .cap-override audits it): snapshot the typed amount as
    // the recorded ceiling so rules orderMoneyGuard338 passes with
    // a ceiling on record instead of denying capless (which the page
    // misreported as registry-rules-pending). Never above typed.
    const overrideCap402r12 = approve && overrideCap311 && cap309 <= 0
      && amountCents > 0 ? amountCents : 0;
    const prevLedger = Array.isArray(d.viewLedger308) ? d.viewLedger308 : [];
    // i319 ledger sits on the promoter-readable order doc: its note is
    // internal, so new entries carry no note text (legacy entries stand).
    const ledger = [...prevLedger,
      { date: viewLedgerDate402r59(), views, note: "" }].slice(-50); // i402r59 Dhaka day, not UTC
    // i319 (0.8) internal note lives in admin-only adminNotes/{orderId}
    // in the SAME transaction — never on the promoter-readable order.
    // i402r44 composed + read + CAS-checked BEFORE any tx write
    // (Firestore reads precede writes; registry writes follow).
    const rateOverride402r14 = cutSafe384(
      String(rateOverrideReason402r14 || "").trim(), 300);
    const noteAll402r14 = cutSafe384([note319,
      // i402r25 checklist attestation + author/placement overrides
      // are recorded with the approve, never just shown as text.
      approve && opts402r25?.attestation402r25
        ? `[verify402r25 ${cutSafe384(opts402r25.attestation402r25, 160)}]` : "",
      approve && String(opts402r25?.authorOverrideReason402r25 || "").trim()
        ? `[author-override402r25] ${cutSafe384(String(opts402r25?.authorOverrideReason402r25 || "").trim(), 200)}` : "",
      approve && String(opts402r25?.placementOverrideReason402r25 || "").trim()
        ? `[placement-override402r25] ${cutSafe384(String(opts402r25?.placementOverrideReason402r25 || "").trim(), 200)}` : "",
      rateOverride402r14
        ? `[rate-override402r14 amount ${amountCents} views ${views} rateCents ${rateGate402r14?.rateCents ?? 0} suggested ${rateGate402r14?.suggestedCents ?? 0}] ${rateOverride402r14}`
        : ""].filter(Boolean).join(" "), 500);
    let notePlan402r44: ReturnType<typeof adminNotePlan402r44> | null = null;
    let noteHistory402r44: AdminNoteEntry402r44[] = [];
    if (withNote319 && noteAll402r14) {
      const noteSnap402r44 = await tx.get(doc(db, "adminNotes", order.id));
      const noteDoc402r44 = noteSnap402r44.exists()
        ? noteSnap402r44.data() : null;
      notePlan402r44 = adminNotePlan402r44(true, noteSnap402r44.exists(),
        String(noteDoc402r44?.countedViewsNote319 || ""),
        opts402r25?.expectedNote402r44, noteAll402r14);
      if (notePlan402r44 === "conflict")
        throw new Error("admin-note-changed402r44"); // i402r44 stale tab: newer note protected, nothing saved
      noteHistory402r44 = adminNoteHistory402r44(
        noteDoc402r44?.noteHistory402r44,
        String(noteDoc402r44?.countedViewsNote319 || ""),
        { note: noteAll402r14, at: new Date().toISOString(), views,
          amountCents: approve ? amountCents : centsOf250(d), approve });
    }
    if (approve) links402w.forEach((l, i402) => applyProofRegistry377(
      tx as never, db, doc as never, serverTimestamp, regSnaps402[i402],
      { orderId: order.id, creatorUid: String(d.creatorUid || ""),
        campaignId: String(d.campaignId || ""), amountCents,
        views: perLink402 ? perLink402[i402] : (i402 === 0 ? views : 0),
        canonical: canonicalProofUrl338(l.url),
        fingerprint: proofFingerprint378(l.url),
        overrideReason: dupOverrideReason377,
        actorUid: auth.currentUser?.uid || "admin" })); // i402 every link registered
    tx.update(doc(db, "orders", order.id), {
      countedViews: views, viewLedger308: ledger,
      ...(links402w.length ? { proofLinks: links402w.map((l, i402) => ({
          ...l, countedViews: perLink402 ? perLink402[i402] : l.countedViews })) } : {}), // i402 per-link truth
      ...(approve ? { amountCents } : {}), // i402m views-only: amount untouched
      ...(derivedCap402 > 0 ? { capCents309: derivedCap402 }
        : overrideCap402r12 > 0 ? { capCents309: overrideCap402r12 } : {}), // snapshot derived/typed-override cap i402r12
      // i309 "pending payment" is the available/withdrawable state in
      // Earnings+Wallet; plain "approved" there means still pending.
      ...(approve ? { status: "pending payment", proofApprovedAt308: new Date().toISOString(),
        // i402r27 deterministic approve token: identical retry (same
        // amount/views/post) re-notifies deduped exactly once; a
        // changed amount/views/post is a new event, new token.
        approveToken402r27: (approveToken402r27 =
          `ntok402r27-approve-${hash311(`${order.id}|${amountCents}|${views}|${canonical377}`)}`) } : {}),
      updatedAt: serverTimestamp(),
    });
    // i402r44 create only the first note doc for this existing
    // order; existing doc is update-only (never set-merge zombie),
    // noop = identical retry already recorded, no duplicate entry.
    if (notePlan402r44 === "create")
      tx.set(doc(db, "adminNotes", order.id),
        { orderId: order.id, countedViewsNote319: noteAll402r14,
          noteHistory402r44, updatedAt: serverTimestamp() });
    else if (notePlan402r44 === "apply")
      tx.update(doc(db, "adminNotes", order.id),
        { orderId: order.id, countedViewsNote319: noteAll402r14,
          noteHistory402r44, updatedAt: serverTimestamp() });
  }), 8000);
  try { await run319(true);
    if (approve && order.creatorUid) { // i362 sync failure surfaced, never swallowed
      try { await syncPayoutLedger353(order.creatorUid); }
      catch { throw new Error("ledger-sync-failed362"); } // views/amount saved, ledger anchor stale
    }
  }
  catch (e319) {
    // i319 backward compat: until the adminNotes rules are published the
    // note write is denied; money/views must not be blocked by note
    // storage, so retry without the note anywhere and say so honestly.
    const code319 = String((e319 as { code?: string })?.code || (e319 as Error)?.message || "");
    if (!/permission-denied|PERMISSION_DENIED/.test(code319)) throw e319;
    if (!note319 && !String(rateOverrideReason402r14 || "").trim()
        && !opts402r25?.attestation402r25 && !opts402r25?.authorOverrideReason402r25
        && !opts402r25?.placementOverrideReason402r25) // i402r25 attestation note write denied = note fallback, not registry // i377 approve denied with no note write = registry rules pending; nothing saved
      if (approve) throw new Error("proof-registry-rules-pending377");
      throw e319;
    try { await run319(false); }
    catch (e377) { // note-free retry still denied on approve = registry, not the note
      const c377 = String((e377 as { code?: string })?.code || (e377 as Error)?.message || "");
      if (approve && /permission-denied|PERMISSION_DENIED/.test(c377))
        throw new Error("proof-registry-rules-pending377");
      throw e377;
    }
    // i375 fallback must still re-anchor the ledger on approve (was
    // skipped, leaving a stale anchor behind a "Failed" message).
    if (approve && order.creatorUid) {
      try { await syncPayoutLedger353(order.creatorUid); }
      catch { throw new Error("ledger-sync-failed362"); } // saved, sync failed wins
    }
    throw new Error("admin-note-rules-pending319"); // views saved, note NOT saved
  }
  return approveToken402r27; // i402r27 "" on views-only (no notify)
}
// i377 one-tap seed: register proofs of already money-released orders
// (pre-registry approvals) so a duplicate submitted later blocks.
// Never overwrites an existing registration; collisions/duplicates are
// REPORTED with both amounts for owner decision. Bounded scan (501),
// truncated flag honest. i379 legacy status spellings enumerated.
export type ProofRegistrySeed377 = { scanned: number; registered: number;
  already: number; truncated: boolean; failed398?: number;
  duplicates: { orderId: string; amountCents: number;
    existingOrderId: string; existingAmountCents: number }[] };
// i379 seed status spellings: Firestore `in` is exact-match, so
// legacy variants (Title Case, UPPER, pending_payment, payment-sent,
// complete, payment/payout sent) were silently missed by the seed
// and their proofs stayed unregistered. Enumerate spellings, query
// in <=30-value chunks, merge + dedupe, truncated if any chunk caps.
export const SEED_MONEY_STATUSES379 = ["approved", "proof approved",
  "pending payment", "payment pending", "paid", "payment sent",
  "payout sent", "completed", "complete",
  // i402r12 paid synonyms: money already released under these
  // spellings must seed its proof too, or a duplicate could pay again
  "paid out", "disbursed", "transferred", "settled", "released"];
export function statusSpellingVariants379(bases379: string[]): string[] {
  const out379 = new Set<string>();
  for (const base379 of bases379) {
    const title379 = base379.replace(/\b\w/g, (c379) => c379.toUpperCase());
    for (const v379 of [base379, title379, base379.toUpperCase(),
        base379.replace(/ /g, "_"), base379.replace(/ /g, "-"),
        title379.replace(/ /g, "_")]) out379.add(v379);
  }
  return [...out379];
}
export const seedStatusVariants379 = (): string[] =>
  expandedStatusVariants402r9(SEED_MONEY_STATUSES379); // i402r17 padded/UPPER_ paid proof must seed too
// i402r9 expanded spellings for AGGREGATE / slot-count queries only:
// statusSpellingVariants379 misses padded (" selected"), UPPER_
// underscore/hyphen and Title-Hyphen forms, so a legacy doc in one
// of those spellings was invisible to liability/owed sums and to
// the selection slot count (canonicalisers trim/normalise them, so
// every other surface counted them). Lists can exceed Firestore's
// 30-value `in` cap — aggregate callers chunk (see fetchLiability334
// / fetchAdminMoney345); never use this in a queue query.
export function expandedStatusVariants402r9(bases: string[]): string[] {
  const out = new Set<string>();
  for (const base of bases) {
    const title = base.replace(/\b\w/g, (c) => c.toUpperCase());
    const upper = base.toUpperCase();
    for (const v of [base, title, upper,
        base.replace(/ /g, "_"), base.replace(/ /g, "-"),
        title.replace(/ /g, "_"), title.replace(/ /g, "-"),
        upper.replace(/ /g, "_"), upper.replace(/ /g, "-"),
        ` ${base}`, `${base} `, ` ${title}`, `${title} `]) out.add(v);
  }
  return [...out];
}
// i379 payout pending spellings for actionable segment + triage:
// counts/money already accept Title/UPPER/underscore variants, so a
// "Requested" payout was counted pending but buried behind history.
export const PAYOUT_PENDING_VARIANTS379 = statusSpellingVariants379(
  ["requested", "processing", "pending", "pending payment", "approved", "scheduled",
   "in progress"]);
// i384 ONE spelling set per money/queue state, shared by counts,
// All-amounts, liability board, triage and queue segments. Before:
// triage/queue accepted UPPER/underscore spellings (i379) while
// counts/money/liability matched only lower+Title, so a "PENDING" /
// "in_progress" payout showed actionable in its queue but was
// missing from Overview waiting/reserved/owed — two figures on the
// same screen disagreed. Every list stays <=30 (Firestore in cap).
export const ORDER_AVAILABLE_VARIANTS384 = statusSpellingVariants379(
  ["pending payment", "payment pending", "completed", "complete"]);
export const ORDER_PENDING_VARIANTS384 = statusSpellingVariants379(
  ["approved", "proof approved"]);
export const ORDER_DISPUTED_VARIANTS384 = statusSpellingVariants379(
  ["dispute open", "disputed", "dispute"]);
export const ORDER_PROOF_VARIANTS384 = statusSpellingVariants379(
  ["proof submitted", "submitted", "under review"]);
export const PAYOUT_FAILED_VARIANTS384 = statusSpellingVariants379(
  ["failed", "failure", "returned", "rejected", "declined",
   "cancelled", "canceled"]);
export const PAYOUT_PAID_VARIANTS384 = statusSpellingVariants379(
  ["paid", "completed", "complete", "success", "successful", "sent"]);
// i402 application waiting = every appStatus387 waiting spelling.
// Counts/triage/queue-actionable matched only "applied" spellings,
// so a legacy "pending"/"waiting"/"new" application was decidable
// in its tab but invisible to Overview waiting + triage (5 bases
// x 6 spellings = 30, exactly the Firestore in cap).
export const APP_WAITING_VARIANTS402 = statusSpellingVariants379(
  ["applied", "pending", "shortlisted", "waiting", "new"]);
export const OPEN_VARIANTS384 = statusSpellingVariants379(["open"]);
export const REPORT_OPEN_VARIANTS384 = statusSpellingVariants379(
  ["open", "under review"]); // includes canonical under-review
export const VERIFY_PENDING_VARIANTS384 = statusSpellingVariants379(
  // i391 "under review"/"requested" legacy spellings sat outside the
  // queue+count+triage entirely (baseWhere queue: no residual page)
  ["pending", "appeal pending", "under review", "requested"]);
export async function seedProofRegistry377(): Promise<ProofRegistrySeed377> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const variants379 = seedStatusVariants379();
  const chunks379: string[][] = [];
  for (let i379 = 0; i379 < variants379.length; i379 += 30)
    chunks379.push(variants379.slice(i379, i379 + 30));
  // i402r22 bounded-scan continuation: the old single limit(501)
  // per spelling chunk had NO continuation — past 500 money orders
  // in one chunk, re-running the seed returned the same first 500
  // (already registered) and the rest stayed unregistered forever,
  // so a duplicate of order #501 could still pay. Cursor-walk each
  // chunk to exhaustion (cap 5000/chunk, truncated stays honest).
  let truncated402r22 = false;
  const snaps379 = await Promise.all(chunks379.map(async (chunk379) => {
    const docs402r22: { id: string;
      data: () => Record<string, unknown> }[] = [];
    let cursor402r22: unknown = null;
    for (;;) {
      const cons402r22: unknown[] = [fs.where("status", "in", chunk379)];
      if (cursor402r22) cons402r22.push(fs.startAfter(cursor402r22 as never));
      cons402r22.push(fs.limit(501));
      const s402r22 = await timeout(fs.getDocs(fs.query(
        fs.collection(db, "orders"), ...(cons402r22 as never[]))), 15000);
      docs402r22.push(...(s402r22.docs as never[]));
      if (s402r22.docs.length < 501) break; // chunk exhausted
      if (docs402r22.length >= 5000) { truncated402r22 = true; break; }
      cursor402r22 = s402r22.docs[s402r22.docs.length - 1];
    }
    return { docs: docs402r22, size: docs402r22.length };
  }));
  const byId379 = new Map<string, { id: string; data: () => Record<string, unknown> }>();
  for (const s379 of snaps379) for (const d379 of s379.docs)
    if (SEED_MONEY_STATUSES379.includes(
        normStatus98(String(d379.data().status || ""))))
      byId379.set(d379.id, d379 as never);
  const snap = { docs: [...byId379.values()],
    size: truncated402r22 ? 501 : byId379.size };
  // i402r36 seed EVERY link: only the primary was registered, so a
  // duplicate of video #2..20 of a pre-registry approved order
  // could still be paid on another order.
  const rows = snap.docs.flatMap((x) => {
    const d402r36 = x.data() as Record<string, unknown>;
    const links402r36 = proofLinksOf402(d402r36);
    const list402r36 = links402r36.length ? links402r36.map((l) => ({
        url: l.url, views402r36: l.countedViews }))
      : [{ url: proofLinkTruth402r25(d402r36),
          views402r36: typeof d402r36.countedViews === "number"
            ? Math.floor(d402r36.countedViews) : 0 }];
    return list402r36.map((l) => ({ id: x.id, d: d402r36,
      views402r36: l.views402r36,
      canonical: canonicalProofUrl338(l.url),
      fingerprint: proofFingerprint378(l.url) }));
  }).filter((r) => r.canonical && r.fingerprint);
  // i378 seed writes pr2 fingerprint docs and honours legacy i377
  // claims (either doc naming another order = reported duplicate).
  // i402r22 registry lookup must cover EVERY scanned row: the old
  // cap 501 silently dropped existing claims past row 501, so the
  // seed batch.set OVERWROTE those registry docs (overrides reset,
  // claim could move to a duplicate order).
  const [existing, legacyExisting378] = await Promise.all([
    fetchDocsByIds329("proofRegistry377",
      rows.map((r) => proofRegistryId378(r.fingerprint)), rows.length),
    fetchDocsByIds329("proofRegistry377",
      rows.map((r) => proofRegistryId377(r.canonical)), rows.length)]);
  const seen = new Map<string, { orderId: string; amountCents: number }>();
  const duplicates: ProofRegistrySeed377["duplicates"] = [];
  let already = 0;
  const toCreate: typeof rows = [];
  for (const r of rows) {
    const amountCents = centsOf250(r.d);
    const regNew378 = existing.get(proofRegistryId378(r.fingerprint));
    const reg = regNew378
      || legacyExisting378.get(proofRegistryId377(r.canonical));
    if (reg && (regNew378 || String(reg.orderId || "") !== r.id)) {
      // i378 own LEGACY-only claim falls through to create the pr2 doc
      // (migration), so URL variants of this post block from now on.
      if (String(reg.orderId || "") === r.id) already++;
      else duplicates.push({ orderId: r.id, amountCents,
        existingOrderId: String(reg.orderId || ""),
        existingAmountCents: Number.isInteger(reg.amountCents) ? Number(reg.amountCents) : 0 });
      continue;
    }
    const first = seen.get(r.fingerprint);
    if (first) { duplicates.push({ orderId: r.id, amountCents,
      existingOrderId: first.orderId, existingAmountCents: first.amountCents }); continue; }
    seen.set(r.fingerprint, { orderId: r.id, amountCents });
    toCreate.push(r);
  }
  // i398 small batches, failures collected per batch: one bad doc
  // must not all-or-nothing 400 registrations. registered counts
  // only batches that actually committed; failed398 is reported.
  let registered398 = 0, failed398 = 0;
  for (let i = 0; i < toCreate.length; i += 50) {
    const batch = fs.writeBatch(db);
    for (const r of toCreate.slice(i, i + 50))
      batch.set(fs.doc(db, "proofRegistry377", proofRegistryId378(r.fingerprint)), {
        canonical377: r.canonical.slice(0, 500),
        fingerprint378: r.fingerprint.slice(0, 600), orderId: r.id,
        creatorUid: String(r.d.creatorUid || "").slice(0, 128),
        campaignId: String(r.d.campaignId || "").slice(0, 200),
        amountCents: centsOf250(r.d),
        views377: r.views402r36, // i402r36 per-link views
        overrides377: [], createdAt: fs.serverTimestamp(),
        updatedAt: fs.serverTimestamp() });
    try { await timeout(batch.commit(), 8000);
      registered398 += Math.min(50, toCreate.length - i);
    } catch { failed398 += Math.min(50, toCreate.length - i); }
  }
  return { scanned: rows.length, registered: registered398, already,
    truncated: truncated402r22, duplicates, failed398 }; // i402r22
}
export async function requestRevision308(id: string, note: string): Promise<string> { // i402r27 notify token
  const noteErr387 = revisionPlan387("submitted", note); // i387 note bounds
  if (!noteErr387.ok) throw new Error(noteErr387.error);
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  let token402r27 = "";
  const attempted402r45 = { yes: false }; // i402r45 preserve attempted
  const run402r45 = (preserve402r45: boolean) =>
    timeout(runTransaction(db, async (tx) => { // i309 revision only from submitted proof
    const snap = await tx.get(doc(db, "orders", id));
    if (!snap.exists()) throw new Error("order-not-found");
    if (String(snap.data().cancelRequestStatus || "") === "requested")
      throw new Error("cancel-pending402r15"); // i402r15 decide the cancel first
    const plan387 = revisionPlan387(String(snap.data().status || ""), note);
    if (!plan387.ok) throw new Error(plan387.error); // i387 fresh status
    // i402r27 timeout-retry: same revision already requested with the
    // same note = return the stamped token, act() re-notifies deduped
    // exactly once (no duplicate history entry, no lost notice).
    if (normStatus98(String(snap.data().status || "")) === "revision requested"
        && String(snap.data().adminNote || "") === cutSafe384(note.trim(), 500)) {
      token402r27 = notifyTokenOf402r27(snap.data().revisionToken402r27,
        `revision:${id}:${cutSafe384(note.trim(), 500)}:${Array.isArray(snap.data().revisionHistory387) ? snap.data().revisionHistory387.length : 0}`);
      return;
    }
    token402r27 = notifyToken402r27();
    // i387 revision history: repeat revisions used to overwrite
    // adminNote with no count/trail, so round 1 vs round 5 (and
    // what was asked each time) was invisible to the owner.
    const hist387 = Array.isArray(snap.data().revisionHistory387)
      ? snap.data().revisionHistory387 as unknown[] : [];
    // i402r45 preserve the prior order.adminNote (legacy internal
    // note / dispute outcome) in admin-only history before this
    // revision ask overwrites it; read before any tx write.
    const preserveWrite402r45 = preserve402r45
      ? await readOrderAdminNotePreserve402r45(tx as never, db,
          doc as never, serverTimestamp, id,
          String(snap.data().adminNote || ""),
          cutSafe384(note.trim(), 500), attempted402r45) : null;
    tx.update(doc(db, "orders", id), { status: "Revision requested",
      revisionToken402r27: token402r27,
      adminNote: cutSafe384(note.trim(), 500),
      revisionHistory387: [...hist387.slice(-19),
        { note: cutSafe384(note.trim(), 500),
          at: new Date().toISOString(),
          prevStatus: String(snap.data().status || ""),
          amountCents: centsOf250(snap.data()) }],
      updatedAt: serverTimestamp() });
    preserveWrite402r45?.(); // i402r45 same tx, history append only
    }), 8000);
  try { await run402r45(true); }
  catch (e402r45) {
    // i402r45 note preservation must never block the revision:
    // rules-pending denial retries without it (prior note then
    // overwritten as before) and says so honestly after commit.
    const code402r45 = String((e402r45 as { code?: string })?.code
      || (e402r45 as Error)?.message || "");
    if (!attempted402r45.yes
        || !/permission-denied|PERMISSION_DENIED/.test(code402r45))
      throw e402r45;
    await run402r45(false);
    throw new Error("admin-note-preserve-rules-pending402r45");
  }
  return token402r27;
}
// i402r7 extension confirm must never move a deadline BACKWARD:
// confirming an older request after a later one already extended
// the order keeps the later date. Pure for selftest sims.
export function extensionDeadline402(current: string, newDate: string): string {
  const cur = String(current || "").slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(cur) && cur > newDate ? cur : newDate;
}
export async function decideExtension308(order: OrderDoc, index: number, confirm: boolean,
    expected402?: { newDate: string; at: string }): Promise<string> { // i402r27 notify token
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  let token402r27 = "";
  await timeout(runTransaction(db, async (tx) => { // i309 decide on fresh extensions, never clobber new requests
    const snap = await tx.get(doc(db, "orders", order.id));
    if (!snap.exists()) throw new Error("order-not-found");
    const exts = normaliseExtensions(snap.data().extensionRequests); // i402r27 retry check before closed guard: re-notify must survive later order state
    // i402r27 timeout-retry: same request already decided the same
    // way = return its stamped token so act() re-notifies deduped
    // exactly once (decline previously had no notify at all).
    const rawExt402r27 = (Array.isArray(snap.data().extensionRequests)
      ? snap.data().extensionRequests[index] : null) as Record<string, unknown> | null;
    if (exts[index] && exts[index].status === (confirm ? "confirmed" : "declined")
        && expected402 && exts[index].newDate === expected402.newDate
        && exts[index].at === expected402.at) {
      token402r27 = notifyTokenOf402r27(rawExt402r27?.decidedToken402r27,
        `extension:${order.id}:${index}:${exts[index].newDate}:${exts[index].at}:${exts[index].status}`);
      return;
    }
    const st313 = normStatus98(String(snap.data().status || ""));
    // i402r15 paid synonyms ("paid out"/settled/...) + available
    // (pending payment/completed) slipped the raw list: extension
    // moved deadlines on money-released orders.
    if (["paid", "available", "excluded"].includes(orderMoneyState98(st313))
        || st313.includes("disput")) throw new Error("order-closed309"); // i313 extension never revives closed/paid/disputed
    if (!exts[index] || exts[index].status !== "requested") throw new Error("extension-not-pending309");
    // i402r7 index alone is not identity: if the array changed
    // since the card loaded, deciding by position could confirm a
    // DIFFERENT request than the one the owner read. The card
    // passes the exact request it showed; mismatch = refuse.
    if (expected402 && (exts[index].newDate !== expected402.newDate
        || exts[index].at !== expected402.at))
      throw new Error("extension-changed402");
    token402r27 = notifyToken402r27();
    const next = exts.map((e, i) => i === index ? { ...e, status: confirm ? "confirmed" as const : "declined" as const,
      decidedToken402r27: token402r27 } : e); // i402r27 token rides the decided entry
    tx.update(doc(db, "orders", order.id), {
      extensionRequests: next,
      ...(confirm ? { deliveryDate: extensionDeadline402(
        String(snap.data().deliveryDate || ""), next[index].newDate) } : {}),
      updatedAt: serverTimestamp(),
    });
  }), 8000);
  return token402r27;
}
export async function decideCancel308(order: OrderDoc, approve: boolean): Promise<string> { // i402r27 notify token
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  let creator371 = "";
  let token402r27 = "";
  await timeout(runTransaction(db, async (tx) => { // i309 cancel only a pending request, never available/paid money; slot freed
    const snap = await tx.get(doc(db, "orders", order.id));
    if (!snap.exists()) throw new Error("order-not-found");
    const d = snap.data();
    creator371 = String(d.creatorUid || ""); // i371
    // i402r27 timeout-retry: cancel already decided the same way =
    // return stamped token, act() re-notifies deduped exactly once
    // (cancel-reject previously had no promoter notify at all).
    if (d.cancelRequestStatus === (approve ? "approved" : "rejected")) {
      token402r27 = notifyTokenOf402r27(d.cancelToken402r27,
        `cancel:${order.id}:${String(d.cancelRequestStatus)}:${isoOf311(d.updatedAt)}`);
      return;
    }
    if (d.cancelRequestStatus !== "requested") throw new Error("cancel-not-pending309");
    token402r27 = notifyToken402r27();
    // i402r12 cancel-approve must not close a DISPUTED order (slot
    // freed + status cancelled under a live dispute = evidence/money
    // freeze bypass); mirror decideExtension308. Rejecting the
    // cancel request stays allowed — it changes nothing else.
    if (approve && String(d.status || "").toLowerCase().includes("disput"))
      throw new Error("order-in-dispute309");
    const money309 = orderMoneyState98(String(d.status || ""));
    const paidCents313 = Number.isInteger(d.paidCents311) ? Number(d.paidCents311) : 0;
    if (approve && (money309 === "paid" || money309 === "available" || paidCents313 > 0
        || (centsOf250(d) > 0 && d.proofApprovedAt308))) // i313 approved/partial money never cancelled away
      throw new Error("order-money-released309");
    const campRef309 = approve && typeof d.campaignId === "string" && d.campaignId ? doc(db, "campaigns", d.campaignId) : null;
    const campSnap309 = campRef309 ? await tx.get(campRef309) : null;
    const appRef309 = approve && typeof d.applicationId === "string" && d.applicationId ? doc(db, "applications", d.applicationId) : null;
    const appSnap309 = appRef309 ? await tx.get(appRef309) : null;
    tx.update(doc(db, "orders", order.id), {
      cancelRequestStatus: approve ? "approved" : "rejected",
      cancelToken402r27: token402r27,
      ...(approve ? { status: "cancelled" } : {}),
      updatedAt: serverTimestamp(),
    });
    // i319 no double slot-free: decrement ONLY while the application is
    // still selected (a prior cancel/dispute close already freed it).
    if (appRef309 && appSnap309?.exists() && appStatus387(appSnap309.data().status) === "selected") {
      if (campRef309 && campSnap309?.exists()) {
        const sel309 = Number.isInteger(campSnap309.data().selectedCount239) ? Number(campSnap309.data().selectedCount239) : 0;
        tx.update(campRef309, { selectedCount239: Math.max(0, sel309 - 1), updatedAt: serverTimestamp() });
      }
      tx.update(appRef309, { status: "withdrawn", updatedAt: serverTimestamp() });
    }
  }), 8000);
  if (approve && creator371) { // i371 cancelled order leaves gross: re-anchor
    try { await syncPayoutLedger353(creator371); }
    catch { throw new Error("ledger-sync-failed362"); }
  }
  return token402r27;
}
function mapPayout329(id: string, d: Record<string, unknown>): PayoutDoc {
  const ca = d.createdAt as { toDate?: () => Date } | string | undefined;
  return { id, amountCents: Number.isInteger(d.amountCents) ? Number(d.amountCents) : undefined,
    amountKnown402r25: moneyKnown402r25(d),
    amount: centsOf250(d) / 100, method: String(d.method || ""),
    account: String(d.account || ""), status: String(d.status || "unknown"), // i391 missing status is unknown-held, never labelled requested
    ownerUid: String(d.ownerUid || ""),
    createdAt: typeof ca === "string" ? ca : ca?.toDate ? ca.toDate().toISOString() : undefined,
    reference: typeof d.reference === "string" ? d.reference : undefined,
    holderName: typeof d.holderName === "string" ? d.holderName : undefined,
    paidCents322: Number.isInteger(d.paidCents322) ? Number(d.paidCents322) : undefined, // i322
    grossCents234: Number.isInteger(d.grossCents234) ? Number(d.grossCents234) : undefined, // i324 declared snapshot
    receipts322: mapReceipts322(d.receipts322) };
}
// i329 (0.9) payouts: pending segment FIRST oldest (a pending payout
// can never hide past the cap behind paid history), then the rest;
// 50/page cursor. Pending count/total come from count queries.
// i392 payout-run snapshot rows by id (bounded 500, chunked inside
// fetchDocsByIds329): refresh-preserve pages are actionable-first,
// so paid run rows can fall out of the loaded queue and strand run
// progress at "unknown" — merge exactly the missing snapshot ids.
export async function fetchAdminPayoutsByIds392(ids: string[]):
    Promise<PayoutDoc[]> {
  const docs = await fetchDocsByIds329("payoutRequests", ids, 500);
  return [...docs.entries()].map(([id, d]) => mapPayout329(id, d));
}
export async function fetchAdminPayouts308(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<PayoutDoc>> {
  return adminPage329({ col: "payoutRequests",
    actionable: { field: "status", values: expandedStatusVariants402r9(["requested", "processing", "pending", "pending payment", "approved", "scheduled", "in progress"]) }, // i402r19 padded pending never buried
    map: mapPayout329, key: (x) => x.id,
    sort: (a, b) => { const pa = payoutStatus98(a.status), pb = payoutStatus98(b.status); // i311 pending oldest, paid newest
      const rank = (x: string) => x === "pending" ? 0 : x === "unknown" ? 1 : x === "paid" ? 2 : 3;
      if (rank(pa) !== rank(pb)) return rank(pa) - rank(pb);
      return pa === "paid" ? String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
        : byCreatedAsc311(a, b); } }, cursor329);
}
// i308 admin notification producer (rules: notifications create is admin-only)
export async function createNotification308(ownerUid: string, icon: string, text: string, href = "/dashboard", eventKey311?: string, strict381 = false) {
  if (!ownerUid || !text.trim()) return;
  // i381 manual send is strict: over-cap text throws instead of a
  // silent slice (the manual UI blocks over-cap before this).
  // i382 templated notices: rules cap nothing, so store cap is 1000
  // with a visible … past it (notificationText382); the admin result
  // line reports truncation — never a silent cut at 300 again.
  if (strict381 && text.trim().length > NOTIFICATION_MAX381)
    throw new Error("notification-too-long381");
  const body382 = notificationText382(text).text;
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  // i311 deterministic id from event key (once-only transitions dedupe);
  // repeatable/manual sends pass a nonce key from the caller.
  const key311 = eventKey311 || `nonce-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  const id311 = `notif-${hash311(ownerUid + "|" + key311)}`;
  await timeout(runTransaction(db, async (tx) => {
    const ref311 = doc(db, "notifications", id311);
    if ((await tx.get(ref311)).exists()) return; // create-if-absent no-op
    tx.set(ref311, { ownerUid, icon: notificationIcon383(icon), text: body382, // i382 1000-cap, …-marked; i383 grapheme-safe icon
      href: safeInternalHref311(href), read: false, createdAt: serverTimestamp() });
  }), 8000);
}
export type AdminUser308 = { uid: string; name: string; username: string; category: string; location: string;
  verified: boolean; verificationStatus: string; publicVisible: boolean; platforms: string[];
  socials: Record<string, string>; followers: string; bio: string; createdAt?: string; updatedAt?: string;
  suspended: boolean; // i315 users.suspended, merged below
  walletChangedAt324?: string; walletFirstAt324?: string; walletChangeCount324?: number;
  payoutReservedCents234?: number; walletNums324?: Record<string, string> }; // i324 (0.1+0.5) admin flags
function mapAdminUser329(uid: string, d: Record<string, unknown>,
  u: Record<string, unknown> | undefined): AdminUser308 {
  return { uid, name: String(d.name || "Promoter"), username: String(d.username || ""),
    category: String(d.category || ""), location: String(d.location || ""),
    verified: d.verified === true, verificationStatus: searchTraceNorm402r48(d.verificationStatus) || "", // i402r48
    publicVisible: d.publicVisible === true, suspended: u?.suspended === true, // i315
    walletChangedAt324: isoOf311(u?.walletChangedAt324) || undefined, // i324
    walletFirstAt324: isoOf311(u?.walletFirstAt324) || undefined,
    walletChangeCount324: Number.isInteger(u?.walletChangeCount324)
      ? Number(u?.walletChangeCount324) : undefined,
    payoutReservedCents234: Number.isInteger(u?.payoutReservedCents234)
      ? Number(u?.payoutReservedCents234) : undefined,
    walletNums324: sanitizeWallet177(u?.payoutWallet177).nums,
    platforms: Array.isArray(d.platforms) ? (d.platforms as string[]) : [],
    socials: socialsNorm402r50(d.socials), // i402r50 trimmed values only, blank/non-string dropped
    followers: String(d.followers || "—"), bio: String(d.bio || ""),
    createdAt: isoOf311(d.createdAt) || undefined,
    updatedAt: isoOf311(d.updatedAt) || undefined }; // i402 recent-activity sort
}
// i329 (0.9) promoters: creators ordered 50/page; suspended/wallet/
// counter merged from users docs for THIS page's uids only (failure
// stays loud, never fake-unsuspended / fake-no-cooling).
export async function fetchAdminUsers308(cursor329?: AdminCursor329 | null,
  totalHint329?: number | null): Promise<AdminPage329<AdminUser308>> {
  const page = await adminPage329({ col: "creators", totalHint: totalHint329,
    map: (id, d) => mapAdminUser329(id, d, undefined), key: (u) => u.uid,
    sort: (a, b) => a.name.localeCompare(b.name) || a.uid.localeCompare(b.uid) }, cursor329); // i311 name asc within page
  const usersByUid = await fetchDocsByIds329("users", page.items.map((u) => u.uid), 50);
  page.items = page.items.map((u) => {
    const merged = mapAdminUser329(u.uid, {}, usersByUid.get(u.uid));
    return { ...u, suspended: merged.suspended,
      walletChangedAt324: merged.walletChangedAt324,
      walletFirstAt324: merged.walletFirstAt324,
      walletChangeCount324: merged.walletChangeCount324,
      payoutReservedCents234: merged.payoutReservedCents234,
      walletNums324: merged.walletNums324 };
  });
  return page;
}
// i360 targeted promoter lookups for a queue page (cap 50 reads per
// collection, chunked 30+20): name/suspended/wallet/counter.
export async function fetchAdminUsersByIds329(uids: string[]): Promise<AdminUser308[]> {
  const [creators, users] = await Promise.all([
    fetchDocsByIds329("creators", uids, 50),
    fetchDocsByIds329("users", uids, 50),
  ]);
  return [...creators.entries()].map(([uid, d]) => mapAdminUser329(uid, d, users.get(uid)));
}
// i362 payout preflight support: hold flags + ledger anchors for the
// pending owners on this page (cap 50 each, chunked). Failure = ok:false
// (unknown shown honestly, never a fake "no hold").
export async function fetchPayoutPreflight362(uids: string[]):
  Promise<{ ok: boolean; holds: Record<string, boolean>;
    ledgers: Record<string, { grossCents: number; heldCents: number } | null> }> {
  try {
    // i391 chunk past the 50-id lookup cap: a preserved refresh can
    // carry >50 pending owners; hold/ledger truth must not stop at 50
    const uniq391 = [...new Set(uids.filter(Boolean))];
    const adm = new Map<string, Record<string, unknown>>();
    const led = new Map<string, Record<string, unknown>>();
    for (let i391 = 0; i391 < uniq391.length; i391 += 50) {
      const chunk391 = uniq391.slice(i391, i391 + 50);
      const [a391, l391] = await Promise.all([
        fetchDocsByIds329("promoterAdmin341", chunk391, 50),
        fetchDocsByIds329("payoutLedger353", chunk391, 50)]);
      a391.forEach((v, k) => adm.set(k, v));
      l391.forEach((v, k) => led.set(k, v));
    }
    const holds: Record<string, boolean> = {};
    const ledgers: Record<string, { grossCents: number; heldCents: number } | null> = {};
    for (const uid of [...new Set(uids.filter(Boolean))]) {
      holds[uid] = adm.get(uid)?.payoutHold343 === true;
      const l = led.get(uid);
      ledgers[uid] = l ? { grossCents: Number.isInteger(l.grossCents353) ? Number(l.grossCents353) : 0,
        heldCents: Number.isInteger(l.heldCents353) ? Number(l.heldCents353) : 0 } : null;
    }
    return { ok: true, holds, ledgers };
  } catch { return { ok: false, holds: {}, ledgers: {} }; }
}
// i377 exact Pay preflight: fresh reads (never the loaded queue) of
// the payout request, promoter orders+payouts, user, hold, kill switch
// and TrxID registry, recomputing earned/held/available/allocation.
// The payment tx re-verifies everything again; this exists so the
// owner sees exact figures and a block BEFORE money commits, instead
// of a generic failure after tapping Pay on stale sheet figures.
export type PayoutExactPreflight377 = { blockers: string[];
  status: string; grossCents: number; paidCents: number; remainingCents: number;
  method: string; account: string; ownerUid: string;
  earnedGrossCents: number; heldCents: number; availableCents: number;
  declaredGrossCents: number | null; counterCents: number | null;
  allocationRemainingCents: number; cooling: boolean;
  // i378 sheet-open comparisons: ledger anchor vs recomputed, and
  // request account vs the promoter's current saved wallet.
  warnings378: string[]; anchorGrossCents378: number | null;
  anchorHeldCents378: number | null; savedAccountMasked378: string;
  savedHolder378: string; walletKnown378: boolean;
  walletChanged378: boolean;
  // i402r29 R82 first-payout readiness + R86 server-side duplicate
  // wallet lookup (warn-only; unknown never shown as clean).
  firstPayout402r29: boolean | null; priorPaidCents402r29: number | null;
  verified402r29: boolean | null; verificationStatus402r29: string;
  killOpen402r29: boolean; formulaOk402r29: boolean | null;
  dup402r29: { state: "none" | "found" | "unknown"; count: number;
    others: { uid: string; name: string; username: string;
      method: string; masked: string }[] } };
// i402r29 R86: targeted duplicate-wallet queries. Stored wallet
// nums are normalised on save (01… / lowercase email / digits), but
// legacy/direct writes may hold +880…/880… forms, so query every
// form. A BD mobile is checked on BOTH bKash and Nagad (cross-rail
// same person). Pure + exported so selftest locks the variants.
export function dupWalletQueries402r29(method: string,
    accounts: string[]): { field: string; values: string[] }[] {
  const byField = new Map<string, Set<string>>();
  const add = (rail: string, v: string) => {
    if (!v) return;
    const f = `payoutWallet177.nums.${rail}`;
    if (!byField.has(f)) byField.set(f, new Set());
    byField.get(f)!.add(v);
  };
  for (const raw of accounts) {
    const c = canonicalWallet385(raw);
    if (!c) continue;
    if (/^01[3-9]\d{8}$/.test(c)) {
      const intl = "880" + c.slice(1);
      for (const v of [c, "+" + intl, intl, "00" + intl])
        for (const rail of ["bKash", "Nagad"]) add(rail, v);
    } else if (c.includes("@")) add("Binance", c);
    else { add(method || "Binance", c); add("Binance", c); }
  }
  return [...byField.entries()].map(([field, values]) =>
    ({ field, values: [...values].slice(0, 30) }));
}
export async function fetchPayoutExactPreflight377(id: string,
  payCents: number, trxId: string): Promise<PayoutExactPreflight377> {
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const snap = await timeout(fs.getDoc(fs.doc(db, "payoutRequests", id)));
  if (!snap.exists()) throw new Error("payout-not-found");
  const d = snap.data();
  const owner = typeof d.ownerUid === "string" ? d.ownerUid : "";
  const grossCents = centsOf250(d);
  const paidCents = payoutPaidCents322(d as never);
  const remainingCents = Math.max(0, grossCents - paidCents);
  const method = String(d.method || "");
  const trxKey377 = method + "-" + hash311(normalizeTrx371(method, trxId).toLowerCase());
  const [oSnap, pSnap, uSnap, holdSnap, killSnap, trxSnap, ledgerSnap378,
    creatorSnap402r29] =
    await Promise.all([
    owner ? timeout(fs.getDocs(fs.query(fs.collection(db, "orders"),
      fs.where("creatorUid", "==", owner), fs.limit(1000)))) : null,
    owner ? timeout(fs.getDocs(fs.query(fs.collection(db, "payoutRequests"),
      fs.where("ownerUid", "==", owner), fs.limit(1000)))) : null,
    owner ? timeout(fs.getDoc(fs.doc(db, "users", owner))) : null,
    owner ? timeout(fs.getDoc(fs.doc(db, "promoterAdmin341", owner))) : null,
    timeout(fs.getDoc(fs.doc(db, "siteConfig", "killSwitch324"))),
    trxId.trim() ? timeout(fs.getDoc(fs.doc(db, "payoutTrxIds353", trxKey377))) : null,
    owner ? timeout(fs.getDoc(fs.doc(db, "payoutLedger353", owner))) : null,
    owner ? timeout(fs.getDoc(fs.doc(db, "creators", owner))) : null,
  ]);
  const orders = oSnap ? oSnap.docs.map((x) => x.data()) : [];
  const payouts = pSnap ? pSnap.docs.map((x) => x.data()) : [];
  const u = uSnap?.exists() ? uSnap.data() : {};
  const integrity = payoutIntegrity324({ declaredGrossCents: d.grossCents234,
    counterCents: u.payoutReservedCents234, orders, payouts,
    thisRemainingCents: remainingCents });
  const allocRows = (oSnap ? oSnap.docs : []).map((x) => { const od = x.data(); return {
    id: x.id, status: String(od.status || ""), amountCents: centsOf250(od),
    paidCents311: Number.isInteger(od.paidCents311) ? Number(od.paidCents311) : 0,
    createdAt: isoOf311(od.createdAt) }; });
  const allocationRemainingCents = payCents > 0
    ? allocatePayout311(allocRows, payCents).totalRemaining : 0;
  const tsMs = (v: unknown): number | null => {
    const t = v as { toMillis?: () => number } | string | undefined;
    if (typeof t === "string") { const n = Date.parse(t); return Number.isNaN(n) ? null : n; }
    try { return t?.toMillis ? t.toMillis() : null; } catch { return null; } };
  const cooling = walletCooling324({ changedAtMs: tsMs(u.walletChangedAt324),
    firstAtMs: tsMs(u.walletFirstAt324),
    changeCount: Number.isInteger(u.walletChangeCount324) ? Number(u.walletChangeCount324) : null,
    nowMs: Date.now() }).cooling;
  const receipts = Array.isArray(d.receipts322) ? d.receipts322 : [];
  const blockers: string[] = [];
  const st = payoutStatus98(String(d.status || ""));
  if (!owner) blockers.push("payout-owner-missing377");
  if (st === "paid") blockers.push("payout-terminal-paid268");
  if (st === "failed") blockers.push("payout-terminal-failed309");
  if (!Number.isInteger(payCents) || payCents <= 0) blockers.push("payout-amount-invalid322");
  if (payCents > remainingCents) blockers.push("payout-overpay322");
  if (killPaused402(killSnap.exists() ? killSnap.data() : null, "payouts"))
    blockers.push("kill-switch-payouts324");
  if (holdSnap?.exists() && holdSnap.data().payoutHold343 === true)
    blockers.push("payout-hold343");
  if (u.suspended === true) blockers.push("promoter-suspended-payout324");
  if ((oSnap && oSnap.size >= 1000) || (pSnap && pSnap.size >= 1000))
    blockers.push("payout-integrity-unverifiable324");
  if (integrity.mismatch) blockers.push("payout-integrity-mismatch324");
  if (trxSnap?.exists() || receipts.some((r) => r && typeof r === "object"
      && normalizeTrx371(method, String((r as Record<string, unknown>).trxId || "")).toLowerCase()
        === normalizeTrx371(method, trxId).toLowerCase()))
    blockers.push("payout-duplicate-trxid322");
  if (payCents > 0 && allocationRemainingCents < payCents)
    blockers.push("payout-allocation-stale");
  // i378 anchor vs recomputed (same rule the payment tx enforces):
  // anchor gross above recomputed or anchor held != recomputed held
  // blocks; anchor gross below recomputed = new earnings (warning
  // with the exact gap shown in the sheet); no anchor = warning.
  const warnings378: string[] = [];
  const anchor378 = ledgerSnap378?.exists() ? ledgerSnap378.data() : null;
  const anchorGrossCents378 = anchor378
    && Number.isInteger(anchor378.grossCents353)
    ? Number(anchor378.grossCents353) : null;
  const anchorHeldCents378 = anchor378
    && Number.isInteger(anchor378.heldCents353)
    ? Number(anchor378.heldCents353) : null;
  if (!anchor378) warnings378.push("ledger-anchor-missing378");
  else if (anchorGrossCents378 === null || anchorHeldCents378 === null
      || anchorGrossCents378 < 0 || anchorHeldCents378 < 0)
    blockers.push("ledger-anchor-invalid378");
  else {
    if (anchorGrossCents378 > integrity.recomputedGrossCents)
      blockers.push("ledger-anchor-gross378");
    else if (anchorGrossCents378 < integrity.recomputedGrossCents)
      warnings378.push("ledger-anchor-behind378");
    if (anchorHeldCents378 !== integrity.heldCents)
      blockers.push("ledger-anchor-held378");
  }
  // i378 request account vs current saved wallet (masked for display;
  // changed = typed acknowledgement required at submit, tx-enforced).
  const savedWallet378 = sanitizeWallet177(u.payoutWallet177);
  const savedNum378 = savedWallet378.nums[method] || "";
  const walletKnown378 = !!savedNum378;
  const walletChanged378 = walletKnown378
    && normDest150(method, savedNum378)
      !== normDest150(method, String(d.account || ""));
  if (!walletKnown378) warnings378.push("wallet-unknown378");
  else if (walletChanged378) warnings378.push("wallet-changed378");
  // i402r29 R82 readiness facts (fresh, same reads as blockers):
  // first payout = no prior paid cents on ANY of the owner's payout
  // requests; truncated payout list = unknown, never "first".
  const payoutsTrunc402r29 = !!(pSnap && pSnap.size >= 1000);
  const priorPaidCents402r29 = payoutsTrunc402r29 ? null
    : payouts.reduce((sum, x) => sum + payoutPaidCents322(x as never), 0);
  const firstPayout402r29 = priorPaidCents402r29 === null ? null
    : priorPaidCents402r29 === 0;
  const creator402r29 = creatorSnap402r29?.exists()
    ? creatorSnap402r29.data() : null;
  const verified402r29 = creator402r29
    ? creator402r29.verified === true : null;
  const verificationStatus402r29 = creator402r29
    ? String(creator402r29.verificationStatus || "") : "";
  const killOpen402r29 = !killPaused402(
    killSnap.exists() ? killSnap.data() : null, "payouts");
  // Amount-formula status: integrity recompute + allocation cover
  // the remaining amount; truncated orders/payouts = unknown.
  const formulaOk402r29 = (oSnap && oSnap.size >= 1000)
      || payoutsTrunc402r29 ? null
    : !integrity.mismatch
      && allocationRemainingCents >= remainingCents;
  // i402r29 R86 server-side duplicate lookup over ALL users (the
  // promoters tab only scans the loaded 50). Warn-only, masked,
  // other promoter named; any query failure = unknown (amber),
  // never a green "no duplicate".
  let dup402r29: PayoutExactPreflight377["dup402r29"] =
    { state: "unknown", count: 0, others: [] };
  try {
    const queries402r29 = dupWalletQueries402r29(method,
      [String(d.account || ""), savedNum378]);
    if (!queries402r29.length) throw new Error("dup-no-account402r29");
    const found402r29 = new Map<string, { method: string; masked: string }>();
    await Promise.all(queries402r29.map(async (q402r29) => {
      const snap402r29 = await timeout(fs.getDocs(fs.query(
        fs.collection(db, "users"),
        fs.where(q402r29.field, "in", q402r29.values), fs.limit(21))));
      for (const doc402r29 of snap402r29.docs) {
        if (doc402r29.id === owner || found402r29.has(doc402r29.id))
          continue;
        const rail402r29 = q402r29.field.split(".").pop() || method;
        const num402r29 = sanitizeWallet177(
          doc402r29.data().payoutWallet177).nums[rail402r29] || "";
        found402r29.set(doc402r29.id, { method: rail402r29,
          masked: num402r29 ? maskAccount322(num402r29) : "•••" });
      }
    }));
    const otherIds402r29 = [...found402r29.keys()].slice(0, 10);
    const names402r29 = otherIds402r29.length
      ? await fetchDocsByIds329("creators", otherIds402r29, 10)
      : new Map<string, Record<string, unknown>>();
    dup402r29 = { state: found402r29.size ? "found" : "none",
      count: found402r29.size,
      others: otherIds402r29.map((uid) => ({ uid,
        name: String(names402r29.get(uid)?.name || "Promoter"),
        username: String(names402r29.get(uid)?.username || ""),
        method: found402r29.get(uid)!.method,
        masked: found402r29.get(uid)!.masked })) };
  } catch { /* stays unknown — fail-closed labelling */ }
  return { blockers, status: String(d.status || ""), grossCents, paidCents,
    remainingCents, method, account: String(d.account || ""), ownerUid: owner,
    earnedGrossCents: integrity.recomputedGrossCents, heldCents: integrity.heldCents,
    availableCents: integrity.availableCents,
    declaredGrossCents: integrity.declaredGrossCents,
    counterCents: integrity.counterCents, allocationRemainingCents, cooling,
    warnings378, anchorGrossCents378, anchorHeldCents378,
    savedAccountMasked378: savedNum378 ? maskAccount322(savedNum378) : "",
    savedHolder378: savedWallet378.holders[method] || "",
    walletKnown378, walletChanged378,
    firstPayout402r29, priorPaidCents402r29, verified402r29,
    verificationStatus402r29, killOpen402r29, formulaOk402r29,
    dup402r29 };
}
// i402r40-pure-start (public-visible plan; selftest extracts this block)
// i402r40 show/hide used tx.set merge on BOTH docs: hiding a
// deleted promoter recreated creators+users as partial zombies
// (blank promoter back in the list), and showing one whose users
// doc was deleted recreated a partial users doc. The creators doc
// is the public truth — missing means blocked, never recreated;
// the users mirror is updated only when it exists (r39 precedent).
export function publicVisiblePlan402r40(creatorsExists: boolean,
    usersExists: boolean): "apply-both" | "apply-creators" | "missing" {
  if (!creatorsExists) return "missing";
  return usersExists ? "apply-both" : "apply-creators";
}
// i402r40-pure-end
export async function setPublicVisible308(uid: string, visible: boolean) {
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction } = await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => { // i313 verify-check + both docs atomic
    const cRef402r40 = doc(db, "creators", uid);
    const uRef402r40 = doc(db, "users", uid);
    const [snap, uSnap315] = await Promise.all(
      [tx.get(cRef402r40), tx.get(uRef402r40)]); // i402r40 both read, hide too
    const plan402r40 = publicVisiblePlan402r40(snap.exists(), uSnap315.exists());
    if (plan402r40 === "missing")
      throw new Error("public-target-missing402r40"); // i402r40 never zombie-recreate
    if (visible && uSnap315.exists() && uSnap315.data().suspended === true)
      throw new Error("promoter-suspended315"); // i315 suspended stays hidden until unsuspended
    if (visible && snap.data()?.verified !== true)
      throw new Error("promoter-not-verified309"); // i309 only verified promoters shown publicly
    tx.update(cRef402r40, { publicVisible: visible });
    if (plan402r40 === "apply-both") // i402r40 mirror only if it exists
      tx.update(uRef402r40, { publicVisible: visible });
  }), 8000);
}
// i315 admin suspend/unsuspend. Suspended flag lives ONLY on users/{uid}
// (never mirrored to creators, where the owner could clear it); suspending
// also unpublishes both docs. Unsuspending does NOT auto-republish —
// showing publicly stays the separate verified-only action. Audit log +
// promoter notification go through the admin page act() helper, same as
// every other admin action.
// i402r40 dead blind setSuspended308 removed: no callers remained
// after i368/r39, but the exported writeBatch set-merge could still
// resurrect deleted users/creators docs if ever wired again. The
// only suspend path is setSuspendedAtomic368 (CAS, below).
// i368 suspend/unsuspend + reason in ONE batch: users flag, creators
// unpublish, and promoterAdmin341.suspendReason341 can never half-apply
// (old flow wrote suspend, then reason separately). Unsuspend clears
// the stale reason in the same batch. Self-suspend still impossible.
// i402r39-pure-start (suspend CAS plan; selftest extracts this block)
// i402r39 suspend/unsuspend was a blind writeBatch set-merge: a
// stale tab could unsuspend a promoter another tab had just
// suspended (wiping the fresh reason), re-suspend over a fresh
// unsuspend, and resurrect deleted users/creators as partial
// zombie docs. Compare-and-set against the state the owner saw,
// like holdPlan391; a missing users doc is never recreated.
export function suspendPlan402r39(userExists: boolean,
    current: unknown, expected: boolean):
    "apply" | "conflict" | "missing" {
  if (!userExists) return "missing";
  return (current === true) === expected ? "apply" : "conflict";
}
// i402r39-pure-end
export async function setSuspendedAtomic368(uid: string, suspended: boolean,
    reason368 = "", expected402r39: boolean = !suspended) {
  const { auth, db } = await import("@/lib/firebase");
  if (suspended && auth.currentUser?.uid === uid)
    throw new Error("cannot-suspend-self315");
  const { doc, runTransaction, serverTimestamp } =
    await import("firebase/firestore");
  await timeout(runTransaction(db, async (tx) => {
    const uRef = doc(db, "users", uid);
    const cRef = doc(db, "creators", uid);
    const aRef402r42 = doc(db, "promoterAdmin341", uid);
    const [uSnap, cSnap, aSnap402r42] = await Promise.all(
      [tx.get(uRef), tx.get(cRef), tx.get(aRef402r42)]); // i402r42
    const plan402r39 = suspendPlan402r39(uSnap.exists(),
      uSnap.exists() ? uSnap.data().suspended : undefined, expected402r39);
    if (plan402r39 === "missing")
      throw new Error("suspend-target-missing402r39");
    if (plan402r39 === "conflict")
      throw new Error("suspend-changed402r39");
    tx.update(uRef, { suspended,
      ...(suspended ? { publicVisible: false } : {}),
      suspendedUpdatedAt: serverTimestamp() });
    // i402r39 creators doc only updated when it exists — a missing
    // profile is never recreated as a partial zombie.
    if (suspended && cSnap.exists())
      tx.update(cRef, { publicVisible: false });
    // i402r42 suspend-reason was never a deleted-promoter zombie
    // (suspendPlan402r39 already requires the users doc), but write
    // it as explicit create/update so no set-merge remains here.
    const reasonPatch402r42 = { uid,
      suspendReason341: suspended ? cutSafe384(reason368.trim(), 500) : "",
      updatedAt: serverTimestamp() }; // i368 cleared on unsuspend
    if (aSnap402r42.exists()) tx.update(aRef402r42, reasonPatch402r42);
    else tx.set(aRef402r42, reasonPatch402r42);
  }), 8000);
}
export type DeletionReq308 = { uid: string; reason: string; at: string; status: string };
// i329 (0.9) deletion requests: filtered + ordered, 50/page.
export async function fetchDeletionRequests308(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<DeletionReq308>> {
  const page392 = await adminPage329({ col: "users",
    orderField385: "deletionRequest.at", // i390 request-time FIFO (index publish at upload; unordered fallback until then)
    baseWhere: [["deletionRequest.status", "in",
      expandedStatusVariants402r9(["requested", "pending"])]], // i402r19 padded too (baseWhere queue has no residual page)
    map: (id, d) => { const r = (d.deletionRequest || {}) as Record<string, unknown>;
      return { uid: id, reason: String(r.reason || ""), at: String(r.at || ""),
        status: String(r.status || "").trim() }; }, // i402r49 padded status displays clean
    key: (x) => x.uid,
    sort: (a, b) => String(a.at || "9999").localeCompare(String(b.at || "9999")) }, cursor329); // i311
  if (cursor329) return page392;
  // i392 residual scan (first page only, bounded 501): a
  // deletionRequest with missing/unknown status matched no queue
  // query and was unreachable. Merge those rows in, labelled by
  // their raw status; scan failure/truncation flags legacy329 so
  // the footer warns instead of claiming completeness.
  try {
    const { db } = await import("@/lib/firebase");
    const fs392 = await import("firebase/firestore");
    // i402r22 cursor continuation: the old single limit(501) scan
    // never reached a residual deletion request past the first 500
    // deletionRequest docs (handled/requested ones filled the page
    // and the unknown-status row stayed unreachable forever).
    const docs402r22: { id: string;
      data: () => Record<string, unknown> }[] = [];
    let cursor402r22: unknown = null, truncated402r22 = false;
    for (;;) {
      const cons402r22: unknown[] = [
        fs392.where("deletionRequest", "!=", null)];
      if (cursor402r22)
        cons402r22.push(fs392.startAfter(cursor402r22 as never));
      cons402r22.push(fs392.limit(501));
      const snap402r22 = await timeout(fs392.getDocs(fs392.query(
        fs392.collection(db, "users"), ...(cons402r22 as never[]))), 15000);
      docs402r22.push(...(snap402r22.docs as never[]));
      if (snap402r22.docs.length < 501) break;
      if (docs402r22.length >= 5000) { truncated402r22 = true; break; }
      cursor402r22 = snap402r22.docs[snap402r22.docs.length - 1];
    }
    const snap392 = { docs: docs402r22, size: docs402r22.length,
      truncated402r22 };
    const seen392 = new Set(page392.items.map((x) => x.uid));
    const residual392 = snap392.docs.flatMap((d) => {
      const r = (d.data().deletionRequest || {}) as
        Record<string, unknown>;
      return !seen392.has(d.id) && deletionResidual392(r.status)
        ? [{ uid: d.id, reason: String(r.reason || ""),
            at: String(r.at || ""), status: String(r.status || "") }]
        : []; });
    if (!residual392.length && !snap392.truncated402r22) return page392;
    return { ...page392,
      items: [...residual392, ...page392.items]
        .sort((a, b) => String(a.at || "9999")
          .localeCompare(String(b.at || "9999"))),
      // i402r22 truncated residual scan = total unknown, never an
      // undercount presented as exact
      total: page392.total === null || snap392.truncated402r22 ? null
        : page392.total + residual392.length,
      legacy329: page392.legacy329 || snap392.truncated402r22 };
  } catch { return { ...page392, legacy329: true }; }
}
export async function markDeletionHandled308(uid: string,
    allowResidual392 = false) { // i392 typed-HANDLE path only
  // Auth-account deletion itself stays in Firebase console (no server here)
  const { auth, db } = await import("@/lib/firebase");
  if (auth.currentUser?.uid === uid)
    throw new Error("deletion-self390"); // i390 store self-guard, like warn/hold
  const fs390 = await import("firebase/firestore");
  const snap309 = await timeout(fs390.getDoc(fs390.doc(db, "users", uid)));
  const prev309 = (snap309.data()?.deletionRequest || {}) as Record<string, unknown>;
  if (deletionStatus391(prev309.status) === "handled") return; // i313 idempotent
  // i392 residual (missing/unknown status) handled ONLY via the
  // typed-HANDLE confirm; settlement checks below still run.
  if (deletionStatus391(prev309.status) !== "requested"
      && !(allowResidual392 && deletionResidual392(prev309.status)))
    throw new Error("deletion-not-requested313"); // i391 variant spellings decidable; never hide a profile without a request
  // i402r9 settlement INSIDE the transaction: the old pre-tx reads
  // let a payout/order/dispute/application landing between check
  // and commit be hidden under a handled deletion. Waiting/selected
  // applications were not checked at all (a waiting promoter could
  // be hidden, then selected). Paid-status partial balances were
  // also invisible: a "paid" order/payout with an explicit
  // paidCents below gross still owes the remainder (legacy paid
  // with NO paidCents field = fully paid, remainder 0, unchanged).
  let phase402r9 = "settlement";
  try {
    await timeout(fs390.runTransaction(db, async (tx) => {
      phase402r9 = "settlement";
      const ref390 = fs390.doc(db, "users", uid);
      const cur390 = ((await tx.get(ref390)).data()?.deletionRequest
        || {}) as Record<string, unknown>;
      if (deletionStatus391(cur390.status) === "handled") return;
      // i390 a re-request landing since the pre-read is never
      // silently overwritten/handled unseen.
      if ((deletionStatus391(cur390.status) !== "requested"
          && !(allowResidual392 && deletionResidual392(cur390.status)))
          || String(cur390.at || "") !== String(prev309.at || ""))
        throw new Error("deletion-changed390");
      const txGet402r9 = tx.get as unknown as (q: unknown) =>
        Promise<{ docs: { data: () => Record<string, unknown> }[];
          size: number }>;
      const rows402r9 = async (col: string, field: string) => {
        const snap = await txGet402r9(fs390.query(
          fs390.collection(db, col), fs390.where(field, "==", uid),
          fs390.limit(501)));
        if (snap.size > 500)
          throw new Error("deletion-settlement-unverifiable353");
        return snap.docs.map((d) => d.data());
      };
      const payouts390 = await rows402r9("payoutRequests", "ownerUid");
      const disputes390 = await rows402r9("disputes", "raisedBy");
      const orders390 = await rows402r9("orders", "creatorUid");
      const apps402r9 = await rows402r9("applications", "creatorUid");
      const payoutOwed390 = payouts390.some((x) =>
        ["pending", "unknown", "paid"].includes(
          payoutStatus98(String(x.status || ""))) // i402r9 paid-partial remainder owed
        && payoutRemainingCents322(x as never) > 0);
      const disputeOpen390 = disputes390.some((x) => {
        const st402r9 = normStatus98(String(x.status || ""));
        return !["resolved", "resolved promoter", "resolved closed",
          "closed", "handled", "done", "completed", "complete",
          "cancelled", "canceled"].includes(st402r9); // i402r9 unknown/open variants fail closed
      });
      const orderOwed390 = orders390.some((x) => {
        const st390 = String(x.status || "");
        const money390 = orderMoneyState98(st390) === "available"
          || orderMoneyState311(st390) === "pending" // incl. approved-pending
          || (orderMoneyState98(st390) === "paid"
            && Number.isInteger(x.paidCents311)); // i402r9 paid-partial
        const rest390 = centsOf250(x as never)
          - (Number.isInteger(x.paidCents311) ? Number(x.paidCents311) : 0);
        return money390 && rest390 > 0;
      });
      // i398 any non-terminal order blocks handled (see
      // deletionActiveOrders398); only paid/excluded are finished.
      const active398 = deletionActiveOrders398(orders390);
      const waiting402r9 = apps402r9.filter((x) =>
        appStatus387(x.status) === "applied").length;
      const selected402r9 = apps402r9.filter((x) =>
        appStatus387(x.status) === "selected").length;
      if (payoutOwed390 || disputeOpen390 || orderOwed390)
        throw new Error("deletion-balance343");
      if (active398.count > 0)
        throw new Error(`deletion-active-orders398|${active398.count}|${active398.grossCents}|${active398.paidCents}|${active398.remainingCents}|${active398.unknownCount}`);
      if (waiting402r9 > 0 || selected402r9 > 0)
        throw new Error("deletion-waiting-applications402r9|"
          + `${waiting402r9}|${selected402r9}`);
      phase402r9 = "write";
      // i402r43 creators mirror update-only: set-merge here minted a
      // {publicVisible:false} zombie creators doc when the promoter's
      // creators doc was already gone (blank promoter back in counts).
      const cSnap402r43 = await tx.get(fs390.doc(db, "creators", uid));
      tx.update(ref390, { deletionRequest: { ...cur390, status: "handled",
        handledAt: new Date().toISOString() }, publicVisible: false });
      if (cSnap402r43.exists())
        tx.update(fs390.doc(db, "creators", uid),
          { publicVisible: false }); // i402r43 never recreate
    }), 8000);
  } catch (e402r9) {
    const msg402r9 = String((e402r9 as Error)?.message || "");
    if (msg402r9 === "deletion-balance343"
        || msg402r9 === "deletion-changed390"
        || msg402r9.startsWith("deletion-active-orders398")
        || msg402r9.startsWith("deletion-waiting-applications402r9")
        || phase402r9 === "write") throw e402r9;
    throw new Error("deletion-settlement-unverifiable353");
  }
}
export type ContactMsg308 = { id: string; topic: string; email: string; reference: string; message: string; status: string; senderUid: string; createdAt?: string };
// i329 (0.9) contact inbox: open segment first, ordered, 50/page.
export async function fetchAdminContactMessages308(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<ContactMsg308>> {
  return adminPage329({ col: "contactMessages",
    actionable: { field: "status", values: expandedStatusVariants402r9(["open", "new", "pending", "unread"]) }, // i402r19 counts parity
    map: (id, d) => ({ id, topic: String(d.topic || ""), email: String(d.email || ""),
      reference: String(d.reference || ""), message: String(d.message || ""),
      status: contactStatus390(d.status), // i390 canonical variants
      senderUid: searchTraceNorm402r48(d.senderUid) || "", // i402r48 trim/blank-drop
      createdAt: isoOf311(d.createdAt) || undefined }),
    key: (m) => m.id,
    sort: (a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1)
      || byCreatedAsc311(a, b) }, cursor329); // i311 open FIFO
}
export async function setContactStatus308(id: string, status: string,
    expected390?: string) {
  if (!["open", "closed"].includes(status)) throw new Error("contact-status-invalid313");
  const { db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp } = await import("firebase/firestore");
  // i390 compare-and-set vs stale-tab overwrite (see setReportStatus)
  await timeout(runTransaction(db, async (tx) => {
    const ref = doc(db, "contactMessages", id);
    const snap = await tx.get(ref);
    if (!snap.exists()) throw new Error("contact-missing390");
    const cur390 = contactStatus390(
      (snap.data() as Record<string, unknown>).status);
    if (expected390 !== undefined
        && cur390 !== contactStatus390(expected390) && cur390 !== status)
      throw new Error("contact-status-changed390");
    tx.update(ref, { status, updatedAt: serverTimestamp() });
  }), 8000);
}
export type AdminReview308 = ReviewDoc & { creatorUsername: string };
// i329 (0.9) reviews: newest first, 50/page.
export async function fetchAdminReviews308(cursor329?: AdminCursor329 | null):
  Promise<AdminPage329<AdminReview308>> {
  return adminPage329({ col: "reviews", dir: "desc",
    map: (id, d) => ({ id, name: String(d.brandName || d.name || "Review"),
      stars: reviewStars390(d.stars), text: String(d.text || ""), // i390 NaN/fractional truth
      creatorUsername: String(d.creatorUsername || ""),
      createdAt: isoOf311(d.createdAt) || undefined,
      when: (d.createdAt as { toDate?: () => Date })?.toDate
        ? (d.createdAt as { toDate: () => Date }).toDate().toLocaleDateString("en-GB") : "" }),
    key: (r) => r.id,
    sort: (a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || ""))
      || a.id.localeCompare(b.id) }, cursor329); // i311 newest
}
export async function deleteReview308(id: string) {
  const { db } = await import("@/lib/firebase");
  const { doc, deleteDoc } = await import("firebase/firestore");
  await timeout(deleteDoc(doc(db, "reviews", id)), 8000);
}
// i308 dispute decision also updates the order (promoter-only model:
// release earnings to the promoter, or close without release)
// i319 (0.7) outcome discipline: a written reason (>= 3 chars) and the
// admin-confirmed amount are REQUIRED for both outcomes; the confirmed
// amount must match the FRESH order cents inside the transaction (stale
// UI can never release/close a different amount than the admin saw), a
// proof-less release is blocked, the outcome record is written on the
// dispute, and the slot is freed at most once.
export async function resolveDispute308(disputeId: string, orderId: string, releaseToPromoter: boolean,
  opts319?: { reason319?: string; confirmedAmountCents319?: number; forfeitTypedCents376?: number; dupOverrideReason377?: string; overrideReason402r13?: string }) { // i377 registry override; i402r13 stamp-only/unknown-cap override
  const reason319 = cutSafe384(String(opts319?.reason319 || "").trim(), 500);
  if (reason319.length < 3) throw new Error("dispute-reason-required319");
  const confirmed319 = opts319?.confirmedAmountCents319;
  if (!Number.isInteger(confirmed319) || Number(confirmed319) < 0)
    throw new Error("dispute-amount-confirm-required319");
  const { auth, db } = await import("@/lib/firebase");
  const { doc, runTransaction, serverTimestamp, collection, query,
    where, limit } = await import("firebase/firestore"); // i402r26 open-payout check
  let creator371 = "";
  const attempted402r45 = { yes: false }; // i402r45 preserve attempted
  const outcomeNote402r45 = (releaseToPromoter
    ? "Dispute resolved: earnings released."
    : "Dispute closed without release.") + " Reason: " + reason319;
  const run402r45 = (preserve402r45: boolean) =>
    timeout(runTransaction(db, async (tx) => { // i309 open disputes only, paid orders untouched
    const dSnap = await tx.get(doc(db, "disputes", disputeId));
    if (!dSnap.exists()) throw new Error("dispute-not-found");
    // i402r18 missing/blank status = open, same as mapDispute329 +
    // createDisputeDoc (was: legacy missing-status dispute showed
    // open in the queue but every resolve bricked already-resolved).
    const dispSt402r18 = String(dSnap.data().status || "").trim().toLowerCase();
    if (dispSt402r18 !== "" && dispSt402r18 !== "open") throw new Error("dispute-already-resolved309"); // i384 variant spelling still open
    if (orderId && String(dSnap.data().orderId || "") !== orderId) throw new Error("dispute-order-mismatch313"); // i313 pair must match
    const oRef = orderId ? doc(db, "orders", orderId) : null;
    const oSnap = oRef ? await tx.get(oRef) : null;
    const od319 = oSnap?.exists() ? oSnap.data() : null;
    // i384 order must still BE in this dispute: a second/stale dispute
    // doc on an already-released order could re-release, or forfeit-
    // cancel money the first decision granted
    if (od319 && !String(od319.status || "").toLowerCase().includes("disput")
        && String(od319.disputeId || "") !== disputeId)
      throw new Error("dispute-order-mismatch313");
    // i402r18 cancel-pending parity with approve/revision: a
    // dispute outcome must not release/cancel money under a live
    // cancel request (decide the cancel first; rejecting it stays
    // allowed during a dispute, so no deadlock).
    if (od319 && String(od319.cancelRequestStatus || "") === "requested")
      throw new Error("cancel-pending402r15");
    creator371 = String(od319?.creatorUid || dSnap.data().raisedBy || ""); // i371 ledger sync target
    // i402r45 preserve the prior order.adminNote (legacy internal
    // note / revision ask) in admin-only history before the
    // outcome text overwrites it; read before any tx write. The
    // adminNotes current note itself is never written here.
    const preserveWrite402r45 = preserve402r45 && od319 && orderId
      ? await readOrderAdminNotePreserve402r45(tx as never, db,
          doc as never, serverTimestamp, orderId,
          String(od319.adminNote || ""), outcomeNote402r45,
          attempted402r45) : null;
    const freshCents319 = od319 ? centsOf250(od319) : 0;
    if (confirmed319 !== freshCents319) throw new Error("dispute-amount-changed319"); // i319 confirm = fresh cents
    // i314 close-without-release frees slot + lets promoter reapply (like cancel)
    const campRef314 = !releaseToPromoter && od319?.campaignId
      ? doc(db, "campaigns", String(od319.campaignId)) : null;
    const campSnap314 = campRef314 ? await tx.get(campRef314) : null;
    const appRef314 = !releaseToPromoter && od319?.applicationId
      ? doc(db, "applications", String(od319.applicationId)) : null;
    const appSnap314 = appRef314 ? await tx.get(appRef314) : null;
    // i402r10 dispute release cap parity with approve: a capless
    // legacy order derives per-slot cap from its campaign in-tx;
    // amount above it must not release. Truly unknown (campaign
    // gone/no budget/slots) stays owner-confirmed-exact, never trapped.
    let derivedCap402r10 = 0;
    if (releaseToPromoter && od319
        && !(Number.isInteger(od319.capCents309) && Number(od319.capCents309) > 0)
        && typeof od319.campaignId === "string" && od319.campaignId) {
      const campSnap402r10 = await tx.get(doc(db, "campaigns", od319.campaignId));
      if (campSnap402r10.exists()) {
        const camp402r10 = campSnap402r10.data();
        const slots402r10 = Number(camp402r10.creatorsNeeded);
        const budget402r10 = Number.isInteger(camp402r10.budgetCents)
          ? Number(camp402r10.budgetCents)
          : Math.round(Number(camp402r10.budget || 0) * 100);
        if (Number.isInteger(slots402r10) && slots402r10 >= 1 && budget402r10 > 0)
          derivedCap402r10 = Math.floor(budget402r10 / slots402r10);
      }
    }
    // i377 release releases money: registry check/register in this tx.
    // Legacy release with only an approval stamp (no canonical link)
    // cannot register — allowed, amount already owner-confirmed exact.
    const canonical377 = releaseToPromoter && od319 ? proofCanonicalOf377(od319) : "";
    const fingerprint378 = releaseToPromoter && od319
      ? proofFingerprintOf378(od319) : "";
    const regSnap377 = canonical377 && fingerprint378
      ? await readProofRegistry377(tx as never, db, doc as never,
          canonical377, fingerprint378) : null;
    // i402r36 dispute release registers/checks EVERY link (was
    // primary only: video #2 duplicate could release here, then
    // approve-pay again on another order). Reads before writes.
    const disputeLinks402r36 = releaseToPromoter && od319
      ? proofLinksOf402(od319) : [];
    const disputeRegSnaps402r36 = await Promise.all(
      disputeLinks402r36.map((l) => readProofRegistry377(
        tx as never, db, doc as never,
        canonicalProofUrl338(l.url), proofFingerprint378(l.url))));
    // i402r26 release that INCREASES gross (disputed -> pending
    // payment) must not land while a payout request is open: the
    // open request's declared gross was computed without this
    // order, so mark-paid integrity would mismatch (recount and
    // approve already block amount moves under an open request;
    // dispute release never checked). Read before any tx write.
    let openPayout402r26 = 0;
    if (releaseToPromoter && od319
        && orderMoneyState311(String(od319.status || "")) !== "available") {
      if (!creator371) throw new Error("dispute-release-payout-open402r26|0|0|0");
      const txGet402r26 = tx.get as unknown as (q: unknown) =>
        Promise<{ docs: { data: () => Record<string, unknown> }[];
          size: number }>;
      const pSnap402r26 = await txGet402r26(query(
        collection(db, "payoutRequests"),
        where("ownerUid", "==", creator371), limit(1000)));
      if (pSnap402r26.size >= 1000)
        throw new Error("payout-integrity-unverifiable324");
      openPayout402r26 = openPayoutRemaining376(
        pSnap402r26.docs.map((x) => x.data()));
    }
    if (od319 && orderMoneyState98(String(od319.status || "")) === "paid")
      throw new Error("order-already-paid");
    if (releaseToPromoter && od319
        && orderMoneyState98(String(od319.status || "")) === "excluded")
      throw new Error("order-closed309"); // i313 release never resurrects a cancelled order
    const remaining371 = freshCents319
      - (od319 && Number.isInteger(od319.paidCents311) ? Number(od319.paidCents311) : 0);
    if (releaseToPromoter && remaining371 <= 0) // i371 release only the REMAINING unpaid part
      throw new Error("dispute-release-zero368");
    if (releaseToPromoter && openPayout402r26 > 0) // i402r26 amounts named
      throw new Error(`dispute-release-payout-open402r26|${openPayout402r26}|${remaining371}|${freshCents319}`);
    if (releaseToPromoter) { // i319 proof-less release blocked: no proof, no money out
      const proof319 = (od319?.proof && typeof od319.proof === "object")
        ? String((od319.proof as Record<string, unknown>).liveLink || "") : "";
      if (!od319 || !(String(od319.proofLink || "").trim() || proof319.trim() || od319.proofApprovedAt308))
        throw new Error("dispute-release-no-proof319");
      // i398 release mirrors approve guards: a legacy order above
      // its recorded cap, or money with zero counted views, or a
      // proof link with no canonical fingerprint (unregistrable =
      // duplicate could pay again) must NOT silently release.
      const cap398 = Number.isInteger(od319.capCents309)
        && Number(od319.capCents309) > 0 ? Number(od319.capCents309)
        : derivedCap402r10; // i402r10 derived cap binds release too
      if (cap398 > 0 && freshCents319 > cap398)
        throw new Error("amount-above-cap309");
      const views398 = typeof od319.countedViews === "number"
        && Number.isFinite(od319.countedViews) ? od319.countedViews : 0;
      if (freshCents319 > 0 && !(views398 > 0))
        throw new Error("amount-needs-views309");
      if ((String(od319.proofLink || "").trim() || proof319.trim())
          && (!canonical377 || !fingerprint378))
        throw new Error("proof-link-required377");
      // i402r13 release must not be WEAKER than approve: a
      // stamp-only proof (proofApprovedAt308, no canonical link,
      // registry skipped) or a truly unknown cap (no snapshot, no
      // derivable campaign cap) releases ONLY with a typed
      // override reason, recorded on the dispute. Known-cap +
      // canonical-link path is unchanged.
      // i402r18 ONE proof/views rule: release also passes the
      // views x rate gate approve/recount use (was: cap + views>0
      // only, so a typo'd amount far above views x rate released
      // on cap alone). Typed override reason covers bonuses.
      const rateGate402r18 = amountRateGate402r14({ views: views398,
        amountCents: freshCents319,
        rateCents: rateCentsOfOrder402r14(od319),
        overrideReason: opts319?.overrideReason402r13 });
      if (!rateGate402r18.ok)
        throw new Error("dispute-release-override-required402r13");
      const stampOnly402r13 = !canonical377 && !!od319.proofApprovedAt308;
      if ((stampOnly402r13 || cap398 <= 0)
          && cutSafe384(String(opts319?.overrideReason402r13 || "")
            .trim(), 500).length < 3)
        throw new Error("dispute-release-override-required402r13");
      // i402r26 non-integer countedViews (float poison) released
      // silently: same typed-override discipline as stamp-only.
      if (!Number.isInteger(views398)
          && cutSafe384(String(opts319?.overrideReason402r13 || "")
            .trim(), 500).length < 3)
        throw new Error(`dispute-release-float-views402r26|${views398}|${freshCents319}`);
    }
    if (!releaseToPromoter && od319) { // i311 close-without-release never erases paid/available money
      const paid311 = Number.isInteger(od319.paidCents311) ? Number(od319.paidCents311) : 0;
      if (paid311 > 0 || (orderMoneyState311(String(od319.status || "")) === "available" && centsOf250(od319) > 0)
          || (String(od319.status || "").toLowerCase().includes("disput") && centsOf250(od319) > 0 && paid311 > 0))
        throw new Error("dispute-close-blocked311");
      // money available before dispute froze it: amount set + proof was approved
      if (centsOf250(od319) > 0 && od319.proofApprovedAt308) throw new Error("dispute-close-blocked311");
      // i376 legacy hole: amount>0 + proof/views but NO proofApprovedAt308
      // stamp (pre-i308) used to close+cancel and erase earned money on
      // one tap. Deliberate forfeit now needs the exact remaining amount
      // typed by the owner (page prompts) + a real reason.
      const proofLink376 = String(od319.proofLink || "").trim()
        || (od319.proof && typeof od319.proof === "object"
          ? String((od319.proof as Record<string, unknown>).liveLink || "").trim() : "");
      const earned376 = !!(proofLink376 || Number(od319.countedViews) > 0 || od319.proofApprovedAt308);
      if (remaining371 > 0 && earned376
          && (opts319?.forfeitTypedCents376 !== remaining371 || reason319.length < 10))
        throw new Error("dispute-close-forfeit-required376");
    }
    if (releaseToPromoter && od319 && canonical377) {
      if (disputeLinks402r36.length)
        disputeLinks402r36.forEach((l, i402r36) =>
          applyProofRegistry377(tx as never, db, doc as never,
            serverTimestamp, disputeRegSnaps402r36[i402r36],
            { orderId, creatorUid: String(od319.creatorUid || ""),
              campaignId: String(od319.campaignId || ""),
              amountCents: freshCents319, views: l.countedViews,
              canonical: canonicalProofUrl338(l.url),
              fingerprint: proofFingerprint378(l.url),
              overrideReason: opts319?.dupOverrideReason377,
              actorUid: auth.currentUser?.uid || "admin" })); // i402r36 every link
      else applyProofRegistry377(tx as never, db, doc as never, serverTimestamp,
        regSnap377, { orderId, creatorUid: String(od319.creatorUid || ""),
          campaignId: String(od319.campaignId || ""), amountCents: freshCents319,
          views: typeof od319.countedViews === "number"
            ? Math.floor(od319.countedViews) : 0, // i402r26 registry never stores float views
          canonical: canonical377, fingerprint: fingerprint378,
          overrideReason: opts319?.dupOverrideReason377,
          actorUid: auth.currentUser?.uid || "admin" }); // i377 duplicate release blocks
    }
    tx.update(doc(db, "disputes", disputeId),
      { status: releaseToPromoter ? "resolved-promoter" : "resolved-closed",
        resolutionReason319: reason319,
        ...(releaseToPromoter && opts319?.overrideReason402r13?.trim()
          ? { releaseOverride402r13: cutSafe384(
              opts319.overrideReason402r13.trim(), 500) } : {}), // i402r13 audited on the dispute doc
        resolvedAmountCents319: releaseToPromoter ? remaining371 : freshCents319, // i371 released = remaining
        updatedAt: serverTimestamp() });
    if (oRef && od319) tx.update(oRef, {
      // release = pending payment (available in Payment Overview/Wallet);
      // close without release = cancelled (excluded, never frozen forever)
      status: releaseToPromoter ? "pending payment" : "cancelled",
      adminNote: outcomeNote402r45, // i319 promoter-visible outcome text only
      ...(releaseToPromoter && derivedCap402r10 > 0
        ? { capCents309: derivedCap402r10 } : {}), // i402r10 snapshot derived cap
      // i402r26 release stamps proofApprovedAt308 when missing, so
      // later close/forfeit guards see the approval (admin write,
      // no countedViews/amountCents touched: rules guard passes,
      // no rules publish needed).
      ...(releaseToPromoter && !od319.proofApprovedAt308
        ? { proofApprovedAt308: new Date().toISOString() } : {}),
      updatedAt: serverTimestamp(),
    });
    // i319 no double slot-free: decrement ONLY while the application is
    // still selected (cancel/dispute-close may already have freed it).
    if (appRef314 && appSnap314?.exists() && appStatus387(appSnap314.data().status) === "selected") {
      if (campRef314 && campSnap314?.exists()) {
        const sel314 = Number.isInteger(campSnap314.data().selectedCount239) ? Number(campSnap314.data().selectedCount239) : 0;
        tx.update(campRef314, { selectedCount239: Math.max(0, sel314 - 1), updatedAt: serverTimestamp() });
      }
      tx.update(appRef314, { status: "withdrawn", updatedAt: serverTimestamp() });
    }
    preserveWrite402r45?.(); // i402r45 same tx, history append only
    }), 8000);
  let preservePending402r45 = false;
  try { await run402r45(true); }
  catch (e402r45) {
    // i402r45 note preservation must never block the decision:
    // rules-pending denial retries without it (prior note then
    // overwritten as before) and says so honestly after commit.
    const code402r45 = String((e402r45 as { code?: string })?.code
      || (e402r45 as Error)?.message || "");
    if (!attempted402r45.yes
        || !/permission-denied|PERMISSION_DENIED/.test(code402r45))
      throw e402r45;
    await run402r45(false);
    preservePending402r45 = true;
  }
  if (creator371) { // i371 dispute outcome moves gross: re-anchor ledger
    try { await syncPayoutLedger353(creator371); }
    catch { throw new Error("ledger-sync-failed362"); } // decision saved, ledger stale
  }
  if (preservePending402r45)
    throw new Error("admin-note-preserve-rules-pending402r45");
}

// i402 full-scope admin search: exact document ID across the
// money/ops collections + exact channel URL in creator socials.
// Loaded-list search can miss unloaded records; this cannot.
// Returns found rows, or [] only after every collection answered.
export type AdminIdHit402 = { col: string; id: string; label: string };
export async function searchAdminById402(raw: string): Promise<AdminIdHit402[]> {
  const q = raw.trim(); if (!q || q.length > 300) return [];
  const { db } = await import("@/lib/firebase");
  const fs = await import("firebase/firestore");
  const cols = ["applications", "orders", "payoutRequests", "campaigns",
    "tickets", "creators", "users", "disputes",
    // i402r18 full-scope means full: these were silently missed
    "reports", "contactMessages", "reviews", "auditLogs"];
  const hits: AdminIdHit402[] = [];
  await Promise.all(cols.map(async (col) => {
    const snap = await timeout(fs.getDoc(fs.doc(db, col, q)), 8000);
    if (snap.exists()) { const d = snap.data() as Record<string, unknown>;
      hits.push({ col, id: q, label: String(d.title || d.brand || d.subject
        || d.name || d.username || d.status || col) }); }
  }));
  if (/^https?:\/\//i.test(q)) { // exact channel URL in socials
    // i402r18 trailing-slash variants + cap 25 (was silent limit 5)
    const variants402r18 = [...new Set([q,
      q.endsWith("/") ? q.slice(0, -1) : q + "/"])];
    for (const f of ["socials.facebook", "socials.tiktok",
        "socials.youtube", "socials.instagram", "socials.x"]) {
      const snap = await timeout(fs.getDocs(fs.query(
        fs.collection(db, "creators"), fs.where(f, "in", variants402r18),
        fs.limit(25))), 8000);
      snap.docs.forEach((x) => { if (!hits.some((h) => h.id === x.id))
        hits.push({ col: "creators", id: x.id,
          label: String(x.data().name || x.data().username || "promoter") }); });
    }
  }
  return hits.sort((a, b) => a.col.localeCompare(b.col));
}
// i402 queue completeness integrity: loaded vs total vs hasMore
// contradictions surface as a warning, never silent.
export function queueIntegrity402(count: number, total: number | null,
    hasMore: boolean): string {
  if (total !== null && count > total && !hasMore)
    return `count mismatch: loaded ${count} > total ${total}`;
  if (total !== null && count >= total && hasMore && count > 0)
    return `more claimed after all ${total} loaded — Load more to verify`;
  // i402r18 exhausted scan (hasMore false) proves total = seen:
  // warning anyway was the false "Count unknown" glitch. Only a
  // truncated scan with unknown total is a real unknown.
  if (total === null && hasMore) return "total unknown (count failed)";
  return "";
}
// i402 cap reconciliation: selected-slot cap vs actual order
// commitments vs uncommitted; mismatch = selected != orders.
export function capRecon402(selectedCapCents: number,
    orderCapCents: number, selected: number, orders: number) {
  return { selectedCapCents, orderCapCents,
    uncommittedCents: selectedCapCents - orderCapCents,
    mismatch: selected !== orders };
}
// i402 duplicate scope states: never auto-reject; wording states
// the checked scope honestly.
export function dupScope402(flags: string[], loaded: number,
    total: number | null): string {
  if (flags.some((f) => /channel/i.test(f)))
    return "🔴 Strong match in checked records — inspect, never auto-reject";
  if (flags.length)
    return "🟡 Possible match in checked records — inspect, never auto-reject";
  // i402r18 loaded > total (support upserts inflating the users
  // list) is NOT proof every promoter was checked — false-clean.
  if (total !== null && loaded === total)
    return "No match in all records checked";
  if (total !== null && loaded > total)
    return `No match in checked records (${loaded} loaded vs ${total} promoters — list scope mismatch, refresh)`;
  return `No match in checked records (${loaded}${total !== null ? ` of ${total}` : ""} loaded)`;
}
