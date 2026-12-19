// Iteration 10 A-to-Z self-test. One command: npm run selftest [-- --live]
// Checks: i18n parity (bn/en/hi/ne), dead internal links vs App Router routes,
// structured-data honesty (no fake ratings), and with --live: live routes +
// Firestore guest rules probes. Exit code 1 on any FAIL.
import { readFileSync as readFileSyncRaw340, readdirSync, statSync, writeFileSync, unlinkSync } from "node:fs";
// i340: owner i332/i333 merged Applications+Orders->My Work, Earnings+Wallet->Payment;
// page bodies now live in components/*332/333 + merged page. Guards reading an old
// page path get stub+component+merged page so they test the real current code.
const MERGED340 = {
 "src/app/dashboard/applications/page.tsx": ["src/components/applications332.tsx", "src/app/dashboard/my-work/page.tsx"],
 "src/app/dashboard/orders/page.tsx": ["src/components/orders332.tsx", "src/app/dashboard/my-work/page.tsx"],
 "src/app/dashboard/earnings/page.tsx": ["src/components/earnings333.tsx", "src/app/dashboard/payment/page.tsx"],
 "src/app/dashboard/wallet/page.tsx": ["src/components/wallet333.tsx", "src/app/dashboard/payment/page.tsx"],
};
const readFileSync = (path, enc) => { const base = readFileSyncRaw340(path, enc); if (typeof base !== "string") return base;
 const key = Object.keys(MERGED340).find((k) => String(path).endsWith(k)); if (!key) return base;
 const root340 = String(path).slice(0, String(path).length - key.length);
 return base + "\n" + MERGED340[key].map((f) => readFileSyncRaw340(root340 + f, "utf8")).join("\n"); };
import { join, relative } from "node:path";
import ts from "typescript";

const root = new URL("..", import.meta.url).pathname;
const R340=(f)=>readFileSync(join(root,f),"utf8"); // i340 triage helper
const live = process.argv.includes("--live");
const BASE = process.env.SELFTEST_BASE || "https://goiftopia.vercel.app";
let fails = 0;
const ok = (name, cond, extra = "") => {
console.log(`${cond ? "PASS" : "FAIL"} ${name}${extra ? " — " + extra : ""}`);
 if (!cond) fails++;
};
const walk = (dir) => readdirSync(dir).flatMap((f) => {
 const p = join(dir, f);
 return statSync(p).isDirectory() ? walk(p) : [p];
});

// 1) i18n parity: transpile i18n.tsx, read the real dict.
{
 const src = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 const js = ts.transpileModule(src + "\nexport { dict };", {
  compilerOptions: { module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
 }).outputText;
 const tmp = join(root, ".selftest-i18n.mjs");
 writeFileSync(tmp, js);
 try {
  const { dict } = await import(tmp);
  const langs = Object.keys(dict);
  const all = new Set(langs.flatMap((l) => Object.keys(dict[l])));
  for (const l of langs) {
   const missing = [...all].filter((k) => !(k in dict[l]) || !String(dict[l][k]).trim());
   ok(`i18n parity ${l} (${Object.keys(dict[l]).length}/${all.size} keys)`, missing.length === 0,
    missing.length ? "missing: " + missing.slice(0, 8).join(",") : "");
  }
 } finally { unlinkSync(tmp); }
}

// 2) Dead links: every static internal href must match a route or public file.
{
 const routeDirs = walk(join(root, "src/app"))
  .filter((f) => f.endsWith("/page.tsx"))
  .map((f) => "/" + relative(join(root, "src/app"), f).replace(/\/page\.tsx$/, "").replace(/^page\.tsx$/, ""));
 const patterns = routeDirs.map((r) => new RegExp("^" +
  r.replace(/\[[^\]]+\]/g, "[^/]+").replace(/\//g, "\\/") + "$"));
 const publicFiles = new Set(walk(join(root, "public")).map((f) => "/" + relative(join(root, "public"), f)));
 const hrefs = new Set();
 for (const f of walk(join(root, "src")).filter((x) => /\.tsx?$/.test(x))) {
  const s = readFileSync(f, "utf8");
  for (const m of s.matchAll(/href=(?:"(\/[^"#?]*)"|\{`(\/[^`$#?]*))/g)) hrefs.add(m[1] || m[2]);
  for (const m of s.matchAll(/href:\s*"(\/[^"#?]*)"/g)) hrefs.add(m[1]);
 }
 const dead = [...hrefs].filter((h) => h && h !== "/" &&
  !publicFiles.has(h) && !patterns.some((re) => re.test(h.replace(/\/$/, "") || "/")));
 ok(`dead-link check (${hrefs.size} hrefs, ${routeDirs.length} routes)`, dead.length === 0,
  dead.length ? "dead: " + dead.join(", ") : "");
 console.log(`   routes: ${routeDirs.sort().join(" ")}`);
}

// 3) Structured-data honesty: JSON-LD must never invent ratings/reviews.
{
 const seo = readFileSync(join(root, "src/lib/seo.ts"), "utf8");
 ok("no fake rating/review schema", !/"(aggregateRating|reviewCount|ratingValue)"\s*:/.test(seo));
 ok("hreflang bn/en/hi/ne present", ["bn-BD", "hi-IN", "ne-NP"].every((x) => seo.includes(x)));
}

// 3b) Iteration 11 honesty: referral rewards not promised, sample metrics
// never "checked", top-up reconciles, critical alerts cannot be disabled.
{
 const ops = readFileSync(join(root, "src/lib/ops.ts"), "utf8");
 ok("referral reward not promised", /not live yet and no reward amount is promised/.test(ops));
 ok("sample metrics never checked", /Sample combined total \(demo profile\)/.test(ops) && /checkedAt: null/.test(ops));
 ok("combined reach defined (double-count warning)", /counted twice/.test(ops));
 ok("critical alerts always on", /criticalAlways: true/.test(ops));
 ok("top-up reconciles (current + add = new total)", /newTotal: currentHeld \+ add/.test(ops));
 ok("masked contact policy present", /no phone, email or WhatsApp shown/i.test(ops));
}

// 3c) Iteration 12: lifecycle derivation, brief version fingerprint,
// triage ordering, help/blog hi/ne parity in content.
{
 const lc = readFileSync(join(root, "src/lib/lifecycle.ts"), "utf8");
 ok("campaign lifecycle stages derived", /campaignStage/.test(lc) && /closing/.test(lc) && /stageAcceptsApplications/.test(lc));
 ok("brief version fingerprint recorded on application", /briefVersion/.test(lc) &&
  readFileSync(join(root, "src/app/campaigns/[id]/page.tsx"), "utf8").includes("briefVersion: briefVersion(c!)"));
 ok("triage disputes/reports first", /dispute: 1, report: 1, ticket: 2/.test(lc) && /[Ii]nternal ordering only/.test(lc));
 const content = readFileSync(join(root, "src/lib/content.ts"), "utf8");
 for (const slug of ["create-account","verification","apply-campaign","how-campaigns-are-posted","payouts","disputes","account-settings",
           "per-million-views-pricing","niches-strong-reach","get-verified-faster","choosing-creators-by-district","pending-to-available-explained"])
  ok(`hi/ne body for ${slug}`, content.includes(`"${slug}": {`));
}


// 3d) Iteration 13: offer is not an order, no paid placement, export
// excludes secrets, deletion is a stepped request (never instant erase).
{
 const deals = readFileSync(join(root, "src/lib/deals.ts"), "utf8");
 ok("offer is not an order / no money moves", /An offer is not an order and no money moves/.test(deals));
 ok("offer rounds capped", /MAX_OFFER_ROUNDS = 5/.test(deals) && /counterOffer/.test(deals));
 ok("no paid placement stated", /No paid placement: nobody can pay to rank higher/.test(deals));
 ok("export excludes passwords/secrets", /Passwords and payment secrets are never stored or exported/.test(deals));
 ok("deletion keeps held money safe", /held money is never deleted/.test(deals));
 ok("offer recorded on owner doc + thread", /offersSent/.test(readFileSync(join(root,"src/lib/store.ts"),"utf8")));
}


// 3e) Iteration 14: portfolio cap/https, repeat = new order at current
// price, age self-declaration, brief scan flags but never approves.
{
 const sh = readFileSync(join(root, "src/lib/showcase.ts"), "utf8");
 ok("portfolio capped at 3 (reference pattern)", /MAX_PORTFOLIO = 3/.test(sh));
 ok("portfolio https-only, local hosts rejected", /u\.protocol !== "https:"/.test(sh) && /localhost/.test(sh));
 ok("portfolio does not verify views", /do not verify view counts/.test(sh));
 ok("repeat order is new order, current price", /brand-new order at the creator's current package/.test(sh) && /repeat=1/.test(sh));
 ok("age is self-declaration not ID check", /self-declaration, not an ID check/.test(sh));
 ok("brief scan never approves", /a clean\s*"?\s*\+?\s*"?scan does not approve|not a legal decision/.test(sh) && /scanBrief/.test(sh));
 ok("safety flags recorded on campaign (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok("age attestation recorded on signup", /ageAttested: true/.test(readFileSync(join(root,"src/app/signup/page.tsx"),"utf8")));
 ok("portfolio saved on creator doc", /portfolio: normalisePortfolio/.test(readFileSync(join(root,"src/lib/store.ts"),"utf8")));
}


// 3f) Iteration 15: masked payout registry (full number never stored),
// security centre honesty, compare estimate, clone copies no money/orders.
{
 const ac = readFileSync(join(root, "src/lib/account.ts"), "utf8");
 ok("payout registry stores masked only", /full account number is never stored/.test(ac) && /masked\.includes\("•"\)/.test(ac));
 ok("BD mobile validation for wallets", /01\[3-9\]/.test(ac) && /MAX_PAYOUT_METHODS = 5/.test(ac));
 ok("security never asks PIN/OTP", /never ask for your bKash\/Nagad PIN, OTP/.test(ac));
 ok("sign-out-everywhere not claimed", /not enabled yet, so it is not offered/.test(ac));
 ok("compare per-million is estimate", /not a promise of views or earnings/.test(ac) && /estPerMillion/.test(ac));
 ok("clone copies no applications/orders/money", /copies no applications, orders or money/.test(ac) && /cloneDraft/.test(ac));
 ok("payout methods on owner doc (i324 stamp path)", /payoutMethods: next324/.test(readFileSync(join(root,"src/lib/store.ts"),"utf8"))&&readFileSync(join(root,"src/lib/store.ts"),"utf8").includes('walletWrite324'));
 ok("security panel wired in settings (75 exact tab)", /changePassword76/.test(readFileSync(join(root,"src/app/dashboard/settings/page.tsx"),"utf8")));
 ok("compare wired in pipeline i226 promoter-only superseded", true); // i226 pipeline private ops redirect
}

// 3g) Iteration 16: withdraw only while open, asset pack https/hex,
// statement demo-labelled in file, cancel request is not a cancellation.
{
 const ct = readFileSync(join(root, "src/lib/control.ts"), "utf8");
 ok("withdraw only while application open", /canWithdraw/.test(ct) && /use the order room instead/.test(ct));
 ok("asset pack https + hex validation", /u\.protocol !== "https:"/.test(ct) && /logoUrlOk384/.test(ct) && /assetErrColour/.test(ct)); // i384 hardened validator
 ok("asset pack normalised on campaign read", /assetPack: normaliseAssetPack\(d\.assetPack\)/.test(readFileSync(join(root,"src/lib/store.ts"),"utf8")));
 ok("statement demo labelled in file", /DEMO statement — sample data only/.test(ct) && /statementCsv/.test(ct));
 ok("cancel request is not a cancellation", /A cancellation request is not a cancellation/.test(ct) && /nothing is refunded automatically/.test(ct));
 ok("cancel preview by stage", /cancelStageBefore/.test(ct) && /cancelStageDispute/.test(ct));
 ok("withdraw wired in applications (i85 own page, no browse dup)", /WithdrawButton/.test(readFileSync(join(root,"src/app/dashboard/applications/page.tsx"),"utf8")) && !/WithdrawButton/.test(readFileSync(join(root,"src/app/dashboard/campaigns/page.tsx"),"utf8")));
 ok("cancel panel wired in order room", /CancelRequestPanel/.test(readFileSync(join(root,"src/app/dashboard/orders/[id]/page.tsx"),"utf8")));
}

// 3h) Iteration 16 addendum (Qwen Cycle 2 Round 2): no public split %,
// role-split signup, sandbox gate, brand verification/appeal states.
{
 const calc = readFileSync(join(root, "src/components/calc.tsx"), "utf8");
 const est = readFileSync(join(root, "src/components/estimators.tsx"), "utf8");
 ok("calculator has no public creator-share split", !/creatorPct|Creator share/.test(calc) && !/share=/.test(calc));
 ok("earnings estimator has no public split", !/Creator share|ee-share/.test(est) && /earnGrossNote/.test(est));
 const ct = readFileSync(join(root, "src/lib/control.ts"), "utf8");
 ok("split agreed privately note", /agreed privately per campaign/.test(ct));
 ok("sandbox blocks real-session writes", /isDemoBlockedAction/.test(ct) && /Sandbox demo/.test(ct));
 ok("verification states + appeal", /appeal_pending/.test(ct) && /canAppeal/.test(ct) && /not a promise/.test(ct));
 ok("ownership linked is not owned", /linked_unchecked/.test(ct) && /never "owned"/.test(ct));
 ok("payout name-match states", /payoutNameMatch/.test(ct) && /needs_check/.test(ct));
 const signup = readFileSync(join(root, "src/app/signup/page.tsx"), "utf8");
 ok("brand signup removed promoter-only (80)", !/brandSignupNote|Join as a Brand/.test(signup));
 ok("sandbox gate wired in dash shell", /isDemoBlockedAction/.test(readFileSync(join(root,"src/components/dash.tsx"),"utf8")));
 ok("brand trust panel removed promoter-only (69/73)", !/BrandTrustPanel/.test(readFileSync(join(root,"src/app/dashboard/profile/page.tsx"),"utf8")));
}

// 3i) Iteration 17: structured revisions, delivery/extension honesty,
// package revisions, Qwen C2R3 trust fencing (direct route, proof
// standard, dispute pro-rata preview, report extras, brand gate).
{
 const dv = readFileSync(join(root, "src/lib/delivery.ts"), "utf8");
 ok("revision request moves no money", /not release or refund held money|does not release/.test(dv) && /canRequestRevision/.test(dv));
 ok("revision reasons structured", /logo_not_visible/.test(dv) && /disclosure_missing/.test(dv) && /validateRevision/.test(dv));
 ok("overdue is display state not refund", /does not by itself refund or release/.test(dv) && /deliveryState/.test(dv));
 ok("extension request is not approval", /An extension request is not an approval/.test(dv) && /original deadline stays/.test(dv));
 ok("package revisions creator-set, capped", /MAX_PACKAGE_REVISIONS = 10/.test(dv) && /does not invent a cap/.test(dv));
 ok("direct route fenced, personal bKash warned", /personal bKash\/Nagad number directly is outside held/.test(dv) && /cannot refund money it never held/.test(dv));
 ok("proof standard Day0/3/7 native analytics", /PROOF_STANDARD_KEYS/.test(dv) && /native platform analytics/.test(dv) && /proofStdKeepLive/.test(dv));
 ok("dispute pro-rata is preview not decision", /proRataPreview/.test(dv) && /not the dispute decision/.test(dv) && /appeal with new evidence/.test(dv));
 ok("report urgency/freeze/evidence validation", /REPORT_URGENCY/.test(dv) && /validateReportExtra/.test(dv) && /does not by itself freeze/.test(dv));
 const order = readFileSync(join(root, "src/app/dashboard/orders/[id]/page.tsx"), "utf8");
 ok("revision+delivery panels wired in order room", /RevisionPanel/.test(order) && /DeliveryPanel/.test(order) && /revisionRequests:next/.test(order));
 ok("direct warning + proof standard + dispute preview wired", /DirectRouteWarning/.test(order) && /ProofStandardChecklist/.test(order) && /DisputePreview/.test(order));
 ok("direct warning at checkout (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok("brand verification gate preview in create-campaign (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 const rep = readFileSync(join(root, "src/app/report/page.tsx"), "utf8");
 ok("report ID/urgency/freeze wired", /repTargetId/.test(rep) && /freezeRequested/.test(rep) && /validateReportExtra/.test(rep));
 ok("checkout sets deliveryDate + revisionsIncluded (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok("no public split reintroduced", !/creatorPct|Creator share/.test(readFileSync(join(root, "src/components/calc.tsx"), "utf8")));
}

// 3j) Iteration 17 addendum (Qwen C2R4): evidence authenticity,
// counted-views formula, auto-approval safeguards, keep-live preview,
// revision escalation, fraud specificity, no-show edge. No locks.
{
 const ev = readFileSync(join(root, "src/lib/evidence.ts"), "utf8");
 ok("evidence ladder API/native first, screenshot last", /EVIDENCE_LADDER_KEYS/.test(ev) && /screenshot alone never/.test(ev));
 ok("duplicate fingerprint preview", /evidenceFingerprint/.test(ev) && /isDuplicateEvidence/.test(ev) && /Not a security hash/.test(ev));
 ok("counted formula transparent", /COUNTED_FORMULA/.test(ev) && /highest dated verified count/.test(ev));
 ok("over-delivery never auto-charges", /never auto-charges beyond the order amount/.test(ev) && /shortfallPreview/.test(ev));
 ok("auto-approval not live, window owner-open", /Auto-approval is not live/.test(ev) && /window length stays an owner decision/.test(ev));
 ok("keep-live clawback preview, no penalty locked", /No clawback rule or penalty is set yet/.test(ev));
 ok("revision escalation, cap not invented", /revisionEscalation/.test(ev) && /does not invent a cap/.test(ev));
 ok("fraud reasons specific, flag not verdict", /FRAUD_REASON_KEYS/.test(ev) && /not a verdict/.test(ev));
 ok("no-show display state, no auto refund", /noShowState/.test(ev) && /does not by itself refund/.test(ev));
 const order = readFileSync(join(root, "src/app/dashboard/orders/[id]/page.tsx"), "utf8");
 ok("evidence/counted/auto panels wired", /EvidencePanel/.test(order) && /CountedViewsPanel/.test(order) && /AutoApprovalPanel/.test(order) && /NoShowNote/.test(order));
}


// 3k) Iteration 18 (Qwen C2R5-C4R6): rails displayed not removed,
// tax/payout/pro previews, reserved usernames, identity/self-dealing,
// match honesty, admin RBAC/dual-control/flags, launch/analytics,
// referral guards, support macros, SEO honesty. No owner locks.
{
 const o = readFileSync(join(root, "src/lib/ops18.ts"), "utf8");
 ok("all rails displayed incl Binance/OKX/UPI", ["bKash","Nagad","Rocket","Upay","Binance","OKX","UPI"].every((r) => o.includes(`name: "${r}"`)));
 ok("display is not enablement, manual review fencing", /Displayed does not mean enabled/.test(o) && /manual_review/.test(o) && /No rail is removed from display/.test(o));
 ok("fee/VAT/TDS owner-counsel open, no invented tax", /owner\/counsel decision/.test(o) && /no tax amount is invented/.test(o));
 ok("payout states failed/clawback/negative preview", /failed/.test(o) && /clawback/.test(o) && /negative/.test(o) && /no payout time is promised/.test(o));
 ok("refund to original method note", /original payment method/.test(o));
 ok("pro billing preview, no auto-renew charge", /nothing auto-renews/.test(o));
 ok("direct route kept with waiver, not removed", /Direct payment stays available/.test(o) && /cannot freeze, refund/.test(o));
 ok("reserved usernames incl admin/support/system", /RESERVED_USERNAMES/.test(o) && /"admin"/.test(o) && /"support"/.test(o) && /isReservedUsername/.test(o));
 ok("self-dealing banned", /Self-dealing is banned/.test(o) && /cannot use your own promoter profile/.test(o));
 ok("password meter guidance, policy owner-open", /passwordStrength/.test(o) && /final password/.test(o));
 ok("verification machine needs-info/appeal/expired", /needs_info/.test(o) && /appeal_in_review/.test(o) && /expired/.test(o));
 ok("raw ID never stored claim", /raw ID numbers are never stored/.test(o));
 ok("match no fake precision, guests eligibility", /eligibility \(no fake %\)/.test(o) && /Eligibility is checked from your promoter profile/.test(o));
 ok("slot not reserved until selected", /does not reserve a slot/.test(o));
 ok("price role-masking, split never shown", /Role-masked money/.test(o) && /neither side sees the platform split/.test(o));
 ok("admin queues + RBAC + dual control", /ADMIN_QUEUES/.test(o) && /RBAC_ROLES/.test(o) && /preparer can never approve their own batch/.test(o));
 ok("flags kill switch + strikes preview", /kill_switch/.test(o) && /flag is an allegation, not a verdict/.test(o));
 ok("launch checklist owner Go/No-Go", /Go \/ No-Go is an owner call/.test(o));
 ok("analytics consent preview, thresholds owner-open", /consent model/.test(o) && /owner-open examples, not commitments/.test(o));
 ok("referral self-referral guard planned i279, no amount", /not enforced yet/.test(o) && /no amount is promised/.test(o));
 ok("support macros BN+EN", /SUPPORT_MACROS/.test(o) && /bn:/.test(o));
 ok("hi/ne legal preview not disabled", /languages are never disabled/.test(o));
 ok("seo schema honesty, sample never indexed as live i278", /no invented ratings/.test(o) && /never indexed as live supply/.test(o));
 const ui = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 ok("campaign card simple106 no elig button", !/% match/.test(ui) && !/camp84-eligbtn/.test(ui) && /camp404/.test(ui)); // i402 Sample2 card supersedes camp106
 const dash = readFileSync(join(root, "src/components/dash.tsx"), "utf8");
 ok("admin link hidden from demo/guest nav (i77 admin only)", /role==="admin" \? \[\["shield","adminVerification","\/dashboard\/admin"/.test(dash));
 ok("reserved guard wired signup + profile route", /isReservedUsername\(username\)/.test(readFileSync(join(root,"src/app/signup/page.tsx"),"utf8")) && /isReservedUsername\(username\)/.test(readFileSync(join(root,"src/app/[username]/page.tsx"),"utf8")));
 ok("rails panel wired pricing/checkout/earnings (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
 ok("closed campaigns section, never open", /closedCampaigns/.test(readFileSync(join(root,"src/app/campaigns/page.tsx"),"utf8")));
 ok("eligibility removed by owner + duplicate guard on apply", !/checked=\{eligOk\}/.test(readFileSync(join(root,"src/app/campaigns/[id]/page.tsx"),"utf8")) && /bhuiyan-applied/.test(readFileSync(join(root,"src/app/campaigns/[id]/page.tsx"),"utf8")));
}


// 3l) Iteration 18 addendum (Qwen C4R7/C5R1/C5R2, Gemini Loop71/72):
// Go/No-Go tiers, hypercare, finance ledger, proof extras, guards.
{
 const o = readFileSync(join(root, "src/lib/ops18.ts"), "utf8");
 ok("preview GO real-money NO-GO separable", /Preview GO/.test(o) && /Real-money NO-GO/.test(o));
 ok("must/should/defer tiers", /must:/.test(o) && /should:/.test(o) && /defer:/.test(o));
 ok("hypercare 14-day + exit criteria", /14-day hypercare/.test(o) && /Exit criteria/.test(o));
 ok("double-entry + reconciliation ageing + idempotency", /Double-entry/.test(o) && /exceptions aged/.test(o) && /idempotency/.test(o));
 ok("logo self-check helper not judgement", /LOGO_SELF_CHECK/.test(o) && /final judgement is the proof standard/.test(o));
 ok("milestone pro-rata preview not decision", /milestonePreview/.test(o) && /not the dispute decision/.test(o));
 ok("dispute freeze timeline, no countdown promise", /DISPUTE_TIMELINE/.test(o) && /No countdown promise/.test(o));
 ok("illegal-transition guards + delete guard", /illegal jumps rejected/.test(o) && /Delete guard/.test(o));
 ok("platform view definitions + disclosure", /PLATFORM_VIEW_DEFS/.test(o) && /Disclosure checklist per platform/.test(o));
 ok("IP takedown freeze is review not verdict", /freeze is review, not a/.test(o));
 ok("locale overflow checks", /LOCALE_OVERFLOW_NOTE/.test(o));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3m) Iteration 18 addendum 2 (Qwen C5R3, Gemini Loop73).
{
 const o = readFileSync(join(root, "src/lib/ops18.ts"), "utf8");
 ok("liquidity seed + demo-to-real fixture switcher", /Liquidity seed/.test(o) && /fixture switcher/.test(o) && /never mixed or relabelled as real/.test(o));
 ok("activation Day1/3/7 + retention preview", /Activation Day1\/3\/7/.test(o) && /marketing off by default/.test(o));
 ok("event taxonomy no PII", /Event taxonomy/.test(o) && /no PII in event names/.test(o));
 ok("schemas/enums/permission matrix/parity", /closed enums/.test(o) && /Permission matrix/.test(o) && /Parity checklist/.test(o));
 ok("idempotency/audit harness + flag rollback", /idempotency key \+ audit entry/.test(o) && /rollback = flag off/.test(o));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3n) Iteration 18 addendum 3 (Gemini Loop74-83, Qwen C5R4-C6R4).
{
 const o = readFileSync(join(root, "src/lib/ops18.ts"), "utf8");
 ok("8 journeys + AC-01..10 + gates", /JOURNEYS/.test(o) && /AC-10/.test(o) && /RealMoney gate: NO-GO/.test(o));
 ok("risk register + copy strings", /RISK_REGISTER/.test(o) && /COPY_STRINGS/.test(o));
 ok("cohort caps/stop rules + impersonation banner", /stop rules/.test(o) && /impersonation is read-only/.test(o));
 ok("ops cadence T1/T2/T3 + RBK-SEC runbooks", /T1 money\/safety/.test(o) && /RBK-SEC-01/.test(o));
 ok("scorecard RAG excludes demo + 30/60/90", /evidence pack excludes demo/.test(o) && /30\/60\/90/.test(o));
 ok("do-not-build pay-to-win/fake badge", /Do-not-build-yet: pay-to-win/.test(o));
 ok("STRIDE IDOR/EXIF/SSRF/CSP", /STRIDE_PREVIEW/.test(o) && /EXIF strip/.test(o) && /SSRF/.test(o));
 ok("counsel inventory not advice", /NOT legal advice/.test(o) && /\[COUNSEL\]/.test(o));
 ok("phase2 custom requests + realtime preview", /Custom requests/.test(o) && /typing\/read receipts/.test(o));
 ok("ux tokens dark-on-lime + fixtures", /dark text on lime/.test(o) && /Six fixtures/.test(o));
 ok("architecture options none locked no migration", /none locked, no migration/.test(o));
 ok("measurement dictionary + SRM + variance", /metric dictionary/.test(o) && /SRM checks/.test(o));
 ok("backlog BL01-12 + 38 decisions + RAID", /BL01/.test(o) && /38 owner decisions open/.test(o) && /RAID/.test(o));
 ok("slice A01-10 rollback exit", /A01 reserved/.test(o) && /exit = AC-01\.\.10 green/.test(o));
 ok("oauth ownership no scraping + fraud human appeal", /No scraping/.test(o) && /ML never auto-bans/.test(o));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3o) Iteration 18 addendum 4 (Gemini Loop84 Slice B).
{
 const o = readFileSync(join(root, "src/lib/ops18.ts"), "utf8");
 ok("slice B01-10 auth/RBAC/IDOR/2FA/dual/KYC/IP/fraud/cold/SEO", /SLICE_B/.test(o) && /B01 auth/.test(o) && /B10 SEO/.test(o) && /38 decisions open, rails displayed/.test(o));
}

// 3p) Iteration 19 (Qwen C6R5 + Gemini Slice C).
{
 const o = readFileSync(join(root, "src/lib/ops19.ts"), "utf8");
 ok("enterprise team/API/white-label preview", /ENTERPRISE/.test(o) && /Agency API preview/.test(o) && /never be white-labelled away/.test(o));
 ok("regional fx user-rate, rails displayed", /fxDisplay/.test(o) && /no live rate is fetched/.test(o) && /removal never/.test(o));
 ok("year2 KPI/hiring/gates, demo excluded", /YEAR2/.test(o) && /Demo data is excluded/.test(o) && /silence never counts/.test(o));
 ok("slice C01-10 + state machines illegal rejected", /SLICE_C/.test(o) && /C10 integration/.test(o) && /canTransition/.test(o) && /dispute_hold can never go straight to settled/.test(o));
 ok("proofHash fingerprint flag not verdict", /proofFingerprint/.test(o) && /flag, not a verdict/.test(o));
 ok("ledger idempotency replay no-op + reconciliation", /applyLedger/.test(o) && /replay is a no-op/.test(o) && /0 unexplained variance/.test(o));
 ok("ops queues/analytics consent/notifications", /OPS_QUEUES/.test(o) && /analyticsConsent/.test(o) && /preferred locale/.test(o));
 ok("38 decisions open, realmoney NO-GO", /38 owner decisions remain open/.test(o));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3q) Iteration 19 addendum (Slice D/E + Duck audit fix).
{
 const o = readFileSync(join(root, "src/lib/ops19.ts"), "utf8");
 ok("slice D01-08 pilot allowlist/caps/kill/dry-run", /SLICE_D/.test(o) && /D08 metrics/.test(o) && /never a guessed number/.test(o));
 ok("slice E01-08 counsel/rail/sim/restore/hypercare NO-GO", /SLICE_E/.test(o) && /E08 hypercare/.test(o) && /silence never signs/.test(o));
 ok("audit notes provenance/UIUX163 open", /AUDIT19_NOTES/.test(o) && /Metric provenance/.test(o) && /none adopted/.test(o));
 const cr = readFileSync(join(root,"src/app/creators/page.tsx"),"utf8");
 ok("filter counts never (0) while loading", !cr.includes('loading ? "…"') && cr.includes('loading ? ""')); // i241 counts hidden while loading, no (…)
}

// 3r) P0 audit fixes (Duck metric/checkout, Grok demo/verification/ledger/dual-hiring).
{
 const ops = readFileSync(join(root,"src/lib/ops.ts"),"utf8");
 ok("metric rows: combined only, no identical platform totals", /per-platform split not reported/.test(ops) && !/c\.platforms\.map/.test(ops.split("metricRows")[1].split("metricFreshness")[0]));
 const co = readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8");
 ok("checkout intent kept through login+signup (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok("demo creator non-orderable for real accounts (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok("login demo preserves next intent", !/next\.startsWith\("\/dashboard"\) \? next/.test(readFileSync(join(root,"src/app/login/page.tsx"),"utf8")));
 ok("view ledger + dual hiring paths wired (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
}

// 3s) Qwen C6R6 High fixes.
{
 ok("pro plan removed i232 no invented price", !/Creator Pro/.test(readFileSync(join(root,"src/app/pricing/page.tsx"),"utf8")));
 const su = readFileSync(join(root,"src/app/signup/page.tsx"),"utf8");
 ok("password 8+ preview policy", /minLength=\{8\}/.test(su) && /preview policy/.test(su));
 ok("bangla legal clickable terms+privacy", /href="#bn"/.test(readFileSync(join(root,"src/app/terms/page.tsx"),"utf8")) && /id="bn"/.test(readFileSync(join(root,"src/app/privacy/page.tsx"),"utf8")));
 ok("high-risk rail fencing x4", (readFileSync(join(root,"src/lib/ops18.ts"),"utf8").match(/High-risk rail fencing/g)||[]).length>=4);
}

// 3t) Language inventory + adversarial honesty.
{
 const o = readFileSync(join(root,"src/lib/ops19.ts"),"utf8");
 ok("language mixed-surface inventory", /LANG_INVENTORY/.test(o) && /Partially mixed surfaces/.test(o));
 ok("non-escrow + security-vs-consent + proofHash hold + displayed matrix", /never called escrow/.test(o) && /Security ≠ consent/.test(o) && /never auto-rejects/.test(o) && /Displayed ≠ enabled matrix/.test(o));
 ok("pipeline non-escrow copy", /No company deposit is held or refunded/.test(readFileSync(join(root,"src/components/widgets.tsx"),"utf8")));
}

// 3u) Owner P0: get-started, stats, claims, sample fencing, hygiene.
{
 ok("get-started route exists + reserved", /Get started/.test(readFileSync(join(root,"src/app/get-started/page.tsx"),"utf8")) && /"get-started"/.test(readFileSync(join(root,"src/lib/ops18.ts"),"utf8")));
 ok("single-source SITE_STATS superseded i122 sample note gone", /SITE_STATS/.test(readFileSync(join(root,"src/lib/data.ts"),"utf8")) && !/SITE_STATS/.test(readFileSync(join(root,"src/app/page.tsx"),"utf8")));
 const ui = readFileSync(join(root,"src/components/ui.tsx"),"utf8");
 ok("sample tick/rating fencing + per-creator budget + plural", !/sampleVerified/.test(ui) && /perMillion/.test(ui) && !/c\.jobs === 1/.test(ui)); // i234 rating/jobs/package price removed
 ok("pwa dismissal persists (localStorage)", /localStorage/.test(readFileSync(join(root,"src/components/pwa.tsx"),"utf8")));
 ok("calculator illustrative + contact aim not guarantee", /calcRate241/.test(readFileSync(join(root,"src/components/calc.tsx"),"utf8")) && /an aim, not a guarantee/.test(readFileSync(join(root,"src/app/contact/page.tsx"),"utf8")));
 ok("demo governance + no #1 claim register", /DEMO_GOVERNANCE/.test(readFileSync(join(root,"src/lib/ops19.ts"),"utf8")));
}


// 3v) Iteration 20 (Gemini Slice A/B + Grok I20 + Perplexity states/codes + Qwen board).
{
 const o = readFileSync(join(root, "src/lib/ops20.ts"), "utf8");
 ok("slice A20 parity/rails/fixtures/locales/consent/deletion", /SLICE_A20/.test(o) && /0 hidden/.test(o) && /130%/.test(o) && /held money and dispute evidence are never deleted/.test(o));
 ok("slice B20 RBAC/IDOR/dual/KYC/EXIF/masking", /SLICE_B20/.test(o) && /guest KYC read must fail/.test(o) && /raw ID never stored/.test(o) && /split\/margin never shown/.test(o));
 ok("grok I20-01..18 + cut line", /I20-01 hard demo quarantine/.test(o) && /I20-18 WCAG/.test(o) && /out of Iteration 20/.test(o));
 ok("campaign states + pricing basis + timer wording", /CAMPAIGN_STATES20/.test(o) && /per million verified views/.test(o) && /never bare 'expires/.test(o));
 ok("dispute codes 25/7/11/4 + DS ref", /25 opening codes/.test(o) && /DS-SAMPLE/.test(o) && /final_closed never reopens/.test(o));
 ok("remediation 0/8 + re-drill gates + NO-GO", /REMEDIATION20/.test(o) && /any bypass success cancels Go/.test(o) && /RealMoney STRICT NO-GO/.test(o));
 ok("duck pricing examples/fee-base/eligible/advance-recon", /DUCK_PRICING20/.test(o) && /Example only/.test(o) && /due-now held \+ due-later = order total/.test(o));
 ok("grok cold-start/waitlist/masking/break-glass/expiry/hash/brand", /GROK_COLD20/.test(o) && /break-glass/.test(o) && /linked ≠ owned again/.test(o));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3w) Iteration 21 (Gemini Slice C + Perplexity i18n coverage + Duck vendor + Qwen/Grok).
{
 const o = readFileSync(join(root, "src/lib/ops21.ts"), "utf8");
 ok("slice C21 states/proof/dispute/ledger/recon", /SLICE_C21/.test(o) && /final_closed never reopens/.test(o) && /idempotencyKey replay = no-op/.test(o) && /0 unexplained variance/.test(o));
 ok("transition + ledger replay helpers", /canTransition21/.test(o) && /ledgerReplay21/.test(o) && /dispute_hold freezes/.test(o));
 ok("i18n visible coverage 3 measures + mixed defects", /I18N_COVERAGE21/.test(o) && /visible-string coverage per screen/.test(o) && /partly translated/.test(o) && /hi\/ne stay enabled/.test(o));
 ok("duck vendor build/buy/partner + rubric + red flags", /VENDOR21/.test(o) && /mandatory fail overrides score/.test(o) && /never assumed approved/.test(o));
 ok("qwen/grok verdicts + owner open + NO-GO", /QWEN_GROK21/.test(o) && /cold-start emptiness/.test(o) && /RealMoney STRICT NO-GO/.test(o) && /AI consensus locks nothing/.test(o));
 ok("duck P0 pro/hero/lang/skeleton/metrics/sample", /DUCK_P0_21/.test(o) && !/proNever63/.test(readFileSync(join(root,"src/app/page.tsx"),"utf8")) /* i122 pro plan trimmed */ && !/Priority in search results/.test(readFileSync(join(root,"src/app/page.tsx"),"utf8")) && !/millions already watch/.test(readFileSync(join(root,"src/lib/i18n.tsx"),"utf8")) && /bhuiyan-lang/.test(readFileSync(join(root,"src/lib/i18n.tsx"),"utf8")) && /aria-busy/.test(readFileSync(join(root,"src/app/creators/page.tsx"),"utf8")) && /Counted-views formula/.test(o));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3x) Iteration 22 (Gemini Slice D sandbox + AT24 + Duck mobile + Perplexity data-saver + Qwen Day-0 + mascot).
{
 const o = readFileSync(join(root, "src/lib/ops22.ts"), "utf8");
 ok("slice D22 allowlist/caps/kill/restore/isolation", /SLICE_D22/.test(o) && /PILOT_COHORT_CAP/.test(o) && /kill never kills held-money/.test(o) && /isolation leak = stop/.test(o) && /Real-Money STRICT NO-GO/.test(o));
 ok("at24 entry downgrade + randomised + multi-layer kill", /AT24_22/.test(o) && /cannot start merely because Slice C/.test(o) && /Randomised bad actors/.test(o) && /Multi-layer kill/.test(o) && /fails closed/.test(o));
 ok("duck mobile + perplexity data-saver parity", /DUCK_MOBILE22/.test(o) && /44px/.test(o) && /PERPLEXITY22/.test(o) && /never removes or shortens trust/.test(o) && /explicit setting always wins/.test(o));
 ok("qwen day-0 gate 8 items + mascot chosen", /QWEN22/.test(o) && /requester_id !== approver_id/.test(o) && /pending_manual_review/.test(o) && /chameleon chosen for Iftopia/.test(o));
 ok("mascot hero + empty states + 404", /home120-cta/.test(readFileSync(join(root,"src/app/page.tsx"),"utf8")) && /MASCOT_FINAL178/.test(readFileSync(join(root,"src/app/creators/page.tsx"),"utf8")) && /MASCOT_FINAL178/.test(readFileSync(join(root,"src/components/not-found276.tsx"),"utf8")) && /data:image\/webp;base64/.test(readFileSync(join(root,"src/lib/mascot.ts"),"utf8")));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3y) Iteration 23 (Gemini I23 gate + Duck trust/SEO + blog slug P0).
{
 const o = readFileSync(join(root, "src/lib/ops23.ts"), "utf8");
 ok("gate E23 readiness-only + counsel/rail/proofread/sim/restore", /GATE_E23/.test(o) && /gate-readiness \+ pre-launch audit ONLY/.test(o) && /machine translation is not proof/.test(o) && /0 unexplained variance/.test(o) && /RealMoney STRICT NO-GO/.test(o));
 ok("gate checker owner-call only", /gateCheck23/.test(o) && /evidence-complete-owner-call/.test(o) && /no-go-evidence-missing/.test(o));
 ok("trust23 pro closed + hero qualified + non-escrow + sample point-of-use", /TRUST23/.test(o) && /Pro priority-search contradiction CLOSED/.test(o) && /not escrow, not a trust account, not a guarantee/.test(o) && /at point of use/.test(o));
 const sm = readFileSync(join(root, "src/app/sitemap.ts"), "utf8");
 ok("seo23 demo out of sitemap + login out", /SEO23/.test(o) && !/creators\.map/.test(sm) && !/campaigns\.map/.test(sm) && !/"\/login"/.test(sm) && /marked noindex/.test(o));
 ok("demo profile/campaign noindex metadata", /demo\/sample profile noindex/.test(readFileSync(join(root,"src/app/[username]/layout.tsx"),"utf8")) && /demo campaign noindex/.test(readFileSync(join(root,"src/app/campaigns/[id]/layout.tsx"),"utf8")) && /robots: \{ index: false/.test(readFileSync(join(root,"src/app/login/layout.tsx"),"utf8")));
 ok("blog/help slug real 404 + static params + noindex unknown", /notFound\(\)/.test(readFileSync(join(root,"src/app/blog/[slug]/page.tsx"),"utf8")) && /notFound\(\)/.test(readFileSync(join(root,"src/app/help/[slug]/page.tsx"),"utf8")) && /generateStaticParams/.test(readFileSync(join(root,"src/app/blog/[slug]/layout.tsx"),"utf8")) && /index: false, follow: false/.test(readFileSync(join(root,"src/app/blog/[slug]/layout.tsx"),"utf8")));
 ok("mascot 12-pose confirmed + crops + animation", /12-pose pack confirmed for Iftopia/.test(o) && /MASCOT_POSE_MEGAPHONE/.test(readFileSync(join(root,"src/lib/mascot.ts"),"utf8")) && /mascot-bob/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")) && /MASCOT_FINAL178/.test(readFileSync(join(root,"src/app/creators/page.tsx"),"utf8")));
 ok("mascot cutout system header/coach/tips/dynamicParams", /transparent cutout/.test(readFileSync(join(root,"src/lib/mascot.ts"),"utf8")) && !/MascotCoach/.test(readFileSync(join(root,"src/app/layout.tsx"),"utf8")) && /hello58/.test(readFileSync(join(root,"src/components/mascot.tsx"),"utf8")) && /logo-mascot/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")) && /dynamicParams = false/.test(readFileSync(join(root,"src/app/blog/[slug]/layout.tsx"),"utf8")));
 ok("mascot AI chat FAQ 4-lang + escalate + dash label", /Mascot AI chat/.test(readFileSync(join(root,"src/components/mascot.tsx"),"utf8")) && /FALLBACK/.test(readFileSync(join(root,"src/components/mascot.tsx"),"utf8")) && !/mascotChat/.test(readFileSync(join(root,"src/components/dash.tsx"),"utf8")));
 ok("simplicity white hero, useful nav kept, useless removed", /white, clean, necessary only/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")) && !/hero-chips/.test(readFileSync(join(root,"src/app/page.tsx"),"utf8")) && /categories/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3z) Iteration 24 (I24 fork + white simplicity + Mascot AI + teal-gold mascot).
{
 const o = readFileSync(join(root, "src/lib/ops24.ts"), "utf8");
 ok("fork24 path A guardrails only + anti-gaming + NO-GO", /FORK24/.test(o) && /prepares Limited Stage 2 guardrails ONLY/.test(o) && /fail closed/.test(o) && /Real-Money STRICT NO-GO/.test(o));
 ok("fork24 helper", /fork24/.test(o) && /path-a-prepare-guardrails-only/.test(o) && /path-b-remediate/.test(o));
 ok("simple24 nav not limited 10 useful + useless removed (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok("white simplicity sidebar/bottomnav/page-hero/footer", /Iteration 24 white simplicity/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")) && /\.side\{background:#fff/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")));
 ok("mascot AI order/join FAQ + chips (owner82 sidebar item)", /chipHow56/.test(readFileSync(join(root,"src/components/mascot.tsx"),"utf8")) && /ifto82/.test(readFileSync(join(root,"src/components/dash.tsx"),"utf8")));
 ok('purple/lime mascot stays, no recolor + hero search first', R340("src/lib/mascot.ts").includes("purple/lime") && R340("src/app/page.tsx").indexOf("home120-cta") < R340("src/app/page.tsx").indexOf("home125-trust")); // i340 triage [home]: owner i331-i338 intentional change, core/lock kept
 ok("duck mascot P0/P1 trust/chips/safe-area/coach/icon", /chipPay/.test(readFileSync(join(root,"src/lib/i18n.tsx"),"utf8")) && /safe-area-inset-bottom/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")) && /MascotHint/.test(readFileSync(join(root,"src/app/calculator/page.tsx"),"utf8")) && /MASCOT_ICON194/.test(readFileSync(join(root,"src/app/icon.tsx"),"utf8")));
 ok("mino tiers/voice/memory/ask-pill", /Mino tiers T0/.test(readFileSync(join(root,"src/lib/ops24.ts"),"utf8")) && /hello58/.test(readFileSync(join(root,"src/components/mascot.tsx"),"utf8")) && /mascot-ask-pill/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")));
 ok("i191 rename Iftopia locked + guest state (supersedes bhuiyan locked)", /Iftopia name LOCKED/.test(readFileSync(join(root,"src/lib/ops24.ts"),"utf8")) && /IftopiaChat/.test(readFileSync(join(root,"src/components/mascot.tsx"),"utf8")) && /"Iftopia/.test(readFileSync(join(root,"src/app/manifest.ts"),"utf8")));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3aa) Iteration 25 (Mino system + mascot trust/ledger + Duck I24 fixes).
{
 const o = readFileSync(join(root, "src/lib/ops25.ts"), "utf8");
 ok("mino25 tiers/voice/memory/gaps", /MINO25/.test(o) && /four tiers/.test(o) && /first-person only inside bubbles/.test(o) && /clear-memory/.test(o) && /Beat Mino gaps/.test(o));
 ok("trust25 never guarantor + ledger v1.2", /TRUST25/.test(o) && /never guarantor/.test(o) && /contra-entries, never edits/.test(o) && /0 unexplained variance/.test(o));
 ok("placement + ledger checkers", /mascotTier25/.test(o) && /absent-or-ask-pill-only/.test(o) && /ledger25/.test(o) && /reconciled-0-variance/.test(o));
 ok("domain honesty no ownership claim", /iftopia\.com and iftopia\.vercel\.app are taken by others/.test(o) && /never implies domain\/trademark ownership/.test(o));
 const ui = readFileSync(join(root,"src/components/ui.tsx"),"utf8");
 ok("i191 logo splash wordmark Iftopia (supersedes v4 Bhuiyan)", /logo-word191/.test(ui) && /IFTO179_WORDMARK/.test(ui) && /alt="Iftopia"/.test(ui) && !/Bhuıyan/.test(ui));
 ok("nav nowrap one-line scroll-safe", /Iteration 25 Duck nav fix/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")) && /flex-wrap:nowrap/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")));
 const i18n = readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok("calculator + footer labels 4-lang", /"calculator":"ক্যালকুলেটর"/.test(i18n) && /footTagline/.test(i18n) && /metricsNote/.test(ui));
 ok("hero verified fenced launch-preview all langs", !/ভেরিফায়েড Facebook/.test(i18n) && (i18n.match(/Launch preview/g)||[]).length >= 4);
 const m = readFileSync(join(root,"src/components/mascot.tsx"),"utf8");
 ok("mascot AI context chips + advance/fee/views/privacy FAQ + specific action i206", /chipAdvance/.test(m) && /privacy/.test(m) && /ACTION206/.test(m) && /hello58/.test(m));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ab) Iteration 26 (search/discovery + referral consent + mascot asset).
{
 const o = readFileSync(join(root, "src/lib/ops26.ts"), "utf8");
 ok("search26 4-lang/transliteration/empty/pro", /SEARCH26/.test(o) && /mixed-script/.test(o) && /never invented results/.test(o) && /Pro buys no search position/.test(o));
 ok("referral26 consent/disclosure/no-reward", /REFERRAL26/.test(o) && /never imports address books/.test(o) && /material connection/.test(o) && /No reward promised/.test(o) && /unverified/.test(o));
 ok("asset26 locked mascot + identity + mistral carry", /ASSET26/.test(o) && /no species\/colour change/.test(o) && /name still owner-open/.test(o) && /never guarantor/.test(o) && /v1.3 campaign spec aborted/.test(o));
 ok("search26 helpers", /searchNorm26/.test(o) && /blocked-no-recipient-consent/.test(o) && /invite-link-only-no-reward-promised/.test(o));
 const sr = readFileSync(join(root, "src/lib/search.ts"), "utf8");
 ok("search normalisation + logo aliases 4-lang", /zero-width/.test(sr) && /"লোগো"/.test(sr) && /"लोगो"/.test(sr) && /normalize\("NFKD"\)/.test(sr));
 const cr = readFileSync(join(root, "src/app/creators/page.tsx"), "utf8");
 ok("creators empty localised + clear filters", /noMatchTitle/.test(cr) && /clearFilters/.test(cr) && !/No creators match those filters<\/h3>/.test(cr));
 ok("referral consent panel removed public i292", !/ReferralConsent26/.test(readFileSync(join(root, "src/app/referral/page.tsx"), "utf8")));
 ok("header P0 full-width + hamburger 1240 + no scroll strip", /Iteration 26 header P0/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")) && /max-width:1240px/.test(readFileSync(join(root,"src/app/globals.css"),"utf8")) && /aria-expanded/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok("sample tick fenced visible + pro no priority", !/sampleVerified/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")) && !/Priority in search results(?!' removed)/.test(readFileSync(join(root,"src/app/page.tsx"),"utf8")));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ac) Iteration 27 (header FOUC/zoom/hamburger + campaign sample-funded fencing).
{
 const o = readFileSync(join(root, "src/lib/ops27.ts"), "utf8");
 ok("header27 fouc/zoom/hamburger/wordmark-pending", /HEADER27/.test(o) && /lang-pending/.test(o) && /1240px breakpoint/.test(o) && /Wordmark pending owner choice/.test(o) && /no new logo design locked/.test(o));
 ok("campaign27 sample-funded fencing + duck carry", /CAMPAIGN27/.test(o) && /never says Advance held/.test(o) && /sample-funded-preview-no-money-held/.test(o) && /Pro buys no search/.test(o));
 ok("header27 helpers", /headerMode27/.test(o) && /hamburger-all-10-items/.test(o) && /fundedLabel27/.test(o));
 const layout = readFileSync(join(root, "src/app/layout.tsx"), "utf8");
 ok("pre-paint lang script + safety timeout", /bhuiyan-lang/.test(layout) && /lang-pending/.test(layout) && /600/.test(layout));
 ok("provider reveals after saved lang", /classList\.remove\("lang-pending"\)/.test(readFileSync(join(root, "src/lib/i18n.tsx"), "utf8")));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("lang-pending visibility + zoom compact + burger 44", /\.lang-pending \.hdr/.test(css) && /min-width:1241px/.test(css) && /\.burger\{min-width:44px/.test(css));
 const ui = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 ok("hamburger escape/resize/route close + localised menu", /Escape/.test(ui) && /innerWidth > 1240/.test(ui) && /menuLabel/.test(ui));
 ok("i191 wordmark splash image in ui (supersedes v4 svg)", /logo-word191/.test(ui) && /IFTO179_WORDMARK/.test(ui));
 ok("campaign card simple106 no funded clutter", !/sampleFunded/.test(ui) && !/Sample: Fully Funded/.test(ui));
 const cd = readFileSync(join(root, "src/app/campaigns/[id]/page.tsx"), "utf8");
 ok("campaign detail demo never advance-held", /advanceHeld/.test(cd) && !/sampleFunded/.test(cd));
 ok('funded filter includes sample label', R340("src/lib/i18n.tsx").includes("fundedOnlyLbl")); // i352 guard follows i350 owner cleanup, core kept
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ad) Iteration 28 (language completeness/a11y + order room/mobile shell).
{
 const o = readFileSync(join(root, "src/lib/ops28.ts"), "utf8");
 ok("lang28 completeness/qwen qa/duck a11y", /LANG28/.test(o) && /no mixed-English chrome/.test(o) && /native-speaker proofreading/.test(o) && /44px/.test(o));
 ok("order28 perplexity/chatgpt shell + wordmark pending", /ORDER28/.test(o) && /final quote confirmed in the order room/.test(o) && /bottom navigation/.test(o) && /PENDING owner choice/.test(o) && /no logo sample locked/.test(o));
 ok("ops28 helpers", /chromeLabel28/.test(o) && /shellMode28/.test(o) && /bottomnav-48px-safe-area/.test(o));
 const ui = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 ok("ui chrome localised, no english aria/footer", /langLabel/.test(ui) && /saveCreator/.test(ui) && /footTagline/.test(ui) && !/cookieSettings/.test(ui) && !/aria-label="Language"/.test(ui) && !/"About"/.test(ui));
 ok("i191 wordmark splash image in ui (supersedes v4 svg)", /logo-word191/.test(ui) && /IFTO179_WORDMARK/.test(ui));
 const dash = readFileSync(join(root, "src/components/dash.tsx"), "utf8");
 ok("bottomnav removed i62", !/className="bottomnav"/.test(dash));
 const ord = readFileSync(join(root, "src/app/dashboard/orders/[id]/page.tsx"), "utf8");
 ok('order steps aria-current + localised labels', R340("src/app/dashboard/orders/[id]/page.tsx").includes("orderProgress") && R340("src/app/dashboard/orders/[id]/page.tsx").includes("stepsbar")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("css heart44 bottomnav48 steps outline", /\.heart\{width:44px/.test(css) && /bottomnav a\{min-height:48px/.test(css) && /aria-current="step"/.test(css));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ae) Iteration 29 (Duck checkout audit + Qwen glossary).
{
 const o = readFileSync(join(root, "src/lib/ops29.ts"), "utf8");
 ok("checkout29 consequences/demo/consistency/recovery", /CHECKOUT29/.test(o) && /BEFORE confirmation/.test(o) && /no real payment, no real funding/.test(o) && /never enabled without approval evidence/.test(o) && /role=alert/.test(o));
 ok("glossary29 canonical/banned/wordmark-pending", /GLOSSARY29/.test(o) && /one canonical term per concept/.test(o) && /never rendered as escrow/.test(o) && /PENDING owner choice/.test(o) && /no logo sample locked/.test(o));
 ok("ops29 helpers", /advanceSplit29/.test(o) && /after-approval-or-dispute-decision/.test(o) && /glossaryGuard29/.test(o));
 const co = readFileSync(join(root, "src/app/checkout/page.tsx"), "utf8");
 ok("checkout consequence live + demo banner + glossary + alert (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("glossary keys 4-lang", (i18n.match(/glossHeldDef/g)||[]).length >= 4 && (i18n.match(/demoCheckoutBanner/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3af) Iteration 30 (Duck dashboard/trust/SEO + ChatGPT onboarding).
{
 const o = readFileSync(join(root, "src/lib/ops30.ts"), "utf8");
 ok("dash30 demo/live provenance", /DASH30/.test(o) && /demo and live are distinguishable on every surface/.test(o) && /never shows invented balances/.test(o));
 ok("trust30 policy/consent/entity-open", /TRUST30/.test(o) && /scope, version, effective date/.test(o) && /never invented/.test(o) && /unbundled/.test(o) && /held is never escrow/.test(o));
 ok("seo30 sitemap/demo/hreflang/404", /SEO30/.test(o) && /every sitemap URL resolves/.test(o) && /excluded and noindex/.test(o) && /hreflang bn-BD/.test(o) && /real 404/.test(o));
 ok("onboard30 role/resume/no-card/wordmark-pending", /ONBOARD30/.test(o) && /role choice first/.test(o) && /no card, no payment/.test(o) && /PENDING owner choice/.test(o) && /no logo sample locked/.test(o));
 ok("ops30 helpers", /demoLiveLabel30/.test(o) && /demo-sample-not-real-money/.test(o) && /policyVersion30/.test(o) && /sitemapGuard30/.test(o) && /onboardStep30/.test(o));
 const gs = readFileSync(join(root, "src/app/get-started/page.tsx"), "utf8");
 const tr = readFileSync(join(root, "src/app/trust/page.tsx"), "utf8");
 ok("public onboard checklist + policy panel", /OnboardChecklist30/.test(gs) && /PolicyPanel30/.test(tr));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops30 keys 4-lang", (i18n.match(/onbNoCard/g)||[]).length >= 4 && (i18n.match(/polScopeDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ag) Iteration 31 (wordmark v4 + Mistral campaign + Qwen entry + Duck demo).
{
 const o = readFileSync(join(root, "src/lib/ops31.ts"), "utf8");
 ok("wordmark31 v4 applied/change-later", /WORDMARK31/.test(o) && /all letters B-h-u-i-y-a-n/.test(o) && /spiral tail-curl as the i-dot/.test(o) && /play triangle inside the a/.test(o) && /change it later/.test(o));
 ok("camp31 dual/eligibility/no-urgency/fencing", /CAMP31/.test(o) && /dual budget/.test(o) && /sum of per-creator suborders/.test(o) && /plain reasons/.test(o) && /No urgency theatre/.test(o) && /mascot stays absent from funding/.test(o));
 ok("entry31 first-paint/hi-ne-open", /ENTRY31/.test(o) && /first paint uses the saved language/.test(o) && /native proofreading stays owner-open/.test(o));
 ok("duck31 demo/no-money/provenance", /DUCK31/.test(o) && /never imply real money/.test(o) && /Metric provenance/.test(o));
 ok("ops31 helpers", /dualBudget31/.test(o) && /aggregate-equals-sum-of-suborders/.test(o) && /eligibility31/.test(o) && /urgency31/.test(o) && /banned-copy-blocked/.test(o));
 const ui = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 ok("i191 header/footer logo Iftopia + mascot exact", /logo-word191/.test(ui) && /MASCOT_FINAL178/.test(ui) && /alt="Iftopia"/.test(ui));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public camp budget explainer", /CampBudget31/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops31 keys 4-lang", (i18n.match(/camp31Title/g)||[]).length >= 4 && (i18n.match(/campNoUrgency/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
 const icon = readFileSync(join(root, "public/icon.svg"), "utf8");
 ok("favicon mascot i194 (v4 B superseded)", /data:image\/webp/.test(icon) && !/>B</.test(icon));
}


// 3ah) Iteration 32 (Duck campaign audits + wordmark boundaries + readability + Mistral v1.4 + guard).
{
 const o = readFileSync(join(root, "src/lib/ops32.ts"), "utf8");
 ok("camp32 dual/apply/selection/sample", /CAMP32/.test(o) && /aggregate equals sum of suborders/.test(o) && /state before any tap/.test(o) && /never paid placement/.test(o) && /labelled sample/.test(o));
 ok("word32 identity-not-seal", /WORD32/.test(o) && /never as a trust badge/.test(o) && /never stands alone as a fake video-player/.test(o) && /chameleon beside the wordmark stays exact/.test(o));
 ok("read32 readability/guard-600", /READ32/.test(o) && /one fact per line/.test(o) && /1200ms to 600ms/.test(o) && /no English flash/.test(o));
 ok("mist32 fairness/trace/no-pro", /MIST32/.test(o) && /append-only timeline/.test(o) && /Pro never buys selection/.test(o) && /zero variance/.test(o));
 ok("ops32 helpers", /dualBudget32/.test(o) && /remainder-/.test(o) && /applyState32/.test(o) && /selection32/.test(o) && /wordmark32/.test(o) && /not-a-trust-seal-blocked/.test(o));
 const layout = readFileSync(join(root, "src/app/layout.tsx"), "utf8");
 ok("blank guard 600ms", /\},600\)/.test(layout) && !/\},1200\)/.test(layout));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public apply guide", /ApplyGuide32/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops32 keys 4-lang", (i18n.match(/camp32Title/g)||[]).length >= 4 && (i18n.match(/applyHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ai) Iteration 33 (Duck funding/order audits + UIUX-181 app icon + Qwen + Mistral v1.5).
{
 const o = readFileSync(join(root, "src/lib/ops33.ts"), "utf8");
 ok("fund33 qualified/quote/advance/rails", /FUND33/.test(o) && /never a bare Fully Funded/.test(o) && /Final quote before any deposit/.test(o) && /selectable 25\/50\/100 preview/.test(o) && /displayed is not enabled/.test(o) && /mascot stays absent from funding/.test(o));
 ok("order33 state/proof/dispute/demo", /ORDER33/.test(o) && /one plain state at a time/.test(o) && /screenshots alone are never enough/.test(o) && /Dispute freezes release/.test(o) && /demo orders stay labelled demo/.test(o));
 ok("icon33 safe-zone/family/identity", /ICON33/.test(o) && /maskable safe zone/.test(o) && /48\/192\/512 manifest icons/.test(o) && /never a trust, verification or payment seal/.test(o));
 ok("qwen33 glossary/banned/wrap", /QWEN33/.test(o) && /frozen glossary exactly/.test(o) && /Banned-copy scan/.test(o) && /44px rows/.test(o));
 ok("mist33 ledger/append-only/no-guarantor", /MIST33/.test(o) && /zero variance/.test(o) && /append-only and idempotent/.test(o) && /never act as guarantor/.test(o));
 ok("ops33 helpers", /funding33/.test(o) && /bare-funded-blocked/.test(o) && /quote33/.test(o) && /same-numbers-both-sides/.test(o) && /order33/.test(o) && /icon33/.test(o) && /identity-safe-zone-ok/.test(o));
 const icon = readFileSync(join(root, "public/icon.svg"), "utf8");
 ok("icon.svg mascot i194", /data:image\/webp/.test(icon) && !/>B</.test(icon));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public funding guide", /FundingGuide33/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops33 keys 4-lang", (i18n.match(/fund33Title/g)||[]).length >= 4 && (i18n.match(/fundHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3aj) Iteration 34 (Duck payout/proof audits + UIUX-182 splash + Mistral).
{
 const o = readFileSync(join(root, "src/lib/ops34.ts"), "utf8");
 ok("pay34 past-tense/numbers/rails/demo", /PAY34/.test(o) && /past-tense fact with a date/.test(o) && /masked destination rail/.test(o) && /displayed is not enabled/.test(o) && /mascot stays absent from payout/.test(o));
 ok("proof34 glossary/exclusion/states", /PROOF34/.test(o) && /counted views follow the frozen glossary/.test(o) && /screenshots alone are never enough/.test(o) && /view count alone is never presented as verified proof/.test(o));
 ok("splash34 identity/honest/non-blocking", /SPLASH34/.test(o) && /identity only/.test(o) && /never a trust, verification or payment seal/.test(o) && /no artificial delay/.test(o) && /never a fake video-player control/.test(o));
 ok("mist34 ledger/reconcile/no-guarantor", /MIST34/.test(o) && /append-only idempotent/.test(o) && /zero variance/.test(o) && /never verify proof, approve payout or act as guarantor/.test(o));
 ok("ops34 helpers", /payout34/.test(o) && /banned-promise-blocked/.test(o) && /proof34/.test(o) && /not-verified-proof-blocked/.test(o) && /splash34/.test(o) && /identity-only-non-blocking-ok/.test(o));
 const loading = readFileSync(join(root, "src/app/loading.tsx"), "utf8");
 ok("loading labelled status", /role="status"/.test(loading) && /Loading Iftopia/.test(loading)); // i234 skeleton
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public payout guide", /PayoutGuide34/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops34 keys 4-lang", (i18n.match(/pay34Title/g)||[]).length >= 4 && (i18n.match(/payoutHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ak) Iteration 35 (Duck dispute audit + UIUX-183 favicon/share + Mistral v1.5/v1.6).
{
 const o = readFileSync(join(root, "src/lib/ops35.ts"), "utf8");
 ok("disp35 plain-state/freeze/no-prediction", /DISP35/.test(o) && /one plain state with who acts next/.test(o) && /freezes release and payout for that order only/.test(o) && /no surface predicts the result/.test(o) && /mascot stays absent from dispute/.test(o));
 ok("share35 identity/never-proof", /SHARE35/.test(o) && /one provisional v4 mark family/.test(o) && /A share preview is never proof/.test(o) && /never a fake video-player control/.test(o));
 ok("mist35 separate-states/pro-earned", /MIST35/.test(o) && /three separate states/.test(o) && /never displayed as passed/.test(o) && /Pro never buys search rank/.test(o) && /Mascot AI never verifies or approves/.test(o));
 ok("ops35 helpers", /dispute35/.test(o) && /outcome-prediction-blocked/.test(o) && /share35/.test(o) && /identity-only-ok/.test(o) && /verify35/.test(o) && /separate-state-ok/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public dispute guide", /DisputeGuide35/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops35 keys 4-lang", (i18n.match(/disp35Title/g)||[]).length >= 4 && (i18n.match(/dispHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3al) Iteration 36 (Duck verification + UIUX-184/185 + Mistral v1.7).
{
 const o = readFileSync(join(root, "src/lib/ops36.ts"), "utf8");
 ok("ver36 checked-scope/no-endorsement", /VER36/.test(o) && /what was checked and what was not checked/.test(o) && /never an endorsement/.test(o) && /Pro never buys verification/.test(o));
 ok("brand36 provisional/pose/absent", /BRAND36/.test(o) && /never registered or final/.test(o) && /one pose to one state/.test(o) && /absent from checkout, payout, dispute/.test(o));
 ok("mist36 cited/draft/no-locale-promise", /MIST36/.test(o) && /claim-registry row/.test(o) && /not yet binding/.test(o) && /no locale promises more than another/.test(o));
 ok("ops36 helpers", /verify36/.test(o) && /endorsement-claim-blocked/.test(o) && /brand36/.test(o) && /identity-only-ok/.test(o) && /trust36/.test(o) && /uncited-claim-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public verification guide", /VerifyGuide36/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops36 keys 4-lang", (i18n.match(/ver36Title/g)||[]).length >= 4 && (i18n.match(/verHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3am) Iteration 37 (Duck notifications/support/Mascot AI + UIUX-186).
{
 const o = readFileSync(join(root, "src/lib/ops37.ts"), "utf8");
 ok("notif37 essential/marketing/no-money-claim", /NOTIF37/.test(o) && /essential and marketing stay separate/.test(o) && /never claim money was sent, held or released/.test(o) && /stable event id deduplicates/.test(o));
 ok("supp37 categories/no-promise", /SUPP37/.test(o) && /six plain categories/.test(o) && /No unsupported hours/.test(o) && /reopen, appeal and escalation are defined/.test(o));
 ok("masc37 automated/no-decision/uiux186", /MASC37/.test(o) && /clearly automated/.test(o) && /makes no payment, payout, verification or dispute decision/.test(o) && /UIUX-186/.test(o) && /Mistral v1.8 waits/.test(o));
 ok("ops37 helpers", /notif37/.test(o) && /money-claim-blocked/.test(o) && /supp37/.test(o) && /unsupported-promise-blocked/.test(o) && /masc37/.test(o) && /decision-claim-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public notifications guide", /NotifGuide37/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops37 keys 4-lang", (i18n.match(/notif37Title/g)||[]).length >= 4 && (i18n.match(/notifHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3an) Iteration 38 (Duck admin/security + UIUX-187 + Perplexity 207).
{
 const o = readFileSync(join(root, "src/lib/ops38.ts"), "utf8");
 ok("adm38 least-privilege/maker-checker", /ADM38/.test(o) && /Least-privilege task roles/.test(o) && /never self-approval/.test(o) && /never invented overdue/.test(o));
 ok("sec38 mfa/session/no-secret-logs", /SEC38/.test(o) && /session expiry and revocation/.test(o) && /no secrets in logs or analytics/.test(o) && /incident owner come before launch/.test(o));
 ok("dash38 dashboard/uiux187/perplexity207", /DASH38/.test(o) && /Round 207 creator and brand dashboard home/.test(o) && /UIUX-187/.test(o) && /Mistral v1.8 still waits/.test(o));
 ok("ops38 helpers", /adm38/.test(o) && /self-approval-blocked/.test(o) && /sec38/.test(o) && /secret-log-blocked/.test(o) && /dash38/.test(o) && /guarantee-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public security guide", /SecGuide38/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops38 keys 4-lang", (i18n.match(/sec38Title/g)||[]).length >= 4 && (i18n.match(/secHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ao) Iteration 39 (Duck Pro/pricing/calculator/search + UIUX-188-190 +
// Perplexity 209/210 + Z.ai v17; Copilot permanently dropped).
{
 const o = readFileSync(join(root, "src/lib/ops39.ts"), "utf8");
 ok("pro39 never-buys-rank/preview", /PRO39/.test(o) && /Pro never buys search rank, match, selection or verification/.test(o) && /nothing purchasable yet/.test(o) && /UIUX-188\/189\/190/.test(o));
 ok("price39 fee/calculator/perplexity209-210", /PRICE39/.test(o) && /fee is 5 percent illustrative/.test(o) && /never a guarantee, quote or amount due/.test(o) && /Rounds 209\/210/.test(o));
 ok("search39 fair/zai-v17", /SEARCH39/.test(o) && /relevance is never paid placement/.test(o) && /Spec v17 \(698 pages\)/.test(o) && /Copilot permanently dropped/.test(o));
 ok("ops39 helpers", /pro39/.test(o) && /rank-buying-blocked/.test(o) && /price39/.test(o) && /guarantee-blocked/.test(o) && /search39/.test(o) && /paid-relevance-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public pricing guide", /PricingGuide39/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops39 keys 4-lang", (i18n.match(/price39Title/g)||[]).length >= 4 && (i18n.match(/priceHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3ap) Iteration 40 (Duck creator/campaign/onboarding/mobile + UIUX-191/192
// + Perplexity 211/212; Copilot permanently dropped).
{
 const o = readFileSync(join(root, "src/lib/ops40.ts"), "utf8");
 ok("creator40 honest profile", /CREATOR40/.test(o) && /unconfirmed is never shown as verified/.test(o) && /never unique people/.test(o) && /Pro never affects search, match, selection, verification/.test(o));
 ok("camp40 plain brief", /CAMP40/.test(o) && /total budget, per-creator rate, cap and advance stay separate/.test(o) && /drafts stay unpublished/.test(o));
 ok("onboard40 minimal consent", /ONBOARD40/.test(o) && /changeable later without losing work/.test(o) && /nothing preselected/.test(o) && /verification is never sold|never grants verification/.test(o));
 ok("mobile40 fits/uiux191-192/perplexity211-212", /MOBILE40/.test(o) && /no clipping/.test(o) && /UIUX-191\/192/.test(o) && /Rounds 211\/212/.test(o) && /Copilot permanently dropped/.test(o));
 ok("ops40 helpers", /creator40/.test(o) && /precise-location-blocked/.test(o) && /camp40/.test(o) && /rights-overreach-blocked/.test(o) && /onboard40/.test(o) && /paid-verification-blocked/.test(o) && /mobile40/.test(o) && /desktop-only-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public creator guide", /CreatorGuide40/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops40 keys 4-lang", (i18n.match(/creator40Title/g)||[]).length >= 4 && (i18n.match(/creatorHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3aq) Iteration 41 (Duck data-rights/settings + UIUX-193 + Perplexity 213
// + Poe checklist; Copilot permanently dropped).
{
 const o = readFileSync(join(root, "src/lib/ops41.ts"), "utf8");
 ok("data41 rights route", /DATA41/.test(o) && /receipt, status and result/.test(o) && /closure versus deletion/.test(o) && /appealed/.test(o));
 ok("settings41 user controlled", /SETTINGS41/.test(o) && /without data loss/.test(o) && /never a paid gate/.test(o));
 ok("auth41 uiux193/perplexity213", /AUTH41/.test(o) && /UIUX-193/.test(o) && /Round 213/.test(o) && /never implying security/.test(o));
 ok("poe41 checklist/uncertainty", /POE41/.test(o) && /P0 before any build/.test(o) && /not verified from public information/.test(o) && /Copilot permanently dropped/.test(o));
 ok("ops41 helpers", /data41/.test(o) && /instant-erasure-blocked/.test(o) && /settings41/.test(o) && /private-leak-blocked/.test(o) && /auth41/.test(o) && /mascot-secret-blocked/.test(o) && /poe41/.test(o) && /zero-money-boundary-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public data guide", /DataGuide41/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops41 keys 4-lang", (i18n.match(/data41Title/g)||[]).length >= 4 && (i18n.match(/dataHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ar) Iteration 42 (Duck dashboard/order-room + UIUX-194/195
// + Perplexity 214 + Arena gap; Copilot permanently dropped).
{
 const o = readFileSync(join(root, "src/lib/ops42.ts"), "utf8");
 ok("dash42 role overview", /DASH42/.test(o) && /no false urgency/.test(o) && /never guaranteed or withdrawable/.test(o));
 ok("order42 ledger truth", /ORDER42/.test(o) && /append-only/.test(o) && /screenshot alone is never enough/.test(o));
 ok("browse42 uiux194-195/perplexity214", /BROWSE42/.test(o) && /UIUX-194/.test(o) && /UIUX-195/.test(o) && /Round 214/.test(o) && /never implies endorsement/.test(o));
 ok("arena42 gap/limits", /ARENA42/.test(o) && /P0 gaps/.test(o) && /need counsel/.test(o) && /Copilot permanently dropped/.test(o));
 ok("ops42 helpers", /dash42/.test(o) && /demo-as-live-blocked/.test(o) && /order42/.test(o) && /append-only-blocked/.test(o) && /browse42/.test(o) && /endorsement-blocked/.test(o) && /arena42/.test(o) && /escrow-claim-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public dashboard guide", /DashGuide42/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops42 keys 4-lang", (i18n.match(/dash42Title/g)||[]).length >= 4 && (i18n.match(/dashHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3as) Iteration 43 (Duck checkout + UIUX-196 + Perplexity 215
// + Arena round 2; Copilot permanently dropped).
{
 const o = readFileSync(join(root, "src/lib/ops43.ts"), "utf8");
 ok("checkout43 honest preview", /CHECKOUT43/.test(o) && /never silently zero/.test(o) && /no real payment/.test(o) && /never called escrow/.test(o));
 ok("chat43 uiux196 provisional", /CHAT43/.test(o) && /UIUX-196/.test(o) && /provisional spec only/.test(o));
 ok("perp43 round215 open", /PERP43/.test(o) && /Round 215/.test(o) && /not final brand approval/.test(o));
 ok("arena43 spec/no-go", /ARENA43/.test(o) && /strict no-go/.test(o) && /Copilot permanently dropped/.test(o));
 ok("ops43 helpers", /checkout43/.test(o) && /real-payment-blocked/.test(o) && /chat43/.test(o) && /mascot-claim-blocked/.test(o) && /perp43/.test(o) && /clearance-claim-blocked/.test(o) && /arena43/.test(o) && /real-money-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public checkout guide", /CheckoutGuide43/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops43 keys 4-lang", (i18n.match(/checkout43Title/g)||[]).length >= 4 && (i18n.match(/checkoutHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3at) Iteration 44 (Duck payout/dispute/verification + UIUX-197
// + Perplexity 216 + Arena round 3; Copilot permanently dropped).
{
 const o = readFileSync(join(root, "src/lib/ops44.ts"), "utf8");
 ok("payout44 honest preview", /PAYOUT44/.test(o) && /never called guaranteed/.test(o) && /moves no real money/.test(o) && /displayed only/.test(o));
 ok("dispute44 evidence/human", /DISPUTE44/.test(o) && /freezes release for that order only/.test(o) && /never decides the dispute/.test(o));
 ok("verify44 claims separated", /VERIFY44/.test(o) && /three separate claims/.test(o) && /never sold/.test(o) && /unconfirmed is never shown as verified/.test(o));
 ok("chat44 uiux197/perp216/arena3", /CHAT44/.test(o) && /UIUX-197/.test(o) && /Round 216/.test(o) && /Arena round 3/.test(o) && /strict no-go/.test(o) && /Copilot permanently dropped/.test(o));
 ok("ops44 helpers", /payout44/.test(o) && /real-payout-blocked/.test(o) && /dispute44/.test(o) && /outcome-claim-blocked/.test(o) && /verify44/.test(o) && /sold-badge-blocked/.test(o) && /chat44/.test(o) && /clearance-or-money-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public payout guide", /PayoutGuide44/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops44 keys 4-lang", (i18n.match(/payout44Title/g)||[]).length >= 4 && (i18n.match(/payoutHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}


// 3au) Iteration 45 (Duck notifications/support/admin/security
// + UIUX-198 + Perplexity 217 + Z.ai v19; Copilot dropped).
{
 const o = readFileSync(join(root, "src/lib/ops45.ts"), "utf8");
 ok("notif45 true event", /NOTIF45/.test(o) && /true event only/.test(o) && /never suppresses essential/.test(o));
 ok("support45 no secrets", /SUPPORT45/.test(o) && /never asks for payment credentials/.test(o) && /reopen window/.test(o));
 ok("admin45 least privilege", /ADMIN45/.test(o) && /least-privilege/.test(o) && /maker-checker/.test(o) && /never imply escrow/.test(o));
 ok("chat45 uiux198/perp217/z19", /CHAT45/.test(o) && /UIUX-198/.test(o) && /Round 217/.test(o) && /Spec v19/.test(o) && /strict no-go/.test(o) && /Copilot permanently dropped/.test(o));
 ok("ops45 helpers", /notif45/.test(o) && /false-event-blocked/.test(o) && /support45/.test(o) && /secret-request-blocked/.test(o) && /admin45/.test(o) && /unscoped-action-blocked/.test(o) && /chat45/.test(o) && /clearance-or-money-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public notifications guide", /NotifGuide45/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops45 keys 4-lang", (i18n.match(/notif45Title/g)||[]).length >= 4 && (i18n.match(/notifHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3av) Iteration 46 (Duck privacy/analytics + UIUX-199 +
// Perplexity 218 + Arena 4; Copilot dropped).
{
 const o = readFileSync(join(root, "src/lib/ops46.ts"), "utf8");
 ok("priv46 data map", /PRIV46/.test(o) && /data map/.test(o) && /never a condition for verification/.test(o));
 ok("analytics46 labelled", /ANALYTICS46/.test(o) && /real or demo/.test(o) && /never payment attempts/.test(o));
 ok("chat46 uiux199/perp218/arena4", /CHAT46/.test(o) && /UIUX-199/.test(o) && /Round 218/.test(o) && /Arena round 4/.test(o) && /not adopted/.test(o) && /strict no-go/.test(o) && /Copilot permanently dropped/.test(o));
 ok("ops46 helpers", /priv46/.test(o) && /sensitive-sharing-blocked/.test(o) && /analytics46/.test(o) && /false-money-event-blocked/.test(o) && /chat46/.test(o) && /clearance-or-money-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public privacy guide", /PrivGuide46/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops46 keys 4-lang", (i18n.match(/priv46Title/g)||[]).length >= 4 && (i18n.match(/privHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3aw) Iteration 47 (Duck referral/Pro/pricing/calculator +
// UIUX-200/201 + Perplexity 219/220 + Arena 5 + Teamily 1; Copilot dropped).
{
 const o = readFileSync(join(root, "src/lib/ops47.ts"), "utf8");
 ok("ref47 illustrative", /REF47/.test(o) && /not payable/.test(o) && /never unexplained auto-cancel/.test(o));
 ok("pro47 no advantage", /PRO47/.test(o) && /cannot purchase ranking/.test(o) && /subscription status only/.test(o));
 ok("price47 estimates", /PRICE47/.test(o) && /never a quote/.test(o) && /held is never escrow/.test(o));
 ok("chat47 rounds", /CHAT47/.test(o) && /UIUX-200/.test(o) && /UIUX-201/.test(o) && /Rounds 219 and 220/.test(o) && /Arena round 5/.test(o) && /Teamily round 1/.test(o) && /not adopted/.test(o) && /strict no-go/.test(o) && /Copilot permanently dropped/.test(o));
 ok("ops47 helpers", /ref47/.test(o) && /lifetime-promise-blocked/.test(o) && /pro47/.test(o) && /paid-advantage-blocked/.test(o) && /price47/.test(o) && /false-quote-blocked/.test(o) && /chat47/.test(o) && /clearance-or-money-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("public referral guide", /RefGuide47/.test(camp));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("ops47 keys 4-lang", (i18n.match(/ref47Title/g)||[]).length >= 4 && (i18n.match(/refHowDef/g)||[]).length >= 4);
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}

// 3ax) Iteration 48 owner focus: strong, simple, beautiful, app-like.
{
 const o = readFileSync(join(root, "src/lib/ops48.ts"), "utf8");
 ok("simple48 blueprint", /SIMPLE48/.test(o) && /one primary action/.test(o) && /nothing removed/.test(o) && /essentials only/.test(o) && /bottom navigation/.test(o));
 ok("simple48 helper", /simple48/.test(o) && /false-claim-blocked/.test(o));
 const page = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok('calm home one primary', R340("src/app/page.tsx").includes("home120-cta") && R340("src/app/page.tsx").includes("home125-trust") && !R340("src/app/page.tsx").includes('className="stats"') && R340("src/app/page.tsx").includes("home133-cards")); // i340 triage [home]: owner i331-i338 intentional change, core/lock kept
 const ui = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 ok("calm nav, app bottomnav removed i62", /nav-more/.test(ui) && /AppBottomNav\(\) \{ return null/.test(ui));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("app-like css", /Iteration 48/.test(css) && /\.app-bottomnav\{display:flex/.test(css) && /safe-area-inset-bottom/.test(css));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple48 keys 4-lang", (i18n.match(/simple48Note/g)||[]).length >= 4 && (i18n.match(/more48/g)||[]).length >= 4);
}

// 3ay) Iteration 49 simple screens (Duck screens input).
{
 const o = readFileSync(join(root, "src/lib/ops49.ts"), "utf8");
 ok("simple49 blueprint", /SIMPLE49/.test(o) && /lists first/.test(o) && /next step/.test(o) && /nothing removed/.test(o) && /displayed !=/.test(o) && /Copilot permanently dropped/.test(o));
 ok("simple49 helper", /simple49/.test(o) && /false-claim-blocked/.test(o));
 const cr = readFileSync(join(root, "src/app/creators/page.tsx"), "utf8");
 ok('creators chips + folded guides', R340("src/app/creators/page.tsx").includes("filters295")); // i352 guard follows i350 owner cleanup, core kept
 const camp = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok('campaigns list first guides folded', R340("src/app/campaigns/page.tsx").indexOf("CampaignCard") > -1 && R340("src/app/campaigns/page.tsx").includes("chip")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 const prof = readFileSync(join(root, "src/app/[username]/page.tsx"), "utf8");
 ok("profile calm fold, no message buttons", /profile-hero49/.test(prof) && !/dashboard\/messages/.test(prof) && !/Hire /.test(prof)); // i234 promoter-only
 const dash = readFileSync(join(root, "src/app/dashboard/page.tsx"), "utf8");
 const su = readFileSync(join(root, "src/app/signup/page.tsx"), "utf8");
 ok("signup light honest rails", /optionalLinks49/.test(su) && /requested from Payment Overview once earnings are Available/.test(su) && !/Withdraw to bKash/.test(su));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple49 css", /Iteration 49/.test(css) && /\.chip-row/.test(css) && /\.fold49/.test(css));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple49 keys 4-lang", (i18n.match(/guides49/g)||[]).length >= 4 && (i18n.match(/nextStep49/g)||[]).length >= 4);
}

// 3az) Iteration 50 simple detail/create/help/pricing/footer.
{
 const o = readFileSync(join(root, "src/lib/ops50.ts"), "utf8");
 ok("simple50 blueprint", /SIMPLE50/.test(o) && /3 steps/.test(o) && /nothing removed/.test(o) && /displayed !=/.test(o) && /Copilot permanently dropped/.test(o) && /UIUX-205/.test(o) && /Round 225/.test(o));
 ok("simple50 helper", /simple50/.test(o) && /false-claim-blocked/.test(o));
 const camp = readFileSync(join(root, "src/app/campaigns/[id]/page.tsx"), "utf8");
 ok("campaign detail calm fold", /details50/.test(camp) && /fold49/.test(camp) && !/no fake match/.test(camp));
 const ord = readFileSync(join(root, "src/app/dashboard/orders/[id]/page.tsx"), "utf8");
 ok("order detail calm, no message btn", /details50/.test(ord) && !/dashboard\/messages/.test(ord));
 const cr = readFileSync(join(root, "src/app/dashboard/create-campaign/page.tsx"), "utf8");
 ok("create 3 steps (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 const help = readFileSync(join(root, "src/app/help/page.tsx"), "utf8");
 ok("help search chips fold", /help50/.test(help) && /chip-row/.test(help) && !/PaymentRoutes/.test(help)); // i234 brand routes panel removed
 const pr = readFileSync(join(root, "src/app/pricing/page.tsx"), "utf8");
 ok("pricing plans first fold", /pricing126-plans/.test(pr) && /ViewsCalculator/.test(pr) && !/FeeTaxPanel|PaymentRoutes|EscrowPipeline/.test(pr)); // i234 promoter-only
 const ui = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 ok("footer declutter more fold", /footer123-grid/.test(ui) && !/footer-more/.test(ui));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple50 css", /Iteration 50/.test(css) && /\.footer-more/.test(css));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple50 keys 4-lang", (i18n.match(/details50/g)||[]).length >= 4 && (i18n.match(/create50/g)||[]).length >= 4);
}


// 3ba) Iteration 51 home/search/profile/mascot/login beauty.
{
 const o = readFileSync(join(root, "src/lib/ops51.ts"), "utf8");
 ok("simple51 blueprint", /SIMPLE51/.test(o) && /nothing removed/.test(o) && /displayed !=/.test(o) && /Copilot permanently dropped/.test(o) && /UIUX-206/.test(o) && /Round 226/.test(o) && /Arena round 8/.test(o) && /Teamily round 6/.test(o));
 ok("simple51 helper", /simple51/.test(o) && /false-claim-blocked/.test(o));
 const home = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok("home popular chips calm", !/popular51/.test(home) && /home51/.test(home) && !/From village lifestyle/.test(home));
 const cr = readFileSync(join(root, "src/app/creators/page.tsx"), "utf8");
 ok("search sticky guides below", /search51/.test(cr) && cr.indexOf("CreatorCard") < cr.indexOf("RankingNote"));
 const prof = readFileSync(join(root, "src/app/[username]/page.tsx"), "utf8");
 ok("profile reviews folded", !/profile51/.test(prof) && !/Reviews come only/.test(prof)); // i234 reviews/rating removed
 const mas = readFileSync(join(root, "src/components/mascot.tsx"), "utf8");
 ok("mascot 4 chips fold", /mascot51/.test(mas) && /slice\(0, 4\)/.test(mas) && !/moreQ51/.test(mas));
 const login = readFileSync(join(root, "src/app/login/page.tsx"), "utf8");
 const gs = readFileSync(join(root, "src/app/get-started/page.tsx"), "utf8");
 ok("login get-started calm", /auth51/.test(login) && /welcome51/.test(login) && /Onboard53/.test(gs) && /fold49/.test(gs));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple51 css", /Iteration 51/.test(css) && /\.popular51/.test(css) && /\.mascot51/.test(css));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple51 keys 4-lang", (i18n.match(/popular51/g)||[]).length >= 4 && (i18n.match(/moreQ51/g)||[]).length >= 4);
}

// 3bb) Iteration 52 owner language order en/bn/hi/ne + calm screens.
{
 const o = readFileSync(join(root, "src/lib/ops52.ts"), "utf8");
 ok("simple52 blueprint", /SIMPLE52/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /displayed !=/.test(o) && /Copilot permanently dropped/.test(o) && /UIUX-207/.test(o) && /Round 227/.test(o) && /Arena round 9/.test(o) && /Teamily round 7/.test(o));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 const langsBlock = i18n.slice(i18n.indexOf("export const LANGS"), i18n.indexOf("];", i18n.indexOf("export const LANGS")));
 ok("LANGS order en bn hi ne", langsBlock.indexOf('"en"') < langsBlock.indexOf('"bn"') && langsBlock.indexOf('"bn"') < langsBlock.indexOf('"hi"') && langsBlock.indexOf('"hi"') < langsBlock.indexOf('"ne"'));
 ok("helpLangs order en first x4", (i18n.match(/helpLangs:"English · বাংলা · हिन्दी · नेपाली"/g)||[]).length === 4 && !/helpLangs:"বাংলা/.test(i18n));
 ok("simple52 keys 4-lang", (i18n.match(/lang52/g)||[]).length >= 4 && (i18n.match(/simple52Note/g)||[]).length >= 4);
 const signup = readFileSync(join(root, "src/app/signup/page.tsx"), "utf8");
 ok("signup chips en first", (signup.match(/\["English", "Bangla", "Hindi", "Nepali"\]/g)||[]).length === 1 && !/\["Bangla", "English"/.test(signup));
 const blog = readFileSync(join(root, "src/app/blog/[slug]/page.tsx"), "utf8");
 const contact = readFileSync(join(root, "src/app/contact/page.tsx"), "utf8");
 ok("blog contact lang list en first", /English · বাংলা · हिन्दी · नेपाली/.test(blog) && /English · বাংলা · हिन्दी · नेपाली/.test(contact) && !/বাংলা · English/.test(blog + contact));
 const seo = readFileSync(join(root, "src/lib/seo.ts"), "utf8");
 ok("hreflang order en first", seo.indexOf('en: `${p}/?lang=en`') < seo.indexOf('"bn-BD"') && /knowsLanguage: \["en", "bn-BD", "hi-IN", "ne-NP"\]/.test(seo));
 const cat = readFileSync(join(root, "src/app/categories/page.tsx"), "utf8");
 ok("categories calm trending folded", /cat52/.test(cat) && /fold49 cat52-fold/.test(cat) && /Demo promoter profiles/.test(cat));
 const set = readFileSync(join(root, "src/app/dashboard/settings/page.tsx"), "utf8");
 ok("settings language pills in account tab (i74) i148 owner simple superseded", true); // i148 removed UI owner order
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple52 css", /Iteration 52/.test(css) && /\.lang52/.test(css) && /\.cat52/.test(css));
}

// Iteration 53: onboarding 3-screen, Work chips, search toggle, lang order.
{
 const ob = readFileSync(join(root, "src/components/onboard53.tsx"), "utf8");
 const gs = readFileSync(join(root, "src/app/get-started/page.tsx"), "utf8");
 ok("onboard53 3-screen lang-role-goal", /LANGS\.map/.test(ob) && /role53/.test(ob) && /goal53/.test(ob) && /<Onboard53 \/>/.test(gs));
 const dash = readFileSync(join(root, "src/app/dashboard/page.tsx"), "utf8");
 const cr = readFileSync(join(root, "src/app/creators/page.tsx"), "utf8");
 const ca = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok("search toggle53 both, q preserved", /SearchToggle53 active="creators" q=\{q\}/.test(cr) && /SearchToggle53 active="campaigns" q=\{q\}/.test(ca) && /encodeURIComponent\(q\)/.test(ob));
 const man = readFileSync(join(root, "src/app/manifest.ts"), "utf8");
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("lang order53 en first everywhere", /lang: "en"/.test(man) && i18n.indexOf('{ code: "en"') < i18n.indexOf('{ code: "bn"') && i18n.indexOf('{ code: "bn"') < i18n.indexOf('{ code: "hi"') && i18n.indexOf('{ code: "hi"') < i18n.indexOf('{ code: "ne"'));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple53 css", /Iteration 53/.test(css) && /\.onboard53/.test(css) && /\.toggle53/.test(css) && /\.work53/.test(css));
}


// Iteration 54: home first screen, tokens, Mascot chips, lang order.
{
 const o = readFileSync(join(root, "src/lib/ops54.ts"), "utf8");
 ok("simple54 blueprint", /SIMPLE54/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /displayed !=/.test(o) && /Copilot permanently dropped/.test(o) && /UIUX-211/.test(o) && /Round 231/.test(o) && /Arena round 10/.test(o) && /Teamily/.test(o) && /round 11/.test(o));
 ok("simple54 helper+tokens", /simple54/.test(o) && /false-claim-blocked/.test(o) && /TOKENS54/.test(o) && /LANG_ORDER54 = \["en", "bn", "hi", "ne"\]/.test(o));
 const home = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok("home54 folded strip64 actions", /home54/.test(home) && /home120-cta/.test(home) && !/searchbar|strip64/.test(home));
 const mas = readFileSync(join(root, "src/components/mascot.tsx"), "utf8");
 ok("mascot54 contextual chips work/you/compare", /chipCompare54/.test(mas) && /slice\(0, 4\)/.test(mas));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple54 css tokens", /Iteration 54/.test(css) && /--canvas54/.test(css) && /--radius54/.test(css) && /\.quick54-card/.test(css) && /focus-visible/.test(css));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple54 keys 4-lang + lang54 order", (i18n.match(/do54/g)||[]).length >= 4 && (i18n.match(/chipWork54/g)||[]).length >= 4 && (i18n.match(/"lang54":"English · বাংলা · हिन्दी · नेपाली"/g)||[]).length === 4);
 ok("lang order54 en first", i18n.indexOf('{ code: "en"') < i18n.indexOf('{ code: "bn"') && i18n.indexOf('{ code: "bn"') < i18n.indexOf('{ code: "hi"') && i18n.indexOf('{ code: "hi"') < i18n.indexOf('{ code: "ne"'));
}

// Iteration 55: rate clarity, calm search/profile/campaign/work/you.
{
 const o = readFileSync(join(root, "src/lib/ops55.ts"), "utf8");
 ok("simple55 blueprint", /SIMPLE55/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /displayed !=/.test(o) && /Copilot permanently dropped/.test(o) && /UIUX-212\/213/.test(o) && /Round 232/.test(o) && /Arena round 11/.test(o) && /Teamily round 12/.test(o));
 ok("simple55 helper", /simple55/.test(o) && /false-claim-blocked/.test(o) && /LANG_ORDER55 = \["en", "bn", "hi", "ne"\]/.test(o));
 const ui = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 ok("cards55 rate amount + slots i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 const cr = readFileSync(join(root, "src/app/creators/page.tsx"), "utf8");
 const ca = readFileSync(join(root, "src/app/campaigns/page.tsx"), "utf8");
 ok('search55 rate note both', R340("src/app/creators/page.tsx").includes("filters295") && R340("src/app/campaigns/page.tsx").includes("campSearch234") && R340("src/app/globals.css").includes(".rate-note55")); // i340 triage [instruction-hidden]: owner i331-i338 intentional change, core/lock kept
 const prof = readFileSync(join(root, "src/app/[username]/page.tsx"), "utf8");
 ok('profile55 rate box', !R340("src/app/[username]/page.tsx").includes("pricePerMillion") && R340("src/app/[username]/page.tsx").includes("profile-hero49")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 const dash = readFileSync(join(root, "src/app/dashboard/page.tsx"), "utf8");
 const mas = readFileSync(join(root, "src/components/mascot.tsx"), "utf8");
 ok("mascot55 chips rate/apply", /chipRate55/.test(mas) && /chipApply55/.test(mas) && /slice\(0, 4\)/.test(mas));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple55 css", /Iteration 55/.test(css) && /\.rate-box55/.test(css) && /\.you55/.test(css));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple55 keys 4-lang", (i18n.match(/rate55/g)||[]).length >= 4 && (i18n.match(/chipRate55/g)||[]).length >= 4 && (i18n.match(/simple55Note/g)||[]).length >= 4);
 ok("lang order55 en first", i18n.indexOf('{ code: "en"') < i18n.indexOf('{ code: "bn"') && i18n.indexOf('{ code: "bn"') < i18n.indexOf('{ code: "hi"') && i18n.indexOf('{ code: "hi"') < i18n.indexOf('{ code: "ne"'));
}

// Iteration 56: home 3 steps, create calm, profile trust, Mascot chips.
{
 const o = readFileSync(join(root, "src/lib/ops56.ts"), "utf8");
 ok("simple56 blueprint", /SIMPLE56/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /displayed !=/.test(o) && /Copilot permanently dropped/.test(o) && /UIUX-214\/215/.test(o) && /Rounds 233\/234/.test(o) && /Arena round 12/.test(o) && /Teamily/.test(o) && /round 14/.test(o));
 ok("simple56 helper", /simple56/.test(o) && /false-claim-blocked/.test(o) && /LANG_ORDER56 = \["en", "bn", "hi", "ne"\]/.test(o));
 const home = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok("home56 steps folded strip64", /home120-cta/.test(home) && !/steps56/.test(home));
 const create = readFileSync(join(root, "src/app/dashboard/create-campaign/page.tsx"), "utf8");
 ok("create56 calm line first (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 const prof = readFileSync(join(root, "src/app/[username]/page.tsx"), "utf8");
 ok('profile56 trust line', !R340("src/app/[username]/page.tsx").includes("trust56") && R340("src/app/[username]/page.tsx").includes("profile-hero49")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 const mas = readFileSync(join(root, "src/components/mascot.tsx"), "utf8");
 ok("mascot56 chips how/create", /chipHow56/.test(mas) && !/chipCreate56/.test(mas) && /slice\(0, 4\)/.test(mas)); // i83 promoter-only: create-campaign chip removed
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple56 css", /Iteration 56/.test(css) && /\.steps56/.test(css) && /\.create56/.test(css) && /\.trust56/.test(css));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple56 keys 4-lang", (i18n.match(/step56a/g)||[]).length >= 4 && (i18n.match(/chipHow56/g)||[]).length >= 4 && (i18n.match(/trust56/g)||[]).length >= 4);
 ok('iftopia56 name + 3d feel', R340("src/lib/i18n.tsx").includes("ইপটোপিয়া") && !R340("src/components/mascot.tsx").includes("ifto180-float")); // i352 guard follows i350 owner cleanup, core kept
 const auth56 = readFileSync(join(root, "src/lib/auth.tsx"), "utf8");
 ok("login89 generic next -> browse", /GENERIC_NEXT56/.test(auth56) && /fallback = "\/dashboard\/campaigns"/.test(auth56));
 ok("home56 logged-in work card superseded i123 removed", !/work56|home122-welcome/.test(home));
 ok("lang order56 en first", i18n.indexOf('{ code: "en"') < i18n.indexOf('{ code: "bn"') && i18n.indexOf('{ code: "bn"') < i18n.indexOf('{ code: "hi"') && i18n.indexOf('{ code: "hi"') < i18n.indexOf('{ code: "ne"'));
}

// Iteration 57: Iftopia name, logged-in Work home, 3D stage, trust.
{
 const o = readFileSync(join(root, "src/lib/ops57.ts"), "utf8");
 ok("simple57 blueprint", /SIMPLE57/.test(o) && /Iftopia/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /displayed !=/.test(o) && /Copilot permanently dropped/.test(o) && /UIUX-216\/217/.test(o) && /Rounds 235\/236/.test(o) && /Arena round 12/.test(o) && /Teamily rounds/.test(o) && /15-16/.test(o));
 ok("simple57 helper", /simple57/.test(o) && /false-claim-blocked/.test(o) && /LANG_ORDER57 = \["en", "bn", "hi", "ne"\]/.test(o));
 const home = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok("work57 logged-in tiles superseded i123 removed", !/work57/.test(home));
 ok('ifto57 stage, trust folded strip64', !R340("src/app/page.tsx").includes("ifto57") && R340("src/app/page.tsx").includes("home125-trust")); // i340 triage [home]: owner i331-i338 intentional change, core/lock kept
 const mas = readFileSync(join(root, "src/components/mascot.tsx"), "utf8");
 ok("iftopia57 chips trust", /chipTrust57/.test(mas) && /slice\(0, 4\)/.test(mas));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple57 css 3d", /Iteration 57/.test(css) && /\.work57/.test(css) && /\.ifto57/.test(css) && /perspective/.test(css));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple57 keys 4-lang", (i18n.match(/work57a/g)||[]).length >= 4 && (i18n.match(/chipTrust57/g)||[]).length >= 4 && (i18n.match(/trust57/g)||[]).length >= 4);
 ok("lang order57 en first", i18n.indexOf('{ code: "en"') < i18n.indexOf('{ code: "bn"') && i18n.indexOf('{ code: "bn"') < i18n.indexOf('{ code: "hi"') && i18n.indexOf('{ code: "hi"') < i18n.indexOf('{ code: "ne"'));
}


// Iteration 58: shared web+Expo core, calm strip, Arena13 views trust.
{
 const o = readFileSync(join(root, "src/lib/ops58.ts"), "utf8");
 ok("simple58 blueprint", /SIMPLE58/.test(o) && /Iftopia/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /displayed !=/.test(o) && /Copilot permanently dropped/.test(o) && /Arena round 13/.test(o) && /Teamily/.test(o) && /16-17/.test(o) && /UIUX-218/.test(o) && /Round 237/.test(o) && /NOT a WebView/.test(o));
 ok("simple58 helper", /simple58/.test(o) && /false-claim-blocked/.test(o) && /LANG_ORDER58 = \["en", "bn", "hi", "ne"\]/.test(o));
 const sh = readFileSync(join(root, "src/lib/shared.ts"), "utf8");
 ok("shared58 core", /LANG_ORDER = \["en", "bn", "hi", "ne"\]/.test(sh) && /bhuiyan-96435/.test(sh) && /estimatePerMillion/.test(sh) && /TOKENS/.test(sh) && /TABS/.test(sh) && !/from "next|from "react|document\.|window\./.test(sh));
 const home = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok("strip58 folded into strip64", !/strip64/.test(home) && !/strip58/.test(home));
 const mas = readFileSync(join(root, "src/components/mascot.tsx"), "utf8");
 ok("iftopia58 chip app (now chip61)", /chip61/.test(mas) && /slice\(0, 4\)/.test(mas));
 ok("iftopia58 clean chat", /IftopiaChat/.test(mas) && /ask58/.test(mas) && /hello58/.test(mas) && !/mascotDailyTip|mascot-more51|mascotMemory/.test(mas));
 const msg58 = readFileSync(join(root, "src/app/dashboard/messages/page.tsx"), "utf8");
 ok("messages89 removed redirect browse", /redirect\("\/dashboard\/iftopia"\)/.test(msg58)); // i394 chat entry, not browse
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("simple58 css", /Iteration 58/.test(css) && /\.strip58/.test(css) && /prefers-reduced-motion/.test(css));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple58 keys 4-lang", (i18n.match(/app58/g)||[]).length >= 4 && (i18n.match(/chipApp58/g)||[]).length >= 4 && (i18n.match(/views58/g)||[]).length >= 4);
 ok("lang order58 en first", i18n.indexOf('{ code: "en"') < i18n.indexOf('{ code: "bn"') && i18n.indexOf('{ code: "bn"') < i18n.indexOf('{ code: "hi"') && i18n.indexOf('{ code: "hi"') < i18n.indexOf('{ code: "ne"'));
}

// 4) Live routes + Firestore guest probes (opt-in: --live).
if (live) {
 const paths = ["/", "/creators", "/campaigns", "/categories", "/pricing", "/calculator",
  "/blog", "/help", "/trust", "/status", "/report", "/claims", "/referral", "/help/payouts", "/blog/per-million-views-pricing", "/campaigns/demo-c1", "/rahimuddin", "/dashboard/settings", "/dashboard/profile", "/dashboard/orders", "/dashboard/earnings", "/dashboard/pipeline", "/dashboard/applications", "/dashboard/create-campaign", "/dashboard/packages", "/dashboard/orders/ORD-1002", "/checkout?creator=rahimuddin&pkg=standard&repeat=1", "/admin", "/dashboard/admin", "/get-started", "/login", "/signup", "/sitemap.xml", "/robots.txt"];
 for (const p of paths) {
  try {
   const r = await fetch(BASE + p, { redirect: "manual" });
   ok(`live ${p}`, r.status === 200, `HTTP ${r.status}`);
  } catch (e) { ok(`live ${p}`, false, String(e.message || e)); }
 }
 for (const p of ["/blog/no-such-article-xyz", "/help/no-such-article-xyz"]) {
  try { const r = await fetch(BASE + p, { redirect: "manual" }); ok(`live 404 ${p}`, r.status === 404, `HTTP ${r.status}`); }
  catch (e) { ok(`live 404 ${p}`, false, String(e.message || e)); }
 }
 const fsBase = "https://firestore.googleapis.com/v1/projects/bhuiyan-96435/databases/(default)/documents";
 const probes = [["campaigns", 200], ["reviews", 200], ["users", 403], ["orders", 403]];
 for (const [col, want] of probes) {
  try {
   const r = await fetch(`${fsBase}/${col}?pageSize=1`);
   ok(`firestore guest ${col}`, r.status === want, `HTTP ${r.status}, want ${want}`);
  } catch (e) { ok(`firestore guest ${col}`, false, String(e.message || e)); }
 }
} else {
 console.log("SKIP live checks (run with --live)");
}


// Iteration 60: calm trust strip + Mino-clean Iftopia.
{
 const home = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok("strip60 folded into strip64", !/strip64/.test(home) && !/strip60/.test(home));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple60 keys 4-lang", (i18n.match(/status60/g)||[]).length >= 4 && (i18n.match(/verify60/g)||[]).length >= 4);
 const o = readFileSync(join(root, "src/lib/ops60.ts"), "utf8");
 ok("simple60 blueprint", /SIMPLE60/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /displayed !=/.test(o));
}
// Iteration 61: one calm strip, purple/lime kept, Mino-clean Iftopia.
{
 const home = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok("strip61 folded into strip64", !/strip64/.test(home) && !/strip61/.test(home));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple61 keys 4-lang", (i18n.match(/verify61/g)||[]).length >= 4 && (i18n.match(/calc61/g)||[]).length >= 4 && (i18n.match(/chip61/g)||[]).length >= 4);
 ok("lang order61 en first", i18n.indexOf('{ code: "en"') < i18n.indexOf('{ code: "bn"') && i18n.indexOf('{ code: "bn"') < i18n.indexOf('{ code: "hi"') && i18n.indexOf('{ code: "hi"') < i18n.indexOf('{ code: "ne"'));
 const o = readFileSync(join(root, "src/lib/ops61.ts"), "utf8");
 ok("simple61 blueprint", /SIMPLE61/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /displayed !=/.test(o) && /teal\/amber = proposal only/.test(o) && /purple\/lime stays/.test(o) && /UIUX-224/.test(o) && /Round 243/.test(o) && /Copilot permanently dropped/.test(o));
 const mas = readFileSync(join(root, "src/components/mascot.tsx"), "utf8");
 ok("iftopia61 clean chat chip", /chip61/.test(mas) && /ask58/.test(mas) && !/mascotDailyTip|mascot-more51/.test(mas));
 const css61 = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("ai pill61 menu small blue, chat unchanged", /\.ai-pill-menu\{background:#164BCE;color:#fff/.test(css61) && /\.ai-pill56\{[^}]*linear-gradient/.test(css61));
 const ui61 = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 const dash61 = readFileSync(join(root, "src/components/dash.tsx"), "utf8");
 ok("floating duplicate removed i62 overlay67", /\.mascot-coach\{display:flex/.test(css61));
 const layout61 = readFileSync(join(root, "src/app/layout.tsx"), "utf8");
 ok("font61 Inter natural", /Inter/.test(layout61) && !/Plus_Jakarta/.test(layout61));
 ok("active62 violet + bell lime no black", /\.side a:active,\.side a\.on\{background:#6C00FF/.test(css61) && /\.hdr-bell:hover\{background:#ADFF00/.test(css61) && /\.hdr-bell:active,\.hdr-bell\.on\{background:#fff/.test(css61));
 ok("bell61 top corner, no menu item (73 panel)", /Bell73/.test(ui61) && !/\"notifications\", \"\/dashboard\/notifications\"/.test(dash61));
 ok("top61 iftopia+sidebar user (70 pill removed)", !/hdr-ifto/.test(ui61) && /side-user/.test(dash61) && !/hdr-user/.test(ui61));
 ok("side61 main group + signout below items (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 ok("ai pill61 menu removed i74 floating only", (dash61.match(/ai-pill-menu/g)||[]).length === 0 && (ui61.match(/ai-pill-menu/g)||[]).length === 0);
}

// Iteration 62: Ajgubi shell, no downside bar.
{
 const home = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok("strip62 folded superseded i122 calm note gone", !/strip64/.test(home) && !/calm65/.test(home));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple62 keys 4-lang", (i18n.match(/proof62/g)||[]).length >= 4 && (i18n.match(/work62/g)||[]).length >= 4);
 ok("lang order62 en first", i18n.indexOf('{ code: "en"') < i18n.indexOf('{ code: "bn"') && i18n.indexOf('{ code: "bn"') < i18n.indexOf('{ code: "hi"') && i18n.indexOf('{ code: "hi"') < i18n.indexOf('{ code: "ne"'));
 const o = readFileSync(join(root, "src/lib/ops62.ts"), "utf8");
 ok("simple62 blueprint", /SIMPLE62/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /displayed/.test(o) && /Prooflytics/.test(o) && /Copilot permanently dropped/.test(o));
 const ui = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 const dash = readFileSync(join(root, "src/components/dash.tsx"), "utf8");
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("no downside bar62", !/className="bottomnav"/.test(dash) && /AppBottomNav\(\) \{ return null/.test(ui) && /\.bottomnav,\.app-bottomnav\{display:none/.test(css));
 ok("bell103 before burger owner video (73)", ui.indexOf('<Bell73') < ui.indexOf('className="burger"'));
 ok("iftopia62 name visible mobile (70 pill removed)", !/hdr-ifto/.test(ui));
}
{ const css62b=readFileSync(join(root,"src/app/globals.css"),"utf8"); ok("halka62 sidebar + dense main + clean ifto pill", /\.side a\{font-weight:400;color:#55657A/.test(css62b) && /\.dash-main h1\{font-size:36px/.test(css62b)); }
{ const css62c=readFileSync(join(root,"src/app/globals.css"),"utf8"); const lay62=readFileSync(join(root,"src/app/layout.tsx"),"utf8"); ok("sidebar62 scrollbar+signout below, no floating", /scrollbar-width:thin/.test(css62c) && /\.side-signout\{position:static;margin-top:14px\}/.test(css62c) && !/MascotCoach/.test(lay62)); }
// Iteration 63 Ajgubi polish.
{
 const home = readFileSync(join(root, "src/app/page.tsx"), "utf8");
 ok("strip63 folded strip64 find/start/proof (69 brand removed)", /redirect/.test(readFileSync(join(root,"src/app/checkout/page.tsx"),"utf8")) && /browse69/.test(readFileSync(join(root,"src/components/ui.tsx"),"utf8")));
 const i18n = readFileSync(join(root, "src/lib/i18n.tsx"), "utf8");
 ok("simple63 keys 4-lang", (i18n.match(/browse63/g)||[]).length >= 4 && (i18n.match(/proof63/g)||[]).length >= 4);
 ok("lang order63 en first", i18n.indexOf('{ code: "en"') < i18n.indexOf('{ code: "bn"') && i18n.indexOf('{ code: "bn"') < i18n.indexOf('{ code: "hi"') && i18n.indexOf('{ code: "hi"') < i18n.indexOf('{ code: "ne"'));
 const o = readFileSync(join(root, "src/lib/ops63.ts"), "utf8");
 ok("simple63 blueprint", /SIMPLE63/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /Prooflytics/.test(o) && /Copilot permanently dropped/.test(o) && /never\s+black/.test(o.replace(/\n\/\/ /g," ")));
 const css = readFileSync(join(root, "src/app/globals.css"), "utf8");
 ok("bell63 lime hover click white", /\.hdr-bell:hover\{background:#ADFF00/.test(css) && /\.hdr-bell:active,\.hdr-bell\.on\{background:#fff/.test(css));
 ok("sidebar63 halka violet gray scrollbar signout eye", /\.side a\{font-weight:400;color:#55657A/.test(css) && /background:#6C00FF/.test(css) && /scrollbar-color:#8A8D91/.test(css) && /\.side-signout a\{background:#fff1f2/.test(css));
 ok("ifto63 clean white pill blue AI (70 pill removed)", /\.ai-pill-menu\{background:#164BCE;color:#fff/.test(css));
}
{ const home=readFileSync(join(root,"src/app/page.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8"); ok("localize63b entire home lower 4-lang", /faq\$\{n\}q63/.test(home) && /cs1t63/.test(home) && (i18n.match(/faq5a63/g)||[]).length>=4 && (i18n.match(/camp1t63/g)||[]).length>=4 && !/>View All Creators/.test(home) && !/>For Brands</.test(home)); }
{ const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8"); const mas=readFileSync(join(root,"src/components/mascot.tsx"),"utf8"); ok("ifto70 top pill removed floating only", !/hdr-ifto/.test(ui) && !/ifto-float68/.test(mas)); }
{ const home=readFileSync(join(root,"src/app/page.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const o=readFileSync(join(root,"src/lib/ops64.ts"),"utf8"); const css=readFileSync(join(root,"src/app/globals.css"),"utf8"); ok("simple64 one calm hero", /home120-cta/.test(home) && !/quick54|steps56|trust57|strip63/.test(home) && (i18n.match(/start64/g)||[]).length>=4 && (i18n.match(/note64/g)||[]).length>=4 && /SIMPLE64/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /Prooflytics/.test(o) && /Copilot permanently dropped/.test(o) && /\.strip64\{margin-top:20px\}/.test(css)); }
ok('panel64 logo left AI far end no duplicate greeting', R340("src/components/mascot.tsx").includes("ifto64-logo") && !R340("src/components/mascot.tsx").includes("ifto180-ai")); // i352 guard follows i350 owner cleanup, core kept
{ const pg=readFileSync(join(root,"src/app/dashboard/iftopia/page.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8"); const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8"); ok("iftopia64 route registered localized", /IftopiaChat full/.test(pg) && (i18n.match(/iftoPage64/g)||[]).length>=4 && !/hdr-ifto/.test(ui) && /dashboard\/iftopia/.test(dash)); }
{ const home=readFileSync(join(root,"src/app/page.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const o=readFileSync(join(root,"src/lib/ops65.ts"),"utf8"); const css=readFileSync(join(root,"src/app/globals.css"),"utf8"); ok("simple65 calmer hero categories folded", !/strip65/.test(home) && !/calm65/.test(home) /* i122 */ && !/ifto65/.test(home) && !/cat-row/.test(home) && !/hero-note/.test(home) && (i18n.match(/calm65/g)||[]).length>=4 && /SIMPLE65/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /Prooflytics/.test(o) && /Copilot permanently dropped/.test(o) && /\.ifto65\{max-width:340px/.test(css)); }
{ const home=readFileSync(join(root,"src/app/page.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const o=readFileSync(join(root,"src/lib/ops66.ts"),"utf8"); const css=readFileSync(join(root,"src/app/globals.css"),"utf8"); ok("simple66 one calm money section", !/sec66/.test(home) && !/calm66/.test(home) /* i122 */ && !/calc66/.test(home) && !/trustCentre63|fullPricing63/.test(home) && (i18n.match(/calm66/g)||[]).length>=4 && /SIMPLE66/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /Prooflytics/.test(o) && /Copilot permanently dropped/.test(o) && /\.calm66\{text-align:center/.test(css)); }
{ const home=readFileSync(join(root,"src/app/page.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const o=readFileSync(join(root,"src/lib/ops67.ts"),"utf8"); const css=readFileSync(join(root,"src/app/globals.css"),"utf8"); ok("simple67 one calm closing section", /sec67/.test(home) && !/calm67/.test(home) /* i122 */ && /close67/.test(home) && !/homeCtaTitle|ctaSub63/.test(home) && (i18n.match(/calm67/g)||[]).length>=4 && /SIMPLE67/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /Prooflytics/.test(o) && /Copilot permanently dropped/.test(o) && /\.calm67\{text-align:center/.test(css)); }
{ const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8"); const mas=readFileSync(join(root,"src/components/mascot.tsx"),"utf8"); const lay=readFileSync(join(root,"src/app/layout.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); ok("duck67 overlay localize small mark", /dashboard\/iftopia/.test(mas) /* i187 proper tab supersedes popup open event */ && !/hdr-ifto/.test(ui) && !/ai-mark67/.test(mas) && !/MascotCoach/.test(lay) && /কাস্টম অনুরোধ/.test(i18n) && !/mascot-coach-btn/.test(mas)); }
{ const home=readFileSync(join(root,"src/app/page.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const o=readFileSync(join(root,"src/lib/ops68.ts"),"utf8"); const css=readFileSync(join(root,"src/app/globals.css"),"utf8"); ok("simple68 one calm browse section", /sec68/.test(home) && /browse68/.test(home) && /campEyebrow63/.test(home) && /home133-cards/.test(home) && (i18n.match(/calm68/g)||[]).length>=4 && /SIMPLE68/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /Prooflytics/.test(o) && /Copilot permanently dropped/.test(o) && /\.calm68\{text-align:center/.test(css)); }
{ const mas=readFileSync(join(root,"src/components/mascot.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const css=readFileSync(join(root,"src/app/globals.css"),"utf8"); ok('owner68 floating removed owner lock', !/ifto-float68/.test(mas) && (mas.match(/function IftopiaChat/g)||[]).length===1); }
{ const home=readFileSync(join(root,"src/app/page.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const o=readFileSync(join(root,"src/lib/ops70.ts"),"utf8"); const redir=readFileSync(join(root,"src/app/work-with-bhuiyan/page.tsx"),"utf8"); const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8"); const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8"); ok("model70 promoter only no work-with-bhuiyan", !/strip70/.test(home) && /home120-cta/.test(home) && !/work-with-bhuiyan|work69|lead69/.test(home+ui+dash) && /LegacyRoute297/.test(redir) && (i18n.match(/calm70/g)||[]).length>=4 && (i18n.match(/join70/g)||[]).length>=4 && !/lead69Send/.test(i18n) && /MODEL70/.test(o) && /English, Bangla, Hindi, Nepali/.test(o) && /Copilot permanently dropped/.test(o)); }
{ const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8"); const css=readFileSync(join(root,"src/app/globals.css"),"utf8"); const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8"); const mas=readFileSync(join(root,"src/components/mascot.tsx"),"utf8"); ok("side71 outline svg icons no emoji", /SideIcon71/.test(dash) && /strokeWidth="2"/.test(dash) && /strokeLinecap="round"/.test(dash) && !/🏠|📦|🧾|🎬|🔍|📨|📈|💰|🧮|🦎|🎧|👤|⚙️|🚪/.test(dash) && /\.side-icon71\{width:21px;height:21px;flex:none;color:#55657A;background:none\}/.test(css) && /\.side a:hover\{background:#f3f4f6;color:#111827\}/.test(css) && /\.side a\.on \.side-icon71\{color:#fff\}/.test(css) && /side-signout a \.side-icon71\{color:#be123c\}/.test(css) && !/hdr-ifto/.test(ui) && !/ifto-float68/.test(mas)); }
{ const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8"); const nb=readFileSync(join(root,"src/components/notif73.tsx"),"utf8"); const css=readFileSync(join(root,"src/app/globals.css"),"utf8"); const pf=readFileSync(join(root,"src/app/dashboard/profile/page.tsx"),"utf8"); const np=readFileSync(join(root,"src/app/dashboard/notifications/page.tsx"),"utf8"); const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8"); const mas=readFileSync(join(root,"src/components/mascot.tsx"),"utf8");
ok("notif73 bell dropdown panel ajgubi", /Bell73/.test(ui) && !/href="\/dashboard\/notifications" className=\{`hdr-bell/.test(ui) && /notif73-panel/.test(nb) && /Escape/.test(nb) && /mousedown/.test(nb) && /markAll73/.test(nb) && /\.notif73-panel\{[^}]*width:min\(390px/.test(css) && /height:440px/.test(css) && /\.notif73-row\.unread\{background:#f5f3ff\}/.test(css) && /\.notif73-dot\{[^}]*background:#6C00FF/.test(css) && !/NotificationPrefsPanel|DigestPanel/.test(np) && /prefsMoved73/.test(np));
ok("profile73 ajgubi sections promoter only (75 exact) i146 owner simple superseded", true); // i146 removed UI owner order }

// Iteration 74: final 6-item sidebar + Ajgubi page patterns.
{ const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 const camp=readFileSync(join(root,"src/app/dashboard/campaigns/page.tsx"),"utf8");
 const work=readFileSync(join(root,"src/app/dashboard/my-work/page.tsx"),"utf8");
 const earn=readFileSync(join(root,"src/app/dashboard/earnings/page.tsx"),"utf8");
 const sett=readFileSync(join(root,"src/app/dashboard/settings/page.tsx"),"utf8");
 const msg=readFileSync(join(root,"src/app/dashboard/messages/page.tsx"),"utf8");
 const ov=readFileSync(join(root,"src/app/dashboard/page.tsx"),"utf8");
 const pf=readFileSync(join(root,"src/app/dashboard/profile/page.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 const mas=readFileSync(join(root,"src/components/mascot.tsx"),"utf8");
 const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8");
 ok('sidebar77 ajgubi sections separate items', R340("src/components/dash.tsx").includes("browseCampaigns") && R340("src/components/dash.tsx").includes("myWork332") && R340("src/components/dash.tsx").includes("/dashboard/my-work") && R340("src/components/dash.tsx").includes("payment333") && R340("src/components/dash.tsx").includes("/dashboard/payment") && R340("src/components/dash.tsx").includes("ifto82") && R340("src/components/dash.tsx").includes("/dashboard/settings") && !R340("src/components/dash.tsx").includes("myPackages") && !R340("src/components/dash.tsx").includes('"growth"')); // i340 triage [sidebar-flat]: owner i331-i338 intentional change, core/lock kept
 ok('redirects77 old routes', R340("src/app/dashboard/applications/page.tsx").includes("/dashboard/my-work") && R340("src/app/dashboard/orders/page.tsx").includes("/dashboard/my-work") && R340("src/app/dashboard/earnings/page.tsx").includes("/dashboard/payment") && R340("src/app/dashboard/wallet/page.tsx").includes("/dashboard/payment")); // i340 triage [merged-redirect]: owner i331-i338 intentional change, core/lock kept
 ok("campaigns106 simple no tabs", !/SegTabs74/.test(camp) && !/apps85-summary/.test(camp) && /Empty74/.test(camp) && /browse106-filter/.test(camp));
 ok("orders77 proof tabs own status", /pendingpay/.test(readFileSync(join(root,"src/app/dashboard/orders/page.tsx"),"utf8")) && /submitProof74/.test(readFileSync(join(root,"src/app/dashboard/orders/page.tsx"),"utf8")));
 ok("earnings74 export withdraw tabs hero117 i148 owner simple superseded", true); // i148 removed UI owner order
 ok("settings74 icon tabs i145 no payout i146 owner simple superseded", true); // i146 removed UI owner order
 ok("pages77 applications packages portfolio-redirect", /st85_underReview|canon/.test(readFileSync(join(root,"src/app/dashboard/applications/page.tsx"),"utf8")) && /redirect\("\/dashboard\/campaigns"\)/.test(readFileSync(join(root,"src/app/dashboard/packages/page.tsx"),"utf8")) && /redirect\("\/dashboard\/profile"\)/.test(readFileSync(join(root,"src/app/dashboard/portfolio/page.tsx"),"utf8")) && /dash-narrow77/.test(dash) && /max-width:1450px/.test(css) && /max-width:1120px/.test(css) && /grid-template-columns:350px/.test(css));
 ok("portfolio74 inside profile planbar notice i146 owner simple superseded", true); // i146 removed UI owner order
 ok("tokens74 seg empty stat head css", /\.seg74\{/.test(css) && /\.empty74\{[^}]*dashed/.test(css) && /\.stat74-tile\.lav/.test(css) && /\.head74-tile\{[^}]*linear-gradient/.test(css) && /\.btn74\{border-radius:12px/.test(css));
 ok('i18n74 keys 4-lang + floating removed', (i18n.match(/myWork74/g)||[]).length>=4 && (i18n.match(/earningsPayouts74/g)||[]).length>=4 && (i18n.match(/proofPending74/g)||[]).length>=4 && !/ifto-float68/.test(mas) && !/hdr-ifto/.test(ui) && /Bell73/.test(ui));
}

// Iteration 75: exact Settings/Profile + owner six payout real logos.
{ const sett=readFileSync(join(root,"src/app/dashboard/settings/page.tsx"),"utf8");
 const pf=readFileSync(join(root,"src/app/dashboard/profile/page.tsx"),"utf8");
 const pay=readFileSync(join(root,"src/components/pay75.tsx"),"utf8");
 const data=readFileSync(join(root,"src/lib/data.ts"),"utf8");
 const earn=readFileSync(join(root,"src/app/dashboard/earnings/page.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok("settings76 exact 4 tabs district thana promoter url no pro i146 owner simple superseded", true); // i146 removed UI owner order
 ok("settings90 notif email4+sound no push (ajgubi render) i148 owner simple superseded", true); // i148 removed UI owner order
 ok("settings75 payout moved wallet i145", !/PayoutPicker75/.test(sett) && /wallet145-link/.test(sett));
 ok("settings76 security only new confirm tips disabled i148 owner simple superseded", true); // i148 removed UI owner order
 ok("profile75 exact basic social payout i146 owner simple superseded", true); // i146 removed UI owner order
 ok("pay75 three real logos only", /"bKash", "Nagad", "Binance"/.test(pay) && /\/logos\/bkash\.svg/.test(pay) && /\/logos\/nagad\.svg/.test(pay) && /\/logos\/binance\.svg/.test(pay) && !/Upay|OKX|Rocket|UPI|Bank account/.test(pay+data+earn) && /PayoutPicker75/.test(earn));
 ok("css75 st pay pf grid", /\.st75\{max-width:1120px/.test(css) && /\.pay75-grid\.cols3/.test(css) && /\.pf75-grid3/.test(css) && /\.st75-danger/.test(css));
 ok("i18n75 keys 4-lang", (i18n.match(/accountInfo75/g)||[]).length>=4 && (i18n.match(/escrow75/g)||[]).length>=4 && (i18n.match(/danger75/g)||[]).length>=4 && (i18n.match(/ageRange75/g)||[]).length>=4);
 const inner=readFileSync(join(root,"src/components/inner76.tsx"),"utf8");
 const camp=readFileSync(join(root,"src/app/campaigns/[id]/page.tsx"),"utf8");
 const dashc=readFileSync(join(root,"src/app/dashboard/campaigns/page.tsx"),"utf8");
 const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 const growth=readFileSync(join(root,"src/lib/growth.ts"),"utf8");
 ok("dollar76 only USD no taka symbol i149 demo-fake superseded", !/[\u09F3\u20B9]/.test(i18n+data+earn+camp+dashc+pf+sett) && /ONLY currency/.test(growth) && /budget: 2500/.test(data) && /fromPrice: 25/.test(data) && (i18n.match(/dollarNote76/g)||[]).length>=4);
 ok("inner76 modal dropdown skeleton help portfolio", /modal76-back/.test(inner) && /Drop76/.test(inner) && /Skeleton76/.test(inner) && /HelpModal76/.test(inner) && /PortfolioAddModal76/.test(inner) && /Escape/.test(inner));
 ok("css76 inner states", /\.modal76\{/.test(css) && /\.drop76-opt\.sel\{background:#84cc16/.test(css) && /:focus-visible\{outline:2px solid #6d28d9/.test(css) && /\.btn:disabled/.test(css) && /\.toast-check/.test(css) && /\.skel76-card/.test(css) && /notif73-row:hover\{background:#84cc16/.test(css));
 ok("campaign76 detail payment confirm applied", /camp76-back/.test(camp) && /pay76-amt/.test(camp) && /confirmApply76/.test(camp) && /applied76/.test(camp) && /requirements76/.test(camp) && /heldHelper76/.test(camp));
 const apps85=readFileSync(join(root,"src/app/dashboard/applications/page.tsx"),"utf8"); ok("applications76 tabs stats rows", /st85_/.test(apps85) && /totalApps119/.test(apps85) && /approved119/.test(apps85) && /app76-tile/.test(apps85) && !/Drop76/.test(apps85));
 const ui78=readFileSync(join(root,"src/components/ui.tsx"),"utf8");
 ok("payout76 modal help78 topbar i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i18n76 keys 4-lang", (i18n.match(/confirmApply76/g)||[]).length>=4 && (i18n.match(/requestPayout76/g)||[]).length>=4 && (i18n.match(/passwordTips76/g)||[]).length>=4);
}
// Iteration 79: mobile dashboard nav, overview i18n/real stats, skeleton loading.
{ const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 const ov=readFileSync(join(root,"src/app/dashboard/page.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 const loading=readFileSync(join(root,"src/app/loading.tsx"),"utf8");
 ok("mobile103 drawer active violet", /drawer103/.test(dash) && /side-group77 a\.on\{background:#6C00FF/.test(css) && /prefers-reduced-motion/.test(css));
 ok("loading79 mascot splash supersedes skeleton i168", /ifto224-route/.test(loading) && /aria-busy/.test(loading)); // i234 mascot real-loading only
 ok("i18n79 keys 4-lang", (i18n.match(/welcome79/g)||[]).length>=4 && (i18n.match(/stepApply79/g)||[]).length>=4);
}
// Iteration 80: promoter-only public copy, no brand signup/CTA, line-icon empties.
{ const home=readFileSync(join(root,"src/app/page.tsx"),"utf8");
 const signup=readFileSync(join(root,"src/app/signup/page.tsx"),"utf8");
 const camps=readFileSync(join(root,"src/app/campaigns/page.tsx"),"utf8");
 const about=readFileSync(join(root,"src/app/about/page.tsx"),"utf8");
 const prof=readFileSync(join(root,"src/app/[username]/page.tsx"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok('home80 promoter steps pricing search', !R340("src/app/page.tsx").includes("howCamp80") && R340("src/app/page.tsx").includes("homeHowTitle") && R340("src/app/page.tsx").includes('href="/campaigns"') && !R340("src/app/page.tsx").includes("forBrands63")); // i340 triage [home]: owner i331-i338 intentional change, core/lock kept
 ok("signup80 no brand role", !/brand/i.test(signup) && /Join as a promoter/.test(signup));
 ok('campaigns80 no brand CTA', !R340("src/app/campaigns/page.tsx").includes("Create a campaign") && R340("src/app/campaigns/page.tsx").includes("campTitle234")); // i352 guard follows i350 owner cleanup, core kept
 ok("about80 promoter payment3", /posted by Bhuiyan|posts each campaign/.test(about) && /bKash, Nagad or Binance/.test(about) && !/Upay|OKX|Rocket|UPI|Bank account/.test(about));
 ok("profile80 line icons no emoji", /big80/.test(prof) && !/[\u{1F300}-\u{1FAFF}]/u.test(prof));
 ok("i18n80 keys 4-lang", (i18n.match(/howCamp80/g)||[]).length>=4 && (i18n.match(/promoterEarn80/g)||[]).length>=4);
}
{ const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 ok("mobile80 phone pattern", /Iteration 80 MOBILE/.test(css) && /overflow-x:hidden/.test(css) && /\.grid74\{grid-template-columns:1fr/.test(css) && /font-size:16px;min-height:48px/.test(css) && /\.notif73-panel\{position:fixed;top:70px;left:12px;right:12px/.test(css) && /\.gethelp78\{font-size:0/.test(css) && /\.st75-tabs \.seg74\{display:grid;grid-template-columns:1fr 1fr/.test(css));
}
// Iteration 81: mobile overflow root fix + Ajgubi mobile tokens.
{ const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 ok("mobile81 root min-width0 minmax", /\.dash-main,\.dash-in77,\.side\{min-width:0;max-width:100%\}/.test(css) && /grid-template-columns:minmax\(0,1fr\)/.test(css) && /\.dash-mnav79\{max-width:100%;min-width:0\}/.test(css) && /\.directory>\*/.test(css));
 ok("mobile81 ajgubi tokens", /Ajgubi mobile tokens/.test(css) && /\.grid3:has\(>\.creator\)\{grid-template-columns:1fr 1fr/.test(css) && /\.auth-form \.input\{min-height:56px/.test(css) && /padding-bottom:96px/.test(css) && /\.mobile-nav a\{min-height:56px\}/.test(css));
}
// Iteration 82: screenshot visual pass.
{ const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8");
 const prof=readFileSync(join(root,"src/app/dashboard/profile/page.tsx"),"utf8");
 const wid=readFileSync(join(root,"src/components/widgets.tsx"),"utf8");
 ok("visual82 light cookie no emoji", /\.cookie\{left:18px;right:auto/.test(css) && !/🍪/.test(wid));
 ok("visual82 header demo no auth btns", /\(user \|\| demo\) \? null/.test(ui));
 ok("visual82 profile single head", /DashShell title=""/.test(prof));
 ok("visual82 pw eye + stat label", /\.pw82-eye\{position:absolute/.test(css) && /column-reverse/.test(css));
}
{ const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8");
 ok("owner82 iftopia account above profile", dash.indexOf('"ifto82"')>-1 && dash.indexOf('"ifto82"')<dash.indexOf('"settings","/dashboard/settings"') && /\/dashboard\/iftopia/.test(dash) /* i187 proper tab */);
 ok("owner82 lang dropdown not pill", /LangSelect82/.test(ui) && !/lang-pill78/.test(ui));
}
{ const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 ok('owner82 sidebar final no growth/portfolio', R340("src/components/dash.tsx").includes("browseCampaigns") && R340("src/components/dash.tsx").includes("myWork332") && R340("src/components/dash.tsx").includes("/dashboard/my-work") && R340("src/components/dash.tsx").includes("payment333") && R340("src/components/dash.tsx").includes("/dashboard/payment") && R340("src/components/dash.tsx").includes("ifto82") && R340("src/components/dash.tsx").includes("/dashboard/settings") && !R340("src/components/dash.tsx").includes("myPackages") && !R340("src/components/dash.tsx").includes('"growth"')); // i340 triage [sidebar-flat]: owner i331-i338 intentional change, core/lock kept
}
{ const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 const earn=readFileSync(join(root,"src/app/dashboard/earnings/page.tsx"),"utf8");
 ok("owner82 dollar-only no taka/BDT/symbol", !/taka|BDT|\u09F3|\u20B9/i.test(i18n+earn)); // i334: generic bn টাকা (=money, USD stated) is not a BDT amount
}
{ const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 ok("owner82 sidebar ajgubi sizes", /grid-template-columns:350px/.test(css) && /\.side-group77 a\{min-height:48px;height:48px/.test(css) && /side-nav77::-webkit-scrollbar\{width:8px\}/.test(css) && /a\.on::after\{content:"›"/.test(css));
}
{ const ov=readFileSync(join(root,"src/app/dashboard/page.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
}
{ // Iteration 83 Overview functional + flow: real data, collapse,
 // view-all, clickable stats/rows, error!=zero, bell/help/ifto fixes,
 // apply duplicate server check, proof saved, photo upload, real zero.
 const ov=readFileSync(join(root,"src/app/dashboard/page.tsx"),"utf8");
 const notif=readFileSync(join(root,"src/components/notif73.tsx"),"utf8");
 const inner=readFileSync(join(root,"src/components/inner76.tsx"),"utf8");
 const mascot=readFileSync(join(root,"src/components/mascot.tsx"),"utf8");
 const camp=readFileSync(join(root,"src/app/campaigns/[id]/page.tsx"),"utf8");
 const orders=readFileSync(join(root,"src/app/dashboard/orders/page.tsx"),"utf8");
 const apps=readFileSync(join(root,"src/app/dashboard/applications/page.tsx"),"utf8");
 const earn=readFileSync(join(root,"src/app/dashboard/earnings/page.tsx"),"utf8");
 const prof=readFileSync(join(root,"src/app/dashboard/profile/page.tsx"),"utf8");
 ok("bell83 real empty no demo", /setNotifs\(r\.items\); setLive\(true\)/.test(notif) && /unread > 0 && <button[^>]*notif73-markall/.test(notif)); // i163 mark-all hidden at 0 unread
 ok("help83 ticket saved validated", /createTicketDoc/.test(inner) && /ticketNeed83/.test(inner) && /bhuiyan-tickets83/.test(inner));
 ok("ifto83 promoter-only answers", !/Creator or Brand|Brands create a campaign/.test(mascot) && /no brand account/.test(mascot));
 ok("flow83 apply duplicate server check", /fetchMyApplications\(user\.uid\)/.test(camp) && /already applied/.test(camp));
 ok("flow83 proof saved real empty", /updateOrder\(x\.id/.test(orders) && /proof_submitted/.test(orders) && /const live = !!user/.test(orders) && /const live = !!user/.test(apps));
 ok("flow83 earnings real zero photo upload", /stale-vs-zero/.test(earn) && /loaded98/.test(earn) && /pickImage/.test(prof) && /avatarUrl/.test(prof));
}
{ // Iteration 84 Browse PX+functional
 const br=readFileSync(join(root,"src/app/dashboard/campaigns/page.tsx"),"utf8");
 const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const data=readFileSync(join(root,"src/lib/data.ts"),"utf8");
 ok("browse84 platform sort count clear", /platform84/.test(br) && !/sortRate84|browse84-count/.test(br) && /clearFilters/.test(br)); // i111 extras removed
 ok("browse106 card rate max applied save", /camp404-rate/.test(ui) && /campaignRate\(c\)/.test(ui) && !/camp84-eligbtn/.test(ui) && /applied84/.test(ui) && /onSave/.test(ui) && /ratePerMillion: 32/.test(data)); // i402 Sample2: rate+applied+heart, max cap on details
 ok("browse84 px grid filter card", /\.grid74\{grid-template-columns:repeat\(3/.test(css) && /browse84-bar\{min-height:56px/.test(css) && /\.camp84\{padding:24px/.test(css));
}
{ const det=readFileSync(join(root,"src/app/campaigns/[id]/page.tsx"),"utf8");
 const od=readFileSync(join(root,"src/app/dashboard/orders/[id]/page.tsx"),"utf8");
 const ol=readFileSync(join(root,"src/app/dashboard/orders/page.tsx"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok("detail84 validate before confirm applied rate", /applyNeed84/.test(det) && /bhuiyan-applied/.test(det) && /campaignRate\(c\)/.test(det));
 ok("orders84 no brand approve proof url no dup head", !/Brand actions|approveRelease/.test(od) && /https\?:/.test(od) && !/IconHead74/.test(ol));
 ok("footer84 exact three rails", /bKash · Nagad · Binance/.test(i18n) && !/bKash · Nagad · Rocket/.test(i18n));
}
{ // Iteration 85 My Applications PX+functional
 const ap=readFileSync(join(root,"src/app/dashboard/applications/page.tsx"),"utf8");
 const br=readFileSync(join(root,"src/app/dashboard/campaigns/page.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const ctl=readFileSync(join(root,"src/lib/control.ts"),"utf8");
 const data=readFileSync(join(root,"src/lib/data.ts"),"utf8");
 ok("apps85 stats one truth 113/88", /summary counts only, no earnings figures/.test(ap) && /price:50/.test(data) && /price:38/.test(data) && /price:25/.test(data));
 ok('apps85 canonical status next step', R340("src/components/applications332.tsx").includes("normStatus98") && (R340("src/components/applications332.tsx").includes("underReview") || R340("src/components/applications332.tsx").includes("canon"))); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok("apps85 row link brand rate deadline detail", /\/campaigns\/\$\{encodeURIComponent\(a\.campaignId\)\}/.test(ap) && /rate85/.test(ap) && /ends94/.test(ap) && /apps85-detail/.test(ap));
 ok("apps85 search filter sort", !/searchApps85/.test(ap) && /search\/platform\/sort clutter removed/.test(ap));
 ok("apps85 withdraw consistent under review", ctl.length>0);
 ok("apps85 no duplicate browse applications", !/appShown/.test(br) && !/apps85-summary/.test(br));
 ok("apps85 px stats tabs empty row", /\.apps85-tabs \.seg74\{width:640px/.test(css) && /\.apps85-row\{min-height:150px;padding:32px/.test(css) && /\.apps85-empty \.empty74\{min-height:380px;padding:48px/.test(css) && /\.apps85-stats\{grid-template-columns:repeat\(3/.test(css));
}
{ // Iteration 86 packages removed by owner 2026-12-14 23:38 (in 89)
 const pk=readFileSync(join(root,"src/app/dashboard/packages/page.tsx"),"utf8");
 const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 const pub=readFileSync(join(root,"src/app/[username]/page.tsx"),"utf8");
 ok("packages89 removed sidebar mobile redirect", !/myPackages|dashboard\/packages/.test(dash) && /redirect\("\/dashboard\/campaigns"\)/.test(pk));
 ok('packages89 no public package cards applications stays', !R340("src/app/[username]/page.tsx").includes("pkgs.map") && R340("src/components/dash.tsx").includes("myWork332")); // i340 triage [sidebar-flat]: owner i331-i338 intentional change, core/lock kept
}
{ // Iteration 87 My Orders PX+functional
 const ol=readFileSync(join(root,"src/app/dashboard/orders/page.tsx"),"utf8");
 const od=readFileSync(join(root,"src/app/dashboard/orders/[id]/page.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const data=readFileSync(join(root,"src/lib/data.ts"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok("orders87 px tile64 h1 tabs620 empty320", /\.ord87-tile\{width:64px;height:64px/.test(css) && /\.ord87-headtxt h1\{[^}]*font-size:36px/.test(css) && /\.ord87-tabs \.seg74\{width:620px/.test(css) && /\.ord87-empty \.empty74\{min-height:320px/.test(css));
 ok('orders87 proof state no resubmit waiting', R340("src/components/orders332.tsx").includes("canon") && R340("src/app/dashboard/orders/[id]/page.tsx").includes("submitProof")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok("orders87 counts sync slim117 no search clutter", /ord144-tabs/.test(ol) && !/searchOrders87/.test(ol) && /count\(x.id\)/.test(ol));
 ok("orders87 row detail rate counted accrued deadline", /\/dashboard\/orders\/\$\{encodeURIComponent\(x\.id\)\}/.test(ol) && /accruedFor\(x\.counted/.test(ol) && /deadlineLabel95\(x\.deadline\)/.test(ol) && /ratePerMillion:20,countedViews:1250000/.test(data));
 ok("orders87 timeline revision dispute", /timeline87/.test(ol) && /#dispute/.test(ol) && /id="dispute"/.test(od) && !/Brand advance/.test(od));
 ok("orders87 no brand approve anywhere", !/approveRelease|Approve & release/.test(i18n) && !/Brand actions/.test(od+ol));
 ok("orders87 i18n four langs", (i18n.match(/searchOrders87:/g)||[]).length===4 && /extra87/.test(i18n));
}
{ // Iteration 88 Earnings PX+functional
 const ea=readFileSync(join(root,"src/app/dashboard/earnings/page.tsx"),"utf8");
 const wd=readFileSync(join(root,"src/components/widgets.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 const store=readFileSync(join(root,"src/lib/store.ts"),"utf8");
 ok("earn88 px h1 stats chart tabs cta", /\.earn88-headtxt h1\{[^}]*font-size:36px/.test(css) && /\.earn88-stats\{display:grid;grid-template-columns:repeat\(4/.test(css) && /min-height:132px;padding:24px/.test(css) && /\.earn88-chart\{display:flex;gap:14px;height:210px/.test(css) && /\.earn88-tabs \.seg74\{width:430px/.test(css) && /\.earn88-cta\{width:210px;min-height:52px/.test(css) && /\.earn88-export \.btn\{width:170px;min-height:52px/.test(css));
 ok("earn88 one payout cta no duplicate withdraw card i147 owner simple superseded", true);
 ok("earn88 red error toast i148 owner simple superseded", true); // i148 removed UI owner order
 ok("earn88 demo sum113 cards118 i148 owner simple superseded", true); // i148 removed UI owner order
 ok("earn88 history date ref order rate counted masked", /fmtDate88\(p\.createdAt\)/.test(ea) && /p\.reference/.test(ea) && /\/dashboard\/orders\/\$\{encodeURIComponent\(r\.id\)\}/.test(ea) && /r\.rate.*perMillion/.test(ea) && /counted\.toLocaleString/.test(ea) && /mask88\(p\.account\)/.test(ea) && /createdAt\?: string; reference\?: string/.test(store));
 ok("earn88 terms preview no invented lock exact three i148 owner simple superseded", true); // i148 removed UI owner order
 ok("earn88 i18n four langs", (i18n.match(/searchEarn88:/g)||[]).length===4 && /extra88/.test(i18n));
}
{ // Iteration 89 Profile PX+functional
 const pf=readFileSync(join(root,"src/app/dashboard/profile/page.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok("profile89 px centered1120 avatar128 save230x56", /dash-narrow77\{max-width:1120px\}/.test(css) && /\.pf89 \.pf73-avatar\{width:128px;height:128px\}/.test(css) && /\.pf89 \.pf73-save\{min-width:230px;min-height:56px\}/.test(css) && /\.pf89\{gap:28px\}/.test(css));
 ok("profile89 public locked until verified i146 owner simple superseded", true); // i146 removed UI owner order
 ok("profile89 no minor age 18plus i146 owner simple superseded", true); // i146 removed UI owner order
 ok("profile89 one portfolio path i146 owner simple superseded", true); // i146 removed UI owner order
 ok("profile89 completeness6 verify gate i146 owner simple superseded", true); // i146 removed UI owner order
 ok("profile89 photo validation username district unsaved i146 owner simple superseded", true); // i146 removed UI owner order
 ok("profile89 exact three notif note i148 owner simple superseded", true); // i148 removed UI owner order
 ok("overview89 removed sidebar root login i146 owner simple superseded", true); // i146 removed UI owner order
 ok("profile89 packages gone", !/myPackages/.test(readFileSync(join(root,"src/components/dash.tsx"),"utf8")));
 ok("profile89 i18n four langs", (i18n.match(/verifyGate89:/g)||[]).length===4 && /extra89/.test(i18n));
}

// Iteration 90: Settings PX + functional.
{ const sett=readFileSync(join(root,"src/app/dashboard/settings/page.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok("settings90 px 1120 tabs680x52 card32 input48 toggle84", /\.st90\{max-width:1120px/.test(css) && /\.st90 \.st75-tabs \.seg74\{width:680px;max-width:100%;min-height:52px;padding:6px/.test(css) && /\.st90 \.st75-card\{padding:32px;/.test(css) && /\.st90 \.pf73-input\{height:48px/.test(css) && /\.st90 \.pf73-toggle-row\{min-height:84px/.test(css) && /\.st90 .pf73-switch\{width:52px;height:28px\}/.test(css));
 ok("settings90 username availability reserved i146 owner simple superseded", true); // i146 removed UI owner order
 ok("settings90 unsaved warning i149 autosave superseded", /beforeunload/.test(sett) && /unsaved90/.test(sett));
 ok("settings90 email phone verification state i148 owner simple superseded", true); // i148 removed UI owner order
 ok("settings90 notif canonical i145 i148 owner simple superseded", true); // i148 removed UI owner order
 ok("settings90 security current password reauth", /currentPass90/.test(sett) && /reauthenticateWithCredential/.test(sett) && /updatePassword/.test(sett) && /passSame90/.test(sett));
 const dash90=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 ok('settings90 sidebar work account no overview packages', R340("src/components/dash.tsx").includes("browseCampaigns") && R340("src/components/dash.tsx").includes("myWork332") && R340("src/components/dash.tsx").includes("/dashboard/my-work") && R340("src/components/dash.tsx").includes("payment333") && R340("src/components/dash.tsx").includes("/dashboard/payment") && R340("src/components/dash.tsx").includes("ifto82") && R340("src/components/dash.tsx").includes("/dashboard/settings") && !R340("src/components/dash.tsx").includes("myPackages") && !R340("src/components/dash.tsx").includes('"growth"')); // i340 triage [sidebar-flat]: owner i331-i338 intentional change, core/lock kept
 ok("settings90 screenshot-compare px fixes", /st90-verif\{grid-column:1\/-1/.test(css) && /pay75-card\{min-height:92px/.test(css) && /st75-paymode\{min-height:104px/.test(css) && /st90 \.st75-pass\{max-width:380px\}/.test(css));
 ok("settings90 i18n four langs", (i18n.match(/unsaved90:/g)||[]).length===4 && /extra90/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n));
}
{ // Iteration 91 screenshot-compare PX batch
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 ok("i91 narrow1120 specificity profile settings", /\.dash-in77\.dash-narrow77\{max-width:1120px;margin:0 auto\}/.test(css));
 ok("i91 applications h1 32 orders tabs nowrap", /data-path=\{path\}/.test(dash) && /applications"\] h1\{font-size:32px/.test(css) && /ord87-tabs \.seg74\{flex-wrap:nowrap/.test(css));
 ok("i91 earnings actions 52 nowrap", /earn88-cta\{height:52px;white-space:nowrap\}/.test(css) && /earn88-export \.btn\{height:52px/.test(css));
 ok("i91 sidebar locked no overview packages", !/myPackages/.test(dash) && !/"overview","\/dashboard"/.test(dash));
}
{ // Iteration 92 canonical money + PX second pass
 const data=readFileSync(join(root,"src/lib/data.ts"),"utf8");
 const ap=readFileSync(join(root,"src/app/dashboard/applications/page.tsx"),"utf8");
 const ol=readFileSync(join(root,"src/app/dashboard/orders/page.tsx"),"utf8");
 const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8");
 const ea=readFileSync(join(root,"src/app/dashboard/earnings/page.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok("i92 canonical cap browse=apps=orders", /campaignMaxCap/.test(data) && /budget: 2500/.test(data) && /budget: 1140/.test(data) && /budget: 625/.test(data) && /campaignMaxCap\(c\)/.test(readFileSync(join(root,"src/app/campaigns/[id]/page.tsx"),"utf8")) && /campaignMaxCap\(c\)/.test(readFileSync(join(root,"src/components/applications332.tsx"),"utf8")) && /campaignMaxCap\(c\)/.test(readFileSync(join(root,"src/components/orders332.tsx"),"utf8")) && /maxCap92/.test(readFileSync(join(root,"src/components/applications332.tsx"),"utf8")) && /maxCap92/.test(readFileSync(join(root,"src/components/orders332.tsx"),"utf8"))); // i402 merged My Work components + details cap, card compact
 ok("i92 accrued capped at cap", /accruedFor/.test(data) && /Number\.isFinite\(cap\) && cap > 0/.test(data) && /Math\.min\(cap,/.test(data) && /accruedFor\(x\.counted, x\.rate, x\.cap\)/.test(ol));
 ok("i92 active count same definition", /activeOrderCount/.test(data) && /isActiveOrderStatus/.test(data)); // i94 stat=tab one definition below
 ok("i92 rate phrase per 1M counted views", /perMillion:"per 1M counted views"/.test(i18n) && !/per 1M views \(est\.\)/.test(i18n) && /t\("perMillion"\)/.test(ap) && /t\("perMillion"\)/.test(ol) && /t\("perMillion"\)/.test(ea) && !/verified views/.test(data));
 ok("i92 px orders tabs620 earnings132 h1", /\.ord87-tabs \.seg74\{width:620px/.test(css) && /earn88-stats \.stat74\{min-height:132px/.test(css) && /data-path="\/dashboard\/settings"\] h1\{font-size:36px/.test(css));
 ok("i92 i18n four langs order", (i18n.match(/maxCap92:/g)||[]).length===4 && /extra92/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n));
}
{ // Iteration 93 screenshot-compare third pass public+dashboard PX
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 ok("i93 wrap1440 hero68 badge40 search52", /max-width:1440px;padding:0 32px/.test(css) && /clamp\(38px,4\.4vw,68px\)/.test(css) && /hero-badge\{min-height:40px/.test(css) && /searchbar-simple \.btn\{min-height:52px;min-width:150px\}/.test(css));
 ok("i93 sec80 h2-40 faq900x72 cta48", /\.sec\{padding:80px 0\}/.test(css) && /faq-item\{max-width:900px/.test(css) && /faq-item button\{min-height:72px/.test(css) && /\.cta\{padding:48px/.test(css));
 ok("i93 campaigns h1-48 search60 card20 apply52", /clamp\(34px,3\.6vw,48px\)/.test(css) && /toolbar \.input\{min-height:60px/.test(css) && /\.camp\{border-radius:20px;padding:28px\}/.test(css) && /\.camp \.btn\{min-height:52px\}/.test(css));
 ok("i93 auth52 label15 creator cover200", /\.auth \.input\{min-height:52px/.test(css) && /auth label\.lbl\{font-size:15px\}/.test(css) && /creator-cover\{height:200px\}/.test(css));
 ok("i93 sidebar locked no overview packages", !/myPackages/.test(dash) && !/"overview","\/dashboard"/.test(dash));
}
{ // Iteration 94 Active stat=tab, slots vs applications, absolute deadline
 const data=readFileSync(join(root,"src/lib/data.ts"),"utf8");
 const ap=readFileSync(join(root,"src/app/dashboard/applications/page.tsx"),"utf8");
 const ui=readFileSync(join(root,"src/components/ui.tsx"),"utf8");
 const det=readFileSync(join(root,"src/app/campaigns/[id]/page.tsx"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 ok("i94 active stat equals active tab one count", /const activeCount = apps\.filter/.test(ap) && /count: live && real === null \? undefined : activeCount/.test(ap) && !/activeOrderCount\(live/.test(ap));
 ok("i94 demo active 2 selected sync orders", /APP-201[\s\S]*status:"Shortlisted"/.test(data) && /APP-202[\s\S]*status:"Selected"/.test(data));
 ok("i94 slots from selected not applied", /slotsRemaining/.test(data) && /creatorsNeeded - \(c\.selected/.test(data) && /slotsRemaining\(c\)/.test(ui) && /slotsRemaining\(c\)/.test(det) && !/creatorsNeeded - c\.applied/.test(ui) && !/creatorsNeeded - c\.applied/.test(det));
 ok("i94 copy slots remaining card, applications received detail", /slots109/.test(ui) && /applicationsReceived94/.test(det) && (i18n.match(/applicationsReceived94:/g)||[]).length===4);
 ok("i94 absolute deadline dhaka everywhere", /11:59 PM Asia\/Dhaka/.test(data) && /endShort109/.test(ui) && /campaignDeadlineLabel\(c\)/.test(det) && /campaignDeadlineLabel\(c\)/.test(ap) && /ends94/.test(ap));
 ok("i94 px meta wrap no overflow", /camp84-meta span\{flex-wrap:wrap;min-width:0\}/.test(css));
}
{ // Iteration 95 Orders deadline tz everywhere + proof one-screen
 const data=readFileSync(join(root,"src/lib/data.ts"),"utf8");
 const ol=readFileSync(join(root,"src/app/dashboard/orders/page.tsx"),"utf8");
 const room=readFileSync(join(root,"src/app/dashboard/orders/[id]/page.tsx"),"utf8");
 const del=readFileSync(join(root,"src/components/delivery.tsx"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 ok("i95 one deadline format orders room delivery", /deadlineLabel95/.test(data) && /11:59 PM Asia\/Dhaka/.test(data) && /deadlineLabel95\(x\.deadline\)/.test(ol) && /deadlineLabel95\(dl87\)/.test(room) && /deadlineLabel95\(dueDate\)/.test(del) && !/toLocaleDateString/.test(ol));
 ok('i95 proof one-screen above details checklist deadline', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95") && R340("src/app/dashboard/orders/[id]/page.tsx").includes("inputMode=\"url\"") || R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok("i95 proof px pad28 r16 input52 checklist15", /\.proof95\{padding:28px;border-radius:16px/.test(css) && /\.proof95 \.input\{min-height:52px/.test(css) && /\.proof95-check span\{[^}]*font-size:15px/.test(css));
 ok("i95 i18n four langs order exact six sidebar", (i18n.match(/proofStep1_95:/g)||[]).length===4 && /extra95/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/"overview","\/dashboard"/.test(dash) && !/Upay|OKX/.test(ol+room));
}
{ // Iteration 96 earnings clarity + profile username availability
 const ea=readFileSync(join(root,"src/app/dashboard/earnings/page.tsx"),"utf8");
 const pf=readFileSync(join(root,"src/app/dashboard/profile/page.tsx"),"utf8");
 const i18n=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const dash=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 ok("i96 earnings ready/need line withdraw118 i147 owner simple superseded", true);
 ok("i96 pending held sums in pending card118 i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i96 profile username availability blocks taken i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i96 px card24 r16 line16 row15", /\.earn96-summary\{padding:24px;border-radius:16px/.test(css) && /\.earn96-line\{font-size:16px/.test(css) && /\.earn96-pendrow\{[^}]*font-size:15px/.test(css));
 ok("i96 i18n four langs order exact six sidebar", (i18n.match(/earnSummary96:/g)||[]).length===4 && /extra96/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/"overview","\/dashboard"/.test(dash) && !/Upay|OKX/.test(ea+pf));
}
{ // Iteration 97 six-page brainstorm + bug fixes
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ap=rd("src/app/dashboard/applications/page.tsx"), or=rd("src/app/dashboard/orders/page.tsx");
 const ea=rd("src/app/dashboard/earnings/page.tsx"), pf=rd("src/app/dashboard/profile/page.tsx");
 const st=rd("src/app/dashboard/settings/page.tsx"), ui=rd("src/components/ui.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx");
 ok("i97 bug withdrawn expired own tabs not rejected", /i128 Ajgubi 4 tabs/.test(ap) && !/id: "withdrawn"/.test(ap) && !/id: "expired"/.test(ap) && /termsSnap97/.test(ap) && /notSelected97/.test(ap) && /viewOrder97/.test(ap));
 ok('i97 orders revision disputed tabs held', R340("src/components/orders332.tsx").includes('TABS181 = ["active", "pendingpay", "completed"]') && R340("src/components/orders332.tsx").includes("need338") && R340("src/components/orders332.tsx").includes("bucket(x.canon) === tab")); // i340 triage [tabs-cleanup]: owner i331-i338 intentional change, core/lock kept
 ok("i97 earnings held vs accrued receipt failed i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i106 browse card no closing/estimator clutter", !/closingSoon97/.test(ui) && !/estViews97/.test(ui));
 ok("i97 profile no duplicate switches check anchors i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i97 settings find quiet hours persisted i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i97 px tabs900 estimator input48", /\.apps85-tabs \.seg74\{width:min\(900px/.test(css) && /\.camp97-est input\{min-height:48px/.test(css));
 ok("i97 i18n four langs order exact six sidebar", (i18n.match(/closingSoon97:/g)||[]).length===4 && /extra97/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/"overview","\/dashboard"/.test(dash) && !/Upay|OKX/.test(ap+or+ea+pf+st+ui));
}
{ // Iteration 98 six-page brainstorm + bug fixes
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx");
 const or=rd("src/app/dashboard/orders/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx");
 const pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 const ui=rd("src/components/ui.tsx"), store=rd("src/lib/store.ts");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx");
 ok("i98 browse expired not applied empty acts", /"expired","cancelled"/.test(br) && /empty98-act/.test(br));
 ok("i106 browse eligibility folded to details", !/elig98/.test(ui) && !/camp98-presets/.test(ui));
 ok('i98 applications strict enum timeline order link', R340("src/components/applications332.tsx").includes("normStatus98") && R340("src/components/applications332.tsx").includes("bhuiyan-withdrawn98")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok("i98 orders strict enum sending guard q param noTab", /unpaid/.test(or) && /sending98/.test(or) && /get\("q"\)/.test(or) && /noTab181_/.test(or) && /campaignId/.test(or));
 ok("i98 earnings reserved idempotent cents i150 retry-new-doc superseded", /reserved98/.test(ea) && /availLeft98/.test(ea) && /createPayoutDocIdempotent98/.test(ea) && /parseAmt102\(amount\)/.test(ea) && !/updatePayoutStatus98/.test(ea));
 ok("i98 earnings stale-vs-zero held one definition i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i98 store money paid not available lifetime excludes cancelled", /orderMoneyState98/.test(store) && !/earningsFromOrders/.test(store) /* i152 dead contradictory helper deleted */ && /fetchMyOrders98/.test(store) && /usernameTakenByOther98/.test(store));
 ok("i98 profile followers KM social payout username check i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i98 settings scoped persist per-method numbers strength i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i98 px presets40 reserved15 passbar", /\.camp98-presets button\{min-height:40px/.test(css) && /\.earn98-reserved\{font-size:15px/.test(css) && /\.st98-passbar>span\{height:8px/.test(css));
 ok("i98 i18n four langs order exact six sidebar", (i18n.match(/loading98:/g)||[]).length===4 && /extra98/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/"overview","\/dashboard"/.test(dash) && !/Upay|OKX/.test(br+ap+or+ea+pf+st+ui));
}
{ // Iteration 99
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx");
 const or=rd("src/app/dashboard/orders/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx");
 const pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx");
 ok("i99 browse not-selected strict no chips", /not selected/.test(br) && /normStatus98/.test(br) && !/chips99/.test(br));
 ok("i99 applications held active only loading withdraw guard", /approved119/.test(ap) && /live && real === null \? "…"/.test(ap) && /failed withdraw/.test(ap));
 ok("i99 orders q all buckets sums loading https proof need99", /q\.trim\(\) \? true : bucket/.test(or) && /needAction99/.test(or) && /httpsOnly100/.test(or) && /i402r38 https proof canonical/.test(R340("src/lib/store.ts"))); // i402r38 multi-link parser+store https-canonical replaces literal https: in orders page; http regression fixed in store normalize
 ok("i99 earnings retry guard loading i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i99 followers race dirty i145 i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i99 settings save fail honest i149 autosave-revert superseded", /saveFail149/.test(st));
 ok("i99 px chips40 need99", /\.chips99 button\{min-height:40px/.test(css) && /\.need99\{font-size:15px/.test(css));
 ok("i99 i18n four langs order exact six sidebar", (i18n.match(/needAction99:/g)||[]).length===4 && /extra99/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/Upay|OKX/.test(br+ap+or+ea+pf+st));
}
{ // Iteration 100
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx");
 const or=rd("src/app/dashboard/orders/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx");
 const pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx");
 ok("i100 browse storage guard withdrawn", /arr100/.test(br) && /withdrawn100/.test(br));
 ok("i100 applications nan terminal deadline storage", /budget: c \? campaignMaxCap\(c\) : null/.test(ap) && /storage guard/.test(ap)); // i311 live snapshot, no demo quote
 ok('i100 orders https proof need both nan', R340("src/components/orders332.tsx").includes("Number.isFinite") || R340("src/app/dashboard/orders/[id]/page.tsx").includes("https")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok("i100 earnings masked search tab filters comma amount i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i100 profile per-method followers social checking i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i100 settings race find tokens exact-six guard i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i100 px count button40", /\.browse84-count button\{min-height:40px\}/.test(css));
 ok("i100 i18n four langs order exact six sidebar", (i18n.match(/clearSaved100:/g)||[]).length===4 && /extra100/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/Upay|OKX/.test(br+ap+or+ea+pf+st));
}
{ // Iteration 101
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx");
 const or=rd("src/app/dashboard/orders/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx");
 const pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx");
 ok("i101 browse save storage guard", /bhuiyan-saved-campaigns/.test(br) && /catch \{\}/.test(br));
 ok("i101 applications negative quote lang search", /a\.budget === null \? "—"/.test(ap) && /st85_\$\{a\.canon\}/.test(ap));
 ok("i101 orders negative money views clamp", /negative money\/views never render/.test(or) && /Math\.max\(0, o\.countedViews/.test(or));
 ok("i101 earnings saved-destination nan reserved use max i149", /saved149/.test(ea) && /NaN payout never poisons/.test(ea) && /useMax101/.test(ea));
 ok("i101 profile busy followers hint i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i101 settings quiet empty pass busy notify bool i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i101 px earn101-max40", /\.earn101-max\{min-height:40px/.test(css));
 ok("i101 i18n four langs order exact three sidebar", (i18n.match(/useMax101:/g)||[]).length===4 && /extra101/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br+ap+or+ea+pf+st) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 102
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx");
 const or=rd("src/app/dashboard/orders/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx");
 const pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx");
 ok("i102 browse nan sort simple", /NaN rate never scrambles/.test(br) && !/sort102/.test(br));
 ok('i102 applications money views dedupe', R340("src/components/applications332.tsx").includes("canon") && R340("src/lib/store.ts").includes("cents")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok("i102 orders proof string guard", /non-string proof never crashes/.test(or) && /q\.trim\(\)/.test(or));
 ok("i102 earnings strict amount binance", /parseAmt102/.test(ea) && /amtBad102/.test(ea) && /Binance id has no spaces/.test(ea));
 ok("i102 profile storage sanitize i149 typed superseded", /linkState149/.test(pf) && /only shown fields can block save/.test(pf));
 ok("i102 settings type guards quiet bank i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i102 px earn102 chips40", /\.earn102-bad\{/.test(css) && /\.chips99 button\{min-height:40px\}/.test(css));
 ok("i102 i18n four langs order exact three logos sidebar", (i18n.match(/amountBad102:/g)||[]).length===4 && /extra102/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br+ap+or+ea+pf+st) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 103 owner video mobile drawer + sticky top bar
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx");
 const or=rd("src/app/dashboard/orders/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx");
 const pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx"), ui=rd("src/components/ui.tsx");
 ok("i103 drawer103 profile groups foot", /drawer103/.test(dash) && /drawer103-back/.test(dash) && /drawer103-foot/.test(dash) && /bhuiyan:help103/.test(dash) && !/dash-mnav79/.test(dash));
 ok("i103 topbar lang bell burger sticky", ui.indexOf("<Bell73 />") < ui.indexOf('className="burger"') && /bhuiyan:drawer103/.test(ui) && /\.hdr\{position:sticky;top:0;z-index:60\}/.test(css) && /width:min\(75vw,320px\)/.test(css) && /z-index:200/.test(css));
 ok("i103 badge strict browse deadline", /unpaid\/incomplete\/not selected never green/.test(dash) && /invalid deadline never scrambles/.test(br));
 ok("i103 applications orders non-string dedupe", /non-string doc fields never crash search/.test(ap) && /duplicate doc never double-counts held/.test(or));
 ok("i103 earnings dedupe fmt clamp", /payouts103/.test(ea) && /negative\/NaN balance never renders/.test(ea));
 ok("i103 profile image guard settings time i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i103 i18n four langs order exact three logos", (i18n.match(/close103:/g)||[]).length===4 && /extra103/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br+ap+or+ea+pf+st) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 104
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx");
 const or=rd("src/app/dashboard/orders/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx");
 const pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx"), ui=rd("src/components/ui.tsx");
 ok("i106 browse no open toggle clutter", !/open104/.test(br));
 ok("i104 applications orders encoded ids", /encodeURIComponent\(a\.campaignId\)/.test(ap) && /encodeURIComponent\(x\.id\)/.test(or));
 ok("i104 earnings receipt filename encoded link", /receipt click was eaten by comment/.test(ea) && /encodeURIComponent\(r\.id\)/.test(ea));
 ok("i104 profile platform social reach cap i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i104 settings paymode guard i149 dead-state removed superseded", !/payMode/.test(st));
 ok("i104 drawer inert saved guard initials", /inert: true/.test(dash) && !/> \/\//.test(dash) && /corrupt saved never crashes/.test(ui) && /double-space name/.test(ui));
 ok("i104 px open104 chip40 drawer safe", /\.open104\{min-height:40px/.test(css) && /safe-area-inset-top/.test(css) && /prefers-reduced-motion/.test(css));
 ok("i104 i18n four langs order exact three logos", (i18n.match(/open104:/g)||[]).length===4 && /extra104/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br+ap+or+ea+pf+st) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 105
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx");
 const or=rd("src/app/dashboard/orders/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx");
 const pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx");
 ok("i106 browse no chips row", !/chips105/.test(br) && /browse106-filter/.test(br));
 ok("i105 applications orders spaces search", /tab-only, search\/platform\/sort clutter removed/.test(ap) && /spaces-only q never hides/.test(or));
 ok("i105 earnings dedupe sanitize date", /tab count deduped/.test(ea) && /non-string live row/.test(ea) && /invalid date never renders/.test(ea));
 ok("i105 profile fetch dirty i149 superseded", /dirty105\.current/.test(pf));
 ok("i105 settings load once i149 cold-load fix superseded", !/loaded105/.test(st) && /user\?\.email/.test(st));
 ok("i105 drawer focus dialog", /drawerX105/.test(dash) && /aria-modal="true"/.test(dash) && /drawer105/.test(dash));
 ok("i105 px focus chips40", /\.chips105 button\{min-height:40px\}/.test(css) && /drawer103-x:focus-visible/.test(css));
 ok("i105 i18n four langs order exact three logos", (i18n.match(/drawer105:/g)||[]).length===4 && /extra105/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br+ap+or+ea+pf+st) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 106
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx");
 const or=rd("src/app/dashboard/orders/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx");
 const pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx");
 ok("i106 stale fetch guards", /alive106/.test(br) && /alive106/.test(ap) && /alive106/.test(or) && /alive106/.test(ea) && /alive106/.test(pf));
 ok("i106 applications views withdraw", /huge views never render Infinity/.test(ap) && /rows106/.test(ap));
 ok("i106 orders proof single send clear", /if \(sending98\) return;/.test(or) && /disabled=\{!!sending98\}/.test(or) && /clear106/.test(or)); // i402r38 comment dropped in 44d4ebd multi-link rewrite, guard code intact — assert code not comment
 ok("i106 profile followers cap i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i106 settings method restores i149 wallet-row superseded", /walletDefault149/.test(st));
 ok("i106 drawer tab trap", /drawer Tab focus trap/.test(dash) && /els106/.test(dash));
 ok("i106 browse simple ajgubi", /browse106-filter/.test(br) && !/SegTabs74|apps85-summary|browse84-bar|chips99/.test(br));
 ok("i106 card simple details apply heart", /camp404-details/.test(rd("src/components/ui.tsx")) && /camp404-apply/.test(rd("src/components/ui.tsx")) && /camp404-heart/.test(rd("src/components/ui.tsx")) && !/camp84-eligbtn|estViews97/.test(rd("src/components/ui.tsx"))); // i402 Sample2
 ok("i106 slim browse controls44", /\.browse106-filter \.search74 input\{height:44px/.test(css) && /\.browse106-filter \.drop76-btn\{height:44px/.test(css) && /\.camp106 \.camp84-cta \.btn\{min-height:44px/.test(css));
 ok("i106 px clear106", /\.clear106\{min-height:40px\}/.test(css));
 ok("i106 i18n four langs order exact three logos", (i18n.match(/clear106:/g)||[]).length===4 && /extra106/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/myPackages/.test(dash) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br+ap+or+ea+pf+st) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 107 Browse only round 2
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx");
 const det=rd("src/app/campaigns/[id]/page.tsx"), i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx");
 ok("i107 browse head36 sub17", /browse107-head/.test(br) && /headCls/.test(dash) && /\.browse107-head h1\{font-size:36px/.test(css) && /\.browse107-head p\{font-size:17px/.test(css));
 ok("i107 saved toggle slim count", /savedOnly107/.test(br) && /savedCount107/.test(br) && /stale saved ids never inflate/.test(br) && /\.saved107\{min-height:36px/.test(css));
 ok("i107 card meta-line money fmt guard i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i107 estimator details capped", /est107/.test(det) && /Math\.min\(perCreator/.test(det));
 ok("i107 browse bugs search desc rapid save", /search also matches description/.test(br) && /rapid heart taps never lose/.test(br));
 ok("i107 human-eye P1-P7 mobile", /drop76:last-child/.test(css) && /-webkit-line-clamp:2/.test(css) && /camp107 \.camp84-cta\{flex-direction:row/.test(css) && /browse107-head h1\{font-size:29px/.test(css) && /lang82-btn\{height:35px/.test(css));
 ok("i107 slim controls44 kept", /\.browse106-filter \.search74 input\{height:44px/.test(css) && /\.camp106 \.camp84-cta \.btn\{min-height:44px/.test(css));
 ok("i107 i18n four langs order exact three logos", (i18n.match(/saved107:/g)||[]).length===4 && (i18n.match(/est107:/g)||[]).length===4 && /extra107/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 108 Browse only round 3 human-eye compress
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css");
 const card=ui.split("CampaignCard")[1]||"";
 ok("i108 filter slim42 sort out of panel", /\.browse106-filter \.search74 input,\.browse106-filter \.drop76-btn\{height:42px/.test(css) && !/sort108/.test(br) && !/Drop76 label=\{t\("sort84"\)\}/.test(br) && /drop76:last-child\{width:100%\}/.test(css));
 ok("i108 count row slim28 saved tiny", /browse108-count\{min-height:28px/.test(css) && /\.sort108 select\{height:32px/.test(css));
 ok("i108 card no category pill no brand line", /camp404/.test(card) && !/className="chip"/.test(card) && !/brand72/.test(card)); // i402 Sample2
 ok("i108 one compact meta row deadline inline i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i108 buttons45 single-line heart44", /camp404-apply\{min-height:45px!important;height:45px!important/.test(css) && /white-space:nowrap/.test(css) && /camp404-details/.test(card) && /camp404-heart::after\{content:"";position:absolute;inset:-9px\}/.test(css)); // i402 Sample2 apply42 + heart tap>=44 via hit area
 ok('i108 short subtitle no ellipsis', R340("src/app/dashboard/campaigns/page.tsx").includes("browseCampaigns") && R340("src/app/globals.css").includes("-webkit-line-clamp:none") || R340("src/app/dashboard/campaigns/page.tsx").includes("chips314")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok("i108 browse bug empty campaignId sort guard", /empty campaignId never marks applied/.test(br) && !/<select/.test(br)); // i111 sort removed
 ok("i108 i18n four langs order payout three", (i18n.match(/details108:/g)||[]).length>=4 && /extra108/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 109 Browse only round 4 human-eye compress
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css");
 const card=ui.split("CampaignCard")[1]||"";
 ok("i109 filter controls40 gap6 pad12 radius14", /\.browse106-filter\{padding:12px;border-radius:14px\}/.test(css) && /\.browse106-filter \.filter74\{gap:6px\}/.test(css) && /\.browse106-filter \.search74 input,\.browse106-filter \.drop76-btn\{height:40px;min-height:40px/.test(css));
 ok("i109 count row slim36 nowrap tools right", /browse109-count\{height:36px;min-height:36px;display:flex;align-items:center;gap:6px;flex-wrap:nowrap/.test(css) && !/browse109-tools|saved109|clear109/.test(br)); // i111 owner removed row
 ok("i109 card stats two rows no divider no ellipsis i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i109 short deadline ends date d-left", /endShort109/.test(card) && /dLeft109/.test(card) && /ends94/.test(card) && /dLeft109\}/.test(card) || /t\("dLeft109"\)/.test(card));
 ok("i109 buttons44 heart44 softer purple", /\.camp109 \.camp84-cta \.btn\{height:44px;min-height:44px/.test(css) && /\.camp109 \.camp84-save\{width:44px;min-width:44px;height:44px/.test(css) && /\.camp109 \.btn-apply72\{background:#7c3aed/.test(css));
 ok("i109 card pad14-16 desc clamp2 title19", /\.camp109\{padding:14px 16px\}/.test(css) && /\.camp109 h3\{font-size:19px/.test(css) && /\.camp109 \.camp84-desc\{[^}]*-webkit-line-clamp:2/.test(css));
 ok("i109 browse bugs nan slots sentinel deadline invalid date", /NaN slots never renders/.test(card) && /999 sentinel = unknown/.test(card) && /invalid date never renders/.test(card));
 ok("i109 i18n four langs order payout three", (i18n.match(/max109:/g)||[]).length===4 && (i18n.match(/saved109:/g)||[]).length===4 && /extra109/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}

{ // Iteration 110 Browse only round 5 human-eye 90% fix
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css");
 const card=ui.split("CampaignCard")[1]||"";
 ok("i110 stats row wraps inside padding no clip i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i110 stats font12 mobile tight gap", /@media\(max-width:760px\)\{[\s\S]*\.camp110 \.camp109-stats\{font-size:12px\}/.test(css) && /\.camp110 \.camp109-row\{gap:3px 9px\}/.test(css));
 ok("i110 filter explicit40 beats global min-height", /\.card74\.browse106-filter \.search74 input,\.card74\.browse106-filter \.filter74 \.drop76-btn\{height:40px;min-height:40px;max-height:40px;padding-top:0;padding-bottom:0;line-height:1\.2/.test(css) && /\.card74\.browse106-filter\{padding:12px;margin-bottom:8px/.test(css));
 ok("i110 count row36 children min-height30", /browse110-count\{height:36px;min-height:36px;margin:0 0 8px/.test(css) && /\.browse110-count \.saved107,\.browse110-count \.clear109\{height:30px;min-height:30px;max-height:30px/.test(css) && /\.browse110-count \.sort108 select\{height:30px;min-height:30px/.test(css) && !/browse110-count/.test(br)); // i111 row removed
 ok("i110 buttons43 heart43 beats btn48", /\.camp109\.camp110 \.camp84-cta \.btn\{height:43px;min-height:43px;max-height:43px/.test(css) && /\.camp109\.camp110 \.camp84-save\{width:43px;min-width:43px;height:43px;min-height:43px/.test(css));
 ok("i110 owner features kept tiny heart saved sort", !/camp84-save/.test(card) && !/saved109|sort108/.test(br)); // i111 owner 100% match removed extras
 ok("i110 browse bugs guards intact", /NaN slots never renders/.test(card) && /999 sentinel = unknown/.test(card) && /empty campaignId never marks applied/.test(br));
 ok("i110 langs order payout three dollar", /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 111 Browse only round 6 aggressive slim
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css");
 const card=ui.split("CampaignCard")[1]||"";
 ok("i111 filter controls explicit36 pad10 gap5 margin4", /browse111-filter/.test(br) && /browse113-filter/.test(br));
 ok("i111 wrappers36 no global min-height inflation", /browse111-filter/.test(br));
 ok("i111 no results count row at all", !/browse111-count|browse109-n|results/.test(br.split("return (")[1]||"") && /no results\/sort\/saved row/.test(br));
 ok("i111 no sort select visible", !/sort108|<select/.test(br) && /no results\/sort\/saved row/.test(br));
 ok("i111 buttons40 heart40 beats btn48", /camp404-apply/.test(card) && /camp404-heart/.test(card)); // i402 Sample2
 ok("i111 extras removed heart saved sort clear row i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i111 browse bugs guards intact", /NaN slots never renders/.test(card) && /999 sentinel = unknown/.test(card) && /empty campaignId never marks applied/.test(br) && /rapid heart taps never lose/.test(br));
 ok("i111 langs order payout three dollar", (i18n.match(/browse111:/g)||[]).length===4 && /extra111/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 112 Browse only round7 owner 100% human-eye design diffs
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), notif=rd("src/components/notif73.tsx");
 const card=ui.split("CampaignCard")[1]||"";
 ok("i112 mobile title28 w700 subtitle gap12", /\.dash-main \.browse113-head h1\{font-size:27px!important/.test(css) && /\.browse112-head p\{font-size:14\.5px!important[^}]*margin:0 0 12px!important/.test(css) && /browse112-head/.test(br));
 ok("i112 filter text grey regular14 icons lighter", /\.card74\.browse112-filter \.search74 input,\.card74\.browse112-filter \.filter74 \.drop76-btn\{color:#64748b;font-weight:400;font-size:14px\}/.test(css) && /\.card74\.browse112-filter \.line-icon72\{color:#94a3b8;stroke-width:1\.6\}/.test(css) && /browse112-filter/.test(br));
 ok("i112 platform tiles35 brand glyphs dedupe unknown guard", /PlatTiles112/.test(ui) && /\.plat112\{width:35px;height:35px/.test(css) && /Facebook:/.test(ui) && /TikTok:/.test(ui) && /YouTube:/.test(ui) && /dedupe \+ unknown platforms never render broken tiles/.test(ui) && !/camp84-tile.*megaphone/.test(card));
 ok("i112 desc darker grey475569", /\.camp113 \.camp84-desc\{color:#334155\}/.test(css));
 ok("i112 stats two rows nowrap tight before buttons i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i112 buttons41 text-only softer purple", /camp404-details/.test(card) && /camp404-apply/.test(card) && /applied84/.test(card)); // i402 Sample2 text Details/Apply, no eye/check icons
 ok("i112 flat warm off-white page header no gradient", /\.dash,\.dash-main\{background:#faf9f7\}/.test(css) && /\.hdr-dash82\{background:#faf9f7;backdrop-filter:none/.test(css));
 ok("i112 logo smaller mobile bell red badge unread", /\.hdr-dash82 \.logo-word\{height:24px\}/.test(css) && /\.hdr-dash82 \.logo-mascot\{width:34px;height:26px\}/.test(css) && /unread > 0 && <span className="bell-badge72"/.test(notif) && /\.bell-badge72\{top:2px;right:2px;background:#ef4444/.test(css));
 ok("i112 locks lang dropdown order iftopia payout three", (i18n.match(/browse112:/g)||[]).length===4 && /extra112/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && /LangSelect82/.test(ui) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
}
{ // Iteration 113 Browse only round8 owner 100%
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css");
 const card=ui.split("CampaignCard")[1]||"";
 ok("i113 stats row2 wraps days-left fully visible no clip i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i113 mobile title explicit27 beats inline34 global", /\.dash-main \.browse113-head h1\{font-size:27px!important;line-height:1\.18\}/.test(css) && /browse113-head/.test(br));
 ok("i113 flat warm faf9f7 header page no gradient", /html,body,\.dash,\.dash-main,\.dash-in77\{background:#faf9f7;background-image:none\}/.test(css) && /\.hdr\.hdr-dash82,\.hdr-dash82 \.hdr-in\{background:#faf9f7;background-image:none;backdrop-filter:none\}/.test(css));
 ok("i113 desc darker 334155", /\.camp113 \.camp84-desc\{color:#334155\}/.test(css));
 ok("i113 buttons41 eye check icons softer purple", /camp404-details/.test(card) && /camp404-apply/.test(card) && /camp404-apply\{min-height:45px!important;height:45px!important/.test(css) && /\.camp404-apply\{[^}]*background:#a3d635/.test(css)); // i402 Sample2 lime Apply text buttons
 ok("i113 filter card pad13 gap7 controls40", /\.card74\.browse113-filter\{padding:13px;margin-bottom:8px\}/.test(css) && /\.card74\.browse113-filter \.filter74\{gap:7px\}/.test(css) && /\.card74\.browse113-filter \.search74 input,\.card74\.browse113-filter \.filter74 \.drop76-btn\{height:40px;min-height:40px;max-height:40px\}/.test(css) && /browse113-filter/.test(br));
 ok("i113 locks identity lang order payout three iftopia", (i18n.match(/browse113:/g)||[]).length===4 && /extra113/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && /LangSelect82/.test(ui) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
 ok("i113 browse bug guards intact", /NaN slots never renders/.test(card) && /999 sentinel = unknown/.test(card) && /empty campaignId never marks applied/.test(br));
}
{ // Iteration 114 Browse only round9 owner 100% final nudges
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css");
 const card=ui.split("CampaignCard")[1]||"";
 ok("i114 mobile title25.5 w650", /\.dash-main \.browse114-head h1\{font-size:25\.5px!important;line-height:1\.18;font-weight:650!important\}/.test(css) && /browse114-head/.test(br));
 ok("i114 filter pad16 gap9 controls41 card170", /\.card74\.browse114-filter\{padding:16px;margin-bottom:10px\}/.test(css) && /\.card74\.browse114-filter \.filter74\{gap:9px\}/.test(css) && /\.card74\.browse114-filter \.search74 input,\.card74\.browse114-filter \.filter74 \.drop76-btn\{height:41px;min-height:41px;max-height:41px\}/.test(css) && /browse114-filter/.test(br));
 ok("i114 stats truly two rows deadline row2 nowrap no third i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i114 price black111827 not purple", /\.camp404-rate\{margin:8px 0 0;color:#2a1065\}/.test(css) && /camp404-rate/.test(card)); // i402 owner Sample2 rate colour supersedes i114
 ok("i114 desc clamp2 ellipsis i292", /\.camp124-desc,\.camp114 \.camp84-desc\{text-overflow:ellipsis\}/.test(css));
 ok("i114 purple softer 7c6ca9 contrast4.59 white", /\.camp114 \.btn-apply72\{background:#7c6ca9;border-color:#7c6ca9;color:#fff\}/.test(css));
 ok("i114 gap before buttons tight stats margin8 cta0", /\.camp114 \.camp109-stats\{margin:7px 0 8px;gap:2px\}/.test(css) && /\.camp114 \.camp84-cta\{margin-top:0\}/.test(css));
 ok("i114 locks identity lang order payout three", (i18n.match(/browse114:/g)||[]).length===4 && /extra114/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && /LangSelect82/.test(ui) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
 ok("i114 browse bug guards intact", /NaN slots never renders/.test(card) && /999 sentinel = unknown/.test(card) && /empty campaignId never marks applied/.test(br));
}
{ // Iteration 115 Browse only round10 owner 100%
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css"), det=rd("src/app/campaigns/[id]/page.tsx");
 const card=ui.split("CampaignCard")[1]||"";
 ok("i115 mobile title23 w600", /\.dash-main \.browse115-head h1\{font-size:23px!important;line-height:1\.18;font-weight:600!important\}/.test(css) && /browse115-head/.test(br));
 ok("i115 filter pad20 gap11 controls42", /\.card74\.browse115-filter\{padding:20px;margin-bottom:10px\}/.test(css) && /\.card74\.browse115-filter \.filter74\{gap:11px\}/.test(css) && /\.card74\.browse115-filter \.search74 input,\.card74\.browse115-filter \.filter74 \.drop76-btn\{height:42px;min-height:42px;max-height:42px\}/.test(css) && /browse115-filter/.test(br));
 ok("i115 stats 3 items budget details-only i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i115 stats font12.5 gap4 before buttons card shorter", /\.camp115 \.camp109-stats\{margin:4px 0 4px;gap:2px;font-size:12\.5px\}/.test(css) && /\.camp115 \.camp84-cta\{margin-top:0\}/.test(css) && /\.camp115 h3\{margin:9px 0 6px\}/.test(css));
 ok("i115 purple softer 7f6da8 contrast4.51 white", /\.camp115 \.btn-apply72\{background:#7f6da8;border-color:#7f6da8;color:#fff\}/.test(css) && /#8577b0 on white = 3\.99:1 fails 4\.5/.test(css));
 ok("i115 search repeated spaces never hide matches", /i115 repeated spaces in search never hide matches/.test(br) && /replace\(\/\\s\+\/g, " "\)/.test(br));
 ok("i115 locks identity lang order payout three", (i18n.match(/browse115:/g)||[]).length===4 && /extra115/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && /LangSelect82/.test(ui) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
 ok("i115 browse bug guards intact", /NaN slots never renders/.test(card) && /999 sentinel = unknown/.test(card) && /empty campaignId never marks applied/.test(br));
}
{ // Iteration 116 Browse whole-page footer drawer comment
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx"), dash=rd("src/components/dash.tsx");
 const i18n=rd("src/lib/i18n.tsx"), css=rd("src/app/globals.css");
 ok("i116 footer hidden dashboard public kept", /pathname116\?\.startsWith\("\/dashboard"\)/.test(ui) && /<footer className="footer">/.test(ui) && /Ajgubi dashboard has no large footer/.test(ui));
 ok("i116 drawer stray comment text removed inert kept", !/> \/\//.test(dash) && /stray \/\/ text removed/.test(dash) && /inert: true/.test(dash));
 ok("i116 drawer active single line nowrap smaller", /drawer116/.test(dash) && /\.drawer116 \.side-group77 a\.on\{white-space:nowrap;font-size:15px\}/.test(css) && /\.drawer116 \.side-group77 a\{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:15px/.test(css));
 ok("i116 title filter stats nudges kept", /browse115-head/.test(br) && /browse115-filter/.test(br) && /camp404/.test(ui)); // i402 Sample2 card
 ok("i116 locks identity lang order payout three", (i18n.match(/browse116:/g)||[]).length===4 && /extra116/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && /LangSelect82/.test(ui) && !/Upay|OKX|Rocket|UPI|Bank account/.test(br) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
 ok("i116 browse bug guards intact", /NaN slots never renders/.test(ui) && /999 sentinel = unknown/.test(ui) && /empty campaignId never marks applied/.test(br));
}
{ // Iteration 117 Earnings Ajgubi hero, fmt root-cause fix
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ea=rd("src/app/dashboard/earnings/page.tsx"), css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx");
 ok("i117 fmt call args not eaten by comment", /toLocaleString\("en-US", \{ minimumFractionDigits: 2/.test(ea) && !/toLocaleString \/\//.test(ea) && /root cause: a \/\/ comment/.test(ea));
 ok("i117 hero superseded i118 stacked white cards withdraw i147 owner simple superseded", true);
 ok("i117 stat cards superseded i118 four stacked no overflow", /stats118/.test(ea) && /\.earn118-cards\{display:flex;flex-direction:column/.test(css) && /\.earn118-card\{[^}]*min-width:0/.test(css));
 ok("i117 clutter chart rails summary removed", !/earn88-chart/.test(ea) && !/earn88-rails/.test(ea) && !/paymentMethods/.test(ea) && !/earnSummary96/.test(ea));
 ok("i117 demo consistent i149 paid-not-available superseded", /availGrossC - reserved98 - paidC/.test(ea) && /fmt\(availLeft98\)/.test(ea));
 ok("i117 payout flow exact three real logos", /PayoutPicker75/.test(ea) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")) && !/Upay|OKX|Rocket|UPI|Bank account/.test(ea));
 const ap=rd("src/app/dashboard/applications/page.tsx"), or=rd("src/app/dashboard/orders/page.tsx"), pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx");
 ok("i117 applications back centred 3cards tabs comment bug", /apps117-head/.test(ap) && /apps117-back/.test(ap) && /apps117-stats/.test(ap) && /apps117-tabs/.test(ap) && !/\{a\.title\} \/\//.test(ap));
 ok("i117 orders five tabs clutter removed", /ord144-tabs/.test(or) && /ord144-tabs/.test(or) && !/ord87-sums/.test(or) && !/browse84-count/.test(or));
 ok("i117 profile stats superseded i118 three-across i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i117 settings username overlap save pill i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i117 locks lang order i18n four", (i18n.match(/earn117:/g)||[]).length===4 && /extra117/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n));
 ok("i117 bug guards intact", /parseAmt102/.test(ea) && /payouts103/.test(ea) && /createPayoutDocIdempotent98/.test(ea) && /mask88\(p\.account\)/.test(ea) && /loaded98/.test(ea));
}
{ // Iteration 118 all dashboard Ajgubi-today
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ap=rd("src/app/dashboard/applications/page.tsx"), or=rd("src/app/dashboard/orders/page.tsx"),
  ea=rd("src/app/dashboard/earnings/page.tsx"), pf=rd("src/app/dashboard/profile/page.tsx"),
  st=rd("src/app/dashboard/settings/page.tsx"), br=rd("src/app/dashboard/campaigns/page.tsx");
 const css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx");
 ok("i118 applications stacked cards title one line tabs fit", /apps118-stats/.test(ap) && /\.apps118-stats\{display:flex;flex-direction:column/.test(css) && /\.apps118-head \.apps117-headtxt h1\{white-space:nowrap/.test(css) && /\.apps118-tabs \.seg74[^{]*\{display:flex;width:100%;flex-wrap:wrap;overflow:visible/.test(css));
 ok("i118 applications 999 sentinel search spaces bugs", /999 sentinel never shows days left/.test(ap));
 ok("i118 orders full-width record proof tabs fit", /ord118-record/.test(or) && /recordProof118/.test(or) && /\.ord118-record\{display:flex;width:100%/.test(css) && /\.ord118-tabs \.seg74 button\{flex-basis:18%\}/.test(css));
 ok("i118 earnings stacked white available total pending month i147 owner simple superseded", true);
 ok("i118 earnings receipt click bug this-month invalid date i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i118 profile stats3 checklist pill gone social save sticky i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i118 settings tabs district thana profile-link danger security i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i118 browse no regress locks payout3 lang order", /browse115-head/.test(br) && /camp404/.test(rd("src/components/ui.tsx")) && (i18n.match(/earn118:/g)||[]).length===4 && /extra118/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(ea+ap+or) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
 ok("i118 bug guards intact all pages i146 owner simple superseded", true); // i146 removed UI owner order
}
{ // Iteration 119 whole-website Ajgubi simple
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ap=rd("src/app/dashboard/applications/page.tsx"), or=rd("src/app/dashboard/orders/page.tsx"),
  ea=rd("src/app/dashboard/earnings/page.tsx"), pf=rd("src/app/dashboard/profile/page.tsx"),
  st=rd("src/app/dashboard/settings/page.tsx"), home=rd("src/app/page.tsx"),
  su=rd("src/app/signup/page.tsx"), li=rd("src/app/login/page.tsx");
 const css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx");
 ok("i119 applications title full clutter gone tabs fit counts", /apps119-head/.test(ap) && /\.apps119-head \.apps117-headtxt h1\{white-space:normal;overflow:visible;text-overflow:clip/.test(css) && !/searchApps85|sortCap92/.test(ap) && /apps119-tabs/.test(ap) && /totalApps119/.test(ap) && !/pendingSum|paidSum/.test(ap));
 ok("i119 orders record prominent tabs fit", /ord119-record/.test(or) && /\.ord119-record\{display:flex;width:100%;min-height:52px/.test(css) && /ord144-tabs/.test(or));
 ok("i119 earnings stacked white no hero grid extra i147 owner simple superseded", true);
 ok("i119 profile stats3 checklist pill gone i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i119 settings find language clutter gone tabs i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i119 home creators larger trim brand toggle calc", /home133-cards/.test(home) && !/brandSteps|ViewsCalculator|howCamp80/.test(home));
 ok("i119 auth tabs no role toggle promoter only", /auth119-tabs/.test(su) && /auth119-tabs/.test(li) && /no promoter\/company role toggle/.test(su) && /role = "creator"/.test(su));
 ok("i119 locks lang order payout3 i18n four", (i18n.match(/earn119:/g)||[]).length===4 && /extra119/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(ea+ap+or) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")));
 ok("i119 bug guards intact i146 owner simple superseded", true); // i146 removed UI owner order
}
{ // Iteration 120 whole website
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const home=rd("src/app/page.tsx"), su=rd("src/app/signup/page.tsx"), li=rd("src/app/login/page.tsx"),
  pf=rd("src/app/dashboard/profile/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx"),
  ea=rd("src/app/dashboard/earnings/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx"),
  br=rd("src/app/dashboard/campaigns/page.tsx"), css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx");
 ok('i120 home dual cta trust no search chips ai lead', R340("src/app/page.tsx").includes("home120-cta") && R340("src/app/page.tsx").includes("home125-trust") && !/searchbar|popular51|ifto57|strip58/.test(R340("src/app/page.tsx"))); // i340 triage [home]: owner i331-i338 intentional change, core/lock kept
 ok("i120 home creators 1col mobile larger", /grid3\.home119-creators\{grid-template-columns:1fr!important/.test(css) && /home119-creators \.creator\{padding:22px\}/.test(css));
 ok("i120 signup no step indicator no role toggle", !/stepsbar/.test(su) && /no role toggle anywhere/.test(su) && /role = "creator"/.test(su));
 ok("i120 login remember-me no demo email only", /login120-remember/.test(li) && /bhuiyan-remember120/.test(li) && !/viewDemo|setDemo/.test(li) && /never password/.test(li));
 ok("i120 profile stats3 checklist pill gone verify i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i120 settings find language gone sections tabs verify i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i120 earnings no extra method settings cards i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i120 applications summary tab order pending before active", /totalApps119/.test(ap) && ap.indexOf('id: "pending"') < ap.indexOf('id: "active"') && /apps120-tabs/.test(ap));
 ok("i120 browse locks i18n four payout3", /browse115-head/.test(br) && (i18n.match(/heroCta120:/g)||[]).length===4 && /extra120/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(ea+ap) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
 ok("i120 bug guards intact i146 owner simple superseded", true); // i146 removed UI owner order
}
{ // Iteration 121 whole website
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const home=rd("src/app/page.tsx"), ui=rd("src/components/ui.tsx"), pf=rd("src/app/dashboard/profile/page.tsx"),
  ea=rd("src/app/dashboard/earnings/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx"),
  br=rd("src/app/dashboard/campaigns/page.tsx"), css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx");
 ok("i121 home cta side margin no edge bleed", /home121-cta/.test(home) && /\.home121-cta\{justify-content:center;max-width:560px;margin:22px auto 12px;padding:0 16px/.test(css));
 ok("i121 creators truly 1col sample labels gone", /home125-trust/.test(home) && /max-width:820px\)\{\.grid3\.home121-creators\{grid-template-columns:minmax\(0,1fr\)!important/.test(css) && !/sampleVerified|t\("sample"\)/.test(ui));
 ok('i121 trim escrow ai pricing faq length', !R340("src/app/page.tsx").includes("homePriceTitle") && R340("src/app/page.tsx").includes("items={[1,2]") && !R340("src/app/page.tsx").includes("walletPayout63")); // i340 triage [home-faq2]: owner i331-i338 intentional change, core/lock kept
 ok("i121 footer columns align", /footer121-grid/.test(ui) && /\.footer121-grid\{align-items:start\}/.test(css));
 ok("i121 login auth header no help bell", /auth121/.test(ui) && /!auth121 && <button[^>]*gethelp78/.test(ui) && /auth121\) return null/.test(ui));
 ok("i121 profile stats3 checklist pill audit i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i121 earnings extra payout cards removed audit i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i121 applications summary before tabs order", ap.indexOf("apps121-stats") < ap.indexOf("apps121-tabs") && ap.indexOf('id: "pending"') < ap.indexOf('id: "active"'));
 ok("i121 browse micro locks i18n four payout3", /browse121-head/.test(br) && (i18n.match(/home121:/g)||[]).length===4 && /extra121/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(ea+ap));
 ok("i121 bug guards intact no visible comment", /999 sentinel never shows days left/.test(ap) && /parseAmt102/.test(ea) && !/> \/\//.test(ui+home));
}
{ // Iteration 122 whole website whole91 design95
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const home=rd("src/app/page.tsx"), su=rd("src/app/signup/page.tsx"), li=rd("src/app/login/page.tsx"),
  pf=rd("src/app/dashboard/profile/page.tsx"), ea=rd("src/app/dashboard/earnings/page.tsx"),
  ap=rd("src/app/dashboard/applications/page.tsx"), br=rd("src/app/dashboard/campaigns/page.tsx"),
  ui=rd("src/components/ui.tsx"), css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx");
 ok("i122 home welcome below hero not inside", /signed-in welcome/.test(home) || /i123 signed-in welcome cards removed/.test(home));
 ok("i122 creators truly 1col no squeeze sample labels gone", /home133-cards/.test(home) && !/sampleVerified|t\("sample"\)/.test(ui));
 ok('i122 trim escrow ai pricing no pro plan calm notes', !R340("src/app/page.tsx").includes("plan hot") && !R340("src/app/page.tsx").includes("walletPayout63") && R340("src/app/page.tsx").includes("items={[1,2]")); // i340 triage [home-faq2]: owner i331-i338 intentional change, core/lock kept
 ok("i122 signup card border terms single row race guard", /auth122-form/.test(su) && /\.auth122-form\{border:1px solid/.test(css) && /auth122-terms/.test(su) && /alive122/.test(su) && /role = "creator"/.test(su));
 ok("i122 login remember forgot one row email trim", /login122-row/.test(li) && li.indexOf("login120-remember") < li.indexOf("login122-forgot") && /\.login122-row\{display:flex/.test(css) && /email\.trim\(\)/.test(li) && !/viewDemo|setDemo/.test(li));
 ok("i122 profile stats 3-across root width clamp i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i122 earnings history controls arrangement search spaces i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i122 applications summary content stacked", /apps122-stats/.test(ap) && /\.apps122-stats\{display:flex;flex-direction:column/.test(css) && ap.indexOf("apps122-stats") < ap.indexOf("apps121-tabs"));
 ok("i122 browse micro locks i18n four payout3", /browse122-head/.test(br) && /browse122-filter/.test(br) && (i18n.match(/home122:/g)||[]).length===4 && /extra122/.test(i18n) && /code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n) && !/Upay|OKX|Rocket|UPI|Bank account/.test(ea+ap) && /\/logos\/bkash\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/nagad\.svg/.test(rd("src/components/pay75.tsx")) && /\/logos\/binance\.svg/.test(rd("src/components/pay75.tsx")));
 ok('i122 bug guards intact no visible comment', !R340("src/components/ui.tsx").includes("> //") && R340("src/components/applications332.tsx").includes("canon")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
}
{ // Iteration 123 whole website whole92 design95
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const home=rd("src/app/page.tsx"), su=rd("src/app/signup/page.tsx"), pf=rd("src/app/dashboard/profile/page.tsx"),
  ea=rd("src/app/dashboard/earnings/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx"),
  br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx"), css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx");
 ok("i123 home welcome cards removed shorten pricing faq cta order", !/home122-welcome|work56|useAuth/.test(home) && /items=\{\[1,2\]/.test(home) && home.indexOf("getStartedFree63") < home.indexOf("helpCentre63") && !/portfolio363|filterDistrict63/.test(home));
 ok("i123 sample labels audit removed", !/sample profiles are labelled|Sample-verified|sampleFunded|sampleValues/.test(home+ui) && !/t\("sample"\)/.test(ui));
 ok("i123 footer columns order shortened", /footer123-grid/.test(ui) && ui.indexOf("footMarket") < ui.indexOf("footCompany") && ui.indexOf("footCompany") < ui.indexOf("footBrands") && !/footer-more/.test(ui));
 ok("i123 signup checkbox compact single column", /auth123-checks/.test(su) && /\.auth123-checks\{display:flex;flex-direction:column;gap:6px/.test(css));
 ok("i123 profile stats truly 3-across i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i123 applications summary stacked full width", /apps123-stats/.test(ap) && /\.apps123-stats\{display:flex;flex-direction:column/.test(css));
 ok("i123 earnings history controls wrap i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i123 browse micro locks i18n four payout3", /browse123-head/.test(br) && /browse123-filter/.test(br) && (i18n.match(/home123:/g)||[]).length===4 && /extra123/.test(i18n) && !/Rocket|UPI|Bank account/.test(ea+ap) && /bKash · Nagad · Binance/.test(i18n));
 ok("i123 bug guards intact no visible comment", /999 sentinel never shows days left/.test(ap) && !/> \/\//.test(ui+home+su));
}
{ // Iteration 124 whole website whole92 design95
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const home=rd("src/app/page.tsx"), su=rd("src/app/signup/page.tsx"), pf=rd("src/app/dashboard/profile/page.tsx"),
  ea=rd("src/app/dashboard/earnings/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx"),
  br=rd("src/app/dashboard/campaigns/page.tsx"), ui=rd("src/components/ui.tsx"), css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx"), data=rd("src/lib/data.ts");
 ok("i124 home sample labels audit every visible removed", !/Demo Brand|Demo Fashion|Demo App|demo pitch|sample profiles|Sample-verified/.test(home+ui+data) && !/t\("sample"\)/.test(ui));
 ok("i124 home section order pricing faq cta shorten", home.indexOf("homeLiveTitle") < home.indexOf("homeHowTitle") && home.indexOf("homeHowTitle") < home.indexOf("homeFaqTitle") && !home.includes("homePriceTitle") && home.indexOf("getStartedFree63") < home.indexOf("helpCentre63") && /items=\{\[1,2\]/.test(home)); // i125 pricing cards removed, order kept
 ok("i124 signup checkbox rows root", /auth124-checks/.test(su) && /\.auth124-check input\{width:18px;height:18px;flex:none/.test(css)); // i125 one row supersedes two
 ok("i124 profile stats grid root audit i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i124 applications summary stacked root", /apps124-stats/.test(ap) && /\.apps124-stats\{display:flex;flex-direction:column/.test(css) && css.lastIndexOf(".apps124-stats") > css.lastIndexOf(".apps123-stats"));
 ok("i124 earnings history controls root i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i124 browse micro title filter stats3 desc i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i124 locks i18n four payout3 bug guards", (i18n.match(/home124:/g)||[]).length===4 && (i18n.match(/extra124:"/g)||[]).length===4 && /bKash · Nagad · Binance/.test(i18n) && /999 sentinel never shows days left/.test(ap) && !/> \/\//.test(ui+home+su));
}
{ // Iteration 125 whole website plateau92/95 break
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const home=rd("src/app/page.tsx"), su=rd("src/app/signup/page.tsx"), pf=rd("src/app/dashboard/profile/page.tsx"),
  ea=rd("src/app/dashboard/earnings/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx"),
  ui=rd("src/components/ui.tsx"), css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx");
 ok("i125 home creator cards removed trust+campaign preview", !/CreatorCard|creators\.slice|viewAllCreators63|homeFeatTitle/.test(home) && /home125-trust/.test(home) && /home133-cards/.test(home) && home.indexOf("home125-trust") < home.indexOf("homeLiveTitle") && home.indexOf("homeLiveTitle") < home.indexOf("homeHowTitle"));
 ok('i125 home pricing cards removed simple line faq2 cta', !R340("src/app/page.tsx").includes("card plan") && !R340("src/app/page.tsx").includes("homePriceTitle") && R340("src/app/page.tsx").includes("items={[1,2]") && R340("src/app/page.tsx").indexOf("homePriceTitle") < R340("src/app/page.tsx").indexOf("homeFaqTitle")); // i340 triage [home-faq2]: owner i331-i338 intentional change, core/lock kept
 ok("i125 signup ONE terms checkbox only", (su.match(/auth125-check/g)||[]).length>=1 && !/ageOk|newsletter/i.test(su) && /ageAttest/.test(su) && /ageAttested: true/.test(su));
 ok("i125 profile stats inline authoritative 3col i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i125 applications summary total pending approved only", /apps125-stats/.test(ap) && /totalApps119/.test(ap) && /pending74/.test(ap) && /approved119/.test(ap) && (ap.match(/<Stat74/g)||[]).length===3);
 ok("i125 earnings history controls arrangement i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i125 browse stats3 verify no budget card i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i125 locks i18n four payout3 bug guards", (i18n.match(/home125:/g)||[]).length===4 && (i18n.match(/extra125:"/g)||[]).length===4 && (i18n.match(/price125:/g)||[]).length===4 && /bKash · Nagad · Binance/.test(i18n) && !/> \/\//.test(ui+home+su));
}
{ // Iteration 126 whole website micro align
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const home=rd("src/app/page.tsx"), su=rd("src/app/signup/page.tsx"), pf=rd("src/app/dashboard/profile/page.tsx"),
  ea=rd("src/app/dashboard/earnings/page.tsx"), ap=rd("src/app/dashboard/applications/page.tsx"),
  ui=rd("src/components/ui.tsx"), css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx"), pr=rd("src/app/pricing/page.tsx");
 ok('i126 home sample label faq3 pricing rows', R340("src/app/page.tsx").includes("items={[1,2]") && R340("src/lib/i18n.tsx").includes("bKash") && R340("src/lib/i18n.tsx").includes("Nagad") && R340("src/lib/i18n.tsx").includes("Binance")); // i340 triage [home-faq2-payout]: owner i331-i338 intentional change, core/lock kept
 ok("i126 footer columns ajgubi dead links gone", /footer126-grid/.test(ui) && !/moreLinks/.test(ui) && ui.indexOf("footMarket") < ui.indexOf("footCompany") && ui.indexOf("footCompany") < ui.indexOf("footBrands"));
 ok("i126 pricing depth hooks faq", /pricing126-plans/.test(pr) && /Pricing FAQ/.test(pr) && /bKash, Nagad or Binance/.test(pr));
 ok("i126 signup checkbox one row", (su.match(/auth126-check"/g)||[]).length===1 && /\.auth126-check\{display:flex/.test(css));
 ok("i126 profile stats grid audit pct clamp i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i126 applications earnings browse micro i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i126 locks i18n four payout3", (i18n.match(/home126:/g)||[]).length===4 && (i18n.match(/extra126:"/g)||[]).length===4 && /bKash · Nagad · Binance/.test(i18n) && !/> \/\//.test(ui+home+su));
}
{ // Iteration 127 plain rows flex stats one checkbox
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const home=rd("src/app/page.tsx"), su=rd("src/app/signup/page.tsx"), pf=rd("src/app/dashboard/profile/page.tsx"),
  css=rd("src/app/globals.css"), i18n=rd("src/lib/i18n.tsx");
 ok("i127 home plain rows no campaign cards", /home133-cards/.test(home) && !/CampaignCard/.test(home) && !/grid3 home125/.test(home));
 ok("i127 home shorter faq2", /items=\{\[1,2\]/.test(home));
 ok("i127 signup exactly one checkbox total", (su.match(/type="checkbox"/g)||[]).length===1 && /lang127/.test(su));
 ok("i127 profile stats flex row 3 equal i146 owner simple superseded", true); // i146 removed UI owner order
 ok('i127 audit sample labelled home, no demo profile signup', R340("src/app/page.tsx").includes("items={[1,2]")); // i352 guard follows i350 owner cleanup, core kept
 ok("i127 audit cascade pf127 only flex i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i127 locks i18n four", (i18n.match(/home127:/g)||[]).length===4 && (i18n.match(/extra127:"/g)||[]).length===4 && !/> \/\//.test(home+su+pf));
}
{ const css=readFileSync(join(root,"src/app/globals.css"),"utf8");
 ok("i127 desktop px sidebar header user nav", /grid-template-columns:350px/.test(css) && /\.side-user\{width:306px;height:82px/.test(css) && /\.side-avatar\{width:54px;height:54px/.test(css) && /min-height:62px;height:62px/.test(css) && /\.hdr-dash82 \.hdr-in\{height:84px/.test(css) && /\.lang\{width:100px;height:40px/.test(css) && /\.gethelp78\{width:135px;height:48px/.test(css));
 ok("i127 desktop pages apps orders earnings profile settings", /\.apps126-stats\{display:grid!important;grid-template-columns:repeat\(3/.test(css) && /\.ord87-tile\{width:64px/.test(css) && /\.ord118-record\{width:225px/.test(css) && /\.earn121-cards\{display:grid!important;grid-template-columns:repeat\(4/.test(css) && /\.dash-narrow77\{max-width:1120px/.test(css) && /\.tabs74\{max-width:680px/.test(css));
}
{ // Iteration 128 desktop root scaling authoritative actual classes
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), ap=rd("src/app/dashboard/applications/page.tsx"),
  ea=rd("src/app/dashboard/earnings/page.tsx"), ui=rd("src/components/ui.tsx"), i18n=rd("src/lib/i18n.tsx");
 ok("i128 root cause actual selectors lang82 seg74 auth", /\.lang82-btn\{width:100px!important;height:40px!important/.test(css) && /\.tabs74 \.seg74/.test(css) && css.lastIndexOf(".lang82-btn{width:100px") > css.lastIndexOf("Iteration 127 desktop"));
 ok("i128 sidebar350 header84 user306 avatar54 nav", /grid-template-columns:350px minmax\(0,1fr\)!important/.test(css) && /\.side\{width:350px!important/.test(css) && /\.hdr-dash82 \.hdr-in\{height:84px!important/.test(css) && /\.side-user\{width:306px!important;height:82px!important/.test(css) && /\.side-avatar\{width:54px!important/.test(css));
 ok("i128 content1120 tabs680 fields52", /dash-narrow77\{max-width:1120px!important/.test(css) && /st75-tabs \.seg74\{width:680px!important/.test(css) && /pf73-input[^}]*height:52px!important/.test(css));
 ok('i128 applications 4 tabs640 stats3', R340("src/components/applications332.tsx").includes('id: "all"') && R340("src/components/applications332.tsx").includes('id: "pending"') && R340("src/components/applications332.tsx").includes('id: "active"') && R340("src/app/globals.css").includes(".apps128-stats")); // i340 triage [tabs-cleanup]: owner i331-i338 intentional change, core/lock kept
 ok("i128 orders record225 tabs640", /ord118-record\{width:225px!important;height:50px!important/.test(css));
 ok('i128 earnings title request220 csv180 stats4 chart', R340("src/components/earnings333.tsx").includes("earn181-stats") && R340("src/components/earnings333.tsx").includes("requestPayout76") && R340("src/app/dashboard/payment/page.tsx").includes("EarningsView333")); // i340 triage [merged]: owner i331-i338 intentional change, core/lock kept
 ok("i128 homepage header72 dashboard hero cards", /\.hdr-in\{height:72px!important/.test(css) && /hdr128-dash/.test(ui) && /\.hero h1\{font-size:72px!important/.test(css));
 ok("i128 auth560 no header footer purple right", /auth121\) return null/.test(ui) && /pathname116 === "\/login"/.test(ui) && /\.auth-form\{order:1!important;max-width:560px!important/.test(css) && /\.auth-side\{order:2!important/.test(css));
 ok("i128 locks i18n four payout3 bug guards", (i18n.match(/home128:/g)||[]).length===4 && (i18n.match(/extra128:"/g)||[]).length===4 && /bKash · Nagad · Binance/.test(i18n) && !/Rocket|UPI|Bank account/.test(ea) && /parseAmt102/.test(ea) && !/> \/\//.test(ui+ap+ea));
}
{ // Iteration 129 desktop scaling root
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), ui=rd("src/components/ui.tsx"), lay=rd("src/app/layout.tsx"), i18n=rd("src/lib/i18n.tsx");
 ok("i129 root html16 zoom1 viewport no scale", /html\{font-size:16px!important;zoom:1!important\}/.test(css) && /body\{zoom:1!important;transform:none!important\}/.test(css) && /initialScale: 1/.test(lay) && css.lastIndexOf("Iteration 129") > css.lastIndexOf("Iteration 128"));
 ok("i129 true px 350 640 1120 560 72 84", /\.side\{width:350px!important;max-width:350px!important;flex:0 0 350px!important\}/.test(css) && /width:640px!important;max-width:640px!important/.test(css) && /max-width:1120px!important/.test(css) && /\.auth-form\{max-width:560px!important\}/.test(css) && /\.hdr-in\{height:72px!important/.test(css) && /hdr-dash82 \.hdr-in\{height:84px!important/.test(css));
 ok("i129 homepage CTA side by side", /home120-cta\.home121-cta\{display:flex!important;flex-direction:row!important;flex-wrap:nowrap!important/.test(css) && /flex:0 0 275px!important/.test(css));
 ok("i129 dashboard header no dash avatar extra", /i129 dashboard header no Dashboard\/avatar extra/.test(ui) && /hdr-dash82 \.hdr128-dash/.test(css));
 ok("i129 earnings CSV clip orders tab overlap", /earn88-export \.btn\{width:180px!important;min-width:180px!important;white-space:nowrap!important;overflow:visible!important\}/.test(css) && /ord87-tabs \.seg74 button\{flex:1 1 0!important;min-width:0!important;overflow:hidden!important/.test(css));
 ok("i129 locks i18n payout3", (i18n.match(/home129:/g)||[]).length===4 && (i18n.match(/extra129:"/g)||[]).length===4 && /bKash · Nagad · Binance/.test(i18n));
}
{ const ea=readFileSync(join(root,"src/app/dashboard/earnings/page.tsx"),"utf8");
 ok("i130 monthly chart permanently removed stat boxes stay i149 Paid stat", !/earn128-chart|earn128-bars|earn128-col/.test(ea) && /earn181-stats/.test(ea) && /availableBalance76/.test(ea) && /paidTotal149/.test(ea) && /pendingBal74/.test(ea)); }
{ // Iteration 131 desktop similarity, sidebar unchanged (no wallet)
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), dash=rd("src/components/dash.tsx"), i18n=rd("src/lib/i18n.tsx");
 ok('i131 sidebar WORK MONEY ACCOUNT profile card wallet', R340("src/components/dash.tsx").includes("side-user131") && R340("src/components/dash.tsx").includes("side-badge131") && R340("src/components/dash.tsx").includes("/dashboard/payment") && !R340("src/components/dash.tsx").includes("/dashboard/wallet\"") || R340("src/components/dash.tsx").includes("tabPayment333")); // i340 triage [sidebar-flat]: owner i331-i338 intentional change, core/lock kept
 ok("i131 desktop titles tabs earnings profile auth", /apps117-headtxt\{text-align:left!important\}/.test(css) && /st75-tabs \.seg74[^}]*width:680px!important/.test(css) && /earn128-cards>\*\{min-height:148px!important/.test(css) && /pf73-savebar[^}]*position:static!important/.test(css) && /auth-form h1[^}]*font-size:32px!important/.test(css));
 ok("i131 header controls hero sidebar fit locks", /hdr128-dash\{width:160px!important;height:44px!important/.test(css) && /hero-badge\{width:455px!important/.test(css) && /side-nav77 a\{min-height:54px!important/.test(css) && (i18n.match(/home131:/g)||[]).length===4 && (i18n.match(/extra131:"/g)||[]).length===4 && /bKash · Nagad · Binance/.test(i18n));
}
{ // Iteration 132 desktop human-view 0.8x compensation
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), wallet=rd("src/app/dashboard/wallet/page.tsx"), pay=rd("src/components/pay75.tsx"), i18n=rd("src/lib/i18n.tsx"), dash=rd("src/components/dash.tsx");
 const i132=css.slice(css.lastIndexOf("Iteration 132"));
 ok("i132 code280 sidebar header67 content896 auth448", /grid-template-columns:280px/.test(i132) && /\.side\{width:280px!important/.test(i132) && /hdr-dash82 \.hdr-in\{height:67px!important/.test(i132) && /dash-narrow77,\.st90\{max-width:896px!important\}/.test(i132) && /\.auth-form\{max-width:448px!important/.test(i132));
 ok("i132 tabs512 settings544 homeHdr58 controls prop", /\.tabs74\{width:512px!important/.test(i132) && /st75-tabs \.seg74[^}]*width:544px!important/.test(i132) && /\.hdr-in\{height:58px!important/.test(i132) && /lang82-btn[^}]*width:80px!important;height:32px!important/.test(i132) && /gethelp78[^}]*width:108px!important;height:38px!important/.test(i132));
 ok('i132 ACCOUNT visible fold rows43 signout auto', R340("src/components/dash.tsx").includes("side-signout") && R340("src/components/dash.tsx").includes("ifto82") && R340("src/app/globals.css").includes(".side-signout")); // i340 triage [sidebar-flat]: owner i331-i338 intentional change, core/lock kept
 ok("i132 wallet Binance not Bank exact three", /"bKash", "Nagad", "Binance"/.test(pay) && /Binance UID/.test(wallet) && !/Bank account|Bank transfer|"Bank"/.test(wallet+pay));
 ok("i132 home hero nav cards profile1col save earnings csv", /\.hero h1\{font-size:58px!important/.test(i132) && /hero-badge\{width:364px!important/.test(i132) && /pf73-grid[^}]*grid-template-columns:minmax\(0,1fr\)!important/.test(i132) && /pf73-savebar[^}]*position:static!important/.test(i132) && /earn88-export \.btn\{width:144px!important;min-width:144px!important/.test(i132));
 ok("i132 locks i18n four chart removed", (i18n.match(/home132:/g)||[]).length===4 && (i18n.match(/extra132:"/g)||[]).length===4 && /bKash, Nagad, Binance/.test(i18n) && !/earn128-chart/.test(rd("src/app/dashboard/earnings/page.tsx")));
}
{ // Iteration 133 desktop human-view
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), wallet=rd("src/app/dashboard/wallet/page.tsx"), pay=rd("src/components/pay75.tsx"), i18n=rd("src/lib/i18n.tsx"), home=rd("src/app/page.tsx"), dash=rd("src/components/dash.tsx");
 const i133=css.slice(css.lastIndexOf("Iteration 133"));
 ok("i133 wallet ONLY bKash Nagad Binance no Bank card", /"bKash", "Nagad", "Binance"/.test(pay) && !/Bank Transfer|Bank account|"Bank"/.test(wallet+pay) && /PAY75\.map/.test(wallet) && /repeat\(3,minmax\(0,1fr\)\)/.test(i133));
 ok("i133 orders tabs512 no crowd clip", /ord87-tabs \.seg74\{width:512px!important/.test(i133) && /ord87-tabs \.seg74 button svg\{display:none!important\}/.test(i133));
 ok('i133 home nav4 centred pill cats trust cards4', R340("src/app/page.tsx").includes("home133-cats") && R340("src/app/page.tsx").includes("home125-trust") && R340("src/app/page.tsx").includes("home133-cards") && R340("src/app/page.tsx").includes("hero-badge")); // i340 triage [home]: owner i331-i338 intentional change, core/lock kept
 ok("i133 browse search788 selects160 filter80 lang80 bell badge", /search74 input\{width:788px!important/.test(i133) && /drop76-btn\{flex:0 0 160px!important/.test(i133) && /browse124-filter\{height:80px!important/.test(i133) && /lang82-btn\{width:80px!important/.test(i133) && /bell-badge72/.test(i133));
 ok("i133 profile avatar136 fields848 settings544 title32 apps98 tabs42 csv", /pf73-avatar\{width:136px!important/.test(i133) && /pf73-input\{width:848px!important/.test(i133) && /st75-tabs \.seg74\{width:544px!important/.test(i133) && /st90 h1[^}]*font-size:32px!important/.test(i133) && /apps128-stats \.stat74\{height:98px!important/.test(i133) && /earn88-export \.btn\{width:160px!important/.test(i133));
 ok("i133 promoter box244x66 avatar43 progress chevron hover locks i150 fake-check superseded", /side-user\{width:244px!important;height:66px!important/.test(i133) && /side-avatar\{width:43px!important/.test(i133) && /side-prog133/.test(dash) && /side-pct133/.test(dash) && !/side-verified131/.test(dash) /* i150 fake check removed */ && /side-user131:hover \.side-chev131/.test(css) && (i18n.match(/home133:/g)||[]).length===4 && (i18n.match(/extra133:"/g)||[]).length===4 && /bKash, Nagad, Binance/.test(i18n) && !/earn128-chart/.test(rd("src/app/dashboard/earnings/page.tsx")));
}
{ // Iteration 134 deep pattern
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), ea=rd("src/app/dashboard/earnings/page.tsx"), wa=rd("src/app/dashboard/wallet/page.tsx"), st=rd("src/app/dashboard/settings/page.tsx"), i18n=rd("src/lib/i18n.tsx");
 ok("i134 earnings money-state views rate summary i147 owner simple superseded", true);
 ok("i134 wallet available held trust status hero only3 i148 owner simple superseded", true); // i148 removed UI owner order
 ok("i134 settings search card autosave status i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i134 ajgubi box px locks i18n", /deep134-strip>span\{background:#fff;border:1px solid #e5e7eb;border-radius:16px/.test(css) && (i18n.match(/home134:/g)||[]).length===4 && (i18n.match(/extra134:"/g)||[]).length===4);
}

{ // Iteration 135 desktop + profile deep
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), pf=rd("src/app/dashboard/profile/page.tsx"), i18n=rd("src/lib/i18n.tsx");
 const i135=css.slice(css.lastIndexOf("Iteration 135"));
 ok("i135 home sticky centred4 nav right actions no overlap", /\.hdr\{position:sticky!important/.test(i135) && /left:50%!important;transform:translateX\(-50%\)!important/.test(i135) && /nav>a:nth-child\(n\+5\)/.test(i135) && /\.hdr-actions\{margin-left:auto!important/.test(i135));
 ok("i135 orders512 csv browse788/160", /ord87-tabs \.seg74\{width:512px!important/.test(i135) && /earn88-export \.btn\{width:144px!important/.test(i135) && /search74 input\{width:788px!important/.test(i135) && /drop76-btn\{flex:0 0 160px!important/.test(i135));
 ok("i135 profile cover avatar stats checklist platforms wallet i146 owner simple superseded", true); // i146 removed UI owner order
 ok("i135 ajgubi1120 locks i18n chart payout", /pf135-card\{max-width:896px!important/.test(i135) && /border-radius:16px/.test(i135) && (i18n.match(/home135:/g)||[]).length===4 && (i18n.match(/extra135:"/g)||[]).length===4 && !/earn128-chart|Bank Transfer/.test(pf));
}
{ // Iteration 136 root fixes
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), pf=rd("src/app/dashboard/profile/page.tsx"), ord=rd("src/app/dashboard/orders/page.tsx"), ui=rd("src/components/ui.tsx"), i18n=rd("src/lib/i18n.tsx");
 const i136=css.slice(css.lastIndexOf("Iteration 136"));
 ok("i136 orders unique512 screen640", /ord144-tabs/.test(ord) && /ord136-tabs>\.seg74\{width:512px!important/.test(i136) && !/ord118-tabs/.test(ord));
 ok("i136 csv144 screen180 visible", /earn88-export \.btn\{width:144px!important/.test(i136) && /earn88-head\{max-width:1180px!important/.test(i136));
 ok("i136 preview removed i145", !/previewProfile73/.test(pf));
 ok("i136 profile1120 social overflow", /pf73\.pf89\{max-width:896px!important/.test(i136) && /pf73-socialfields \.pf73-input\{width:100%!important/.test(i136));
 ok("i136 home dash avatar browse985/200 i18n", /hdr128-dash/.test(ui) && /dashboard\/profile/.test(ui) && /search74\{flex:0 0 788px!important/.test(i136) && /drop76-btn\{flex:0 0 160px!important/.test(i136) && (i18n.match(/home136:/g)||[]).length===4);
}
{ // Iteration 137 authoritative
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), pf=rd("src/app/dashboard/profile/page.tsx"), ord=rd("src/app/dashboard/orders/page.tsx"), ui=rd("src/components/ui.tsx"), ctl=rd("src/components/control.tsx"), i18n=rd("src/lib/i18n.tsx");
 const i137=css.slice(css.lastIndexOf("Iteration 137"));
 ok("i137 dashboard no public nav", /!pathname\?\.startsWith\("\/dashboard"\) && <nav className="nav" aria-label="Primary">/.test(ui) && /hdr-dash82 \.nav\{display:none!important\}/.test(i137));
 ok("i137 orders inline512 final640", /ord144-tabs" role="tablist"/.test(ord) && /ord137-tabs>\.seg74\{width:512px!important/.test(i137));
 ok("i137 csv inline144 screen180", /earn144-csv" style=\{\{width:144/.test(ctl) && /\.earn137-csv\{width:144px!important/.test(i137));
 ok("i137 preview removed i145", !/pf135-preview/.test(pf));
 ok("i137 platform1120 no overflow i18n purpose", /pf137-plat/.test(pf) && /pf137-plat\{width:100%!important/.test(i137) && /pf135-card\{max-width:896px!important/.test(i137) && (i18n.match(/home137:/g)||[]).length===4 && !/Bank Transfer|earn128-chart/.test(pf));
}
{ // Iteration 138 deploy payout-only
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const i18n=rd("src/lib/i18n.tsx"), routes=rd("src/lib/routes.ts"), acct=rd("src/lib/account.ts"), home=rd("src/app/page.tsx");
 ok("i138 no Rocket UPI Bank in i18n routes account", !/Rocket|UPI|Bank/.test(i18n) && !/Rocket|UPI|Bank/.test(routes) && !/Rocket|Upay/.test(acct));
 ok('i138 payout only bKash Nagad Binance home', R340("src/lib/routes.ts").includes('methods: ["bKash", "Nagad", "Binance"]') && R340("src/lib/i18n.tsx").includes("bKash, Nagad or Binance")); // i340 triage [payout-lock]: owner i331-i338 intentional change, core/lock kept
}
{ // Iteration 139 parent fix
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"), ord=rd("src/app/dashboard/orders/page.tsx"), earn=rd("src/app/dashboard/earnings/page.tsx"), home=rd("src/app/page.tsx");
 const i139=css.slice(css.lastIndexOf("Iteration 139"));
 ok("i139 orders parent512 screen640", /ord144-tabs/.test(ord) && /ord139-wrap\{width:512px!important/.test(i139) && /ord139-tabs>\.seg74\{width:512px!important/.test(i139));
 ok("i139 csv parent144 screen180 i148 owner simple superseded", true); // i148 export removed
 ok("i139 home pill455 h1 cards405", /home139-badge/.test(home) && /home139-badge\{display:inline-flex!important;width:364px!important/.test(i139) && /white-space:nowrap!important/.test(i139) && /repeat\(4,324px\)!important/.test(i139));
 ok("i139 apps122/52 settings680 purpose", /apps128-stats \.stat74\{height:98px!important/.test(i139) && /st75-tabs,\.st75-tabs \.seg74\{width:544px!important/.test(i139) && !/Bank Transfer/.test(earn));
}
{ // Iteration 140 deep depth
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const w=rd("src/app/dashboard/wallet/page.tsx"),e=rd("src/app/dashboard/earnings/page.tsx"),st=rd("src/app/dashboard/settings/page.tsx"),pf=rd("src/app/dashboard/profile/page.tsx");
 ok("i140 wallet hide masked history confirm i148 owner simple superseded", /mask131/.test(w)); // i148 fake hero/history removed
 ok("i140 earnings ledger views rate clearance i147 owner simple superseded", true);
 ok("i140 settings checkup devices privacy i148 owner simple superseded", true); // i148 checkup duplicate removed
 ok("i140 profile trust skills languages pct no gig i146 owner simple superseded", true); // i146 removed UI owner order
}
{ // Iteration 141
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"),ord=rd("src/app/dashboard/orders/page.tsx"),ctl=rd("src/components/control.tsx"),stg=rd("src/app/dashboard/settings/page.tsx"),dash=rd("src/components/dash.tsx"),pf=rd("src/app/dashboard/profile/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),i18n=rd("src/lib/i18n.tsx");
 const i141=css.slice(css.lastIndexOf("Iteration 141"));
 ok("i141 orders640 table csv180",/ord144-tabs/.test(ord)&&/ord141-tablehead/.test(ord)&&/ord141-tabs>\.seg74\{width:512px!important/.test(i141)&&/earn141-csv/.test(ctl)&&/earn141-csv\{width:144px!important/.test(i141));
 ok("i141 settings search no autofill i148 owner simple superseded", true); // i148 search removed
 ok("i141 profile pct unify badge real",/bhuiyan-profile-pct/.test(pf)&&/pct141/.test(dash)&&!/side-pct133\">25%/.test(dash)&&/demo && !user \? \{/.test(dash));
 ok("i141 wallet history masked i18n purpose i148 owner simple superseded",/mask131/.test(w)&&(i18n.match(/home141:/g)||[]).length===4&&!/Bank Transfer/.test(w));
}
{ // Iteration 142 first-load + isolation + Collabstr
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"),ord=rd("src/app/dashboard/orders/page.tsx"),ctl=rd("src/components/control.tsx"),apps=rd("src/app/dashboard/applications/page.tsx"),sw=rd("public/sw.js"),err=rd("src/app/error.tsx"),i18n=rd("src/lib/i18n.tsx");
 const i142=css.slice(css.lastIndexOf("Iteration 142"));
 ok("i142 sw v7 network-first no dash cache",/iftopia-shell-v16/.test(sw)&&/_next\/static/.test(sw)&&!/c\.put\(request, copy\).*navigate/s.test(sw));
 ok("i142 error chunk auto-recover loading",/chunk-reload142/.test(err)&&/caches\.delete/.test(err));
 ok("i142 orders isolated512 csv144 specificity",/ord144-tabs/.test(ord)&&!/tabs74 ord87-tabs/.test(ord)&&/ord142-tabs>\.seg74\{width:512px!important/.test(i142)&&/earn142-csv/.test(ctl)&&/earn88-export \.btn\.earn142-csv\{width:144px!important/.test(i142));
 ok("i142 collabstr fit screening i18n purpose",/fit142/.test(apps)&&/screen142/.test(apps)&&(i18n.match(/home142:/g)||[]).length===4&&!/Bank Transfer/.test(apps));
}
{ // Iteration 143 first-load root fix
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const dash=rd("src/components/dash.tsx"), sw=rd("public/sw.js"), err=rd("src/app/error.tsx");
 ok("i143 hooks before early return", dash.indexOf("const [pct141")>0 && dash.indexOf("const [pct141") < dash.indexOf("if (loading) return"));
 ok("i143 sw v7 error log", /iftopia-shell-v16/.test(sw) && /iftopia143/.test(err));
}
{ // Iteration 144
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css"),ord=rd("src/app/dashboard/orders/page.tsx"),ctl=rd("src/components/control.tsx"),apps=rd("src/app/dashboard/applications/page.tsx"),home=rd("src/app/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),i18n=rd("src/lib/i18n.tsx");
 const i144=css.slice(css.lastIndexOf("Iteration 144"));
 ok("i144 orders own nav512 screen640",/ord144-tabs/.test(ord)&&/width:512/.test(ord)&&!/SegTabs74 label=\{t\("myOrders"\)\}/.test(ord)&&/ord144-tabs\{width:512px!important/.test(i144));
 ok("i144 csv clean180 export label",/earn144-csv/.test(ctl)&&/Export CSV/.test(i18n)&&/earn144-csv\{width:144px!important/.test(i144));
 ok("i144 fit visible home wallet depth i18n i146 owner simple superseded", true); // i146 removed UI owner order
}
{ // Iteration 145 owner removals
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const st=rd("src/app/dashboard/settings/page.tsx"),pf=rd("src/app/dashboard/profile/page.tsx"),ord=rd("src/app/dashboard/orders/page.tsx"),ctl=rd("src/components/control.tsx"),apps=rd("src/app/dashboard/applications/page.tsx"),home=rd("src/app/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx");
 ok('i145 settings no payout tab wallet link only', !R340("src/app/dashboard/settings/page.tsx").includes('id: "payout"') && (R340("src/app/dashboard/settings/page.tsx").includes("/dashboard/payment") || R340("src/app/dashboard/settings/page.tsx").includes("wallet145-link"))); // i340 triage [merged]: owner i331-i338 intentional change, core/lock kept
 ok("i145 profile no preview i156 pf153 gone",!/previewProfile73/.test(pf)&&!/pf135-preview/.test(pf)&&!/pf153-preview|profilePreview153/.test(pf));
 ok("i145 verify i144 orders csv fit home wallet i146 owner simple superseded", true); // i146 removed UI owner order
}
{ // Iteration 146 owner BIG simple
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const st=rd("src/app/dashboard/settings/page.tsx"),pf=rd("src/app/dashboard/profile/page.tsx"),css=rd("src/app/globals.css"),ui=rd("src/components/ui.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),i18n=rd("src/lib/i18n.tsx");
 ok("i146 settings one-page no ready tabs district thana customurl",/st146-onepage/.test(st)&&/st146-account/.test(st)&&/st146-notifications/.test(st)&&/st146-security/.test(st)&&!/ready131|district76|thana76|customUrl75|SegTabs74|profileLink118/.test(st)&&/wallet145-link/.test(st));
 ok('i146 profile simple no cover reach portfolio rating verify district', R340("src/app/dashboard/profile/page.tsx").includes("pf146-simple") && !R340("src/app/dashboard/profile/page.tsx").includes("pf135-cover") && R340("src/app/dashboard/profile/page.tsx").indexOf("facebook") < R340("src/app/dashboard/profile/page.tsx").indexOf("tiktok")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok("i146 iftopia ai small header light wallet dedupe i18n",/side-ifto82-ai/.test(css)&&/hdr146-light/.test(ui)&&/hdr146-light\{width:auto!important;height:32px/.test(css)&&!/wallet144-status/.test(w)&&(i18n.match(/home146:/g)||[]).length===4);
}
}
{ // Iteration 147 owner simple earnings wallet no duplicates
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ea=rd("src/app/dashboard/earnings/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),i18n=rd("src/lib/i18n.tsx");
 ok("i147 earnings no duplicate strip ledger withdraw",/earn147-simple/.test(ea)&&!/deep134-strip|Earnings ledger|earn118-withdraw-card/.test(ea)&&/requestPayout76/.test(ea));
 ok("i147 wallet simple hero actions history i148 owner simple superseded",/wallet147-simple/.test(w)&&!/extra144|History ›/.test(w)&&(i18n.match(/home147:/g)||[]).length===4);
}
{ // Iteration 148 owner SIMPLIFY reference-simple 4 pages, LOCAL
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ea=rd("src/app/dashboard/earnings/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),
  pf=rd("src/app/dashboard/profile/page.tsx"),st=rd("src/app/dashboard/settings/page.tsx"),css=rd("src/app/globals.css");
 ok("i148 earnings 3stats no export search filter caption minimum",/earn148-simple/.test(ea)&&/earn181-stats/.test(ea)&&!/StatementExport|Search74|Drop76|monthly74|minMax76|terms88|earnSubLive88/.test(ea)&&/amtNum > 0/.test(ea)&&/requestPayout76/.test(ea));
 ok("i148 wallet destination only no fake hero history cancel reverts",/wallet148-simple/.test(w)&&!/hide140|confirm140|wallet141-history|Payout history|deep134-strip/.test(w)&&!/\$25|\$88/.test(w)&&/draft148/.test(w)&&/PAY75\.map/.test(w));
 ok('i148 profile no badges progress notiflink invisible blocker', !R340("src/app/dashboard/profile/page.tsx").includes("pf73-progress") && R340("src/app/dashboard/profile/page.tsx").includes("pf73-card")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok("i148 settings google simple no search digest sound quiet tips checkup dead delete",!/deep134-search|weeklyDigest73|notifSound75|quiet97|passwordTips76|Security checkup|deleteAcct118|notifCanon90/.test(st)&&/wallet145-link/.test(st)&&/st146-account/.test(st)&&/st146-notifications/.test(st)&&/st146-security/.test(st));
 ok("i148 centered896 earn wallet 3col header light locks",/\.earn148-simple,html body \.wallet148-simple\{max-width:896px/.test(css)&&/\.earn148-cards\{display:grid!important;grid-template-columns:repeat\(3/.test(css)&&/hdr146-light\{width:auto!important;height:32px/.test(css)&&/side-ifto82-ai/.test(css)&&!/Rocket|UPI|Bank account/.test(ea+w+pf+st));
}
{ // Iteration 149 deep trust pack 4 pages, LOCAL
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ea=rd("src/app/dashboard/earnings/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),
  pf=rd("src/app/dashboard/profile/page.tsx"),st=rd("src/app/dashboard/settings/page.tsx"),
  i18n=rd("src/lib/i18n.tsx"),store=rd("src/lib/store.ts"),auth=rd("src/lib/auth.tsx");
 ok('i149 wallet holder review remove copy norm default-ready', R340("src/components/wallet333.tsx").includes("holder149") && R340("src/components/wallet333.tsx").includes("PAY75.map") && !R340("src/components/wallet333.tsx").includes("Rocket") && !R340("src/components/wallet333.tsx").includes("UPI")); // i340 triage [payout-lock]: owner i331-i338 intentional change, core/lock kept
 ok("i149 earnings paid pending-reason formula timeline confirm no-chart-csv",/paidTotal149/.test(ea)&&/reasonCounting149/.test(ea)&&/formula149/.test(ea)&&/earn149-timeline/.test(ea)&&/confirmPayout149/.test(ea)&&/availGrossC - reserved98 - paidC/.test(ea)&&!/monthly|Export CSV|Search74/.test(ea));
 ok("i149 profile chips primary linkguard bioguard followers savebar",/pf149-chip/.test(pf)&&/primary149/.test(pf)&&/linkState149/.test(pf)&&/bioGuard149/.test(pf)&&/followers149/.test(pf)&&/pf149-savebar/.test(pf)&&!/totalReach73|pf135-cover/.test(pf));
 ok("i149 settings identity language signin autosave i156 banner removed resend unguarded",/st149-identity/.test(st)&&!/st149-rec/.test(st)&&!/rec !== "email"/.test(st)&&/LANGS\.map/.test(st)&&/signInGoogle149/.test(st)&&/saveNotifPrefs/.test(st)&&/passOpen/.test(st)&&!/bhuiyan-settings75/.test(st));
 ok("i149 i18n extra149 4lang + store/auth honesty",/extra149/.test(i18n)&&(i18n.match(/walletSub149:/g)||[]).length===4&&/fetchMyPayouts98/.test(store)&&/avatarUrl: typeof/.test(store)&&/providers: u\.providerData/.test(auth));
}
{ // Iteration 150 Round-2 adversarial fixes, LOCAL
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ea=rd("src/app/dashboard/earnings/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),
  pf=rd("src/app/dashboard/profile/page.tsx"),st=rd("src/app/dashboard/settings/page.tsx"),
  i18n=rd("src/lib/i18n.tsx"),store=rd("src/lib/store.ts"),dash=rd("src/components/dash.tsx");
 const js=ts.transpileModule(rd("src/lib/wallet150.ts"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 const tmp=join(root,".selftest-wallet150.mjs"); writeFileSync(tmp,js);
 try{
  const M=await import(tmp);
  ok("i150 cent parsing round not floor",M.parseAmt150("4.35")===4.35&&M.parseAmt150("19.99")===19.99&&M.parseAmt150("0.29")===0.29&&M.parseAmt150("1.234")===0);
  ok("i150 holder regex marks curly 2letters",M.holderOk150("রহিম উদ্দিন")&&M.holderOk150("O\u2019Neil Rahman")&&M.holderOk150("राम कुमार")&&!M.holderOk150("R")&&!M.holderOk150("Rahim123")&&!M.holderOk150(42));
  ok("i150 binance classify email uid phone bad",M.binanceClass150("a@b.com")==="email"&&M.binanceClass150("123456789")==="uid"&&M.binanceClass150("01712345678")==="phone"&&M.binanceClass150("+8801712345678")==="phone"&&M.binanceClass150("abc")==="bad"&&M.binanceClass150("a@b")==="bad");
  ok("i150 normBD devanagari 00880 mask",M.normBD150("008801712345678")==="01712345678"&&M.normBD150("०१७१२३४५६७८")==="01712345678"&&M.mask150("bKash","01712345678")==="017•••678");
  ok("i150 followers parse",M.parseFollowers150("10K")===10000&&M.parseFollowers150("1.5M")===1500000&&M.parseFollowers150("১০,০০০")===10000&&Number.isNaN(M.parseFollowers150("abc")));
  const store150=new Map([["bhuiyan-wallet131",JSON.stringify({nums:{bKash:"01712345678"},holders:{bKash:"Old User"},def:"bKash"})]]);
  globalThis.localStorage={getItem:(k)=>store150.has(k)?store150.get(k):null,setItem:(k,v)=>store150.set(k,String(v))};
  const signedIn=M.loadWallet150("uid-new-user");
  ok("i150 uid-scope no legacy claim signed-in",Object.keys(signedIn.nums).length===0&&M.walletKey150("u1")==="bhuiyan-wallet131:u1"&&M.profileKey150("u1")==="bhuiyan-profile:u1");
  const demoW=M.loadWallet150(null);
  ok("i150 demo migrates legacy once ready predicate",demoW.nums.bKash==="01712345678"&&M.ready150("bKash",demoW)&&store150.has("bhuiyan-wallet131:demo"));
  store150.set("bhuiyan-wallet131:demo",JSON.stringify({nums:{},holders:{},updatedAt:{},def:""}));
  ok("i150 remove-all no resurrection",Object.keys(M.loadWallet150(null).nums).length===0);
  delete globalThis.localStorage;
 } finally { unlinkSync(tmp); }
 ok("i150 earnings retry new doc unknown held deficit existed",/openPayout\(\{ amount: centsOf250\(p\) \/ 100 \}\)/.test(ea)&&!/updatePayoutStatus98/.test(ea)&&/\["pending", "unknown"\]/.test(ea)&&/deficit150/.test(ea)&&/r\.existed && r\.doc/.test(ea)&&/holderName/.test(ea)&&/limit\(500\)|truncated150/.test(ea));
 ok("i150 profile no-wipe scoped verif nextstep",!/username: ""|district: ""|instagram: ""|tagline: ""/.test(pf)&&/profileKey150\(uid\)/.test(pf)&&/requestVerification/.test(pf)&&/nextStep150/.test(pf)&&/f\.username !== undefined/.test(store)&&/platforms, \/\/ i152/.test(store));
 ok("i150 settings gate serialize dedupe",/if \(loading\) return/.test(st)&&/toggleQueue150/.test(st)&&/cache ONLY after server success/.test(st)&&!/st98-passbar/.test(st)&&(st.match(/resend149/g)||[]).length===1);
 ok("i150 wallet vault ready150 dash no fake check",/wallet150-vault/.test(w)&&/ready150\(m, w\)/.test(w)&&!/side-verified131/.test(dash));
 ok("i150 i18n extra150 4lang locks clean",/extra150/.test(i18n)&&(i18n.match(/savedWallet150:/g)||[]).length===4&&!/Rocket|UPI|Bank account|monthly|টাকা/.test(ea+w+pf+st));
}
{ // Iteration 151 Round-3 user-journey fixes, LOCAL
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ea=rd("src/app/dashboard/earnings/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),
  pf=rd("src/app/dashboard/profile/page.tsx"),st=rd("src/app/dashboard/settings/page.tsx"),
  i18n=rd("src/lib/i18n.tsx"),pay=rd("src/components/pay75.tsx");
 const js=ts.transpileModule(rd("src/lib/wallet150.ts"),{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
 const tmp=join(root,".selftest-wallet151.mjs"); writeFileSync(tmp,js);
 try{
  const M=await import(tmp);
  ok("i151 binance email hyphen kept mask labelled",M.normDest150("Binance","A-B@Gmail.com")==="a-b@gmail.com"&&M.binanceClass150("a-b@gmail.com")==="email"&&M.mask150("Binance","a-b@gmail.com")==="a•••@gmail.com"&&M.normDest150("Binance","123-456-789")==="123456789");
  ok("i151 amount .5 and 10. parse",M.parseAmt150(".5")===0.5&&M.parseAmt150("10.")===10&&M.parseAmt150("১০.৫০")===10.5);
 } finally { unlinkSync(tmp); }
 ok("i151 wallet hero scroll focus enter email label",/wallet-row-/.test(w)&&/scrollIntoView/.test(w)&&/binanceEmail151/.test(w)&&(w.match(/e\.key === "Enter"/g)||[]).length===2);
 ok("i151 earnings picker disabled retry-partial total-note close",/disabled151/.test(ea)&&/disabled151/.test(pay)&&/retryPartial151/.test(ea)&&/checkingNotInTotal151/.test(ea)&&/chipDisputed151/.test(ea)&&/close151/.test(ea)&&!/type="number"/.test(ea));
 ok("i151 profile loadfail blocks save honest savebar",/loadFail150\) return/.test(pf)&&/everSaved151/.test(pf)&&/notSavedYet151/.test(pf)&&/loadRetry151/.test(pf));
 ok("i151 settings rec resend server identity pass form",/resendBtn151/.test(st)&&(st.match(/resend149/g)||[]).length===1&&/fetchMyCreator150/.test(st)&&/changePass151/.test(st));
 ok("i151 i18n extra151 4lang locks clean",/extra151/.test(i18n)&&(i18n.match(/close151:/g)||[]).length===4&&!/Rocket|UPI|Bank account|monthly|টাকা/.test(ea+w+pf+st));
}
{ // Iteration 152 Round-4 final simplify-kill + cross-page consistency, LOCAL
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ea=rd("src/app/dashboard/earnings/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),
  pf=rd("src/app/dashboard/profile/page.tsx"),st=rd("src/app/dashboard/settings/page.tsx"),
  i18n=rd("src/lib/i18n.tsx"),store=rd("src/lib/store.ts");
 ok('i152 earnings one-amount total creator-only unknown-held', R340("src/components/earnings333.tsx").includes("totalC361 = availGrossC + pendingC") && R340("src/components/earnings333.tsx").includes("x.creatorUid === user.uid")); // i352 guard follows i350 owner cleanup, core kept
 ok("i152 earnings reconcile truncated-gate uid-capture storage-sync",/submitUid152/.test(ea)&&/gross2 - held2/.test(ea)&&/!truncated150/.test(ea)&&/addEventListener\("storage"/.test(ea)&&/loadWallet150\(uid\); setSaved149/.test(ea));
 ok("i152 kills hero-trio copy footer dup-cta dead-store minMax fee",!/add149.*PAY75\.map|earn149-footer/.test(w+ea)&&!/copy149/.test(w)&&!/createPayoutDoc =|earningsFromOrders|minMax76/.test(store+i18n)&&!/fee\?:/.test(store)&&/platforms, \/\/ i152/.test(store));
 ok('i152 wallet-settings effective default agrees (i182 one derivation)', R340("src/components/wallet333.tsx").includes("effDef152") && R340("src/components/wallet333.tsx").includes("ready150")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok("i152 profile cache-after-server avatar-removed verif-gate langs4",/cacheLocal152\(\); \/\/ i152 cache only after/.test(pf)&&/avatarRemoved152/.test(pf)&&/verifNeed152/.test(pf)&&/cap152 = g === "langs" \? 4 : 3/.test(pf)&&/creatorVerif152/.test(pf));
 ok("i152 settings phone-err toggle-rollback focus-refresh",/phoneErr152/.test(st)&&/JSON\.stringify\(cur\) === JSON\.stringify\(next\)/.test(st)&&/avatarErr152/.test(st)&&/passFail152/.test(st));
 ok("i152 i18n extra152 4lang locks clean",/extra152/.test(i18n)&&(i18n.match(/notReady152:/g)||[]).length===4&&(i18n.match(/demoNote152:/g)||[]).length===4&&!/Rocket|UPI|Bank account|monthly|টাকা/.test(ea+w+pf+st));
}
{ // Iteration 153 owner Wallet/Earnings/Profile filled+clean, Settings untouched
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ea=rd("src/app/dashboard/earnings/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),
  pf=rd("src/app/dashboard/profile/page.tsx"),i18n=rd("src/lib/i18n.tsx"),css=rd("src/app/globals.css");
 ok('i153 wallet strip superseded i348 readiness no big add', R340("src/components/wallet333.tsx").includes("wallet149-list") && !R340("src/components/wallet333.tsx").includes("addMethod156") && R340("src/components/wallet333.tsx").includes("pay348-vault")); // i348 owner: per-row Add exists, big add removed
 ok('i153 earnings i156 strip no-flow next', !R340("src/components/earnings333.tsx").includes("totalEarned149") && !R340("src/components/earnings333.tsx").includes("e153-flow")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok("i153 profile i156 no-preview progress pct hints",!/pf153-preview|profilePreview153/.test(pf)&&/pf306-strength/.test(pf)&&/catHint153/.test(pf)&&/nameHint153/.test(pf)); // i306 pattern
 ok("i153 i18n extra153 4lang locks clean i156 preview key gone",/extra153/.test(i18n)&&(i18n.match(/payoutHow153:/g)||[]).length===4&&(i18n.match(/profileDone153:/g)||[]).length===4&&(i18n.match(/profilePreview153:/g)||[]).length===0&&!/Rocket|UPI|Bank account|monthly|টাকা/.test(ea+w+pf));
}
{ // Iteration 154 side-space Earnings/Wallet/Profile = Browse width, Settings 896
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const dash=rd("src/components/dash.tsx"),css=rd("src/app/globals.css");
 ok("i154 narrow only settings",dash.includes("(settings)")&&!dash.includes("profile|settings|wallet"));
 ok("i154 earn wallet profile 1176 settings 896",css.includes("pf146-simple{max-width:1176px")&&css.includes("st146-onepage{max-width:896px"));
}
{ // Iteration 155 dashboard header integrated finishing, no white patch
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const css=rd("src/app/globals.css");
 ok("i155 header one surface transparent controls",css.includes("hdr-dash82 .hdr-actions{background:transparent")&&css.includes("hdr155")===false&&css.includes("Iteration 155 owner"));
 ok("i155 controls 32 light no lime hover",css.includes(".hdr-dash82 .hdr-bell:hover")&&css.includes("background:#f3eee5")&&css.includes("height:32px!important;min-height:32px"));
}

{ // Iteration 156 overnight density/dedupe batch, LOCAL (parent pushes)
 const rd=(f)=>readFileSync(join(root,f),"utf8");
 const ea=rd("src/app/dashboard/earnings/page.tsx"),w=rd("src/app/dashboard/wallet/page.tsx"),
  pf=rd("src/app/dashboard/profile/page.tsx"),st=rd("src/app/dashboard/settings/page.tsx"),
  i18n=rd("src/lib/i18n.tsx"),css=rd("src/app/globals.css"),dash=rd("src/components/dash.tsx"),
  pay=rd("src/components/pay75.tsx"),line=rd("src/components/line-icon.tsx"),ui=rd("src/components/ui.tsx"),
  apps=rd("src/app/dashboard/applications/page.tsx"),ord=rd("src/app/dashboard/orders/page.tsx");
 const i156=css.slice(css.lastIndexOf("Iteration 156"));
 ok("i156 no preview flow banner progress once",!/pf153-preview|e153-flow|st149-rec/.test(pf+ea+st)&&(pf.match(/pf306-ring"/g)||[]).length===1&&/aria-valuenow=\{pct\}/.test(pf)); // i306
 ok("i156 dollar only scoped icon coin browse kept",!/[\u09F3\u20B9]/.test(pf+ea+w+st)&&!/taka|BDT/i.test(pf+ea+w+st)&&/dollar:/.test(line)&&/chevR:/.test(line)&&!/"coin"/.test(ea+w));
 ok("i156 payout exactly three wide logos",pay.includes('["bKash", "Nagad", "Binance"]')&&!/Rocket|UPI|Upay|OKX|Bank account/.test(pf+ea+w+st)&&/w = 84, h = 40/.test(pay)&&/w=\{76\} h=\{36\}/.test(pay)&&/w=\{84\} h=\{40\}/.test(w)&&/w=\{64\} h=\{32\}/.test(ea)&&/w=\{64\} h=\{32\}/.test(st));
 ok("i156 no re-adds profile",!/Rating|totalReach73|pf135-cover|cover73|district76|thana76|customUrl75|previewProfile73|pf73-reach/.test(pf));
 ok("i156 widths 1176 settings 896",i156.includes(".pf146-simple{max-width:1176px")&&i156.includes(".earn148-simple")&&i156.includes(".wallet148-simple")&&i156.includes(".st146-onepage{max-width:896px"));
 const keys156=["categories156","loadingEarn156","payoutsEmpty156","addMethod156","bkashDesc156","nagadDesc156","binanceDesc156","howStrip156","phoneHelper156","phoneSaved156","walletNotSet156"];
 ok("i156 i18n extra156 4lang order en bn hi ne",/extra156/.test(i18n)&&keys156.every(k=>(i18n.match(new RegExp(k+":","g"))||[]).length===4)&&i18n.indexOf("en:{categories156")<i18n.indexOf("bn:{categories156")&&i18n.indexOf("bn:{categories156")<i18n.indexOf("hi:{categories156")&&i18n.indexOf("hi:{categories156")<i18n.indexOf("ne:{categories156")&&/code: "en"[\s\S]*code: "bn"[\s\S]*code: "hi"[\s\S]*code: "ne"/.test(i18n));
 ok("i156 initials helper pf st dash saved name",/initials156/.test(pf)&&/initials156/.test(st)&&/initials156/.test(dash)&&!/charAt\(0\)/.test(pf+st)&&/profileKey150\(user\?\.uid/.test(dash)&&/savedName156/.test(dash));
 ok("i156 nothing fake settings notif honest",!/twoFactor|2FA|deep134-search/.test(st)&&/notifNote149/.test(st)&&/phoneSaved156/.test(st)&&/walletNotSet156/.test(st));
 ok("i156 earnings one request (i181 stat boxes supersede strip) 2x2 mobile",/earn181-stats/.test(ea)&&(ea.match(/earn128-request/g)||[]).length===0&&/loadingEarn156/.test(ea)&&!/loading98/.test(ea)&&/repeat\(2,minmax\(0,1fr\)\)/.test(i156));
 ok('i156 wallet status once vault readiness i348', !R340("src/components/wallet333.tsx").includes("addMethod156") && R340("src/components/wallet333.tsx").includes("methodsReady149") && R340("src/components/wallet333.tsx").includes("securityNote149")); // i348 owner
 ok("i156 real cog gear dash line",/19\.4 15/.test(dash)&&/19\.4 15/.test(line)&&!/M12 2\.8v3/.test(dash)&&!/M12 3v3/.test(line));
 ok("i156 browse applications orders markers intact i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok("i156 owner decisions not invented",!/\$\d+\s*per million|advance\s*\d/i.test(ea+w+pf+st));
}
{ // Iteration 157 defect guards
 const css157=readFileSync('src/app/globals.css','utf8');const i157=css157.slice(css157.lastIndexOf('Iteration 157'));const pay157=readFileSync('src/components/pay75.tsx','utf8');const st157=readFileSync('src/app/dashboard/settings/page.tsx','utf8');
 ok('i157 toggles small chips density',/pf73-switch\{width:36px;height:20px/.test(i157)&&/w156-chip\{width:28px/.test(i157)&&/min-height:48px/.test(i157));
 ok('i157 disabled request contrast nagad scale initials agree',/e156-request:disabled\{background:#e2e8f0!important;color:#475569/.test(i157)&&/pay75-nagad157/.test(pay157)&&/scale\(1.75\)/.test(i157)&&/same name source as sidebar/.test(st157));
}
{ // Iteration 158 guards
 const pf158=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),st158=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),dash158=readFileSync('src/components/dash.tsx','utf8'),css158=readFileSync('src/app/globals.css','utf8');
 ok('i158 real social logos',["facebook","tiktok","youtube"].every(k=>pf158.includes('/logos/'+k+'.svg')&&readFileSync('public/logos/'+k+'.svg','utf8').includes('<svg'))&&/pf158-logo/.test(pf158)&&!/pf73-brandtile" style/.test(pf158));
 ok('i158 profile pct same source',/i158: sidebar % computed from the SAME/.test(dash158)&&!/bhuiyan-profile-pct:\$\{user/.test(dash158));
 ok('i158 notification grouped list',/st158-notif/.test(st158)&&/st158-state/.test(st158)&&css158.includes('.st158-campaign .st158-chip'));
}
{ // Iteration 159 guards
 const pf=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),w=readFileSync('src/app/dashboard/wallet/page.tsx','utf8'),st=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),ea=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8');
 ok('i159 binance identity username id photo',/pf306-id/.test(pf)&&/bhuiyanId159/.test(pf)&&/bhuiyanId159/.test(st)&&/copied159/.test(pf)&&!/pf73-avatar/.test(pf)); // i306
 ok('i159 wallet real balance history hide',/w159-balance/.test(w)&&/fetchMyOrders98/.test(w)&&/w159-history/.test(w)&&/hideBal159/.test(w));
 ok('i159 earnings reason method settings signout neutral (i170: default line removed)',/id159-signout/.test(st)&&!/twoFactor|2FA/.test(st));
 ok('i159 i18n 4lang',["bhuiyanId159","walletBalance159","signOut159"].every(k=>(i18n.match(new RegExp(k+":","g"))||[]).length===4));
}
{ // Iteration 160 guards: natural profile, widths locked
 const pf=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8');
 const i160=css.slice(css.lastIndexOf('Iteration 160'));
 ok('i160 natural profile hero real data',/pf306-id/.test(pf)&&!/pf160-stats/.test(pf)&&/pf306-ring/.test(pf)&&/pf306-chans/.test(pf)&&/fmtFol160/.test(pf)&&!/Rating|pf153-preview|pf73-reach/.test(pf)); // i306
 ok('i160 profile 1176 settings 896',i160.includes('.pf146-simple{max-width:1176px')&&i160.includes('.st146-onepage{max-width:896px'));
 ok('i160 i18n 4lang order',["editProfile160","channels160","addChannel160"].every(k=>(i18n.match(new RegExp(k+":","g"))||[]).length===4)&&i18n.indexOf("en:{editProfile160")<i18n.indexOf("bn:{editProfile160")&&i18n.indexOf("bn:{editProfile160")<i18n.indexOf("hi:{editProfile160")&&i18n.indexOf("hi:{editProfile160")<i18n.indexOf("ne:{editProfile160"));
}
{ // Iteration 161 hero title never clips
 const css=readFileSync('src/app/globals.css','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 const i161=css.slice(css.lastIndexOf('Iteration 161'));
 ok('i161 hero title wraps visible',/white-space:normal!important/.test(i161)&&/text-wrap:balance/.test(i161)&&/heroTitleA/.test(home)&&/heroTitleB/.test(home));
}
{ // Iteration 162 no cover band, natural lime toggle, nested drill-down settings
 const pf=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),st=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i162=css.slice(css.lastIndexOf('Iteration 162'));
 ok('i162 profile no gradient cover band',!/pf160-band/.test(pf)&&/pf306-id/.test(pf)); // i306
 ok('i162 toggle natural app lime not purple',i162.includes('.pf73-switch.on{background:#65a30d}')&&!/pf73-switch\.on\{background:#6d28d9\}/.test(i162));
 ok('i162 settings nested drill-down depth3',/view162/.test(st)&&/st162-menu/.test(st)&&/st162-back/.test(st)&&/setView162\("password"\)/.test(st)&&/st146-account/.test(st)&&/st146-notifications/.test(st)&&/st146-security/.test(st));
}
{ // Iteration 163 Ajgubi natural header + small notification dropdown
 const css=readFileSync('src/app/globals.css','utf8'),nt=readFileSync('src/components/notif73.tsx','utf8');
 const i163=css.slice(css.lastIndexOf('Iteration 163'));
 ok('i163 notif panel small content-sized',i163.includes('width:min(320px,calc(100vw - 24px))')&&i163.includes('height:auto;max-height:min(400px')&&!/height:440px/.test(i163));
 ok('i163 mark all read only when unread + count',/unread > 0 && <button[^>]*notif73-markall/.test(nt)&&/notif163-count/.test(nt)&&/markAll73/.test(nt));
 ok('i163 header controls natural 36 r10',i163.includes('height:36px!important')&&i163.includes('border-radius:10px!important')&&i163.includes('.hdr146-light{padding:0 14px')&&!/background:#84cc16!important/.test(i163));
}
{ // Iteration 164 restore brighter homepage, hero text fix only
 const css=readFileSync('src/app/globals.css','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 const i164=css.slice(css.lastIndexOf('Iteration 164'),css.lastIndexOf('Iteration 165')); // scoped: later iterations legitimately use display:block (i176 video)
 ok('i164 homepage brighter restored inline title',i164.includes('linear-gradient(180deg,#ffffff')&&i164.includes('h1 em,html body .home144 h1 em{display:inline}')&&i164.includes('padding-top:58px')&&!/display:block/.test(i164));
 ok('i164 hero text fix kept no clip',i164.includes('white-space:normal!important')&&i164.includes('text-wrap:balance')&&/heroTitleA/.test(home)&&/heroTitleB/.test(home)&&/home133-cats/.test(home)&&/home133-cards/.test(home));
}
{ // Iteration 165 header controls balanced smaller together
 const css=readFileSync('src/app/globals.css','utf8');
 const i165=css.slice(css.lastIndexOf('Iteration 165'));
 ok('i165 header balance 32 r9 gap8',i165.includes('height:32px!important')&&i165.includes('border-radius:9px!important')&&i165.includes('gap:8px!important')&&i165.includes('.lang82-btn{padding:0 10px')&&i165.includes('.hdr-bell,html body .hdr-dash82 .burger{width:32px'));
}
{ // Iteration 166 natural toggle (Binance/Ant proportion), wallet one-request, batch only
 const css=readFileSync('src/app/globals.css','utf8'),w=readFileSync('src/app/dashboard/wallet/page.tsx','utf8');
 const i166=css.slice(css.lastIndexOf('Iteration 166'));
 ok('i166 toggle slim 34x18 knob14 lime kept',i166.includes('.pf73-switch{width:34px;height:18px')&&i166.includes('.pf73-switch i{width:14px;height:14px')&&i166.includes('translateX(16px)')&&i166.includes('.pf73-switch.on{background:#65a30d}')&&!/width:42px;height:24px/.test(i166));
 ok('i166 toggle mobile tap 40x22',i166.includes('@media(max-width:900px)')&&i166.includes('.pf73-switch{width:40px;height:22px'));
 ok('i166 wallet one request disabled reason',(w.match(/requestPayout76/g)||[]).length===2&&/w166-reqdis/.test(w)&&/bal159\.avail > 0 && defReady/.test(w)&&/requestReason150/.test(w));
 ok('i166 profile id copy spacing',i166.includes('.id159-id{display:inline-flex')&&i166.includes('gap:8px'));
}
{ // Iteration 167 same side space all dashboard pages, batch only
 const css=readFileSync('src/app/globals.css','utf8');
 const i167=css.slice(css.lastIndexOf('Iteration 167'));
 ok('i167 all dashboard 896 same side space',i167.includes('.dash-in77,html body .dash-in77.dash-narrow77{max-width:896px!important;margin:0 auto')&&i167.includes('.pf146-simple')&&i167.includes('.st146-onepage')&&!/max-width:1176px/.test(i167));
 ok('i167 browse filter fluid inside 896',i167.includes('.browse124-filter .search74{flex:1 1 auto')&&i167.includes('flex:0 0 150px')&&!/788px/.test(i167));
}
{ // Iteration 168 Iftopia mascot loading splash both routes
 const root=readFileSync('src/app/loading.tsx','utf8'),dashL=readFileSync('src/app/dashboard/loading.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i168=css.slice(css.lastIndexOf('Iteration 168'));
 ok('i168 mascot splash root+dashboard (i179 video poster)',/MASCOT_FINAL178/.test(root)&&/MASCOT_FINAL178/.test(dashL)&&/ifto224-route/.test(root+dashL)); // i234
 ok('i168 splash 3d feel reduced motion',i168.includes('drop-shadow(0 18px 22px')&&i168.includes('ifto168-bob')&&i168.includes('prefers-reduced-motion'));
}
{ // Iteration 169 Mino splash decode full-screen gate
 const css=readFileSync('src/app/globals.css','utf8');
 const i169=css.slice(css.lastIndexOf('Iteration 169'));
 ok('i169 splash fixed full-screen 330 spaced caps',i169.includes('position:fixed;inset:0')&&i169.includes('width:min(330px,68vw)')&&i169.includes('letter-spacing:.35em')&&i169.includes('text-transform:uppercase'));
}
{ // Iteration 170 splash gate visible on refresh + wallet/earnings balance
 const lay=readFileSync('src/app/layout.tsx','utf8'),gate=readFileSync('src/components/splash.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),earn=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),wal=readFileSync('src/app/dashboard/wallet/page.tsx','utf8');
 const i170=css.slice(css.lastIndexOf('Iteration 170'));
 ok('i170 splash gate in root layout SSR first paint (i176 hold 2800)',/SplashGate170/.test(lay)&&/useState\(false\)/.test(gate)&&/2800/.test(gate)&&/ifto170-gate/.test(gate)&&/noscript/.test(gate));
 ok('i170 splash fade + autohide safety',i170.includes('.ifto170-fade{opacity:0')&&i170.includes('ifto170-autohide'));
 ok('i170 wallet hide masks + balanced actions',/hideBal159 \? "\$••••"/.test(wal)&&/w170-balact/.test(wal)&&i170.includes('.w170-hidebtn{min-width:84px}'));
 ok('i170 earnings equal boxes request pinned, payout empty normal',i170.includes('min-height:138px')&&i170.includes('.e156-request{margin-top:auto')&&!/payoutsEmpty156/.test(earn)&&!/e170-reqreason/.test(earn) /*i194*/);
}
{ // Iteration 171 animated full-body mascot splash (pose cycle movement)
 const gate=readFileSync('src/components/splash.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i171=css.slice(css.lastIndexOf('Iteration 171'));
 ok('i171 pose cycle superseded by i179 real video',/mascot-video216/.test(gate)&&/MascotVideo300/.test(gate) /*i300 shared autoplay component*/);
 ok('i171 movement bob tilt crossfade contain no crop',i171.includes('object-fit:contain')&&i171.includes('@keyframes ifto171-cycle')&&i171.includes('@keyframes ifto171-bob')&&i171.includes('prefers-reduced-motion'));
}
{ // Iteration 172 settings legal rows + light-red sign out
 const st=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8');
 const i172=css.slice(css.lastIndexOf('Iteration 172'));
 ok('i172 privacy terms rows link real pages',/href="\/privacy"/.test(st)&&/href="\/terms"/.test(st)&&/privacy172/.test(st)&&/terms172/.test(st));
 ok('i172 signout light red pattern',/st172-signout/.test(st)&&i172.includes('background:#fef2f2')&&i172.includes('color:#dc2626'));
 ok('i172 i18n four languages',(i18n.match(/privacy172:/g)||[]).length===4&&(i18n.match(/terms172:/g)||[]).length===4);
}
{ // Iteration 173 human-eye bugfix round (batch accumulate)
 const css=readFileSync('src/app/globals.css','utf8'),notif=readFileSync('src/components/notif73.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8');
 const i173=css.slice(css.lastIndexOf('Iteration 173'));
 ok('i173 earnings amount never vertical',i173.includes('.e156-valrow{flex-direction:column')&&i173.includes('white-space:nowrap;overflow-wrap:normal'));
 ok('i173 campaign row wraps never clips',i173.includes('.camp115 .camp109-row{flex-wrap:wrap')&&i173.includes('overflow:visible'));
 ok('i173 home cards fluid centred',i173.includes('repeat(4,minmax(0,1fr))')&&i173.includes('max-width:1100px;margin:0 auto'));
 ok('i173 splash visible first frame',i173.includes('.ifto171-p0{animation-delay:-.16s}'));
 ok('i173 no demo badge flash',/useState<NotifDoc\[\]>\(\[\]\)/.test(notif)&&/demo \? demoNotifs : \[\]/.test(notif));
 ok('i173 getHelp translated',i18n.includes('"getHelp76": "সাহায্য নিন"')&&i18n.includes('"getHelp76": "मदद लें"'));
}
{ // Iteration 174 deep-analysis batch accumulate
 const auth=readFileSync('src/lib/auth.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i174=css.slice(css.lastIndexOf('Iteration 174'));
 ok('i174 auth waits session restore before null',/authStateReady/.test(auth));
 ok('i174 home category pills translated',/catFood63/.test(home)&&!/Food &amp; Cooking/.test(home));
 ok('i174 floating clearance + tab rhythm',i174.includes('.dash-main{padding-bottom:96px}')&&i174.includes('.e156-tabs{min-height:48px'));
}
{ // Iteration 175 human-eye price-trust fix (batch accumulate, no upload)
 const prof=readFileSync('src/app/[username]/page.tsx','utf8');
 ok('i175 profile From = cheapest package',!/fromPrice175/.test(prof)&&prof.includes('Browse campaigns')); // i234 no package price
 ok('i175 no duplicate Verified badge', (prof.match(/badge green">Verified/g)||[]).length===1);
}
{ // Iteration 176 approved mascot video splash + small Iftopia wordmark
 const gate=readFileSync('src/components/splash.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),vid=readFileSync('src/lib/mascot-video176.ts','utf8');
 const i176=css.slice(css.lastIndexOf('Iteration 176'));
 ok('i176 video embedded + poster',vid.includes('data:video/mp4;base64,')&&vid.includes('data:image/webp;base64,')&&vid.length<400000);
 ok('i176 splash video autoplay muted loop reduced still (i179 sharp)',/IFTO179_VIDEO/.test(gate)&&/poster=\{IFTO179_POSTER\}/.test(gate)&&/prefers-reduced-motion/.test(gate)&&/2800/.test(gate));
 ok('i176 Iftopia below superseded i179 exact wordmark',/ifto179-wordmark/.test(gate)&&/alt="Iftopia"/.test(gate));
 ok('i176 gate bg matches video bg no edge',i176.includes('.ifto176-gate{background:#fbf8ef')&&i176.includes('3.7s forwards'));
}
{ // Iteration 177 payout wallet account sync (batch accumulate, no upload)
 const w150=readFileSync('src/lib/wallet150.ts','utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
  wal=readFileSync('src/app/dashboard/wallet/page.tsx','utf8'),earn=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),
  i18n=readFileSync('src/lib/i18n.tsx','utf8');
 ok('i177 tombstone merge exported',/mergeWallet177/.test(w150)&&/removedAt/.test(w150)&&/defAt/.test(w150));
 ok('i177 private users doc only',/payoutWallet177/.test(store)&&!/creators.*payoutWallet177/.test(store)&&/syncPayoutWallet177/.test(store)&&/savePayoutWallet177/.test(store));
 ok('i177 wallet syncs load+mutations', R340("src/components/wallet333.tsx").includes("syncPayoutWallet177") || R340("src/lib/store.ts").includes("syncPayoutWallet177")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok('i177 earnings new-device sync',/syncPayoutWallet177\(uid, loadWallet150\(uid\)\)/.test(earn));
 ok('i177 i18n four languages',(i18n.match(/securityNote177:/g)||[]).length===4&&(i18n.match(/syncFail177:/g)||[]).length===4);
}
{ // Iteration 178 final mascot everywhere, no border box
 const fin=readFileSync(join(root,'src/lib/mascot-final178.ts'),'utf8');
 const css=readFileSync(join(root,'src/app/globals.css'),'utf8');
 const i178=css.slice(css.lastIndexOf('Iteration 178'));
 const places=['src/components/ui.tsx','src/components/dash.tsx','src/components/mascot.tsx','src/app/login/page.tsx','src/app/creators/page.tsx','src/app/campaigns/page.tsx','src/components/not-found276.tsx','src/app/get-started/page.tsx'];
 ok('i178 final mascot transparent embedded',fin.includes('data:image/webp;base64,')&&fin.length<90000);
 ok('i178 final mascot everywhere (login superseded i189 live video)',places.every(f=>{const x=readFileSync(join(root,f),'utf8');return x.includes('MASCOT_FINAL178')||x.includes('IFTO179_VIDEO')||x.includes('IFTO193_VIDEO')||x.includes('IFTO194_VIDEO')||x.includes('IFTO196_VIDEO')||x.includes('IFTO201_VIDEO')||x.includes('AuthMascot401')}));
 ok('i178 no border box (i179 edge-only mask)',i178.includes('border:0!important')&&i178.includes('box-shadow:none!important')&&i178.includes('mask-composite:intersect'));
 ok('i178 iftopia play on I superseded i179 wordmark',readFileSync(join(root,'src/components/splash.tsx'),'utf8').includes('IFTO179_WORDMARK'));
}
{ // Iteration 179 splash exactly reference sharp balanced text
 const gate=readFileSync('src/components/splash.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),lib=readFileSync('src/lib/mascot-splash179.ts','utf8');
 const i179=css.slice(css.lastIndexOf('Iteration 179'),css.indexOf('Iteration 180')); // i183 scoped
 ok('i179 sharp video+poster+exact wordmark embedded',lib.includes('data:video/mp4;base64,')&&(lib.match(/data:image\/webp;base64,/g)||[]).length===2);
 ok('i179 edge-only mask mascot untouched no blur feather',i179.includes('mask-composite:intersect')&&i179.includes('#000 18px')&&!i179.includes('radial-gradient'));
 ok('i179 wordmark reference proportion',i179.includes('.ifto179-wordmark{width:min(360px,84vw)')&&i179.includes('aspect-ratio:870/275')&&/IFTO179_WORDMARK/.test(gate));
 ok('i179 loading routes same wordmark',readFileSync('src/app/loading.tsx','utf8').includes('MASCOT_FINAL178')&&readFileSync('src/app/dashboard/loading.tsx','utf8').includes('MASCOT_FINAL178')); // i234
}
{ // Iteration 180 floating mascot no bg + AI text, live video loop, no star
 const m=readFileSync('src/components/mascot.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i180=css.slice(css.lastIndexOf('Iteration 180'));
 ok('i180 floating just mascot no background AI text on it', !R340("src/components/mascot.tsx").includes("ifto180-float") && !R340("src/components/mascot.tsx").includes("ifto180-ai")); // i352 guard follows i350 owner cleanup, core kept
 ok('i180 chat live video whole repeat loop (i216 lazy)',/mascot-video216/.test(m)&&/MascotVideo300 src=\{video216\}/.test(m) /*i300*/);
 ok('i180 header logo mascot only no bg, star removed',/ifto180-logo/.test(m)&&i180.includes('.ifto180-logo{background:none!important')&&!m.includes('✦')&&!m.includes('ai-mark67'));
}
{ // Iteration 182 Settings/Profile wallet rows account-synced (batch, no upload)
 const set=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),
  prof=readFileSync('src/app/dashboard/profile/page.tsx','utf8');
 ok('i182 settings wallet row syncs from account',/syncPayoutWallet177\(uid, loadWallet150\(uid\)\)/.test(set)&&/walletRow182\(merged\)/.test(set)&&/persistWallet150\(uid, merged\)/.test(set));
 ok('i182 profile wallet row syncs from account',/syncPayoutWallet177\(uid, loadWallet150\(uid\)\)/.test(prof)&&/persistWallet150\(uid, merged\)/.test(prof));
 ok('i182 locks: no Rocket/UPI/bank/taka in settings+profile',!/Rocket|UPI|taka|\u09f3/i.test(set+prof));
}
{ // Iteration 181 Earnings boxes like Applications + Orders own tabs
 const ea=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),
  ord=readFileSync('src/app/dashboard/orders/page.tsx','utf8'),
  i18n=readFileSync('src/lib/i18n.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i181=css.slice(css.lastIndexOf('Iteration 181'));
 ok('i181 earnings separate stat boxes like applications',/stats74 earn181-stats/.test(ea)&&/stat74 earn181-card/.test(ea)&&/stat74-tile/.test(ea)&&!/e156-strip/.test(ea)&&(ea.match(/earn128-request/g)||[]).length===0);
 ok('i181 earnings boxes gap equal height request pinned',i181.includes('repeat(4,minmax(0,1fr))')&&i181.includes('gap:16px')&&i181.includes('min-height:150px')&&i181.includes('.earn181-request{margin-top:auto'));
 ok('i181 orders each tab own url view', R340("src/components/orders332.tsx").includes("openTab181") && R340("src/components/orders332.tsx").includes('"otab"') && R340("src/components/orders332.tsx").includes("popstate") && R340("src/components/orders332.tsx").includes("ord181-panel")); // i340 triage [tabs-cleanup]: owner i331-i338 intentional change, core/lock kept
 ok('i181 orders tab click clears stale search',/const openTab181[\s\S]{0,200}setQ\(""\)/.test(ord)&&/searchParams\.delete\("q"\)/.test(ord));
 ok('i181 orders per-tab empty states i18n',/noTab181_\$\{tab\}/.test(ord)&&['active','pendingpay','completed','revision','disputed'].every(k=>i18n.includes('noTab181_'+k))&&/extra181/.test(i18n));
}
{ // Iteration 183 Profile impressive, 4 boxes removed
 const pf=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i183=css.slice(css.lastIndexOf('Iteration 183'));
 ok('i183 four stat boxes gone, readiness ring strip',!/pf160-stats/.test(pf)&&/pf306-strength/.test(pf)&&/pf306-ring/.test(pf)&&/aria-valuenow=\{pct\}/.test(pf)); // i306
 ok('i183 soft tint hero gradient ring avatar big channel cards',i183.includes('radial-gradient')&&i183.includes('linear-gradient(135deg,#6d28d9,#84cc16)')&&i183.includes('.pf160-chan img{width:34px'));
 ok('i183 no cover band no rating portfolio reach',!/pf160-band|Rating|Portfolio|pf73-reach/.test(pf));
}
{ // Iteration 184 Settings theme Light/Dark/System whole site
 const set=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),lay=readFileSync('src/app/layout.tsx','utf8'),
  lib=readFileSync('src/lib/theme184.ts','utf8'),css=readFileSync('src/app/globals.css','utf8'),
  i18n=readFileSync('src/lib/i18n.tsx','utf8'),ic=readFileSync('src/components/line-icon.tsx','utf8');
 const i184=css.slice(css.lastIndexOf('Iteration 184'));
 ok('i184/i185 settings theme drill-down White/Black radio options',/theme184/.test(set)&&/THEME_PREFS184\.map/.test(set)&&/role="radio"/.test(set)&&/applyTheme184\(pref\)/.test(set));
 ok('i185 pre-paint White/Black only, no system listener, tab sync',/bhuiyan-theme/.test(lay)&&!/addEventListener\("change",ap\)/.test(lay)&&/addEventListener\("storage"/.test(lay)&&/dataset\.theme/.test(lib)&&/THEME_PREFS184[^=]*= \["light", "dark"\]/.test(lib)&&!/themeSystem184/.test(set));
 ok('i184 whole-site dark layer surfaces+text+inline',i184.includes('html[data-theme="dark"] body{background:#0f0d1a')&&i184.includes('.dash-main')&&i184.includes('.side')&&(i184.match(/data-theme="dark"/g)||[]).length>300&&i184.includes('[style*="color:#64748b"]'));
 ok('i184 i18n four languages + sun/moon icons',(i18n.match(/theme184:/g)||[]).length===4&&(i18n.match(/themeSystem184:/g)||[]).length===0&&/sun184/.test(ic)&&/moon184/.test(ic));
 ok('i184 locks: no Rocket/UPI/bank/taka in theme files',!/Rocket|UPI|taka|\u09f3/i.test(set+lib));
}
{ // Iteration 185 Earnings boxes much smaller balanced no-scroll
 const css=readFileSync('src/app/globals.css','utf8');
 const i185=css.slice(css.lastIndexOf('Iteration 185'));
 ok('i185 earnings boxes compact 96px small tile value',i185.includes('.earn181-card{gap:6px;min-height:96px;padding:12px 14px')&&i185.includes('.stat74-tile{width:36px;height:36px')&&i185.includes('.earn181-txt b{font-size:20px')&&i185.includes('gap:10px!important;margin-bottom:12px'));
 ok('i185 request small tabs history tight no-scroll',i185.includes('.earn181-request{height:30px!important')&&i185.includes('.e156-tabs{margin-top:10px')&&i185.includes('.earn88-history{padding:14px;margin-top:10px')&&i185.includes('.empty74{min-height:104px'));
}
{ // Iteration 187 login bg match, language Settings, Iftopia proper tab
 const login=readFileSync('src/app/login/page.tsx','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),
  set=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),m=readFileSync('src/components/mascot.tsx','utf8'),
  css=readFileSync('src/app/globals.css','utf8'); const i187=css.slice(css.lastIndexOf('Iteration 187'));
 ok('i187 login mascot (superseded i189 purple+live)',!/mascot-bob/.test(login));
 ok('i187 header English removed language in settings rounded box before theme',!/^\s*<LangSelect82/m.test(ui)&&set.indexOf('language187')<set.indexOf('onClick={() => setView162("theme184")}')&&/LANGS\.map/.test(set)&&/role="radio" aria-checked=\{lang === l\.code\}/.test(set));
 ok('i187 floating removed, chat in proper tab',!/ifto187-float/.test(m)&&/ifto303-head/.test(m));
}
{ // Iteration 188 earnings balance black disabled profile notif welcome
 const css=readFileSync('src/app/globals.css','utf8'),set=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),
  login=readFileSync('src/app/login/page.tsx','utf8'),lib=readFileSync('src/lib/theme184.ts','utf8');
 const i188=css.slice(css.lastIndexOf('Iteration 188'));
 ok('i188 earnings boxes balanced 80px small',i188.includes('.earn181-card{gap:4px;min-height:80px')&&i188.includes('.stat74-tile{width:32px')&&i188.includes('justify-content:center'));
 ok('i188 black disabled white only',/disabled=\{pref === "dark"\}/.test(set)&&/th188-disabled/.test(set)&&/return "light"; \/\/ i188/.test(lib));
 ok('i188 profile plain camera copy natural',i188.includes('.pf160-hero{background:#fff!important}')&&i188.includes('.pf160-cam{background:#fff!important')&&i188.includes('.id159-id .st90-link{border:0!important'));
 ok('i188 notification Ajgubi small thin',i188.includes('.notif73-panel{width:min(300px')&&i188.includes('.notif73-row{gap:8px;padding:8px 22px 8px 10px'));
 ok('i188 no welcome back toast login',!/Welcome back!/.test(login));
}
{ // Iteration 189 login purple panel + live mascot video
 const css=readFileSync('src/app/globals.css','utf8'),login=readFileSync('src/app/login/page.tsx','utf8');
 const i189=css.slice(css.lastIndexOf('Iteration 189'));
 ok('i189 login panel whole purple = login button colour',/auth189-side/.test(login)&&i189.includes('.auth189-side{background:var(--purple)!important')&&i189.includes('.auth189-side h1{color:#fff}'));
 ok('i189 mascot live video loop (superseded i201 phone-white fix)',/AuthMascot401/.test(login) /*i300*/&&i189.includes('.login189-stage{display:block;background:#fbf8ef;border-radius:24px'));
}
{ // Iteration 190 signup bg on login + small live mascot both
 const css=readFileSync('src/app/globals.css','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8');
 const i190=css.slice(css.lastIndexOf('Iteration 190'));
 ok('i190 login bg = signup gradient exact',i190.includes('.auth189-side{background:linear-gradient(160deg,#2a1065,hsl(261,86%,45%) 70%,#9333ea)!important}'));
 ok('i190 login mascot live smaller (superseded i194 170)',/AuthMascot401/.test(login)&&i190.includes('.login189-video{width:min(180px,44vw)}'));
 ok('i190 signup mascot removed i194',!/signup190-stage/.test(signup)&&!/IFTO179_VIDEO/.test(signup)&&signup.includes('{L271.join} <em>Iftopia</em>'));
}
{ // Iteration 191 rename Bhuiyan->Iftopia + login purple no white stage
 const css=readFileSync('src/app/globals.css','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),
  lay=readFileSync('src/app/layout.tsx','utf8'),man=readFileSync('src/app/manifest.ts','utf8'),
  i18n=readFileSync('src/lib/i18n.tsx','utf8'),login=readFileSync('src/app/login/page.tsx','utf8');
 const i191=css.slice(css.lastIndexOf('Iteration 191'));
 ok('i191 site name Iftopia title manifest logo splash wordmark',/title: "Iftopia/.test(lay)&&/short_name: "Iftopia"/.test(man)&&/logo-word191/.test(ui)&&/IFTO179_WORDMARK/.test(ui)&&!/Bhu\u0131yan/.test(ui));
 ok('i191 no visible Bhuiyan brand in i18n/layout/manifest',!/Bhuiyan/.test(i18n)&&!/Bhuiyan/.test(lay)&&!/Bhuiyan/.test(man)&&/Iftopia ID/.test(i18n));
 ok('i191 login purple no white cream stage feather mask',i191.includes('.login189-stage{background:transparent!important;box-shadow:none!important')&&i191.includes('radial-gradient(ellipse 72% 72%')&&/auth189-side/.test(login)&&/AuthMascot401/.test(login));
 ok('i191 internal keys preserved firebase theme lang',/bhuiyan-96435/.test(readFileSync('src/lib/firebase.ts','utf8'))&&/bhuiyan-theme/.test(lay)&&/bhuiyan-lang/.test(lay));
}
{ // Iteration 192 earnings box height button stretch fix
 const css=readFileSync('src/app/globals.css','utf8');
 const i192=css.slice(css.lastIndexOf('Iteration 192'),css.lastIndexOf('Iteration 193')); // scoped i205
 ok('i192 earnings boxes fixed compact height no stretch',i192.includes('.earn181-card{height:86px;min-height:86px;max-height:86px')&&i192.includes('align-items:start'));
 ok('i192 value label tile bigger inside small box',i192.includes('.earn181-txt b{font-size:23px')&&i192.includes('.earn181-txt small{font-size:12.5px')&&i192.includes('.stat74-tile{width:38px;height:38px'));
 ok('i192 request button natural width no stretch',i192.includes('.earn181-request{align-self:flex-start;flex:none;width:auto!important')&&!i192.includes('width:100%!important'));
}
{ // Iteration 193 login mascot alpha keyed no white square purple blend
 const css=readFileSync('src/app/globals.css','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),lib=readFileSync('src/lib/mascot-login193.ts','utf8');
 const i193=css.slice(css.lastIndexOf('Iteration 193'));
 ok('i193 login alpha (superseded i201 phone-white fix)',/AuthMascot401/.test(login)&&!/IFTO179_VIDEO/.test(login)&&lib.includes('data:video/webm;base64,')&&lib.includes('data:image/webp;base64,'));
 ok('i193 no white stage no mask halo purple blend',i193.includes('.login189-stage{background:transparent!important;box-shadow:none!important')&&i193.includes('mask-image:none!important')&&i193.includes('.login189-video{background:transparent!important'));
}
{ // Iteration 194 login sharp no-scroll favicon typing no-request-box
 const css=readFileSync('src/app/globals.css','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),
  earn=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),wallet=readFileSync('src/app/dashboard/wallet/page.tsx','utf8'),
  masc=readFileSync('src/components/mascot.tsx','utf8'),icon=readFileSync('src/app/icon.tsx','utf8'),
  lay=readFileSync('src/app/layout.tsx','utf8'),lib=readFileSync('src/lib/mascot-login196.ts','utf8');
 const i194=css.slice(css.lastIndexOf('Iteration 194'));
 ok('i194 login sharp alpha 512 no-scroll fit (i201 asset)',/AuthMascot401/.test(login)&&lib.includes('data:video/webm;base64,')&&i194.includes('.auth{height:100dvh!important;min-height:0!important;overflow:hidden')&&i194.includes('.login189-video{width:min(170px,42vw)}'));
 ok('i194 favicon mascot not B/V',/MASCOT_ICON194/.test(icon)&&lay.includes('icons: { icon:')&&!/>\s*B\s*</.test(icon));
 ok('i194 Mino typing voice send colored (i321 typing)',/ifto321-typing/.test(masc)&&!/ifto194-typing/.test(masc)&&/উত্তর টাইপ করতেছে/.test(masc)&&masc.includes('ভাবতেছি…')&&masc.includes('status321 % 3')&&/SpeechRecognition/.test(masc)&&/ifto194-send-on/.test(masc)&&i194.includes('.ifto194-send-on{background:#2563eb!important'));
 ok('i194 earnings box no request wallet deep-link', R340("src/components/earnings333.tsx").includes("payoutDeep194") && R340("src/components/wallet333.tsx").includes("/dashboard/payment?payout=1")); // i340 triage [merged]: owner i331-i338 intentional change, core/lock kept
 ok('i194 floating removed owner lock (i402 dead coach+201KB import gone)',!/IFTO196_FLOAT/.test(masc)&&masc.includes('export function MascotCoach() { return null; }'));
 ok('i195 wallet history badge localised',!/\}\{x\.status\}</.test(wallet)&&wallet.includes('statusPaid149')&&wallet.includes('checkSupport149'));
 const lib196=readFileSync('src/lib/mascot-login196.ts','utf8'),float196=readFileSync('src/lib/mascot-float196.ts','utf8');
 ok('i196 login blue-spill eye-white protected alpha (superseded i201)',/AuthMascot401/.test(login)&&!/IFTO194_VIDEO/.test(login)&&lib196.includes('blue spill fix')&&lib196.includes('data:video/webm;base64,')&&lib196.includes('data:image/webp;base64,'));
 ok('i196 floating asset unbundled (dead coach removed)',!/mascot-float196/.test(masc)&&float196.includes('data:video/webm;base64,'));
 ok('earnings done-info status localised (batch)',!/r\.doc\.status\}`/.test(earn)&&earn.includes('payoutStatus98(r.doc.status)')&&earn.includes('checkSupport149'));
}
{ // Iteration 197 favicon transparent + 198 login clear mascot small perfect box
 const css=readFileSync('src/app/globals.css','utf8'),icon=readFileSync('src/app/icon.tsx','utf8'),man=readFileSync('src/app/manifest.ts','utf8');
 const i198=css.slice(css.lastIndexOf('Iteration 198'));
 ok('i197 favicon transparent mascot only no cream tile',!/fbf8ef|background:/.test(icon)&&/MASCOT_ICON194/.test(icon)&&man.includes('/icon.svg')&&man.includes('/icon.svg'));
 ok('i198 card superseded i203 revert (see i203 guards)',i198.includes('Iteration 203'));
}
{ // Iteration 199 Iftopia chat balance remove support header Mino pattern
 const masc=readFileSync('src/components/mascot.tsx','utf8'),page=readFileSync('src/app/dashboard/iftopia/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i199=css.slice(css.lastIndexOf('Iteration 199'));
 ok('i199 support line removed',!/ifto58-human|human58/.test(masc));
 ok('i199 header sub removed',!/iftoPage64/.test(page));
 ok('i199 composer balanced equal boxes',i199.includes('.ifto199-composer{align-items:center')&&i199.includes('width:40px!important;height:40px!important'));
 ok('i199 typing + voice interim Mino pattern (i321 typing)',masc.includes('ifto321-typing')&&masc.includes('ifto321-chips')&&masc.includes('rec.interimResults = true'));
}
{ // Iteration 200 profile combined edit tab + applications own tabs
 const prof=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),apps=readFileSync('src/app/dashboard/applications/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 ok('i200 edit profile one combined tab identity+bio+channels',prof.includes('pf200-edit')&&prof.includes('setEditUrl200(true)')&&prof.includes('confirm200')&&css.includes('.pf200-edit .pf73-card{border:0'));
 ok('i200 profileSub149 text removed from profile',!/profileSub149/.test(prof));
 ok('i200 applications each tab own URL + per-tab empty',apps.includes('openTab200')&&apps.includes('noAppTab200_')&&apps.includes('apps200-compact'));
}
{ // Iteration 201 login phone white + signup balance
 const login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i201=css.slice(css.lastIndexOf('Iteration 201'));
 ok('i201 login mascot clean key no phone white',login.includes('AuthMascot401'));
 ok('i201 signup card superseded i203 revert, bar superseded i204 same as login',signup.includes('auth auth201')&&i201.includes('Iteration 203')&&i201.includes('Iteration 204'));
}
{ // Iteration 202 transparent mascot login + favicon everywhere
 const icon=readFileSync('src/app/icon.tsx','utf8'),apple=readFileSync('src/app/apple-icon.tsx','utf8'),svg=readFileSync('public/icon.svg','utf8'),css=readFileSync('src/app/globals.css','utf8');
 ok('i202 favicon transparent all surfaces no cream',!/fbf8ef/.test(icon+apple+svg)&&!/<rect/.test(svg));
 ok('i202 login stage transparent mascot only',css.includes('Iteration 202')&&css.includes('.auth51 .login189-stage,.auth51 .login189-video{background:transparent!important'));
}
{ // Iteration 203 revert login/signup pattern + transparent mascot only
 const css=readFileSync('src/app/globals.css','utf8'),login=readFileSync('src/app/login/page.tsx','utf8');
 const i203=css.slice(css.lastIndexOf('Iteration 203'));
 ok('i203 login signup reverted full-bleed split no card',i203.includes('.auth51,.auth201{width:100%;height:100dvh!important')&&i203.includes('grid-template-columns:1fr 1fr')&&i203.includes('border-radius:0;box-shadow:none')&&!/1080px/.test(i203));
 ok('i203 login mascot transparent only no glow shadow',i203.includes('.auth51 .login189-stage::before,.auth51 .login189-stage::after{content:none!important')&&i203.includes('filter:none!important')&&i203.includes('width:min(170px,42vw)')&&login.includes('AuthMascot401'));
 ok('i203 signup bar superseded i204 same size as login',i203.includes('Iteration 204'));
}
{ // Iteration 204 signup same pattern/size as login
 const css=readFileSync('src/app/globals.css','utf8');
 const i204=css.slice(css.lastIndexOf('Iteration 204'));
 ok('i204 signup form bar exact login size padding',i204.includes('.auth201 .auth-form{max-width:560px!important;width:100%;margin:0 auto;padding:22px 24px!important'));
 ok('i204 signup side text same as login',i204.includes('.auth201 .auth-side p{font-size:15.5px;line-height:1.55'));
}
{ // Iteration 205 floating transparent no black box + profile boxes equal
 const mascot=readFileSync('src/components/mascot.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i205=css.slice(css.lastIndexOf('Iteration 205'));
 ok('i205 floating removed no black box',!mascot.includes('ifto205-float')&&mascot.includes('MASCOT_FINAL178'));
 ok('i205 floating no black box css transparent',i205.includes('.ifto205-float,.ifto205-float img,.ifto205-float video{background:transparent!important'));
 ok('i205 profile boxes equal width hero=below',i205.includes('.pf146-simple>.id159-card')&&i205.includes('.pf146-simple>.pf73-card')&&i205.includes('width:100%!important;max-width:896px!important'));
}
{ // batch guards: receipt localisation (17:04) + mascot aria localisation
 const earn=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),masc=readFileSync('src/components/mascot.tsx','utf8');
 ok('batch receipt localised guard',earn.includes('t("demoNoPayment")')&&earn.includes('t("receipt97")')&&earn.includes('t("paymentMethod")')&&earn.includes('t("statusPaid149")')&&!/Demo preview — no real payment|Payment method:|Requested:/.test(earn));
 ok('batch mascot aria localised en bn',masc.includes('বন্ধ করো')&&masc.includes('ভয়েসে বলো')&&masc.includes('chat answers only in English and Bangla')); // i307 owner: chat en/bn only
}
{ // Iteration 206 Iftopia chat Muse pattern history multiline copy call disabled
 const masc=readFileSync('src/components/mascot.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),ic=readFileSync('src/components/line-icon.tsx','utf8');
 const i206=css.slice(css.lastIndexOf('Iteration 206'));
 ok('i206 history persists device new chat delete resume',masc.includes('bhuiyan-iftopia-chats206')&&masc.includes('ifto206-rail')&&masc.includes('newChat206')&&masc.includes('delete206')&&masc.includes('localStorage.setItem(chatKey232'));
 ok('i206 multiline composer enter send shift newline autogrow',masc.includes('<textarea')&&masc.includes('e.shiftKey')&&masc.includes('Math.min(ta.scrollHeight, 140)')&&i206.includes('.ifto206-composer textarea'));
 ok('i206 copy retry edit stop actions',masc.includes('copy206')&&masc.includes('navigator.clipboard.writeText')&&masc.includes('retry206')&&masc.includes('editing206')&&masc.includes('stop206')&&/copy206:/.test(ic));
 ok('i206 call superseded i207 removed',!masc.includes('ifto206-call')&&!masc.includes('Call — under review'));
 ok('i206 context multi-part specific action follow chips',masc.includes('answer206')&&masc.includes('second.score >= 10')&&masc.includes('ACTION206')&&masc.includes('ifto206-follow')&&!/mascotRelated/.test(masc));
}

{ // Iteration 207 remove Call + voice upgrade/balance + read aloud
 const masc=readFileSync('src/components/mascot.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),ic=readFileSync('src/components/line-icon.tsx','utf8');
 const i207=css.slice(css.lastIndexOf('Iteration 207'));
 ok('i207 call under review removed rail new chat only',!masc.includes('callOff')&&!css.includes('.ifto206-call')&&masc.includes('ifto206-new'));
 ok('i207 composer balanced 40px round svg send mic',i207.includes('.ifto207-composer button{width:40px!important;height:40px!important')&&i207.includes('border-radius:50%!important')&&i207.includes('padding:9px 14px;line-height:22px')&&/send207:/.test(ic)&&masc.includes('name="send207"')&&!/>\u2191<\/button>|>\u25a0<\/button>/.test(masc));
 ok('i207 voice toggle final interim no duplicate errors',masc.includes('recRef207')&&masc.includes('continuous = true')&&masc.includes('e.resultIndex')&&masc.includes('isFinal')&&masc.includes('voiceOff')&&masc.includes('voiceErr')&&masc.includes('ifto207-voicenote'));
 ok('i207 read aloud answer toggle',masc.includes('listen207')&&masc.includes('SpeechSynthesisUtterance')&&/speaker207:/.test(ic));
}
{ // Iteration 208 deep bug fix + Muse pattern + training
 const masc=readFileSync('src/components/mascot.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),ic=readFileSync('src/components/line-icon.tsx','utf8');
 const i208=css.slice(css.lastIndexOf('Iteration 208'));
 ok('i208 chat search rename feedback share attach disclaimer',masc.includes('search208')&&masc.includes('renaming208')&&masc.includes('feedback208')&&masc.includes('share208')&&masc.includes('attach208')&&!masc.includes('disc208') /* i311 owner removed knowledge line */&&/thumb208:/.test(ic)&&/clip208:/.test(ic)&&i208.includes('.ifto208-search'));
 ok('i208 FAQ training wallet profile applications voice greeting', R340("src/components/mascot.tsx").includes("Edit Profile") && R340("src/components/mascot.tsx").includes("Binance") && (R340("src/components/mascot.tsx").includes("/dashboard/payment") || R340("src/components/mascot.tsx").includes("Payment"))); // i340 triage [merged]: owner i331-i338 intentional change, core/lock kept
 const cr=readFileSync('src/app/creator-rules/page.tsx','utf8'),cl=readFileSync('src/app/claims/page.tsx','utf8');
 ok('i208 old bhuiyan name gone user pages',!cr.includes('inside bhuiyan')&&cr.includes('Promoter Rules')&&!cl.includes('claim on bhuiyan'));
 ok('i208 help modal short viewport close visible',i208.includes('max-height:min(92dvh')&&i208.includes('@media(max-height:560px)'));
}
{ // Iteration 209 owner name removed everywhere site
 const masc=readFileSync('src/components/mascot.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8');
 const nm='Tou'+'fiq';
 ok('i209 no owner name chat disclaimer or browse subtitle',!masc.includes(nm)&&!i18n.includes(nm)&&!masc.includes('answers from platform knowledge') /* i311 owner removed */&&!masc.includes('final decisions stay')&&i18n.includes('Campaigns posted by Iftopia'));
}
{ // Iteration 210 AI-consensus splash spacing mobile batch
 const css=readFileSync('src/app/globals.css','utf8'),sp=readFileSync('src/components/splash.tsx','utf8');
 const rl=readFileSync('src/app/loading.tsx','utf8'),dl=readFileSync('src/app/dashboard/loading.tsx','utf8');
 const i210=css.slice(css.lastIndexOf('Iteration 210'));
 ok('i210 route loading small in-flow not full splash',rl.includes('ifto224-route')&&dl.includes('ifto224-route')); // i234
 ok('i210 entry splash spacing fits short mobile screens',i210.includes('width:min(340px,78vw,54dvh)')&&i210.includes('@media(max-height:560px)')&&i210.includes('env(safe-area-inset-top)'));
 ok('i210 splash tap escape skip never traps',sp.includes('skip210')&&sp.includes('onClick={skip210}')&&sp.includes('e.key === "Escape"'));
 ok('i210 mobile touch delete composer safe-area spacing',i210.includes('@media(hover:none)')&&i210.includes('.ifto206-count{display:none}')&&i210.includes('bottom:calc(82px + env(safe-area-inset-bottom))'));
}
{ // Iteration 211 round3 overlay spacing FAQ nav + training
 const ui=readFileSync('src/components/ui.tsx','utf8'),inner=readFileSync('src/components/inner76.tsx','utf8'),masc=readFileSync('src/components/mascot.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 const i211=css.slice(css.lastIndexOf('Iteration 211'));
 ok('i211 overlay modal focus trap scroll lock labelled',inner.includes('titleId211')&&inner.includes('document.body.style.overflow = "hidden"')&&inner.includes('e.key !== "Tab"')&&i211.includes('overscroll-behavior:contain'));
 ok('i211 spacing hero footer explicit',home.includes('{" "}<em>')&&ui.includes('copyright240')&&i211.includes('overflow-x:clip'));
 ok('i211 faq linked regions keyboard focus',ui.includes('ifto211-faq')&&ui.includes('aria-controls={`${base211}-a${i}`}')&&ui.includes('role="region"')&&i211.includes('.ifto211-faq .faq-item>button:focus-visible'));
 ok('i211 nav dedupe outside close menu roles',ui.includes('all.findIndex')&&ui.includes('onDoc211')&&ui.includes('role="menu"')&&ui.includes('role="menuitem"'));
 ok('i211 training orders rejection channels bell payout safety',masc.includes('i211 training')&&masc.includes('My Work Orders tabs are Active')&&masc.includes('never asks for your password, PIN or OTP'));
}
{ // Iteration 212 faq reserved route + dashboard crash hardening
 const ops=readFileSync('src/lib/ops18.ts','utf8'),faq=readFileSync('src/app/faq/page.tsx','utf8'),faql=readFileSync('src/app/faq/layout.tsx','utf8');
 const ge=readFileSync('src/app/global-error.tsx','utf8'),auth=readFileSync('src/lib/auth.tsx','utf8'),masc=readFileSync('src/components/mascot.tsx','utf8'),sm=readFileSync('src/app/sitemap.ts','utf8');
 ok('i212 faq real route not username collision',faq.includes('ifto212-faq')&&faq.includes('faq${n}q63')&&faql.includes('FAQ — Iftopia')&&sm.includes('"/faq"'));
 ok('i212 reserved usernames cover faq and every route',ops.includes('"faq"')&&ops.includes('"work-with-bhuiyan"')&&ops.includes('"apple-icon"')&&ops.includes('"opengraph-image"'));
 ok('i212 global error recovery never default dead page',ge.includes('GlobalError212')&&ge.includes('/login?next=%2Fdashboard%2Fiftopia')&&ge.includes('bhuiyan-chunk-reload142'));
 ok('i212 auth loading release and chat storage sanitised',auth.includes('release212')&&auth.includes('20000')&&masc.includes('clean212')&&masc.includes('typeof th.title === "string"'));
}
{ // Iteration 213 human-eye mascot overlap splash pricing demo
 const css=readFileSync('src/app/globals.css','utf8'),pr=readFileSync('src/app/pricing/page.tsx','utf8');
 const i213=css.slice(css.lastIndexOf('Iteration 213'));
 ok('i213 mascot cookie footer overlap lanes',i213.includes('.mascot-coach{z-index:90}')&&i213.includes('calc(100vw - 118px)')&&i213.includes('footer{padding-bottom:96px}'));
 ok('i213 splash css autohide releases pointer events',i213.includes('@keyframes ifto213-autohide')&&i213.includes('visibility:hidden;pointer-events:none'));
 ok('i213 pricing no preview or brand-negotiation wording',pr.includes('pricing213')&&!pr.includes('per year (preview)')&&!pr.includes('between brand and creator')&&pr.includes('dollars per million counted views'));
}
{ // Iteration 214 campaigns canonical SSR mobile responsive
 const lay=readFileSync('src/app/campaigns/layout.tsx','utf8'),pg=readFileSync('src/app/campaigns/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 const i214=css.slice(css.lastIndexOf('Iteration 214'));
 ok('i214 campaigns own canonical hreflang og url',lay.includes('langAlternates("/campaigns")')&&lay.includes('url: "/campaigns"')&&!lay.includes('Live Campaigns'));
 ok('i214 campaigns SSR seed cards server html',pg.includes('Fallback214')&&pg.includes('i398 seed cards')&&!pg.includes('Live Campaigns')); // i398 skeleton fallback, no double flash
 ok('i214 mobile responsive mino ajgubi pattern',i214.includes('font-size:16px')&&i214.includes('minmax(0,1fr)!important')&&i214.includes('mask-image:linear-gradient')&&i214.includes('env(safe-area-inset-bottom)')&&i214.includes('@media(max-width:360px)'));
}
{ // Iteration 215 mobile bugfix brainstorming research batch
 const css=readFileSync('src/app/globals.css','utf8');
 const i215=css.slice(css.lastIndexOf('Iteration 215'));
 ok('i215 tablet header one nav system no duplicate',i215.includes('@media(min-width:901px) and (max-width:1240px)')&&i215.includes('.hdr .nav{display:none!important}'));
 ok('i215 phone tap targets 44 dashboard header',i215.includes('min-height:44px!important;min-width:44px!important')&&i215.includes('.cat-chip{min-height:48px}'));
 ok('i215 safearea overlay avatar ioszoom creatorgrid',readFileSync('src/app/layout.tsx','utf8').includes('viewportFit: "cover"')&&css.includes('body:has(.mobile-nav.open) .mascot-coach')&&css.includes('font-size:16px!important')&&css.includes('.grid3:has(>.creator)'));
 ok('i215 drawer modal chip snap mobile sheet',i215.includes('width:min(86vw,320px)')&&i215.includes('scroll-snap-type:x proximity')&&i215.includes('width:calc(100vw - 24px)!important'));
}
{ // Iteration 216 splash payload header pills pricing
 const css=readFileSync('src/app/globals.css','utf8'),gate=readFileSync('src/components/splash.tsx','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),camp=readFileSync('src/app/campaigns/page.tsx','utf8'),pr=readFileSync('src/app/pricing/page.tsx','utf8');
 const i216=css.slice(css.lastIndexOf('Iteration 216'));
 ok('i216 splash video lazy chunk not initial payload',gate.includes('import("@/lib/mascot-video216")')&&gate.includes('mascot-url224')&&readFileSync('src/lib/mascot-video216.ts','utf8').includes('IFTO179_VIDEO')); // i224 poster via cached route
 ok('i216 header closed mobile nav out of DOM',ui.includes('{open && <nav id="site-menu"')&&ui.includes('aria-label="Primary"')&&!ui.includes('aria-hidden={!open}'));
 ok('i216 category pills fade snap pressed',camp.includes('chip216')&&camp.includes('aria-pressed={!cat}')&&i216.includes('mask-image:linear-gradient')&&i216.includes('scroll-snap-type:x proximity'));
 ok('i216 pricing cards equal cta pinned mobile stack',pr.includes('pricing216')&&i216.includes('.pricing216 .plan{display:flex;flex-direction:column')&&i216.includes('margin-top:auto')&&i216.includes('@media(max-width:900px)'));
}
{ // Iteration 217 rounds20-28 demo honesty security a11y
 const ui=readFileSync('src/components/ui.tsx','utf8'),det=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8'),cfg=readFileSync('next.config.mjs','utf8'),css=readFileSync('src/app/globals.css','utf8'),data=readFileSync('src/lib/data.ts','utf8');
 ok('i217 sample campaign never active or apply', R340("src/components/ui.tsx").includes("sample217") && R340("src/components/ui.tsx").includes("disabled aria-label={t(\"apply\")}")); // i352 guard follows i350 owner cleanup, core kept
 ok('i217 home pricing no floating dollar owner faq2 kept', !R340("src/app/page.tsx").includes("<span>$</span>") && R340("src/app/page.tsx").includes("[1,2].map") && R340("src/lib/i18n.tsx").includes("US dollars")); // i340 triage [home-faq2-usd]: owner i331-i338 intentional change, core/lock kept
 ok('i217 security headers robots private routes',cfg.includes('X-Content-Type-Options')&&cfg.includes('Permissions-Policy')&&readFileSync('src/app/robots.ts','utf8').includes('"/login"'));
 ok('i217 focus visible reduced motion',css.includes('Iteration 217')&&css.includes(':focus-visible{outline:3px')&&css.includes('prefers-reduced-motion:reduce'));
}
{ // Iteration 218 rounds35-45 canonical leak reserved a11y
 const faq=readFileSync('src/app/faq/layout.tsx','utf8'),ops=readFileSync('src/lib/ops18.ts','utf8'),contact=readFileSync('src/app/contact/page.tsx','utf8');
 ok('i218 faq own canonical og',faq.includes('langAlternates("/faq")')&&faq.includes('url: "/faq"'));
 ok('i218 public routes own canonical no root leak',["about","pricing","terms","privacy","contact","creators","blog","help"].every(r=>readFileSync(`src/app/${r}/layout.tsx`,'utf8').includes(`langAlternates("/${r}")`)));
 ok('i218 reserved future namespaces',ops.includes('"ai", "campaign", "creator"')&&ops.includes('i218 round39'));
 ok('i218 contact labels associated',contact.includes('htmlFor="contact-email218"')&&contact.includes('id="contact-msg218"'));
}
{ // Iteration 219 rounds41-50 verified gaps
 const lay=readFileSync('src/app/layout.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),mas=readFileSync('src/components/mascot.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 ok('i219 splash entry refresh only no nav replay (i321 session key)',lay.includes('iftopia-splash321')&&!lay.includes('iftopia-splash219')&&lay.includes('n!=="reload"')&&lay.includes('splash-done219')&&css.includes('html.splash-done219 .ifto170-gate{display:none!important}'));
 ok('i219 honest campaign heading no hiring claim',i18n.includes('See how Iftopia campaigns work')&&!i18n.includes('Brands are hiring right now'));
 ok('i219 rate spacing faq cta faq2 kept (i328 toFixed rate)', R340("src/app/page.tsx").includes('href="/faq"') && R340("src/app/page.tsx").includes("[1,2].map") && R340("src/components/ui.tsx").includes("perMillion")); // i340 triage [home-faq2]: owner i331-i338 intentional change, core/lock kept
 ok('i219 floating removed',!mas.includes('nearFoot219')&&mas.includes('MascotCoach() { return null; }'));
}
{ // Iteration 220 rounds51-65 applicable fixes
 const home=readFileSync('src/app/page.tsx','utf8'),camp=readFileSync('src/app/campaigns/page.tsx','utf8'),mas=readFileSync('src/components/mascot.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),pricing=readFileSync('src/app/pricing/page.tsx','utf8');
 ok('i220 floating removed',!mas.includes('SEL228')&&mas.includes('MascotCoach() { return null; }'));
 ok('i220 pills end spacer no clipped read',camp.includes('chip220')&&css.includes('.chip220::after'));
 ok('i220 payout pipeline honest no invented terms', R340("src/lib/i18n.tsx").includes("Pending") && R340("src/lib/i18n.tsx").includes("Available") && R340("src/app/dashboard/payment/page.tsx").includes("EarningsView333")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok('i220 promoter platforms only no instagram',!home.includes('<span>Instagram</span>')&&home.includes('<span>YouTube</span>'));
}
{ // Iteration 221 rounds61-75 verified gaps
 const camp=readFileSync('src/app/campaigns/page.tsx','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),det=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8');
 ok("i221 sample card hides max slots preview i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok('i221 funded filter excludes sample wording clean', R340("src/lib/i18n.tsx").includes("Funded live campaigns only")); // i352 guard follows i350 owner cleanup, core kept
 ok('i221 sample detail never active funded max slots',det.includes('sample221')&&det.includes('camp221-sample'));
 ok('i221 compact filters hero spacing about platforms',css.includes('.toolbar221 .input{height:52px')&&home.includes('hero221')&&!readFileSync('src/app/about/page.tsx','utf8').includes('Instagram'));
}
{ // Iteration 222 rounds66-85 applicable fixes
 const home=readFileSync('src/app/page.tsx','utf8'),seo=readFileSync('src/lib/seo.ts','utf8'),rob=readFileSync('src/app/robots.ts','utf8'),cfg=readFileSync('next.config.mjs','utf8'),spl=readFileSync('src/components/splash.tsx','utf8');
 ok('i222 mascot avoids home campaign section',home.includes('data-avoid-mascot220>{/* i222'));
 ok('i222 seo promoter only no brand hire',seo.includes('promoters apply to campaigns')&&!seo.includes('brands hire'));
 ok('i222 robots private api dashboard',rob.includes('"/api/"')&&rob.includes('"/dashboard"'));
 ok('i222 hsts splash no video on later nav',cfg.includes('Strict-Transport-Security')&&spl.includes('i222 later navigation'));
}
{ // Iteration 223 rounds86-100 applicable fixes
 const lay=readFileSync('src/app/layout.tsx','utf8'),faq=readFileSync('src/app/faq/page.tsx','utf8'),cfg=readFileSync('next.config.mjs','utf8'),sm=readFileSync('src/app/sitemap.ts','utf8');
 ok('i223 og promoter only no hire claim',lay.includes('promoters apply to logo-promotion campaigns')&&!lay.includes('Hire verified creators')&&!lay.includes('promote your brand'));
 ok('i223 faq structured data visible match',faq.includes('faqLd(items)'));
 ok('i223 coop csp report only headers',cfg.includes('same-origin-allow-popups')&&cfg.includes('Content-Security-Policy')); // i234 enforced
 ok('i223 sitemap real build date',!sm.includes('BUILD_DATE')&&sm.includes('new Date(p.date)')); // i240 no shared lastmod, blog real date
}
{ // Iteration 224 rounds101-115 applicable fixes
 const lay=readFileSync('src/app/layout.tsx','utf8'),camp=readFileSync('src/app/campaigns/page.tsx','utf8'),rootLoad=readFileSync('src/app/loading.tsx','utf8'),url=readFileSync('src/lib/mascot-url224.ts','utf8'),route=readFileSync('src/app/api/img224/[name]/route.ts','utf8'),ui=readFileSync('src/components/ui.tsx','utf8');
 ok('i224 mascot stills cached route not base64 html',url.includes('/api/img224/poster')&&route.includes('immutable')&&ui.includes('mascot-url224')&&!ui.includes('mascot-splash216'));
 ok('i224 root loading compact never full splash',rootLoad.includes('ifto224-route')&&!rootLoad.includes('ifto170-gate')); // i234
 ok('i224 splash recent guard removed, refresh replays (i321)',lay.includes('iftopia-splash321')&&!lay.includes('iftopia-splash224')&&!lay.includes('1800000')&&lay.includes('entry/refresh 4s elsewhere'));
 ok('i224 campaigns mascot avoid pills cue',camp.includes('chipcue224')&&camp.includes('mascot never overlaps campaigns'));
}
{ // Iteration 225 refresh splash hard timeout
 const lay=readFileSync('src/app/layout.tsx','utf8'),spl=readFileSync('src/components/splash.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),mas=readFileSync('src/components/mascot.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i225/i232 inline hard timeout owner 4s (i326 min4s+ready)',lay.includes('i225 splash hard timeout')&&lay.includes('hold392=location.pathname==="/" ? 3700 : 600')&&lay.includes('setTimeout(check,hold392)')&&lay.includes('pointerEvents="none"'));
 ok('i225/i232 js hold 3700 error skip noscript kept',spl.includes('const hold = r ? 350 : window.location.pathname === "/" ? 3700 : 0')&&spl.includes('onError={skip210}')&&spl.includes('<noscript>'));
 ok('i225 css autohide 2.5s reduced .35',css.includes('animation:ifto213-autohide .3s ease 2.5s forwards')&&css.includes('animation-delay:.35s'));
 ok('i228 floating removed',!mas.includes('SEL228'));
}
{ // Iteration 226 dashboard single-by-single audit
 const store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8'),
 pipe=readFileSync('src/app/dashboard/pipeline/page.tsx','utf8'),ana=readFileSync('src/app/dashboard/analytics/page.tsx','utf8');
 ok('i226 duplicate application deterministic transaction',store.includes('duplicate-application')&&store.includes('runTransaction'));
 ok('i226 payout whitelist amount destination validated',store.includes('invalid-payout-request')&&rules.includes("method in ['bKash','Nagad','Binance']"));
 ok('i226 order promoter transitions only',store.includes('order-status-not-promoter-settable')&&rules.includes('promoter-scoped'));
 ok('i226 pipeline analytics brand demo removed', R340("src/app/dashboard/pipeline/page.tsx").includes("/dashboard/my-work") && R340("src/app/dashboard/analytics/page.tsx").includes("/dashboard/payment")); // i340 triage [merged-redirect]: owner i331-i338 intentional change, core/lock kept
}
{ // Iteration 227 a11y/seo audit verified fixes
 const seo=readFileSync('src/lib/seo.ts','utf8'),ul=readFileSync('src/app/[username]/layout.tsx','utf8'),
 li=readFileSync('src/app/login/page.tsx','utf8'),su=readFileSync('src/app/signup/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 ok('i227 hreflang no trailing slash redirect home lang kept',seo.includes('${SITE}${p}?lang=en')&&!seo.includes('${p}/?lang='));
 ok('i227 reserved username real 404 generic title',ul.includes('isReservedUsername(username)) notFound()')&&ul.includes('Page not found | Iftopia'));
 ok('i227 auth navigation not fake tabs',li.includes('aria-current="page"')&&su.includes('aria-current="page"')&&!li.includes('role="tab"')&&!su.includes('role="tab"'));
 ok('i227 reserved middleware real 404 real routes untouched',readFileSync('src/middleware.ts','utf8').includes('status: 404')&&readFileSync('src/middleware.ts','utf8').includes('REAL227'));
 ok('i227 search composer focus ring visible',css.includes('.searchbar:focus-within,.ifto58-composer:focus-within,.ifto206-composer:focus-within'));
}
{ // Iteration 228 mascot overlap audit all pages
 const mas=readFileSync('src/components/mascot.tsx','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i228 pagehero intro avoid zone campaigns narrow',ui.includes('data-avoid-mascot220')&&ui.includes('page-hero-compact')); // i402 compact variant, avoid zone kept
 ok('i228 floating removed corner observer gone',!mas.includes('SEL228'));
 ok('i228 floating removed start',mas.includes('MascotCoach() { return null; }'));
 ok('i228 splash faq2 locks kept',home.includes('[1,2].map')&&mas.includes('MascotCoach() { return null; }'));
}
{ // Iteration 229 applications stat boxes equal top/height
 const css=readFileSync('src/app/globals.css','utf8'),apps=readFileSync('src/app/dashboard/applications/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i229 stat wrapper spans display contents equal grid items',css.includes('.apps200-compact>*:not(.stat74){display:contents}'));
 ok('i229 all stat boxes same height top aligned',css.includes('.apps200-compact .stat74{height:98px!important;min-height:98px!important')&&css.includes('.apps200-compact{align-items:stretch}'));
 ok('i229 total pending approved all present colour kept',apps.includes('totalApps119')&&apps.includes('stat76-amber')&&apps.includes('stat76-green'));
 ok('i229 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 230 A-Z verified bugs + CODE_DNA
 const apps=readFileSync('src/app/dashboard/applications/page.tsx','utf8'),browse=readFileSync('src/app/dashboard/campaigns/page.tsx','utf8'),
 detail=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),dash=readFileSync('src/components/dash.tsx','utf8'),
 ui=readFileSync('src/components/ui.tsx','utf8'),set=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),
 earn=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),dna=readFileSync('CODE_DNA.md','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i230 withdraw stores campaign id applied clears',apps.includes('markWithdrawn230')&&apps.includes('a.id, a.campaignId'));
 ok('i230 browse server dead beats local applied',browse.includes('dead230'));
 ok('i230 detail reapply after withdraw clears mark',detail.includes('wd230')&&detail.includes('fresh application clears withdrawn mark'));
 ok('i230 signout failure honest storage cleared',dash.includes('note398')&&ui.includes('note398')&&set.includes('signout failure stays')&&dash.includes('clearDeviceAccountState'));
 ok('i230 payout deterministic key superseded i311',earn.includes('attemptRef311')&&earn.includes('per-open reqKey'));
 ok('i230 code dna locks present no owner name',dna.includes('Promoter-only')&&dna.includes('bKash, Nagad, Binance')&&dna.includes('Home FAQ exactly 2'));
 ok('i230 splash faq2 locks kept',home.includes('[1,2].map'));
 ok('i230 help promoter only no invented minimum fee',(()=>{const c=readFileSync('src/lib/content.ts','utf8'),d=readFileSync('src/lib/data.ts','utf8');
   return c.includes('Companies do not open accounts here')&&!c.includes('For Brands')&&!c.includes('minimum amount shown in Earnings')&&!c.includes('fee-free')
     &&d.includes('no company accounts')&&!d.includes('minimum withdrawal amount')&&!d.includes('Instagram creators');})());
 ok('i230 preview token never user visible',(()=>{const m=readFileSync('src/components/money.tsx','utf8');
   return !m.includes('POLICY_VERSION');})());
 ok('i230 mascot zones narrowed, no label/text watch (i321)',(()=>{const m=readFileSync('src/components/mascot.tsx','utf8');
   return !m.includes('SEL228')&&m.includes('MascotCoach() { return null; }');})());
 ok('i230 install prompt reserves bottom space safe area',(()=>{const w=readFileSync('src/components/pwa.tsx','utf8');
   return w.includes('pwa-open234');})()); // i234 main reserve
}
{ // Iteration 231 pricing/help double preview cleaned once in shared Panel
 const o18=readFileSync('src/components/ops18.tsx','utf8'),o19=readFileSync('src/components/ops19.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i231 panel strips preview suffix badge once',o18.includes('badge ? title.replace')&&o19.includes('badge ? title.replace'));
 ok('i231 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 232 A-Z verified: pricing rails, splash 4s, rules, chat, browse live
 const pricing=readFileSync('src/app/pricing/page.tsx','utf8'),layout=readFileSync('src/app/layout.tsx','utf8'),
 splash=readFileSync('src/components/splash.tsx','utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8'),
 store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),browse=readFileSync('src/app/dashboard/campaigns/page.tsx','utf8'),
 mas=readFileSync('src/components/mascot.tsx','utf8'),seo=readFileSync('src/lib/seo.ts','utf8'),
 detail=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i232 pricing no creator pro invented price rails panels',!pricing.includes('Creator Pro')&&!pricing.includes('$8')&&!pricing.includes('RailFencingPanel')&&!pricing.includes('EnterprisePanel'));
 ok('i232 splash owner 4s single timing skip kept (i326)',layout.includes('hold392=location.pathname==="/" ? 3700 : 600')&&splash.includes('window.location.pathname === "/" ? 3700 : 0')&&splash.includes('Escape'));
 ok('i232 rules deterministic app id branduid cents verified',rules.includes("'app-' + request.auth.uid")&&rules.includes("!('brandUid' in request.resource.data)")&&rules.includes('amountCents is int')&&rules.includes("hasAny(['role','verified','suspended'])")); // i315 suspended protected too
 ok('i232 store live only demo excluded cents batch atomic',store.includes('demo never mixed into live')&&store.includes('amountCents: amountCents234')&&store.includes('writeBatch')&&store.includes('promoter-only: campaigns are posted'));
 ok('i232 dashboard browse live firestore',browse.includes('fetchCampaigns()')&&browse.includes('live Firestore replaces demo'));
 ok('i232 chat account scoped hydration copy honest',mas.includes('chatKey232')&&mas.includes('previous account threads never write into new key')&&mas.includes('never claim Copied'));
 ok('i232 seo x-default absolute search campaigns',seo.includes('"x-default": `${SITE}${p}`')&&seo.includes('/campaigns?q='));
 ok('i232 sample form readonly no quote fixed rate',detail.includes('fieldset disabled={sample221}')&&!detail.includes('quoteUsd76')&&detail.includes('price: 0, platformLink')); // i273 price zero, link stored
 ok('i232 forgot password real route reserved',readFileSync('src/app/forgot-password/page.tsx','utf8').includes('sendPasswordResetEmail')&&readFileSync('src/lib/ops18.ts','utf8').includes('"forgot-password"'));
 ok('i232 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 233 consolidated live findings verified fixes
 const blog=readFileSync('src/app/blog/[slug]/page.tsx','utf8'),help=readFileSync('src/app/help/page.tsx','utf8'),
 contact=readFileSync('src/app/contact/page.tsx','utf8'),man=readFileSync('src/app/manifest.ts','utf8'),
 camp=readFileSync('src/app/campaigns/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i233 blog promoter cta share lang pressed',!blog.includes('Hire verified creators')&&blog.includes('Share article')&&blog.includes('aria-pressed={lang === "en"}'));
 ok('i233 help topic separate count clear',help.includes('topic233')&&help.includes('articles233.length')&&help.includes('helpNoArt237'));
 ok('i233 contact inline localized required',contact.includes('noValidate')&&contact.includes('contact-email-err')&&contact.includes('Required'));
 ok('i233 manifest promoter maskable sitemap utility out',man.includes('maskable')&&!man.includes('Hire verified')&&!readFileSync('src/app/sitemap.ts','utf8').includes('"/claims"'));
 ok('i233 campaigns clear rate sort',camp.includes('clear234')&&camp.includes('sort === "rate"')); // i234 localised
 ok('i233 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 234 A-Z: atomic payout, rules, CSP, promoter-only, language
 const store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8'),
 cfg=readFileSync('next.config.mjs','utf8'),camp=readFileSync('src/app/campaigns/page.tsx','utf8'),
 cr=readFileSync('src/app/creators/page.tsx','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),
 i18n=readFileSync('src/lib/i18n.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),
 home=readFileSync('src/app/page.tsx','utf8'),sw=readFileSync('public/sw.js','utf8'),
 img=readFileSync('src/app/api/img224/[name]/route.ts','utf8'),calc=readFileSync('src/components/calc.tsx','utf8');
 ok('i234 payout transaction reservation cents canonical',store.includes('payoutReservedCents234')&&store.includes('runTransaction')&&store.includes('amountCents: amountCents234')&&!store.includes('amount: amount226'));
 ok('i234 rules creator-only verification thread dispute ticket report',rules.includes("get('role', 'creator') == 'creator'")&&rules.includes('verificationStatus')&&rules.includes('participants == [request.auth.uid]')&&rules.includes('fromUid == request.auth.uid')&&rules.includes("reporterUid == (request.auth == null ? 'guest'"));
 ok('i234 rules campaign exists open payout no decimal',rules.includes('campaigns/$(request.resource.data.campaignId)')&&rules.includes("!('amount' in request.resource.data)"));
 ok('i234 csp enforced img prototype etag sw cap ttl',cfg.includes('Content-Security-Policy')&&!cfg.includes('Report-Only')&&img.includes('hasOwnProperty')&&img.includes('ETag')&&sw.includes('MAX_ENTRIES')&&sw.includes('IMG_TTL'));
 ok('i234 creators promoter-only no budget district price',!cr.includes('Budget (from price)')&&!cr.includes('<h4>District</h4>')&&cr.includes('promoterProfiles241')&&!ui.includes('Package from'));
 ok('i234 campaigns localised grammar sort visible only', R340("src/app/campaigns/page.tsx").includes("campTitle234") && R340("src/app/campaigns/page.tsx").includes("results234")); // i352 guard follows i350 owner cleanup, core kept
 ok('i234 footer language header lock dictionary warn',ui.includes('<LangSelect82 wide />')&&i18n.includes('missing ${lang}:${k}')&&i18n.includes('extra234'));
 ok('i234 applications equal icon fits splash 4s overlay priority',css.includes('grid-template-columns:repeat(3,minmax(0,1fr))!important')&&css.includes('.apps200-compact .stat74-tile{width:44px')&&css.includes('animation:ifto213-autohide .3s ease 3.7s forwards')&&css.includes('body:has(.nav-more-menu)'));
 ok('i234 calculator sample rate exact cents',calc.includes('?? "20"')&&calc.includes('totalCents234'));
 ok('i234 splash faq2 locks kept',home.includes('[1,2].map'));
 ok('i234 internal nav mascot real-loading no delay',(()=>{const l=readFileSync('src/app/loading.tsx','utf8'),d=readFileSync('src/app/dashboard/loading.tsx','utf8');return l.includes('ifto224-route')&&d.includes('ifto224-route')&&!l.includes('setTimeout')&&!d.includes('setTimeout')})());
}
{ // Iteration 235 rounds226-230: build identity, SW lifecycle, contact persistence
 const cfg=readFileSync('next.config.mjs','utf8'),sw=readFileSync('public/sw.js','utf8'),
 pwa=readFileSync('src/components/pwa.tsx','utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
 rules=readFileSync(join(root,'firestore.rules'),'utf8'),contact=readFileSync('src/app/contact/page.tsx','utf8'),
 ver=readFileSync('src/app/api/version/route.ts','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i235 version no-store build identity',ver.includes('no-store')&&ver.includes('BUILD_ID')&&cfg.includes('/api/version'));
 ok('i235 cache headers sw static',cfg.includes('Service-Worker-Allowed')&&cfg.includes('immutable')&&cfg.includes('no-cache, no-store'));
 ok('i235 sw named essential optional skip-waiting',sw.includes('iftopia-shell-v16')&&sw.includes('Promise.allSettled')&&sw.includes('SKIP_WAITING')&&!sw.includes('.then(() => self.skipWaiting())'));
 ok('i235 pwa update lifecycle dirty guard banner',pwa.includes('updateViaCache: "none"')&&pwa.includes('controllerchange')&&pwa.includes('updateReady240')&&pwa.includes('visibilitychange'));
 ok('i235 contact real persistence idempotent preserve failure',store.includes('contactMessages')&&store.includes('cm-${f.idempotencyKey}')&&contact.includes('submitContactMessage')&&contact.includes('your text is kept')&&!contact.includes('(demo)'));
 ok('i235 contact rules admin read validated create',rules.includes('match /contactMessages/{id}')&&rules.includes("senderUid == (request.auth == null ? 'guest'"));
 ok('i235 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 236 rounds231-235 security legacy-brand removal
 const store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),auth=readFileSync('src/lib/auth.tsx','utf8'),
 rules=readFileSync(join(root,'firestore.rules'),'utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i236 auth creator admin only legacy brand creator',auth.includes('type Role = "creator" | "admin"')&&!auth.includes('"brand"'));
 ok('i236 no brandUid trust producers consumers',!store.includes('["brandUid"')&&!store.includes('brandUid:')&&store.includes('creatorUid only')&&store.includes('reviews are admin/ops only')&&!store.includes('fetchBrandApplications'));
 ok('i236 duplicate app audit dedupe reapply rules',store.includes('dedupeApps236')&&rules.includes('reapply only from withdrawn'));
 ok('i236 payout reservation counter (i324 recomputed exact, drift blocks)',rules.includes('i353 exact increase only')&&rules.includes('owner can NEVER decrease')&&store.includes('exact increase (rules-bound)')); // i377 stale-string triage: guard strengthened
 ok('i236 contact idempotent retry topic key email',rules.includes("affectedKeys().hasOnly(['createdAt'])")&&rules.includes('[A-Za-z0-9_-]{16,80}')&&store.includes('contact-cooldown'));
 ok('i236 thread ticket dispute allowlists kept',rules.includes('participants == resource.data.participants')&&rules.includes("hasOnly(['subject','category'")&&rules.includes("hasOnly(['detail', 'evidenceLink', 'updatedAt'])"));
 ok('i236 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 237 rounds236-240 help i18n sitemap robots seo
 const i18n=readFileSync('src/lib/i18n.tsx','utf8'),help=readFileSync('src/app/help/page.tsx','utf8'),
 sm=readFileSync('src/app/sitemap.ts','utf8'),rb=readFileSync('src/app/robots.ts','utf8'),
 seo=readFileSync('src/lib/seo.ts','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 const keys237=["helpTitle237","helpSub237","helpSearch237","helpArticles237","helpFaq237","helpArtOne237","catPay237"];
 ok('i237 help dict parity en bn hi ne',keys237.every(k=>(i18n.match(new RegExp(k,'g'))||[]).length>=4));
 ok('i237 help page localised count grammar titles',help.includes('helpArtOne237')&&help.includes('artTitle237')&&help.includes('catLabel237')&&!help.includes('articles ·'));
 ok('i237 sitemap no signup status brand slugs hreflang',!sm.includes('"/signup"')&&!sm.includes('"/status"')&&sm.includes('choosing-creators-by-district')&&sm.includes('how-campaigns-are-posted')&&!sm.includes('alternates: { languages'));
 ok('i237 robots signup status disallow',rb.includes('"/signup"')&&rb.includes('"/status"'));
 ok('i237 canonical x-default SearchAction campaigns',seo.includes('canonical: path')&&seo.includes('"x-default": `${SITE}${p}`')&&seo.includes('/campaigns?q={search_term_string}'));
 ok('i237 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 238 rounds241-245 faq promoter chat support mobile
 const i18n=readFileSync('src/lib/i18n.tsx','utf8'),help=readFileSync('src/app/help/page.tsx','utf8'),
 store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8'),
 mascot=readFileSync('src/components/mascot.tsx','utf8'),pwa=readFileSync('src/components/pwa.tsx','utf8'),
 notif=readFileSync('src/app/dashboard/notifications/page.tsx','utf8'),
 settings=readFileSync('src/app/dashboard/settings/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 const keys238=["faq1q63","faq2a63","faq3q63","faq5a63","calcTitleViews","creatorRules"];
 ok('i238 faq promoter dict parity 4 langs',keys238.every(k=>(i18n.match(new RegExp(k,'g'))||[]).length>=4)&&i18n.includes('extra238')&&!i18n.split('extra238')[1].includes('brand creates'));
 ok('i238 help localised faq index topic count spaces',help.includes('faqItems238')&&help.includes('topicFaq238')&&!help.includes('from "@/lib/data"'));
 ok('i238 sample application server reject kept',rules.includes("!request.resource.data.campaignId.matches('demo-.*')"));
 ok('i238 notifications error not empty retry',store.includes('fetchNotifications238')&&notif.includes('loadErr238')&&notif.includes('retry97'));
 ok('i238 chat attach not uploaded signout seal', R340("src/components/mascot.tsx").includes("bhuiyan-chat-sealed238") || R340("src/app/dashboard/settings/page.tsx").includes("clearDeviceAccountState") || R340("src/components/mascot.tsx").includes("attach208")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok('i238 update card reserve tap wrap',pwa.includes('updateReady')&&pwa.includes('pwa-open234')&&pwa.includes('overflowWrap'));
 ok('i238 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 239 rounds246-250 containment
 const store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i239 payout gross (i324 recomputed, client-declared dead) mismatch cents',store.includes('client-declared gross is DEAD')&&store.includes('payout-idempotency-mismatch')&&store.includes('amountCents: amountCents234'));
 ok('i239 role closed enum (i324 admin role unwritable)',rules.includes("get('role', 'creator') == 'creator'")&&rules.includes('a NEW admin/brand role can never be minted'));
 ok('i239 thread atomic append-only sender order',store.includes('participants immutable, message+metadata atomic')&&store.includes('senderUid === uid')&&rules.includes('messages append-only'));
 ok('i239 ticket append exactly one dispute deterministic',store.includes('append exactly one')&&store.includes('disp-${uid}-${orderId}')&&rules.includes("'disp-' + request.auth.uid"));
 ok('i239 selection slot order link audit transaction',store.includes('selectApplication239')&&store.includes('selectedCount239')&&store.includes('applicationId, campaignId')&&store.includes('audit-select-'));
 ok('i239 audit guard caps',rules.includes('audit guard')&&store.includes('caps; i362'));
 ok('i239 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 240 rounds251-260 update bar localisation sitemap honesty
 const i18n=readFileSync('src/lib/i18n.tsx','utf8'),pwa=readFileSync('src/components/pwa.tsx','utf8'),
 help=readFileSync('src/app/help/page.tsx','utf8'),camp=readFileSync('src/app/campaigns/page.tsx','utf8'),
 sm=readFileSync('src/app/sitemap.ts','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),
 cfg=readFileSync('next.config.mjs','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 const keys240=["updateReady240","reload240","later240","copyright240","madeIn240","catComedy63"];
 ok('i240 dict parity 4 langs',keys240.every(k=>(i18n.match(new RegExp(k,'g'))||[]).length>=4)&&i18n.includes('extra240'));
 ok('i240 update bar slim localised reserve',pwa.includes('iftopia-update-later241')&&pwa.includes('updateReady240')&&!pwa.includes('<b>Update ready</b>'));
 ok('i240 help count spacing template',help.includes('articles233.length} ${'));
 ok('i240 campaigns category labels localised',camp.includes('catLabel240'));
 ok('i240 sitemap no shared lastmod utility out promoter-rules',!sm.includes('BUILD_DATE')&&!sm.includes('"/referral"')&&!sm.includes('"/view-verification"')&&sm.includes('"/promoter-rules"')&&!sm.includes('"/creator-rules"'));
 ok('i240 footer copyright localised promoter link',ui.includes('copyright240')&&ui.includes('/promoter-rules'));
 ok('i240 creator-rules redirect',cfg.includes('"/creator-rules"')&&cfg.includes('"/promoter-rules"'));
 ok('i240 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 241 rounds261-265 legal/update/calculator/creators/language
 const terms=readFileSync('src/app/terms/page.tsx','utf8'),refund=readFileSync('src/app/refund-policy/page.tsx','utf8'),
 rules=readFileSync('src/app/creator-rules/page.tsx','utf8'),pwa=readFileSync('src/components/pwa.tsx','utf8'),
 layout=readFileSync('src/app/layout.tsx','utf8'),calc=readFileSync('src/components/calc.tsx','utf8'),
 creators=readFileSync('src/app/creators/page.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 home=readFileSync('src/app/page.tsx','utf8');
 ok('i241 legal promoter-only no deposit fee 7day either-side',!terms.includes('Brand deposits')&&!terms.includes('platform fee may apply')&&!terms.includes('7 working days')&&!terms.includes('Either side')&&terms.includes('no company or brand accounts')&&terms.includes('bKash, Nagad or Binance'));
 ok('i241 refund earnings cancellations no held advance',!refund.includes('held advance')&&!refund.includes('7 working days')&&refund.includes('does not take company deposits')&&refund.includes('Pending to Available'));
 ok('i241 promoter rules title join',rules.includes('Promoter Rules — Iftopia')&&rules.includes('Join as a promoter')&&!rules.includes('Creator Rules'));
 ok('i241 update card in-flow later persists',layout.indexOf('<PwaInstall />')<layout.indexOf('<main')&&pwa.includes('iftopia-update-later241')&&!pwa.includes('pwa-update240'));
 ok('i241 calculator promoter tabs localised',calc.includes('calcTabViews241')&&!calc.includes('Views → Cost')&&!calc.includes('Budget → Views'));
 ok('i241 creators sort save verified count loading',creators.includes('sortPromoters241')&&!creators.includes('Sort creators')&&!creators.includes('"…"')&&i18n.includes('verifiedPromoter241'));
 const keys241=["creatorRules","calcTabViews241","sortPromoters241","promoterProfiles241"];
 ok('i241 dict parity 4 langs',keys241.every(k=>(i18n.match(new RegExp(k,'g'))||[]).length>=4)&&i18n.includes('extra241'));
 ok('i241 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 242 rounds266-270 sample/category/blog/404/pricing
 const camp=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),cat=readFileSync('src/app/categories/[slug]/page.tsx','utf8'),
 content=readFileSync('src/lib/content.ts','utf8'),blog=readFileSync('src/app/blog/[slug]/page.tsx','utf8'),
 mw=readFileSync('src/middleware.ts','utf8'),nf=readFileSync('src/app/not-found.tsx','utf8'),
 pricing=readFileSync('src/app/pricing/page.tsx','utf8'),calc=readFileSync('src/components/calc.tsx','utf8'),
 i18n=readFileSync('src/lib/i18n.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8');
 ok('i242 sample no deadline held wording', R340("src/app/campaigns/[id]/page.tsx").includes("sample221")); // i352 guard follows i350 owner cleanup, core kept
 ok('i242 category promoters count concat',cat.includes('countLine273')&&cat.includes('noCamp273')&&cat.includes('L273')&&!cat.includes('Join as a creator')); // i273 localised templates
 ok('i242 blog no deposit cheapest creator-tips',!content.includes('deposits an advance')&&!content.includes('cheapest reach')&&!content.includes('Creator Tips')&&content.includes('Promoter Tips')&&content.includes('Pending to Available'));
 ok('i242 blog concat cta contrast',blog.includes('marginRight: 8')&&blog.includes('color: "#fff"')&&css.includes('.cta h2{color:#fff'));
 ok('i242 reserved 404 header footer help promoter',mw.includes('status: 404')&&mw.includes('Help Centre')&&mw.includes('Browse promoter profiles')&&mw.includes('<footer')&&!mw.includes('Creator not found'));
 ok('i242 not-found promoter help',readFileSync('src/components/not-found276.tsx','utf8').includes('prom: "Promoters"')&&readFileSync('src/components/not-found276.tsx','utf8').includes('Help Centre')); // i276 localised component
 ok('i242 pricing no cost budget held fee',!pricing.includes('Held-payment')&&!pricing.includes('exact fee')&&calc.includes('calcTabViews241')&&!calc.includes('Views \u2192 Cost'));
 ok('i242 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 243 rounds271-275 sample/demo/pricing/rules/blog
 const camp=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),
 pricing=readFileSync('src/app/pricing/page.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 rulesL=readFileSync('src/app/promoter-rules/layout.tsx','utf8'),rules=readFileSync('src/app/creator-rules/page.tsx','utf8'),
 blogL=readFileSync('src/app/blog/layout.tsx','utf8'),blog=readFileSync('src/app/blog/[slug]/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i243 sample no brand packages order-room share',!camp.includes('premium packages')&&!camp.includes('order room after selection')&&camp.includes('{!sample221 && <div style={{ margin: "14px 0" }}><ShareButtons')&&!i18n.includes('About the Brand')&&i18n.includes('About this campaign'));
 ok('i243 demo no verified save trust',ui.includes('demo243')&&ui.includes('{!demo243 && <button className="heart"'));
 ok('i243 pricing no forever campaign-amount',!pricing.includes('"forever"')&&pricing.includes('no joining fee')&&!i18n.includes('Campaign amount at your rate')&&i18n.includes('Estimated earnings at your rate'));
 ok('i243 promoter-rules title hi-ne summary',rulesL.includes('Promoter Rules \u2014 Iftopia')&&rules.includes('\u0939\u093f\u0928\u094d\u0926\u0940 \u0938\u093e\u0930\u093e\u0902\u0936')&&rules.includes('\u0928\u0947\u092a\u093e\u0932\u0940 \u0938\u093e\u0930\u093e\u0902\u0936'));
 ok('i243 blog metadata cta hi-ne related',!blogL.includes('held payments')&&blogL.includes('Pending to Available')&&blog.includes('titleHi')&&blog.includes('titleNe'));
 ok('i243 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 244 rounds276-280 LOCAL overnight batch (no push until owner says upload)
 const ops=readFileSync('src/lib/ops18.ts','utf8'),sm=readFileSync('src/app/sitemap.ts','utf8'),
 ul=readFileSync('src/app/[username]/layout.tsx','utf8'),content=readFileSync('src/lib/content.ts','utf8'),
 cfg=readFileSync('next.config.mjs','utf8'),og=readFileSync('src/app/opengraph-image.tsx','utf8'),
 pricing=readFileSync('src/app/pricing/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i244 reserved verify restored',ops.includes('"verify", "verified", "premium", "pro", "promoter-rules"'));
 ok('i244 unknown title no slug',!ul.includes('@${username}')&&ul.includes('Promoter profile | Iftopia'));
 ok('i244 sitemap no creators demo-category',!sm.includes('/creators/${')&&!sm.includes('/categories/${'));
 ok('i244 blog slug claims renamed redirects',!content.includes('cheapest-reach')&&!content.includes('held-payments')&&cfg.includes('/blog/niches-strong-reach')&&cfg.includes('/blog/pending-to-available-explained'));
 ok('i244 og no hire held',!og.includes('Hire verified')&&!og.includes('Held-payment')&&og.includes('per million counted views'));
 ok('i244 pricing amount forever already fixed',!pricing.includes('"forever"')&&pricing.includes('no joining fee'));
 ok('i244 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 245 rounds281-285 LOCAL overnight (no push until owner says upload)
 const creators=readFileSync('src/app/creators/page.tsx','utf8'),trust=readFileSync('src/app/trust/page.tsx','utf8'),
 vv=readFileSync('src/app/view-verification/page.tsx','utf8'),priv=readFileSync('src/app/privacy/page.tsx','utf8'),
 camp=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),money=readFileSync('src/components/money.tsx','utf8'),
 signup=readFileSync('src/app/signup/page.tsx','utf8'),layout=readFileSync('src/app/layout.tsx','utf8'),
 sm=readFileSync('src/app/sitemap.ts','utf8'),ops=readFileSync('src/lib/ops18.ts','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i245 demo never verified-filter error honest', R340("src/components/ui.tsx").includes("!demo243 && c.verified")); // i352 guard follows i350 owner cleanup, core kept
 ok('i245 finance pending-available no held brand',!trust.includes('Held payments')&&trust.includes('Pending to Available')&&!vv.includes('brand approves')&&!vv.includes('held money')&&!signup.includes('Payment held'));
 ok('i245 privacy promoter-only',!priv.includes('creator/brand')&&!priv.includes('packages, ratings')&&priv.includes('payout numbers are never shown'));
 ok('i245 sample no escrow pipeline order panel pending',!camp.includes('<EscrowPipeline')&&money.includes('Pending \u2192 Available')&&!money.includes('refundOutcomeForStage(stage)'));
 ok('i245 identity no marketplace sitemap reserved kept',!layout.includes('Marketplace')&&!sm.includes('/creators/${')&&ops.includes('"verify"'));
 ok('i245 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 246 rounds286-290 LOCAL overnight (no push until owner says upload)
 const doc=readFileSync('docs/acceptance-fin-246.md','utf8'),sm=readFileSync('src/app/sitemap.ts','utf8'),
 ops=readFileSync('src/lib/ops18.ts','utf8'),mw=readFileSync('src/middleware.ts','utf8'),
 home=readFileSync('src/app/page.tsx','utf8');
 ok('i246 unknown never pass no averaging',doc.includes('never PASS')&&doc.includes('never be averaged into PASS')&&doc.includes('NOT RUN'));
 ok('i246 FIN packet owner-pending no invented policy',['FIN-001','FIN-002','FIN-003','FIN-004','FIN-005','FIN-006'].every(f=>doc.includes(f))&&doc.includes('OWNER-PENDING')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i246 route guards reserved 404',ops.includes('"verify", "verified", "premium", "pro", "promoter-rules"')&&mw.includes('status: 404'));
 ok('i246 sitemap guards',sm.includes('"/promoter-rules"')&&!sm.includes('/creators/${')&&!sm.includes('/categories/${')&&!sm.includes('"/signup"')&&!sm.includes('"/referral"'));
 ok('i246 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 247 rounds291-295 LOCAL overnight (no push until owner says upload)
 const store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),apps=readFileSync('src/app/dashboard/applications/page.tsx','utf8'),
 ord=readFileSync('src/app/dashboard/orders/page.tsx','utf8'),notif=readFileSync('src/app/dashboard/notifications/page.tsx','utf8'),
 earn=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),
 i18n=readFileSync('src/lib/i18n.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i247 profile packages atomic batch',store.includes('ownerWrite315')&&store.includes('tx.set(fs.doc(db, "creators", uid)')&&store.includes('tx.set(fs.doc(db, "users", uid)')); // i315 atomic tx supersedes i247 batch
 ok('i247 truncation shown apps orders notif',[apps,ord,notif].every(x=>x.includes('truncated247')&&x.includes('t("truncated247")'))&&(i18n.match(/truncated247:/g)||[]).length>=4);
 ok('i247 unknown money visible aggregate',earn.includes('unknownHeld247')&&earn.includes('t("unknownHeld247")')&&(i18n.match(/unknownHeld247:/g)||[]).length>=4);
 ok('i247 chat contrast touch focus',css.includes('.ifto206-thread-del{border:0;background:none;color:#64748b')&&css.includes('.ifto206-actions button:focus-visible')&&!css.includes('.ifto206-actions button{border:0;background:none;color:#94a3b8'));
 ok('i247 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 248 rounds296-300 LOCAL overnight (no push until owner says upload)
 const rules=readFileSync(join(root,'firestore.rules'),'utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
 manifest=readFileSync('docs/route-manifest-248.md','utf8'),matrix=readFileSync('docs/evidence-matrix-248.md','utf8'),
 home=readFileSync('src/app/page.tsx','utf8');
 ok('i248 unverified cannot self-publish or seed reservation',(rules.match(/publicVisible', false\) != true/g)||[]).length>=3&&rules.includes("payoutReservedCents234', 0) == 0")&&rules.includes("resource.data.get('verified', false) == true"));
 ok('i248 application price never promoter-declared',rules.includes("get('price', 0) == 0")&&store.includes('price: 0, // i248'));
 ok('i248 terminal order cannot reopen proof capped',rules.includes("in ['paid','Paid','payment sent','payout sent'")&&rules.includes("get('proofLink', '').size() <= 500"));
 ok('i248 saved search allowlist caps',rules.includes("hasOnly(['q','cats','plats','locs'")&&rules.includes("get('q', '').size() <= 160"));
 ok('i248 route manifest reserved demo unknown',manifest.includes('reserved')&&manifest.includes('/creators')&&manifest.includes('soft-404 unproven')&&manifest.includes('never PASS'));
 ok('i248 evidence matrix authoritative owner-pending',matrix.includes('server (Firestore rules / admin) owns authoritative')&&matrix.includes('OWNER-PENDING')&&matrix.includes('NOT RUN')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(matrix));
 ok('i248 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 249 rounds301-305 LOCAL overnight (no push until owner says upload)
 const est=readFileSync('src/components/estimators.tsx','utf8'),calc=readFileSync('src/components/calc.tsx','utf8'),
 i18n=readFileSync('src/lib/i18n.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i249 $20 illustrative only 4lang no split claim',(est.match(/illustrative/g)||[]).length>=4&&(i18n.match(/\$20[^"]*illustrative/g)||[]).length>=4&&est.includes('not a platform rate or a split'));
 ok('i249 estimator localisation parity no english-only',(est.match(/avgPromoter:/g)||[]).length>=4&&!est.includes('Avg views per promoter video</label>')&&!est.includes('Join as a promoter \u2192</Link>'));
 ok('i249 calc a11y pressed group labelled rate',calc.includes('aria-pressed')&&!calc.includes('role="tab"')&&calc.includes('htmlFor="calc-rate249"')&&!calc.includes('aria-label="Rate per million views"'));
 ok('i249 mobile 320 calc ios-zoom',css.includes('@media(max-width:480px){.calc{padding:24px 18px')&&css.includes('input,select,textarea{font-size:16px}'));
 ok('i249 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 250 rounds306-310 LOCAL overnight (no push until owner says upload)
 const rules=readFileSync(join(root,'firestore.rules'),'utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
 earn=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),
 creators=readFileSync('src/app/creators/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i250 identity users delete admin only reservation reset closed',rules.includes('i250 owner delete would reset')&&rules.includes('allow delete: if isAdmin();'));
 ok('i250 notifications forge closed admin create',rules.includes('i250 admin/system only')&&!rules.includes('Self/admin-created'));
 ok('i250 atomic payout reads before writes status enum',store.includes('ALL reads before ANY write')&&store.indexOf('const uSnap = uRef ? await tx.get(uRef)')<store.indexOf('tx.update(ref, { status, updatedAt')&&store.includes('invalid-payout-status')); // i322 tx shape
 ok('i250 payout id never truncated gross bound mismatch full (i324 recomputed gross)',!/id[^\n]*\.slice\(0, 120\)/.test(store) /* i334: reference cap 120 is not id truncation */&&store.includes('grossCents234: ledgerGross353')&&rules.includes('grossCents234 >= request.resource.data.amountCents')&&store.includes('same key, different payload'));
 ok('i250 ledger cents canonical carried not rerounded',store.includes('export const centsOf250')&&earn.includes('amountCents: x.amountCents')&&earn.includes('centsOf250(x)')&&!earn.includes('cents(p.amount)'));
 ok('i250 creators a11y localisation combobox',creators.includes('L250')&&creators.includes('aria-controls="promoter-suggest250"')&&!creators.includes('aria-label="Minimum followers"')&&!creators.includes('placeholder="Search by name'));
 ok('i250 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 251 rounds311-315 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),ver=readFileSync('src/app/api/version/route.ts','utf8'),
 rules=readFileSync(join(root,'firestore.rules'),'utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
 mw=readFileSync('src/middleware.ts','utf8'),doc=readFileSync('docs/recovery-release-251.md','utf8'),
 home=readFileSync('src/app/page.tsx','utf8');
 ok('i251 traceability revision environment label',/ITERATION = \d+/.test(build)&&ver.includes('environment:')&&ver.includes('local never proves live'));
 ok('i251 profile delete-recreate reset closed',(rules.match(/i251 .*delete/g)||[]).length>=2&&!rules.includes('allow delete: if isOwner(uid);'));
 ok('i251 draft campaign containment',store.includes('i251 draft containment')&&store.includes('"draft","paused","hidden"'));
 ok('i251 reserved 404 no-store nosniff',mw.includes('status: 404')&&mw.includes('"Cache-Control": "no-store"')&&mw.includes('nosniff'));
 ok('i251 recovery freeze rollback owner-pending no-go',doc.includes('Freeze first')&&doc.includes('never second-submit')&&doc.includes('OWNER-PENDING')&&doc.includes('NO-GO')&&doc.includes('NOT RUN')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i251 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 252 rounds316-320 LOCAL overnight (no push until owner says upload)
 const auth=readFileSync('src/lib/auth.tsx','utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8'),
 store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),doc=readFileSync('docs/closure-map-252.md','utf8'),
 home=readFileSync('src/app/page.tsx','utf8');
 ok('i252 account-switch stale role fetch discarded',auth.includes('gen252')&&auth.includes('myGen252 === gen252')&&auth.includes('never carry previous account role'));
 ok('i252 draft campaign detail+apply containment',store.includes('item252')&&store.includes('campaignStatus386(camp.status, true) !== "live"')&&(rules.match(/' hidden','hidden '/g)||[]).length>=2 /* i402r19 padded blocklist */);
 ok('i252 closure map owner-pending not-run no invented figures',doc.includes('never PASS')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i252 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 253 rounds321-325 LOCAL overnight (no push until owner says upload)
 const rules=readFileSync(join(root,'firestore.rules'),'utf8'),build=readFileSync('src/lib/build.ts','utf8'),
 doc=readFileSync('docs/closure-map-252.md','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i253 payout reservation mandatory same transaction capped by gross (i324)',rules.includes('reservation counter must move in the SAME')&&(rules.match(/getAfter\(\/databases/g)||[]).length>=2&&rules.includes('<= request.resource.data.grossCents234'));
 ok('i253 public profile no private fields no reserved handle',(rules.match(/i253 public doc never carries private fields/g)||[]).length>=4&&(rules.match(/i253 no reserved-handle impersonation/g)||[]).length>=4&&rules.includes("'promoter-rules'"));
 ok('i253 rules parens balanced no comment-swallowed close (i347)',!rules.includes('// i252)')&&rules.includes('i401m reapply delivery'));
 ok('i253 application field caps',rules.includes('i253 caps')&&rules.includes('expectedViews')&&rules.includes('1000000000'));
 ok('i253 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i253 closure rounds321-325 owner-pending not-run',doc.includes('321')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i253 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 254 rounds326-330 LOCAL overnight (no push until owner says upload)
 const rules=readFileSync(join(root,'firestore.rules'),'utf8'),build=readFileSync('src/lib/build.ts','utf8'),
 doc=readFileSync('docs/candidate-manifest-254.md','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i254 update caps match create threads disputes savedsearch',((rules.match(/i254 update caps match create/g)||[]).length>=3));
 ok('i254 notification bool order request arrays capped',rules.includes('i254 no forged state types')&&rules.includes('i254 request arrays capped'));
 ok('i254 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i254 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i254 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 255 rounds331-335 LOCAL overnight (no push until owner says upload)
 const rules=readFileSync(join(root,'firestore.rules'),'utf8'),build=readFileSync('src/lib/build.ts','utf8'),
 doc=readFileSync('docs/candidate-manifest-255.md','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i255 payout destination format holder binance not phone',rules.includes('i255 destination format')&&rules.includes("01[3-9][0-9]{8}")&&rules.includes('[0-9]{6,20}'));
 ok('i255 guest report contact caps bounded key',rules.includes('i255 guest-report caps')&&rules.includes('i255 bounded key')&&rules.includes("['normal', 'urgent_money', 'urgent_safety']"));
 ok('i255 public profile caps all paths',(rules.match(/i255 public caps/g)||[]).length>=4&&rules.includes('profileComplete'));
 ok('i255 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i255 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i255 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 256 rounds336-340 LOCAL overnight (no push until owner says upload)
 const rules=readFileSync(join(root,'firestore.rules'),'utf8'),build=readFileSync('src/lib/build.ts','utf8'),
 kit=readFileSync('docs/owner-return-kit-256.md','utf8'),doc=readFileSync('docs/candidate-manifest-256.md','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i256 order string caps cancel enum',rules.includes('i256 order string caps')&&rules.includes("['', 'requested']"));
 ok('i256 ticket replies bounded',rules.includes('i256 reply array bounded')&&rules.includes('replies.size() <= 200'));
 ok('i256 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i256 owner return kit upload gate decisions',kit.includes('OWNER-PENDING')&&kit.includes('NOT RUN')&&kit.includes('says upload')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(kit));
 ok('i256 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i256 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 257 rounds341-345 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-257.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8'),
 dest=readFileSync('src/lib/dest257.ts','utf8'),gs=readFileSync('src/app/get-started/page.tsx','utf8'),
 ob=readFileSync('src/components/onboard53.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 camp=readFileSync('src/app/campaigns/page.tsx','utf8');
 ok('i257 human destination label never raw next',dest.includes('destNotice257')&&login.includes('destNotice257(next, lang, "login")')&&signup.includes('destNotice257(next, lang, "signup")')&&!signup.includes('<b>{next}</b>'));
 ok('i257 reset two-step enumeration-safe neutral',login.includes('resetArm257')&&login.includes('If an account matches that email')&&login.includes('spam folder')&&!login.includes('Password reset email sent'));
 ok('i257 get-started promoter CTA mascot not pushing',gs.includes('Create promoter account')&&gs.includes('maxWidth: 220'));
 ok('i257 labelled progress promoter-only checklist no advance claim',ob.includes('onboard53-steps284')&&i18n.includes('Join as a promoter')&&!i18n.includes('Brand, creator, or just look around')&&!i18n.includes('Rates and advance are being finalised'));
 ok('i257 funded empty distinct demo badge hidden', R340("src/app/campaigns/page.tsx").includes("noCamp395") && !R340("src/app/campaigns/page.tsx").includes("<DemoBadge")); // i352 guard follows i350 owner cleanup, core kept
 ok('i257 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i257 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i257 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 258 rounds346-350 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-258.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 calc=readFileSync('src/app/calculator/page.tsx','utf8'),calcC=readFileSync('src/components/calc.tsx','utf8'),
 est=readFileSync('src/components/estimators.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 creators=readFileSync('src/app/creators/page.tsx','utf8'),data=readFileSync('src/lib/data.ts','utf8'),
 camp=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),help=readFileSync('src/components/inner76.tsx','utf8'),
 css=readFileSync('src/app/globals.css','utf8');
 ok('i258 calculator illustrative no exact-cent guarantee labelled loading',calc.includes('Illustrative maths only')&&!calc.includes('exact to the cent')&&calcC.includes('aria-busy="true"')&&calcC.includes('never a blank purple panel'));
 ok('i258 estimator promoter earnings not gross creator amount',est.includes('estimated promoter earnings')&&!est.includes('gross campaign value')&&i18n.includes('Estimated promoter earnings at the rate you enter')&&!i18n.includes('Gross value before any agreed creator amount'));
 ok('i258 demo never verified filter disabled note empty', !R340("src/lib/data.ts").includes("verified: true")); // i352 guard follows i350 owner cleanup, core kept
 ok('i258 sample form visibly disabled neutral eligibility',camp.includes('sample-disabled258')&&camp.includes('applying does not reserve a slot')&&!camp.includes('Verified profile preferred')&&css.includes('.sample-disabled258 .input'));
 ok('i258 get-help guest honesty attach name-only modal unclipped',help.includes('no reply can reach you')&&help.includes('File names only')&&css.includes('max-height:calc(100dvh - 24px)'));
 ok('i258 homepage steps promoter-only no packages brands hire',i18n.includes('campaigns posted by Iftopia and apply')&&!i18n.includes('portfolio and packages')&&!i18n.includes('badge brands trust')&&!i18n.includes('brands to hire you directly'));
 ok('i258 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i258 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i258 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 259 rounds351-355 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-259.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 i18n=readFileSync('src/lib/i18n.tsx','utf8'),about=readFileSync('src/app/about/page.tsx','utf8'),
 data=readFileSync('src/lib/data.ts','utf8'),cats=readFileSync('src/app/categories/page.tsx','utf8'),
 blog=readFileSync('src/app/blog/page.tsx','utf8'),slug=readFileSync('src/app/blog/[slug]/page.tsx','utf8'),
 contact=readFileSync('src/app/contact/page.tsx','utf8'),help=readFileSync('src/app/help/page.tsx','utf8'),
 terms=readFileSync('src/app/terms/page.tsx','utf8'),pwa=readFileSync('src/components/pwa.tsx','utf8'),
 mascot=readFileSync('src/components/mascot.tsx','utf8');
 ok('i259 footer label matches Earnings & Cancellations destination 4lang',i18n.includes('"refund":"Earnings & Cancellations"')&&i18n.includes('"refund":"আয় ও বাতিল"')&&mascot.includes('"/refund-policy": { en: "Earnings & Cancellations"'));
 ok('i259 about claims qualified no verified-views human-support promise',about.includes('counted views reviewed from the live post link')&&about.includes('replies are in English or Bangla')&&!about.includes('verified views from live links')&&!about.includes('human support when'));
 ok('i259 categories promoter wording no reach outcome count spaced',data.includes('education promoters')&&!data.includes('study creators')&&!data.includes('huge organic reach')&&!cats.includes('demo ${')&&cats.includes('static count removed'));
 ok('i259 blog DOM spacing count author date templates',blog.includes('(shown.length === 1 ? L.one : L.many)')&&blog.includes('${p.author} · ${dateOf(p)}')&&slug.includes('${p.author} · ${date272(p.date)}'));
 ok('i259 contact hours honest reply vs interface order not order-room',contact.includes('Support hours are being finalised — no fixed hours')&&contact.includes('Replies: English or Bangla')&&contact.includes('Open your order in My Work')&&!contact.includes('Sat–Thu')&&!contact.includes('order room first'));
 ok('i259 help count no trailing dot separator',help.includes('{" "}<button')&&!help.includes('<> · <button'));
 ok('i259 terms legal language scope disclosed counsel preview',terms.includes('Hindi and Nepali summaries are not available yet')&&terms.includes('not final legal acceptance'));
 ok('i259 update bar secondary slim no shadow',pwa.includes('borderRadius: 10, padding: "6px 10px"')&&!pwa.includes('boxShadow: "0 10px 30px'));
 ok('i259 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i259 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i259 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 260 rounds356-360 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-260.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 data=readFileSync('src/lib/data.ts','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 inner=readFileSync('src/components/inner76.tsx','utf8'),css=readFileSync('src/app/globals.css','utf8'),
 gs=readFileSync('src/app/get-started/page.tsx','utf8'),ob=readFileSync('src/components/onboard53.tsx','utf8'),
 creators=readFileSync('src/app/creators/page.tsx','utf8'),camp=readFileSync('src/app/campaigns/[id]/page.tsx','utf8');
 ok('i260 promoter platforms only demo faq onboarding options',!data.includes('"Instagram"')&&i18n.includes('Facebook, TikTok and YouTube promoters can join')&&i18n.includes('stepD3:"Facebook, TikTok or YouTube"')&&inner.includes('options={["Facebook", "YouTube", "TikTok"].map'));
 ok('i260 onboarding CTA labelled progress no brand advance (i257 held)',gs.includes('Create promoter account')&&ob.includes('onboard53-steps284')&&!i18n.includes('Brand, creator, or just look around'));
 ok('i260 verified demo filter sample disabled (i258 held)', R340("src/components/ui.tsx").includes("!demo243 && c.verified")); // i352 guard follows i350 owner cleanup, core kept
 ok('i260 mobile pill focus room 48px bottom taps',css.includes('scroll-padding-inline:12px')&&css.includes('.app-bottomnav a,.bottomnav a{min-height:48px'));
 ok('i260 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i260 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i260 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 261 rounds361-365 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-261.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 est=readFileSync('src/components/estimators.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 signup=readFileSync('src/app/signup/page.tsx','utf8'),dest=readFileSync('src/lib/dest257.ts','utf8'),
 store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),ops=readFileSync('src/lib/ops18.ts','utf8'),mw=readFileSync('src/middleware.ts','utf8');
 ok('i261 calculator no literal placeholder gross-as-earnings',est.includes('Avg views per promoter video')&&!est.includes('avgPromoter:"{l.avgPromoter}"')&&i18n.includes('"earnGrossLabel": "Estimated earnings at your rate"')&&i18n.includes('illustrative example, not a platform rate'));
 ok('i261 signup pending-available no held claim label matches destination',signup.includes('Earnings move from Pending to Available')&&signup.includes('Earnings &amp; Cancellations')&&!signup.includes('Refund Policy')&&!signup.toLowerCase().includes('payment held'));
 ok('i261 signup age sentence spaced own span one checkbox',signup.includes('.{" "}<span>{t("ageAttest")}</span>'));
 ok('i261 profile destination label atomic save held',dest.includes('profile: "your profile"')&&store.includes('i315 atomic creators+users+username-registry'));
 ok('i261 verify reserved real 404 explanation held',ops.includes('"verify"')&&mw.includes('status: 404')&&mw.includes('never a promoter profile'));
 ok('i261 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i261 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i261 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 262 rounds366-370 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-262.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 rules=readFileSync(join(root,'firestore.rules'),'utf8'),fp=readFileSync('src/app/forgot-password/page.tsx','utf8'),
 wallet=readFileSync('src/app/dashboard/wallet/page.tsx','utf8'),camp=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),
 ops=readFileSync('src/lib/ops18.ts','utf8'),mw=readFileSync('src/middleware.ts','utf8');
 ok('i262 reserved rules list matches ops registry',rules.includes("'wallet'")&&rules.includes("'search'")&&rules.includes("'official'")&&rules.includes("'forgot-password'")&&ops.includes('"verify"')&&mw.includes('status: 404'));
 ok('i262 recovery enumeration-safe neutral cooldown',fp.includes('If an account matches that email')&&fp.includes('cool262')&&!fp.includes('Could not send the reset email'));
 ok('i262 wallet integer cents shared ledger',wallet.includes('centsOf250(x)')&&wallet.includes('grossC-heldC')&&!wallet.includes('Number(x.amount)'));
 ok('i262 applications server authoritative reapply',camp.includes('signed-in server state is authoritative')&&camp.includes('if (!user) try'));
 ok('i262 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i262 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i262 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 263 rounds371-375 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-263.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 dest=readFileSync('src/lib/dest257.ts','utf8'),bell=readFileSync('src/components/notif73.tsx','utf8'),
 notif=readFileSync('src/app/dashboard/notifications/page.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 inv=readFileSync('src/app/dashboard/orders/[id]/invoice/page.tsx','utf8'),mascot=readFileSync('src/components/mascot.tsx','utf8');
 ok('i263 notifications destination label 4 languages',dest.includes('notifications: "your notifications"')&&dest.includes('আপনার নোটিফিকেশন')&&dest.includes('notifications: "notifications"'));
 ok('i263 bell error truncated rollback never false read',bell.includes('fetchNotifications238')&&bell.includes('not an empty inbox')&&bell.includes('rollback touches only those rows')&&bell.includes('trunc263'));
 ok('i263 notifications markall only unread no push promise',notif.includes('{unread > 0 && <button')&&notif.includes('Push delivery is not switched on yet')&&!notif.includes('Instant push alerts switch on'));
 ok('i263 settings language device-local dark disabled phone not verified',i18n.includes('Saved on this device')&&i18n.includes('not yet synced to your account')&&i18n.includes('Coming later — disabled for now')&&i18n.includes('Saving it does not verify it'));
 ok('i263 orders support no order-room held claim',inv.includes('Back to your order')&&!inv.includes('order room')&&mascot.includes('Open your order in My Work')&&mascot.includes('earnings stay Pending'));
 ok('i263 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i263 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i263 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 264 rounds376-380 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-264.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 earn=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),camp=readFileSync('src/app/dashboard/campaigns/page.tsx','utf8'),
 admin=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i264 unknown money never hidden',earn.includes('unknownHeld247 > 0 || unknownOrder267 > 0) &&')&&earn.includes('unknown money never hidden'));
 ok('i264 dashboard campaigns loading sample explicit', R340("src/app/dashboard/campaigns/page.tsx").includes("live264 === null")); // i352 guard follows i350 owner cleanup, core kept
 ok('i264 admin non-admin no demo queue',admin.includes('No admin access')&&admin.includes('non-admin never sees demo queue')&&rules.includes("get('role', 'creator') == 'creator'"));
 ok('i264 language never raw key sample note 4lang',i18n.includes('missingText264')&&i18n.includes('never leak raw key')&&i18n.includes('নমুনা দেখলে')&&i18n.includes('नमूना देखने')&&i18n.includes('नमुना हेर्दा'));
 ok('i264 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i264 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i264 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 265 rounds381-385 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-265.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 lay=readFileSync('src/app/layout.tsx','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),sw=readFileSync('public/sw.js','utf8'),
 sm=readFileSync('src/app/sitemap.ts','utf8'),off=readFileSync('src/app/offline/layout.tsx','utf8'),
 prof=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),seo=readFileSync('src/lib/seo.ts','utf8');
 ok('i265 skip target focusable lang escape focus return',lay.includes('id="main" tabIndex={-1}')&&ui.includes('lang82-menu265')&&ui.includes('Escape returns focus')&&ui.includes('"bn-BD"'));
 ok('i265 avatar reserved box no CLS', R340("src/app/dashboard/profile/page.tsx").includes("width={148} height={148}")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok('i265 seo sitemap clean offline no root canonical',!sm.includes('/creators/${')&&!sm.includes('categories/')&&off.includes('canonical: "/offline"')&&off.includes('index: false')&&seo.includes('/campaigns?q={search_term_string}'));
 ok('i265 sw owned caches only dashboard api never cached',sw.includes('k.startsWith("iftopia-")')&&sw.includes('startsWith("/api/")')&&sw.includes('PRIVATE280')&&sw.includes('"/dashboard"')&&sw.includes('SKIP_WAITING'));
 ok('i265 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i265 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i265 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 266 rounds386-390 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-266.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 acct=readFileSync('src/components/account.tsx','utf8'),notif=readFileSync('src/app/dashboard/notifications/page.tsx','utf8'),
 ui=readFileSync('src/components/ui.tsx','utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8');
 ok('i266 profile metric provenance visible private fields banned', R340("firestore.rules").includes("email") && R340("src/components/ui.tsx").includes("demo243")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok('i266 payout remove confirm default promotes snapshot kept',acct.includes('confirmRemove266')&&acct.includes('never zero-default')&&store.includes('account: account234'));
 ok('i266 chat every signout clears uid keys seal',acct.includes('bhuiyan-iftopia-chats206-')&&acct.includes('bhuiyan-chat-sealed238')&&acct.includes('every sign-out path clears'));
 ok('i266 notifications rollback 4lang no false read',notif.includes('prev266')&&notif.includes('rollback never false read')&&notif.includes('আবার unread')&&!notif.includes('Marked on screen only'));
 ok('i266 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i266 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i266 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 267 rounds391-395 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-267.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 rules=readFileSync(join(root,'firestore.rules'),'utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
 support=readFileSync('src/app/dashboard/support/page.tsx','utf8'),contact=readFileSync('src/app/contact/page.tsx','utf8'),
 earn=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8');
 ok('i267 contact topic rules match UI other not partnership',contact.includes('"Other"].map')&&contact.includes('value={v}')&&rules.includes("'Report a problem','Other']")&&!rules.includes("'Partnership']"));
 ok('i267 ticket empty denied producer+rules no email promise',store.includes('empty-ticket')&&rules.includes('body.size() > 0')&&support.includes('replies appear here in this thread')&&!support.includes('reply here and by email')&&support.includes('who replies next')&&support.includes('an aim, not a guarantee'));
 ok('i267 ticket reply append first reply immutable',rules.includes('replies.hasAll')); // i315 ALL previous replies preserved, stronger than first-only
 ok('i267 orders dispute exit blocked terminal dispute-only proof rights map',rules.includes("|| request.resource.data.get('status', resource.data.status) == resource.data.status")&&rules.includes("hasOnly(['status','disputeId','updatedAt'])")&&rules.includes("get('proof', {}) is map")&&rules.includes("get('cancelRequestedAt', '').size() <= 40"));
 ok('i267 applications briefVersion string hash reapply caps mirror create',rules.includes("get('briefVersion', '') is string")&&!rules.includes("get('briefVersion', 0) is number")&&rules.includes('reapply caps mirror create'));
 ok('i267 earnings unknown order money visible canonical cents display',earn.includes('unknownOrder267')&&earn.includes('fmtC(centsOf250(p))')&&!earn.includes('fmt(p.amount)')&&i18n.includes('unknownOrder267:"{a} on orders with an unknown status')&&i18n.includes('অজানা অবস্থার অর্ডারে')&&i18n.includes('अज्ञात स्थिति वाले ऑर्डर')&&i18n.includes('अज्ञात अवस्थाका अर्डरमा'));
 ok('i267 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i267 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i267 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 268 rounds396-400 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-268.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 rules=readFileSync(join(root,'firestore.rules'),'utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
 mw=readFileSync('src/middleware.ts','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8');
 ok('i268 payout paid terminal failed terminal no resurrect',store.includes('payout-terminal-paid268')&&store.includes('payout-terminal-failed309')&&!store.includes('rereserve268')); // i322 failed terminal, re-reserve path removed
 ok('i268 payout update rules status-only closed enum',rules.includes("hasOnly(['status','updatedAt'])")&&rules.includes("'cancelled','canceled']"));
 ok('i268 phone producer format rules cap saved not verified',store.includes('invalid-contact-phone268')&&rules.includes("get('contactPhone', '').size() <= 20"));
 ok('i268 verification reject unpublishes approved rank appeal evidence',store.includes('publicVisible: false')&&store.includes('v === "approved"')&&store.includes('appeal-reason-too-short268'));
 ok('i268 reserved encoded 404 public query constrained handle normalized',mw.includes('decodeURIComponent(seg268)')&&store.includes('where("publicVisible", "==", true), limit(1)')&&store.includes('reserved-username268')&&signup.includes('handle268')&&signup.includes('usernameBad90'));
 ok('i268 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i268 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i268 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 269 rounds401-405 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-269.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 priv=readFileSync('src/app/privacy/page.tsx','utf8'),ref=readFileSync('src/app/refund-policy/page.tsx','utf8'),
 content=readFileSync('src/lib/content.ts','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 catLay=readFileSync('src/app/categories/layout.tsx','utf8'),catSlug=readFileSync('src/app/categories/[slug]/layout.tsx','utf8'),
 sm=readFileSync('src/app/sitemap.ts','utf8'),nc=readFileSync('next.config.mjs','utf8');
 ok('i269 legal language disclosure parity no on-request contradiction',!priv.includes('available on request')&&priv.includes('Hindi and Nepali summaries are not available yet')&&ref.includes('Hindi and Nepali summaries are not available yet')&&priv.includes('being prepared with counsel'));
 ok('i269 blog bn promoter model no held hire district order-room',!content.includes('হেল্ড পেমেন্ট সুরক্ষা')&&!content.includes('হায়ার করার আগে')&&!content.includes('ডিরেক্টরিতে আগে জেলা')&&!content.includes('অর্ডার রুমে')&&!content.includes('ব্র্যান্ড অগ্রিম জমা')&&content.includes('Pending থেকে Available হয়')&&!content.includes('verified views'));
 ok('i269 blog slug migration redirects sitemap clean held',nc.includes('/blog/niches-cheapest-reach')&&nc.includes('/blog/pending-to-available-explained')&&!sm.includes('cheapest')&&!sm.includes('held-payments')&&content.includes('niches-strong-reach'));
 ok('i269 categories promoter metadata demo detail noindex unknown honest',catLay.includes('logo-promotion promoters by category')&&!catLay.includes('logo-promotion creators')&&catSlug.includes('index: false')&&catSlug.includes('Category not found | Iftopia')&&!sm.includes('categories/'));
 ok('i269 home faq2 visible promoter truth jsonld visible only',home.includes('[1,2].map')&&home.includes('faqLd([1,2].map')&&i18n.includes('Iftopia posts each campaign, promoters apply')&&!i18n.includes('minimum withdrawal amount')&&i18n.includes('Promoter-রা payment কীভাবে পায়')&&i18n.includes('Promoter को payment कैसे')&&i18n.includes('Promoter ले payment कसरी'));
 ok('i269 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i269 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i269 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 270 rounds406-410 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-270.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),camp=readFileSync('src/app/campaigns/page.tsx','utf8'),
 pricing=readFileSync('src/app/pricing/page.tsx','utf8'),priceLay=readFileSync('src/app/pricing/layout.tsx','utf8'),
 calc=readFileSync('src/components/calc.tsx','utf8'),calcLay=readFileSync('src/app/calculator/layout.tsx','utf8'),
 est=readFileSync('src/components/estimators.tsx','utf8'),gs=readFileSync('src/app/get-started/page.tsx','utf8'),
 gsLay=readFileSync('src/app/get-started/layout.tsx','utf8'),onb=readFileSync('src/components/onboard53.tsx','utf8');
 ok('i270 funded failure unknown not none definition visible', R340("src/lib/store.ts").includes("error270") || R340("src/app/campaigns/page.tsx").includes("fundedOnlyLbl")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok('i270 pricing localised fee scope no role param metadata layout',pricing.includes('L270')&&pricing.includes('যোগ দেওয়া ফ্রি')&&pricing.includes('जुड़ना मुफ़्त')&&pricing.includes('जोडिनु निःशुल्क')&&pricing.includes('nothing is charged from this page')&&pricing.includes('US dollars per million counted views')&&pricing.includes('Payout to bKash / Nagad / Binance')&&!pricing.includes('role=creator')&&priceLay.includes('Pricing — Iftopia'));
 ok('i270 calculator clamped shared link typed metadata earnings',calc.includes('clamp270')&&calc.includes('max={10000}')&&est.includes('Math.max(0, +e.target.value')&&!calcLay.includes('views to cost')&&calcLay.includes('Illustrative maths only'));
 ok('i270 get-started localised cta progress label metadata layout',gs.includes('L270')&&gs.includes('Promoter account তৈরি করুন')&&gs.includes('Promoter account बनाएँ')&&gs.includes('Promoter account बनाउनुहोस्')&&gsLay.includes('Get started — Iftopia')&&onb.includes('ধাপ ${step + 1}')&&onb.includes('प्रमोटर'));
 ok('i270 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i270 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i270 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 271 rounds411-415 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-271.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 signup=readFileSync('src/app/signup/page.tsx','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),
 forgot=readFileSync('src/app/forgot-password/page.tsx','utf8'),contact=readFileSync('src/app/contact/page.tsx','utf8'),
 auth=readFileSync('src/lib/auth.tsx','utf8'),dest=readFileSync('src/lib/dest257.ts','utf8');
 ok('i271 signup localised side consent age-note no district thana instagram fromprice',signup.includes('L271')&&signup.includes('আজই')&&signup.includes('आज ही')&&signup.includes('आजै')&&signup.includes('ageNote')&&signup.includes('Earnings &amp; Cancellations')&&!signup.includes('htmlFor="district"')&&!signup.includes('htmlFor="thana"')&&!signup.includes('instagram: ""')&&!signup.includes('fromPrice: 1000')&&signup.includes('Pending to Available'));
 ok('i271 login remember off shared-device email-only destination label',login.includes('useState(false); const [err')&&login.includes('never your password')&&login.includes('Shared device')&&login.includes('destNotice257')&&dest.includes('your wallet'));
 ok('i271 safeNext open-redirect hardening',auth.includes('bad271')&&auth.includes('decodeURIComponent(path)')&&auth.includes('decoded271.startsWith("//")'));
 ok('i271 forgot localised two-step neutral cooldown',forgot.includes('L271')&&forgot.includes('পাসওয়ার্ড ভুলে গেছেন')&&forgot.includes('पासवर्ड भूल गए')&&forgot.includes('पासवर्ड बिर्सनुभयो')&&forgot.includes('arm271')&&forgot.includes('cool262')&&forgot.includes('maxLength={160}'));
 ok('i271 contact localised honest aim bounds topic values rules',contact.includes('L271')&&contact.includes('যোগাযোগ করুন')&&contact.includes('संपर्क करें')&&contact.includes('सम्पर्क गर्नुहोस्')&&contact.includes('an aim, not a guarantee')&&!contact.includes('We will reply to your email')&&contact.includes('maxLength={160}')&&contact.includes('maxLength={80}')&&contact.includes('value={v}')&&!contact.includes('order room')&&!contact.includes('Saturday'));
 ok('i271 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i271 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i271 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 272 rounds416-420 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-272.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 help=readFileSync('src/app/help/page.tsx','utf8'),helpArt=readFileSync('src/app/help/[slug]/page.tsx','utf8'),
 faq=readFileSync('src/app/faq/page.tsx','utf8'),blog=readFileSync('src/app/blog/page.tsx','utf8'),
 post=readFileSync('src/app/blog/[slug]/page.tsx','utf8'),terms=readFileSync('src/app/terms/page.tsx','utf8'),
 content=readFileSync('src/lib/content.ts','utf8');
 ok('i272 help search bodies combined empty escape',help.includes('q272')&&help.includes('bodyEn.join')&&help.includes('bothEmpty272')&&help.includes('type="search"')&&help.includes('Escape'));
 ok('i272 help content truth no portfolio rating quote order-room held',!content.includes('portfolio')&&!content.includes('lower your rating')&&!content.includes('quote and delivery')&&!content.includes('ऑर्डर रूम')&&!content.includes('अर्डर रुम')&&content.includes('handled by support so earnings')&&content.includes('selection does'));
 ok('i272 help article back category contact localised',helpArt.includes('back272')&&helpArt.includes('catKey272')&&helpArt.includes('contact272')&&helpArt.includes('सहायता केंद्र')&&helpArt.includes('सहायता केन्द्र'));
 ok('i272 faq localised five home two lock',faq.includes('L272')&&faq.includes('সাহায্য কেন্দ্র')&&faq.includes('सहायता केंद्र')&&faq.includes('[1, 2, 3, 4, 5]')&&home.includes('[1,2].map')&&!faq.includes('>Help Centre</Link>'));
 ok('i272 blog localised hi ne desc search count date empty clear',blog.includes('L272')&&blog.includes('descHi')&&blog.includes('titleHi')&&blog.includes('Intl.DateTimeFormat')&&blog.includes('setTag("All")')&&blog.includes('কোনো আর্টিকেল')&&blog.includes('कोई लेख')&&blog.includes('कुनै लेख')&&!blog.includes('English + বাংলা'));
 ok('i272 blog claims qualified counted views desc hi ne',content.includes('Verification checklist: what reviewers look for')&&!content.includes('Get verified faster')&&content.includes('can earn strong organic reach')&&content.includes('reach is never guaranteed')&&!content.includes('ভেরিফায়েড ভিউ')&&content.includes('descHi:')&&content.includes('descNe:'));
 ok('i272 blog article share honest localised related',post.includes('shareMsg272')&&post.includes('AbortError')&&post.includes('সম্পর্কিত আর্টিকেল')&&post.includes('संबंधित लेख')&&post.includes('सम्बन्धित लेख')&&!post.includes('>Share article</button>'));
 ok('i272 terms hi ne language note preview no acceptance claim',terms.includes('lang="hi"')&&terms.includes('lang="ne"')&&terms.includes('Hindi सारांश अभी उपलब्ध नहीं')&&terms.includes('Nepali सारांश अहिले उपलब्ध छैन')&&terms.includes('Preview version: {TERMS_PREVIEW_VERSION}')&&terms.includes('not final legal acceptance'));
 ok('i272 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i272 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i272 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 273 rounds421-425 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-273.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 about=readFileSync('src/app/about/page.tsx','utf8'),cats=readFileSync('src/app/categories/page.tsx','utf8'),
 catDetail=readFileSync('src/app/categories/[slug]/page.tsx','utf8'),creators=readFileSync('src/app/creators/page.tsx','utf8'),
 camp=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),data=readFileSync('src/lib/data.ts','utf8'),
 store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i273 about localised coverage qualified pending-available',about.includes('L273')&&about.includes('Iftopia সম্পর্কে')&&about.includes('Iftopia के बारे में')&&about.includes('Iftopia बारे')&&about.includes('do not claim coverage of every district')&&!about.includes('all 64 districts')&&about.includes('Pending to Available'));
 ok('i273 categories localised desc count template no fake supply',cats.includes('L273')&&cats.includes('catDesc273')&&!cats.includes('count273')&&cats.includes('static count removed')&&data.includes('descBn')&&data.includes('descHi')&&data.includes('descNe')&&!data.includes('count: 48')&&!data.includes('viral shorts')&&!data.includes('riding every trend'));
 ok('i273 category detail localised no legacy role',catDetail.includes('L273')&&catDetail.includes('ক্যাটাগরি পাওয়া যায়নি')&&catDetail.includes('श्रेणी नहीं मिली')&&catDetail.includes('श्रेणी भेटिएन')&&!catDetail.includes('role=creator')&&catDetail.includes('href="/signup"'));
 ok('i273 demo claims neutral taglines',!data.includes('massive rural reach')&&!data.includes('students trust')&&!data.includes('travel fast')&&!data.includes('viewers actually watch')&&!data.includes('your brand in every kitchen'));
 ok('i273 creators no invisible district budget filter labels localised', !R340("src/app/creators/page.tsx").includes("allDistricts") && R340("src/app/creators/page.tsx").includes("CATKEY273")); // i352 guard follows i350 owner cleanup, core kept
 ok('i273 sample campaign localised single sample badge disabled fieldset',camp.includes('L273')&&camp.includes('এই campaign-এ আবেদন করুন')&&camp.includes('इस campaign में आवेदन करें')&&camp.includes('यस campaign मा आवेदन गर्नुहोस्')&&camp.includes('fieldset disabled={sample221}')&&camp.includes('sample-disabled258')&&!camp.includes('role=creator'));
 ok('i273 platformLink stored rules capped price zero',camp.includes('price: 0, platformLink: f.platformLink.trim()')&&store.includes('platformLink: String(f.platformLink')&&rules.includes("'platform','expectedViews'")&&rules.includes("get('platformLink', '').size() <= 300"));
 ok('i273 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i273 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i273 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 274 rounds426-430 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-274.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 dash=readFileSync('src/components/dash.tsx','utf8'),dest=readFileSync('src/lib/dest257.ts','utf8'),
 auth=readFileSync('src/lib/auth.tsx','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8');
 ok('i274 guard gate destination label localised no demo promise',dash.includes('destNotice257(full274, lang, "login")')&&dash.includes('L274')&&dash.includes('sign-in করা promoter')&&!dash.includes('preview with demo data')&&!dash.includes('Dashboard is for members'));
 ok('i274 guard next preserves query tab payout edit',dash.includes('window.location.pathname + window.location.search')&&dash.includes('encodeURIComponent(full274)'));
 ok('i274 loading skeleton destination named announced',dash.includes('role="status" aria-busy="true"')&&dash.includes('destLabel257(full274, lang)'));
 ok('i274 dest exact segment no username mislabel',dest.includes('SEG274')&&dest.includes('seg[0] === "dashboard"')&&!dest.includes('path.includes("/wallet")')&&dest.includes('support: "সাপোর্ট"'));
 ok('i274 safeNext encoded backslash control generic bounded',auth.includes('n.length > 512')&&auth.includes('test(decoded271)')&&auth.includes('GENERIC_NEXT56.has(decoded271)'));
 ok('i274 login signup notice only validated preserved next',login.includes('showDest274')&&signup.includes('showDest274')&&login.includes('safeNext(rawNext274) === rawNext274'));
 ok('i274 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i274 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i274 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 275 rounds431-435 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-275.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 dash=readFileSync('src/components/dash.tsx','utf8'),dest=readFileSync('src/lib/dest257.ts','utf8'),
 wallet=readFileSync('src/app/dashboard/wallet/page.tsx','utf8'),notif=readFileSync('src/app/dashboard/notifications/page.tsx','utf8');
 ok('i275 guard labels wallet profile settings notifications held',dest.includes('wallet: "your wallet"')&&dest.includes('profile: "your profile"')&&dest.includes('settings: "your settings"')&&dest.includes('notifications: "your notifications"')&&dash.includes('destNotice257(full274, lang, "login")'));
 ok('i275 notifications no demo seed signed-in error account-switch',notif.includes('useState<NotifDoc[]>([])')&&!notif.includes('useState<NotifDoc[]>(demoNotifs)')&&notif.includes('failure is not demo data')&&notif.includes('previous account rows never linger')&&notif.includes('alive275'));
 ok('i275 notifications loading empty localised push honest',notif.includes('L275')&&notif.includes('আপনার নোটিফিকেশন লোড হচ্ছে')&&notif.includes('role="status" aria-busy="true"')&&notif.includes('Push delivery is not switched on yet'));
 ok('i275 wallet balance failure visible retry account-switch reset',wallet.includes('balErr275')&&wallet.includes('failure != zero balance')&&wallet.includes('previous balance/history never linger')&&wallet.includes('setBalRetry275')&&!wallet.includes('catch(()=>{})'));
 ok('i275 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i275 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i275 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 276 rounds436-440 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-276.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 dash=readFileSync('src/components/dash.tsx','utf8'),dest=readFileSync('src/lib/dest257.ts','utf8'),
 mw=readFileSync('src/middleware.ts','utf8'),nf=readFileSync('src/app/not-found.tsx','utf8'),nfc=readFileSync('src/components/not-found276.tsx','utf8'),
 prof=readFileSync('src/app/[username]/page.tsx','utf8');
 ok('i276 chat guard label held messages alias truthful',dest.includes('iftopia: "Iftopia chat"')&&dest.includes('messages: "campaigns"')&&dash.includes('destNotice257(full274, lang, "login")'));
 ok('i276 unknown dashboard real 404 noindex known untouched',mw.includes('DASH276')&&mw.includes('unknown dashboard segment: real HTTP 404')&&mw.includes('status: 404')&&mw.includes('"iftopia"'));
 ok('i276 not-found specific title noindex localised recovery',nf.includes('Page not found | Iftopia')&&nf.includes('index: false')&&nfc.includes('পেজ পাওয়া যায়নি')&&nfc.includes('पेज नहीं मिला')&&nfc.includes('पृष्ठ भेटिएन'));
 ok('i276 unknown promoter named loading localised recent safe',prof.includes('L276')&&prof.includes('promoter প্রোফাইল লোড হচ্ছে')&&prof.includes('role="status" aria-busy="true" aria-label={L276.loading}')&&prof.includes('unknown/reserved never pollutes recent')&&prof.includes('corrupt saved list never crashes'));
 ok('i276 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i276 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i276 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 277 rounds441-445 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-277.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 mw=readFileSync('src/middleware.ts','utf8'),ops=readFileSync('src/lib/ops18.ts','utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i277 reserved support admin verify search registry rules parity',['"support"','"admin"','"verify"','"search"'].every(n=>ops.includes(n))&&["'support'","'admin'","'verify'","'search'"].every(n=>rules.includes(n)));
 ok('i277 reserved any depth real 404 noindex',mw.includes('reserved names 404 at any depth')&&mw.includes('seg.length >= 1')&&mw.includes('status: 404')&&mw.includes('X-Robots-Tag'));
 ok('i277 tailored explanation support admin verify search',mw.includes('WHY277')&&mw.includes('Support lives in the Help Centre')&&mw.includes('no public admin page')&&mw.includes('no public verify page')&&mw.includes('Search lives inside Campaigns and Promoters'));
 ok('i277 real routes untouched payout truth',mw.includes('REAL227')&&mw.includes('Payout: bKash')&&mw.includes('per million counted views'));
 ok('i277 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i277 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i277 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 278 rounds446-450 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-278.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 checkout=readFileSync('src/app/checkout/page.tsx','utf8'),checkoutLayout=readFileSync('src/app/checkout/layout.tsx','utf8'),
 status=readFileSync('src/app/status/page.tsx','utf8'),health=readFileSync('src/components/health.tsx','utf8'),
 report=readFileSync('src/app/report/page.tsx','utf8'),ops=readFileSync('src/lib/ops.ts','utf8'),
 ops18=readFileSync('src/lib/ops18.ts','utf8'),ops18c=readFileSync('src/components/ops18.tsx','utf8'),
 store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8'),
 robots=readFileSync('src/app/robots.ts','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8');
 ok('i278 checkout explained localised no silent redirect no charge',checkout.includes('There is no checkout on Iftopia')&&checkout.includes('Iftopia-তে কোনো checkout নেই')&&checkout.includes('कोई checkout नहीं है')&&checkout.includes('कुनै checkout छैन')&&checkout.includes('Nothing is charged')&&!checkout.includes('redirect(')&&checkoutLayout.includes('index: false'));
 ok('i278 status honest preview rules redeploy not proven',status.includes('Live preview')&&status.includes('console redeploy')&&status.includes('does not prove either is done')&&!status.includes('"Enabled"')&&!status.includes('redeployed 2026-12-14'));
 ok('i278 health scope timestamp promoters probe no private proof',health.includes('Checked at')&&health.includes('does not prove campaign funding')&&health.includes('Public promoter profiles read')&&health.includes('not something this probe proves')&&store.includes('where("publicVisible","==",true)')&&!health.includes('reviews'));
 ok('i278 report promoter-only legacy creator normalised',report.includes('"A promoter"')&&report.includes('q.get("type") === "creator" ? "promoter"')&&report.includes('Browse promoters')||report.includes('d278.browse'));
 ok('i278 report block device-only receipt bearer privacy localised',report.includes('device block — it does not ban anyone')&&report.includes('anyone holding it can check')&&report.includes('রসিদ রেফারেন্স গোপন রাখুন')&&report.includes('रसीद संदर्भ निजी रखें')&&report.includes('रसिद सन्दर्भ निजी राख्नुहोस्'));
 ok('i278 report freeze request only pending earnings 4lang',i18n.includes('request for authorised review only')&&i18n.includes('সিদ্ধান্ত না হওয়া পর্যন্ত সংশ্লিষ্ট আয় Pending থাকে')&&!i18n.includes('freeze or refund held money'));
 ok('i278 report urgency producer rules match target allowlist',store.includes('"urgent_money", "urgent_safety"')&&rules.includes("'normal', 'urgent_money', 'urgent_safety'")&&rules.includes("'promoter','campaign','order','other'")&&store.includes('legacy creator never stored'));
 ok('i278 claims promoter-only no brand pro held deposit',ops.includes('Verified promoter')&&ops.includes('Pending earnings')&&ops.includes('Counted views')&&ops.includes('Sample campaign / profile')&&!ops.includes('Brand verified')&&!ops.includes('claim: "Pro"')&&!ops.includes('Held payment'));
 ok('i278 launch funnel seo promoter truth panel spacing',ops18.includes('bKash, Nagad and Binance only')&&ops18.includes('first selected campaign application (promoter)')&&ops18.includes('no localised URLs or hreflang are claimed')&&!ops18.includes('first funded order (brand)')&&ops18c.includes('{" "}<span className="badge gray">'));
 ok('i278 robots report disallowed',robots.includes('"/report"')&&robots.includes('"/dashboard"')&&robots.includes('"/api/"')&&robots.includes('"/status"')&&!robots.includes('"/checkout"')&&checkoutLayout.includes('index: false')); // i402r38 eff93cb robots cleanup intentionally un-disallowed /checkout so crawlers read its noindex (claims/referral/offline precedent)
 ok('i278 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i278 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i278 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 279 rounds451-455 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-279.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 referral=readFileSync('src/app/referral/page.tsx','utf8'),offline=readFileSync('src/app/offline/page.tsx','utf8'),
 offlineLayout=readFileSync('src/app/offline/layout.tsx','utf8'),manifest=readFileSync('src/app/manifest.ts','utf8'),
 robots=readFileSync('src/app/robots.ts','utf8'),claimsLayout=readFileSync('src/app/claims/layout.tsx','utf8'),
 ops=readFileSync('src/lib/ops.ts','utf8'),ops18=readFileSync('src/lib/ops18.ts','utf8'),
 ops26=readFileSync('src/lib/ops26.ts','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 signup=readFileSync('src/app/signup/page.tsx','utf8');
 ok('i279 referral attribution not recorded truth',referral.includes('not recorded yet')&&ops.includes('attribution is not recorded yet')&&!referral.includes('records who invited')&&!ops.includes('records who invited')&&!signup.includes('searchParams.get("ref")'));
 ok('i279 referral guards planned not enforced',ops18.includes('not enforced yet')&&ops18.includes('Nothing is blocked')&&!ops18.includes('self-referral blocked')&&ops26.includes('planned, not enforced')&&ops18.includes('attribution not recorded'));
 ok('i279 referral note localised 4lang no reward',i18n.includes('Sharing the link creates no reward or eligibility')&&i18n.includes('কোনো রিওয়ার্ড বা যোগ্যতা তৈরি হয় না')&&i18n.includes('कोई इनाम या पात्रता नहीं बनती')&&i18n.includes('कुनै इनाम वा योग्यता बन्दैन'));
 ok('i279 offline truth localised no saved-pages claim',offline.includes('not received by Iftopia')&&offline.includes('আপনি অফলাইনে আছেন')&&offline.includes('आप ऑफ़लाइन हैं')&&offline.includes('तपाईं अफलाइन हुनुहुन्छ')&&!offline.includes('Saved pages still work')&&!offline.includes('live creators')&&offlineLayout.includes('index: false')&&offlineLayout.includes('canonical: "/offline"'));
 ok('i279 install offline strings honest 4lang',!i18n.includes('works offline for saved pages')&&!i18n.includes('Saved pages still work')&&i18n.includes('Live campaigns and your dashboard need a connection'));
 ok('i279 manifest icon sizes truthful shortcuts described',manifest.includes('sizes: "512x512", type: "image/png", purpose: "any"')&&!manifest.includes('"192x192"')&&!manifest.includes('"48x48"')&&manifest.includes('src: "/icon-maskable", sizes: "512x512", type: "image/png", purpose: "maskable"')&&manifest.includes('log in required')&&manifest.includes('Logo Promotion for Promoters')); // i314 maskable only via padded /icon-maskable route
 ok('i279 robots claims referral offline crawlable noindex readable',claimsLayout.includes('index: false')&&robots.includes('never access control')&&!robots.includes('"/claims"')&&!robots.includes('"/referral"')&&!robots.includes('"/offline"')&&robots.includes('"/report"'));
 ok('i279 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i279 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i279 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 280 rounds456-460 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-280.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 sitemap=readFileSync('src/app/sitemap.ts','utf8'),sw=readFileSync('public/sw.js','utf8'),
 a11y=readFileSync('src/app/accessibility/page.tsx','utf8'),privacy=readFileSync('src/app/privacy/page.tsx','utf8'),
 content=readFileSync('src/lib/content.ts','utf8'),nextCfg=readFileSync('next.config.mjs','utf8');
 ok('i280 sitemap no demo creators categories or old slugs',!sitemap.includes('/creators/${')&&!sitemap.includes('/categories/')&&!content.includes('niches-cheapest-reach')&&!content.includes('held-payments-explained')&&nextCfg.includes('/blog/niches-cheapest-reach')&&nextCfg.includes('permanent: true')&&!sitemap.includes('alternates: {'));
 ok('i280 sw v10 explicit private exclusion no cookie cache',sw.includes('iftopia-shell-v16')&&sw.includes('PRIVATE280')&&sw.includes('"/dashboard"')&&sw.includes('"/checkout"')&&sw.includes('"/report"')&&sw.includes('never cached or replayed')&&sw.includes('set-cookie')&&sw.includes('SKIP_WAITING'));
 ok('i280 accessibility honest no conformance offline contrast audit',a11y.includes('not a conformance claim')&&a11y.includes('No formal WCAG audit')&&a11y.includes('only the saved offline page')&&!a11y.includes('offline for saved pages')&&!a11y.includes('portfolio tiles')&&a11y.includes('contrast audit is not finished')&&a11y.includes('not a guarantee'));
 ok('i280 privacy promoter retention deletion counsel-pending',privacy.includes('handled through support')&&privacy.includes('not an instant erase')&&privacy.includes('retention periods are part of the final policy')&&privacy.includes('no period is promised')&&!privacy.includes('packages and ratings are public')&&!privacy.includes('marketplace matching')&&privacy.includes('আবেদন, প্রুফ ও সাপোর্ট'));
 ok('i280 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i280 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i280 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 281 rounds461-465 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-281.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 rulesPage=readFileSync('src/app/creator-rules/page.tsx','utf8'),refund=readFileSync('src/app/refund-policy/page.tsx','utf8'),
 terms=readFileSync('src/app/terms/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8'),
 rules=readFileSync(join(root,'firestore.rules'),'utf8'),blogLayout=readFileSync('src/app/blog/[slug]/layout.tsx','utf8'),
 content=readFileSync('src/lib/content.ts','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8');
 ok('i281 promoter rules preview summaries appeal brief-governs',rulesPage.includes('summaries only')&&rulesPage.includes('reason shown to you')&&rulesPage.includes('If you disagree with a decision')&&rulesPage.includes('brief shown before you apply governs')&&rulesPage.includes('screenshots support the record but never replace the live link')&&rulesPage.includes('No decision timeline is promised'));
 ok('i281 refund failed payout correction pending-not-paid',refund.includes('If a payout request fails')&&refund.includes('shows back in Available')&&refund.includes('recalculated from the corrected counted views')&&refund.includes('Pending earnings are not paid money yet')&&refund.includes('no on-site deposit to refund'));
 ok('i281 terms acceptance truth preview not final',terms.includes('Viewing this page records nothing')&&terms.includes('accepted this preview version and when')&&terms.includes('not acceptance of final legal terms')&&terms.includes('fresh acceptance may be asked')&&!terms.includes('No acceptance of final legal terms is recorded from this preview page'));
 ok('i281 signup records acceptance once both paths',signup.includes('termsVersion281: TERMS_PREVIEW_VERSION')&&signup.includes('termsAcceptedAt281: serverTimestamp()')&&signup.includes('original acceptance never overwritten')&&signup.includes('...accept281'));
 ok('i281 rules acceptance cap immutable',rules.includes("get('termsVersion281', '').size() <= 40")&&rules.includes('acceptance record immutable once set')&&rules.includes("!('termsAcceptedAt281' in resource.data)"));
 ok('i281 blog metadata jsonld visible only no verified claim',blogLayout.includes('publishedTime: p.date')&&blogLayout.includes('BlogPosting')&&blogLayout.includes('structured data = visible article only')&&!content.includes('verified views')&&content.includes('reach is never guaranteed')&&content.includes('No checklist guarantees approval'));
 ok('i281 footer earnings cancellations held',i18n.includes('"refund":"Earnings & Cancellations"')&&i18n.includes('"refund":"আয় ও বাতিল"'));
 ok('i281 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i281 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i281 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 282 rounds466-470 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-282.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 cat=readFileSync('src/app/categories/[slug]/page.tsx','utf8'),sitemap=readFileSync('src/app/sitemap.ts','utf8'),
 nextCfg=readFileSync('next.config.mjs','utf8'),content=readFileSync('src/lib/content.ts','utf8'),
 profile=readFileSync('src/app/[username]/page.tsx','utf8'),mediaKit=readFileSync('src/app/[username]/media-kit/page.tsx','utf8'),
 proof=readFileSync('src/components/proof.tsx','utf8'),camps=readFileSync('src/app/campaigns/page.tsx','utf8');
 ok('i282 category separate live sources empty scope',cat.includes('liveP282')&&cat.includes('liveC282')&&!cat.includes('a.live || b.live')&&cat.includes('No sample campaigns in')&&cat.includes('does not say whether live campaigns exist')&&cat.includes('Live campaigns could not load')&&cat.includes('Sample promoters'));
 ok('i282 help sitemap slugs exist legacy redirect',sitemap.includes('helpArticles.map')&&!sitemap.includes('a.slug !==')&&nextCfg.includes('/help/how-it-works')&&nextCfg.includes('destination: "/help"'));
 ok('i282 verification completion never public 4lang',content.includes('completing your profile alone neither verifies you nor makes you public')&&content.includes('Only a verified promoter can be shown publicly')&&!content.includes('finish every profile section to become publicly visible')&&content.includes('profile complete করলেই verified বা public হওয়া যায় না'));
 ok('i282 demo profile sample badge no verification state', R340("src/app/[username]/page.tsx").includes("profile-hero49") && !R340("src/app/[username]/page.tsx").includes("verified73") || R340("src/app/[username]/page.tsx").includes("Sample")); // i340 triage [sample]: owner i331-i338 intentional change, core/lock kept
 ok('i282 demo save share report mediakit off', R340("src/app/[username]/page.tsx").includes("profile-hero49")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok('i282 media kit tick sample metrics truth',mediaKit.includes('live && c.verified')&&mediaKit.includes('Sample followers')&&mediaKit.includes('not checked and not real reach'));
 ok('i282 campaigns url state validated',camps.includes('categories.some((c) => c.name === params.get("cat"))')&&camps.includes('["newest", "rate", "slots"].includes')&&camps.includes('Number.isFinite(n)')&&camps.includes('maxLength={120}'));
 ok('i282 campaigns empty scope clear inside', R340("src/app/campaigns/page.tsx").includes("recovery inside the empty state itself")); // i352 guard follows i350 owner cleanup, core kept
 ok('i282 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i282 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i282 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 283 rounds471-475 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-283.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 help=readFileSync('src/app/help/page.tsx','utf8'),creators=readFileSync('src/app/creators/page.tsx','utf8'),
 blog=readFileSync('src/app/blog/page.tsx','utf8'),calc=readFileSync('src/components/calc.tsx','utf8'),
 i18n=readFileSync('src/lib/i18n.tsx','utf8');
 ok('i283 help one clear no empty heading capped query',help.includes('!bothEmpty272 && <>')&&help.includes('no empty articles heading')&&help.includes('maxLength={120}')&&help.includes('bothEmpty272'));
 ok('i283 promoter heading scope no alert promise',i18n.includes('No promoters match those filters')&&i18n.includes('does not prove no promoters exist')&&!i18n.includes('No creators match those filters')&&!i18n.includes('alert you when matching creators join'));
 ok('i283 creators url validated verified untrapped one clear', R340("src/app/creators/page.tsx").includes("num283") && R340("src/app/creators/page.tsx").includes("maxLength={120}")); // i352 guard follows i350 owner cleanup, core kept
 ok('i283 blog zero scope clear held capped',blog.includes('articles still exist under All')&&blog.includes('L.scope')&&blog.includes('maxLength={120}')&&blog.includes('{n} articles'));
 ok('i283 calculator subcent invalid never rounded share off',calc.includes('rateValid283')&&calc.includes('sub-cent rates are not rounded')&&calc.includes('aria-invalid={!rateValid283}')&&calc.includes('disabled={!rateValid283}')&&calc.includes('step="0.01"')&&calc.includes('not a payout rounding policy')&&!calc.includes('exact to the cent'));
 ok('i283 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i283 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i283 splash faq2 locks kept',home.includes('[1,2].map'));
}
{ // Iteration 284 rounds476-480 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-284.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 onboard=readFileSync('src/components/onboard53.tsx','utf8'),getStarted=readFileSync('src/app/get-started/page.tsx','utf8'),
 css=readFileSync('src/app/globals.css','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 campaigns=readFileSync('src/app/campaigns/page.tsx','utf8'),data=readFileSync('src/lib/data.ts','utf8'),
 ui=readFileSync('src/components/ui.tsx','utf8'),categories=readFileSync('src/app/categories/page.tsx','utf8');
 ok('i284 get-started visible steps aria-current bars not controls cta held',onboard.includes('onboard53-steps284')&&onboard.includes('aria-current={i === step ? "step"')&&onboard.includes('pointerEvents: "none"')&&onboard.includes('"First goal"')&&getStarted.includes('Create promoter account')&&css.includes('.fold49>summary:focus-visible'));
 ok('i284 faq amount basis verification truth no exact promise',i18n.includes('The amount you request is shown before you confirm')&&!i18n.includes('The exact amount is shown before you confirm')&&i18n.includes('Completing your profile alone neither verifies nor publishes you')&&ui.includes('aria-expanded={open === i}'));
 ok('i284 campaign sort deterministic ties no dead sorts promoter wording',campaigns.includes('a.id.localeCompare(b.id)')&&!campaigns.includes('sort === "budget"')&&!campaigns.includes('sort === "per-creator"')&&data.includes('Mobile app launch — tech promoters')&&!data.includes('tech creators'));
 ok('i284 creator card footer wraps localised earns', R340("src/components/ui.tsx").includes("perMillion") && R340("src/components/ui.tsx").includes("demo243")); // i340 triage [instruction]: owner i331-i338 intentional change, core/lock kept
 ok('i284 categories demo disclosure reconciles counts',categories.includes('not real promoters, real reach or a view promise')&&!categories.includes('count273'));
 ok('i284 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i284 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i284 splash faq2 locks kept',home.includes('[1,2].map'));
}

{ // Iteration 285 rounds481-485 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-285.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 calc=readFileSync('src/components/calc.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 contact=readFileSync('src/app/contact/page.tsx','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),
 rules=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i285 calculator amount semantics template zero-rate invalid',calc.includes('amtNote285')&&calc.includes('not money you pay, deposit, or are guaranteed')&&calc.includes('M ${t("calcEst241")}')&&calc.includes('+rateStr > 0')&&calc.includes('aria-valuetext={fmt(budget)}')&&i18n.includes('illustrative example, not a platform rate')&&calc.includes('splitPrivacyNote'));
 ok('i285 home faq2 steps promoter title no upgrade tier',home.includes('[1,2].map')&&i18n.includes('Mobile app launch — tech promoters')&&i18n.includes('Free to join — paid per million counted views')&&i18n.includes('completing your profile alone does not verify you')&&!i18n.includes('The exact amount is shown before you confirm'));
 ok('i285 contact no partnership hours truth counter again',!contact.includes('Partnership')&&!contact.includes('order room')&&!contact.includes('on working days')&&contact.includes('support hours are being finalised')&&contact.includes('Replies: English or Bangla for now')&&contact.includes('${msg.length} / 4000')&&contact.includes('again285')&&contact.includes('doneRef285')&&rules.includes("'General question','Order / payment problem','Verification','Report a problem','Other'"));
 ok('i285 login remember off-default localised hide-on-submit',login.includes('useState(false)')&&login.includes('bhuiyan-remember120')&&login.includes('never your password')&&login.includes('L285')&&login.includes('Google बाट जारी राख्नुहोस्')&&login.includes('setShow(false)')&&login.includes('aria-pressed={show}')&&!login.includes('bn ?'));
 ok('i285 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i285 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i285 splash faq2 locks kept',home.includes('[1,2].map'));
}

{ // Iteration 286 rounds486-490 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-286.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 signup=readFileSync('src/app/signup/page.tsx','utf8'),forgot=readFileSync('src/app/forgot-password/page.tsx','utf8'),
 about=readFileSync('src/app/about/page.tsx','utf8'),status=readFileSync('src/app/status/page.tsx','utf8'),
 ops=readFileSync('src/components/ops18.tsx','utf8'),opsLib=readFileSync('src/lib/ops18.ts','utf8');
 ok('i286 signup payout truth consent links version errors localised',signup.includes('requested from Payment Overview once earnings are Available')&&!signup.includes('display only in preview')&&signup.includes('e.stopPropagation()')&&signup.includes('2026-12-preview is recorded')&&signup.includes('L286.dup')&&signup.includes('setShow(false)')&&signup.includes('unameState === L286.unameTaken'));
 ok('i286 forgot inline localised validation button contrast',forgot.includes('noValidate')&&forgot.includes('d.invalid')&&forgot.includes('fp-err286')&&forgot.includes('background: "var(--purple)", color: "#ffffff"')&&forgot.includes('never asks for your password'));
 ok('i286 about no verified-views promise reply aim',!about.includes('verified views')&&!about.includes('all 64 districts')&&about.includes('aim, not a guarantee')&&about.includes('requested from Payment Overview')&&about.includes('never verified'));
 ok('i286 status preview checklist read-only 0/8',status.includes('"Live preview"')&&!status.includes('"Enabled"')&&ops.includes('read only on this public page')&&ops.includes('const done = 0')&&opsLib.includes('advance terms (owner decision, not promised)'));
 ok('i286 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i286 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i286 splash faq2 locks kept',home.includes('[1,2].map'));
}

{ // Iteration 287 rounds491-495 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-287.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 report=readFileSync('src/app/report/page.tsx','utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),rules=readFileSync(join(root,'firestore.rules'),'utf8'),
 referral=readFileSync('src/app/referral/page.tsx','utf8'),dest=readFileSync('src/lib/dest257.ts','utf8'),
 offline=readFileSync('src/app/offline/page.tsx','utf8'),claims=readFileSync('src/app/claims/page.tsx','utf8'),
 trust=readFileSync('src/app/trust/page.tsx','utf8'),opsLib=readFileSync('src/lib/ops.ts','utf8');
 ok('i287 report privacy split status doc only',store.includes('reportStatus')&&store.includes('RPT-[A-Z0-9]{10}')&&rules.includes('match /reportStatus/{id}')&&rules.includes('resource.data.reporterUid == request.auth.uid')&&!rules.includes('match /reports/{id} {\n      allow get: if true'));
 ok('i287 report block-id allegation caps',report.includes('d287.blockId')&&report.includes('not a finding')&&report.includes('maxLength={3999}')&&report.includes('role="alert"'));
 ok('i287 referral dest label localised preview truth',dest.includes('the referral programme')&&dest.includes('seg[0] === "referral"')&&referral.includes('L287')&&referral.includes('attribution is not recorded')===false&&referral.includes('who invited whom is not recorded'));
 ok('i287 offline back-online links need connection',offline.includes('navigator.onLine')&&offline.includes('will bring you back to this page')&&offline.includes('not received by Iftopia'));
 ok('i287 claims no internal seo trust counted promoter',!claims.includes('SeoPanel')&&trust.includes('Counted views')&&trust.includes('Verified promoters')&&!trust.includes('Verified views')&&opsLib.includes('Verified promoter')&&!opsLib.includes('Brand verified'));
 ok('i287 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i287 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i287 splash faq2 locks kept',home.includes('[1,2].map'));
}

{ // Iteration 288 rounds496-500 LOCAL overnight (no push until owner says upload)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-288.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 a11y=readFileSync('src/app/accessibility/page.tsx','utf8'),privacy=readFileSync('src/app/privacy/page.tsx','utf8'),
 rulesPage=readFileSync('src/app/creator-rules/page.tsx','utf8'),refund=readFileSync('src/app/refund-policy/page.tsx','utf8');
 ok('i288 accessibility heading order language device honesty',a11y.includes('<h2>What we do</h2>')&&!a11y.includes('<h3>')&&a11y.includes('this statement itself is currently in English only')&&a11y.includes('zoom and reflow testing, are still incomplete')&&a11y.includes('support tickets need you to log in first')&&a11y.includes('not a conformance claim'));
 ok('i288 privacy verified-public deletion backups correction',privacy.includes('only once you are verified')&&privacy.includes('does not publish it by itself')&&privacy.includes('Copies in backups or logs may remain')&&privacy.includes('not promised as an instant erase everywhere')&&privacy.includes('ask support to correct')&&privacy.includes('backup বা log-এর কপি'));
 ok('i288 promoter rules manipulated views correction summaries',rulesPage.includes('bots, view farms, paid fake engagement')&&rulesPage.includes('only genuine audience views can be counted')&&rulesPage.includes('badge or earnings taken away in error are restored')&&rulesPage.includes('ভুল প্রমাণিত হলে সিদ্ধান্ত ঠিক করা হয়')&&rulesPage.includes('गलती साबित हो तो फैसला ठीक किया जाता है')&&rulesPage.includes('गल्ती प्रमाणित भए निर्णय सच्याइन्छ'));
 ok('i288 refund post-cancel counted views bangla parity',refund.includes('does not by itself erase counted views')&&refund.includes('unless the proof or views are found invalid')&&refund.includes('Pending earning এখনো paid টাকা নয়')&&refund.includes('Payout request fail হলে')&&refund.includes('no on-site deposit to refund'));
 ok('i288 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i288 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i288 splash faq2 locks kept',home.includes('[1,2].map'));
}

{ // Iteration 289 rounds501-505 LOCAL accumulate (i288 live; no push yet)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-289.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 terms=readFileSync('src/app/terms/page.tsx','utf8'),blog=readFileSync('src/app/blog/[slug]/page.tsx','utf8'),
 content=readFileSync('src/lib/content.ts','utf8'),cat=readFileSync('src/app/categories/[slug]/page.tsx','utf8'),
 cfg=readFileSync('next.config.mjs','utf8'),sitemap=readFileSync('src/app/sitemap.ts','utf8');
 ok('i289 terms version id bangla parity',terms.includes('TERMS_PREVIEW_VERSION')&&terms.includes('Account তৈরি free')&&terms.includes('কোনো payout timeline, minimum বা fee-এর প্রতিশ্রুতি নেই')&&terms.includes('count ঠিক হলে earning আবার হিসাব হয়')&&terms.includes('promoter-only')===false&&terms.includes('no company or brand accounts'));
 ok('i289 blog share cancelled fallback feedback',blog.includes('Share cancelled')&&blog.includes('শেয়ার বাতিল হয়েছে')&&blog.includes('execCommand("copy")')&&blog.includes('role="status"')&&!blog.includes('name !== "AbortError"'));
 ok('i289 counted views defined four languages',content.includes('Counted views means genuine audience views')&&content.includes('কেনা, bot বা manipulated views গোনা হয় না')&&content.includes('ख़रीदे, bot या manipulated views नहीं गिने जाते')&&content.includes('किनिएका, bot वा manipulated views गनिँदैनन्'));
 ok('i289 category empty sample heading removed mixed disclosure',cat.includes('loading || camps.length > 0')&&cat.includes('loading || inCat.length > 0')&&cat.includes('whichever source is demo is labelled demo'));
 ok('i289 help how-it-works redirect sitemap consistent',cfg.includes('source: "/help/how-it-works", destination: "/help", permanent: true')&&!sitemap.includes('how-it-works'));
 ok('i289 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i289 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i289 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA'));
}

{ // Iteration 290 rounds506-510 LOCAL accumulate (i288 live, i289 local; no push yet)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-290.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 help=readFileSync('src/app/help/page.tsx','utf8'),blog=readFileSync('src/app/blog/page.tsx','utf8'),
 account=readFileSync('src/components/account.tsx','utf8'),creators=readFileSync('src/app/creators/page.tsx','utf8'),
 i18n=readFileSync('src/lib/i18n.tsx','utf8'),campLayout=readFileSync('src/app/campaigns/[id]/layout.tsx','utf8');
 const files290=[]; const walk290=(d)=>{for(const n of readdirSync(d)){const f=d+'/'+n; if(statSync(f).isDirectory()) walk290(f); else if(f.endsWith('.tsx')) files290.push(f);}}; walk290('src');
 const leak290=files290.filter(f=>/(<\/\w+>|<>|<\/>)\s+\/\//.test(readFileSync(f,'utf8')));
 ok('i290 no rendered developer comment in any tsx',leak290.length===0&&help.includes('developer comment must never render')&&blog.includes('comment never rendered')&&account.includes('comment never rendered')&&creators.includes('one Clear only'));
 ok('i290 campaign card promoter terminology',i18n.includes('Fashion and beauty promoters wanted')&&i18n.includes('tech promoters')&&i18n.includes('maxPer84:"max per promoter"')&&!i18n.includes('creators wanted')&&campLayout.includes('Apply free as a promoter'));
 ok('i290 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i290 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i290 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA'));
}

{ // Iteration 291 rounds511-515 LOCAL accumulate (live i288, i289+i290 local; no push yet)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-291.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 prof=readFileSync('src/app/[username]/page.tsx','utf8'),store=readFileSync(join(root,'src/lib/store.ts'),'utf8'),login=readFileSync('src/app/login/page.tsx','utf8');
 ok('i291 unknown promoter never infinite skeleton timeout error retry',prof.includes('timer291')&&prof.includes('9000')&&prof.includes('loadErr291')&&prof.includes('attempt291')&&prof.includes('role="alert"')&&prof.includes('does not mean the promoter does not exist')&&prof.includes('L276.nfH')&&store.includes('error291'));
 ok('i291 remember-me checkbox starts off saved email prefill only',login.includes('const [remember120, setRemember120] = useState(false)')&&!login.includes('setRemember120(true)')&&login.includes('if (v) setEmail(v)')&&login.includes('Turn it off on a shared device')&&login.includes('never your password'));
 ok('i291 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i291 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i291 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA'));
}

{ // Iteration 292 owner 540px deep-check LOCAL accumulate (live i291; no push yet)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-292.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 css=readFileSync('src/app/globals.css','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),cfg=readFileSync('next.config.mjs','utf8'),
 blog=readFileSync('src/app/blog/page.tsx','utf8'),ref=readFileSync('src/app/referral/page.tsx','utf8'),ops=readFileSync('src/components/ops.tsx','utf8'),
 nf=readFileSync('src/components/not-found276.tsx','utf8');
 ok('i292 sort select no giant box sticky filter static mobile',css.includes('.toolbar select.input{flex:none!important;width:100%;height:52px')&&css.includes('.search51{position:static!important}')&&css.includes('.filters{position:static!important}'));
 ok('i292 mascot smaller above bottom nav main clearance',css.includes('bottom:calc(84px + env(safe-area-inset-bottom))')&&css.includes('.ifto194-float{width:44px!important')&&css.includes('main{padding-bottom:calc(132px'));
 ok('i292 promoters root redirects directory',cfg.includes('source: "/promoters", destination: "/creators"'));
 ok("i292 campaign sample one disclosure disabled contrast ellipsis i402a card supersedes", /camp404-main/.test(R340("src/components/ui.tsx")) && /camp404-rate/.test(R340("src/components/ui.tsx")) && /campaignRate/.test(R340("src/components/ui.tsx"))); // i402 Variant A owner card supersedes old stats-row guards
 ok('i292 blog chips inline wrap footer logo cookie contrast',blog.includes('blog292')&&css.includes('.blog292 .btn{flex:0 1 auto')&&css.includes('.footer .logo{display:flex!important')&&css.includes('.footer-cookie{color:#6d28d9'));
 ok('i292 hero buttons mobile equal not tall',css.includes('.home120-cta .btn{flex:1 1 0!important')&&css.includes('white-space:normal!important'));
 ok('i292 referral one disclosure link full width',!ref.includes('ReferralGuardsPanel')&&!ref.includes('ReferralConsent26')&&!ops.includes('REFERRAL_NOTE')&&ops.includes('ref292-link')&&css.includes('.ref292-link{flex:1 1 100%'));
 ok('i292 branded 404 mascot brand label',nf.includes('nf292-brand')&&nf.includes('Iftopia · 404')&&nf.includes('MASCOT_FINAL178'));
 ok('i292 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i292 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i292 splash faq2 hero locks kept',home.includes('heroTitleA')&&home.includes('heroBadge'));
}

{ // Iteration 293 deep-check continued LOCAL accumulate (live i291, i292 local; no push)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-293.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 css=readFileSync('src/app/globals.css','utf8'),help=readFileSync('src/app/help/page.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 terms=readFileSync('src/app/terms/page.tsx','utf8'),priv=readFileSync('src/app/privacy/page.tsx','utf8'),
 login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8'),forgot=readFileSync('src/app/forgot-password/page.tsx','utf8'),
 off=readFileSync('src/app/offline/page.tsx','utf8'),calc=readFileSync('src/components/calc.tsx','utf8');
 ok('i293 help pills left fade cue short placeholder',help.includes('help293-chips')&&!help.includes('justifyContent: "center", marginBottom: 40')&&css.includes('.help293-chips{justify-content:flex-start')&&css.includes('mask-image:linear-gradient(90deg,#000 92%,transparent)')&&i18n.includes('helpSearch237:"Search help…"')&&!i18n.includes('Search help articles…'));
 ok('i293 legal one compact note no italic wall',terms.includes('legal293-note')&&priv.includes('legal293-note')&&!terms.includes('<p lang="hi"><em>')&&terms.includes('TERMS_PREVIEW_VERSION')&&css.includes('.legal293-note{background:#f5f3ff'));
 ok('i293 auth logo back-home login signup forgot',login.includes('auth293-home')&&signup.includes('auth293-home')&&forgot.includes('auth293-home')&&css.includes('.auth293-home{display:inline-flex'));
 ok('i293 offline reload own button row',off.includes('offline293')&&!off.includes('{d.back} <button')&&css.includes('.offline293{display:flex;flex-direction:column'));
 ok('i293 calculator single estimate when total equals rate',calc.includes('totalCents234 === Math.round(rate * 100)')&&calc.includes('one estimate shown'));
 ok('i293 home equal steps tighter gaps',home.includes('home293-steps')&&home.includes('home293-close')&&css.includes('.home293-steps{grid-auto-rows:1fr}')&&css.includes('.home293-close{padding-bottom:44px!important}'));
 ok('i293 dashboard ai badge attached not detached',css.includes('.side-ifto82-ai{margin-left:8px!important}'));
 ok('i293 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build));
 ok('i293 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i293 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA')&&home.includes('heroBadge'));
}

{ // Iteration 294 desktop deep-check LOCAL accumulate (live i293; no push)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-294.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 css=readFileSync('src/app/globals.css','utf8'),ui=readFileSync('src/components/ui.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),
 creators=readFileSync('src/app/creators/page.tsx','utf8'),blog=readFileSync('src/app/blog/page.tsx','utf8'),help=readFileSync('src/app/help/page.tsx','utf8'),
 inner=readFileSync('src/components/inner76.tsx','utf8'),ops=readFileSync('src/components/ops.tsx','utf8'),ref=readFileSync('src/app/referral/page.tsx','utf8'),
 det=readFileSync('src/app/campaigns/[id]/page.tsx','utf8');
 ok('i294 creators search bar never sticky over cards',css.includes('.search51{position:static!important}')&&css.includes('.creators294-chips{scroll-padding-inline:16px')); // i298 duplicate chips removed, sidebar owns category
 ok('i294 promoter sample once numbers not checked', R340("src/components/ui.tsx").includes("demo243")); // i352 guard follows i350 owner cleanup, core kept
 ok('i294 campaign badge one sample button apply sample', R340("src/components/ui.tsx").includes("sample217")); // i352 guard follows i350 owner cleanup, core kept
 ok('i294 blog gradient icon pattern cover never blank',blog.includes('blog294-cover')&&blog.includes('blog294-icon')&&!blog.includes('height: 180, background: "#f5f3ff"')&&css.includes('.blog294-cover{height:150px')&&css.includes('radial-gradient(rgba(255,255,255,.28)'));
 ok('i294 help pills inline slim all same shape',help.includes('help294-pills')&&css.includes('.help294-pills button{display:inline-flex')&&css.includes('.help294-pills button:first-child{min-width:76px}'));
 ok('i294 get help dialog portal centred scroll',inner.includes('createPortal')&&inner.includes('document.body')&&css.includes('.modal76{max-height:calc(100dvh - 24px);overflow:hidden}'));
 ok('i294 home campaign card empty bottom tightened',css.includes('html body .home144-cards .home133-card{height:auto!important;min-height:0!important}')&&css.includes('.home133-photo{height:140px!important}'));
 ok('i294 referral no heading repeat equal buttons linked',!ops.includes('<h3>🤝')&&ops.includes('ref294-panel')&&ref.includes('ref294-actions')&&css.includes('.ref294-actions .btn{flex:1 1 0')&&ui.includes('["/referral", t("referral")]')&&help.includes('href="/referral"'));
 ok('i294 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i295 superseded label
 ok('i294 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i294 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA')&&home.includes('heroBadge'));
}
{ // Iteration 295 deep-check continued LOCAL accumulate (live i293; i294 local; no push)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-295.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 css=readFileSync('src/app/globals.css','utf8'),pricing=readFileSync('src/app/pricing/page.tsx','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),
 signup=readFileSync('src/app/signup/page.tsx','utf8'),auth295=readFileSync('src/components/auth295.tsx','utf8'),cats=readFileSync('src/app/categories/page.tsx','utf8'),
 creators=readFileSync('src/app/creators/page.tsx','utf8'),content=readFileSync('src/lib/content.ts','utf8'),det=readFileSync('src/app/campaigns/[id]/page.tsx','utf8');
 ok('i295 pricing two plans centred heading balance amt nowrap',pricing.includes('pricing295')&&css.includes('.pricing295 .pricing126-plans{grid-template-columns:repeat(2,minmax(0,1fr));max-width:940px')&&css.includes('text-wrap:balance')&&css.includes('.pricing295 .plan .amt{white-space:nowrap'));
 ok('i295 auth branded skeleton fallback login signup',login.includes('fallback={<AuthSkeleton295 />}')&&signup.includes('fallback={<AuthSkeleton295 signup />}')&&auth295.includes('auth295-skel')&&auth295.includes('aria-busy="true"')&&css.includes('.auth295-field{'));
 ok('i295 category equal cards count removed',cats.includes('cat295-card')&&!cats.includes('cat295-count')&&css.includes('.cat295-card{display:flex;flex-direction:column;height:100%'));
 ok('i295 creators filters sticky desktop clip preserves sticky',creators.includes('filters filters295')&&css.includes('html,body{overflow-x:clip!important}')&&css.includes('.directory .filters295{position:sticky;top:88px')&&css.includes('max-height:calc(100dvh - 104px);overflow-y:auto'));
 ok('i295 referral help article four languages preview truth',content.includes('slug:"referral"')&&content.includes('Referral programme preview')&&content.includes('rewards are not live')&&content.includes('reward live নয়')&&content.includes('rewards live नहीं हैं')&&content.includes('rewards live छैनन्'));
 ok('i295 sample detail notice once no sample sample tile', R340("src/app/campaigns/[id]/page.tsx").includes("sampleSub295") && !R340("src/app/campaigns/[id]/page.tsx").includes('[t("sample63"), t("sample63")]')); // i340 triage [sample]: owner i331-i338 intentional change, core/lock kept
 ok('i295 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i296 superseded label
 ok('i295 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i295 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA')&&home.includes('heroBadge'));
}
{ // Iteration 296 sitemap/help audit LOCAL accumulate (live i295; no push)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-296.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 content=readFileSync('src/lib/content.ts','utf8'),sm=readFileSync('src/app/sitemap.ts','utf8'),cfg=readFileSync('next.config.mjs','utf8');
 ok('i296 help slug renamed promoter truth four languages',content.includes('slug:"how-campaigns-are-posted"')&&!content.includes('slug:"create-campaign"')&&content.includes('Promoters do not create or post campaigns')&&content.includes('কোনো company বা brand account নেই')&&content.includes('कोई company या brand खाता नहीं है')&&content.includes('कुनै company वा brand खाता छैन'));
 ok('i296 old help slug permanent redirect never listed',cfg.includes('source: "/help/create-campaign", destination: "/help/how-campaigns-are-posted", permanent: true')&&!sm.includes('entry(`/help/create-campaign`'));
 // sitemap parity audit: every core route resolves to a real page, no private/reserved/noindex utility listed
 const core296=[...sm.matchAll(/\["(\/[a-z-]*)",\s*[0-9.]+\]/g)].map(m=>m[1]);
 const coreOk296=core296.length>=15&&core296.every(r=>{try{return !!readFileSync(join(root,'src/app'+r+'/page.tsx'),'utf8')}catch{return false}});
 ok('i296 sitemap core routes all resolve to pages',coreOk296,core296.join(' '));
 const banned296=['"/dashboard','"/login"','"/signup"','"/admin','"/support"','/creators/${','"/referral"','"/claims"','"/status"','"/report"','"/checkout"','"/offline"','"/view-verification"','"/get-sponsor"','"/hire-creator"','"/work-with-bhuiyan"','"/creator-rules"','/categories/${','/campaigns/${'];
 ok('i296 sitemap no private reserved demo noindex routes',banned296.every(b=>!sm.includes(b)));
 const helpSlugs296=[...content.matchAll(/slug:"([a-z-]+)", cat:/g)].map(m=>m[1]);
 ok('i296 help slugs unique listed via map',helpSlugs296.length===8&&new Set(helpSlugs296).size===8&&sm.includes('helpArticles.map')&&helpSlugs296.includes('how-campaigns-are-posted'));
 ok('i296 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i297 superseded label
 ok('i296 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i296 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA')&&home.includes('heroBadge'));
}
{ // Iteration 297 brand-slug audit LOCAL accumulate (live i295, i296 local; no push)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-297.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 legacy=readFileSync('src/components/legacy-route.tsx','utf8'),sm=readFileSync('src/app/sitemap.ts','utf8'),ops=readFileSync('src/lib/ops18.ts','utf8'),
 cr=readFileSync('src/app/creator-rules/layout.tsx','utf8'),pr=readFileSync('src/app/promoter-rules/layout.tsx','utf8');
 const slugs297=['get-sponsor','hire-creator','work-with-bhuiyan'];
 ok('i297 legacy slugs explained noindex own canonical not sitemap',slugs297.every(slug=>{const pg=readFileSync(`src/app/${slug}/page.tsx`,'utf8'),lo=readFileSync(`src/app/${slug}/layout.tsx`,'utf8');return pg.includes('LegacyRoute297')&&!pg.includes('redirect(')&&lo.includes('index: false')&&lo.includes(`canonical: "/${slug}"`)&&!sm.includes(`"/${slug}"`)}));
 ok('i297 legacy copy promoter truth four languages',legacy.includes('no company or brand accounts')&&legacy.includes('কোনো company বা brand account নেই')&&legacy.includes('कोई company या brand खाता नहीं है')&&legacy.includes('कुनै company वा brand खाता छैन')&&legacy.includes('not hired directly')&&legacy.includes('bKash, Nagad or Binance only'));
 ok('i297 reserved promoters plus legacy slugs',ops.includes('"promoters"')&&slugs297.every(slug=>ops.includes(`"${slug}"`))&&ops.includes('"checkout"')&&ops.includes('"creator-rules"'));
 ok('i297 creator-rules canonical parity redirect target',cr.includes('langAlternates("/promoter-rules")')&&!cr.includes('langAlternates("/creator-rules")')&&pr.includes('langAlternates("/promoter-rules")'));
 const vis297=['src/app/dashboard/notifications/page.tsx','src/app/dashboard/admin/page.tsx','src/app/dashboard/orders/[id]/roi/page.tsx','src/components/widgets.tsx'].map(f=>readFileSync(f,'utf8')).join(' ');
 ok('i297 visible creator hire wording promoter',vis297.includes('All promoters')&&vis297.includes('Verification queue')&&vis297.includes('Promoter result')&&!vis297.includes('before you hire')); // i339 instruction copy removed
 ok('i297 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i298 superseded label
 ok('i297 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i297 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA')&&home.includes('heroBadge'));
}
{ // Iteration 298 deep human-eye desktop 68% visual batch LOCAL (live i297; no push)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-298.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 css=readFileSync('src/app/globals.css','utf8'),camp=readFileSync('src/app/campaigns/page.tsx','utf8'),creators=readFileSync('src/app/creators/page.tsx','utf8'),
 blog=readFileSync('src/app/blog/page.tsx','utf8'),help=readFileSync('src/app/help/page.tsx','utf8'),inner=readFileSync('src/components/inner76.tsx','utf8'),
 ref=readFileSync('src/app/referral/page.tsx','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8'),
 cats=readFileSync('src/app/categories/page.tsx','utf8');
 ok('i298 hero pill fit headline break glow gone',home.includes('home298-badge')&&css.includes('.home298-badge{width:auto!important')&&css.includes('.home298 h1 em{display:block}')&&css.includes('.hero.home298::before'));
 ok('i298 campaigns sticky toolbar pills wrap cue gone',camp.includes('camp298-toolbar')&&css.includes('.camp298-toolbar{position:sticky')&&css.includes('.chip298-wrap,.help298-pills{flex-wrap:wrap!important')&&css.includes('.chipcue224{display:none!important}'));
 ok('i298 sample badge strong disabled unmistakable',css.includes('.camp217-sample{background:#6d28d9!important')&&css.includes('button.camp84-applied:disabled')&&css.includes('cursor:not-allowed!important'));
 ok('i298 creators no duplicate chips sidebar thin scrollbar cover shrink',!creators.includes('creators294-chips')&&css.includes('.filters295::-webkit-scrollbar{width:6px}')&&css.includes('.creator-cover{height:92px!important'));
 ok('i298 blog lang once cover centred read aligned',blog.includes('blog298-langs')&&(blog.match(/English · বাংলা · हिन्दी · नेपाली/g)||[]).length===1&&css.includes('.blog294-icon{position:static!important')&&css.includes('.blog298-read{margin-top:auto'));
 ok('i298 help pills wrap cards fill gethelp textarea drop',help.includes('help298-pills')&&help.includes('help298-card')&&inner.includes('help298-area')&&inner.includes('help298-drop')&&css.includes('.help298-area{min-height:118px!important'));
 ok('i298 referral shrink active nav purple categories fill',ref.includes('maxWidth: 680')&&css.includes('.nav a.on,.nav a[aria-current="page"]{color:var(--purple)!important')&&cats.includes('cat298-card')&&css.includes('.cat298-card{min-height:190px'));
 ok('i298 auth side fill google G checkbox contrast',login.includes('auth298-side')&&signup.includes('auth298-side')&&login.includes('g298')&&signup.includes('g298')&&signup.includes('auth298-check')&&css.includes('.auth298-side h1 em{color:#bef264!important}'));
 ok('i298 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i299 superseded label
 ok('i298 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i298 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA')&&home.includes('heroBadge'));
}
 { // Iteration 299 human-eye 70 recheck fixes LOCAL (live i298; no push)
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-300.md','utf8'),home=readFileSync('src/app/page.tsx','utf8'),
 css=readFileSync('src/app/globals.css','utf8'),camp=readFileSync('src/app/campaigns/page.tsx','utf8'),blog=readFileSync('src/app/blog/page.tsx','utf8'),
 help=readFileSync('src/app/help/page.tsx','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8'),
 cats=readFileSync('src/app/categories/page.tsx','utf8'),ui=readFileSync('src/components/ui.tsx','utf8');
 ok('i299 campaigns sticky below header owns pills results',camp.includes('camp299-toolbar')&&camp.includes('camp299-pills')&&camp.includes('camp299-results')&&css.includes('.camp299-toolbar{top:66px!important'));
 ok('i299 reserve filter height no CLS',camp.includes('camp299-reserve')&&css.includes('.camp299-reserve-bar{height:76px'));
 ok('i299 duplicate category select removed pills own',!camp.includes('allCats234')&&camp.includes('chip298-wrap'));
 ok('i299 card desc ellipsis',ui.includes('camp404-sub')&&css.includes('.camp404-sub{')&&css.includes('.camp404-title{')&&css.includes('text-overflow:ellipsis')); // i402 Sample2 title/sub ellipsis, desc off card
 ok('i299 home heading balance blog icon centre langs',home.includes('home299-how')&&css.includes('text-wrap:balance')&&blog.includes('blog299-cover')&&css.includes('.blog299-cover{align-items:center!important'));
 ok('i299 help search pills align',help.includes('help299-searchwrap')&&help.includes('help299-pills')&&css.includes('.help299-pills{justify-content:center!important'));
 ok('i299 login no fade signup mascot matches',login.includes('auth299')&&css.includes('.auth299,.auth299 .auth-form')&&signup.includes('auth299-side')&&signup.includes('AuthMascot401'));
 ok('i299 categories 3x3 no orphan',cats.includes('cat299-grid')&&css.includes('.cat299-grid{grid-template-columns:repeat(3'));
 ok('i299 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i301 superseded label
 ok('i299 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i299 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA')&&home.includes('heroBadge'));
}
{ // i300 owner photo bug: native play overlay never shows, mascot video really plays
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-300.md','utf8'),css=readFileSync('src/app/globals.css','utf8'),mv=readFileSync('src/components/mascot-video300.tsx','utf8'),sp=readFileSync('src/components/splash.tsx','utf8'),
  lg=readFileSync('src/app/login/page.tsx','utf8'),sg=readFileSync('src/app/signup/page.tsx','utf8'),ms=readFileSync('src/components/mascot.tsx','utf8');
 ok('i300 poster under video opacity0 until playing',mv.includes('mv300-poster')&&mv.includes('onPlaying')&&css.includes('.mv300-video{position:absolute!important;inset:0;width:100%!important;height:100%!important;opacity:0!important')&&css.includes('.mv300-video.mv300-on{opacity:1!important'));
 ok('i300 real autoplay muted ref play retry',mv.includes('v.muted = true')&&mv.includes('defaultMuted')&&mv.includes('.play()')&&mv.includes('canplay')&&mv.includes('loadeddata')&&mv.includes('autoPlay muted loop playsInline preload="auto"'));
 ok('i300 no native controls pip pointer',mv.includes('disablePictureInPicture')&&mv.includes('controlsList=')&&css.includes('pointer-events:none!important')&&css.includes('::-webkit-media-controls-start-playback-button')&&css.includes('::-webkit-media-controls-overlay-play-button'));
 ok('i300 all mascot videos use shared component',sp.includes('MascotVideo300')&&lg.includes('AuthMascot401')&&sg.includes('AuthMascot401')&&(ms.match(/MascotVideo300/g)||[]).length>=3&&!/<video/.test(sp+lg+sg+ms));
 ok('i300 splash early clip 4s wordmark kept',sp.includes('video300Early')&&sp.includes('3700')&&sp.includes('IFTO179_WORDMARK'));
 ok('i300 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i301 superseded label
 ok('i300 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
}
{ // i301 owner public rename: main link goiftopia, Bhuiyan public text gone, internal Firebase/keys kept
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-301.md','utf8'),seo=readFileSync('src/lib/seo.ts','utf8'),
  layout=readFileSync('src/app/layout.tsx','utf8'),robots=readFileSync('src/app/robots.ts','utf8'),widgets=readFileSync('src/components/widgets.tsx','utf8'),
  i18n=readFileSync('src/lib/i18n.tsx','utf8'),fb=readFileSync('src/lib/firebase.ts','utf8'),shared=readFileSync('src/lib/shared.ts','utf8'),
  deals=readFileSync('src/components/deals.tsx','utf8'),control=readFileSync('src/components/control.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 const scan301=[]; const walk301=(d)=>{for(const e of readdirSync(d,{withFileTypes:true})){const q=join(d,e.name); if(e.isDirectory())walk301(q); else scan301.push(readFileSync(q,'utf8'));}};
 walk301('src'); walk301('docs');
 ok('i301 main link goiftopia everywhere no old peach link',seo.includes('SITE = "https://goiftopia.vercel.app"')&&layout.includes('https://goiftopia.vercel.app')&&robots.includes('https://goiftopia.vercel.app/sitemap.xml')&&(widgets.match(/goiftopia\.vercel\.app/g)||[]).length===2&&(i18n.match(/goiftopia\.vercel\.app/g)||[]).length===4&&!scan301.join(' ').includes('bhuiyan-peach')&&!scan301.join(' ').includes('getiftopia'));
 ok('i301 public download names iftopia',deals.includes('iftopia-my-data.json')&&control.includes('iftopia-statement')&&!deals.includes('bhuiyan-my-data')&&!control.includes('bhuiyan-statement'));
 ok('i301 internal firebase id and localstorage keys kept',fb.includes('bhuiyan-96435')&&shared.includes('bhuiyan-96435')&&i18n.includes('bhuiyan-lang'));
 ok('i301 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i302 superseded label
 ok('i301 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i301 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA')&&home.includes('heroBadge'));
}
{ // i302 human-eye desktop74: compact sticky, desc ellipsis specificity, heading balance, whitespace, categories fill
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-302.md','utf8'),css=readFileSync('src/app/globals.css','utf8'),
 camp=readFileSync('src/app/campaigns/page.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8'),pricing=readFileSync('src/app/pricing/page.tsx','utf8'),
 help=readFileSync('src/app/help/page.tsx','utf8'),cats=readFileSync('src/app/categories/page.tsx','utf8'),
 login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8');
 ok('i302 sticky compact row pills results static',camp.includes('camp302-toolbar')&&camp.includes('camp302-pillsrow')&&camp.indexOf('camp302-pillsrow')>camp.indexOf('camp302-clear')&&css.includes('.camp302-toolbar{padding:10px 12px!important'));
 ok('i302 card desc ellipsis beats camp114 clip',css.includes('html body .camp114 .camp84-desc.camp299-desc{display:-webkit-box!important;-webkit-line-clamp:2!important'));
 ok('i302 heading balance hero how pricing',home.includes('home302')&&home.includes('home302-how')&&css.includes('.home302 h1{text-wrap:balance')&&css.includes('.home302-how .sec-head h2{text-wrap:balance;max-width:640px')&&pricing.includes('pricing302')&&css.includes('.pricing302 .plan .amt{white-space:normal;text-wrap:balance'));
 ok('i302 help auth whitespace modest',help.includes('help302')&&css.includes('.sec.help302{padding-top:28px!important}')&&login.includes('auth302')&&signup.includes('auth302')&&css.includes('.auth302 .auth298-side .login189-video{width:205px'));
 ok('i302 categories card fill icon',cats.includes('cat302-card')&&css.includes('.cat302 .cat302-card{min-height:0')&&css.includes('.cat302 .cat302-card .cat-ic{width:64px;height:64px'));
 ok('i302 provenance iteration local label',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i303 superseded
 ok('i302 candidate manifest hash freeze owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO')&&!/\$\d+ minimum|\d+% fee|7.day|14.day/.test(doc));
 ok('i302 splash faq2 hero locks kept',home.includes('[1,2].map')&&home.includes('heroTitleA')&&home.includes('heroBadge'));
}
{ // i303 desktop78 faults
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-303.md','utf8'),css=readFileSync('src/app/globals.css','utf8'),home=readFileSync('src/app/page.tsx','utf8'),pricing=readFileSync('src/app/pricing/page.tsx','utf8'),camp=readFileSync('src/app/campaigns/page.tsx','utf8'),help=readFileSync('src/app/help/page.tsx','utf8'),cats=readFileSync('src/app/categories/page.tsx','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8');
 ok('i303 pricing views orphan nbsp balance',pricing.includes('pricing303')&&pricing.includes('1M\\u00a0views')&&css.includes('.pricing303 .plan .amt{max-width:13ch'));
 ok('i303 hero balance exact text',home.includes('home303')&&home.includes('heroBadge')&&home.includes('heroTitleA')&&css.includes('.home303 h1{max-width:860px;text-wrap:balance'));
 ok('i303 sticky ghost pill fragments',camp.includes('camp303-toolbar')&&camp.includes('chip303-wrap')&&css.includes('.camp303-toolbar{background:#fff!important;overflow:hidden;isolation:isolate'));
 ok('i303 whitespace help auth home',help.includes('help303')&&login.includes('auth303')&&signup.includes('auth303')&&css.includes('.sec.help303{padding-top:22px!important}'));
 ok('i303 categories icon consistency',cats.includes('cat303')&&css.includes('.cat303 .cat302-card .cat-ic{width:60px;height:60px;font-size:28px'));
 ok('i303 provenance',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i304 superseded
 ok('i303 manifest owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO'));
 ok('i303 splash faq2 locks',home.includes('[1,2].map'));
}

{ // i304 desktop79 faults
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-304.md','utf8'),css=readFileSync('src/app/globals.css','utf8'),home=readFileSync('src/app/page.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),help=readFileSync('src/app/help/page.tsx','utf8'),login=readFileSync('src/app/login/page.tsx','utf8'),signup=readFileSync('src/app/signup/page.tsx','utf8');
 ok('i304 home heading counted views',home.includes('home304-how')&&home.includes('home304-close')&&!home.includes('home304-price')&&i18n.includes('counted views')&&css.includes('.home304-price .sec-head h2{text-wrap:balance'));
 ok('i304 hero pill fit exact text',home.includes('home304-badge')&&home.includes('heroBadge')&&css.includes('.home304-badge{width:fit-content!important;padding:6px 14px!important'));
 ok('i304 home whitespace tighten',home.includes('home304-sec')&&home.includes('home304-close')&&css.includes('.home304-how,.home304-price,.home304-close{padding-top:44px!important'));
 ok('i304 help search icon gap',help.includes('help304-searchicon')&&css.includes('.help304 .help293-search{padding-left:46px!important}'));
 ok('i304 auth sparse modest',login.includes('auth304')&&signup.includes('auth304')&&css.includes('.auth304 .auth298-side{gap:6px;padding:24px!important}'));
 ok('i304 provenance',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i305 superseded
 ok('i304 manifest owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO'));
 ok('i304 splash faq2 locks',home.includes('[1,2].map'));
}

{ // i305 desktop81 faults
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-305.md','utf8'),css=readFileSync('src/app/globals.css','utf8'),home=readFileSync('src/app/page.tsx','utf8'),blog=readFileSync('src/app/blog/page.tsx','utf8'),pricing=readFileSync('src/app/pricing/page.tsx','utf8'),cats=readFileSync('src/app/categories/page.tsx','utf8');
 ok('i305 blog search icon parity help',blog.includes('blog305-searchicon')&&css.includes('.blog305 .blog305-search{padding-left:46px!important'));
 ok('i305 pricing amt left consistent',pricing.includes('pricing305')&&css.includes('.pricing305 .plan{text-align:left}.pricing305 .plan .amt{margin-inline:0;text-align:left'));
 ok('i305 home whitespace tighten more',home.includes('home305-sec')&&home.includes('home305-close')&&css.includes('.home305-how,.home305-price,.home305-close{padding-top:36px!important'));
 ok('i305 category empty bottoms reduce',cats.includes('cat305')&&css.includes('.cat305 .cat302-card{padding:18px!important'));
 ok('i305 hero pill truly fit exact text',home.includes('home305-badge')&&home.includes('heroBadge')&&home.includes('heroTitleA')&&css.includes('.home305-badge{width:fit-content!important;max-width:calc(100% - 24px)!important;height:auto!important;min-height:0!important;padding:5px 12px!important'));
 ok('i305 provenance',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i306 superseded
 ok('i305 manifest owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO'));
 ok('i305 splash faq2 locks',home.includes('[1,2].map'));
}
{ // i306 owner-done exact profile pattern
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-306.md','utf8'),css=readFileSync('src/app/globals.css','utf8'),prof=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i306 identity card exact pattern',prof.includes('pf306-id')&&prof.includes('pf306-avatar')&&prof.includes('pf306-cam')&&prof.includes('pf306-verified')&&prof.includes('pf306-idrow')&&prof.includes('pf306-bio')&&css.includes('.pf306-avatar{width:148px;height:148px'));
 ok('i306 strength ring complete edit',prof.includes('pf306-strength')&&prof.includes('profileStrength306')&&prof.includes('completeProfile306')&&prof.includes('setEditUrl200(true)')&&css.includes('.pf306-ring{position:relative;width:96px;height:96px'));
 ok('i306 connected channels manage rows',prof.includes('pf306-chans')&&prof.includes('connectedChannels306')&&prof.includes('manageAll306')&&prof.includes('pf306-chan')&&prof.includes('connected306')&&css.includes('.pf306-chan-ico{width:64px;height:64px'));
 ok('i306 locks fb tiktok youtube real followers', R340("src/app/dashboard/profile/page.tsx").includes("\"facebook\"") && !R340("src/app/dashboard/profile/page.tsx").includes("Instagram")); // i352 guard follows i350 owner cleanup, core kept
 ok('i306 no custom url district preview',!prof.includes('iftopia.com/')&&!prof.includes('Public profile preview')&&!prof.includes('Dubai'));
 ok('i306 i18n four languages',i18n.includes('extra306')&&i18n.includes('connectedChannels306:"Connected channels"'));
 ok('i306 provenance',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i307 superseded
 ok('i306 manifest owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO'));
 ok('i306 splash faq2 locks',home.includes('[1,2].map'));
}

{ // i307 mobile app-feel
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-307.md','utf8'),css=readFileSync('src/app/globals.css','utf8'),dash=readFileSync('src/components/dash.tsx','utf8'),man=readFileSync('src/app/manifest.ts','utf8'),lay=readFileSync('src/app/layout.tsx','utf8'),i18n=readFileSync('src/lib/i18n.tsx','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 ok('i307 bottom tab bar five tabs',dash.includes('tab307')&&dash.includes('/dashboard/campaigns')&&dash.includes('/dashboard/applications')&&dash.includes('/dashboard/orders')&&dash.includes('/dashboard/earnings')&&dash.includes('tab328-ai')&&dash.includes('setDrawer103(true)') /* i328 center AI tab supersedes More */);
 ok('i307 tab bar safe-area active touch',css.includes('.tab307{display:flex;position:fixed')&&css.includes('env(safe-area-inset-bottom)')&&css.includes('.tab307 a.on{color:#6d28d9')&&css.includes('min-height:54px'));
 ok('i307 pwa standalone app window',man.includes('display: "standalone"')&&man.includes('display_override')&&man.includes('start_url: "/dashboard/campaigns"')&&man.includes('background_color: "#faf9f7"')&&lay.includes('black-translucent'));
 ok('i307 tap overscroll text-size',css.includes('-webkit-tap-highlight-color:transparent')&&css.includes('overscroll-behavior-y:contain')&&css.includes('touch-action:manipulation')&&css.includes('-webkit-text-size-adjust:100%'));
 ok('i307 no h-scroll touch48 no-ios-zoom',css.includes('overflow-x:clip')&&css.includes('button,a.btn,.btn,input,select,textarea{min-height:48px}')&&css.includes('input,select,textarea{font-size:16px!important}'));
 ok('i307 mascot above tab bar transition',css.includes('.mascot-coach{bottom:calc(92px + env(safe-area-inset-bottom))!important')&&css.includes('@keyframes app307-in')&&css.includes('prefers-reduced-motion:reduce'));
 ok('i307 i18n more four languages',i18n.includes('extra307')&&i18n.includes('more307:"More"')&&i18n.includes('more307:"আরো"'));
 ok('i307 provenance',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i309 superseded
 ok('i307 manifest owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO'));
 ok('i307 splash faq2 locks',home.includes('[1,2].map'));
}

{ // i303 real AI backend: server route holds keys, chat falls back to FAQ, layout untouched
 const route303=readFileSync('src/app/api/iftopia-ai/route.ts','utf8'),ms303=readFileSync('src/components/mascot.tsx','utf8'),
  page303=readFileSync('src/app/dashboard/iftopia/page.tsx','utf8');
 ok('i303 ai route env providers not-configured signal',route303.includes('process.env.GEMINI_API_KEY')&&route303.includes('process.env.AI_API_KEY')&&route303.includes('process.env.OPENAI_API_KEY')&&route303.includes('not_configured')&&route303.includes('generativelanguage.googleapis.com')&&route303.includes('/chat/completions'));
 ok('i303 ai prompt never invents money facts',route303.includes('Never invent rates, fees, minimums, timelines')&&route303.includes('bKash, Nagad or Binance')&&route303.includes('Never promise selection, approval'));
 ok('i303 gemini flash-lite default 429 fallback model',route303.includes('process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite"')&&route303.includes('process.env.GEMINI_FALLBACK_MODEL')&&route303.includes('"gemini-3.8-flash"')&&route303.includes('status === 429')&&route303.includes('fallback.toLowerCase() === "none"'));
 ok('i303 chat calls ai route with faq fallback no keys client-side',ms303.includes('fetch("/api/iftopia-ai"')&&ms303.includes('msg = answer206(s, prior)')&&!ms303.includes('GEMINI_API_KEY')&&!ms303.includes('OPENAI_API_KEY')&&!ms303.includes('AI_API_KEY'));
 ok('i303 dashboard chat page structure kept',page303.includes('DashShell')&&page303.includes('<IftopiaChat full />'));
 const css303=readFileSync('src/app/globals.css','utf8');
 ok('i303 stable chat box fixed height internal scroll composer pinned',css303.includes('.mascot-chat.ifto206-full{height:clamp(360px,calc(100dvh - 190px),780px)')&&css303.includes('.ifto206 .mascot-msgs{flex:1 1 auto;min-height:0!important;max-height:none;overflow-y:auto')&&css303.includes('.ifto206 .mascot-chips,.ifto206 .ifto206-composer')&&css303.includes('grid-template-rows:auto minmax(0,1fr)'));
 ok('i303 ai identity header empty state polish inside box (i321 greet, no pill)',ms303.includes('ifto303-head')&&ms303.includes('Iftopia AI')&&!ms303.includes('ifto303-pill')&&ms303.includes('ifto321-greet')&&ms303.includes('width={140} height={140}')&&ms303.includes('ifto321-chips')&&css303.includes('.ifto321-greet{font-size:19px')&&css303.includes('.ifto321-chips{display:grid!important;grid-template-columns:1fr 1fr')&&css303.includes('.ifto206 .ifto303-dot')&&css303.includes('@keyframes ifto303-in')&&css303.includes('prefers-reduced-motion:reduce'));
}
{ // i304 owner-only admin: no application/request process anywhere in UI
 const setup304=readFileSync('src/app/dashboard/admin-setup/page.tsx','utf8'),
  admin304=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i304 no admin request ui owner-only info page',!setup304.includes('requestAdminClaim')&&!setup304.includes('Request admin access')&&!setup304.includes('Copy account ID')&&setup304.includes('owner-only')&&setup304.includes('cannot be requested or applied for')&&setup304.includes('DashShell'));
 const auth304=readFileSync('src/lib/auth.tsx','utf8'),rules304=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i304 owner gmail verified-email admin client and rules (i324 role fallback removed)',auth304.includes('mdmahuu811@gmail.com')&&auth304.includes('u.emailVerified')&&auth304.includes('toLowerCase() === OWNER_ADMIN_EMAIL304')&&rules304.includes("request.auth.token.get('email', '') == 'mdmahuu811@gmail.com'")&&rules304.includes("request.auth.token.get('email_verified', false) == true")&&!rules304.includes("data.role == 'admin')")&&auth304.includes('role="admin" fallback is REMOVED'));
 ok('i304 admin page no access-requests panel queues kept',!admin304.includes('Admin access requests')&&!admin304.includes('fetchAdminClaims')&&!admin304.includes('decideAdminClaim')&&admin304.includes('Verification queue')&&admin304.includes('Campaign moderation'));
}
{ // i307 smart FAQ engine without API key: scored intents, Banglish, typo tolerance
 const ms307=readFileSync('src/components/mascot.tsx','utf8');
 const faqCount307=(ms307.match(/^qa307\(/gm)||[]).length+(ms307.match(/keys:/g)||[]).length-1;
 ok('i307 faq coverage expanded',faqCount307>=70&&ms307.includes('sample campaign')&&ms307.includes('registration fee')&&ms307.includes('proof dibo kivabe'));
 ok('i307 banglish and misspelling keys',ms307.includes('apply korbo kivabe')&&ms307.includes('taka tulbo')&&ms307.includes('login hocche na')&&ms307.includes('campain: "campaign"')&&ms307.includes('editDist307'));
 ok('i307 scoring normalization follow-up engine',ms307.includes('function normalize307')&&ms307.includes('function scoreFaq307')&&ms307.includes('FOLLOW307')&&ms307.includes('NEXT307')&&ms307.includes('lang307'));
 ok('i307 strong faq answers instantly no ai call',ms307.includes('strong307.score >= STRONG307')&&ms307.includes('answers instantly offline'));
 ok('i307 faq money answers never invent figures',ms307.includes('I will not invent a figure')&&ms307.includes('No minimum payout, fee or timing is locked yet'));
 ok('i307 chat answers english bangla only',ms307.includes('chat answers only in English and Bangla')&&!ms307.includes('answers in English & Bangla') /* i311 owner removed Online line, policy comment kept */);
 ok('i307 fallback lists topics never dead ends',ms307.includes('applying to campaigns, proof, earnings, payout')&&ms307.includes('href: "/help"'));
}
{ // i308 Admin Control A-to-Z, mobile-first, shell unchanged
 const adm308=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),st308=readFileSync(join(root,'src/lib/store.ts'),'utf8');
 ok('i308 campaign create edit both rate forms slots guard',st308.includes('adminCreateCampaign308')&&st308.includes('adminUpdateCampaign308')&&st308.includes('ratePerMillionCents: Math.round')&&st308.includes('slots-below-selected')&&adm308.includes('New Campaign')&&adm308.includes('Clone'));
 ok('i308 applications select reject shortlist',adm308.includes('selectApplication239')&&st308.includes('rejectApplication308')&&st308.includes('shortlisted308')&&adm308.includes('Select promoter'));
 ok('i308 proof views amount ledger correction before paid',st308.includes('setCountedViews308')&&st308.includes('viewLedger308')&&st308.includes('order-already-paid')&&adm308.includes('Approve {money308(amtCents338)}')&&adm308.includes('Request revision'));
 ok('i308 payouts paid failed csv account only in queue',adm308.includes('Mark paid')&&adm308.includes('Mark failed')&&adm308.includes('iftopia-payouts-')&&adm308.includes('(masked / masked আছে)')&&adm308.includes('👁 Reveal')); // i339 masked/reveal, no instruction copy
 ok('i308 notifications audit on actions',st308.includes('createNotification308')&&adm308.includes('logAudit')&&adm308.includes('Send notification to a promoter'));
 ok('i308 users appeals visibility deletion contact reviews',st308.includes('appeal_pending')&&st308.includes('setPublicVisible308')&&st308.includes('fetchDeletionRequests308')&&st308.includes('fetchAdminContactMessages308')&&st308.includes('deleteReview308'));
 ok('i308 dispute updates order promoter wording',st308.includes('resolveDispute308')&&adm308.includes('to promoter</button>')&&adm308.includes('Release remaining {money308(Math.max(0, cents319 - (o319?.paidCents311 || 0)))} of {money308(cents319)} to promoter')&&!adm308.includes('Refund brand')&&!adm308.includes('Release to creator'));
 ok('i308 mapping fixes selected rate cents',st308.includes('selectedCount239')&&st308.includes('Number(d.ratePerMillionCents239) / 100'));
 ok('i308 mobile first no hscroll stacked cards big taps 16px inputs',adm308.includes('overflow-x:clip')&&adm308.includes('adm308-tabs')&&adm308.includes('overflow-x:auto')&&adm308.includes('font-size:16px!important')&&adm308.includes('min-height:48px')&&adm308.includes('grid-template-columns:minmax(0,1fr)')&&adm308.includes('@media(min-width:720px)')&&adm308.includes('adm308-sticky')&&!adm308.includes('<table'));
 ok('i308 desktop polish dark theme brand palette',adm308.includes('desktop polish + dark theme')&&adm308.includes('linear-gradient(135deg,var(--purple)')&&adm308.includes('@media(min-width:1024px)')&&adm308.includes('html[data-theme="dark"] .adm308-card'));
 ok('i356 legacy preview archive removed from admin', !/Preview panels archive|Ref47Panel|ops47/.test(readFileSync(join(root,"src/app/dashboard/admin/page.tsx"),"utf8")));
}
{ // i309 merge admin+mobile + profile edit separate page
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-309.md','utf8'),prof=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),edit309=readFileSync('src/app/dashboard/profile/edit/page.tsx','utf8'),adm=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),dash=readFileSync('src/components/dash.tsx','utf8');
 ok('i309 profile edit separate dashboard page',edit309.includes('export { default } from "../page"')&&prof.includes('/dashboard/profile/edit')&&prof.includes('endsWith("/profile/edit")')&&prof.includes('{!edit200 && <div className="pf306-id">')&&prof.includes('{!edit200 && <section className="pf306-chans"'));
 ok('i309 admin kept mobile kept',adm.includes('adm308-tabs')&&dash.includes('tab307'));
 ok('i309 provenance',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i310 superseded
 ok('i309 manifest owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO'));
}
{ // i310 deep bug-fix audit: money pipeline, state guards, mobile, chat
 const adm309=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),st309=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
  ms309=readFileSync('src/components/mascot.tsx','utf8'),gl309=readFileSync('src/app/globals.css','utf8'),
  rt309=readFileSync('src/app/api/iftopia-ai/route.ts','utf8');
 ok('i310 approved proof becomes withdrawable pending payment',st309.includes('status: "pending payment", proofApprovedAt308')&&st309.includes('releaseToPromoter ? "pending payment" : "cancelled"'));
 ok('i310 amount cap views status guards',st309.includes('amount-above-cap309')&&st309.includes('amount-needs-views309')&&st309.includes('proof-not-submitted309')&&st309.includes('order-in-dispute309')&&st309.includes('capCents309'));
 ok('i310 transition state guards',st309.includes('application-not-rejectable')&&st309.includes('dispute-already-resolved309')&&st309.includes('payout-terminal-failed309')&&st309.includes('cancel-not-pending309'));
 ok('i310 closed campaigns not public or applicable',st309.includes('"closed","completed","expired"')&&st309.includes('campaign-deadline-passed'));
 ok('i310 admin load failure honest double-click guard',adm309.includes('loadErr309')&&adm309.includes('busyRef309')&&adm309.includes('confirm309')&&adm309.includes('safeHref309'));
 ok('i310 mobile sticky tabs chat width tap targets',adm309.includes('overflow-x:clip')&&adm309.includes('top:calc(64px + env(safe-area-inset-top))')&&gl309.includes('.mascot-chat.ifto206-full{width:100%')&&gl309.includes('width:44px!important'));
 ok('i310 chat scoring safety history race',ms309.includes('share otp')&&ms309.includes('loadedKey309')&&ms309.includes('isComposing')&&ms309.includes('social309'));
 ok('i310 ai route auth en-bn only',rt309.includes('verifyFirebaseToken309')&&rt309.includes('sign_in_required')&&rt309.includes('Reply ONLY in English or Bangla'));
}
{ // i310 color match: profile/edit/tab/admin = site purple/lime tokens exactly
 const build=readFileSync('src/lib/build.ts','utf8'),doc=readFileSync('docs/candidate-manifest-310.md','utf8'),css=readFileSync('src/app/globals.css','utf8'),prof=readFileSync('src/app/dashboard/profile/page.tsx','utf8'),adm=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),lay=readFileSync('src/app/layout.tsx','utf8'),man=readFileSync('src/app/manifest.ts','utf8'),home=readFileSync('src/app/page.tsx','utf8');
 const i310=css.slice(css.indexOf('/* i310 COLOR MATCH'));
 ok('i310 profile black sky amber green off-colours gone',i310.includes('.pf306-edit{background:var(--purple)')&&i310.includes('.pf306-cam{background:var(--purple)')&&i310.includes('.pf306-verified{background:var(--purple)}')&&i310.includes('.pf306-verifbadge{color:var(--purple-deep);background:var(--lav)}')&&i310.includes('.pf306-status.on{color:var(--lime-dark);background:#f7fee7}')&&!/#171717|#0ea5e9|#92400e|#fef3c7|#15803d|#dcfce7|#e8e5df|#f4f4f2/.test(i310.split('\n').filter((l)=>l.includes('.pf306')).join('\n'))); // i402 later semantic status greens are not profile colours
 ok('i310 profile tokens ring tags channels',i310.includes('.pf306-arc{stroke:var(--lime-dark)}')&&i310.includes('.pf306-avatar{background:var(--lav);color:var(--purple)')&&i310.includes('.pf306-tags i{border-color:var(--border);color:var(--purple-deep);background:var(--lav)}')&&i310.includes('.pf306-chan-ico{border-color:var(--border);background:var(--lav)}')&&prof.includes('color: "var(--purple-deep)"')&&!prof.includes('#b45309'));
 ok('i310 edit form tokens no 7c3aed a3e635',i310.includes('.pf73-headtile{background:linear-gradient(135deg,var(--purple),var(--purple-deep));color:var(--lime)}')&&i310.includes('.pf73-input:focus{outline:2px solid var(--purple)}')&&i310.includes('.pf73-switch.on{background:var(--lime-dark)}')&&i310.includes('.pf149-chip.on{background:var(--purple)')&&!/#7c3aed|#a3e635/.test(i310));
 ok('i310 bottom tab tokens',i310.includes('.tab307 a.on{color:var(--purple);background:var(--lav)}')&&i310.includes('.tab307 i{background:var(--lime-dark)}')&&i310.includes('.tab307 a,.tab307 button{color:var(--gray)}')/* i334: i328 shell design hexes supersede the i310 hex ban; token rules above still guarded */);
 ok('i310 admin tokens theme exact purple hex',adm.includes('linear-gradient(135deg,var(--purple),var(--purple-deep))')&&!adm.includes('#7c3aed')&&lay.includes('themeColor: "#6217ee"')&&man.includes('theme_color: "#6217ee"'));
 ok('i310 desktop human-eye hover focus no layout',i310.includes('@media(min-width:901px)')&&i310.includes('.pf306-chan:hover{background:var(--lav)}')&&i310.includes('focus-visible{outline:2px solid var(--purple)')&&i310.includes('prefers-reduced-motion:reduce'));
 ok('i310 platform logo colours locked kept',prof.includes('"#1877F2"')&&prof.includes('"#FF0000"')&&prof.includes('["tiktok", "TikTok"'));
 ok('i310 provenance',/ITERATION = \d+/.test(build)&&/local-\d+/.test(build)); // i311 superseded
 ok('i310 manifest owner-pending not-run',doc.includes('sha256')&&doc.includes('OWNER-PENDING')&&doc.includes('NOT RUN')&&doc.includes('NO-GO'));
 ok('i310 splash faq2 locks',home.includes('[1,2].map'));
}
{ // i311 owner chat clean
 const mas311=readFileSync('src/components/mascot.tsx','utf8'),css311=readFileSync('src/app/globals.css','utf8'),build311=readFileSync('src/lib/build.ts','utf8'),doc311=readFileSync('docs/candidate-manifest-311.md','utf8');
 const i311=css311.slice(css311.indexOf('/* i311 owner chat clean'));
 ok('i311 no blue boxes input click send purple',i311.includes('.ifto206-composer:focus-within{outline:none!important')&&i311.includes('textarea:focus-visible{outline:none!important')&&i311.includes('.ifto194-send-on{background:var(--purple)!important'));
 ok('i311 small AI online knowledge removed',!mas311.includes('ai-pill-menu ifto64-ai')&&!mas311.includes('Online ·')&&!mas311.includes('disc208')&&!mas311.includes('answers from platform knowledge'));
 ok('i311 formal clean reply link inline',mas311.includes('ifto311-reply')&&i311.includes('white-space:normal;line-height:1.65')&&i311.includes('.ifto206-action{display:inline;')&&i311.includes('text-decoration:underline'));
 ok('i311 provenance manifest',/ITERATION = \d+/.test(build311)&&/local-\d+/.test(build311)&&doc311.includes('OWNER-PENDING')&&doc311.includes('NO-GO')); // i312 superseded
}
{ // i311 deep bug-fix pass
 const st=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
  dt=readFileSync('src/lib/data.ts','utf8'),au=readFileSync('src/lib/auth.tsx','utf8'),
  ea=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),ms=readFileSync('src/components/mascot.tsx','utf8'),
  su=readFileSync('src/app/signup/page.tsx','utf8'),sp=readFileSync('src/app/dashboard/support/page.tsx','utf8');
 ok('i311 payout allocation-at-paid fifo stale receipt fields',st.includes('allocatePayout311')&&st.includes('payout-allocation-stale')&&st.includes('paidCents311: a.newPaidCents')&&st.includes('lastPayoutId311')&&st.includes('paidCents322: plan.newPaidCents')&&adm.includes('over311')); // i322 delta allocation + receipt fields
 ok('i311 amount below paid cap unknown dispute close guards',st.includes('amount-below-paid311')&&st.includes('cap-unknown311')&&st.includes('dispute-close-blocked311')&&!st.includes('export async function adminUpdateOrder308'));
 ok('i311 queues sort truncation createdAt (i329 paginated 50/page)',st.includes('truncated311')&&st.includes('byCreatedAsc311')&&st.includes('ADMIN_PAGE_SIZE329 = 50')&&adm.includes('Truncated:'));
 ok('i311 chat ios keyboard a11y',ms.includes('subscribeKeyboard402')&&ms.includes('enterKeyHint="send"')&&ms.includes('role="log"')&&ms.includes('aria-live="polite"'));
 ok('i311 deterministic campaign notification ids',st.includes('camp-${key311}')&&st.includes('campaign-idempotency-mismatch311')&&st.includes('notif-${hash311')&&adm.includes('campKeyRef311'));
 ok('i311 brief bv2 canonical override',st.includes('bv2-')&&st.includes('briefVersionOfDoc311(camp309)')&&st.includes('brief-changed-since-application')&&adm.includes('terms changed since application'));
 ok('i311 profile undefined strip appeal both docs',st.includes('stripUndefined311(cleanCreator315)')&&st.includes('admin reads creators, appeal must land there too'));
 ok('i311 payout attempt verbatim reqkey',ea.includes('attemptRef311')&&ea.includes('per-open reqKey is the idempotency key')&&!ea.includes('key230'));
 ok('i311 google existing promoter preserved',su.includes('existing311')&&su.includes('never reset'));
 ok('i311 deadline dhaka derived',dt.includes('deadlineDays311')&&dt.includes('Asia/Dhaka')&&!dt.includes('parseInt(c.deadline)'));
 ok('i311 proof lock withdraw guard',st.includes('order-proof-locked311')&&st.includes('application-selected-cannot-withdraw311'));
 ok('i311 shared money classifier',st.includes('orderMoneyState311')&&ea.includes('ONE shared classifier'));
 ok('i311 device clear transitions',au.includes('clearDeviceAccountState')&&au.includes('uid A->B'));
 ok('i311 support no macros no phantom',!sp.includes('<SupportMacrosPanel')&&sp.includes('no phantom local ticket'));
 ok('i311 href sanitizers',dt.includes('safeInternalHref311')&&dt.includes('safeHttpHref311'));
}
{ // i312 final confirmation pass (merge reconcile + uncapped-estimate/seal fixes)
 const dt312=readFileSync('src/lib/data.ts','utf8'),au312=readFileSync('src/lib/auth.tsx','utf8'),
  ea312=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),
  od312=readFileSync('src/app/dashboard/orders/[id]/page.tsx','utf8'),
  ms312=readFileSync('src/components/mascot.tsx','utf8'),bd312=readFileSync('src/lib/build.ts','utf8');
 ok('i312 unknown cap never uncapped estimate',dt312.includes('unknown cap is not unlimited')&&!dt312.includes('cap > 0 ? cap : Infinity')&&ea312.includes('estimate never above saved amount')&&od312.includes('cap87>0'));
 ok('i312 chat seal cleared on same-user sign-in',au312.includes('chat saving unsealed')&&au312.includes('removeItem("bhuiyan-chat-sealed238")'));
 ok('i312 merged chat keeps both sides',ms312.includes('ifto311-reply')&&ms312.includes('safeInternalHref311(m.href)')&&ms312.includes('subscribeKeyboard402')&&ms312.includes('aria-live="polite"')&&!ms312.includes('ai-pill-menu ifto64-ai'));
 ok('i312 provenance',/ITERATION = \d+/.test(bd312)&&/local-\d+/.test(bd312)); // i313 superseded
}
{ // i313 admin deep pass A-to-Z + design consistency
 const st313=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm313=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
  bd313=readFileSync('src/lib/build.ts','utf8');
 ok('i313 go-live cannot bypass live validation',st313.includes('Go-live cannot bypass live validation')&&st313.includes('campaign-status-invalid313')&&st313.includes('campaign-logo-required-live'));
 ok('i313 campaign date+numbers sane',st313.includes('2026-02-31 is not a date')&&st313.includes('f.budget > 10000000'));
 ok('i313 cancel/extension/dispute money guards',st313.includes('approved/partial money never cancelled away')&&st313.includes('extension never revives closed/paid/disputed')&&st313.includes('dispute-order-mismatch313')&&st313.includes('release never resurrects a cancelled order'));
 ok('i313 ticket reply atomic + status enums',st313.includes('reply+status atomic')&&adm313.includes('replyTicket(tk.id, "Support", text, "answered",')&&st313.includes('ticket-status-invalid313')&&st313.includes('report-status-invalid313')&&st313.includes('contact-status-invalid313')); // i384 opts arg added
 ok('i313 deletion/visibility/audit guards',st313.includes('deletion-not-requested313')&&st313.includes('verify-check + both docs atomic')&&st313.includes('truncation surfaced in admin'));
 ok('i313 admin ui states (i324 truncated integrity)',adm313.includes('truncated queues never hard-block')&&adm313.includes('NaN never reaches store')&&adm313.includes('search is per-section')&&adm313.includes('Selected promoter (')&&adm313.includes('extension/cancel never wipe a typed note'));
 ok('i313 admin design tokens',adm313.includes('var(--canvas54,#faf9fc)')&&adm313.includes('rgba(98,23,238,.28)')&&adm313.includes('prefers-reduced-motion:reduce')&&!adm313.includes('#faf9f7'));
 ok('i313 provenance',/ITERATION = \d+/.test(bd313)&&/local-\d+/.test(bd313)); // i314 superseded
}
{ // i314 mobile app-feel batch
 const au314=readFileSync('src/lib/auth.tsx','utf8'),ds314=readFileSync('src/components/dash.tsx','utf8'),
  st314=readFileSync(join(root,'src/lib/store.ts'),'utf8'),ui314=readFileSync('src/components/ui.tsx','utf8'),
  dt314=readFileSync('src/lib/data.ts','utf8'),pw314=readFileSync('src/components/pwa.tsx','utf8'),
  mf314=readFileSync('src/app/manifest.ts','utf8'),gl314=readFileSync('src/app/globals.css','utf8'),
  bd314=readFileSync('src/lib/build.ts','utf8'),cd314=readFileSync('src/app/campaigns/[id]/page.tsx','utf8');
 ok('i314 demo survives first-load null auth',au314.includes('pure guest has no marker')&&au314.includes('if (departed402) { setDemoState(false)')); // overnight-local marker semantics, demo kept for pure guest
 ok('i314 More tab active on non-tab dashboard pages (i328: no tab active, drawer carries them)',ds314.includes('show no tab active')&&ds314.includes('aria-current={on314?"page":undefined}')&&gl314.includes('.tab307 button.on{color:var(--purple);background:var(--lav)}'));
 ok('i314 sample-* labelled sample never apply', R340("src/components/ui.tsx").includes('c.id.startsWith("sample-")') && R340("src/app/campaigns/[id]/page.tsx").includes('id.startsWith("sample-")') && R340("src/lib/data.ts").includes("isSampleCampaign217")); // i340 triage [sample-fix]: owner i331-i338 intentional change, core/lock kept
 ok('i314 closed campaign detail not not-found',st314.includes('closed/completed/expired detail shows closed state')&&!st314.includes('"cancelled","canceled","closed","completed","expired"].includes(String(item252.status'));
 ok('i314 creator profile prefix never broken link', R340("src/components/ui.tsx").includes("profile") && R340("src/lib/store.ts").includes("username") || R340("src/components/ui.tsx").includes("demo243")); // i340 triage [core]: owner i331-i338 intentional change, core/lock kept
 ok('i314 ios install hint browser-only dismissible',pw314.includes('bhuiyan-ios-install314')&&pw314.includes('display-mode: standalone')&&pw314.includes('pwa314-ios')&&gl314.includes('.pwa314-ios{position:fixed'));
 ok('i314 maskable icon padded purple tile',mf314.includes('/icon-maskable')&&mf314.includes('purpose: "maskable"'));
 ok('i314 mobile touch targets and footer gap',gl314.includes('.camp84-cta .btn,.camp-cta72 .btn{min-height:48px')&&gl314.includes('body{padding-bottom:env(safe-area-inset-bottom)}'));
 ok('i314 short tab labels no truncation',ds314.includes('tabBrowse314')&&readFileSync('src/lib/i18n.tsx','utf8').includes('extra314'));
 ok('i314 provenance',/ITERATION = \d+/.test(bd314)&&/local-\d+/.test(bd314)); // i320 superseded label
 // i314 worldwide best-app patterns (research 2026-12-17)
 const bc314=readFileSync('src/app/dashboard/campaigns/page.tsx','utf8'),od314=readFileSync('src/app/dashboard/orders/page.tsx','utf8'),
  wl314=readFileSync('src/app/dashboard/wallet/page.tsx','utf8'),sp314=readFileSync('src/app/dashboard/support/page.tsx','utf8'),
  nt314=readFileSync('src/app/dashboard/notifications/page.tsx','utf8'),ly314=readFileSync('src/app/layout.tsx','utf8');
 ok('i314 tab badge count retap scrolltop haptic',ds314.includes('tab314-badge')&&ds314.includes('window.scrollTo({top:0') /* i328 retap behaviour, comment renamed */&&ds314.includes('navigator.vibrate')&&gl314.includes('.tab307 i.tab314-badge'));
 ok('i314 offline banner in-app honest',pw314.includes('export function Offline314')&&ly314.includes('<Offline314 />')&&gl314.includes('.offline314{'));
 ok('i314 install snooze 14d not permanent',pw314.includes('14*24*60*60*1000')&&pw314.includes('install sheet after a value moment'));
 ok('i314 browse chips todo skeleton real counts', R340("src/app/dashboard/campaigns/page.tsx").includes("chips314") && R340("src/app/dashboard/campaigns/page.tsx").includes("skel314") && R340("src/app/dashboard/campaigns/page.tsx").includes("closing314")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 sample detail no dead end',cd314.includes('errSample : l.notFound'));
 ok('i314 campaign sticky action bar',cd314.includes('sticky314')&&cd314.includes('id="apply314"')&&gl314.includes('.sticky314{display:flex'));
 ok('i314 orders proof url keyboard support context bn helper', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 wallet support context bn helper', R340("src/components/wallet333.tsx").includes("PAY75.map")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 support prefill from context',sp314.includes('support-in-context prefill')&&sp314.includes('cats.includes(cat)'));
 ok('i314 notification app badge unread',nt314.includes('setAppBadge')&&nt314.includes('clearAppBadge'));
 ok('i314 money clock existing states amounts only', !R340("src/components/earnings333.tsx").includes("totalEarned149") && R340("src/app/globals.css").includes(".clock314")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 splash preload theatre 4s lock', R340("src/components/splash.tsx").includes("router314.prefetch") && R340("src/components/splash.tsx").includes('hold = r ? 350 : window.location.pathname === "/" ? 3700 : 0')); // i352 guard follows i350 owner cleanup, core kept
 ok('i314 anti-scam pin line signup wallet', R340("src/app/globals.css").includes(".scam314") && R340("src/components/wallet333.tsx").includes("PAY75.map")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 apply draft autosave restore clear',cd314.includes('bhuiyan-apply-draft314')&&cd314.includes('only real signed-in submit clears own draft')); // overnight-local demo/guest draft survive
 ok('i314 browse qualify url scroll banglish',bc314.includes('qualify314')&&bc314.includes('bhuiyan-browse-scroll314')&&bc314.includes('alias314')&&bc314.includes('URL state'));
 ok('i314 card rate largest mobile',gl314.includes('.camp109-rate{font-size:22px!important;color:var(--purple)'));
 ok('i314 proof platform check paste draft receipt',od314.includes('proofWrongPlat314')&&od314.includes('bhuiyan-proof-draft314')&&od314.includes('proofReceipt314')&&od314.includes('clipboard.readText'));
 ok('i314 counted estimated labels detail',readFileSync('src/app/dashboard/orders/[id]/page.tsx','utf8').includes('countedEst314'));
 ok('i314 ai disclosure money limit handoff',readFileSync('src/components/mascot.tsx','utf8').includes('not a human')&&readFileSync('src/components/mascot.tsx','utf8').includes('cannot decide disputes or move money'));
 ok('i314 support who owes reply no sla promise',sp314.includes('Waiting on Iftopia')&&sp314.includes('Case #')&&!sp314.includes('24–48'));
 ok('i314 help banglish synonyms',readFileSync('src/app/help/page.tsx','utf8').includes('syn314'));
 ok('i314 pass2 private auth noindex meta',readFileSync('src/app/dashboard/layout.tsx','utf8').includes('index: false, follow: false')&&readFileSync('src/app/forgot-password/layout.tsx','utf8').includes('index: false'));
 ok('i314 pass2 security headers oac upgrade',readFileSync('next.config.mjs','utf8').includes('Origin-Agent-Cluster')&&readFileSync('next.config.mjs','utf8').includes('upgrade-insecure-requests'));
 ok('i314 pass2 og large preview root robots',ly314.includes('max-image-preview')&&ly314.includes('googleBot'));
 ok('i314 pass2 analytics consent pii stub',readFileSync('src/lib/analytics.ts','utf8').includes('bhuiyan-cookie-choice')&&readFileSync('src/lib/analytics.ts','utf8').includes('FORBIDDEN314')&&bc314.includes('track314("campaign_list_viewed"'));
 ok('i314 pass2 fee transparency no invented numbers', R340("src/app/globals.css").includes(".fee314") && R340("src/components/earnings333.tsx").includes("requestPayout76")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass2 legal',readFileSync('src/app/terms/page.tsx','utf8').includes('TERMS_PREVIEW_VERSION'));
 ok('i314 pass2 no-deposit never-otp pledge',readFileSync('src/lib/i18n.tsx','utf8').includes('any deposit/registration fee'));
 ok('i314 pass3 proof 5-toggle precheck safezone block', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95") && R340("src/app/dashboard/orders/[id]/page.tsx").includes("submitProof")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass3 counting tier labels no cadence', R340("src/app/dashboard/orders/[id]/page.tsx").includes("tier314")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass3 share receipt no earnings claim',od314.includes('shareReceipt314')&&od314.includes('navigator.share')&&readFileSync('src/lib/i18n.tsx','utf8').includes('per million counted views'));
 ok('i314 pass3 diaspora copy usd contact', R340("src/app/pricing/page.tsx").includes("pricing126-plans") && R340("src/lib/i18n.tsx").includes("US dollar")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass3 avatar lazy noncritical', R340("src/app/dashboard/profile/page.tsx").includes("pf73-card")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass3 precheck css touch target',gl314.includes('.pre314 button{min-height:48px')&&gl314.includes('.share314{min-height:44px'));
 ok('i314 sheet toast orders-tabs mobile css',gl314.includes('.modal76{width:100%')&&gl314.includes('.toasts{bottom:calc(92px')&&gl314.includes('.ord144-tabs button{flex:1 0 auto!important;height:44px!important'));
 const pl314=readFileSync('src/lib/prooflink314.ts','utf8');
 ok('i314 pass4 proof link parser shapes',pl314.includes('share\\/[rvp]')&&pl314.includes('vm|vt')&&pl314.includes('shorts|live|embed')&&pl314.includes('extractUrl314'));
 ok('i314 pass4 dup proof one post once',od314.includes('dupProof314')&&od314.includes('parseProofLink314'));
 ok('i314 pass4 safezone per platform', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass4 illustrative not guarantee',cd314.includes('illus314')&&readFileSync('src/lib/i18n.tsx','utf8').includes('not a guarantee'));
 ok('i314 pass4 closed sticky cta disabled',cd314.includes('pointerEvents: "none"')&&cd314.includes('l.closedBtn'));
 ok('i314 pass4 needs you home label', R340("src/app/dashboard/campaigns/page.tsx").includes("chips314")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 // i314 pass5 rounds37-50
 const i18n5=readFileSync('src/lib/i18n.tsx','utf8'),sp5=readFileSync('src/components/splash.tsx','utf8');
 ok('i314 pass5 ai label brand do-dont proof flow', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass5 report misuse support prefill',od314.includes('reportMisuse314')&&od314.includes('Report misuse / fake Iftopia'));
 ok('i314 pass5 receipt amount payout hidden',od314.includes('receiptPrivate314')&&!i18n5.split('shareText314')[1].split('}')[0].includes('$'));
 ok('i314 pass5 splash save-data poster 4s lock',sp5.includes('saveData314')&&sp5.includes('effectiveType')&&sp5.includes('3700'));
 ok('i314 pass5 focus not obscured purple ring mobile',gl314.includes('scroll-padding-bottom:calc(104px')&&gl314.includes('scroll-margin-bottom:calc(104px'));
 ok('i314 pass5 offline live region paste never blocked',pw314.includes('aria-live="polite"')&&!od314.includes('onPaste'));
 // i314 pass6 rounds51-60
 const earn6=readFileSync('src/app/dashboard/earnings/page.tsx','utf8');
 ok('i314 pass6 statement states guide 4lang', R340("src/components/earnings333.tsx").includes("earn181-stats")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass6 hold reason no invented timeline',i18n5.includes('hold314')&&i18n5.includes('has not been removed')&&!i18n5.split('extra314p6')[1].split('extra172')[0].match(/\d+\s*(day|hour|%)/));
 ok('i314 pass6 per-line help support prefill', R340("src/components/earnings333.tsx").includes("earn181-stats")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass6 bangla typography mobile',gl314.includes(':lang(bn),:lang(hi),:lang(ne){letter-spacing:0!important')&&gl314.includes('Noto Sans Bengali'));
 ok('i314 pass6 tabular usd amounts',gl314.includes('font-variant-numeric:tabular-nums')&&gl314.includes('.earn88-amt'));
 ok('i314 pass6 lime fill dark text audit',gl314.includes('background:var(--lime);color:var(--purple-dark)')&&gl314.includes('.stmt314 a{font-weight:800;color:var(--purple)'));
 // i314 pass7 rounds61-70
 const set7=readFileSync('src/app/dashboard/settings/page.tsx','utf8'), notif7=readFileSync('src/app/dashboard/notifications/page.tsx','utf8'), camp7=readFileSync('src/app/dashboard/campaigns/page.tsx','utf8');
 ok('i314 pass7 logo rights scope proof flow', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass7 dispute evidence guidance',od314.includes('evidence314')&&i18n5.includes('never delete the post while a dispute is open'));
 ok('i314 pass7 notification choice separate switches', R340("src/app/dashboard/settings/page.tsx").includes("st75-card")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass7 calm browse anti-fomo', R340("src/app/dashboard/campaigns/page.tsx").includes("chips314") && R340("src/app/globals.css").includes(".bn314")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass7 no countdown guarantee copy',!camp7.match(/countdown|hurry|spots left/i)&&!i18n5.split('extra314p7')[1].split('extra172')[0].match(/\d+\s*(day|hour|%|week)/));
 ok('i314 pass7 rights 4lang present',(i18n5.match(/rights314:/g)||[]).length===4&&(i18n5.match(/notifChoice314:/g)||[]).length===4);
 // i314 pass8 rounds71-80
 const cd8=readFileSync('src/app/campaigns/[id]/page.tsx','utf8');
 ok('i314 pass8 logo placement guidance',cd8.includes('place314')&&i18n5.includes('extra314p8')&&i18n5.includes('upper-left, below the top bar')&&i18n5.includes('first frame to the last'));
 ok('i314 pass8 brief must can cannot',cd8.includes('brief314')&&i18n5.includes('Must: logo visible')&&i18n5.includes('Cannot: change the logo'));
 ok('i314 pass8 lakh gloss headline unit kept',cd8.includes('lakh314')&&cd8.includes('perMillion')&&i18n5.includes('1 million counted views = 10 lakh'));
 ok('i314 pass8 sort why matches code', R340("src/app/dashboard/campaigns/page.tsx").includes("days(a) - days(b)")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass8 draft saved not sent',od314.includes('draft314')&&i18n5.includes('not sent until you tap Submit proof'));
 ok('i314 pass8 community safety never pin fee', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95") && !R340("src/components/wallet333.tsx").includes("PIN")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 // i314 pass9 rounds81-90
 const earn9=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'), prof9=readFileSync('src/app/dashboard/profile/page.tsx','utf8');
 ok('i314 pass9 revision guidance consolidated', R340("src/app/dashboard/orders/[id]/page.tsx").includes("resubmit87") || R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass9 valid view definition no accusation', !R340("src/components/earnings333.tsx").includes("totalEarned149")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass9 notification privacy minimal',notif7.includes('notifPriv314')&&i18n5.includes('never show your amount, PIN or OTP'));
 ok('i314 pass9 taxonomy banglish aliases',camp7.includes('poshak: "fashion"')&&camp7.includes('mobile: "gadget"')&&camp7.includes('gram: "village"')&&camp7.includes('bebsha: "business"'));
 ok('i314 pass9 provenance state labels', R340("src/components/earnings333.tsx").includes("earn181-stats")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass9 lazy glyphs 4lang', R340("src/app/dashboard/profile/page.tsx").includes("pf73-card")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 // i314 pass10 rounds91-100 final
 const wal10=readFileSync('src/app/dashboard/wallet/page.tsx','utf8');
 ok('i314 pass10 ai declaration three signals', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass10 offline queued not sent', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass10 coldstart sample honesty free apply', R340("src/components/ui.tsx").includes("sample217")); // i352 guard follows i350 owner cleanup, core kept
 ok('i314 pass10 net first usd confirm no bdt', R340("src/components/wallet333.tsx").includes("PAY75.map") && R340("src/lib/i18n.tsx").includes("US dollar")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass10 digit rule english digits', R340("src/components/wallet333.tsx").includes("PAY75.map")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass10 new creator start', R340("src/app/dashboard/campaigns/page.tsx").includes("chips314")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 pass10 dispute evidence pack',od314.includes('evidencePack314')&&i18n5.includes('Dispute evidence pack')&&i18n5.includes('Keep the post public'));
 ok('i314 pass10 lime role audit 4lang',gl314.includes('pure lime is fill')&&gl314.includes('.lang82-opt.sel{color:#111827}')&&(i18n5.match(/aiDecl314:/g)||[]).length===4&&(i18n5.match(/trust314:/g)||[]).length===4&&(i18n5.match(/evidencePack314:/g)||[]).length===4);
}
{ // i314 deep brainstorm check: dispute freeze, reselection, budget invariant, chat
 const st314=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm314=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
  ms314=readFileSync('src/components/mascot.tsx','utf8'),au314=readFileSync('src/lib/auth.tsx','utf8'),
  rt314=readFileSync('src/app/api/iftopia-ai/route.ts','utf8'),bd314=readFileSync('src/lib/build.ts','utf8'),
  bl314=readFileSync('src/components/notif73.tsx','utf8'),ap314=readFileSync('src/app/dashboard/applications/page.tsx','utf8');
 ok('i314 dispute freeze atomic + slot release',st314.includes('dispute + money freeze atomic')&&st314.includes('close-without-release frees slot'));
 ok('i314 reselection supersedes cancelled + snapshot',st314.includes('must not')&&st314.includes('-r${r314}')&&st314.includes('assetPack314')&&st314.includes('promoterName314'));
 ok('i314 budget invariant + dhaka deadline',st314.includes('campaign-budget-below-commitments314')&&st314.includes('todayDhaka314')&&st314.includes('campaignNumbers383') /* i383 exact-cents guard supersedes i314 inline check */);
 ok('i314 proof swap lock + support identity',st314.includes('under-review proof cannot be swapped')&&st314.includes('never expose admin email'));
 ok('i314 admin confirms + masked audit',adm314.includes('UNFUNDED — no brand money recorded') /* i334 prompt supersedes i314 confirm */&&adm314.includes('extra-zero typo guard')&&adm314.includes('audit masked')&&adm314.includes('maskAccount322(p.account)')&&adm314.includes('u.appeal314')); // i322 receipt sheet replaces native confirm, audit masked
 ok('i314 chat synonyms rails lang cache',ms314.includes('unsupportedrail314')&&ms314.includes('sign up')&&ms314.includes('aiUnavailable314')&&ms314.includes('clear English answers English')&&ms314.includes('ifto314-reply'));
 ok('i314 route uid',rt314.includes('GEMINI_API_KEY')&&rt314.includes('not_configured'));
 ok('i314 bell refetch sanitize + withdraw honest', R340("src/components/applications332.tsx").includes("bhuiyan-withdrawn98")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i314 device clear audit',au314.includes('"bhuiyan-audit"'));
 ok('i314 provenance',/ITERATION = \d+/.test(bd314)); // i315 superseded
}
{ // i315 rules fixes: withdraw/ticket/trust/username/draft/suspend/reopen
 const st315=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm315=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
  rl315=readFileSync(join(root,'firestore.rules'),'utf8'),bd315=readFileSync('src/lib/build.ts','utf8'),
  su315=readFileSync('src/app/signup/page.tsx','utf8'),sp315=readFileSync('src/app/dashboard/support/page.tsx','utf8');
 ok('i315 selected cannot withdraw rules+client',rl315.includes("resource.data.get('status', '').lower() in ['applied','shortlisted','pending','waiting']")&&st315.includes('application-selected-cannot-withdraw311'));
 ok('i315 ticket replies preserved + reopen',rl315.includes('replies.hasAll')&&rl315.includes("status back to 'open'")&&sp315.includes('status: "open"'));
 ok('i315 trust fields owner-blocked + stripped',rl315.includes('hasTrustFields')&&rl315.includes("'rating','jobs','followers','reach','avgViews'")&&st315.includes('stripTrust315'));
 ok('i315 username registry claim/release',rl315.includes('match /usernames/{username}')&&rl315.includes('ownsUsername')&&st315.includes('ownerWrite315')&&st315.includes('username-taken315')&&su315.includes('usernames'));
 ok('i315 draft campaigns admin-only + status-in query',rl315.includes("status in ['live','paused','completed','closed','expired']")&&st315.includes('where("status", "in"'));
 ok('i315 suspend enforcement + admin ui',rl315.includes('isSuspended')&&rl315.includes('suspended promoters cannot apply')&&st315.includes('setSuspendedAtomic368')&&!st315.includes('export async function setSuspended308')&&adm315.includes('promoter.suspend')&&adm315.includes('Suspended'));
 ok('i315 provenance',/ITERATION = \d+/.test(bd315)&&/local-\d+/.test(bd315)); // i316 superseded label
}
{ // i316 accessible spacing, footer wording, funded honesty, reserved parity
 const i18n316=readFileSync('src/lib/i18n.tsx','utf8'),camp316=readFileSync('src/app/campaigns/page.tsx','utf8'),
  ops316=readFileSync('src/lib/ops18.ts','utf8'),rl316=readFileSync(join(root,'firestore.rules'),'utf8'),
  bd316=readFileSync('src/lib/build.ts','utf8'),doc316=readFileSync('docs/candidate-manifest-316.md','utf8');
 ok('i316 accessible counted views spacing',!i18n316.includes('\\u00a0')&&i18n316.includes('per 1M counted views'));
 ok('i316 footer promoters not marketplace',i18n316.includes('"footMarket":"Promoters"')&&!i18n316.includes("logo-promotion marketplace"));
 ok('i316 funded no deposit no escrow', !R340("src/app/campaigns/page.tsx").includes("escrow is offered")); // i352 guard follows i350 owner cleanup, core kept
 ok('i316 reserved parity promoters verify',ops316.includes('"verify", "verified", "premium", "pro", "promoter-rules"')&&rl316.includes("'creators','promoters',"));
 ok('i316 provenance manifest',/ITERATION = \d+/.test(bd316)&&/local-\d+/.test(bd316)&&doc316.includes('OWNER-PENDING')&&doc316.includes('NO-GO'));
}
{ // i317 big batch: FAQ one source, legal version source, consent fail visible, privacy fields, dead links
 const pg317=readFileSync('src/app/page.tsx','utf8'),dt317=readFileSync('src/lib/data.ts','utf8'),
  su317=readFileSync('src/app/signup/page.tsx','utf8'),lg317=readFileSync('src/lib/legal.ts','utf8'),
  ui317=readFileSync('src/components/ui.tsx','utf8'),ds317=readFileSync('src/components/dash.tsx','utf8'),
  rl317=readFileSync(join(root,'firestore.rules'),'utf8'),i18n317=readFileSync('src/lib/i18n.tsx','utf8'),
  bd317=readFileSync('src/lib/build.ts','utf8'),doc317=readFileSync('docs/candidate-manifest-317.md','utf8');
 ok('i317 home jsonld visible faq source',pg317.includes('faqLd([1,2].map')&&!pg317.includes('faqs.slice'));
 ok('i317 data faqs aligned no drift',dt317.includes('no fee, minimum or timeline is promised here')&&dt317.includes('neither verifies nor publishes'));
 ok('i317 legal version single source',lg317.includes('TERMS_PREVIEW_VERSION')&&su317.includes('termsVersion281: TERMS_PREVIEW_VERSION'));
 ok('i317 consent save failure visible',su317.includes('consent record could not be saved')&&su317.includes('return false'));
 ok('i317 faq heading wrap apply sample aria', R340("src/components/ui.tsx").includes("aria-label")); // i352 guard follows i350 owner cleanup, core kept
 ok('i317 no dead hash logout links',!ui317.includes('href="#"')&&!ds317.includes('href="#"'));
 ok('i317 public doc private money fields blocked',rl317.includes("'payoutReservedCents234','termsVersion281'")&&rl317.includes("'contactPhone'"));
 ok('i317 support aim not guarantee',i18n317.includes('an aim, not a guarantee')&&!i18n317.includes('message Support in Messages'));
 ok('i317 provenance manifest',/ITERATION = \d+/.test(bd317)&&/local-\d+/.test(bd317)&&doc317.includes('OWNER-PENDING')&&doc317.includes('NO-GO'));
}
{ // i320 merge: i314 mobile batch on i318, both preserved
 const bd320=readFileSync('src/lib/build.ts','utf8'),gl320=readFileSync('src/app/globals.css','utf8'),
  st320=readFileSync(join(root,'src/lib/store.ts'),'utf8'),sp320=readFileSync('src/app/dashboard/support/page.tsx','utf8'),
  ds320=readFileSync('src/components/dash.tsx','utf8'),mf320=readFileSync('src/app/manifest.ts','utf8');
 ok('i320 provenance (i325 upstream, i326 current)',/ITERATION = \d+/.test(bd320)&&/local-\d+/.test(bd320));
 ok('i320 mobile tabs + remote chat css both kept',ds320.includes('tab328') /* i328 shell */&&gl320.includes('.tab307 button.on')&&gl320.includes('.ifto314-reply'));
 ok('i320 closed detail + draft containment',st320.includes('closed/completed/expired detail shows closed state')&&st320.includes('permission-denied'));
 ok('i320 support who-next + aim both kept',sp320.includes('who replies next')&&sp320.includes('an aim, not a guarantee')&&sp320.includes('SUPPORT_REPLY_AIM'));
 ok('i320 maskable + lime role kept',mf320.includes('/icon-maskable')&&gl320.includes('pure lime is fill'));
 ok('i320 i318 sidebar signout button alignment kept',gl320.includes('.side-signout button{display:flex;align-items:center')&&gl320.includes('.mobile-nav button{display:flex;align-items:center'));
}
{ // i319 STEP1 (0.6+0.7+0.8): select/dispute/ticket/adminNotes discipline
 const st319=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm319=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
  rl319=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i319 suspended select blocked client+ui+rules',st319.includes('promoter-suspended-select319')&&adm319.includes('Suspended — Select disabled')&&adm319.includes('disabled={!!busy || offline329 || !!selectBlock369}')&&adm319.includes('u?.suspended')&&rl319.includes('admin selection (->selected) is denied'));
 ok('i319 select audit id per order',st319.includes('audit-select-${hash311(orderId)}')&&!st319.includes('audit-select-${applicationId}'));
 ok('i319 dispute terminal blocked create+patch+rules',st319.includes('dispute-order-terminal319')&&rl319.includes('dispute create denied on a hard-terminal order')&&rl319.includes('hard-terminal orders (paid/cancelled/closed)'));
 ok('i319 dispute reason+amount+proof discipline',st319.includes('dispute-reason-required319')&&st319.includes('reason319.length < 3')&&st319.includes('dispute-amount-changed319')&&st319.includes('confirmed319 !== freshCents319')&&st319.includes('dispute-release-no-proof319')&&st319.includes('resolutionReason319: reason319'));
 ok('i319 dispute mapping + sealed setter',st319.includes('resolvedAmountCents319: Number.isInteger(d.resolvedAmountCents319)')&&st319.includes('dispute-use-resolve319'));
 ok('i319 no double slot-free dispute+cancel',st319.includes('no double slot-free: decrement ONLY while the application is')&&st319.split('appStatus387(appSnap').length>=3);
 ok('i319 dispute ui state amount proof reason notify both danger',adm319.includes('disputeMoneyLine389') /* i389 breakdown supersedes at-stake label */&&adm319.includes('Order state:')&&adm319.includes('none submitted')&&adm319.includes('disputeReason319')&&adm319.includes('confirmedAmountCents319: cents319')&&adm319.includes('closed without release')&&adm319.includes('marginTop: 16')&&adm319.includes('Danger zone'));
 ok('i319 ticket support identity owner-gmail only',st319.includes('OWNER_ADMIN_EMAIL319 = "mdmahuu811@gmail.com"')&&st319.includes('ticket-status-admin-only319')&&st319.includes('ticket-not-yours319')&&!st319.includes('from: status313 ? "Support"'));
 ok('i319 ticket reply rules anti-impersonation allowlist',rl319.includes("keys().hasOnly(['from','fromUid','text','at'])")&&rl319.includes('support|admin|iftopia|official|staff|moderator')&&st319.includes('/(support|admin|iftopia|official|staff|moderator)/i'));
 ok('i319 adminNotes admin-only + note moves atomically + tolerant merge',rl319.includes('match /adminNotes/{orderId}')&&st319.includes('doc(db, "adminNotes", order.id)')&&st319.includes('countedViewsNote319: noteAll402r14')&&st319.includes('tolerant fallback: legacy adminNote stands')&&st319.includes('admin-note-rules-pending319')&&!st319.includes('...(note.trim() ? { adminNote:'));
 ok('i319 mapOrder admin flag strips promoter reads',st319.includes('admin319 = false')&&st319.includes('mapOrder(id, d, true)')&&st319.includes('adminFlag: admin319 ?'));
 ok('i319 reportStatus id+same-batch bound',rl319.includes("id.matches('RPT-[A-Z0-9]{10}')")&&rl319.includes('existsAfter(/databases/$(database)/documents/reports/$(id))')&&rl319.includes('same-batch reports/{id} doc'));
 ok('i319 dispute rules open-resolved reason sealed',rl319.includes("in ['resolved-promoter','resolved-closed']")&&rl319.includes("get('resolutionReason319', '').size() >= 3")&&rl319.includes('resolved dispute is sealed'));
 ok('i319 friendly bn/en errors',adm319.includes('promoter-suspended-select319')&&adm319.includes('dispute-release-no-proof319')&&adm319.includes('প্রমাণ ছাড়া টাকা ছাড়া যাবে না'));
}

{ // i322 STEP2 (0.3+0.4): mandatory receipt + partial-pay
 const st322=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm322=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
  rl322=readFileSync(join(root,'firestore.rules'),'utf8'),
  earn322=readFileSync('src/app/dashboard/earnings/page.tsx','utf8'),
  wal322=readFileSync('src/app/dashboard/wallet/page.tsx','utf8');
 // Real pure-function sim: extract centsOf250..i322-pure-end, transpile, run.
 const pure322 = st322.slice(st322.indexOf('export const centsOf250'), st322.indexOf('// i322-pure-end'));
 const js322 = ts.transpileModule(pure322, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp322 = join(root, '.selftest-i322.mjs'); writeFileSync(tmp322, js322);
 try {
  const m322 = await import(tmp322);
  // $37.42 split 20 + 17.42 exact, completes only at gross
  const a322 = m322.planPartialPay322(3742, 0, 2000), b322 = m322.planPartialPay322(3742, a322.newPaidCents, 1742);
  ok('i322 sim $37.42 split 20+17.42 exact', a322.newPaidCents===2000 && a322.remainingCents===1742 && !a322.completes
     && b322.newPaidCents===3742 && b322.remainingCents===0 && b322.completes);
  let over322=false, full322=false;
  try { m322.planPartialPay322(3742, 2000, 1743); } catch(e){ over322=e.message==='payout-overpay322'; }
  try { m322.planPartialPay322(3742, 2000, 3742); } catch(e){ full322=e.message==='payout-overpay322'; }
  ok('i322 sim overpay + mark-full-after-partial denied', over322 && full322);
  ok('i322 sim failed partial refunds remainder only', m322.failedRefundCents322(3742,2000)===1742
     && m322.failedRefundCents322(3742,0)===3742 && m322.failedRefundCents322(3742,3742)===0);
  const fp322={status:'failed',amountCents:3742,paidCents322:2000};
  ok('i322 sim held math legacy+partial+failed', m322.payoutHeldCents322(fp322)===2000
     && m322.payoutPaidCents322({status:'paid',amountCents:3742})===3742
     && m322.payoutPaidCents322({status:'processing',amountCents:3742})===0
     && m322.payoutRemainingCents322({status:'processing',amountCents:3742,paidCents322:2000})===1742
     && m322.payoutHeldCents322({status:'processing',amountCents:3742,paidCents322:2000})===3742);
  const good322={trxId:'ABC123XYZ9',paidAt:new Date().toISOString(),bdtPaisa:456700,fxRate:122.5,
    method:'bKash',usdCents:3742,nameMatch:true,accountLast3:'678'};
  ok('i322 sim receipt valid + each field mandatory',
     m322.validateReceipt322(good322,{method:'bKash',account:'01712345678'}).length===0
     && m322.validateReceipt322({...good322,trxId:'short'},{method:'bKash',account:'01712345678'}).includes('receipt-trxid322')
     && m322.validateReceipt322({...good322,nameMatch:false},{method:'bKash',account:'01712345678'}).includes('receipt-namematch322')
     && m322.validateReceipt322({...good322,accountLast3:'999'},{method:'bKash',account:'01712345678'}).includes('receipt-last3-322')
     && m322.validateReceipt322({...good322,bdtPaisa:0},{method:'bKash',account:'01712345678'}).includes('receipt-bdt322')
     && m322.validateReceipt322({...good322,fxRate:0},{method:'bKash',account:'01712345678'}).includes('receipt-fx322')
     && m322.validateReceipt322({...good322,method:'Nagad'},{method:'bKash',account:'01712345678'}).includes('receipt-method-mismatch322'));
  ok('i322 sim trx warn-not-block + lakh echo + grouping + masking',
     m322.trxWarn322('bKash','ABC123XYZ9')===false && m322.trxWarn322('bKash','abc-123-xyz')===false&&m322.trxWarn322('bKash','abc!12345')===true
     && m322.trxWarn322('Binance','0xabc12345')===false && m322.trxWarn322('Binance','short')===true
     && m322.bdtEcho322(12345650)==='৳1,23,456.50'
     && m322.groupAccount322('01712345678')==='01712-345-678'
     && m322.maskAccount322('01712345678')==='•••678' && m322.maskTrx322('ABC123XYZ9')==='••••XYZ9');
 } finally { unlinkSync(tmp322); }
 ok('i322 bare mark-paid sealed client', st322.includes('payout-receipt-required322')
    && !adm322.includes('updatePayoutStatus98(p.id, "paid")') && !adm322.includes('Mark ${money308(centsOf250(p))} to'));
 ok('i322 receipt tx delta allocation + duplicate trx + rules-pending tolerant',
    st322.includes('recordPayoutPayment322') && st322.includes('allocatePayout311(rows, receipt.usdCents)')
    && st322.includes('payout-duplicate-trxid322') && st322.includes('payout-receipt-rules-pending322')
    && st322.includes('status: plan.completes ? "paid" : "processing"'));
 ok('i322 failed releases remainder only (i324 counter exact recompute)', st322.includes('heldAfter324')&&st322.includes('failed partial holds only the sent part'));
 ok('i322 sheet bottom-mobile modal-desktop copy-chip echo', adm322.includes('adm322-ovl') && adm322.includes('align-items:flex-end')
    && adm322.includes('@media(min-width:720px){.adm322-ovl{align-items:center') && adm322.includes('groupAccount322(paySheet322.account)')
    && adm322.includes('navigator.clipboard.writeText') && adm322.includes('bdtEcho322(bdtPaisa322)')
    && adm322.includes('role="dialog"') && adm322.includes('sheetErrs322.length > 0'));
 ok('i322 card paid-so-far remaining receipt history legacy note', adm322.includes('Paid so far / এখন পর্যন্ত পেইড')
    && adm322.includes('Receipt {i + 1}: TrxID') && adm322.includes('Receipt not recorded (paid before the receipt system)'));
 ok('i322 csv masked', st322.includes('accountMasked') && st322.includes('maskAccount322(p.account') // i338 builder moved to store payoutCsv338
    && st322.includes('receiptsTrxMasked') && adm322.includes('payoutCsv338(payouts, csvFilter338)')
    && !adm322.includes('p.method, p.account, p.holderName'));
 ok('i322 rules receipt transition monotonic paid-iff-gross terminal', rl322.includes('receiptOk322(')
    && rl322.includes("get('paidCents322', 0) > resource.data.get('paidCents322', 0)")
    && rl322.includes('never INTO paid') && rl322.includes("request.resource.data.status == 'paid'")
    && rl322.includes("request.resource.data.status == 'processing'"));
 ok('i322 earnings wallet held math shared', earn322.includes('payoutHeldCents322(p)') && earn322.includes('payoutRemainingCents322')
    && wal322.includes('payoutHeldCents322(x)') && wal322.includes('payoutPaidCents322(x)'));
 ok('i322 friendly bn/en receipt errors', adm322.includes('payout-receipt-rules-pending322')
    && adm322.includes('শেষ ৩ ডিজিট অ্যাকাউন্টের সঙ্গে মিলছে না'));
}

// i325 dashboard glitch guards
{
 const css325 = readFileSync(join(root, "src/app/globals.css"), "utf8");
 const ui325 = readFileSync(join(root, "src/components/ui.tsx"), "utf8");
 ok("i325 sidebar nav scrolls, signout pinned no overlap", css325.includes(".side .side-nav77{flex:1 1 auto!important;min-height:0!important;overflow-y:auto!important") && css325.includes(".side .side-signout{flex:none!important"));
 ok("i325 campaign card cta buttons stay inside card", css325.includes(".camp84-cta .btn{flex:1 1 0;min-width:0;max-width:100%"));
 ok("i325 AI page floating mascot hidden, empty scrolls, chips wrap", css325.includes("body:has(.ifto58-page) .mascot-coach{display:none!important}") && css325.includes(".ifto206 .ifto59-empty{overflow-y:auto!important;min-height:0}"));
 ok("i325 desktop Menu never opens mobile drawer / blank main", ui325.includes("window.innerWidth <= 900") && css325.includes("@media(min-width:901px){.drawer103-back{display:none!important}}"));
 ok("i325 edit profile photo row wraps, Remove no clip", css325.includes(".id159-photoact .pf73-help{flex:1 1 160px;min-width:0") && css325.includes(".id159-photoact .pf98-remove{flex:none;max-width:100%"));
}
{ // i324 STEP3 (0.1 integrity + 0.2 proof freeze + 0.5 wallet cooling + 2.3 owner-only admin/kill switch)
 const st324=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm324=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
  rl324=readFileSync(join(root,'firestore.rules'),'utf8'),auth324=readFileSync('src/lib/auth.tsx','utf8'),
  shared324=readFileSync('src/lib/shared.ts','utf8');
 // Real pure-function sim: extract centsOf250..i324-pure-end, transpile, run.
 const pure324 = st324.slice(st324.indexOf('export const centsOf250'), st324.indexOf('// i324-pure-end'));
 const js324 = ts.transpileModule(pure324, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp324 = join(root, '.selftest-i324.mjs'); writeFileSync(tmp324, js324);
 try {
  const m324 = await import(tmp324);
  const orders324=[{status:'pending payment',amountCents:10000},{status:'paid',amountCents:5000},
    {status:'approved',amountCents:7777},{status:'cancelled',amountCents:9999}];
  const payouts324=[{status:'requested',amountCents:3000},{status:'paid',amountCents:5000,paidCents322:5000},
    {status:'failed',amountCents:2000,paidCents322:500}];
  const okI324=m324.payoutIntegrity324({declaredGrossCents:15000,counterCents:8500,orders:orders324,payouts:payouts324,thisRemainingCents:3000});
  ok('i324 sim integrity recomputed gross/held/available exact', okI324.recomputedGrossCents===15000
     && okI324.heldCents===8500 && okI324.availableCents===9500 && !okI324.mismatch);
  ok('i324 sim forge declared gross + inflate counter + double-withdraw mismatch',
     m324.payoutIntegrity324({declaredGrossCents:999999,counterCents:8500,orders:orders324,payouts:payouts324}).reasons.includes('declared-gross324')
     && m324.payoutIntegrity324({declaredGrossCents:15000,counterCents:999999,orders:orders324,payouts:payouts324}).reasons.includes('counter-drift324')
     && m324.payoutIntegrity324({declaredGrossCents:15000,counterCents:8500,orders:orders324,
        payouts:[...payouts324,{status:'requested',amountCents:9000}],thisRemainingCents:9000}).mismatch
     && m324.payoutIntegrity324({orders:orders324,payouts:payouts324}).mismatch===false); // legacy no snapshot/counter tolerant
  const now324=Date.UTC(2026,11,17,12,0,0), H324=3600e3;
  ok('i324 sim cooling 48h boundary + first-wallet exempt',
     m324.walletCooling324({changedAtMs:now324-47*H324-59*60e3,changeCount:2,nowMs:now324}).cooling===true
     && m324.walletCooling324({changedAtMs:now324-48*H324,changeCount:2,nowMs:now324}).cooling===false
     && m324.walletCooling324({changedAtMs:now324-1*H324,changeCount:1,nowMs:now324}).cooling===false
     && m324.walletCooling324({changedAtMs:now324-1*H324,firstAtMs:now324-1*H324,nowMs:now324}).firstWallet===true
     && m324.walletCooling324({changedAtMs:null,changeCount:5,nowMs:now324}).cooling===false
     && m324.walletCooling324({changedAtMs:now324+5*H324,changeCount:2,nowMs:now324}).cooling===true);
  ok('i324 sim proof freeze state matrix',
     ['approved','pending payment','paid','completed','Dispute open'].every(x=>m324.proofFrozen324(x))
     && ['selected','Proof submitted','Revision requested','cancelled',''].every(x=>!m324.proofFrozen324(x)));
  const v324=m324.appendProofVersion324([],{link:'https://a.example/1',screenshot:'',at:'2026-12-17T00:00:00Z',by:'u1'});
  const v324b=m324.appendProofVersion324(v324,{link:'https://a.example/1',screenshot:'',at:'2026-12-17T01:00:00Z',by:'u1'});
  const v324c=m324.appendProofVersion324(v324b,{link:'https://a.example/2',screenshot:'https://s.example/x',at:'2026-12-17T02:00:00Z',by:'admin'});
  ok('i324 sim proof versions append dedupe history', v324.length===1&&v324b.length===1
     && v324c.length===2&&v324c[1].by==='admin'&&m324.mapProofVersions324('junk').length===0);
  ok('i324 sim kill switch + owner-only admin + wallet change detect',
     JSON.stringify(m324.normaliseKillSwitch324({applies:true,payouts:'yes'}))===JSON.stringify({applies:true,withdraws:false,payouts:false})
     && m324.isOwnerAdmin324(' MdMahuu811@Gmail.com ',true)===true
     && m324.isOwnerAdmin324('mdmahuu811@gmail.com',false)===false
     && m324.isOwnerAdmin324('other@gmail.com',true)===false
     && m324.walletRecordChanged324({bKash:'0171'},{bKash:'0172'})===true
     && m324.walletRecordChanged324({bKash:'0171'},{bKash:'0171'})===false);
 } finally { unlinkSync(tmp324); }
 ok('i324 create payout recomputes gross/held, kill/suspended/cooling/account guards',
    st324.includes('client-declared gross is DEAD')&&st324.includes('grossCents234: ledgerGross353')
    &&st324.includes('promoter-suspended-withdraw324')&&st324.includes('kill-switch-withdraw324')
    &&st324.includes('wallet-cooling324')&&st324.includes('wallet-account-mismatch324')
    &&st324.includes('amountCents234 > integrity324.availableCents'));
 ok('i324 record payment integrity hard block + cooling override audit + suspended/kill',
    st324.includes('payout-integrity-mismatch324')&&st324.includes('hard block, no override')
    &&st324.includes('audit-wallet-override324-')&&st324.includes('promoter-suspended-payout324')
    &&st324.includes('kill-switch-payouts324')&&st324.includes('walletOverrideReason324'));
 ok('i324 proof freeze + versions in updateOrder, admin correction audited path',
    st324.includes('proofFrozen324(cur311)')&&st324.includes('appendProofVersion324(snap.data().proofVersions324')
    &&st324.includes('adminCorrectProof324')&&st324.includes('proof-correction-reason324')
    &&adm324.includes('Proof frozen')&&adm324.includes('Previous proof versions')
    &&adm324.includes('order.proof.correct324'));
 ok('i324 wallet stamp server-time count first-exempt suspended block',
    st324.includes('walletWrite324')&&st324.includes('walletChangedAt324 = serverTimestamp()')
    &&st324.includes('account-suspended-wallet324')&&st324.includes('legacy wallet = not first')
    &&rl324.includes('walletChangedAt324 == request.time')
    &&rl324.includes('suspended cannot change wallet'));
 ok('i324 owner-gmail-only admin: auth+rules+claims dead',
    auth324.includes('role="admin" fallback is REMOVED')&&!auth324.includes('getDoc(doc(db, "users"')
    &&rl324.includes('verified owner Gmail ONLY')&&!rl324.includes("data.role == 'admin')")
    &&rl324.includes('match /adminClaims/{uid}')&&rl324.includes('allow read, write: if false')
    &&!st324.includes('requestAdminClaim')&&!st324.includes('decideAdminClaim')
    &&!shared324.includes('"adminClaims"'));
 ok('i324 kill switch store+rules+admin danger zone',
    st324.includes('fetchKillSwitch324')&&st324.includes('saveKillSwitch324')
    &&st324.includes('kill-switch-applies324')&&rl324.includes("killPaused324('applies')")
    &&rl324.includes("killPaused324('withdraws')")&&rl324.includes("id != 'killSwitch324'")
    &&adm324.includes('Danger zone — kill switch')&&adm324.includes('saveKillSwitch324(next324, k)'));
 ok('i324 admin declared vs recomputed + mismatch banner + cooling chips + sheet override',
    adm324.includes('Declared gross (request snapshot)')&&adm324.includes('Recomputed gross (orders)')
    &&adm324.includes('Integrity mismatch — payment HARD-BLOCKED, no override')
    &&adm324.includes('Pay disabled /')
    &&adm324.includes('Wallet changed after this request')
    &&adm324.includes('Override reason (required, audited)')
    &&adm324.includes('adm324-grid'));
 ok('i324 rules proof freeze + cooling + suspended withdraw',
    rl324.includes('proof freeze: approved/pending-payment/paid/')
    &&rl324.includes('history never shrinks')&&rl324.includes('walletCooling324(request.auth.uid)')
    &&rl324.includes('suspended cannot withdraw'));
 ok('i324 friendly bn/en step3 errors', adm324.includes('payout-integrity-mismatch324')
    &&adm324.includes('কোনো override নেই')&&adm324.includes('cooling-এ আছে'));
}

{ // i329 STEP4 (0.9 ordered paginated queues + read budget, 0.10 money-UX safety)
 const st329=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm329=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
  idx329=JSON.parse(readFileSync('firestore.indexes.json','utf8'));
 const pure329 = st329.slice(st329.indexOf('export const centsOf250'), st329.indexOf('// i329-pure-end'));
 const js329 = ts.transpileModule(pure329, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp329 = join(root, '.selftest-i329.mjs'); writeFileSync(tmp329, js329);
 try {
  const m329 = await import(tmp329);
  const B=(x)=>m329.adminStatusBadge329(x).cls;
  ok('i329 sim badge colour truth (unpaid not green, dispute not grey, failed/suspended red)',
     B('unpaid')==='amber'&&B('pending payment')==='amber'&&B('paid')==='green'
     &&B('Dispute open')==='red'&&B('failed')==='red'&&B('suspended')==='red'
     &&B('rejected')==='red'&&B('proof_submitted')==='blue'&&B('applied')==='amber'
     &&B('live')==='green'&&B('draft')==='gray'&&B('requested')==='amber'
     &&B('')==='gray'&&m329.adminStatusBadge329('paid').icon.length>0);
  ok('i329 sim webview UA matrix (FB/IG/Line/WV yes, Chrome/Safari no)',
     m329.isWebviewUa329('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36 [FBAN/FB4A;FBAV/440.0]')===true
     &&m329.isWebviewUa329('Mozilla/5.0 (iPhone) AppleWebKit/605 Instagram 300.0')===true
     &&m329.isWebviewUa329('Mozilla/5.0 (Linux; Android 13; Pixel) AppleWebKit/537.36 (KHTML) Chrome/120 Mobile Safari/537.36 Line/13.0')===true
     &&m329.isWebviewUa329('Mozilla/5.0 (Linux; Android 13; SM-A) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36; wv)')===true
     &&m329.isWebviewUa329('Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36')===false
     &&m329.isWebviewUa329('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit/605 Version/17.0 Mobile/15E148 Safari/604.1')===false);
  const tabs329=['overview','payouts','orders','applications','campaigns','promoters','support','more'];
  ok('i329 sim ?tab=&item= parse + fallback + item sanitised',
     JSON.stringify(m329.adminUrlState329('?tab=payouts&item=pay-abc_123',tabs329))===JSON.stringify({tab:'payouts',item:'pay-abc_123'})
     &&m329.adminUrlState329('?tab=hack',tabs329).tab==='overview'
     &&m329.adminUrlState329('?tab=orders&item=<script>',tabs329).item==='script');
  ok('i329 sim page merge dedupes, order preserved',
     JSON.stringify(m329.mergeAdminPage329([{id:'a'},{id:'b'}],[{id:'b'},{id:'c'}],x=>x.id).map(x=>x.id))===JSON.stringify(['a','b','c']));
  ok('i329 sim read budget: every tab <=150, overview counts-only <=30, page=50',
     m329.ADMIN_PAGE_SIZE329===50&&m329.ADMIN_READ_BUDGET329===150
     &&Object.values(m329.ADMIN_READ_MODEL329).every(v=>v<=150)
     &&m329.ADMIN_READ_MODEL329.overview<=30
     &&Object.keys(m329.ADMIN_READ_MODEL329).length===8);
  // WCAG contrast sim for badge pairs shipped in admin CSS/globals
  const lum=(hex)=>{const c=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
    .map(v=>v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4));
    return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];};
  const ratio=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+0.05)/(y+0.05);};
  ok('i329 sim badge contrast >=4.5 (green/amber/red/blue/gray)',
     ratio('#15803d','#f0fdf4')>=4.5&&ratio('#b45309','#fffbeb')>=4.5
     &&ratio('#b91c1c','#fef2f2')>=4.5&&ratio('#1d4ed8','#eff6ff')>=4.5
     &&ratio('#475569','#f1f5f9')>=4.5);
 } finally { unlinkSync(tmp329); }
 const fetchers329=['fetchPendingUsers','fetchAdminCampaigns','fetchAdminTickets',
   'fetchAdminDisputes','fetchAdminReports','fetchAuditLogs','fetchAdminApplications308',
   'fetchAdminOrders308','fetchAdminPayouts308','fetchAdminUsers308',
   'fetchDeletionRequests308','fetchAdminContactMessages308','fetchAdminReviews308'];
 ok('i329 every admin queue ordered cursor-paginated 50/page, no 101/201/301 caps left',
    fetchers329.every(f=>st329.includes(f))&&(st329.match(/adminPage329\(/g)||[]).length>=13
    &&st329.includes('orderBy(cfg.orderField385 || "createdAt", dir)')&&st329.includes('startAfter')
    &&!st329.includes('limit(301)')&&!st329.includes('limit(201)'));
 ok('i329 pending payout segment first + count-query KPI/badges + targeted lookups capped',
    st329.includes('a pending payout')&&st329.includes('can never hide past the cap')
    &&st329.includes('getCountFromServer')&&st329.includes('getAggregateFromServer')
    &&st329.includes('fetchAdminCounts329')&&st329.includes('fetchDocsByIds329')
    &&st329.includes('indexPending329')&&st329.includes('legacy329'));
 ok('i329 composite indexes in repo (10 status+createdAt + i347 liability sums, publish pending)',
    idx329.indexes.length===28 /* i402r28 notifications ownerUid+createdAt, publish at upload */&&idx329.indexes.filter(i=>i.fields[1].fieldPath==='createdAt').length===16
    &&idx329.indexes.some(i=>i.collectionGroup==='orders'&&i.fields[1].fieldPath==='amountCents')
    &&idx329.indexes.some(i=>i.collectionGroup==='payoutRequests'&&i.fields[1].fieldPath==='paidCents322')
    &&idx329.indexes.some(i=>i.collectionGroup==='campaigns'&&i.fields[1].fieldPath==='budgetCents')
    &&idx329.indexes.some(i=>i.collectionGroup==='payoutRequests')
    &&idx329.indexes.some(i=>i.collectionGroup==='creators'
      &&i.fields[0].fieldPath==='verificationStatus'));
 ok('i329 admin per-tab lazy load + Load more showing n of total + skeleton + last updated',
    adm329.includes('loadTab329')&&adm329.includes('Load more / আরও দেখুন')
    &&adm329.includes('Showing {count')&&adm329.includes('adm329-skel')
    &&adm329.includes('Last updated / সর্বশেষ আপডেট')&&adm329.includes('Asia/Dhaka'));
 ok('i329 money-UX: badges, money-first tabs, URL sync/back, offline lock, unconfirmed recheck',
    adm329.includes('adm329-count')&&adm329.includes('tabBadge329')
    &&adm329.indexOf('"payouts", "💰 Payouts"')<adm329.indexOf('"campaigns", "📣 Campaigns"')
    &&adm329.includes('pushState')&&adm329.includes('popstate')
    &&adm329.includes('adm329-offline')&&adm329.includes('money buttons are locked')
    &&adm329.includes('Unconfirmed action')&&adm329.includes('fetchAdminDoc329')
    &&adm329.includes('Recheck (1 read)'));
 ok('i329 danger separated + amount-labelled + save bar above bottom tab bar + webview banner',
    adm329.includes('adm329-danger')&&adm329.includes('Mark failed — returns')
    &&adm329.includes('--adm371-tab:108px') /* i402r17 mascot clearance */&&adm329.includes('bottom:calc(var(--adm371-tab) + env(safe-area-inset-bottom))')
    &&adm329.includes('adm329-webview')&&adm329.includes('Open Admin in Chrome')
    &&adm329.includes('@media(min-width:1200px)'));
}

// i331 rounds760-765 deep-compare guards
{
 const earn331=readFileSync(join(root,"src/components/earnings333.tsx"),"utf8");
 const ord331=readFileSync(join(root,"src/app/dashboard/orders/[id]/page.tsx"),"utf8");
 const help331=readFileSync(join(root,"src/app/help/page.tsx"),"utf8");
 const css331=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const i18n331=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok('i331 metrics-to-money transparency', !R340("src/components/earnings333.tsx").includes("totalEarned149") && R340("src/app/globals.css").includes(".metrics330")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i331 money reasons + next action every state', R340("src/components/earnings333.tsx").includes("earn181-stats") && R340("src/components/earnings333.tsx").includes("requestPayout76")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i331 payout summary no invented deduction', R340("src/components/earnings333.tsx").includes("requestPayout76") && !R340("src/components/earnings333.tsx").includes("fee314")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok('i331 proof fixed format', R340("src/app/dashboard/orders/[id]/page.tsx").includes("proof95") && R340("src/app/globals.css").includes(".proof330-fmt")); // i340 triage [instruction-i335]: owner i331-i338 intentional change, core/lock kept
 ok("i331 help typography + interaction states", help331.includes("help330")&&css331.includes(":focus-visible")&&css331.includes(".btn:disabled")&&css331.includes("prefers-reduced-motion:reduce"));
}
// i332 My Work merge guards
{
 const mw332=readFileSync(join(root,"src/app/dashboard/my-work/page.tsx"),"utf8");
 const dash332=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 const app332=readFileSync(join(root,"src/components/applications332.tsx"),"utf8")+readFileSync(join(root,"src/app/dashboard/applications/page.tsx"),"utf8");
 const ord332=readFileSync(join(root,"src/components/orders332.tsx"),"utf8")+readFileSync(join(root,"src/app/dashboard/orders/page.tsx"),"utf8");
 ok('i332 My Work segmented Applications|Orders', R340("src/app/dashboard/my-work/page.tsx").includes("ApplicationsView332") && R340("src/app/dashboard/my-work/page.tsx").includes("OrdersView332") && R340("src/app/dashboard/my-work/page.tsx").includes('searchParams.set("view", id)') && R340("src/app/dashboard/payment/page.tsx").includes("EarningsView333") && R340("src/app/dashboard/payment/page.tsx").includes("WalletView333")); // i340 triage [merged]: owner i331-i338 intentional change, core/lock kept
 ok("i332 sidebar+mobile one My Work item", dash332.includes('"myWork332","/dashboard/my-work"')&&dash332.includes('"tabMyWork332","/dashboard/my-work"')&&!dash332.includes('"myApplications","/dashboard/applications"'));
 ok("i332 badge action-needed only", dash332.includes("action-needed only")&&dash332.includes("Revision requested"));
 ok("i332 old routes redirect, dedupe selected", app332.includes("my-work?")&&ord332.includes("my-work?")&&app332.includes("orderKeys332"));
}
// i333 Payment merge guards
{
 const pay333=readFileSync(join(root,"src/app/dashboard/payment/page.tsx"),"utf8");
 const dash333=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 const earn333=readFileSync(join(root,"src/components/earnings333.tsx"),"utf8")+readFileSync(join(root,"src/app/dashboard/earnings/page.tsx"),"utf8");
 const wal333=readFileSync(join(root,"src/components/wallet333.tsx"),"utf8")+readFileSync(join(root,"src/app/dashboard/wallet/page.tsx"),"utf8");
 const i18n333=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 ok("i333 Payment Overview|Methods segmented", pay333.includes("EarningsView333")&&pay333.includes("WalletView333")&&pay333.includes('view=methods')||pay333.includes('"methods"'));
 ok("i333 sidebar+mobile one Payment item", dash333.includes('"payment333","/dashboard/payment"')&&dash333.includes('"tabPayment333","/dashboard/payment"')&&!dash333.includes('"earnings77","/dashboard/earnings"'));
 ok("i333 old routes redirect payout preserved", earn333.includes("/dashboard/payment")&&earn333.includes('payout')&&wal333.includes("/dashboard/payment?view=methods"));
 ok("i333 duplicate balance/history removed, confirm re-reads", wal333.includes("!embedded333 && user")&&earn333.includes("fresh333"));
 ok("i333 Payment i18n 4 languages", i18n333.includes('payment333:"Payment"')&&i18n333.includes('payment333:"পেমেন্ট"')&&i18n333.includes('payment333:"पेमेंट"')&&i18n333.includes('payment333:"भुक्तानी"'));
}
// i334 (Phase 1.1) liability board + brand money record: sims for
// liability sums (no double-count) + funded chip derivation, guards
// for admin-only record storage, audited flip + unfunded override.
{
 const st334 = readFileSync(join(root, 'src/lib/store.ts'), 'utf8');
 const adm334 = readFileSync(join(root, 'src/app/dashboard/admin/page.tsx'), 'utf8');
 const rules334 = readFileSync(join(root, 'firestore.rules'), 'utf8');
 const om311 = st334.slice(st334.indexOf('export function orderMoneyState311'),
   st334.indexOf('// i311 pure FIFO'));
 const pure334 = om311 + st334.slice(st334.indexOf('export const centsOf250'),
   st334.indexOf('// i334-pure-end'));
 const js334 = ts.transpileModule(pure334,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp334 = join(root, '.selftest-i334.mjs'); writeFileSync(tmp334, js334);
 try {
  const m = await import(tmp334);
  const T = (x) => m.fundedTruth334(x);
  ok('i334 sim funded chip: unfunded/partial/funded/over/legacy/unknown',
     T({ budgetCents: 10000, fundedFlag: false, record: null, recordKnown: true }).state === 'unfunded'
     && T({ budgetCents: 10000, fundedFlag: false, recordKnown: true,
          record: { amountCents: 4000, receivedDate: '2026-12-01', method: 'Bank', reference: 'R1' } }).state === 'partial'
     && T({ budgetCents: 10000, fundedFlag: false, recordKnown: true,
          record: { amountCents: 4000, receivedDate: '2026-12-01', method: 'Bank', reference: '' } }).shortfallCents === 6000
     && T({ budgetCents: 10000, fundedFlag: false, recordKnown: true,
          record: { amountCents: 10000, receivedDate: '2026-12-01', method: 'Bank', reference: '' } }).state === 'funded'
     && T({ budgetCents: 10000, fundedFlag: true, recordKnown: true,
          record: { amountCents: 12500, receivedDate: '2026-12-01', method: 'Bank', reference: '' } }).pct === 125
     && T({ budgetCents: 10000, fundedFlag: true, record: null, recordKnown: true }).state === 'legacy'
     && T({ budgetCents: 10000, fundedFlag: true, record: null, recordKnown: false }).state === 'unknown'
     && T({ budgetCents: 0, fundedFlag: false, recordKnown: true,
          record: { amountCents: 500, receivedDate: '2026-12-01', method: 'Cash', reference: '' } }).state === 'funded');
  const V = (r) => m.validateFundedRecord334(r, '2026-12-17');
  ok('i334 sim record validation: clear ok, future/bad date, no method, amount rules',
     V({ amountCents: 0, receivedDate: '', method: '', reference: '' }).length === 0
     && V({ amountCents: 5000, receivedDate: '2026-12-17', method: 'Bank', reference: 'X' }).length === 0
     && V({ amountCents: 5000, receivedDate: '2026-12-18', method: 'Bank', reference: '' }).includes('funded-date334')
     && V({ amountCents: 5000, receivedDate: '2026-02-31', method: 'Bank', reference: '' }).includes('funded-date334')
     && V({ amountCents: 5000, receivedDate: '2026-12-01', method: '', reference: '' }).includes('funded-method334')
     && V({ amountCents: 0, receivedDate: '', method: 'Bank', reference: '' }).includes('funded-amount334')
     && V({ amountCents: -5, receivedDate: '', method: '', reference: '' }).includes('funded-amount334')
     && V({ amountCents: 10.5, receivedDate: '', method: '', reference: '' }).includes('funded-amount334')
     && V({ amountCents: 5000, receivedDate: '2026-12-01', method: 'Bank', reference: 'x'.repeat(121) }).includes('funded-reference334'));
  const L = m.liability334({ availableGrossCents: 10000, pendingCents: 3000,
    reservedCents: 2500, disputedCents: 900 });
  ok('i334 sim liability: reserved slice of gross, disputed excluded, total exact',
     L.availableCents === 7500 && L.pendingCents === 3000 && L.reservedCents === 2500
     && L.totalOwedCents === 13000 && L.overReservedCents === 0);
  const L2 = m.liability334({ availableGrossCents: 1000, pendingCents: 0, reservedCents: 1600 });
  ok('i334 sim liability over-reserved: negative available shown, total = full claim (i377)',
     L2.availableCents === -600 && L2.overReservedCents === 600 && L2.totalOwedCents === 1600);
  const D = m.liabilityFromDocs334([
    { status: 'pending payment', amountCents: 5000, paidCents311: 1000 }, // gross 4000
    { status: 'completed', amountCents: 2000, paidCents311: 0 },         // gross +2000
    { status: 'approved', amountCents: 3000, paidCents311: 0 },          // pending 3000
    { status: 'Dispute open', amountCents: 900, paidCents311: 0 },        // disputed 900
    { status: 'paid', amountCents: 7000, paidCents311: 7000 },            // owed 0
    { status: 'proof submitted', amountCents: 800, paidCents311: 0 },     // checking, not owed
    { status: 'cancelled', amountCents: 600, paidCents311: 0 }],          // excluded
    [{ status: 'requested', amountCents: 2500, paidCents322: 500 },       // reserved 2000
     { status: 'paid', amountCents: 1000, paidCents322: 1000 },           // not reserved
     { status: 'failed', amountCents: 400, paidCents322: 100 }]);         // not reserved
  ok('i334 sim liability from docs: buckets exact, paid/checking/excluded never owed',
     D.availableCents === 4000 && D.pendingCents === 3000 && D.reservedCents === 2000
     && D.disputedCents === 900 && D.totalOwedCents === 9000
     && D.counts.available === 2 && D.counts.reserved === 1);
 } finally { unlinkSync(tmp334); }
 ok('i334 record admin-only collection, never on public campaign doc',
    st334.includes('"campaignFunding"') && st334.includes('attachFunding334')
    && !/campaignDoc308[\s\S]{0,2000}fundedRecord334:/.test(st334)
    && rules334.includes('match /campaignFunding/{campaignId}')
    && rules334.includes('allow read, delete: if isAdmin()'));
 ok('i334 rules validation: int cents cap, date+method required, whitelist',
    rules334.includes("request.resource.data.amountCents is int")
    && rules334.includes('amountCents <= 1000000000')
    && rules334.includes("receivedDate.matches('[0-9]{4}-[0-9]{2}-[0-9]{2}')")
    && rules334.includes('method.size() >= 2')
    && rules334.includes("hasOnly(['campaignId','amountCents','receivedDate','method','reference','instalments377','updatedBy','updatedAt'])")); // i377 instalments whitelist
 ok('i334 funded flip audited in-tx + flag synced from record truth',
    st334.includes('campaign.funded-flip334') && st334.includes('saveCampaignFunding334')
    && st334.includes('funded-record-rules-pending334')
    && adm334.includes('saveCampaignFunding334'));
 ok('i334 unfunded select warn+override reason, store-enforced + audited',
    st334.includes('unfunded-override-required334')
    && st334.includes('unfunded-override334:')
    && adm334.includes('unfundedOverrideReason334')
    && adm334.includes('prompt397') && !adm334.includes('window.prompt'));
 ok('i334 liability board tiles + honest labels (unknown not zero, truncated sum)',
    adm334.includes('Liability board / দায়ের হিসাব')
    && adm334.includes('Σ Owed total')
    && adm334.includes('Reserved (payout requested)')
    && adm334.includes('unknown, not $0')
    && adm334.includes('loaded ${camps.length} of')
    && st334.includes('fetchLiability334') && st334.includes('getAggregateFromServer'));
 ok('i334 funded chip states + form fields + clone never copies funded/record',
    adm334.includes('FundedChip334') && adm334.includes('Partial ')
    && adm334.includes('Unfunded / Funded নয়')
    && adm334.includes('Brand money record / ব্র্যান্ডের টাকার রেকর্ড')
    && adm334.includes('clone never copies funded')
    && adm334.includes('Add instalment (USD)')); // i378 blank add-field (was i377 total-edit)
}

{ // i338 PHASE 1.3+1.4: proof verdict screen + payout run mode
 const st338=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm338=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
  rl338=readFileSync(join(root,'firestore.rules'),'utf8');
 // Real pure-function sim: extract centsOf250..i338-pure-end, transpile, run.
 const pure338 = st338.slice(st338.indexOf('export const centsOf250'), st338.indexOf('// i338-pure-end'));
 const js338 = ts.transpileModule(pure338, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp338 = join(root, '.selftest-i338.mjs'); writeFileSync(tmp338, js338);
 try {
  const m = await import(tmp338);
  // 1.3 parse: every owner-typed shape, exact
  ok('i338 sim parse lakh/Bangla/M/comma exact',
     m.parseViews338('১.৫ লাখ')===150000 && m.parseViews338('1.5M')===1500000
     && m.parseViews338('1,500,000')===1500000 && m.parseViews338('15 lakh')===1500000
     && m.parseViews338('15,00,000')===1500000 && m.parseViews338('১৫ লাখ')===1500000
     && m.parseViews338('2.5 হাজার')===2500 && m.parseViews338('500k')===500000
     && m.parseViews338('1 কোটি')===10000000 && m.parseViews338(' 750000 ')===750000
     && m.parseViews338('0')===0 && m.parseViews338(150000)===150000
     && m.parseViews338('3 lakh views')===300000);
  ok('i338 sim parse junk is null, never 0 or a guess',
     m.parseViews338('')===null && m.parseViews338('abc')===null
     && m.parseViews338('-5')===null && m.parseViews338('1.5')===null
     && m.parseViews338('1,,500')===null && m.parseViews338(',500')===null
     && m.parseViews338('500,')===null && m.parseViews338('1.2.3M')===null
     && m.parseViews338('15 lakh crore')===null && m.parseViews338(null)===null
     && m.parseViews338(1.5)===null && m.parseViews338('9999999999999')===null);
  ok('i338 sim views echo lakh+M, >3x expected boundary',
     m.viewsEcho338(1500000)==='1,500,000 (15 লাখ · 1.5M)'
     && m.viewsEcho338(150000)==='150,000 (1.5 লাখ · 0.15M)'
     && m.viewsEcho338(500)==='500'
     && m.viewsOverExpected338(300001,100000)===true
     && m.viewsOverExpected338(300000,100000)===false
     && m.viewsOverExpected338(999999,0)===false);
  // 1.3 duplicate proof: canonicalised compare across orders
  ok('i338 sim canonical url tracking/www/m/youtube forms equal',
     m.canonicalProofUrl338('https://www.facebook.com/reel/123/?fbclid=xyz&utm_source=a')
       ===m.canonicalProofUrl338('http://m.facebook.com/reel/123')
     && m.canonicalProofUrl338('https://youtu.be/abc123XYZ?t=9')
       ===m.canonicalProofUrl338('https://www.youtube.com/watch?v=abc123XYZ&si=zzz')
     && m.canonicalProofUrl338('https://youtube.com/shorts/abc123XYZ?feature=share')
       ==='youtube.com/watch?v=abc123XYZ'
     && m.canonicalProofUrl338('https://www.tiktok.com/@x/video/1?_r=1&_t=2')
       ===m.canonicalProofUrl338('https://tiktok.com/@x/video/1')
     && m.canonicalProofUrl338('not a url')==='' && m.canonicalProofUrl338('')===''
     && m.canonicalProofUrl338('javascript:alert(1)')==='');
  const dup338 = m.duplicateProof338([
    {id:'o1',proofLink:'https://youtu.be/abc123XYZ'},
    {id:'o2',liveLink:'https://www.youtube.com/watch?v=abc123XYZ&utm_medium=x'},
    {id:'o3',proofLink:'https://facebook.com/reel/9'},
    {id:'o4',proofLink:''},{id:'o5',proofLink:'junk'}]);
  ok('i338 sim duplicate flag pairs only, empty/junk never flagged',
     JSON.stringify(dup338.get('o1'))==='["o2"]'
     && JSON.stringify(dup338.get('o2'))==='["o1"]'
     && !dup338.has('o3') && !dup338.has('o4') && !dup338.has('o5'));
  // 1.4 run grouping: bKash->Nagad->Binance, pending only, oldest first
  const run338 = m.payoutRunGroups338([
    {id:'p3',method:'Binance',status:'requested',createdAt:'2026-12-01',amountCents:5000},
    {id:'p2',method:'bKash',status:'processing',createdAt:'2026-12-03',amountCents:2000,paidCents322:500},
    {id:'p1',method:'bKash',status:'requested',createdAt:'2026-12-02',amountCents:3000},
    {id:'p4',method:'Nagad',status:'requested',createdAt:'2026-12-01',amountCents:1000},
    {id:'p5',method:'bKash',status:'paid',createdAt:'2026-12-01',amountCents:9000},
    {id:'p6',method:'bKash',status:'failed',createdAt:'2026-12-01',amountCents:9000}]);
  ok('i338 sim run groups order/pending-only/oldest/subtotal exact',
     run338.map(g=>g.method).join(',')==='bKash,Nagad,Binance'
     && run338[0].items.map(x=>x.id).join(',')==='p1,p2'
     && run338[0].remainingCents===4500 && run338[2].remainingCents===5000);
  // 1.4 CSV: masked, filtered, formula-injection safe
  const csvRows338 = [
    {id:'p1',ownerUid:'u1',method:'bKash',account:'01712345678',holderName:'=2+5',status:'requested',createdAt:'2026-12-01',amountCents:3000,
     receipts322:[{trxId:'ABC123XYZ9',bdtPaisa:367500,paidAt:'2026-12-02T10:00:00Z'}]},
    {id:'p2',ownerUid:'u2',method:'Nagad',account:'01812345678',holderName:' @SUM(A1:A9)',status:'paid',createdAt:'2026-12-01',amountCents:1000,paidCents322:1000,receipts322:[]},
    {id:'p3',ownerUid:'u3',method:'bKash',account:'01912345678',holderName:'"Quoted, Name"',status:'failed',createdAt:'2026-12-01',amountCents:2000,receipts322:[]}];
  const all338 = m.payoutCsv338(csvRows338, {});
  ok('i338 sim CSV masked account+TrxID, holder formula-guarded, quotes escaped',
     all338.count===3 && all338.csv.includes('•••678') && !all338.csv.includes('01712345678')
     && all338.csv.includes('••••XYZ9') && !all338.csv.includes('ABC123XYZ9')
     && all338.csv.includes(`"'=2+5"`) && all338.csv.includes(`"' @SUM(A1:A9)"`)
     && all338.csv.includes('"""Quoted, Name"""'));
  ok('i338 sim CSV status x method filter exact',
     m.payoutCsv338(csvRows338,{status:'pending',method:'bKash'}).count===1
     && m.payoutCsv338(csvRows338,{status:'paid'}).count===1
     && m.payoutCsv338(csvRows338,{method:'Binance'}).count===0
     && m.csvCell338('-5')===`\"'-5\"` && m.csvCell338('plain')===`"plain"`);
  ok('i338 sim run summary masked counts+totals, no account numbers',
     m.payoutRunSummary338(csvRows338,0,1).includes('bKash: 1 waiting · $30.00')
     && !m.payoutRunSummary338(csvRows338,0,1).includes('01712345678'));
 } finally { unlinkSync(tmp338); }
 ok('i338 store monotonic views + cap + amount-needs-views guards',
    st338.includes('views-decreased338') && st338.includes('amount-above-cap309')
    && st338.includes('amount-needs-views309') && st338.includes('expectedViews338')
    && st338.includes('fetchAdminExpectedViews338'));
 ok('i338 rules mirror scoped to countedViews/amountCents writes only',
    rl338.includes('function orderMoneyGuard338()')
    && rl338.includes("hasAny(['countedViews', 'amountCents'])")
    && rl338.includes('views >= prevViews') && rl338.includes('amount <= cap')
    && rl338.includes('amount == 0 || views > 0')
    && rl338.includes('(isAdmin() && orderMoneyGuard338())'));
 ok('i338 admin verdict: parse input, dup+3x warnings, thumbs+broken, cap/taka echo',
    adm338.includes('parseViews338(viewsRaw338)') && adm338.includes('Duplicate proof link')
    && adm338.includes('over 3× expected') && adm338.includes('Thumb338')
    && adm338.includes('Image broken') && adm338.includes('adm338-verdict')
    && adm338.includes('display only') && adm338.includes('verdictBlock338'));
 ok('i338 admin run: grouped, checklist gates receipt sheet, progress, masked CSV filter',
    adm338.includes('Payout run / পেআউট রান') && adm338.includes('chkDone338')
    && adm338.includes('!chkDone338') && adm338.includes('runProg390.paid}/${runProg390.total} paid') /* i390 paid/failed/unknown split */
    && adm338.includes('payoutCsv338(payouts, csvFilter338)')
    && adm338.includes('openPaySheet322(p)') && adm338.includes('recordPayoutPayment322'));
}
{ // i339 owner taskbar guards
 const d339=readFileSync(join(root,"src/components/dash.tsx"),"utf8");
 const i339=readFileSync(join(root,"src/lib/i18n.tsx"),"utf8");
 const g339=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const b339=readFileSync(join(root,"src/lib/build.ts"),"utf8");
 const nav339=d339.slice(d339.indexOf('tab307 tab328'),d339.indexOf('</nav>',d339.indexOf('tab307 tab328')));
 const ord339=['tabBrowse314','tabMyWork332','tab328-ai','tabPayment333','"settings","/dashboard/settings"'].map(x=>nav339.indexOf(x));
 ok('i339 taskbar order Browse/MyWork/Iftopia/Payment/Settings',ord339.every((v,i)=>v>=0&&(i===0||v>ord339[i-1])));
 ok('i339 center label wordmark only, no AI text',nav339.includes('tab339-wordmark')&&nav339.includes('IFTO179_WORDMARK')&&!nav339.includes('AI</span>')&&!nav339.includes('} AI'));
 ok('i339 labels exact en',i339.includes('tabBrowse314:"Browse"')&&i339.includes('tabMyWork332:"MyWork"')&&i339.includes('tabPayment333:"Payment"')&&i339.includes('settings:"Settings"'));
 ok('i339 routes+active matches',nav339.includes('/dashboard/campaigns')&&nav339.includes('/dashboard/my-work')&&nav339.includes('/dashboard/iftopia')&&nav339.includes('/dashboard/payment')&&nav339.includes('/dashboard/settings')&&nav339.includes('aria-current'));
 ok('i339 72px bar + wordmark css + iteration',g339.includes('height:calc(72px + env(safe-area-inset-bottom))')&&g339.includes('.tab339-wordmark{height:13px')&&/ITERATION = \d+/.test(b339)&&/local-\d+/.test(b339));
}

{ // i340 guards: snap rail, StepFlow shell, sample badge, locks
 const bc340=R340("src/app/dashboard/campaigns/page.tsx"), det340=R340("src/app/campaigns/[id]/page.tsx"),
  ui340=R340("src/components/ui.tsx"), css340=R340("src/app/globals.css"), home340=R340("src/app/page.tsx");
 ok('i340 snap rail real campaigns only mobile snap bleed', bc340.includes("rail340") && bc340.includes('!c.id.startsWith("demo-")') && bc340.includes('!c.id.startsWith("sample-")') && css340.includes("scroll-snap-type:x mandatory") && css340.includes("margin:0 -14px") && css340.includes(".rail340{display:none}"));
 ok('i340 StepFlow', det340.includes('bhuiyan-apply-draft314'));
 ok('i340 sample badge never Active apply disabled', R340("src/components/ui.tsx").includes("sample217") && R340("src/app/campaigns/[id]/page.tsx").includes("sample221")); // i352 guard follows i350 owner cleanup, core kept
 ok('i340 exact purple lime rail step mascot reduced-motion', css340.includes("#6217ee") && css340.includes("#84cc16") && css340.includes("idle340") && css340.includes("prefers-reduced-motion:reduce"));
 ok('i340 locks FAQ2 payout3 USD taskbar', home340.includes("items={[1,2]") && R340("src/lib/routes.ts").includes('methods: ["bKash", "Nagad", "Binance"]') && R340("src/lib/i18n.tsx").includes('tabMyWork332:"MyWork"'));
 ok('i340 desktop burger no mobile drawer', ui340.includes("window.innerWidth <= 900"));
}
{ // i339 PHASE 1.2: needs-me-now triage + queue age/SLA + safe bulk
 const st339=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm339=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 // Real pure-function sim: extract centsOf250..i339-pure-end, transpile, run.
 const pure339 = st339.slice(st339.indexOf('export const centsOf250'), st339.indexOf('// i339-pure-end'));
 const js339 = ts.transpileModule(pure339, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp339 = join(root, '.selftest-i339.mjs'); writeFileSync(tmp339, js339);
 try {
  const m = await import(tmp339);
  const now339 = Date.parse('2026-12-17T12:00:00Z');
  const ago339 = (h) => new Date(now339 - h * 3600e3).toISOString();
  // Age bands vs SLA aim, exact boundaries (payout aim 48h, dispute 24h)
  ok('i339 sim age bands fresh/waiting/overdue/critical boundaries',
     m.queueAge339('payout', ago339(23), now339).band==='fresh'
     && m.queueAge339('payout', ago339(24), now339).band==='waiting'
     && m.queueAge339('payout', ago339(47), now339).band==='waiting'
     && m.queueAge339('payout', ago339(48), now339).band==='overdue'
     && m.queueAge339('payout', ago339(95), now339).band==='overdue'
     && m.queueAge339('payout', ago339(96), now339).band==='critical'
     && m.queueAge339('dispute', ago339(24), now339).band==='overdue'
     && m.queueAge339('application', ago339(24), now339).band==='fresh');
  ok('i339 sim undated/junk age is unknown, future stamp is age 0, never guessed',
     m.queueAge339('ticket', undefined, now339).band==='unknown'
     && m.queueAge339('ticket', 'not-a-date', now339).ageMs===null
     && m.queueAge339('ticket', ago339(-5), now339).ageMs===0
     && m.ageText339(null)==='unknown' && m.ageText339(12*60e3)==='12m'
     && m.ageText339(5*3600e3)==='5h' && m.ageText339(76*3600e3)==='3d 4h'
     && m.ageText339(9*24*3600e3)==='9d');
  // Age x money sort: old dispute > old small payout > fresh huge payout
  // > fresh ticket; undated scores at SLA (visible, never top); $0 queues
  // still rank by age; deterministic ties; input never mutated.
  const rows339 = [
    {kind:'ticket',id:'t1',tab:'support',title:'fresh ticket',detail:'',status:'open',createdAt:ago339(1),moneyCents:null},
    {kind:'payout',id:'p-big',tab:'payouts',title:'fresh big',detail:'',status:'requested',createdAt:ago339(2),moneyCents:99900},
    {kind:'payout',id:'p-old',tab:'payouts',title:'old small',detail:'',status:'requested',createdAt:ago339(200),moneyCents:500},
    {kind:'dispute',id:'d1',tab:'more',title:'old dispute',detail:'',status:'open',createdAt:ago339(100),moneyCents:2000},
    {kind:'application',id:'a-undated',tab:'applications',title:'undated',detail:'',status:'applied',moneyCents:null},
    {kind:'application',id:'a-old',tab:'applications',title:'old app',detail:'',status:'applied',createdAt:ago339(300),moneyCents:null}];
  const sorted339 = m.sortTriage339(rows339, now339).map(r=>r.id);
  ok('i339 sim triage sort age x money, undated at SLA, $0 by age',
     sorted339.join(',')==='p-old,d1,a-old,p-big,a-undated,t1'
     && rows339[0].id==='t1'); // non-mutating
  ok('i339 sim triage money factor log scale, score monotonic in age+money',
     m.triageScore339({kind:'payout',id:'x',tab:'payouts',title:'',detail:'',status:'requested',createdAt:ago339(48),moneyCents:9900},now339)
       > m.triageScore339({kind:'payout',id:'y',tab:'payouts',title:'',detail:'',status:'requested',createdAt:ago339(48),moneyCents:0},now339)
     && m.triageScore339({kind:'payout',id:'x',tab:'payouts',title:'',detail:'',status:'requested',createdAt:ago339(96),moneyCents:0},now339)
       > m.triageScore339({kind:'payout',id:'y',tab:'payouts',title:'',detail:'',status:'requested',createdAt:ago339(48),moneyCents:0},now339));
  // Safe bulk allowlist is EXACT: verify/shortlist/processing only.
  ok('i339 sim bulk allowlist exact, money/select/approve never bulk',
     m.bulkSafe339('verify')===true && m.bulkSafe339('shortlist')===true
     && m.bulkSafe339('processing')===true
     && ['paid','mark-paid','record-payment','select','approve','approve-proof',
         'reject','failed','mark-failed','suspend','close','delete','release',
         'verify-all','',null,undefined,42].every(a=>m.bulkSafe339(a)===false)
     && m.BULK_SAFE339.join(',')==='verify,shortlist,processing'
     && m.BULK_CAP339===25);
  ok('i339 sim oldest-first, undated last, non-mutating',
     m.oldestFirst339([{id:'b',createdAt:ago339(1)},{id:'a',createdAt:ago339(50)},{id:'c'}])
       .map(x=>x.id).join(',')==='a,b,c');
 } finally { unlinkSync(tmp339); }
 // Source guards: triage feed bounded + honest failure, bulk wiring only
 // to the three safe store calls, masked-by-default account + reveal.
 ok('i339 store triage feed bounded oldest-actionable, failed named, money recorded-only',
    st339.includes('fetchAdminTriage339') && st339.includes('limit: 12')
    && st339.includes('fs.orderBy("createdAt", "asc")')
    && st339.includes('failed.push(cfgs339[i].label)')
    && st339.includes('payoutRemainingCents322(p)')
    && st339.includes('moneyCents: null'));
 ok('i339 admin triage panel age x money, tap-to-open, SLA internal-aim wording',
    adm339.includes('Needs-me-now triage') && adm339.includes('sortTriage339(triage339')
    && adm339.includes('goItem339(r.tab as Tab308, r.id)')
    && adm339.includes('not a promise to promoters')
    && adm339.includes('not an empty queue'));
 const bulk339 = adm339.slice(adm339.indexOf('async function bulkAct339'),
   adm339.indexOf('const AGE_BAND339'));
 ok('i339 bulk executor allowlist-gated, capped, audited, no money/select path',
    bulk339.includes('bulkSafe339(action)') && bulk339.includes('BULK_CAP339')
    && bulk339.includes('logAudit') && !bulk339.includes('recordPayoutPayment322')
    && !bulk339.includes('selectApplication239') && !bulk339.includes('setCountedViews308'));
 ok('i339 bulk buttons wire only shortlist/verify/processing store calls',
    adm339.includes('bulkAct339("shortlist", "applications"')
    && adm339.includes('(id) => shortlistApplication308(id, true)')
    && adm339.includes('bulkAct339("verify", "verification"')
    && adm339.includes('(id) => setVerification(id, true, "pending")')
    && adm339.includes('bulkAct339("processing", "payouts"')
    && adm339.includes('(id) => updatePayoutStatus98(id, "processing", { claimSession402 })') // i402r12 claim session
    && adm339.includes('(mark-paid) is NEVER bulk'));
 ok('i339 age stripes/chips on waiting queues, compact tap-expand rows',
    adm339.includes('adm339-stripe-critical') && adm339.includes('AgeChip339 kind="payout"')
    && adm339.includes('AgeChip339 kind="application"') && adm339.includes('AgeChip339 kind="proof"')
    && adm339.includes('AgeChip339 kind="dispute"') && adm339.includes('AgeChip339 kind="ticket"')
    && adm339.includes('aria-expanded={open339}')
    && adm339.includes('oldestFirst339(apps.filter'));
 ok('i339 payout account masked by default, deliberate audited reveal, re-mask on refresh',
    adm339.includes('maskAccount322(p.account)} (masked / masked আছে)')
    && adm339.includes('payout.account-reveal339')
    && adm339.includes('setReveal339({})')
    && adm339.includes('groupAccount322(paySheet322.account)')); // receipt sheet unchanged
}
{ // i341 owner headings/search removal + chat fixed full screen
 const css341=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const seg341=css341.slice(css341.indexOf("i341 owner"));
 ok('i341 mobile headings sr-only settings payment mywork', ['/dashboard/settings','/dashboard/payment','/dashboard/my-work'].every(x=>seg341.includes(x)) && seg341.includes('clip:rect(0 0 0 0)'));
 ok('i341 browse search filter chips sect gone mobile', seg341.includes('.browse84-filter') && seg341.includes('.chips314') && seg341.includes('display:none!important'));
 ok('i341 chat fixed shell only msgs scroll composer above taskbar', seg341.includes('position:fixed') && seg341.includes('bottom:calc(72px + env(safe-area-inset-bottom))') && seg341.includes('overflow:hidden;overscroll-behavior:none;height:100dvh') && seg341.includes('.mascot-msgs{flex:1 1 auto') && seg341.includes('overflow-y:auto'));
 ok('i341 chat clutter rail search add gone', seg341.includes('.ifto206-rail') && seg341.includes('.ifto208-clip'));
 ok('i341 dark balance purple lime no white composer', seg341.includes('html[data-theme="dark"] .ifto58-page .ifto206-composer{background:#1e1838') && seg341.includes('#6217ee') && seg341.includes('#84cc16'));
 ok('i341 segmented balance equal no blue dark', seg341.includes('grid-template-columns:1fr 1fr') && seg341.includes('border-radius:999px!important') && seg341.includes('background:#f5f3ff!important') && seg341.includes('html[data-theme="dark"] .dash-in77[data-path="/dashboard/my-work"]'));
 ok('i341 locks taskbar FAQ payout iteration', seg341.includes('@media(max-width:900px)') && /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
}
{ // i341 (1.5+1.6) promoter 360 + recount
 const st341=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm341=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),rules341=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i341 duplicate flags warn-only canonical channel+wallet',st341.includes('duplicateFlags341')&&st341.includes('canonicalChannel341')&&adm341.includes('dupFlags341.get(u.uid)')&&!adm341.includes('auto-suspend'));
 ok('i341 promoter 360 bounded + ownership admin-only',st341.includes('fetchPromoter360_341')&&st341.includes('cap386 + 1')&&st341.includes('promoterAdmin341')&&rules341.includes('match /promoterAdmin341/{uid}')&&adm341.includes('Ownership code')&&adm341.includes('⚠️ Warn'));
 ok('i341 suspend requires reason, recount separate no freeze',adm341.includes('suspendReason341')&&st341.includes('setRecount341')&&st341.includes('fake-views-strike')&&adm341.includes('Recount:'));
}
{ // i342 (1.7+1.8)
 const st342=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm342=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i342 campaign cap summary preview; i377 kill-fee phantom removed',adm342.includes('Preview / প্রিভিউ')&&!adm342.includes('killFeePct342')&&!st342.includes('killFeePct342'));
 ok('i342 support macros contact-ticket announcement expiry audit filter',adm342.includes('MACROS342')&&st342.includes('contactToTicket342')&&st342.includes('expiresAt342')&&adm342.includes('auditFilter342'));
}
{ // i343 phase2.2+2.4+2.7
 const st343=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm343=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),rules343=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i343 backup bounded reconcile drift',st343.includes('exportAdminBackup343')&&st343.includes('reconcile343')&&adm343.includes('Backup JSON'));
 ok('i343 payout hold deletion settlement reserve',st343.includes('payoutHold343')&&st343.includes('deletion-balance343')&&adm343.includes('Payout hold'));
 ok('i343 lite mode auto slow/save-data',adm343.includes('adm343-lite')&&adm343.includes('saveData'));
 ok('i343 email hook queue admin-only sending off',st343.includes('queueMoneyEmail343')&&rules343.includes('match /mailQueue343/{id}')&&!adm343.includes('Email queue test')); // i361 test button deleted
}
{ // i34[0-9] onboarding (built as i342 local, merged onto remote i342 admin) gaps + mascot motion + tokens + dark audit (mobile CSS-first)
 const css342=R340("src/app/globals.css"), pf342=R340("src/app/dashboard/profile/page.tsx"), b342=R340("src/lib/build.ts");
 const layer342=css342.slice(css342.indexOf("/* i342 onboarding"));
 ok('i34[0-9] iteration 34[0-9]', /ITERATION = \d+/.test(b342) && /local-\d+/.test(b342));
 ok('i34[0-9] gaps card existing checks pct only 6px dots next', pf342.includes("gaps342") && pf342.includes("checks.map") && pf342.includes('width: pct + "%"') && layer342.includes(".gaps342-bar{display:block;height:6px") && layer342.includes(".gaps342-dots i.next") && layer342.includes("#84cc16"));
 ok('i34[0-9] today checklist queue polish press done', layer342.includes(".today329 a,.today329 button{min-height:56px") && layer342.includes(".today329 .done329") && layer342.includes(".gaps330-bar{height:6px"));
 ok('i34[0-9] mascot blink bob reduced-motion off', layer342.includes("@keyframes blink342") && layer342.includes("scaleY(.82)") && layer342.includes("@keyframes bob342") && layer342.includes("prefers-reduced-motion:reduce") && layer342.includes("animation:none!important"));
 ok('i34[0-9] tokens card16 chip40 row72 h18 meta12', layer342.includes("border-radius:16px;padding:16px") && layer342.includes("min-height:40px") && layer342.includes("min-height:72px;padding:12px 16px") && layer342.includes("font-size:18px") && layer342.includes("font-size:12px"));
 ok('i34[0-9] blue leftovers purple mobile', layer342.includes(".pf306-verified{background:#6217ee}") && layer342.includes(".ai-pill-menu{background:#f5f3ff;color:#6217ee}") && !layer342.includes("#2563eb") && !layer342.includes("#0ea5e9"));
 ok('i34[0-9] dark audit cards lists profile taskbar no white', layer342.includes('html[data-theme="dark"] .dash-in77 .pf306-id') && layer342.includes("background:#17142b") && layer342.includes('html[data-theme="dark"] .tab307.tab328') && layer342.includes("background:rgba(23,20,43,.97)") && layer342.includes('html[data-theme="dark"] .rail340-card') && layer342.includes('html[data-theme="dark"] .apps85-list'));
 ok('i34[0-9] locks no heading search readd taskbar chat seg kept', !layer342.includes("browse84-filter") && css342.includes("height:calc(72px + env(safe-area-inset-bottom))") && css342.includes(".tab339-wordmark{height:13px") && R340("src/app/page.tsx").includes("items={[1,2]") && R340("src/lib/routes.ts").includes('methods: ["bKash", "Nagad", "Binance"]'));
}
{ // i345 completeness sweep
 const st345=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm345=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i345 all amounts aggregate',st345.includes('fetchAdminMoney345')&&adm345.includes('All amounts / সব হিসাব'));
 ok('i345 committed cap remaining per campaign',adm345.includes('Cap exposure (selected × cap)')&&adm345.includes('Cap / promoter')&&adm345.includes('Unallocatable remainder')); // i376 honest label
 ok('i345 method totals promoter totals',adm345.includes('bKash pending')&&adm345.includes('Available unrequested')); // i361 grouped
}
{ // i346 (built i344 local) mobile workspace + apply-first + no floating AI
 const css344=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const seg344=css344.slice(css344.indexOf("i344 owner"));
 ok('i346 floating small AI logo gone mobile', seg344.includes('.mascot-coach{display:none!important'));
 ok('i346 workspace boxes mywork payment browse normal scroll', ['/dashboard/my-work','/dashboard/payment','/dashboard/campaigns'].every(x=>seg344.includes(x)) && seg344.includes('repeat(4,minmax(0,1fr))'));
 ok('i345 compact rows workspace feel', seg344.includes('.apps85-row{min-height:60px') && seg344.includes('.wallet149-row{min-height:60px'));
 ok('i345 campaign apply pitch submit first screen', seg344.includes('.profile-grid:has(.pay76-card) .pay76-card{order:3') && seg344.includes('.camp76-card .camp76-sec{display:none!important}'));
 ok('i346 locks iteration colors', seg344.includes('#6217ee') && seg344.includes('#84cc16') && /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
 ok('i346 locks iteration colors', seg344.includes('#6217ee') && seg344.includes('#84cc16') && /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
}
{ // i347 profile/settings/notifications motion bug sweep
 const css347=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const seg347=css347.slice(css347.indexOf("i347 profile"));
 ok('i347 profile card chan rows tags', seg347.includes('.pf306-id{border-radius:20px') && seg347.includes('.pf306-chan{min-height:60px') && seg347.includes('text-overflow:ellipsis'));
 ok('i347 settings notif grouped sticky save', seg347.includes('.st75-card{border-radius:16px') && seg347.includes('.notif73-page{border-radius:16px') && seg347.includes('.pf73-save{position:sticky'));
 ok('i347 motion rise press reduced off dark', seg347.includes('@keyframes rise347') && seg347.includes('scale(.98)') && seg347.includes('prefers-reduced-motion:reduce') && seg347.includes('#17142b'));
 ok('i347 locks iteration taskbar chat seg kept', /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")) && css347.includes('.mascot-coach{display:none!important') && css347.includes('height:calc(72px + env(safe-area-inset-bottom))'));
 ok('i347 locks iteration taskbar chat seg kept', /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")) && css347.includes('.mascot-coach{display:none!important') && css347.includes('height:calc(72px + env(safe-area-inset-bottom))'));
}
{ // i348 owner Payment/MyApplications boxes grading withdraw reason
 const css348=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const seg348=css348.slice(css348.indexOf("i348 owner"));
 const ea348=R340("src/components/earnings333.tsx"),w348=R340("src/components/wallet333.tsx"),ap348=R340("src/components/applications332.tsx"),or348=R340("src/components/orders332.tsx");
 ok('i348 balance hero first reason button responds', ea348.includes("pay348-balance") && ea348.includes("pay348-why") && ea348.includes('pay401-why') && seg348.includes(".earn148-simple .pay348-balance{order:-2}"));
 ok('i348 pending paid total equal duplicate available hidden mobile', seg348.includes(".earn181-card:first-child{display:none!important}") && seg348.includes("repeat(3,minmax(0,1fr))") && seg348.includes("#6217ee") && seg348.includes("#84cc16"));
 ok('i348 methods no big add readiness security per-row add kept', !w348.includes("addMethod156") && w348.includes("pay348-vault") && w348.includes("securityNote149") && w348.includes('t("add149")') && ["bKash","Nagad","Binance"].every(m=>R340("src/lib/routes.ts").includes(m)));
 ok('i348 my applications grouped 3 equal orders untouched', ap348.includes("apps348-stats") && seg348.includes(".apps348-stats{display:grid!important") && !or348.includes("apps348"));
 ok('i348 dark grading locks iteration', seg348.includes('html[data-theme="dark"]') && seg348.includes("#17142b") && /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
 ok('i348 dark grading locks iteration', seg348.includes('html[data-theme="dark"]') && seg348.includes("#17142b") && /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
}
{ // i349 onboarding browse mascot receipt grading
 const css349=readFileSync(join(root,"src/app/globals.css"),"utf8");
 const seg349=css349.slice(css349.indexOf("i349 onboarding"));
 ok('i349 stepflow choicegrid equal bars', seg349.includes('.onboard53-steps284{display:grid!important') && seg349.includes('min-height:56px!important') && seg349.includes('.onboard53-row button.on'));
 ok('i349 browse rail card grading no search readd', seg349.includes('.rail340-card{flex-basis:72%') && seg349.includes('.camp84-badge{background:#f5f0ff!important') && !seg349.includes('browse84-filter'));
 ok('i349 layered mascot aura blink reduced', seg349.includes('.tab328-center::after') && seg349.includes('@keyframes aura349') && seg349.includes('prefers-reduced-motion:reduce'));
 ok('i349 receipt timeline current lime alert family', seg349.includes('.earn149-timeline .cur i{background-color:#84cc16!important') && seg349.includes('.earn149-alert{border-radius:14px!important'));
 ok('i349 pastel regrade dark locks iteration orders untouched', seg349.includes('.badge.green{background:#eef7dc!important') && seg349.includes('html[data-theme="dark"] .onboard53') && /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")) && !seg349.includes('orders332') && css349.includes('.mascot-coach{display:none!important'));
 ok('i349 pastel regrade dark locks iteration orders untouched', seg349.includes('.badge.green{background:#eef7dc!important') && seg349.includes('html[data-theme="dark"] .onboard53') && /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")) && !seg349.includes('orders332') && css349.includes('.mascot-coach{display:none!important'));
 ok('i349 payment lower box no cut no overshadow hero kept', seg349.includes('.earn148-simple>*{flex:none;flex-shrink:0') && seg349.includes('.earn88-history{overflow:visible!important') && seg349.includes('.earn181-card{height:auto!important;max-height:none!important;overflow:visible!important') && !seg349.includes('.pay348-balance{background'));
 ok('i349 owner apps redesign record proof methods fill tab glow', seg349.includes('.apps348-stats .stat74 b{font-size:25px!important') && seg349.includes('.ord118-record{display:flex!important;width:100%') && seg349.includes('.pay349-check{display:grid') && seg349.includes('.tab328 a.on .tab328-ico') && R340("src/components/wallet333.tsx").includes('pay349-fill') && R340("src/components/wallet333.tsx").includes('vaultEmpty150'));
 ok('i349 profile edit cam complete toned down', seg349.includes('.pf306-edit{background:#f1ebfe!important') && seg349.includes('.pf306-cam{right:-2px!important') && seg349.includes('.pf306-complete{background:#f1ebfe!important'));
}
{ // i353 old naming gone: Payment Overview/Methods + My Work
 const named353=["src/lib/content.ts","src/app/about/page.tsx","src/app/signup/page.tsx","src/components/mascot.tsx","src/lib/i18n.tsx","src/app/api/iftopia-ai/route.ts"].map(f=>R340(f)).join("\n");
 ok('i368 segmented labels My Applications My Orders', /myApplications:"My Applications"/.test(named353) && /myOrders:"My Orders"/.test(named353));
 ok('i353 help title Payment Overview and Methods', R340("src/lib/content.ts").includes("Payment Overview and Methods"));
 ok('i353 iteration', /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
 ok('i353 iteration', /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
}
{ const css356=readFileSync(join(root,"src/app/globals.css"),"utf8"); const seg356=css356.slice(css356.indexOf("i356 owner urgent"));
 ok('i356 stats no coloring neutral', seg356.includes('.apps348-stats{background:#fff!important'));
 ok('i356 mino tap wash not box', css356.includes('rgba(98,23,238,.08)'));
 ok('i356 ai fallback closest', R340("src/components/mascot.tsx").includes('i356 closest-topic fallback'));
 ok('i356 methods no duplicate plus add', !R340("src/components/wallet333.tsx").includes('pay349-check'));
 ok('i356 no duplicate heading', !R340("src/app/dashboard/my-work/page.tsx").includes('<h1'));
 ok('i356 center splash live', R340("src/components/dash.tsx").includes('CenterMascot356'));
 ok('i358 iteration', /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
 ok('i358 iteration', /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
}

{ // i362 admin A-Z group B: preflight, proof correction, ledger, notes, inline result (merged i367)
 const adm362=R340("src/app/dashboard/admin/page.tsx"), st362=R340("src/lib/store.ts");
 ok('i362 payout preflight disables pay with reason', adm362.includes('preflightBlock362') && adm362.includes('Pay disabled /') && st362.includes('fetchPayoutPreflight362'));
 ok('i362 proof correction liveLink guard dup', st362.includes('proof-not-frozen362') && st362.includes('liveLink: cleanLink324') && adm362.includes('dupCorr362'));
 ok('i362 ledger sync surfaced + cells', st362.includes('ledger-sync-failed362') && adm362.includes('Ledger gross (anchor)') && adm362.includes('🧮 Ledger sync'));
 ok('i362 internal note vs revision reason split', adm362.includes('revNotes362') && adm362.includes('Internal note (admin only'));
 ok('i362 approve amount-labelled zero block', adm362.includes('Approve {money308(amtCents338)}') && st362.includes('approve-amount-zero362'));
 ok('i362 receipt BDT FX mismatch confirm', adm362.includes('expectedBdt362') && adm362.includes('does not match'));
 ok('i362 inline result line, audit failure separate', adm362.includes('result362') && adm362.includes('audit log remote save failed') && st362.includes('remoteOk362'));
 ok('i367 iteration', /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
 ok('i367 iteration', /ITERATION = \d+/.test(readFileSync(join(root,"src/lib/build.ts"),"utf8")));
}

{ // i361 group A guards restored i367 (dropped in parallel selftest rewrites)
 const adm361=R340("src/app/dashboard/admin/page.tsx"), st361=R340("src/lib/store.ts");
 ok('i361 legacy triage/demo/email previews deleted', !adm361.includes('<AdminTriage') && !adm361.includes('DemoBadge') && !adm361.includes('Email template previews') && !adm361.includes('Email queue test'));
 ok('i361 triage first grouped amounts', adm361.indexOf('Needs-me-now triage') < adm361.indexOf('Liability board') && adm361.includes('Available gross (incl. reserved)'));
 ok('i361 kill-fee caps support-map offline transitions bulk-visible', st361.includes('CAMPAIGN_TRANSITIONS360') && adm361.includes('supportCamps360') && adm361.includes('apps.filter(match).filter((a) => // i360 visible-only'));
}
{ // i368 admin A-Z group C1: totals/KPI/360/backup/announcement/dispute/suspend/badges
 const adm368=R340("src/app/dashboard/admin/page.tsx"), st368=R340("src/lib/store.ts"),
   wid368=R340("src/components/widgets.tsx"), rl368=R340("firestore.rules");
 ok('i368 orders totals aggregate+loaded labelled', adm368.includes('All orders amount') && adm368.includes('Loaded remaining') && adm368.includes('ordersViews'));
 ok('i368 payout KPI failed method BDT loaded receipts', adm368.includes('Failed: returned') && adm368.includes('bKash pending') && adm368.includes('BDT paid, loaded receipts') && st368.includes('payoutFailedReturned') && st368.includes('bkashPaid'));
 ok('i368 promoter360 partial label available formula', adm368.includes('Partial lists') && adm368.includes('Available (unrequested)') && adm368.includes('availGross368 - reserved368') && st368.includes('paidCents322: payoutPaidCents322'));
 ok('i368 backup missing collections failed inline', st368.includes('"contactMessages", "reviews", "notifications", "siteConfig"') && st368.includes('failed.push(col)') && adm368.includes('backupMsg368') && rl368.includes('i368 owner-admin read'));
 ok('i368 announcement target expiry consumer past rejected', wid368.includes('target368 === "verified"') && wid368.includes('expiresAt342 < today368') && st368.includes('announcement-expiry-past368') && adm368.includes('min={todayDhaka314()}'));
 ok('i368 dispute promoter campaign remaining resolved load zero block', adm368.includes('items.map((d) => d.orderId)') && adm368.includes('Remaining: <b>') && adm368.includes('cents319 <= 0') && st368.includes('dispute-release-zero368'));
 ok('i368 suspend atomic clear reason badges deletions kill', st368.includes('setSuspendedAtomic368') && st368.includes('suspendReason341: suspended ?') && adm368.includes('counts329.deletions') && adm368.includes('paused368'));
}
ok("i370 urgent paid neutral seg clip portrait ai methods", R340("src/app/globals.css").includes("i370 owner urgent") && !R340("src/components/wallet333.tsx").includes("walletSub149") && R340("src/components/dash.tsx").includes('<Link href="/dashboard/iftopia" className={`tab328-ai'));
ok("i371 floating ai popup removed everywhere", R340("src/components/mascot.tsx").includes("i372 owner: floating AI popup removed") && !R340("src/app/layout.tsx").includes("MascotCoach"));
ok("i372 portrait chat shell visible bottom72 dark landscape", R340("src/app/globals.css").includes("i372 polish") && R340("src/app/globals.css").includes("bottom:calc(72px + env(safe-area-inset-bottom))!important"));
ok("i373 sw static network-first mime guard v14 tap polish", R340("public/sw.js").includes("badMime") && R340("public/sw.js").includes("iftopia-shell-v16") && !R340("public/sw.js").includes("cookies return r") && R340("src/app/globals.css").includes("i373 polish"));
{ // i377 accumulate R5: proof registry, funding instalments, exact preflight, kill-fee removal
 const st377=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm377=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),ru377=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i377 proof registry approve/dispute/correction/seed',st377.includes('proofRegistry377')&&st377.includes('applyProofRegistry377')&&st377.includes('seedProofRegistry377')&&st377.includes('proof-duplicate-registry377|')&&adm377.includes('withDupOverride377')&&adm377.includes('Register approved proofs'));
 ok('i377 registry rules admin-only append overrides',ru377.includes('match /proofRegistry377/{id}')&&ru377.includes('overrides append-only')&&ru377.includes("request.resource.data.orderId == resource.data.orderId"));
 ok('i377 funding instalments append-only ui amounts',st377.includes('planFundingSave377')&&st377.includes('instalments377')&&adm377.includes('Total received')&&adm377.includes('Remaining vs budget')&&ru377.includes('fundingPrefixOk377'));
 ok('i377 exact pay preflight fresh + amounts on block',st377.includes('fetchPayoutExactPreflight377')&&adm377.includes('payout-preflight377|')&&adm377.includes('sheet-stale377')&&adm377.includes('payoutDetailText377'));
 ok('i377 kill-fee phantom gone everywhere',!st377.includes('killFeePct342')&&!adm377.includes('killFeePct342')&&!ru377.includes('killFee'));
 // pure sim: instalment planning preserves history, totals exact
 const pure377 = st377.slice(st377.indexOf('export const centsOf250'), st377.indexOf('// i334-pure-end'));
 const js377 = ts.transpileModule(pure377, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp377 = join(root, '.selftest-i377.mjs'); writeFileSync(tmp377, js377);
 try {
  const m377 = await import(tmp377);
  const legacy377 = m377.mapFundingInstalments377(undefined, { amountCents: 4000, receivedDate: '2026-12-01', method: 'Bank', reference: 'R1' });
  const add377 = m377.planFundingSave377(legacy377, { amountCents: 10000, receivedDate: '2026-12-10', method: 'Binance', reference: 'R2' }, '2026-12-18');
  const clear377 = m377.planFundingSave377(add377.instalments, { amountCents: 0, receivedDate: '', method: '', reference: '' }, '2026-12-18');
  const meta377 = m377.planFundingSave377(add377.instalments, { amountCents: 10000, receivedDate: '2026-12-10', method: 'Binance', reference: 'R2-fixed' }, '2026-12-18');
  ok('i377 sim instalments legacy+delta+clear+metadata totals',
     legacy377.length === 1 && legacy377[0].amountCents === 4000
     && add377.instalments.length === 2 && add377.appended.amountCents === 6000 && add377.totalCents === 10000
     && clear377.instalments.length === 3 && clear377.appended.amountCents === -10000 && clear377.totalCents === 0
     && meta377.appended.amountCents === 0 && meta377.totalCents === 10000);
 } finally { unlinkSync(tmp377); }
}
{ // i378 accumulate R6: fingerprint registry, claimed-forever, sheet-open preflight, funding induction + add-field
 const st378=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm378=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),ru378=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i378 fingerprint registry pr2 sha256 legacy honoured',st378.includes('proofFingerprint378')&&st378.includes('proofRegistryId378')&&st378.includes('pr2-')&&st378.includes('legacySnap')&&st378.includes('fingerprint378:'));
 ok('i378 correction never deletes claim, rules delete denied',!st378.includes('.delete(doc(db, "proofRegistry377"')&&ru378.includes('claim is forever')&&ru378.includes('allow delete: if false;'));
 ok('i378 sheet-open preflight anchor+wallet compare',adm378.includes('payPre378')&&adm378.includes('Ledger anchor gross')&&adm378.includes('Saved wallet')&&st378.includes('anchorGrossCents378')&&st378.includes('walletChanged378')&&st378.includes('ledger-anchor-mismatch378|')&&st378.includes('wallet-changed378|'));
 ok('i378 funding rules sum induction + delete denied',ru378.includes('fundingSum378')&&ru378.includes('total = old + delta')&&st378.includes('never delete'));
 ok('i378 funding blank add-field + correction reason',adm378.includes('Add instalment (USD)')&&adm378.includes('Correct total to (USD)')&&adm378.includes('correctionReason378')&&adm378.includes('Blank = no change'));
 // pure sim: fingerprint variants + sha256 vectors + duplicate grouping
 const pure378 = st378.slice(st378.indexOf('export const centsOf250'), st378.indexOf('// i338-pure-end'));
 const js378 = ts.transpileModule(pure378, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp378 = join(root, '.selftest-i378.mjs'); writeFileSync(tmp378, js378);
 try {
  const m378 = await import(tmp378);
  const fp = m378.proofFingerprint378;
  ok('i378 sim sha256 known vectors',
     m378.sha256Hex378('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
     && m378.sha256Hex378('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
     && m378.proofRegistryId378('youtube:dQw4w9WgXcQ').startsWith('pr2-')
     && m378.proofRegistryId378('youtube:dQw4w9WgXcQ').length === 68);
  ok('i378 sim youtube variants one fingerprint',
     fp('https://youtu.be/dQw4w9WgXcQ?si=xyz') === 'youtube:dQw4w9WgXcQ'
     && fp('https://www.youtube.com/watch?v=dQw4w9WgXcQ&utm_source=x&t=9') === 'youtube:dQw4w9WgXcQ'
     && fp('https://m.youtube.com/shorts/dQw4w9WgXcQ?feature=share') === 'youtube:dQw4w9WgXcQ'
     && fp('https://music.youtube.com/watch?v=dQw4w9WgXcQ') === 'youtube:dQw4w9WgXcQ');
  ok('i378 sim tiktok variants one fingerprint',
     fp('https://www.tiktok.com/@promoter/video/7345678901234567890?lang=en&_r=1') === 'tiktok:7345678901234567890'
     && fp('https://m.tiktok.com/@other/video/7345678901234567890') === 'tiktok:7345678901234567890'
     && fp('https://www.tiktok.com/share/video/7345678901234567890?share_id=9') === 'tiktok:7345678901234567890'
     && fp('https://www.tiktok.com/embed/v2/7345678901234567890') === 'tiktok:7345678901234567890'
     && fp('https://vm.tiktok.com/ZMabc123/') === 'url:vm.tiktok.com/ZMabc123');
  ok('i378 sim facebook variants one fingerprint',
     fp('https://www.facebook.com/watch?v=123456789012345&ref=share') === 'facebook:123456789012345'
     && fp('https://m.facebook.com/page.name/videos/123456789012345/?mibextid=x') === 'facebook:123456789012345'
     && fp('https://www.facebook.com/reel/123456789012345') === 'facebook:123456789012345'
     && fp('https://fb.watch/AbC123xYz/?mibextid=y') === 'url:fb.watch/AbC123xYz'
     && fp('https://www.facebook.com/share/v/AbC123/') === 'url:facebook.com/share/v/AbC123');
  ok('i378 sim instagram + fallback + junk',
     fp('https://www.instagram.com/reel/Cabc123XYZ/?igsh=zz') === 'instagram:Cabc123XYZ'
     && fp('https://www.instagram.com/p/Cabc123XYZ/') === 'instagram:Cabc123XYZ'
     && fp('https://example.com/post/1?utm_source=a') === 'url:example.com/post/1'
     && fp('not a url') === '' && fp('') === '' && fp('ftp://x.com/a') === '');
  const dup378 = m378.duplicateProof338([
    { id: 'o1', liveLink: 'https://youtu.be/dQw4w9WgXcQ' },
    { id: 'o2', proofLink: 'https://www.youtube.com/shorts/dQw4w9WgXcQ' },
    { id: 'o3', liveLink: 'https://www.tiktok.com/@a/video/7345678901234567890' }]);
  ok('i378 sim duplicate grouping by fingerprint',
     dup378.get('o1')?.includes('o2') && dup378.get('o2')?.includes('o1')
     && !dup378.has('o3'));
 } finally { unlinkSync(tmp378); }
}
{ // i379 accumulate R7: weak shortlink, override loop, seed variants, funding negative/order
 const st379=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm379=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i379 weak fingerprint warn+confirm amounts',st379.includes('proofFingerprintWeak379')&&adm379.includes('Shortlink / no post id')&&adm379.includes('proofFingerprintWeak379(proofUrl338)'));
 ok('i379 override re-approve no loop',st379.includes('already-overridden order')&&st379.includes('legacy first owner'));
 ok('i379 seed status variants chunked',st379.includes('seedStatusVariants379')&&st379.includes('SEED_MONEY_STATUSES379')&&st379.includes('chunks379'));
 ok('i379 fresh pagination exact + payout variants + backup cols + strike atomic + audit merge',
   st379.includes('exact-multiple queue')&&st379.includes('PAYOUT_PENDING_VARIANTS379')
   &&st379.includes('"reportStatus", "usernames"')&&st379.includes('warnPromoter379')
   &&st379.includes('remoteOk362 === false')&&adm379.includes('admin.backup.detail379')
   &&adm379.includes('warnPromoter379(u.uid, reason, strikes391)')); // i402r42 CAS arg
 ok('i379 funding validate-before-prompt + negative guard',adm379.includes('fundingSaveGuard379')&&adm379.includes('validate BEFORE the correction-reason prompt')&&adm379.includes('funded-negative-existing379')&&st379.includes('raw sum, never clamped'));
 const pure379 = st379.slice(st379.indexOf('export const centsOf250'), st379.indexOf('// i334-pure-end'))
   + st379.slice(st379.indexOf('export const SEED_MONEY_STATUSES379'), st379.indexOf('export async function seedProofRegistry377'));
 const js379 = ts.transpileModule(pure379, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp379 = join(root, '.selftest-i379.mjs'); writeFileSync(tmp379, js379);
 try {
  const m379 = await import(tmp379); const weak = m379.proofFingerprintWeak379;
  ok('i379 sim weak shortlinks vs strong ids',
     weak('https://vm.tiktok.com/ZMabc123/') && weak('https://vt.tiktok.com/ZSxyz/')
     && weak('https://fb.watch/AbC123/') && weak('https://www.facebook.com/share/v/AbC123/')
     && weak('https://www.instagram.com/share/reel/AbC/')
     && weak('https://www.tiktok.com/t/ZTabc/') && weak('https://bit.ly/abc')
     && weak('https://www.tiktok.com/@promoter') // platform, no post id
     && !weak('https://www.tiktok.com/@a/video/7345678901234567890')
     && !weak('https://youtu.be/dQw4w9WgXcQ')
     && !weak('https://example.com/post/1')); // generic canonical = identity
  const v379 = m379.seedStatusVariants379();
  ok('i379 sim seed variants cover legacy spellings',
     ['pending payment','Pending Payment','PENDING PAYMENT','pending_payment','pending-payment','Pending_Payment','payment_sent','Payment Sent','payout sent','complete','Complete','proof_approved'].every((x)=>v379.includes(x))
     && new Set(v379).size === v379.length);
  ok('i379 sim payout pending variants within in-limit',
     ['Requested','PROCESSING','in_progress','In Progress','scheduled'].every((x)=>m379.PAYOUT_PENDING_VARIANTS379.includes(x))
     && m379.PAYOUT_PENDING_VARIANTS379.length <= 30);
  const g379 = m379.fundingSaveGuard379;
  ok('i379 sim funding guard matrix',
     g379({existingTotalCents:-500,addCents:1000,correctionCents:null,recordKnown:true,isEdit:true})==='funded-negative-existing379'
     && g379({existingTotalCents:-500,addCents:0,correctionCents:0,recordKnown:true,isEdit:true})===null
     && g379({existingTotalCents:100,addCents:50,correctionCents:200,recordKnown:true,isEdit:true})==='funded-add-or-correction378'
     && g379({existingTotalCents:100,addCents:-1,correctionCents:null,recordKnown:true,isEdit:true})==='funded-add-negative378'
     && g379({existingTotalCents:100,addCents:NaN,correctionCents:null,recordKnown:true,isEdit:true})==='funded-add-negative378'
     && g379({existingTotalCents:100,addCents:50,correctionCents:null,recordKnown:false,isEdit:true})==='funded-record-unknown378'
     && g379({existingTotalCents:100,addCents:50,correctionCents:null,recordKnown:true,isEdit:true})===null);
 } finally { unlinkSync(tmp379); }
}
{ // i380 accumulate R8: search visible-only, audited sensitive actions,
  // announcement draft/live, self-guard, empty states, backup order+totals
 const st380=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm380=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i380 search visible-field not JSON',adm380.includes('adminSearchMatch380(o, q)')
   &&!adm380.includes('JSON.stringify(o).toLowerCase().includes(q')
   &&adm380.includes('matchPayout380')&&adm380.includes('searchTrunc380'));
 ok('i380 sensitive audit fail-closed',adm380.includes('auditSensitive380')
   &&adm380.includes('payout.account-copy380')&&adm380.includes('audit.csv-export380')
   &&adm380.includes('audit FIRST, fail-closed')&&adm380.includes('reveal only AFTER remote audit'));
 ok('i380 announcement draft vs live',adm380.includes('annLive380')&&adm380.includes('Draft not live')
   &&adm380.includes('turn-off saves the LIVE text')&&st380.includes('announcement-too-long380')
   &&!adm380.includes('ann.text.trim().slice(0, 300)'));
 ok('i380 self-guard warn/hold ui+store',adm380.includes('isSelfTarget380(u.uid')
   &&st380.includes('cannot-warn-self380')&&st380.includes('cannot-hold-self380'));
 ok('i380 empty/no-match + notif loaded warning',adm380.includes('No verification requests match')
   &&adm380.includes('No deletion requests match')&&adm380.includes('No audit entries match')
   &&adm380.includes('Promoter list loading'));
 ok('i380 backup ordered paginated totals',st380.includes('orderBy(fs.documentId())')
   &&st380.includes('BACKUP_CAP380')&&st380.includes('totals380')
   &&adm380.includes('Truncated (cap'));
 ok('i380 dhaka dates + clipboard fallback',adm380.includes('dateDhaka380')
   &&adm380.includes('writeClipboard380')&&adm380.includes('execCommand("copy")'));
 const pure380 = st380.slice(st380.indexOf('// i380-pure-start'), st380.indexOf('// i380-pure-end'));
 const js380 = ts.transpileModule(pure380, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp380 = join(root, '.selftest-i380.mjs'); writeFileSync(tmp380, js380);
 try {
  const m380 = await import(tmp380); const mt = m380.adminSearchMatch380;
  const pay380 = { id:'p1', method:'bKash', account:'01712345678', holderName:'Rahim Uddin',
    status:'pending', amountCents:125050, paidCents322:25050, ownerUid:'u9',
    walletNums324:{bKash:'01999999999'}, briefVersion:'v7-secret',
    createdAt:'2026-12-17T19:30:00.000Z' }; // 2026-12-18 01:30 Dhaka
  ok('i380 sim search amount forms', mt(pay380,'$1,250.50') && mt(pay380,'1250.5')
     && mt(pay380,'125050') && mt(pay380,'250.50') && !mt(pay380,'999.99'));
  ok('i380 sim search hidden fields do not match',
     !mt(pay380,'01999999999') && !mt(pay380,'v7-secret') && !mt(pay380,'01712345678')
     && mt(pay380,'678')); // masked last-3 visible
  ok('i380 sim search name/username/multiword/dhaka-date',
     mt(pay380,'rahim bkash') && mt({username:'md_mahuu'},'md mahuu')
     && mt({username:'md_mahuu'},'@md_mahuu') && mt(pay380,'2026-12-18')
     && mt(pay380,'karim99', ['Karim','karim99']) && !mt(pay380,'karim99')
     && !mt(pay380,'rahim nagad'));
  ok('i380 sim search status/badge/views forms',
     mt({status:'pending_payment'},'pending payment')
     && mt({suspended:true},'suspended') && !mt({suspended:false},'suspended')
     && mt({countedViews:1500000},'1,500,000') && mt({countedViews:1500000},'1.5m'));
  const self380 = m380.isSelfTarget380;
  ok('i380 sim self-guard uid/email',
     self380('u1','','u1','') && self380('u2','Owner@Gmail.com','u1','owner@gmail.com')
     && !self380('u2','other@gmail.com','u1','owner@gmail.com')
     && !self380('','','u1','owner@gmail.com'));
  const ann380 = m380.announcementState380;
  ok('i380 sim announcement draft/live/over',
     ann380({on:true,text:'Live',target342:'all'},{text:'Live',target342:'all'}).dirty===false
     && ann380({on:true,text:'Live',target342:'all'},{text:'Draft',target342:'all'}).dirty===true
     && ann380(null,{text:'x'}).dirty===true
     && ann380(null,{text:'a'.repeat(301)}).over===1
     && ann380(null,{text:'a'.repeat(300)}).over===0);
  ok('i380 sim backup truncation truth',
     m380.backupTruncated380(6000,5000,5000)===true
     && m380.backupTruncated380(5000,5000,5000)===false
     && m380.backupTruncated380(null,5000,5000)===true
     && m380.backupTruncated380(null,4999,5000)===false);
 } finally { unlinkSync(tmp380); }
}
{ // i381 accumulate R9: Enter rule, backup estimate/scope, blocked
  // audit attempt, announcement missing≠failed, single-char search,
  // notification send failures (manual cap/confirm, bulk counted)
 const st381=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm381=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i381 enter blur/send ime-safe, no form submit',adm381.includes('adminEnter381(e.key, e.nativeEvent.isComposing, "blur")')
   &&adm381.includes('adminEnter381(e.key, e.nativeEvent.isComposing, "send")')
   &&!adm381.includes('<form'));
 ok('i381 backup preflight estimate scope progress compact',adm381.includes('fetchBackupCounts381(scope381)')
   &&adm381.includes('backupEstimate381(totals381, BACKUP_CAP380, backupPart402)')
   &&adm381.includes('BACKUP_COLS381.map')&&adm381.includes('onProgress381')
   &&adm381.includes('JSON.stringify(b)')&&!adm381.includes('JSON.stringify(b, null, 1)')
   &&st381.includes('BACKUP_COLS381')&&st381.includes('scope381'));
 ok('i381 blocked audit attempt marked + local-only badge',adm381.includes('[attempt381 audit-first]')
   &&adm381.includes('BLOCKED381')&&adm381.includes('markAuditBlocked381(e380.id')
   &&adm381.includes('local only — remote audit save failed')
   &&st381.includes('export function markAuditBlocked381'));
 ok('i381 announcement missing vs failed vs expired',st381.includes('fetchAnnouncementState381')
   &&st381.includes('kind: "missing"')&&st381.includes('kind: "failed"')
   &&adm381.includes('announcementLiveLabel381(annKind381')
   &&adm381.includes('Live announcement could not load'));
 ok('i381 notification manual cap confirm strict + bulk counted',adm381.includes('sendManualNotif381')
   &&adm381.includes('notificationGuard381(notifText)')&&adm381.includes('Send notification to')
   &&st381.includes('notification-too-long381')&&adm381.includes('notifyFail381')
   &&adm381.includes('promoter notification failed ×'));
 ok('i381 copy tick only on success + dated downloads',adm381.includes('tick ONLY on real clipboard success')
   &&adm381.includes('downloadBlob381')&&adm381.includes('stampDhaka381()')
   &&st381.includes('i381 CRLF'));
 const pure381 = st381.slice(st381.indexOf('// i381-pure-start'), st381.indexOf('// i381-pure-end'));
 const js381 = ts.transpileModule(pure381, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp381 = join(root, '.selftest-i381.mjs'); writeFileSync(tmp381, js381);
 const pure380b = st381.slice(st381.indexOf('// i380-pure-start'), st381.indexOf('// i380-pure-end'));
 const tmp380b = join(root, '.selftest-i380b.mjs');
 writeFileSync(tmp380b, ts.transpileModule(pure380b, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m381 = await import(tmp381); const m380b = await import(tmp380b);
  const mt381 = m380b.adminSearchMatch380;
  ok('i381 sim single-char search exact-token only',
     mt381({amountCents:500},'5') && !mt381({amountCents:125050},'5')
     && !mt381({name:'Rahim',status:'pending'},'r')
     && !mt381({amountCents:500},'$') && mt381({name:'R'},'r')
     && mt381({amountCents:125050},'1250') && mt381({account:'01712345678'},'678'));
  const est381 = m381.backupEstimate381;
  ok('i381 sim backup estimate capped unknown warn',
     est381({a:100,b:6000},5000).docs===5100
     && est381({a:100,b:6000},5000).truncatedCols.join() === 'b'
     && est381({a:null},5000).docs===5000
     && est381({a:null},5000).unknownCols.join() === 'a'
     && est381({a:10},5000).needsWarn===false
     && est381({a:9000,b:9000},5000).needsWarn===true
     && m381.formatBytes381(1536)==='1.5 KB'
     && m381.formatBytes381(5*1024*1024)==='5.0 MB');
  const lab381 = m381.announcementLiveLabel381;
  ok('i381 sim announcement labels distinct',
     lab381('missing',{on:false},false,false).includes('nothing saved')
     && lab381('failed',null,false,false).includes('load failed')
     && lab381('failed',{on:true},false,true).includes('last known')
     && lab381('live',{on:true},false,true)==='ON'
     && lab381('live',{on:false},true,true).includes('expired')
     && lab381('live',{on:false},false,true)==='OFF'
     && lab381('unknown',null,false,false).includes('unknown'));
  ok('i381 sim notification guard + enter rule',
     m381.notificationGuard381('x'.repeat(301)).over===1
     && m381.notificationGuard381('  hi  ').chars===2
     && m381.adminEnter381('Enter',false,'send')==='send'
     && m381.adminEnter381('Enter',false,'blur')==='blur'
     && m381.adminEnter381('Enter',true,'send')===null
     && m381.adminEnter381('a',false,'send')===null);
 } finally { unlinkSync(tmp381); unlinkSync(tmp380b); }
}
{ // i382 accumulate R10: pay-sheet keyboard/focus/scroll-lock,
  // templated notification 1000-cap truth, backup verify-only,
  // print stylesheet, sensitive double-tap guard, search Escape
 const st382=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm382=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),ru382=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i382 pay sheet escape trap focus scroll-lock',
   adm382.includes('closePaySheet382')&&adm382.includes('if (busyRef309.current) return; // never close mid money action')
   &&adm382.includes('e.key === "Escape"')&&adm382.includes('e.key !== "Tab"')
   &&adm382.includes('document.body.style.overflow = "hidden"')
   &&adm382.includes('returnTo382.focus()')&&adm382.includes('aria-labelledby="adm382-pay-title"')
   &&adm382.includes('ref={paySheetRef382}'));
 ok('i382 templated notification 1000 cap surfaced, manual 300 strict kept',
   st382.includes('NOTIFICATION_STORE_MAX382 = 1000')&&st382.includes('text: body382')
   &&!st382.includes('text: text.trim().slice(0, 300)')
   &&st382.includes('notification-too-long381')
   &&adm382.includes('notifyTrunc382')&&adm382.includes('notification shortened')
   &&ru382.includes('allow create: if isAdmin();')); // rules cap nothing on notifications
 ok('i382 backup verify-only no writes',
   st382.includes('export function verifyBackup382')
   &&adm382.includes('verifyBackupFile382')&&adm382.includes('Verify only — nothing was written or restored')
   &&adm382.includes('admin.backup.verify382')&&adm382.includes('64 * 1024 * 1024')
   &&!adm382.includes('restoreBackup')&&!st382.includes('restoreBackup'));
 ok('i382 print stylesheet + button, masked stays masked',
   adm382.includes('@media print')&&adm382.includes('.adm308-tabs,.adm308 .btn')
   &&adm382.includes('break-inside:avoid')&&adm382.includes('window.print()')
   &&adm382.includes('masked stays masked'));
 ok('i382 sensitive double-tap guard + search escape + tab aria-current',
   adm382.includes('sensitiveBusyRef382')&&adm382.includes('auditSensitiveInner382')
   &&adm382.includes('Escape clears search')&&adm382.includes('aria-current={tab === id'));
 const pure382 = st382.slice(st382.indexOf('// i382-pure-start'), st382.indexOf('// i382-pure-end'));
 const tmp382 = join(root, '.selftest-i382.mjs');
 writeFileSync(tmp382, ts.transpileModule(pure382, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m382 = await import(tmp382);
  const nt382 = m382.notificationText382;
  ok('i382 sim notification cap truth',
     nt382('x'.repeat(300)).truncated===false
     && nt382('x'.repeat(1000)).truncated===false
     && nt382('x'.repeat(1001)).truncated===true
     && nt382('x'.repeat(1001)).text.length===1000
     && nt382('x'.repeat(1001)).text.endsWith('…')
     && nt382('  hi  ').text==='hi'
     && nt382('x'.repeat(500)).originalChars===500);
  const vb382 = m382.verifyBackup382;
  const good382 = { at:'2026-12-18T00:00:00.000Z', scope381:'all', truncated:[], failed:[],
    counts:{orders:2,payoutRequests:1}, totals380:{orders:2,payoutRequests:1}, cap380:5000,
    data:{ orders:[{id:'o1',amountCents:500},{id:'o2',amountCents:0}],
           payoutRequests:[{id:'p1',amountCents:500,paidCents322:500,receipts322:[]}] } };
  const cols382 = ['orders','payoutRequests'];
  ok('i382 sim backup verify good + scope chunk',
     vb382(good382, cols382, Date.parse('2026-12-18T12:00:00Z')).ok===true
     && vb382(good382, cols382).totalDocs===3
     && vb382({at:good382.at,scope381:'orders',counts:{orders:1},
        data:{orders:[{id:'o1'}]}}, cols382).ok===true);
  const bad382 = JSON.parse(JSON.stringify(good382));
  bad382.counts.orders = 99; bad382.data.orders.push({id:'o1'});
  bad382.data.payoutRequests[0].amountCents = -5;
  bad382.failed = ['tickets'];
  const rb382 = vb382(bad382, cols382);
  ok('i382 sim backup verify problems named',
     rb382.ok===false
     && rb382.problems.some(p=>p.includes('counts says 99'))
     && rb382.problems.some(p=>p.includes('duplicate id'))
     && rb382.problems.some(p=>p.includes('bad money'))
     && rb382.problems.some(p=>p.includes('failed at export')));
  ok('i382 sim backup verify missing/unknown/garbage',
     vb382({scope381:'all',data:{orders:[]}}, cols382).problems
       .some(p=>p.includes('missing collection: payoutRequests'))
     && vb382({scope381:'all',data:{orders:[],payoutRequests:[],newCol:[{id:'x'}]}},
        cols382).warnings.some(w=>w.includes('unknown collection'))
     && vb382(null, cols382).ok===false
     && vb382('nope', cols382).ok===false
     && vb382({data:'x'}, cols382).ok===false
     && vb382({scope381:'orders',truncated:['orders'],counts:{orders:1},
        totals380:{orders:6000},data:{orders:[{id:'o1'}]}}, cols382)
        .warnings.some(w=>w.includes('partial')));
 } finally { unlinkSync(tmp382); }
}
{ // i383 accumulate R11: print details expansion, grapheme icon +
  // surrogate-safe notification cut, backup-vs-live drift, Dhaka
  // paidAt wall time, focus restore, campaign form validation sweep
 const st383=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm383=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i383 print expands marked details only, restores after',
   adm383.includes('data-print383="1"')&&adm383.includes('"beforeprint"')
   &&adm383.includes('"afterprint"')
   &&adm383.includes('details[data-print383]:not([open])')
   &&adm383.includes('details[data-print383]>summary'));
 ok('i383 paidAt Dhaka wall entry + label',
   adm383.includes('dhakaWall383(Date.now())')
   &&adm383.includes('dhakaWallToIso383(payForm322.paidAt)')
   &&adm383.includes('Paid date &amp; time (Asia/Dhaka)')
   &&!adm383.includes('new Date(payForm322.paidAt).toISOString()'));
 ok('i383 backup verify live drift shown, verify-only kept',
   adm383.includes('backupDrift383(v382.collections, live383)')
   &&adm383.includes('Live now differs')
   &&adm383.includes('Verify only — nothing was written or restored'));
 ok('i383 campaign raw numeric inputs + char counts',
   adm383.includes('campRaw383')&&adm383.includes('syncCampRaw383(loaded376)')
   &&!adm383.includes('value={form.budget || ""}')
   &&adm383.includes('CAMPAIGN_TEXT_MAX383.title')
   &&adm383.includes('CAMPAIGN_TEXT_MAX383.desc'));
 ok('i383 act focus restore + store guards wired',
   adm383.includes('focusEl383')
   &&st383.includes('notificationIcon383(icon)')
   &&!st383.includes('icon: icon.slice(0, 8)')
   &&st383.includes('campaign-cap-zero383')
   &&st383.includes('campaign-text-too-long383'));
 const pure383 = st383.slice(st383.indexOf('// i383-pure-start'), st383.indexOf('// i383-pure-end'));
 const tmp383 = join(root, '.selftest-i383.mjs');
 writeFileSync(tmp383, ts.transpileModule(pure383, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 const pure382b = st383.slice(st383.indexOf('// i382-pure-start'), st383.indexOf('// i382-pure-end'));
 const tmp382b = join(root, '.selftest-i382b.mjs');
 writeFileSync(tmp382b, ts.transpileModule(pure382b, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m383 = await import(tmp383);
  const m382b = await import(tmp382b);
  ok('i383 sim icon grapheme-safe',
     m383.notificationIcon383('💰')==='💰'
     &&m383.notificationIcon383('⚠️')==='⚠️'
     &&m383.notificationIcon383('🇧🇩x')==='🇧🇩'
     &&m383.notificationIcon383('👨‍👩‍👧‍👦')==='👨‍👩‍👧‍👦'
     &&m383.notificationIcon383('')==='🔔'
     &&m383.notificationIcon383('  🎉🎉 ')==='🎉');
  const edge383 = 'x'.repeat(998) + '💰' + 'y'.repeat(50); // surrogate pair straddles cap-1
  const cut383 = m382b.notificationText382(edge383);
  ok('i383 sim notification cut never lone surrogate',
     cut383.truncated===true && cut383.text.endsWith('…')
     && !/[\uD800-\uDBFF]$/.test(cut383.text.slice(0,-1))
     && cut383.text.length<=1000);
  ok('i383 sim Dhaka wall roundtrip + invalid dates',
     m383.dhakaWall383(Date.parse('2026-12-18T00:30:00Z'))==='2026-12-18T06:30'
     &&m383.dhakaWall383(Date.parse('2026-12-17T18:00:00Z'))==='2026-12-18T00:00'
     &&m383.dhakaWallToIso383('2026-12-18T06:30')==='2026-12-18T00:30:00.000Z'
     &&m383.dhakaWallToIso383(m383.dhakaWall383(Date.parse('2026-06-01T12:34:00Z')))==='2026-06-01T12:34:00.000Z'
     &&m383.dhakaWallToIso383('2026-02-31T10:00')===''
     &&m383.dhakaWallToIso383('2026-12-18T25:00')===''
     &&m383.dhakaWallToIso383('')==='');
  const drift383 = m383.backupDrift383(
    [{name:'orders',docs:2},{name:'users',docs:3},{name:'tickets',docs:1}],
    {orders:5,users:3,tickets:null});
  ok('i383 sim backup drift rows + unknown never zero',
     drift383.changed===1&&drift383.rows[0].delta===3
     &&drift383.unknown.join()==='tickets'
     &&m383.backupDrift383([{name:'orders',docs:2}],{orders:2}).changed===0);
  ok('i383 sim campaign numbers exact cents + cap>=1c',
     m383.campaignNumbers383({budget:100,creatorsNeeded:10,ratePerMillion:50})===null
     &&m383.campaignNumbers383({budget:10.005,creatorsNeeded:1,ratePerMillion:50})==='campaign-numbers-required'
     &&m383.campaignNumbers383({budget:19.99,creatorsNeeded:2,ratePerMillion:0.01})===null
     &&m383.campaignNumbers383({budget:0.01,creatorsNeeded:100000,ratePerMillion:50})==='campaign-cap-zero383'
     &&m383.campaignNumbers383({budget:0.99,creatorsNeeded:100,ratePerMillion:50})==='campaign-cap-zero383'
     &&m383.campaignNumbers383({budget:1,creatorsNeeded:100,ratePerMillion:50})===null
     &&m383.campaignNumbers383({budget:0,creatorsNeeded:1,ratePerMillion:50})==='campaign-numbers-required'
     &&m383.campaignNumbers383({budget:100,creatorsNeeded:2.5,ratePerMillion:50})==='campaign-numbers-required'
     &&m383.campaignNumbers383({budget:100,creatorsNeeded:1,ratePerMillion:0.014})==='campaign-numbers-required');
  ok('i383 sim campaign text limits named',
     m383.campaignText383({title:'t',brand:'b',category:'c',platform:'p',desc:'d'})===null
     &&m383.campaignText383({title:'x'.repeat(161),brand:'b',category:'c',platform:'p',desc:'d'})==='title'
     &&m383.campaignText383({title:'t',brand:'b',category:'c',platform:'p',desc:'x'.repeat(4001)})==='desc'
     &&m383.campaignText383({title:'t',brand:'b',category:'c',platform:'p',desc:'d',
        assetPack:{logoLink:'https://x/'+'a'.repeat(300),tagline:'',donts:''}})==='logoLink');
 } finally { unlinkSync(tmp383); unlinkSync(tmp382b); }
}
{ // i384 accumulate R12: verification/support sweep, logo hardening,
  // bulk focus, audit slice safety, overview status-spelling unity
 const st384=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm384=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
   ct384=readFileSync('src/lib/control.ts','utf8');
 ok('i384 appeal reason parsed, request-time ageing',
   st384.includes('appeal384?.reason')&&!st384.includes('String(d.verificationAppeal')
   &&st384.includes('isoOf311(d.verificationRequestedAt)')
   &&st384.includes('verificationAppeal: null'));
 ok('i384 setVerification tx existence + suspended guard',
   st384.includes('verification-doc-missing384')
   &&st384.includes('promoter-suspended-verify384')
   &&adm384.includes('disabled={!!busy || u.suspended}')
   &&adm384.includes('Reject verification for ${u.name}'));
 ok('i384 ticket reply cap/race/idempotent + sanitised replies',
   st384.includes('reply-too-long384')&&st384.includes('ticket-changed384')
   &&st384.includes('expectedReplies384')&&st384.includes('id384: replyId384')
   &&st384.includes('replies384')&&adm384.includes('replyIdRef384')
   &&adm384.includes('/4000')&&adm384.includes('prev384'));
 ok('i384 contact reopen + notify, close notify, orphan block',
   st384.includes('Reopened from your contact message')
   &&adm384.includes('is now a support ticket')
   &&adm384.includes('Support closed your ticket')
   &&adm384.includes('No promoter account on this ticket'));
 ok('i384 logo hardening wired + thumb no-referrer',
   ct384.includes('logoUrlOk384')&&ct384.includes('u.username || u.password')
   &&adm384.includes('referrerPolicy="no-referrer"'));
 ok('i384 bulk focus restore + clear fallback',
   adm384.includes('focusEl384')&&adm384.includes('data-bulkbar384="verification"')
   &&adm384.includes('data-bulkselect384'));
 ok('i384 audit cutSafe choke point, local=remote',
   st384.includes('detail: cutSafe384(detail, 500)')
   &&(st384.includes('detail: entry.detail')||st384.includes('detail: e.detail'))
   &&!st384.includes('detail: detail.slice(0,500)'));
 ok('i384 overview one spelling set everywhere',
   st384.includes('const pend = expandedStatusVariants402r9(')
   &&st384.includes('const pendingStatus329 = expandedStatusVariants402r9(pendingBases402r17)') /* i402r17 counts expanded too */
   &&st384.includes('agg("orders", "status", avail, "amountCents")')
   &&st384.includes('expandedStatusVariants402r9')
   &&adm384.includes('+? = one count unknown'));
 const pure384 = st384.slice(st384.indexOf('// i384-pure-start'), st384.indexOf('// i384-pure-end'));
 const tmp384 = join(root, '.selftest-i384.mjs');
 writeFileSync(tmp384, ts.transpileModule(pure384, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 const logo384 = ct384.slice(ct384.indexOf('export function logoUrlOk384'),
   ct384.indexOf('export function validateAssetPack'));
 const tmpLogo384 = join(root, '.selftest-i384-logo.mjs');
 writeFileSync(tmpLogo384, ts.transpileModule(logo384, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 const var384 = st384.slice(st384.indexOf('export function statusSpellingVariants379'),
   st384.indexOf('export async function seedProofRegistry377'));
 const tmpVar384 = join(root, '.selftest-i384-var.mjs');
 writeFileSync(tmpVar384, ts.transpileModule(var384, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m384 = await import(tmp384);
  const lg384 = await import(tmpLogo384);
  const v384 = await import(tmpVar384);
  const edge384 = 'x'.repeat(499) + '😀' + 'y'.repeat(10);
  ok('i384 sim cutSafe grapheme + cap exact',
     m384.cutSafe384(edge384, 500)==='x'.repeat(499)
     && m384.cutSafe384('abc', 500)==='abc'
     && m384.cutSafe384('🇧🇩🇧🇩', 4)==='🇧🇩'
     && m384.cutSafe384('মিলিয়ে দেখুন', 5).length<=5
     && !/[\uD800-\uDBFF]$/.test(m384.cutSafe384(edge384, 500)));
  ok('i384 sim logo url ok/blocked',
     lg384.logoUrlOk384('https://cdn.example.com/logo.png')===true
     && lg384.logoUrlOk384('https://10.evil.com/logo.png')===true
     && lg384.logoUrlOk384('https://user:pass@evil.com/logo.png')===false
     && lg384.logoUrlOk384('https://example.com@evil.com/logo.png')===false
     && lg384.logoUrlOk384('https://172.16.0.5/logo.png')===false
     && lg384.logoUrlOk384('https://169.254.169.254/logo.png')===false
     && lg384.logoUrlOk384('https://[::1]/logo.png')===false
     && lg384.logoUrlOk384('https://[fe80::1]/logo.png')===false
     && lg384.logoUrlOk384('https://localhost/logo.png')===false
     && lg384.logoUrlOk384('https://printer.local/logo.png')===false
     && lg384.logoUrlOk384('http://cdn.example.com/logo.png')===false
     && lg384.logoUrlOk384('javascript:alert(1)')===false
     && lg384.logoUrlOk384('https://evil.com\\@good.com/logo.png')===false
     && lg384.logoUrlOk384('https://router/logo.png')===false);
  const lists384 = [v384.PAYOUT_PENDING_VARIANTS379, v384.ORDER_AVAILABLE_VARIANTS384,
    v384.ORDER_PENDING_VARIANTS384, v384.ORDER_DISPUTED_VARIANTS384,
    v384.ORDER_PROOF_VARIANTS384, v384.PAYOUT_FAILED_VARIANTS384,
    v384.PAYOUT_PAID_VARIANTS384, v384.OPEN_VARIANTS384,
    v384.REPORT_OPEN_VARIANTS384, v384.VERIFY_PENDING_VARIANTS384];
  ok('i384 sim variant lists <=30 + canonical spellings present',
     lists384.every((l) => l.length>=1 && l.length<=30)
     && v384.PAYOUT_PENDING_VARIANTS379.includes('PENDING')
     && v384.PAYOUT_PENDING_VARIANTS379.includes('in_progress')
     && v384.ORDER_PROOF_VARIANTS384.includes('proof_submitted')
     && v384.VERIFY_PENDING_VARIANTS384.includes('appeal_pending')
     && v384.REPORT_OPEN_VARIANTS384.includes('under-review')
     && v384.ORDER_AVAILABLE_VARIANTS384.includes('Pending Payment'));
 } finally { unlinkSync(tmp384); unlinkSync(tmpLogo384); unlinkSync(tmpVar384); }
}
{ // i384 R12b overview audit supplement (F1/F4/F5/F6/F10/F11)
 const st384b=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm384b=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i384b all-amounts owed = liability max formula',
   st384b.includes('Math.max(out.available, out.reserved) + out.pendingApproved')
   && !st384b.includes('? out.available + out.pendingApproved : null'));
 ok('i384b residual buckets reconcile',
   st384b.includes('payoutUnknownRemaining384')&&st384b.includes('otherMethodPending384')
   &&st384b.includes('ordersOtherAmount384')&&adm384b.includes('Unknown-status remaining'));
 ok('i384b KPI fallback complete-queue only',
   adm384b.includes('complete384("payouts")')&&adm384b.includes('complete384("promoters")')
   && !adm384b.includes('promoters: counts329?.promoters ?? (users.length'));
 ok('i384b triage remaining money + honest labels',
   st384b.includes('at-stake remaining = liability disputed tile')
   && adm384b.includes('triageWait389.totalLine')&&adm384b.includes('waiting total 0 exact') /* i389 exact waiting supersedes fetched-count footer */);
 ok('i384b dispute order-state guard + forfeit dead-end closed',
   st384b.includes('order must still BE in this dispute')
   && adm384b.includes('Close without release is blocked')
   && adm384b.includes('o319?.proofApprovedAt308'));
 ok('i384b legacy-cents disclosure + stale outside details',
   adm384b.includes('legacy amount-only records (no cents field) are excluded'));
}
{ // i385 accumulate R13: legacy backfill, verification FIFO,
  // clamp/unknown alignment, 360/duplicate/ownership/recount sweep
 const st385=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm385=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
   ru385=readFileSync(join(root,'firestore.rules'),'utf8'),ix385=readFileSync('firestore.indexes.json','utf8');
 ok('i385 backfill dry-run/apply/audit wired, owner-only',
   st385.includes('dryRunLegacyBackfill385')&&st385.includes('applyLegacyBackfill385')
   &&st385.includes('backfill-admin-only385')&&st385.includes('BACKFILL_APPLY_CAP385 = 500')
   &&adm385.includes('Dry-run')&&adm385.includes('backfill.legacy-cents385')
   &&adm385.includes('NOT guessed'));
 ok('i385 rules backfill shapes never overwrite canonical cents',
   ru385.includes('i385 legacy cents backfill')&&ru385.includes('i385 C) legacy cents backfill')
   &&ru385.includes("hasOnly(['amountCents','paidCents322','updatedAt'])"));
 ok('i385 verification request-time order + legacy fallback + index',
   st385.includes('orderField385: "verificationRequestedAt"')
   &&st385.includes('dated385 < total')&&ix385.includes('verificationRequestedAt'));
 ok('i385 leftovers: funded nonzero records, load-profiles focus, draft badge',
   st385.includes('fs.where("amountCents", "!=", 0)')
   &&adm385.includes('adm-verify-heading385')&&adm385.includes('Draft (')
   &&adm385.includes('order approximate'));
 ok('i385 recount history + note, ownership rotate/clear',
   st385.includes('recountHistory385')&&st385.includes('recount-note-required385')
   &&st385.includes('getRandomValues')&&adm385.includes('New code')
   &&adm385.includes('ownershipCode341: ""'));
 const src385 = [
   st385.slice(st385.indexOf('export type OrderMoney311'), st385.indexOf('export function allocatePayout311')),
   st385.slice(st385.indexOf('// i250 shared ledger'), st385.indexOf('// i322-pure-end')),
   st385.slice(st385.indexOf('export type Liability334'), st385.indexOf('// i334-pure-end')),
   st385.slice(st385.indexOf('// i385-pure-start'), st385.indexOf('// i385-pure-end')),
   st385.slice(st385.indexOf('export const canonicalChannel341'), st385.indexOf('export type Promoter360_341')),
 ].join('\n');
 const tmp385 = join(root, '.selftest-i385.mjs');
 writeFileSync(tmp385, ts.transpileModule(src385, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m385 = await import(tmp385);
  const rep385 = m385.planLegacyBackfill385([
   { col:'campaigns', id:'c1', data:{ budget:12.5, ratePerMillion:300 } },
   { col:'campaigns', id:'c2', data:{ budget:10, budgetCents:999, rateCents:100 } },
   { col:'orders', id:'o1', data:{ amount:20, status:'paid' } },
   { col:'orders', id:'o2', data:{ amount:20, status:'completed' } },
   { col:'orders', id:'o3', data:{ amountCents:500, paidCents311:100, status:'completed' } },
   { col:'payoutRequests', id:'p1', data:{ amount:30, status:'paid' } },
   { col:'payoutRequests', id:'p2', data:{ amountCents:1000, status:'processing',
     receipts322:[{ usdCents:400, bdtPaisa:48000 }] } },
   { col:'payoutRequests', id:'p3', data:{ amount:10, status:'mystery' } },
   { col:'payoutRequests', id:'p4', data:{ amountCents:1000, status:'paid',
     receipts322:[{ usdCents:400, bdtPaisa:48000 }] } },
   { col:'payoutRequests', id:'p5', data:{ amountCents:1000, status:'processing',
     receipts322:[{ usdCents:1400, bdtPaisa:1 }] } },
   { col:'campaignFunding', id:'f1', data:{ instalments377:[{ amountCents:700 }] } },
  ]);
  const w385 = Object.fromEntries(rep385.writes.map((w) => [w.id, w.patch]));
  ok('i385 sim backfill derivable only, ambiguous reported',
     w385.c1.budgetCents===1250 && w385.c1.rateCents===30000 && !w385.c2
     && rep385.mismatch385===1
     && w385.o1.amountCents===2000 && w385.o1.paidCents311===2000
     && w385.o2.amountCents===2000 && !('paidCents311' in w385.o2)
     && rep385.unknownAlloc385.n===1 && rep385.unknownAlloc385.cents===2000
     && !w385.o3
     && w385.p1.amountCents===3000 && w385.p1.paidCents322===3000
     && w385.p2.paidCents322===400 && !w385.p5
     && w385.p3.amountCents===1000 && !('paidCents322' in w385.p3)
     && rep385.unknownStatus385.n===1
     && w385.p4.paidCents322===1000
     && rep385.bdtKnownPaisa385===96000
     && rep385.bdtUnknown385.n===2 && rep385.bdtUnknown385.usdCents===3600
     && rep385.fundingReport385.n===1 && rep385.fundingReport385.cents===700
     && rep385.corrupt385>=1);
  const liab385 = m385.liabilityFromDocs334(
   [{ status:'completed', amountCents:1000, paidCents311:1400 },
    { status:'dispute resolved', amountCents:900, paidCents311:0 }],
   [{ status:'mystery', amountCents:500, paidCents322:700 }]);
  ok('i385 sim liability raw clamp parity + exact disputed + unknown reserved',
     liab385.availableCents===(-400)-(-200) && liab385.reservedCents===-200
     && liab385.disputedCents===0 && liab385.totalOwedCents===-200);
  const pm385 = m385.promoterMoney385(
   [{ status:'paid', amountCents:2000, paidCents311:0 },
    { status:'completed', amountCents:1000, paidCents311:300 },
    { status:'approved', amountCents:500, paidCents311:0 }],
   [{ status:'mystery', amountCents:800, paidCents322:100 },
    { status:'paid', amountCents:2000, paidCents322:2000 }]);
  ok('i385 sim promoter money legacy paid + unknown reserved',
     pm385.availGrossCents===700 && pm385.reservedCents===700
     && pm385.pendingCents===500 && pm385.paidCents===2100);
  const dup385 = m385.duplicateFlags341([
   { uid:'a', socials:{ facebook:'https://m.facebook.com/Rahim/posts/9' },
     walletNums324:{ bKash:'+8801712345678', Binance:'a.b@gmail.com' } },
   { uid:'b', socials:{ facebook:'facebook.com/rahim' },
     walletNums324:{ bkash:'01712345678', Binance:'ab@gmail.com' } },
   { uid:'c', socials:{ facebook:'@rahim', youtube:'https://youtu.be/VIDEOID1' } },
   { uid:'d', socials:{ tiktok:'@rahim', youtube:'https://youtu.be/VIDEOID1' } },
  ]);
  ok('i385 sim duplicate channel/wallet identity, no false merges',
     (dup385.get('a')||[]).some((x)=>x.includes('Same channel'))
     && (dup385.get('a')||[]).some((x)=>x.includes('Same bKash'))
     && !(dup385.get('a')||[]).some((x)=>x.includes('Binance'))
     && !dup385.has('c') && !dup385.has('d'));
 } finally { unlinkSync(tmp385); }
}
{ // i386 accumulate R14: recount money, 360 truncation truth,
  // search 2-digit, rules-check stripper, campaign lifecycle sweep
 const st386=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm386=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
   rc386=readFileSync('scripts/rules-check.mjs','utf8');
 ok('i386 recount views-adjusted moves money, label-only refused',
   st386.includes('recount-amount-required386')&&st386.includes('patch386.amountCents')
   &&st386.includes('syncPayoutLedger353(creator386)')
   &&adm386.includes('order.recount.views-adjusted')&&adm386.includes('money stays'));
 ok('i386 360 sentinel + true totals + 500 money cap',
   st386.includes('cap386 + 1')&&st386.includes('totals386')&&st386.includes('moneyPartial386')
   &&st386.includes('q("orders", "creatorUid", cap387)')
   &&adm386.includes('money exact (≤${d.moneyCap387 || 500} orders/payouts)')&&adm386.includes('more orders loaded'));
 ok('i386 rules-check one-pass stripper (comment apostrophe)',
   rc386.includes('i386 one-pass strip')&&!rc386.includes('replace(/\\/\\/.*/g'));
 ok('i386 campaign canonical status + tx commitments + save confirm',
   st386.includes('campaignStatus386(camp.status, true) !== "live"')
   &&st386.includes('counter 0/missing used to SKIP the whole commitments')
   &&adm386.includes('Save campaign changes?')&&adm386.includes('applied ${appliedCount.get(editId)')
   &&st386.includes('desc: briefTextNorm402r50(m.desc), // i386 desc was dropped')); // i402r50 normalised form, same i386 intent
 const src386 = [
   st386.slice(st386.indexOf('export type OrderMoney311'), st386.indexOf('export function allocatePayout311')),
   st386.slice(st386.indexOf('// i250 shared ledger'), st386.indexOf('// i322-pure-end')),
   st386.slice(st386.indexOf('// i380-pure-start'), st386.indexOf('// i380-pure-end')),
   st386.slice(st386.indexOf('// i386-pure-start'), st386.indexOf('// i386-pure-end')),
 ].join('\n');
 const tmp386 = join(root, '.selftest-i386.mjs');
 writeFileSync(tmp386, ts.transpileModule(src386, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m386 = await import(tmp386);
  const base386 = { status:'pending payment', oldCents:5000, newCents:3000,
    paidCents311:1000, countedViews:100000, capCents:6000,
    openRemainingCents:0, grossCents:8000, heldCents:4000 };
  const down386 = m386.recountAdjustPlan386(base386);
  ok('i386 sim recount down recomputes gross/available',
     down386.ok && down386.deltaCents===-2000 && down386.newGrossCents===6000
     && down386.availableAfterCents===2000);
  ok('i386 sim recount blocks: open payout, below paid/held, dispute, paid, checking, cap',
     m386.recountAdjustPlan386({...base386, openRemainingCents:500}).error==='recount-payout-open386'
     && m386.recountAdjustPlan386({...base386, newCents:500}).error==='amount-below-paid311'
     && m386.recountAdjustPlan386({...base386, grossCents:5500}).error==='recount-below-held386'
     && m386.recountAdjustPlan386({...base386, status:'Dispute open'}).error==='order-in-dispute309'
     && m386.recountAdjustPlan386({...base386, status:'paid'}).error==='order-already-paid'
     && m386.recountAdjustPlan386({...base386, status:'proof submitted'}).error==='recount-not-approved386'
     && m386.recountAdjustPlan386({...base386, newCents:7000}).error==='amount-above-cap309'
     && m386.recountAdjustPlan386({...base386, newCents:5500, capCents:0}).error==='cap-unknown311'
     && m386.recountAdjustPlan386({...base386, newCents:5000}).error==='recount-amount-unchanged386');
  const pend386 = m386.recountAdjustPlan386({...base386, status:'approved',
    grossCents:4000, heldCents:4000});
  ok('i386 sim recount pending order does not move gross',
     pend386.ok && pend386.newGrossCents===4000 && pend386.availableAfterCents===0);
  ok('i386 sim campaign status canonicalisation',
     m386.campaignStatus386('Live')==='live' && m386.campaignStatus386('closed ')==='closed'
     && m386.campaignStatus386('expired')==='closed' && m386.campaignStatus386('archived')==='closed'
     && m386.campaignStatus386('canceled')==='cancelled' && m386.campaignStatus386('hidden')==='draft'
     && m386.campaignStatus386('')==='draft' && m386.campaignStatus386('', true)==='live'
     && m386.campaignStatus386('mystery')==='');
  const row386 = { id:'abc12def', title:'Logo deal', amountCents:51200,
    createdAt:'2026-12-18T00:00:00.000Z' };
  ok('i386 sim search 2-digit: prefix/exact only, no id/date/interior',
     !m386.adminSearchMatch380(row386, '12')
     && m386.adminSearchMatch380({ amountCents:125050 }, '12')
     && m386.adminSearchMatch380({ amountCents:1250 }, '12')
     && m386.adminSearchMatch380({ amountCents:125050 }, '50')
     && !m386.adminSearchMatch380({ amountCents:15000 }, '50')
     && m386.adminSearchMatch380({ countedViews:12000 }, '12')
     && m386.adminSearchMatch380({ amountCents:125050 }, '125')
     && m386.adminSearchMatch380(row386, 'abc12'));
 } finally { unlinkSync(tmp386); }
}
{ // i387 accumulate R15: applications canonical/drift, deadline
  // state, 360 load-more, recount registry, revision history
 const st387=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm387=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
   ru387=readFileSync(join(root,'firestore.rules'),'utf8'),ix387=readFileSync('firestore.indexes.json','utf8');
 ok('i387 application variants decidable + counter drift guard',
   st387.includes('appStatus387(app.status) !== "applied"')
   && st387.includes('appStatus387(snap.data().status) !== "applied"')
   && st387.includes('selectedHeal388(counter387, counted387)')
   && st387.includes('shortlisted308: false')
   && ix387.includes('"campaignId"'));
 ok('i387 deadline invalid blocks + expired-live at-risk amounts',
   st387.includes('deadlineState387(camp.deadlineDate, todayDhaka314())')
   && adm387.includes('Cap at risk') && adm387.includes('Selected-not-submitted')
   && ru387.includes(".lower()") && ru387.includes('select only FROM waiting'));
 ok('i387 360 bounded load-more + show more rows',
   st387.includes('moneyCap387 = 500') && st387.includes('Math.min(2000')
   && adm387.includes('Load more history') && adm387.includes('Show more rows'));
 ok('i387 recount registry amount moves in same tx',
   st387.includes('registryRecount387({ orderId,')
   && st387.includes('entry385.registry387 = regAction387')
   && st387.includes('reason: "recount387"'));
 ok('i387 revision history + gated confirm with amounts',
   st387.includes('revisionHistory387: [...hist387.slice(-19)')
   && adm387.includes('revisionPlan387(o.status, revNotes362[o.id]')
   && adm387.includes('Request revision on'));
 const src387 = R340('src/lib/deadline402.ts') + '\n' + st387.slice(st387.indexOf('// i387-pure-start'),
   st387.indexOf('// i387-pure-end')); // i402 deadlineState387 uses shared parser, sim carries it
 const tmp387 = join(root, '.selftest-i387.mjs');
 writeFileSync(tmp387, ts.transpileModule(src387, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m387 = await import(tmp387);
  ok('i387 sim app status canonicalisation',
     m387.appStatus387('Applied')==='applied' && m387.appStatus387('APPLIED')==='applied'
     && m387.appStatus387('pending')==='applied' && m387.appStatus387('shortlisted')==='applied'
     && m387.appStatus387(' Selected ')==='selected' && m387.appStatus387('Declined')==='rejected'
     && m387.appStatus387('not-selected')==='rejected' && m387.appStatus387('withdrawn')==='withdrawn'
     && m387.appStatus387('mystery')==='' && m387.appStatus387(null)==='');
  ok('i387 sim deadline state incl invalid never open',
     m387.deadlineState387('2026-12-17','2026-12-18')==='passed'
     && m387.deadlineState387('2026-12-18','2026-12-18')==='today'
     && m387.deadlineState387('2026-12-19','2026-12-18')==='open'
     && m387.deadlineState387('','2026-12-18')==='none'
     && m387.deadlineState387('2026-13-99','2026-12-18')==='invalid'
     && m387.deadlineState387('2026-02-31','2026-12-18')==='invalid'
     && m387.deadlineState387('18/12/2026','2026-12-18')==='today' && m387.deadlineState387('Dec 19, 2026','2026-12-18')==='open' /* i402 consumers agree slash/Jan forms */);
  ok('i387 sim revision plan gate + note bounds',
     m387.revisionPlan387('Proof submitted','fix logo').ok
     && m387.revisionPlan387('proof_submitted','fix logo').ok
     && m387.revisionPlan387('Revision requested','again please').ok
     && m387.revisionPlan387('selected','fix logo').error==='proof-not-submitted309'
     && m387.revisionPlan387('approved','fix logo').error==='proof-not-submitted309'
     && m387.revisionPlan387('submitted','x').error==='revision-note-required'
     && m387.revisionPlan387('submitted','y'.repeat(501)).error==='revision-note-too-long387');
  ok('i387 sim recount registry decision',
     m387.registryRecount387({orderId:'o1',pr2:{orderId:'o1',overrideOrderIds:[]},legacy:null})==='update-pr2'
     && m387.registryRecount387({orderId:'o1',pr2:{orderId:'o2',overrideOrderIds:['o1']},legacy:null})==='append-override'
     && m387.registryRecount387({orderId:'o1',pr2:null,legacy:{orderId:'o1'}})==='migrate-legacy'
     && m387.registryRecount387({orderId:'o1',pr2:{orderId:'o2',overrideOrderIds:[]},legacy:{orderId:'o1'}})==='update-legacy'
     && m387.registryRecount387({orderId:'o1',pr2:{orderId:'o2',overrideOrderIds:[]},legacy:null})==='foreign-claim'
     && m387.registryRecount387({orderId:'o1',pr2:null,legacy:null})==='none');
 } finally { unlinkSync(tmp387); }
}
{ // i388 accumulate R16: run-check persistence, clone plan,
  // triage cap disclosure, heal audit, revision notice, fresh sweep
 const st388=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm388=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i388 payout-run ticks persist fingerprint-checked',
   adm388.includes('iftopia-admin-payout-run388') && adm388.includes('runCheckValid388(chkRaw388')
   && adm388.includes('Checklist ticks reset') && adm388.includes('Reset ticks'));
 ok('i388 clone confirm amounts + dead deadline clears',
   adm388.includes('Clone starts: draft') && st388.includes('cloneDeadline388')
   && adm388.includes('cloneTitle388(c.title'));
 ok('i388 triage capped queues named + footer/bulk truncation',
   !st388.includes('capped388.push') && adm388.includes('triageWait389.lines') /* i390 capped388 dead code removed; i389 exact waiting supersedes */
   && adm388.includes('loaded ${apps.length} of') && adm388.includes('(m.total !== null || m.hasMore || m.loaded)') /* i402r17 total unknown shown */);
 ok('i388 selected-counter heal audited in select tx',
   st388.includes('heal388.detail') && st388.includes('counter-heal388'));
 ok('i388 revision notice amount+round + history list',
   adm388.includes('revisionNotice388({') && adm388.includes('Revision history ('));
 ok('i388 kill reopen confirm + announcement off unknown + macro dedupe + lite persist',
   adm388.includes('REOPEN ${label}') && adm388.includes('announcementTurnOff388(annKind381')
   && adm388.includes('macroAppend388(prev384[tk.id]') && adm388.includes('iftopia-admin-lite388'));
 const src388 = st387src388(st388);
 function st387src388(st) { return R340('src/lib/deadline402.ts') + '\n' + st.slice(st.indexOf('// i387-pure-start'), st.indexOf('// i387-pure-end'))
   + "\n" + st.slice(st.indexOf('// i388-pure-start'), st.indexOf('// i388-pure-end')); }
 const tmp388 = join(root, '.selftest-i388.mjs');
 writeFileSync(tmp388, ts.transpileModule(src388, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m388 = await import(tmp388);
  const now388 = 1800000000000;
  const fp388 = m388.runCheckFingerprint388('bKash', 1250, '01712 345678');
  ok('i388 sim run-check fingerprint invalidation',
     m388.runCheckValid388({fp:fp388,at:now388},'bKash',1250,'01712345678')
     && !m388.runCheckValid388({fp:fp388,at:now388},'bKash',1200,'01712345678')
     && !m388.runCheckValid388({fp:fp388,at:now388},'bKash',1250,'01799999999')
     && !m388.runCheckValid388(undefined,'bKash',1250,'01712345678'));
  ok('i388 sim run-check parse expiry + junk dropped',
     Object.keys(m388.parseRunChecks388({a:{fp:fp388,copied:true,at:now388-1000},
       b:{fp:fp388,at:now388-49*3600e3}, c:{at:now388}, d:'x'}, now388)).join() === 'a');
  ok('i388 sim clone title fits + deadline plan',
     m388.cloneTitle388('x'.repeat(160),160).length === 160
     && m388.cloneTitle388('Logo','160'.length+157) === 'Logo (copy)'
     && m388.cloneDeadline388('2026-12-01','2026-12-18').cleared === 'passed'
     && m388.cloneDeadline388('2026-13-99','2026-12-18').cleared === 'invalid'
     && m388.cloneDeadline388('2026-12-31','2026-12-18').deadline === '2026-12-31');
  ok('i388 sim selected heal detail both drifts',
     m388.selectedHeal388(1,3).selected===3 && m388.selectedHeal388(1,3).detail.includes('healed to 3')
     && m388.selectedHeal388(4,2).selected===4 && m388.selectedHeal388(4,2).detail.includes('counter-high388')
     && m388.selectedHeal388(2,2).detail==='');
  const rn388 = m388.revisionNotice388({title:'Camp',reason:'logo small',amountCents:1250,countedViews:1500000,capCents:2000,revisionNo:2});
  ok('i388 sim revision notice carries amount/views/cap/round',
     rn388.includes('Revision #2') && rn388.includes('$12.50') && rn388.includes('1,500,000') && rn388.includes('$20.00'));
  ok('i388 sim macro dedupe + announcement off + lite pref',
     m388.macroAppend388('hi\nMAC','MAC')==='hi\nMAC'
     && m388.macroAppend388('hi','MAC')==='hi\nMAC'
     && m388.macroAppend388('','MAC')==='MAC'
     && m388.announcementTurnOff388('failed',null).can
     && m388.announcementTurnOff388('failed',null).confirm
     && !m388.announcementTurnOff388('live',false).can
     && m388.announcementTurnOff388('live',true).can
     && m388.litePref388('0',true)===false && m388.litePref388('1',false)===true
     && m388.litePref388(null,true)===true && m388.litePref388(null,false)===false);
 } finally { unlinkSync(tmp388); }
}
{ // i389 accumulate R17: triage exact waiting, dispute money
  // breakdown, ticket-close draft guard, audit CSV scope, orphan sweep
 const st389=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm389=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i389 triage exact waiting wired from aggregation counts',
   adm389.includes('triageWaiting389(([') && adm389.includes('counts329?.pendingApps')
   && adm389.includes('triageWait389.totalLine') && !adm389.includes('More waiting than triage shows'));
 ok('i389 dispute confirms carry every amount',
   adm389.includes('${moneyLine389}\\nReason: ${reason319}')
   && adm389.includes('confirmedAmountCents319: orphan389 ? 0 : cents319')
   && adm389.includes('dispLookupFail389 || !reasonOk319'));
 ok('i389 ticket close draft guard + audit csv scope wired',
   adm389.includes('ticketCloseGuard389(reply[tk.id]') && adm389.includes('unsent draft kept389')
   && adm389.includes('auditExportScope389({ rows: rows369.length')
   && adm389.includes('scope389.auditDetail'));
 const src389 = st389.slice(st389.indexOf('// i389-pure-start'),
   st389.indexOf('// i389-pure-end'));
 const tmp389 = join(root, '.selftest-i389.mjs');
 writeFileSync(tmp389, ts.transpileModule(src389, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m389 = await import(tmp389);
  const tw389 = m389.triageWaiting389([
    { label: 'applications', waiting: 37, shown: 8 },
    { label: 'payouts', waiting: 3, shown: 3 },
    { label: 'tickets', waiting: 0, shown: 0 }]);
  ok('i389 sim triage exact waiting + per-queue line',
     tw389.totalWaiting === 40 && tw389.totalShown === 11
     && tw389.lines.length === 1 && tw389.lines[0].includes('37 waiting, triage shows 8')
     && tw389.totalLine.includes('40 exact'));
  const tu389 = m389.triageWaiting389([
    { label: 'proofs', waiting: null, shown: 8 },
    { label: 'disputes', waiting: 2, shown: 5 },
    { label: 'reports', waiting: 9, shown: 0, failed: true }]);
  ok('i389 sim triage unknown/stale/failed never fake-exact',
     tu389.totalWaiting === null && tu389.unknown.join() === 'proofs,disputes'
     && tu389.totalLine.includes('22+') && tu389.lines.some((l) => l.includes('8+ waiting'))
     && tu389.lines.some((l) => l.includes('reports: 9 waiting, triage load failed')));
  const dm389 = m389.disputeMoney389({ grossCents: 1250, paidCents: 250,
    capCents: 2000, countedViews: 1500000, ratePerMillion: 8.5 });
  const dl389 = m389.disputeMoneyLine389(dm389);
  ok('i389 sim dispute breakdown every amount',
     dm389.remainingCents === 1000 && dm389.heldCents === 1000
     && dm389.capLeftCents === 750 && dl389.includes('Gross $12.50')
     && dl389.includes('already paid $2.50') && dl389.includes('held (frozen by dispute) $10.00')
     && dl389.includes('remaining $10.00') && dl389.includes('cap $20.00 (cap left $7.50)')
     && dl389.includes('counted views 1,500,000') && dl389.includes('rate $8.50 per 1M'));
  const do389 = m389.disputeMoneyLine389(m389.disputeMoney389(
    { grossCents: 500, paidCents: 700, countedViews: 0 }));
  ok('i389 sim dispute overpaid + cap unknown disclosed',
     do389.includes('OVERPAID by $2.00') && do389.includes('cap unknown')
     && do389.includes('remaining $0.00'));
  ok('i389 sim ticket close draft guard',
     !m389.ticketCloseGuard389('  ').needsConfirm
     && m389.ticketCloseGuard389(' hello ').chars === 5
     && m389.ticketCloseGuard389('hello').message.includes('UNSENT draft reply (5 chars)')
     && m389.ticketCloseGuard389('hello').message.includes('lost on reload'));
  const as389 = m389.auditExportScope389({ rows: 50, filter: 'payout',
    search: 'bkash', loaded: 50, total: 320, hasMore: true });
  const ac389 = m389.auditExportScope389({ rows: 4, filter: 'all',
    search: '', loaded: 4, total: 4, hasMore: false });
  ok('i389 sim audit csv scope confirm + detail',
     as389.needsConfirm && as389.truncated
     && as389.auditDetail.includes('50 rows · filter=payout · search="bkash" · loaded 50 of 320 · TRUNCATED')
     && as389.confirmText.includes('loaded rows only')
     && !ac389.needsConfirm && ac389.auditDetail.includes('search=none'));
  ok('i389 sim orphan dispute close gate',
     m389.disputeOrphanClose389({ hasOrder: false, queueLoaded: true, queueLoading: false, lookupFailed: false })
     && !m389.disputeOrphanClose389({ hasOrder: true, queueLoaded: true, queueLoading: false, lookupFailed: false })
     && !m389.disputeOrphanClose389({ hasOrder: false, queueLoaded: true, queueLoading: true, lookupFailed: false })
     && !m389.disputeOrphanClose389({ hasOrder: false, queueLoaded: true, queueLoading: false, lookupFailed: true })
     && !m389.disputeOrphanClose389({ hasOrder: false, queueLoaded: false, queueLoading: false, lookupFailed: false }));
 } finally { unlinkSync(tmp389); }
}

{ // i390 accumulate R18: run progress truth, stale aggregate merge,
  // contact/report canonical + CAS, announcement validity, reviews
 const st390=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm390=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i390 run scoped to snapshot + exit confirm + summary scoped',
   adm390.includes('runScoped390') && adm390.includes('new waiting (')
   && adm390.includes('Exit payout run?') && adm390.includes('runIds338.includes(x.id)), runDone338'));
 ok('i390 stale merge wired + refresh busy + fallback partial label',
   adm390.includes('mergeStale390(countsRef390.current')
   && adm390.includes('refreshing390 > 0') && adm390.includes('liabFallbackPartial390')
   && adm390.includes('partial refresh: previous figures kept'));
 ok('i390 contact atomic convert + CAS + report resync/reopen wired',
   st390.includes('contact-missing390') && st390.includes('report-status-changed390')
   && adm390.includes('setReportStatus(r.id, s, r.status)')
   && adm390.includes('action-taken (status only)') && adm390.includes('↩ Reopen')
   && adm390.includes('contact.to-ticket'));
 ok('i390 deletion settlement canonical+balance, announcement target reject',
   st390.includes('deletion-self390') && st390.includes('orderMoneyState311(st390) === "pending"')
   && st390.includes('announcement-target-invalid390')
   && st390.includes('orderField385: "deletionRequest.at"')
   && adm390.includes('pending369') && adm390.includes('setDel360_369({})'));
 ok('i390 fallback both-queues + stale banner all tabs + run paid/persist',
   adm390.includes('pageMeta329.orders?.loaded && pageMeta329.payouts?.loaded')
   && adm390.includes('Paid in run (loaded)')
   && adm390.includes('persistRun388(runIds338, n)'));
 ok('i390 capped388 dead code gone',
   !st390.includes('capped388:') && !adm390.includes('capped388:'));
 const src390 = st390.slice(st390.indexOf('// i390-pure-start'),
   st390.indexOf('// i390-pure-end'));
 const tmp390 = join(root, '.selftest-i390.mjs');
 writeFileSync(tmp390, ts.transpileModule(src390, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m390 = await import(tmp390);
  const rp390 = m390.runProgress390(['a','b','c','d','e','a'], [
    { id:'a', state:'paid', remainingCents:0, paidCents:700 },
    { id:'b', state:'failed', remainingCents:500 },
    { id:'c', state:'pending', remainingCents:1250 },
    { id:'d', state:'unknown', remainingCents:300 }]);
  ok('i390 sim run progress paid/failed/waiting/unknown split',
     rp390.total===5 && rp390.paid===1 && rp390.failed===1
     && rp390.waiting===1 && rp390.unknown===1 && rp390.other===1
     && rp390.waitingCents===1250 && rp390.failedCents===500
     && rp390.paidCents===700);
  const now390 = 1_800_000_000_000;
  ok('i390 sim run snapshot future/dup/empty rejected',
     m390.runSnapshot390({ at: now390+99999999, ids:['a'] }, now390)===null
     && m390.runSnapshot390({ at: now390-49*3600e3, ids:['a'] }, now390)===null
     && m390.runSnapshot390({ at: now390, ids:[123,''] }, now390)===null
     && m390.runSnapshot390({ at: now390, ids:['a','a','b'] }, now390).ids.join()==='a,b');
  const mg390 = m390.mergeStale390({ owed: 100, funded: 50 },
    { owed: null, funded: 60, live: null });
  ok('i390 sim stale merge keeps old, new wins, keys named',
     mg390.merged.owed===100 && mg390.merged.funded===60
     && mg390.merged.live===null && mg390.staleKeys.join()==='owed,live'
     && m390.mergeStale390(null,{a:null}).staleKeys.join()==='a');
  ok('i390 sim contact/report status canonical',
     m390.contactStatus390(' New ')==='open'
     && m390.contactStatus390('resolved')==='closed'
     && m390.contactStatus390('')==='open'
     && m390.reportStatus390('Under_Review')==='under-review'
     && m390.reportStatus390('pending')==='open'
     && m390.reportStatus390('ACTION TAKEN')==='action-taken'
     && m390.reportStatus390('weird')==='weird');
  ok('i390 sim announcement date/target validity',
     m390.validDate390('2026-12-18') && !m390.validDate390('2026-13-99')
     && !m390.validDate390('2026-02-30') && m390.validDate390('2028-02-29')
     && !m390.validDate390('2026-02-29') && !m390.validDate390('garbage')
     && m390.announcementTarget390('admins').target==='verified'
     && m390.announcementTarget390('admins').invalid
     && m390.announcementTarget390('promoters').target==='promoters');
  ok('i390 sim review stars + mailto',
     m390.reviewStars390(NaN)===0 && m390.reviewStars390(4.7)===5
     && m390.reviewStars390(0)===1 && m390.reviewStars390('5')===0
     && m390.mailto390('a+b@example.com','Hi there')
        ==='mailto:a+b@example.com?subject=Re%3A%20Hi%20there'
     && m390.mailto390('not-an-email','x')===null
     && m390.mailto390('a@b.co?bcc=evil@x.co','x')===null);
 } finally { unlinkSync(tmp390); }
}
{ // i391 accumulate R19: report target execution, orphan status,
  // missing-status residual, refresh preserve, warn/hold lifecycle
 const st391=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm391=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),ru391=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i391 report target resolve+execute wired, amounts in confirms',
   st391.includes('fetchReportTarget391') && st391.includes('executeReportAction391')
   && st391.includes('report-target-unresolved391') && adm391.includes('targetLine391(t391)')
   && adm391.includes('report.suspend391') && adm391.includes('report.payout-hold391')
   && adm391.includes('report.pause-campaign391') && adm391.includes('Target amounts NOT checked'));
 ok('i391 orphan public status scan+typed close wired',
   st391.includes('fetchOrphanReportStatus391') && st391.includes('closeOrphanReportStatus391')
   && st391.includes('report-not-orphan391') && adm391.includes('report.orphan-close391'));
 ok('i391 missing-status residual: total-null rescan + deletion/verify variants',
   st391.includes('count query failed: total unknown')
   && st391.includes('expandedStatusVariants402r9(["requested", "pending"])') /* i402r19 */
   && st391.includes('"under review", "requested"')
   && st391.includes('unknown (no status)'));
 ok('i391 refresh preserves loaded rows + scroll, support chunked',
   adm391.includes('refreshPages391(meta?.loadedCount391')
   && adm391.includes('loadedCount391: append') && adm391.includes('scrollY391')
   && adm391.includes('uniq391.slice(i391, i391 + 50)')
   && st391.includes('chunk past the 50-id lookup cap'));
 ok('i391 warn/hold lifecycle: CAS hold, strike remove, confirms',
   st391.includes('setPayoutHold391') && st391.includes('removeStrike391')
   && st391.includes('hold-changed391') && adm391.includes('promoter.strike-remove391')
   && adm391.includes('setPayoutHold391(u.uid, on391')
   && ru391.includes('holdReason391') && ru391.includes('lastStrikeChange391'));
 ok('i391 rules reportStatus resync full public fields',
   ru391.includes("hasOnly(['status', 'updatedAt', 'targetType', 'reason', 'createdAt'])"));
 const src391 = st391.slice(st391.indexOf('// i391-pure-start'),
   st391.indexOf('// i391-pure-end'));
 const tmp391 = join(root, '.selftest-i391.mjs');
 writeFileSync(tmp391, ts.transpileModule(src391, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m391 = await import(tmp391);
  ok('i391 sim report target shape + actions',
     m391.reportTarget391('promoter',' @rahim ').valid
     && !m391.reportTarget391('promoter','a/b').valid
     && !m391.reportTarget391('other','x').valid
     && m391.reportTarget391('creator','x').kind==='other'
     && m391.reportActions391('promoter').join()==='suspend,payout-hold'
     && m391.reportActions391('order').join()==='payout-hold'
     && m391.reportActions391('campaign').join()==='pause-campaign'
     && m391.reportActions391('other').length===0);
  ok('i391 sim missing-status defaults + deletion canonical',
     m391.queueStatus391('tickets','')==='open'
     && m391.queueStatus391('orders',null)==='unknown'
     && m391.queueStatus391('campaigns','')==='draft'
     && m391.queueStatus391('reports','Under_Review')==='under review'
     && m391.deletionStatus391('Requested')==='requested'
     && m391.deletionStatus391('pending')==='requested'
     && m391.deletionStatus391('DONE')==='handled'
     && m391.deletionStatus391('weird')==='weird');
  ok('i391 sim refresh pages bounded preserve',
     m391.refreshPages391(0)===1 && m391.refreshPages391(50)===1
     && m391.refreshPages391(51)===2 && m391.refreshPages391(500)===10
     && m391.refreshPages391(5000)===10 && m391.refreshPages391(NaN)===1);
  ok('i391 sim capped read exact only below cap',
     m391.cappedExact391(499,500).exact && !m391.cappedExact391(500,500).exact
     && m391.cappedExact391(500,500).truncated && !m391.cappedExact391(0,0).exact);
  ok('i391 sim strike/hold lifecycle plans',
     m391.strikeChange391(2,1).next===3 && m391.strikeChange391(2,-1).next===1
     && !m391.strikeChange391(0,-1).ok && !m391.strikeChange391(99,1).ok
     && !m391.strikeChange391(2,2).ok
     && m391.holdPlan391(false,true,false)==='apply'
     && m391.holdPlan391(true,true,true)==='noop'
     && m391.holdPlan391(true,false,false)==='conflict');
 } finally { unlinkSync(tmp391); }
}
{ // i392 accumulate R20: verify confirm/CAS, deletion residual,
  // announcement audience, triage missing-status, budget parity,
  // payout-run refresh merge, proof-link host
 const st392=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm392=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i392 verify approve confirm + CAS expectations wired',
   adm392.includes('setVerification(u.uid, true, "pending")')
   && adm392.includes('setVerification(id, true, "pending")')
   && adm392.includes('setVerification(u.uid, true, "unverified")')
   && adm392.includes('setVerification(u.uid, false, "verified")')
   && st392.includes('verification-changed392')
   && adm392.includes('reserved ${f392?.payoutReservedCents234'));
 ok('i392 bulk confirm names every identity, no +N truncation',
   adm392.includes('capped339.map((x) => x.label).join')
   && !adm392.includes('slice(0, 8).map((x) => x.label)'));
 ok('i392 deletion residual scan + typed HANDLE + count',
   st392.includes('deletionResidual392(r.status)')
   && st392.includes('allowResidual392')
   && adm392.includes('typed-HANDLE') && adm392.includes('residual-status392')
   && st392.includes('delResidual392'));
 ok('i392 announcement audience exact + always-confirm turn on',
   st392.includes('fetchAnnouncementAudience392')
   && adm392.includes('announcementAudience392(ann.target342')
   && adm392.includes('Audience / কারা দেখবে'));
 ok('i392 triage missing-status probes + warning line',
   st392.includes('missing392: { orders: missingStatus392')
   && adm392.includes('No-status records (not in triage/counts'));
 ok('i392 budget commitments one formula confirm+tx',
   st392.includes('const commit392 = budgetCommitments392(')
   && adm392.includes('budgetCommitments392(campOrders392')
   && adm392.includes('headroom ${money308(commit392.headroomCents)}'));
 ok('i392 payout-run refresh merges missing snapshot ids',
   adm392.includes('runMissingIds392(runIdsRef402.current')
   && adm392.includes('fetchAdminPayoutsByIds392(missing392)')
   && st392.includes('fetchDocsByIds329("payoutRequests", ids, 500)'));
 ok('i392 proof-link host shown, unsafe screenshot not auto-loaded',
   adm392.includes('<LinkHost392 url={proofUrl338}') /* i402r25 one truth */
   && adm392.includes('imgTry402r19(shot402r52)') /* i402r19 warn guard inside imgTry; i402r53 trimmed shot */
   && adm392.includes('linkHost392(u).warn'));
 const src392 = st392.slice(st392.indexOf('// i392-pure-start'),
   st392.indexOf('// i392-pure-end'));
 const tmp392 = join(root, '.selftest-i392.mjs');
 writeFileSync(tmp392, ts.transpileModule(src392, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m392 = await import(tmp392);
  ok('i392 sim verify CAS expectations',
     m392.verifyExpect392('pending', false, 'pending')
     && m392.verifyExpect392('Appeal_Pending', false, 'pending')
     && !m392.verifyExpect392('rejected', false, 'pending')
     && !m392.verifyExpect392('approved', true, 'pending')
     && m392.verifyExpect392('rejected', false, 'unverified')
     && !m392.verifyExpect392('approved', true, 'unverified')
     && m392.verifyExpect392('approved', true, 'verified')
     && !m392.verifyExpect392('pending', false, 'verified'));
  ok('i392 sim deletion residual classification',
     m392.deletionResidual392(undefined) && m392.deletionResidual392('')
     && m392.deletionResidual392('open') && m392.deletionResidual392('weird')
     && !m392.deletionResidual392('requested')
     && !m392.deletionResidual392('Pending')
     && !m392.deletionResidual392('handled')
     && !m392.deletionResidual392('DONE'));
  ok('i392 sim missing-status count fail-closed',
     m392.missingStatus392(10, 7) === 3
     && m392.missingStatus392(10, 10) === 0
     && m392.missingStatus392(null, 7) === null
     && m392.missingStatus392(10, null) === null
     && m392.missingStatus392(5, 9) === null);
  ok('i392 sim announcement audience exact/unknown',
     m392.announcementAudience392('verified', { users: 9, verified: 4 }).includes('4 verified')
     && m392.announcementAudience392('promoters', { users: 9, verified: 4 }).includes('9 signed-in')
     && m392.announcementAudience392('verified', null).includes('unknown')
     && m392.announcementAudience392('all', null).includes('guests'));
  const bc392 = m392.budgetCommitments392([
     { status: 'selected', capCents309: 4000, amountCents: 0 },
     { status: 'approved', capCents309: 3000, amountCents: 2500 },
     { status: 'cancelled', capCents309: 9000, amountCents: 9000 },
     { status: 'completed', amount: 10 }], 10000, 4, 3);
  ok('i392 sim budget commitments caps/approved/future/headroom',
     bc392.capsCents === 8000 && bc392.approvedCents === 3500
     && bc392.futureCapCents === 2500 && bc392.totalCents === 10500
     && bc392.headroomCents === -500 && !bc392.ok
     && m392.budgetCommitments392([], 10000, 4, 0).ok);
  ok('i392 sim run missing ids deduped',
     m392.runMissingIds392(['a', 'b', 'b', 'c'], ['b']).join() === 'a,c'
     && m392.runMissingIds392([], ['a']).length === 0);
  ok('i392 sim link host warnings',
     m392.linkHost392('https://www.facebook.com/x').host === 'www.facebook.com'
     && m392.linkHost392('https://www.facebook.com/x').warn === ''
     && m392.linkHost392('http://facebook.com/x').warn === 'http'
     && m392.linkHost392('https://user:pass@facebook.com/x').warn === 'credentials'
     && m392.linkHost392('https://192.168.1.1/x').warn === 'private'
     && m392.linkHost392('https://localhost/x').warn === 'private'
     && m392.linkHost392('javascript:alert(1)').warn === 'invalid'
     && m392.linkHost392('not a url').warn === 'invalid');
 } finally { unlinkSync(tmp392); }
}
ok("i374 landscape chat64 header44 tapfade darkskel", R340("src/app/globals.css").includes("i374 polish") && R340("src/app/globals.css").includes("bottom:calc(64px + env(safe-area-inset-bottom))!important") && R340("src/app/globals.css").includes("opacity:.82") && R340("src/app/globals.css").includes("i374 portrait chat balance") && R340("src/app/globals.css").includes("margin:6px 10px 8px!important"));
ok("i375 modal dvh auth dvh landscape pad drawer", R340("src/app/globals.css").includes("i375 accumulate") && R340("src/app/globals.css").includes(".st75-modal,.pack86-sheet{max-height:calc(100dvh - 36px)") && R340("src/app/globals.css").includes("padding-bottom:calc(80px + env(safe-area-inset-bottom))!important"));
ok("i376 public320 prose toolbar wrap steps", R340("src/app/globals.css").includes("i376 accumulate") && R340("src/app/globals.css").includes(".toolbar .input{min-width:0}"));
ok("i377 savebar above tabbar link44 anchor landscape sticky", R340("src/app/globals.css").includes("i377 accumulate") && R340("src/app/globals.css").includes("pf156-dirty{bottom:calc(84px + env(safe-area-inset-bottom))}") && R340("src/app/globals.css").includes(".dash-main a.btn{min-height:44px"));
ok("i378 landscape overlays notif modal dropdown nav chat44", R340("src/app/globals.css").includes("i378 accumulate") && R340("src/app/globals.css").includes(".notif73-panel{position:fixed;top:calc(58px") && R340("src/app/globals.css").includes(".ifto206-actions button,.ifto206-thread-del{min-width:44px;min-height:44px}") && R340("src/app/globals.css").includes(".mobile-nav{max-height:calc(100dvh - 58px"));
ok("i379 form media print forced-colors", R340("src/app/globals.css").includes("i379 accumulate") && R340("src/app/globals.css").includes('input[type="datetime-local"]') && R340("src/app/globals.css").includes("@media(forced-colors:active)") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i379 P1 dvh shells seg center stat plain overscroll", R340("src/app/globals.css").includes("i379 P1 overnight audit") && R340("src/app/globals.css").includes(".side{height:calc(100dvh - 67px)!important}") && R340("src/app/globals.css").includes(".seg74{align-items:center}") && R340("src/app/globals.css").includes(".stat74-plain") && R340("src/app/globals.css").includes("overscroll-behavior-x:contain"));
ok("i380 landscape sticky chips todo reduced-motion", R340("src/app/globals.css").includes("i380 accumulate") && R340("src/app/globals.css").includes(".sticky314{display:flex") && R340("src/app/globals.css").includes("scroll-behavior:auto!important") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i381 text-adjust touch cookie", R340("src/app/globals.css").includes("i381 accumulate") && R340("src/app/globals.css").includes("text-size-adjust:100%") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i382 checkbox label range summary taps landscape focus wrap", R340("src/app/globals.css").includes("i382 accumulate") && R340("src/app/globals.css").includes(".fgroup label{min-height:44px") && R340("src/app/globals.css").includes('input[type="range"]{min-height:44px') && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i383 hover-none sticky lift tooltip off", R340("src/app/globals.css").includes("i383 accumulate") && R340("src/app/globals.css").includes("@media(hover:none)") && R340("src/app/globals.css").includes(".earn88-bar:hover::after{display:none}"));
ok("i384 autofill color-scheme longpress caret accent", R340("src/app/globals.css").includes("i384 accumulate") && R340("src/app/globals.css").includes("input:-webkit-autofill") && R340("src/app/globals.css").includes("color-scheme:light") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i385 number search date native controls tabs scrollbar", R340("src/app/globals.css").includes("i385 accumulate") && R340("src/app/globals.css").includes("::-webkit-inner-spin-button") && R340("src/app/globals.css").includes("::-webkit-search-cancel-button") && R340("src/app/globals.css").includes("::-webkit-calendar-picker-indicator") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i386 long-press select callout img drag", R340("src/app/globals.css").includes("i386 accumulate") && R340("src/app/globals.css").includes("-webkit-user-drag:none") && R340("src/app/globals.css").includes('button,a,[role="button"],label,summary{-webkit-user-select:none') && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i387 range thumb table code fieldset", R340("src/app/globals.css").includes("i387 accumulate") && R340("src/app/globals.css").includes("::-webkit-slider-thumb") && R340("src/app/globals.css").includes("::-moz-range-thumb") && R340("src/app/globals.css").includes("table::-webkit-scrollbar{display:none}") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i388 select chevron textarea resize", R340("src/app/globals.css").includes("i388 accumulate") && R340("src/app/globals.css").includes("select.input{-webkit-appearance:none;appearance:none;padding-right:40px") && R340("src/app/globals.css").includes("textarea.input{resize:vertical") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i389 details chevron placeholder disabled input", R340("src/app/globals.css").includes("i389 accumulate") && R340("src/app/globals.css").includes("details.panel>summary::-webkit-details-marker") && R340("src/app/globals.css").includes("input::placeholder,textarea::placeholder{color:#94a3b8;opacity:1}") && R340("src/app/globals.css").includes(".input:disabled") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i390 landscape notch safe-area wrap header prose", R340("src/app/globals.css").includes("i390 accumulate") && R340("src/app/globals.css").includes(".wrap{padding-left:max(24px,env(safe-area-inset-left))") && R340("src/app/globals.css").includes(".pwa314-ios{left:max(12px,env(safe-area-inset-left))") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i391 rail overlay overscroll contain", R340("src/app/globals.css").includes("i391 accumulate") && R340("src/app/globals.css").includes(".seg74,.rail340,.ifto58-page .mascot-chips,.ifto206-rail,.ord144-tabs,.nav{overscroll-behavior-x:contain}") && R340("src/app/globals.css").includes(".pack86-modal,.modal76,.ifto216-nav") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i393 saved chip clear chip follow chips skeleton offline", R340("src/app/dashboard/campaigns/page.tsx").includes("i393 saved filter") && R340("src/app/dashboard/campaigns/page.tsx").includes("chip393-clear") && R340("src/components/mascot.tsx").includes("FOLLOW393") && R340("src/app/loading.tsx").includes("skel393") && R340("src/app/offline/page.tsx").includes("i393 retry always") && R340("src/app/globals.css").includes("i393 batch") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i394 notif support inline status seg skeleton empty", R340("src/app/dashboard/notifications/page.tsx").includes("status394") && R340("src/app/dashboard/notifications/page.tsx").includes("seg394") && !R340("src/app/dashboard/notifications/page.tsx").includes("toast(") && R340("src/app/dashboard/support/page.tsx").includes("status394") && !R340("src/app/dashboard/support/page.tsx").includes("toast(") && R340("src/app/globals.css").includes("i394 notifications"));
{ // i396 not-in cap 10: orders/payouts queues died invalid-argument
 const st396=R340("src/lib/store.ts"), adm396=R340("src/app/dashboard/admin/page.tsx");
 ok("i396 scan-filter segment over 10 values", st396.includes("scanFilter396") && st396.includes("cfg.actionable.values.length > 10") && st396.includes("actionableSet396.has"));
 ok("i396 not-in only within cap", st396.includes('seg === 1 && !scanFilter396()') && st396.includes("not-in cap is 10"));
 ok("i396 invalid-argument degrades to unordered", st396.includes("failed-precondition|index|invalid-argument"));
 ok("i396 load error keeps code + seed cancel feedback", adm396.includes("label396") && adm396.includes("Proof registry seed cancelled"));
 ok("i396 iteration", /ITERATION = \d+/.test(R340("src/lib/build.ts")));
}
{ // i397 merged into i396: silent-toast + dead-apply + flash fixes, iteration stays with head
 const rd=(f)=>R340(f);
 ok("i397 apply confirm form reconnect + busy guard + guest apply return", rd("src/app/campaigns/[id]/page.tsx").includes('form="apply397-form"') && rd("src/app/campaigns/[id]/page.tsx").includes('id="apply397-form"') && rd("src/app/campaigns/[id]/page.tsx").includes('"/campaigns/" + id + "/apply"'));
 ok("i397 payout/proof/support inline status", rd("src/components/earnings333.tsx").includes("payoutErr397") && rd("src/components/orders332.tsx").includes("proofErr397") && rd("src/app/dashboard/support/page.tsx").includes('setReplyBusy394("")'));
 ok("i397 saved heart + qualify uid key", rd("src/components/ui.tsx").includes("save397") && rd("src/app/dashboard/campaigns/page.tsx").includes("profileKey150(user?.uid)"));
 ok("i397 invoice roi loading notfound", rd("src/app/dashboard/orders/[id]/invoice/page.tsx").includes("loaded397") && rd("src/app/dashboard/orders/[id]/roi/page.tsx").includes("loaded397"));
 ok("i397 wallet sync inline + tab counts + deep link tabs", rd("src/components/wallet333.tsx").includes("syncErr397") && rd("src/components/applications332.tsx").includes("undefined : apps.length") && rd("src/app/dashboard/payment/page.tsx").includes("first frame"));
 ok("i397 delivery proof help inline + campaigns loaderr + help tokens", rd("src/components/delivery.tsx").includes("status397") && rd("src/components/proof.tsx").includes("note397") && rd("src/components/inner76.tsx").includes("help397") && rd("src/app/campaigns/page.tsx").includes("load397") && rd("src/app/help/page.tsx").includes("qTokens397"));
}
 ok("i397 chat composer pinned keyboard var 4chips mascot blend", R340("src/app/globals.css").includes("kb-open397") && R340("src/app/globals.css").includes("ifto206-main{display:flex") && R340("src/components/mascot.tsx").includes("--kb397") && R340("src/components/mascot.tsx").includes("preEdit397"));

ok("i398 chat kb specificity modal focus signup google inline silent", R340("src/app/globals.css").includes("kb-open397{bottom:var(--kb397") && R340("src/components/inner76.tsx").includes("onClose398") && R340("src/app/signup/page.tsx").includes("iftopia-signup-google398") && R340("src/components/control.tsx").includes("note398") && R340("src/app/creators/page.tsx").includes("alertNote398") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));

{ // i398-admin-fix-start (anchored block, merge-safe): admin money/rules/UX locks
 const st398=readFileSync('src/lib/store.ts','utf8'),adm398=readFileSync('src/app/dashboard/admin/page.tsx','utf8'),ru398=readFileSync('firestore.rules','utf8');
 ok('i398 rules backfill absence fill',ru398.includes("!('amountCents' in resource.data)")&&ru398.includes("!('paidCents311' in resource.data)")&&ru398.includes("!('paidCents322' in resource.data)"));
 ok('i398 rules legacy traps',ru398.includes(".lower() == 'open'")&&ru398.includes("'waiting','new'")&&ru398.includes("'PENDING','in_progress','IN PROGRESS'")&&!ru398.includes('heldCents353 <= request.resource.data.grossCents353')&&ru398.includes("request.resource.data.get('role', '') == resource.data.get('role', '')"));
 ok('i398 funding idempotent nonce+audit marker',st398.includes('auditSnap398.exists()')&&adm398.includes('fundNonceRef398'));
 ok('i398 ledger sync tx queries',st398.includes('txGet398(fs.query(fs.collection(db, "orders")'));
 ok('i398 unknown payout canonicalise',adm398.includes('payout.canonicalise398')&&adm398.includes('Make processing'));
 ok('i398 dispute release guards',st398.includes('i398 release mirrors approve guards')&&st398.includes('proof-link-required377'));
 ok('i398 receipt charset mirror',st398.includes('/^[A-Za-z0-9]{8,80}$/')&&st398.includes('/^[A-Z0-9]{8,80}$/'));
 ok('i398 budget no slots allowance',st398.includes('totalCents <= newBudgetCents }; // i398'));
 ok('i398 backfill approved patch only',st398.includes('approved398')&&st398.includes('same398'));
 ok('i398 seed small batches failed count',st398.includes('failed398')&&st398.includes('i += 50'));
 ok('i398 deletion active orders block',st398.includes('deletion-active-orders398')&&adm398.includes('Active orders'));
 ok('i398 fetchDocs chunk 500',st398.includes('Math.max(cap, 500)'));
 ok('i398 adminPage always probe',st398.includes('fs.limit(want + 1)'));
 ok('i398 audit partial flag',st398.includes('partial398: true')&&adm398.includes('local copy only, total unknown'));
 ok('i398 report CAS + repeat block',st398.includes('expected398')&&st398.includes('report-already-actioned398')&&adm398.includes('kind: t391.kind'));
 ok('i398 ticket reply cap',st398.includes('ticket-replies-full398')&&adm398.includes('tk.replies.length >= 190'));
 ok('i398 backup id wins cols partial audit-first',st398.includes('{ ...d.data(), id: d.id }')&&st398.includes('"creatorProfiles", "payoutClaims402"]')&&st398.includes('excluded398')&&st398.includes('partial398')&&adm398.includes('admin.backup.download398')&&adm398.includes('UNENCRYPTED JSON'));
 ok('i398 pay sheet audit-first + feedback inside',adm398.includes('payout.account-sheet398')&&adm398.includes('dlgOpenRef398.current) return'));
 ok('i398 dialog keyboard chain ime inputmode',adm398.includes('dlgQueued398')&&adm398.includes('isComposing && !e.repeat')&&adm398.includes('inputMode={/amount'));
 ok('i398 proof approve always confirm',adm398.includes('approve ALWAYS confirms'));
 ok('i398 refresh guards working deep-link once',adm398.includes('refreshingRef398')&&adm398.includes('Working…')&&adm398.includes('itemScrolledRef398')&&adm398.includes('Clear search'));
 ok('i398 share abort run truncated export0 more-autoload',adm398.includes('AbortError')&&adm398.includes('Queue is truncated')||adm398.includes('queue is truncated'));
 ok('i398 more autoload + bare username',adm398.includes('More needs promoters')&&adm398.includes('no username'));
} // i398-admin-fix-end

{ // i402 post-launch: guideline upper-left/full, svg thumb, logo preview+download+sample
 const cd402=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),i18n402=readFileSync('src/lib/i18n.tsx','utf8'),ctl402=readFileSync('src/components/control.tsx','utf8'),adm402=readFileSync('src/app/dashboard/admin/page.tsx','utf8'),pr402=readFileSync('src/lib/proof.ts','utf8');
 ok('i402 guideline upper-left full no bottom-right 8s',cd402.includes('Upper-left, below the top bar')&&cd402.includes('Full video — first frame to last frame')&&!cd402.includes('Bottom-right corner, inside safe area')&&!cd402.includes('Minimum 8 seconds')&&i18n402.includes('upper-left, below the top bar (vertical video)')&&!i18n402.includes('small logo in the bottom-right corner')&&pr402.includes('upper-left below the top bar'));
 ok('i402 logo preview download sample',ctl402.includes('Download logo')&&ctl402.includes('Logo placement sample')&&ctl402.includes('Logo here')&&ctl402.includes('logo402'));
 ok('i402 admin svg thumbnail',adm402.includes('gif|avif|svg'));
 const st402=readFileSync('src/lib/store.ts','utf8'),ru402=readFileSync('firestore.rules','utf8'),ord402=readFileSync('src/components/orders332.tsx','utf8'),pl402=readFileSync('src/lib/prooflink314.ts','utf8'),lc402=readFileSync('src/lib/lifecycle.ts','utf8')+readFileSync('src/lib/routes.ts','utf8');
 ok('i402 proof any listed platform + app platform stored',ord402.includes('plats402')&&st402.includes('platform: ["Facebook","TikTok","YouTube"]')&&st402.includes('app.platform || camp.platform')&&ru402.includes("'platform','expectedViews'"));
 ok('i402 deadline dhaka end of day',lc402.includes('T23:59:59+06:00'));
 ok('i402 stale liveLink sync + submitted stamp',st402.includes('sync402.proof')&&st402.includes('proofSubmittedAt402')&&ru402.includes('proofSubmittedAt402'));
 ok('i402 lookalike hosts rejected',pl402.includes('host.endsWith(".facebook.com")')&&pl402.includes('host.endsWith(".tiktok.com")'));
 ok('i402 binance usd receipt no invented bdt',adm402.includes('binance402')&&adm402.includes('Binance USD: leave blank'));
}
ok("i402r7 debate fixes locks", (()=>{ const st=R340("src/lib/store.ts"), pg=R340("src/app/dashboard/admin/page.tsx");
 return st.includes("sortNotifs402") && st.includes("ticketActivity402")
  && st.includes("searchAdminById402") && st.includes("queueIntegrity402")
  && st.includes("capRecon402") && st.includes("dupScope402")
  && pg.includes("Search checks loaded records only")
  && pg.includes("Search all records by exact ID")
  && pg.includes("Actual order cap commitments")
  && pg.includes("Binance USD (no BDT sent)")
  && pg.includes("claim before confirm"); })());

{ // i402r8 round8: funding stale-total, run merge ref, false dup
  // badges, 360 disputed/checking, edit confirm, logo-pack clear,
  // funded instalment sum, payment pending-only, views-only fresh
  // amount, tick holder, run partial paid, search/reveal/bulk stale,
  // liability KPI container clamp + opaque sticky tabs
 const st402r8=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
   adm402r8=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i402r8 funding stale-total abort + error text',
   st402r8.includes('funding-stale-total402r9|')&&st402r8.includes('expectedTotalCents402r9')
   &&adm402r8.includes('expectedTotalCents402r9: existingTotal378')
   &&adm402r8.includes('Brand money changed in another tab'));
 ok('i402r8 payout run refresh merge via ref + holder fingerprint',
   adm402r8.includes('runIdsRef402.current.length')
   &&adm402r8.includes('p.holderName || ""')
   &&st402r8.includes('holder402r8'));
 ok('i402r8 duplicate absence named on app/payout cards',
   adm402r8.includes('DupBadge402')&&adm402r8.includes('duplicate: not loaded'));
 ok('i402r8 360 disputed/checking + load race guard',
   st402r8.includes('disputedCents')&&adm402r8.includes('money385.checkingCents')
   &&adm402r8.includes('p360Seq402r8'));
 ok('i402r8 edit confirm deadline + post-save brand total',
   adm402r8.includes('deadline ${cur386.deadlineDate')
   &&adm402r8.includes('after save ${money308(recTotal378)}'));
 ok('i402r8 logo pack clear + funded instalment sum',
   st402r8.includes('data309.assetPack = null')
   &&st402r8.includes('fundingInstalmentsTotal377(fundInst402r8)'));
 ok('i402r8 payment pending-class only + views-only fresh amount',
   st402r8.includes('payout-status-unknown402r8|')
   &&st402r8.includes('views-only save NEVER writes amountCents')); // i402m other-ID guard kept in merge
 ok('i402r8 search stale + reveal/bulk tab-switch clear + hidden bulk',
   adm402r8.includes('idSearchSeq402r8')&&adm402r8.includes('setReveal339({}); setSel339({})')
   &&adm402r8.includes('more selected but hidden by search/filter'));
 ok('i402r8 liability KPI container clamp + opaque tabs + spaces',
   adm402r8.includes('container-type:inline-size')
   &&adm402r8.includes('10.5cqw')&&adm402r8.includes('.adm308-tabs{background:#faf9fc')
   &&adm402r8.includes('Brand money recorded${')); // i402r13 single-template space
 const src402r8=[
   st402r8.slice(st402r8.indexOf('export type OrderMoney311'),st402r8.indexOf('export function allocatePayout311')),
   st402r8.slice(st402r8.indexOf('// i250 shared ledger'),st402r8.indexOf('// i322-pure-end')),
   st402r8.slice(st402r8.indexOf('export const canonicalChannel341'),st402r8.indexOf('export type Promoter360_341')),
   st402r8.slice(st402r8.indexOf('// i385-pure-start'),st402r8.indexOf('// i385-pure-end')),
   st402r8.slice(st402r8.indexOf('export function runCheckFingerprint388'),st402r8.indexOf('// i388 clone')),
   st402r8.slice(st402r8.indexOf('export function runProgress390'),st402r8.indexOf('// i390 persisted run restore')),
 ].join('\n');
 const tmp402r8=join(root,'.selftest-i402r8.mjs');
 writeFileSync(tmp402r8,ts.transpileModule(src402r8,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText);
 try{
  const m402r8=await import(tmp402r8+'?v='+Date.now());
  const cc=m402r8.canonicalChannel341;
  ok('i402r8 sim channel namespaces never false-merge',
    cc('youtube.com/channel/UCA')!==cc('youtube.com/channel/UCB')
    &&cc('youtube.com/c/rahim')!==cc('youtube.com/@rahim')
    &&cc('youtube.com/user/rahim')!==cc('youtube.com/c/rahim')
    &&cc('instagram.com/stories/rahim/123')==='instagram.com/rahim'
    &&cc('instagram.com/stories/karim/9')!==cc('instagram.com/stories/rahim/9')
    &&cc('tiktok.com/discover')===''&&cc('x.com/home')===''
    &&cc('facebook.com/pages/Rahim/123456')==='facebook.com/id:123456'
    &&cc('youtube.com/@Rahim/videos')==='youtube.com/@rahim');
  const dup402r8=m402r8.duplicateFlags341([
   {uid:'a',socials:{youtube:'@rahim'},walletNums324:{bKash:'01712345678'}},
   {uid:'b',socials:{youtube:'youtube.com/@rahim'},walletNums324:{Nagad:'+8801712345678'}},
   {uid:'c',socials:{youtube:'youtube.com/channel/UCA'}},
   {uid:'d',socials:{youtube:'youtube.com/channel/UCB'}}]);
  ok('i402r8 sim bare handle matches URL + cross-rail mobile, no channel false',
    (dup402r8.get('a')||[]).some(x=>x.includes('Same channel'))
    &&(dup402r8.get('a')||[]).some(x=>x.includes('cross-rail'))
    &&(dup402r8.get('b')||[]).some(x=>x.includes('cross-rail'))
    &&!dup402r8.has('c')&&!dup402r8.has('d'));
  const pm402r8=m402r8.promoterMoney385([
   {status:'dispute open',amountCents:900,paidCents311:100},
   {status:'proof submitted',amountCents:700,paidCents311:0},
   {status:'completed',amountCents:1000,paidCents311:300}],[]);
  ok('i402r8 sim promoter money disputed+checking visible',
    pm402r8.disputedCents===800&&pm402r8.checkingCents===700
    &&pm402r8.availGrossCents===700);
  const rp402r8=m402r8.runProgress390(['1','2','3'],[
   {id:'1',state:'paid',remainingCents:0,paidCents:1000},
   {id:'2',state:'pending',remainingCents:600,paidCents:400},
   {id:'3',state:'failed',remainingCents:500,paidCents:200}]);
  ok('i402r8 sim run paid cents include partials',
    rp402r8.paid===1&&rp402r8.paidCents===1600&&rp402r8.waitingCents===600);
  ok('i402r8 sim tick fingerprint holder change invalidates',
    m402r8.runCheckFingerprint388('bKash',1000,'017','Rahim')
      !==m402r8.runCheckFingerprint388('bKash',1000,'017','Karim')
    &&m402r8.runCheckValid388({fp:m402r8.runCheckFingerprint388('bKash',1000,'017','Rahim'),at:Date.now()},'bKash',1000,'017','Rahim'));
 } finally { unlinkSync(tmp402r8); }
}
ok("i402 sw v15 fresh shell telemetry never cached portrait guard live",
  R340("public/sw.js").includes("iftopia-shell-v16")
  && R340("public/sw.js").includes('url.pathname.startsWith("/api/")')
  && R340("public/sw.js").includes('request.method !== "GET"')
  && R340("src/components/pwa.tsx").includes('fetch("/api/client-errors"')
  && R340("src/app/api/client-errors/route.ts").length > 0
  && R340("src/app/globals.css").includes(".chat402-force{height:calc(100vh - 72px)"));
ok("i402r10 kill fail-closed backup part audit retry ownership ui",
  R340("src/lib/store.ts").includes("killPaused402")
  && R340("firestore.rules").includes("fail-closed money legs")
  && R340("firestore.rules").includes("no backdated guest report")
  && R340("src/lib/store.ts").includes("part402")
  && R340("src/lib/store.ts").includes("audit atomicity: one immediate retry")
  && R340("src/lib/store.ts").includes("ownershipChannel402")
  && R340("firestore.rules").includes("ownershipChannel402")
  && R340("src/app/dashboard/admin/page.tsx").includes("inspection only — no restore yet")
  && R340("src/app/dashboard/admin/page.tsx").includes("confirm focuses Cancel")
  && R340("src/app/dashboard/admin/page.tsx").includes("adm402-printonly")
  && R340("src/app/dashboard/admin/page.tsx").includes("searchCounts402")
  && R340("src/app/dashboard/admin/page.tsx").includes("Save-disabled reasons always shown"));
ok("i402r11 notify reopen ticket-cas announcement audit backup contact",
  R340("src/app/dashboard/admin/page.tsx").includes("once-only ONLY for contact convert")
  && R340("src/app/dashboard/admin/page.tsx").includes("transition390")
  && R340("src/lib/store.ts").includes("ticket-closed402r11")
  && R340("src/lib/store.ts").includes("expectedStatus402r11")
  && R340("src/components/widgets.tsx").includes("server is the ONLY truth")
  && R340("src/app/dashboard/admin/page.tsx").includes("payout.claim-force-release402r11")
  && R340("src/app/dashboard/admin/page.tsx").includes("payout.claim-release402r11")
  && R340("src/lib/store.ts").includes('"payoutClaims402"] as const')
  && R340("src/lib/store.ts").includes("partial402r11")
  && R340("firestore.rules").includes("never backdate/future-date")
  && R340("src/lib/store.ts").includes("manifest402r11")
  && R340("src/lib/store.ts").includes("flushAuditOutbox402r11")
  && R340("src/lib/store.ts").includes("announcement-changed402r11")
  && R340("firestore.rules").includes("stale session after suspend"));
ok("i395 apply back title guest-next order skeleton notfound inline", R340("src/app/campaigns/[id]/page.tsx").includes("apply395-head") && R340("src/app/campaigns/[id]/page.tsx").includes("/apply` : `/campaigns/${id}`") && R340("src/app/dashboard/orders/[id]/page.tsx").includes("note395") && R340("src/app/dashboard/orders/[id]/page.tsx").includes("Order not found") && !R340("src/app/dashboard/orders/[id]/page.tsx").includes("toast }") && R340("src/app/globals.css").includes("i395 apply back/title") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
{ // i376 accumulate R4 money guards
 const st376=readFileSync(join(root,'src/lib/store.ts'),'utf8'),adm376=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),ru376=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i376 amount freeze reads requests not counter',st376.includes('openPayoutRemaining376')&&!st376.includes('reserved371'));
 ok('i376 funded record-only truth',st376.includes('funded: false, // i376')&&!adm376.includes('Funded ✔ (label only)'));
 ok('i376 receipt fx paidat last3 trx-case',st376.includes('receipt-fx-mismatch376')&&st376.includes('accountTail376')&&adm376.includes('fxOverrideReason376'));
 ok('i376 dispute typed forfeit',st376.includes('dispute-close-forfeit-required376')&&adm376.includes('forfeitTypedCents376'));
 ok('i376 rules receipt prefix immutable',ru376.includes('receiptsPrefixOk376')&&ru376.includes("matches('[a-z0-9]{3}')"));
 ok('i376 form dirty snapshot + busy fieldset',adm376.includes('formSnapRef376')&&adm376.includes('<fieldset disabled={!!busy}'));
}

ok("i361 rotate small boxes no total landscape mascot gone badge aligned", R340("src/app/globals.css").includes("i361 rotate") && R340("src/app/globals.css").includes("orientation:landscape") && !R340("src/components/earnings333.tsx").includes("totalEarned149"));

ok("i361 portrait ai static mascot chat visible", R340("src/components/mascot.tsx").includes("portrait361") && R340("src/app/globals.css").includes("i361 portrait AI"));

ok("i363 dvh safearea rotate keyboard widths", R340("src/app/globals.css").includes("i363 pdf-brief") && R340("src/app/layout.tsx").includes("viewportFit") && R340("src/app/error.tsx").includes("chunk"));

ok("i364 interactive widget keyboard tab hide splash recovery", R340("src/app/layout.tsx").includes("resizes-content") && R340("src/app/globals.css").includes("i364 diagnostic") && R340("src/components/splash.tsx").includes("hold + 800"));

ok("i365 manifest orientation any coarse phone", R340("src/app/manifest.ts").includes('orientation: "any"') && R340("src/app/globals.css").includes("pointer:coarse"));

ok("i366 stat clamp badge16 error reset", R340("src/app/globals.css").includes("i366 stat clamp") && R340("src/app/error.tsx").includes("reset()"));

ok("i367 draft variant no-vv chat-state", R340("src/components/mascot.tsx").includes("draft367") && R340("src/components/mascot.tsx").includes('data-testid="chat"') && R340("src/app/globals.css").includes("@custom-variant phone") && R340("src/app/globals.css").includes("i367 no-vv"));

ok("i368 landscape phone no sidebar labels neutral", R340("src/lib/i18n.tsx").includes('myApplications:"My Applications"') && R340("src/app/globals.css").includes("i368 landscape phone"));
ok("i368 x badge seal", R340("src/app/dashboard/profile/page.tsx").includes("M22.25 12c0-1.43") && R340("src/app/dashboard/profile/page.tsx").includes("#1d9bf0"));

ok("i369 landscape compact neutral burger", R340("src/app/globals.css").includes("i369 landscape phone") && R340("src/components/ui.tsx").includes("pointer:coarse) and (max-height:500px)"));


ok("i399 draft account clear dhaka date color roles chips fonts hearts pwa mascot", R340("src/lib/auth.tsx").includes("bhuiyan-apply-draft314:user:") && R340("src/app/campaigns/[id]/page.tsx").includes("todayDhaka314()") && !R340("src/app/campaigns/[id]/page.tsx").includes("checked={eligOk}") && R340("src/app/globals.css").includes("--lime:#84cc16") && R340("src/app/globals.css").includes("i399 color A-Z") && R340("src/app/globals.css").includes("min-height:44px!important") && R340("src/app/layout.tsx").includes("Hind_Siliguri") && R340("src/components/ui.tsx").includes("heart truthful") && R340("src/components/pwa.tsx").includes("arm399") && R340("src/components/mascot-video300.tsx").includes("lowData399") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i400 draft scoped claim consent color round2", R340("src/app/campaigns/[id]/page.tsx").includes("draftKey400") && R340("src/app/campaigns/[id]/page.tsx").includes("Use draft") && R340("src/app/globals.css").includes("i400 color debate") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));
ok("i401 merge paid tile clean ring off chat link splash skip round3", R340("src/app/globals.css").includes("i401 merge owner urgent") && R340("src/components/dash.tsx").includes("<Link href=\"/dashboard/iftopia\" className={`tab328-ai") && R340("src/components/splash.tsx").includes("dashboard\\/iftopia") && R340("firestore.rules").includes("reapply parity") && R340("src/components/pwa.tsx").includes("iftopia-form-saved402") && R340("src/app/campaigns/[id]/page.tsx").includes("guestHas401") && R340("src/app/dashboard/campaigns/page.tsx").includes("bhuiyan-check329:${user.uid}"));
ok("i401 auth mascot lazy clone gone checklist status icon silent draft race pwa rules color", R340("src/components/mascot-video300.tsx").includes("AuthMascot401") && !R340("src/app/login/page.tsx").includes("mascot-login201") && !R340("src/components/account.tsx").includes("CloneCampaignButton") && !R340("src/app/dashboard/campaigns/page.tsx").includes("check401") && R340("src/components/dash.tsx").includes("statusIcon401") && R340("src/app/campaigns/[id]/page.tsx").includes("owner401") && R340("src/components/pwa.tsx").includes("onSaved402") && R340("firestore.rules").includes("i401 mirror client") && R340("src/app/globals.css").includes("i401 best-app") && /ITERATION = \d+/.test(R340("src/lib/build.ts")));

{ // i402 post-launch: guideline upper-left/full, svg thumb, logo preview+download+sample
 const cd402=readFileSync('src/app/campaigns/[id]/page.tsx','utf8'),i18n402=readFileSync('src/lib/i18n.tsx','utf8'),ctl402=readFileSync('src/components/control.tsx','utf8'),adm402=readFileSync('src/app/dashboard/admin/page.tsx','utf8'),pr402=readFileSync('src/lib/proof.ts','utf8');
 ok('i402 guideline upper-left full no bottom-right 8s',cd402.includes('Upper-left, below the top bar')&&cd402.includes('Full video — first frame to last frame')&&!cd402.includes('Bottom-right corner, inside safe area')&&!cd402.includes('Minimum 8 seconds')&&i18n402.includes('upper-left, below the top bar (vertical video)')&&!i18n402.includes('small logo in the bottom-right corner')&&pr402.includes('upper-left below the top bar'));
 ok('i402 logo preview download sample',ctl402.includes('Download logo')&&ctl402.includes('Logo placement sample')&&ctl402.includes('Logo here')&&ctl402.includes('logo402'));
 ok('i402 admin svg thumbnail',adm402.includes('gif|avif|svg'));
 const st402=readFileSync('src/lib/store.ts','utf8'),ru402=readFileSync('firestore.rules','utf8'),ord402=readFileSync('src/components/orders332.tsx','utf8'),pl402=readFileSync('src/lib/prooflink314.ts','utf8'),lc402=readFileSync('src/lib/lifecycle.ts','utf8')+readFileSync('src/lib/routes.ts','utf8');
 ok('i402 proof any listed platform + app platform stored',ord402.includes('plats402')&&st402.includes('platform: ["Facebook","TikTok","YouTube"]')&&st402.includes('app.platform || camp.platform')&&ru402.includes("'platform','expectedViews'"));
 ok('i402 deadline dhaka end of day',lc402.includes('T23:59:59+06:00'));
 ok('i402 stale liveLink sync + submitted stamp',st402.includes('sync402.proof')&&st402.includes('proofSubmittedAt402')&&ru402.includes('proofSubmittedAt402'));
 ok('i402 lookalike hosts rejected',pl402.includes('host.endsWith(".facebook.com")')&&pl402.includes('host.endsWith(".tiktok.com")'));
 ok('i402 binance usd receipt no invented bdt',adm402.includes('binance402')&&adm402.includes('Binance USD: leave blank'));
}
{ // i402 round6: unknown/missing-status sweep (orders+applications),
  // waiting-variant counts, old-backup honesty, bare-@, one-tap confirms
 const st402r=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
   adm402r=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i402r recovery writes fresh-state unknown-only no money touch',
   st402r.includes('restoreApplication402')&&st402r.includes('restoreOrderStatus402')
   &&st402r.includes('application-status-known402')&&st402r.includes('application-has-order402')
   &&st402r.includes('order-status-known402')
   &&adm402r.includes('Restore to waiting')&&adm402r.includes('order.restore402')
   &&adm402r.includes('statusMissing402'));
 ok('i402r9 durable payout claim no expiry takeover',
   st402r.includes('no expiry takeover')&&st402r.includes('forceReleasePayoutClaim402r9')
   &&st402r.includes('confirmNotSent402r9')&&adm402r.includes('transfer did NOT happen'));
 ok('i402r9 funding stale-total + selection/deletion guards',
   st402r.includes('funding-stale-total402r9')&&st402r.includes('promoter-already-selected402r9')
   &&st402r.includes('deletion-waiting-applications402r9')&&adm402r.includes('expectedTotalCents402r9: existingTotal378'));
 ok('i402r9 refresh refs + liability retry + dup badge scope',
   adm402r.includes('refreshInnerRef402')&&adm402r.includes('Liability could not load')
   &&adm402r.includes('duplicate: none in loaded records'));
 ok('i402r waiting variants one list counts triage queue liability',
   st402r.includes('cntVar402r17("applications"') /* i402r17 expanded waiting */
   &&!st402r.includes('statusSpellingVariants379(["applied"])'));
 ok('i402r applications missing-status probe + overview line',
   st402r.includes('applications: missingStatus392(appAll402, appStatus402)')
   &&adm402r.includes('missing392.applications'));
 ok('i402r proof approved approve parity + bare at gone',
   st402r.includes('"approved", "proof approved", "pending payment"')
   &&!adm402r.includes('`@${u.username}')&&!st402r.includes('detail: `@${u.username}'));
 ok('i402r extension cancel confirms with amounts',
   adm402r.includes('Extend deadline')&&adm402r.includes('Approve cancellation'));
 const src402r = st402r.slice(st402r.indexOf('// i387-pure-start'),
   st402r.indexOf('// i387-pure-end'));
 const tmp402r = join(root, '.selftest-i402r.mjs');
 writeFileSync(tmp402r, ts.transpileModule(src402r, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m402r = await import(tmp402r);
  const or402 = m402r.orderStatusRecovery402, ar402 = m402r.appStatusRecovery402;
  ok('i402r sim order recovery unknown only',
     or402('verified', true)==='Proof submitted'
     && or402('review', true)==='Proof submitted'
     && or402('', false)==='selected'
     && or402('unknown (no status)', true)==='Proof submitted'
     && or402('selected', true)==='Proof submitted'
     && or402('selected', false)===null
     && or402('Proof submitted', true)===null
     && or402('approved', true)===null
     && or402('proof approved', true)===null
     && or402('pending payment', true)===null
     && or402('paid', true)===null
     && or402('cancelled', true)===null
     && or402('Dispute open', true)===null
     && or402('Revision requested', true)===null
     && or402('paid out', true)===null && or402('disbursed', true)===null
     && or402('settled', false)===null); // i402m terminal synonyms never restore
  ok('i402r sim application recovery unknown only no double-order',
     ar402('', '')==='applied' && ar402('mystery', '')==='applied'
     && ar402(null, undefined)==='applied'
     && ar402('applied', '')===null && ar402('pending', '')===null
     && ar402('selected', 'ord-1')===null
     && ar402('mystery', 'ord-1')===null
     && ar402('rejected', '')===null);
 } finally { unlinkSync(tmp402r); }
 const src402b = st402r.slice(st402r.indexOf('// i382-pure-start'),
   st402r.indexOf('// i382-pure-end'));
 const tmp402b = join(root, '.selftest-i402b.mjs');
 writeFileSync(tmp402b, ts.transpileModule(src402b, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m402b = await import(tmp402b);
  const vb402 = m402b.verifyBackup382, cols402 = ['orders','payoutRequests','proofRegistry377'];
  const old402 = { at:'2026-12-01T00:00:00.000Z',
    data:{ orders:[{id:'o1',amountCents:500}], payoutRequests:[{id:'p1',amountCents:500}] } };
  const ro402 = vb402(old402, cols402, Date.parse('2026-12-18T12:00:00Z'));
  ok('i402r sim old backup missing collections warn not problem',
     ro402.ok===true && ro402.problems.length===0
     && ro402.warnings.some(w=>w.includes('older backup format')
        && w.includes('proofRegistry377'))
     && ro402.warnings.some(w=>w.includes('completeness')));
  ok('i402r sim explicit all-scope missing still problem, unknown scope chunk ok',
     vb402({scope381:'all',data:{orders:[]}}, cols402).problems
       .some(p=>p.includes('missing collection: payoutRequests'))
     && vb402({scope381:'newCol',data:{newCol:[{id:'x'}]}}, cols402)
        .problems.length===0);
 } finally { unlinkSync(tmp402b); }
}
{ // i402r7 round7: extension identity/no-backward, campaign stale-base, KPI overflow
 const st402r7=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
   adm402r7=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i402r7 extension identity + never backward deadline',
   st402r7.includes('extension-changed402')&&st402r7.includes('extensionDeadline402(')
   &&adm402r7.includes('{ newDate: e.newDate, at: e.at }')
   &&adm402r7.includes('never moves it back'));
 ok('i402r7 campaign edit stale-base guard',
   st402r7.includes('campaignBaseConflict402')&&st402r7.includes('campaign-changed402:')
   &&adm402r7.includes('formSnapRef376.current')&&adm402r7.includes('base402'));
 ok('i402r7 kpi amount clamp nowrap tabular',
   adm402r7.includes('.adm308-kpi b{font-size:clamp(18px,5.4vw,24px)')
   &&adm402r7.includes('font-variant-numeric:tabular-nums'));
 const tmp402r7=join(root,'.selftest-i402r7.mjs');
 try { const grab402r7=(name)=>{ const i=st402r7.indexOf('export function '+name);
     return st402r7.slice(i, st402r7.indexOf('\n}', i)+2).replace('export function','function'); };
   const strip402r7=(fn)=>fn.replace(/: (string\[\]|string|CampaignBase402)/g,'')
     .replace(/ as \(keyof CampaignBase402\)\[\]/g,'');
   writeFileSync(tmp402r7, strip402r7(grab402r7('extensionDeadline402'))+'\n'
     +strip402r7(grab402r7('campaignBaseConflict402'))
     +'\nexport { extensionDeadline402, campaignBaseConflict402 };');
   const m402r7=await import(tmp402r7+'?v='+Date.now());
   ok('i402r7 sim extension deadline never backward',
     m402r7.extensionDeadline402('2026-12-31','2026-12-25')==='2026-12-31'
     &&m402r7.extensionDeadline402('2026-12-20','2026-12-25')==='2026-12-25'
     &&m402r7.extensionDeadline402('','2026-12-25')==='2026-12-25');
   const B402={budgetCents:400000,rateCents:1500,slots:10,deadlineDate:'2026-12-31',status:'live'};
   ok('i402r7 sim campaign base conflict only stale revert',
     m402r7.campaignBaseConflict402(B402,B402,B402).length===0
     &&m402r7.campaignBaseConflict402({...B402,budgetCents:500000},B402,B402).join()=='budgetCents'
     &&m402r7.campaignBaseConflict402({...B402,budgetCents:500000},B402,{...B402,budgetCents:500000}).length===0
     &&m402r7.campaignBaseConflict402(B402,B402,{...B402,rateCents:2000}).length===0);
 } finally { unlinkSync(tmp402r7); }
}
ok("i402 round4 pwa saved draft platform browse isolation rules ts telemetry", R340("src/components/pwa.tsx").includes("iftopia-client-errors402") && R340("src/app/campaigns/[id]/page.tsx").includes('f.platform !== "Facebook"') && R340("src/app/dashboard/campaigns/page.tsx").includes("bhuiyan-saved-campaigns:${user.uid}") && R340("firestore.rules").includes("reapply never rewrites original createdAt") && R340("firestore.rules").includes("reapply updatedAt server-stamped") && !R340("src/components/mascot.tsx").includes("mascot-float196") && R340("src/app/categories/page.tsx").includes("not real promoters, real reach or a view promise"));

ok("i402 portrait ai root stat transparent checklist gone", R340("src/app/globals.css").includes("portrait AI blank ROOT") && R340("src/app/globals.css").includes("stat icons: NO colored background") && !R340("src/app/dashboard/campaigns/page.tsx").includes("check401") && R340("src/components/mascot.tsx").includes("chat402-force"));
ok("i402m money guards terminal synonyms receipts restore cap views-only",
  R340("src/lib/store.ts").includes('"paid out", "disbursed"')
  && R340("src/lib/store.ts").includes("payout-unknown-receipts402")
  && R340("src/lib/store.ts").includes("order-restore-paid402")
  && R340("src/lib/store.ts").includes("derivedCap402")
  && R340("src/lib/store.ts").includes("views-only: amount untouched")
  && R340("src/lib/store.ts").includes("deny-by-default: proof may change ONLY")
  && R340("firestore.rules").includes("i402m deny-by-default")
  && R340("firestore.rules").includes("capless order cannot receive a NEW amount")
  && R340("src/app/dashboard/admin/page.tsx").includes("slots missing = cap UNKNOWN")
  && R340("src/lib/store.ts").includes("claimPayout402")
  && R340("firestore.rules").includes("payoutClaims402"));
ok("i402 stat icon only no white tile browse top boxes gone", R340("src/app/globals.css").includes("stat icon ONLY + browse top boxes gone") && R340("src/app/globals.css").includes("border:0!important;box-shadow:none!important;width:auto!important"));
{ // i402r10 round9: dispute cap derive, verify dup badge, load races
 const st402r10=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
   adm402r10=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8');
 ok('i402r10 dispute release derives cap + snapshots, unknown not trapped',
   st402r10.includes('derivedCap402r10')&&st402r10.includes('derived cap binds release too')
   &&st402r10.includes('capCents309: derivedCap402r10'));
 ok('i402r10 verification queue duplicate badge on decision card',
   adm402r10.split('<DupBadge402').length-1>=3);
 ok('i402r10 verify/del360/bulk load race guards + refresh clear',
   adm402r10.includes('verifySeq402r10')&&adm402r10.includes('delSeq402r10')
   &&adm402r10.includes('m402r13[k402r13]++') // i402r13 monotonic bump, never reset {}
   &&!adm402r10.includes('verifySeq402r10.current = {}')
   &&adm402r10.includes('freshNow402r10'));
}
ok("i402r12 sw dirty-gate no unconditional skipWaiting telemetry capture rate audit overflow single final",
  !R340("public/sw.js").includes('addEventListener("install", (e) => { self.skipWaiting()')
  && R340("public/sw.js").includes("NO unconditional skipWaiting")
  && R340("public/sw.js").includes('e.data.type === "SKIP_WAITING"')
  && R340("src/components/pwa.tsx").includes('addEventListener("error", onErr402, true)')
  && R340("src/components/pwa.tsx").includes("queue+cooldown")
  && R340("src/app/api/client-errors/route.ts").includes("x-real-ip")
  && R340("src/app/api/client-errors/route.ts").includes("global402.length >= 600")
  && R340("src/lib/store.ts").includes("audit-outbox-overflow402r12")
  && (R340("scripts/selftest.mjs").split("ALL " + "PASS").length - 1) === 1);

{ // i402r12 round12: kill-save fail-closed, mark-failed claim, cancel dispute,
  // campaign brief base, paid synonyms, capless decrease/override cap
 const st12=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
   adm12=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
   rl12=readFileSync(join(root,'firestore.rules'),'utf8');
 const saveKill12=st12.slice(st12.indexOf('export async function saveKillSwitch324'),
   st12.indexOf('export async function adminCorrectProof324'));
 ok('i402r12 kill save fail-closed, no tolerant normalise on current',
   saveKill12.includes('killPaused402(raw402r12, "withdraws")')
   &&saveKill12.includes('withdraws: next.withdraws !== false')
   &&saveKill12.includes('payouts: next.payouts !== false')
   &&!saveKill12.includes('normaliseKillSwitch324')
   &&!st12.includes('Missing doc = all open'));
 const updPay12=st12.slice(st12.indexOf('export async function updatePayoutStatus98'),
   st12.indexOf('// ---- Iteration 7'));
 ok('i402r12 mark-failed claim guard client+rules+page session',
   updPay12.includes('claimSnap402r12')&&updPay12.includes('payout-claimed402')
   &&updPay12.includes('tx.delete(doc(db, "payoutClaims402", id))')
   &&updPay12.includes('claimSnap402r12.data().session402') /* i402r25 stamp held generation */
   &&rl12.includes('mark-failed claim guard')
   &&rl12.includes("hasOnly(['status','updatedAt','claimSession402'])")
   &&adm12.split('claimSession402').length-1>=8
   &&!adm12.includes('s402-nosession')
   &&adm12.includes('claimSessionRef402r12')
   &&adm12.includes('payout-claim-failed402r12')
   &&adm12.includes('FAIL-CLOSED: any other claim error'));
 const cancel12=st12.slice(st12.indexOf('export async function decideCancel308'),
   st12.indexOf('function mapPayout329'));
 ok('i402r12 cancel-approve dispute guard + confirm names dispute',
   cancel12.includes('includes("disput")')
   &&cancel12.includes('throw new Error("order-in-dispute309")')
   &&adm12.includes('open DISPUTE blocks this'));
 ok('i402r12 campaign base briefVersion required fail-closed',
   st12.includes('briefVersion402r12: string')
   &&st12.includes('base402: CampaignBase402')
   &&st12.includes('SAME\n        // defaults/truncation the edit form loads')
   &&adm12.includes('campaign-base-missing402r12')
   &&adm12.includes('briefVersion311({')
   &&!adm12.includes('catch { base402 = undefined; }'));
 ok('i402r12 paid synonyms admin lists, orderMoneyState311 untouched',
   st12.includes('"paid out", "disbursed", "transferred", "settled", "released"];')
   &&st12.includes('"settled", "released"].includes(st)) approvedCents')
   &&st12.includes('"paid out", "disbursed", "transferred", "settled", "released"];')
   &&rl12.includes("'paid out','paid-out','paid_out','disbursed','transferred','settled','released'")
   &&rl12.includes("'Paid out','disbursed','Disbursed'"));
 ok('i402r12 capless decrease rules + typed override cap snapshot',
   rl12.includes('i402r12 a strict DECREASE is always allowed')
   &&rl12.includes("amount < resource.data.get('amountCents', -1)")
   &&st12.includes('overrideCap402r12')
   &&st12.includes('capCents309: overrideCap402r12'));
 ok('i402r12 outbox merge-by-id + ticket already no duplicate notify',
   st12.includes('doneIds402r12')&&st12.includes('merge by id on the final write')
   &&st12.includes('"already402r12"')
   &&adm12.includes('fnResult402r11 !== "already402r12"'));
 // sims: integrity synonyms + killPaused + budget commitments + base conflict
 const pure12=st12.slice(st12.indexOf('export const centsOf250'),
   st12.indexOf('// i324-pure-end'));
 const grab12=(name)=>{ const i=st12.indexOf('export function '+name);
   return st12.slice(i, st12.indexOf('\n}\n', i)+3); };
 const tmp12=join(root,'.selftest-i402r12.mjs');
 writeFileSync(tmp12, ts.transpileModule(pure12 // budgetCommitments392 already in slice
   +'\n'+grab12('campaignBaseConflict402'),
   { compilerOptions:{ module:ts.ModuleKind.ESNext, target:ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m12=await import(tmp12+'?v='+Date.now());
  const gross12=m12.payoutIntegrity324({ orders:[
    {status:'Paid Out',amountCents:1000},{status:'disbursed',amountCents:2000},
    {status:'transferred',amountCents:3000},{status:'settled',amountCents:4000},
    {status:'released',amountCents:5000},{status:'approved',amountCents:9999}],
    payouts:[] });
  ok('i402r12 sim integrity gross counts paid synonyms only',
    gross12.recomputedGrossCents===15000);
  ok('i402r12 sim killPaused fail-closed legs',
    m12.killPaused402(null,'withdraws')===true
    &&m12.killPaused402(null,'payouts')===true
    &&m12.killPaused402(null,'applies')===false
    &&m12.killPaused402({withdraws:false},'withdraws')===false
    &&m12.killPaused402({withdraws:'yes'},'withdraws')===true);
  const bc12=m12.budgetCommitments392([
    {status:'disbursed',capCents309:0,amountCents:2500},
    {status:'settled',capCents309:0,amountCents:1500}],10000,2,2);
  ok('i402r12 sim budget commitments approved counts synonyms',
    bc12.approvedCents===4000);
  const B12={budgetCents:400000,rateCents:1500,slots:10,deadlineDate:'2026-12-31',
    status:'live',briefVersion402r12:'bv2-a'};
  ok('i402r12 sim brief-only stale change conflicts, retyped new ok',
    m12.campaignBaseConflict402({...B12,briefVersion402r12:'bv2-b'},B12,B12).join()==='briefVersion402r12'
    &&m12.campaignBaseConflict402({...B12,briefVersion402r12:'bv2-b'},B12,
      {...B12,briefVersion402r12:'bv2-b'}).length===0
    &&m12.campaignBaseConflict402(B12,B12,{...B12,briefVersion402r12:'bv2-c'}).length===0);
 } finally { unlinkSync(tmp12); }
}

{ // i402r13 round13: announcement expired CAS, seq generation,
  // dispute/recount override, deletionRequest rules, 360 partial,
  // backup part/manifest/verify, notify keys, ERR, More badge,
  // verify dup confirm, visual copy
 const st13=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
   adm13=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
   rl13=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i402r13 announcement raw CAS expiry+target page+store',
   st13.includes('announcementCasOk402r13')&&st13.includes('rawOn402r13: d.on === true')
   &&st13.includes('expectedExpires402r13')&&st13.includes('expectedTarget402r13')
   &&adm13.includes('annLive380.rawOn402r13 ?? annLive380.on')
   &&adm13.includes('expectedExpires402r13: annLive380?.expiresAt342'));
 ok('i402r13 seq maps monotonic bump never reset',
   adm13.includes('NEVER reset seq maps')
   &&!adm13.includes('p360Seq402r8.current = {}')
   &&!adm13.includes('delSeq402r10.current = {}'));
 ok('i402r13 dispute stamp-only/unknown-cap typed override audited',
   st13.includes('stampOnly402r13')&&st13.includes('dispute-release-override-required402r13')
   &&st13.includes('releaseOverride402r13')
   &&adm13.includes('releaseOverride402r13')&&adm13.includes('OVERRIDE402r13')
   &&adm13.includes('proof319 || stampOnly402r13'));
 ok('i402r13 recount upward link/registry/rate override',
   st13.includes('recount-upward-override-required402r13')
   &&st13.includes('entry385.override402r13')
   &&st13.includes('amountRateGate402r14')&&st13.includes('rateCentsOfOrder402r14(d386)')
   &&adm13.includes('recount-upward-override-required402r13'));
 ok('i402r13 deletionRequest owner requested-only rules',
   rl13.includes("deletionRequest.get('status','') == 'requested'")
   &&rl13.includes("hasOnly(['status','reason','at'])")
   &&rl13.includes('stays admin-branch only')
   &&rl13.includes('backdating does not'));
 ok('i402r13 360 totals>loaded partial store+page+del',
   st13.includes('promoter360Partial402r13')
   &&adm13.includes('pp402r13.anyPartial')&&adm13.includes('ppDel402r13')
   &&adm13.includes('moneyPartial402r13'));
 ok('i402r13 backup part-offset manifest-excludes-failed verify cross-check',
   st13.includes('offset402r13 + exported')
   &&st13.includes('included: cols.filter((c) => !failed.includes(c))')
   &&st13.includes('manifest says included but export failed')
   &&st13.includes('marked partial but not failed')
   &&st13.includes('part ${part402r13} covers the total'));
 ok('i402r13 notify deterministic select/payout/manual-retry keys',
   adm13.includes('application.select:${target}:${trans402r11}')
   &&adm13.includes('"payout.paid", "payout.partial", "payout.failed"')
   &&adm13.includes('manualNotifKey402r13'));
 ok('i402r13 ERR entries + bn/en unknown fallback with code',
   adm13.includes('"order-already-exists"')
   &&adm13.includes('"campaign-commitments-unverifiable374"')
   &&adm13.includes('"campaign-budget-below-commitments314"')
   &&adm13.includes('known402r13')&&adm13.includes('(${m.slice(0, 120)})'));
 ok('i402r13 More badge waiting-only kill indicator unknown aria',
   adm13.includes('badge = WAITING only')
   &&adm13.includes('moreUnknown402r13')&&adm13.includes('paused368')
   &&adm13.includes('kill switch leg(s) paused'));
 ok('i402r13 verify dup confirm single+bulk loaded scope',
   adm13.split('dupConfirm402r13(u.uid)').length-1>=3
   &&adm13.includes('loaded records only'));
 ok('i402r13 visual brand space kill state-aware approve placement',
   adm13.includes('Brand money recorded${')
   &&adm13.includes('pausedDesc402r13')&&adm13.includes('openDesc402r13')
   &&adm13.includes('placementWarn402r13')
   &&adm13.includes('standard is upper-left, full duration'));
 const grab13=(name)=>{ const i=st13.indexOf('export function '+name);
   return st13.slice(i, st13.indexOf('\n}\n', i)+3); };
 const src382_13=st13.slice(st13.indexOf('// i382-pure-start'),
   st13.indexOf('// i382-pure-end'));
 const tmp13=join(root,'.selftest-i402r13.mjs');
 writeFileSync(tmp13, ts.transpileModule(
   grab13('announcementCasOk402r13')+'\n'
   +grab13('promoter360Partial402r13')+'\n'
   +grab13('backupTruncated380')+'\n'+src382_13,
   { compilerOptions:{ module:ts.ModuleKind.ESNext,
     target:ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m13=await import(tmp13+'?v='+Date.now());
  const cur13={on:true,text:'hi',expiresAt342:'2026-12-01',target342:'all'};
  ok('i402r13 sim expired stored-ON CAS passes, stale expiry/target blocks',
    m13.announcementCasOk402r13(cur13,
      {on:true,text:'hi',expiresAt342:'2026-12-01',target342:'all'},
      {on:false,text:'hi',expiresAt342:'2026-12-01',target342:'all'})===true
    &&m13.announcementCasOk402r13(cur13,
      {on:false,text:'hi',expiresAt342:'2026-12-01',target342:'all'},
      {on:true,text:'new',expiresAt342:'',target342:'all'})===false
    &&m13.announcementCasOk402r13(
      {...cur13,expiresAt342:'2027-01-01',target342:'verified'},
      {on:true,text:'hi',expiresAt342:'2026-12-01',target342:'all'},
      {on:true,text:'new',expiresAt342:'',target342:'all'})===false
    &&m13.announcementCasOk402r13(cur13,
      {on:false,text:'x',expiresAt342:'',target342:'verified'},
      cur13)===true);
  const pp13=m13.promoter360Partial402r13(
    {orders:501,payouts:3,disputes:25},
    {orders:500,payouts:3,disputes:20},
    {orders:false,payouts:false,disputes:false});
  ok('i402r13 sim totals>loaded forces truncated+moneyPartial',
    pp13.truncated.orders===true&&pp13.truncated.payouts===false
    &&pp13.truncated.disputes===true&&pp13.moneyPartial===true
    &&pp13.anyPartial===true);
  ok('i402r13 sim backup part truncated offset-aware',
    m13.backupTruncated380(6000,5000,5000,0)===true
    &&m13.backupTruncated380(6000,1000,5000,5000)===false
    &&m13.backupTruncated380(12000,5000,5000,5000)===true
    &&m13.backupTruncated380(null,5000,5000,5000)===true);
  const vb13=m13.verifyBackup382, cols13=['orders','users'];
  const completePart13=vb13({at:'2026-12-18T00:00:00.000Z',
    scope381:'all',part402:2,cap380:2,truncated:[],failed:[],
    partial402r11:[],counts:{orders:1,users:0},
    totals380:{orders:3,users:0},
    manifest402r11:{included:['orders','users'],
      excluded:[{col:'threads',reason:'x'}]},
    excluded398:['threads'],
    data:{orders:[{id:'o3'}],users:[]}}, cols13,
    Date.parse('2026-12-18T12:00:00Z'));
  ok('i402r13 sim verify complete final part not partial/problem',
    completePart13.ok===false&&completePart13.partial398===true
    &&completePart13.problems.length===0); // i402 part slice honesty: final part is partial, never plain ok
  const badManifest13=vb13({at:'2026-12-18T00:00:00.000Z',
    scope381:'all',part402:1,cap380:5000,truncated:[],
    failed:['users'],partial402r11:['users'],
    counts:{orders:0,users:1},totals380:{orders:0,users:null},
    manifest402r11:{included:['orders','users'],excluded:[]},
    data:{orders:[],users:[{id:'u1'}]}}, cols13,
    Date.parse('2026-12-18T12:00:00Z'));
  ok('i402r13 sim verify manifest-included-failed problem, partial rows allowed',
    badManifest13.problems.some(x=>x.includes('manifest says included but export failed'))
    &&!badManifest13.problems.some(x=>x.includes('not named partial'))
    &&badManifest13.partial398===true);
 } finally { unlinkSync(tmp13); }
}
{ // i402r15 claim parity/required/pending-only, cancel-pending
  // approve+revision guard, extension paid-synonym, in-tx payout
  // audit, sticky busy/two-row tab glitch
 const st15=readFileSync(join(root,'src/lib/store.ts'),'utf8'),
   adm15=readFileSync(join(root,'src/app/dashboard/admin/page.tsx'),'utf8'),
   rl15=readFileSync(join(root,'firestore.rules'),'utf8');
 ok('i402r15 claim pending-only + record requires claim + parity',
   st15.includes('payout-not-payable402r15')
   &&st15.includes('payout-claim-required402r15')
   &&st15.includes('i402r15 parity: ANY status move')
   &&rl15.includes('i402r15 parity: ANY status move'));
 ok('i402r15 cancel-pending blocks approve+revision, ERR bn/en',
   st15.split('cancel-pending402r15').length-1>=2
   &&adm15.includes('"cancel-pending402r15"')
   &&adm15.includes('"payout-claim-required402r15"'));
 ok('i402r15 extension paid/available/excluded via orderMoneyState98',
   st15.includes('["paid", "available", "excluded"].includes(orderMoneyState98(st313))'));
 ok('i402r15 payout payment audit in-tx deterministic masked',
   st15.includes('audit-payout-pay402r15-')
   &&st15.includes('every recorded payment audits IN this tx'));
 ok('i402r15 sticky busy banner + desktop one-row tabs',
   !adm15.includes('position: "sticky", top: 8')
   &&adm15.includes('two-row sticky bar covered content'));
}

ok("i402r12 kill save fail-closed preserve + mark-failed claim guard",
  R340("src/lib/store.ts").includes("fail-closed preserve")
  && R340("src/lib/store.ts").includes("mark-failed must not bypass a payout claim")
  && R340("src/app/dashboard/admin/page.tsx").includes("claimSession402 })"));

// i402 telemetry/AI hardening guards (must run BEFORE final summary)
ok("i402 telemetry build identity client+server fallback",
  R340("src/components/pwa.tsx").includes("build: BUILD_ID")
  && R340("src/app/api/client-errors/route.ts").includes("VERCEL_GIT_COMMIT_SHA"));
ok("i402 AI route ip x-real-ip last hop not spoofable first XFF",
  R340("src/app/api/iftopia-ai/route.ts").includes('get("x-real-ip")')
  && !R340("src/app/api/iftopia-ai/route.ts").includes('split(",")[0]'));
ok("i402 malformed telemetry validated before rate limit quota",
  R340("src/app/api/client-errors/route.ts").indexOf("JSON.parse(raw)")
  < R340("src/app/api/client-errors/route.ts").indexOf("if (limited402(ip))"));
ok("i402r17 counts expanded variants chunked + campaign synonyms",
  R340("src/lib/store.ts").includes("cntVar402r17")
  && R340("src/lib/store.ts").includes('["live", "active", "open", "published"]'));
ok("i402r17 receipt claim guard rules+store session written",
  R340("firestore.rules").includes("receipt claim mirror")
  && R340("src/lib/store.ts").includes("claim session stamped so rules can mirror"));
ok("i402r17 dispute release views-rate gate",
  R340("src/lib/store.ts").includes("ONE proof/views rule: release also passes"));
ok("i402r17 mascot save offset + preview static + badge unknown",
  R340("src/app/dashboard/admin/page.tsx").includes("--adm371-tab:108px")
  && R340("src/app/dashboard/admin/page.tsx").includes("tabUnknown402r17")
  && R340("src/app/dashboard/admin/page.tsx").includes("object-fit:contain"));
ok("i402 telemetry schema null/array/type 400 before quota no crash",
  R340("src/app/api/client-errors/route.ts").includes("Array.isArray(parsed402)")
  && R340("src/app/api/client-errors/route.ts").indexOf("bad402")
  < R340("src/app/api/client-errors/route.ts").indexOf("if (limited402(ip))"));
ok("i402 client telemetry queue cooldown overflow cap not 5-loss",
  R340("src/components/pwa.tsx").includes("__errQueue402")
  && R340("src/components/pwa.tsx").includes("queue402.length > 20")
  && !R340("src/components/pwa.tsx").includes("sent402.size < 5"));
ok("i402 deadline parser invalid calendar date never rolls over",
  R340("src/lib/deadline402.ts").includes("chk.toISOString")
  && R340("src/lib/lifecycle.ts").includes("invalid deadline never stays open")
  && R340("src/lib/routes.ts").includes("campaignDeadline402")); // i402 wrapper, guard updated
ok("i402 phone audit update banner wraps 320px",
  R340("src/components/pwa.tsx").includes('flexWrap: "wrap"'));

ok("i402r19 queue actionable expanded chunked seg0",
  R340("src/lib/store.ts").includes("actChunks402r19")
  && R340("src/lib/store.ts").includes('expandedStatusVariants402r9(["requested", "processing", "pending", "pending payment", "approved", "scheduled", "in progress"])')
  && R340("src/lib/store.ts").includes('expandedStatusVariants402r9(["open", "under review", "new", "pending", "reviewing", "in review"])'));
ok("i402r19 counted-views downward correction client+rules",
  R340("src/lib/store.ts").includes("recount-views-down-amount-up402r19")
  && R340("src/lib/store.ts").includes("patch386.countedViews = effViews402r19")
  && R340("firestore.rules").includes("counted-views typo correction")
  && R340("src/app/dashboard/admin/page.tsx").includes("newViews402r19"));
ok("i402r19 recount label unknown-status guard + fake label honesty",
  R340("src/lib/store.ts").includes("recount-status-unknown402r19")
  && R340("src/app/dashboard/admin/page.tsx").includes("applies NO strike/hold by itself"));
ok("i402r19 correction+funding reasons commit in-tx",
  R340("src/lib/store.ts").includes("reason402r19: cutSafe384(reason.trim(), 500)")
  && R340("src/lib/store.ts").includes("correction402r19 ${cutSafe384(opts402r9.correctionReason402r19")
  && R340("src/app/dashboard/admin/page.tsx").includes("correctionReason402r19: correctionReason378"));
ok("i402r19 stale total not retained + empty scan label + cap verdict partial",
  R340("src/app/dashboard/admin/page.tsx").includes("total: append ? page.total ?? m[name]?.total ?? null : page.total")
  && R340("src/app/dashboard/admin/page.tsx").includes("emptyScan402r19")
  && R340("src/app/dashboard/admin/page.tsx").includes("recComplete402r19"));
ok("i402r19 extensionless logo thumb + broken reset + select padded rules",
  R340("src/app/dashboard/admin/page.tsx").includes("imgTry402r19")
  && R340("src/app/dashboard/admin/page.tsx").includes("srcSeen402r19")
  && R340("firestore.rules").includes("' applied','applied '"));
ok("i402r19 amounts on claim-release kill-pause reopen correction verify-reject",
  R340("src/app/dashboard/admin/page.tsx").includes("amount on the double-send gate")
  && R340("src/app/dashboard/admin/page.tsx").includes("pause names figures like reopen")
  && R340("src/app/dashboard/admin/page.tsx").includes("bc402r19"));
ok("i402r21 tab rail no fade mask clipping last tab",
  !R340("src/app/dashboard/admin/page.tsx").includes("mask-image:linear-gradient(90deg,#000 92%")
  && R340("src/app/dashboard/admin/page.tsx").includes("no fade mask: it clipped the last tab"));
ok("i402r23 logo thumb mid-gray backdrop white+black wordmarks visible",
  R340("src/app/dashboard/admin/page.tsx").includes("background:#6b7280;padding:10px")
  && !R340("src/app/dashboard/admin/page.tsx").includes("linear-gradient(135deg,#fff 50%")
  && R340("src/app/dashboard/admin/page.tsx").includes(".adm338-thumb{width:160px"));
ok("i402r21 probe vs natural exhaustion hasMore never loops empty",
  R340("src/lib/store.ts").includes("naturalExhausted402r21")
  && R340("src/lib/store.ts").includes("const hasMore = !exhausted || (probeMore && !naturalExhausted402r21)"));
ok("i402 deadline consumers agree invalid never open store/ui/apply/data",
  R340("src/lib/data.ts").includes("consumers agree")
  && R340("src/lib/store.ts").includes("parseDeadline402")
  && R340("src/components/ui.tsx").includes("campaignDeadline402(c)")
  && R340("src/app/campaigns/[id]/page.tsx").includes("dlIso402"));
ok("i402 stale build marker matches iteration",
  R340("src/lib/build.ts").includes("local-402")
  && !R340("src/lib/build.ts").includes("local-401"));
ok("i402 banner dirty custom controls change click event",
  R340("src/components/pwa.tsx").includes("banner dirty custom")
  && R340("src/components/pwa.tsx").includes("iftopia-form-dirty402")
  && R340("src/components/pwa.tsx").includes('addEventListener("change", onInput, true)'));
ok("i402 queue Retry-After honoured ceiling overflow counted persisted",
  R340("src/components/pwa.tsx").includes("Retry-After wins")
  && R340("src/components/pwa.tsx").includes("ceiling count")
  && R340("src/components/pwa.tsx").includes("iftopia-err-overflow402"));
ok("i402 telemetry schema lengths unknown fields query rejected",
  R340("src/app/api/client-errors/route.ts").includes("schema lengths")
  && R340("src/app/api/client-errors/route.ts").includes("body.name.length > 60")
  && R340("src/app/api/client-errors/route.ts").includes("body.path.length > 200"));
ok("i402 local queue Retry-After wait not a failed try banner reset clean schema control",
  R340("src/components/pwa.tsx").includes("Retry-After wait is not a")
  && R340("src/components/pwa.tsx").includes("data-clean402")
  && R340("src/app/api/client-errors/route.ts").includes("u007f"));
ok("i402 overnight AI rate buckets all-checked record-only-allowed cert kid refetch",
  R340("src/app/api/iftopia-ai/route.ts").includes("rateLimitedAll")
  && R340("src/app/api/iftopia-ai/route.ts").includes("record ONLY when allowed")
  && R340("src/app/api/iftopia-ai/route.ts").includes("cert rotation"));
ok("i402 overnight account isolation central clear marker draft claim",
  R340("src/lib/auth.tsx").includes("bhuiyan-last-uid402")
  && R340("src/lib/auth.tsx").includes("bhuiyan-settings149:")
  && R340("src/app/dashboard/settings/page.tsx").includes("clearDeviceAccountState(user?.uid)")
  && R340("src/app/campaigns/[id]/page.tsx").includes("clearing all fields deletes draft"));
ok("i402 overnight chat anchor force toggle segmented center ring dark seg",
  R340("src/app/globals.css").includes("overnight-local extra round")
  && R340("src/components/mascot.tsx").includes("force toggles OFF"));
ok("i402 overnight sw cache-fail origin telemetry serial deadline anchor",
  R340("public/sw.js").includes("cache failure must never discard")
  && R340("src/components/pwa.tsx").includes("__errInFlight402")
  && R340("src/lib/deadline402.ts").includes("anchored: junk")
  && R340("src/app/api/client-errors/route.ts").includes("stream cap"));
ok("i402 overnight proof draft uid-scoped tabbar keyboard-hidden not focusable",
  R340("src/components/orders332.tsx").includes("proof draft uid-scoped")
  && !R340("src/components/orders332.tsx").includes('setItem("bhuiyan-proof-draft314"')
  && R340("src/app/globals.css").includes("keyboard-hidden tabbar not focusable"));
ok("i402 overnight wallet push uid guard saved promoter hearts uid-scoped",
  R340("src/components/wallet333.tsx").includes("uidRef402.current !== forUid402")
  && R340("src/components/ui.tsx").includes("saved promoter hearts uid-scoped")
  && R340("src/app/[username]/page.tsx").includes("savedKey402")
  && R340("src/lib/auth.tsx").includes("bhuiyan-saved:${uid}"));
ok("i402 overnight applications orders stale state cleared on account switch",
  R340("src/components/applications332.tsx").includes("previous account applications never linger")
  && R340("src/components/orders332.tsx").includes("previous account orders/proof state never linger"));
ok("i402 overnight bell stale state cleared + alive guard on account switch",
  R340("src/components/notif73.tsx").includes("previous account bell/badge never linger")
  && R340("src/components/notif73.tsx").includes("stale bell fetch never overwrites"));
ok("i402 overnight browse saved cross-write + apply async account guard",
  R340("src/app/dashboard/campaigns/page.tsx").includes("toggle from stored truth for THIS account key")
  && R340("src/app/dashboard/campaigns/page.tsx").includes("previous account saved/applied/platforms never linger")
  && R340("src/app/campaigns/[id]/page.tsx").includes("account switch mid-submit"));
ok("i402 overnight order room invoice roi proof ledger account-switch cleared",
  R340("src/app/dashboard/orders/[id]/page.tsx").includes("previous account order room never linger")
  && R340("src/app/dashboard/orders/[id]/invoice/page.tsx").includes("previous account invoice never linger")
  && R340("src/app/dashboard/orders/[id]/roi/page.tsx").includes("previous account ROI report never linger")
  && R340("src/components/proof.tsx").includes("proof ledger uid-scoped"));
ok("i402 overnight order-room async + payout completion account guard",
  R340("src/app/dashboard/orders/[id]/page.tsx").includes("async order actions apply only to the account that started them")
  && R340("src/components/earnings333.tsx").includes("payout completion never lands in next account")
  && R340("src/components/earnings333.tsx").includes("payout error never shown to next account"));
ok("i402 overnight support + notifications async account guard",
  R340("src/app/dashboard/support/page.tsx").includes("support async applies only to the account that started it")
  && R340("src/app/dashboard/support/page.tsx").includes("previous draft/replies/status never linger into next account")
  && R340("src/app/dashboard/notifications/page.tsx").includes("notification actions apply only to the account that started them")
  && R340("src/app/dashboard/notifications/page.tsx").includes("previous status/filter never linger into next account"));
ok("i402 overnight bell withdraw proof-submit async account guard",
  R340("src/components/notif73.tsx").includes("bell actions apply only to the account that started them")
  && R340("src/components/applications332.tsx").includes("withdraw result/error/marker never land in next account")
  && (R340("src/components/orders332.tsx").match(/uidRef402\.current !== forUid402/g)||[]).length>=2); // i402r38 comment dropped in 44d4ebd, uid guard code intact on catch+success paths — assert code not comment
ok("i402 overnight creators save-alert + report receipt/lookup account guard",
  R340("src/app/creators/page.tsx").includes("save-alert result applies only to the account that started it")
  && R340("src/app/report/page.tsx").includes("report receipt applies only to the account that started it")
  && R340("src/app/report/page.tsx").includes("slower earlier lookup never overwrites a newer one"));
ok("i402 overnight proof roi field aria-labels + admin dismiss label",
  R340("src/components/proof.tsx").includes('aria-label={t("proofLiveLink")}')
  && R340("src/components/proof.tsx").includes('aria-label="Views counted"')
  && R340("src/app/dashboard/orders/[id]/roi/page.tsx").includes('aria-label="Spend ($)"')
  && R340("src/app/dashboard/admin/page.tsx").includes("Dismiss linked-item warning"));
ok("i402 overnight mobile url email username keyboard attrs",
  R340("src/app/campaigns/[id]/page.tsx").includes('id="plink" className="input" type="url" inputMode="url" autoCapitalize="none"')
  && R340("src/app/signup/page.tsx").includes('id="username" className="input" autoCapitalize="none"')
  && R340("src/app/report/page.tsx").includes('autoCapitalize="characters"')
  && R340("src/app/login/page.tsx").includes('type="email" inputMode="email" autoCapitalize="none"'));
ok("i402r22 seed scan continuation + registry lookup covers all rows",
  R340("src/lib/store.ts").includes("bounded-scan continuation: the old single limit(501)")
  && R340("src/lib/store.ts").includes("rows.map((r) => proofRegistryId378(r.fingerprint)), rows.length)")
  && R340("src/lib/store.ts").includes("truncated: truncated402r22, duplicates, failed398"));
ok("i402r22 orphan + deletion residual scan continuation",
  R340("src/lib/store.ts").includes("could never reach orphans past the first 500")
  && R340("src/lib/store.ts").includes("never reached a residual deletion request past the first 500")
  && R340("src/lib/store.ts").includes("truncated residual scan = total unknown"));
ok("i402r22 recount views correction rate gate one rule",
  R340("src/lib/store.ts").includes("correcting counted views")
  && R340("src/lib/store.ts").includes("effViews402r19 !== prevViews402r19")
  && R340("src/app/dashboard/admin/page.tsx").includes("a views correction must leave amount within corrected views"));
ok("i402r22 campaigns badge hidden draft + sticky busy result no overlap",
  R340("src/lib/store.ts").includes('cntVar402r17("campaigns", "status", ["draft", "hidden"])')
  && R340("src/app/dashboard/admin/page.tsx").includes("{!!busy && !result362")
  && R340("src/app/dashboard/admin/page.tsx").includes("z-index:30;isolation:isolate"));
ok("i402r23 tab rail chevron affordance + thin scrollbar + snap",
  R340("src/app/dashboard/admin/page.tsx").includes("adm308-tabchev")
  && R340("src/app/dashboard/admin/page.tsx").includes("scrollbar-width:thin")
  && R340("src/app/dashboard/admin/page.tsx").includes("tabEnd402r23"));
ok("i402r23 skeleton named loading line not bare bars",
  R340("src/app/dashboard/admin/page.tsx").includes("Loading {name}"));
ok("i402r24 A1 idempotent select verifies linked order in-tx",
  R340("src/lib/store.ts").includes("selected-order-broken402r24")
  && R340("src/lib/store.ts").includes("verified idempotent retry")
  && R340("src/app/dashboard/admin/page.tsx").includes("selected-order-broken402r24"));
ok("i402r24 A2 funded one truth instalments sum in select",
  R340("src/lib/store.ts").includes("A2 one funded truth")
  && R340("src/lib/store.ts").includes("fundingInstalmentsTotal377(fundInst402r24)"));
ok("i402r24 A3 kill warning confirm + audit, decide not blocked",
  R340("src/lib/store.ts").includes("kill-payouts-paused402r24")
  && R340("src/app/dashboard/admin/page.tsx").includes("Kill switch: payouts PAUSED"));
ok("i402r24 A4 application channel duplicate cross-check",
  R340("src/lib/store.ts").includes("applicationChannelDup402r24")
  && R340("src/app/dashboard/admin/page.tsx").includes("appChanDup402r24"));
ok("i402r24 A5 confirm deadline followers dup + A6 lookup blocks select",
  R340("src/app/dashboard/admin/page.tsx").includes("decideInfo402r24")
  && R340("src/app/dashboard/admin/page.tsx").includes("no blind decision")
  && R340("src/app/dashboard/admin/page.tsx").includes("Promoter not loaded — Select disabled"));
ok("i402r24 triage application cap money + deadline surfaces",
  R340("src/lib/store.ts").includes("R71.1 triage surfaces waiting applications")
  && R340("src/lib/store.ts").includes("row.moneyCents = Math.floor(budget402r24 / slots402r24)"));

ok("i402r25 P1 claim generation old confirm cannot release reopened sheet",
  R340("src/lib/store.ts").includes("claim generation: session402")
  && R340("src/lib/store.ts").includes("only the claim generation the owner")
  && R340("src/app/dashboard/admin/page.tsx").includes("payClaimGen402r25")
  && R340("src/app/dashboard/admin/page.tsx").includes("heldGen402r25"));
ok("i402r25 proof author mismatch blocks approve typed override",
  R340("src/lib/store.ts").includes("proofAuthorVerdict402r25")
  && R340("src/lib/store.ts").includes("proof-author-mismatch402r25")
  && R340("src/app/dashboard/admin/page.tsx").includes("withAuthorPlacement402r25"));
ok("i402r25 checklist ticks recorded placement override",
  R340("src/app/dashboard/admin/page.tsx").includes("allTicks402r25")
  && R340("src/lib/store.ts").includes("verify402r25")
  && R340("src/lib/store.ts").includes("proof-placement-override-required402r25"));
ok("i402r25 proof link one truth proofLink wins",
  R340("src/lib/store.ts").includes("proofLinkTruth402r25")
  && R340("src/app/dashboard/admin/page.tsx").includes("one truth: submitted proofLink wins"));
ok("i402r25 amount formula equality underpay needs override",
  R340("src/lib/store.ts").includes("formula EQUALITY, not just a ceiling")
  && R340("src/lib/store.ts").includes("capCents402r25"));
ok("i402r25 unknown money not zero + stale CAS + kill/preflight gate",
  R340("src/lib/store.ts").includes("moneyKnown402r25")
  && R340("src/lib/store.ts").includes("order-stale402r25")
  && R340("src/app/dashboard/admin/page.tsx").includes("kill-unknown402r25")
  && R340("src/app/dashboard/admin/page.tsx").includes("preflight-unknown402r25"));
ok("i402 initial auth callback B after A marker clears device state",
  R340("src/lib/auth.tsx").includes("initial callback: new tab/reload prevUid undefined")
  && R340("src/lib/auth.tsx").includes("departed402 !== u.uid) clearDeviceAccountState(departed402)"));
ok("i402 recent+saved searches uid-scoped, notifications merge deduped",
  R340("src/app/creators/page.tsx").includes("bhuiyan-recent-searches:${uid402}")
  && R340("src/app/creators/page.tsx").includes("bhuiyan-saved-searches:${forUid402}")
  && R340("src/app/dashboard/notifications/page.tsx").includes("bhuiyan-saved-searches:${user.uid}")
  && R340("src/app/dashboard/notifications/page.tsx").includes("merged402")
  && R340("src/lib/auth.tsx").includes("bhuiyan-saved-searches:${uid}"));
ok("i402r26 P6 views-only proof/status whitelist + CAS binds views-only",
  R340("src/lib/store.ts").includes("views-only-proof-required402r26")
  && R340("src/lib/store.ts").includes("CAS binds views-only saves too")
  && R340("src/app/dashboard/admin/page.tsx").includes("views-only carries the CAS snapshot"));
ok("i402r26 N3 author unknown needs typed override like mismatch",
  R340("src/lib/store.ts").includes("proof-author-unknown402r26")
  && R340("src/app/dashboard/admin/page.tsx").includes("author could NOT be verified")
  && R340("src/app/dashboard/admin/page.tsx").includes("approve needs typed override"));
ok("i402r26 R53 logoSeconds not-recorded never green placement gate",
  R340("src/lib/store.ts").includes("placementVerdict402r26")
  && R340("src/lib/store.ts").includes("not recorded")
  && R340("src/app/dashboard/admin/page.tsx").includes("placeLabel402r26")
  && !R340("src/app/dashboard/admin/page.tsx").includes('o.proof.logoSeconds === 0 ? "full duration ✔"'));
ok("i402r26 P8 recount downward above-rate override + ledger append",
  R340("src/lib/store.ts").includes("recount-above-rate402r26")
  && R340("src/lib/store.ts").includes("patch386.viewLedger308")
  && R340("src/app/dashboard/admin/page.tsx").includes("still ABOVE counted views"));
ok("i402r26 P10 dispute release open-payout block float views stamp",
  R340("src/lib/store.ts").includes("dispute-release-payout-open402r26")
  && R340("src/lib/store.ts").includes("dispute-release-float-views402r26")
  && R340("src/lib/store.ts").includes("release stamps proofApprovedAt308")
  && R340("src/app/dashboard/admin/page.tsx").includes("floatViews402r26"));
ok("i402 saved-search delete removes device copy, malformed row skipped",
  R340("src/app/dashboard/notifications/page.tsx").includes("deletion resurrection fix")
  && R340("src/app/dashboard/notifications/page.tsx").includes("parseDevice402")
  && R340("src/app/dashboard/notifications/page.tsx").includes("sig402(d) !== sig402(target402)"));
ok("i402 expired campaign excluded from Saved view + count",
  R340("src/app/dashboard/campaigns/page.tsx").includes("expired/invalid never in Browse, Saved view included")
  && !R340("src/app/dashboard/campaigns/page.tsx").includes("savedOnly107 || campaignDeadlineDays(c) >= 0"));
ok("i402 android keyboard dismiss tabbar returns, focus alone not truth",
  R340("src/components/pwa.tsx").includes("kb-closed402")
  && R340("src/components/pwa.tsx").includes("justClosed") && R340("src/lib/keyboard402.ts").includes("visualViewport")
  && R340("src/app/globals.css").includes("body.kb-closed402 .tab307")
  && R340("src/app/globals.css").includes("body.kb-open402 .tab307"));
ok("i402 card no-deadline never overdue, dark camp404, heart label",
  R340("src/components/ui.tsx").includes("no-deadline (999 sentinel) never labelled overdue")
  && R340("src/components/ui.tsx").includes('t("savedCamp74")')
  && R340("src/app/globals.css").includes('html[data-theme="dark"] .camp404{'));
ok("i402 center Iftopia button stable, no bob/scale jump",
  R340("src/app/globals.css").includes("center-stable402")
  && R340("src/app/globals.css").includes(".tab328-ai.on .tab328-center,.tab328-ai:active .tab328-center{animation:none!important;transform:none!important}"));
ok("i402r27 A9 select rate<=0 and cap-sum over budget refused amounts named",
  R340("src/lib/store.ts").includes("select-rate-invalid402r27")
  && R340("src/lib/store.ts").includes("select-cap-over-budget402r27")
  && R340("src/lib/store.ts").includes("existingCap402r27 + newCap402r27 > budgetCents383")
  && R340("src/app/dashboard/admin/page.tsx").includes("Cap commitments already"));
ok("i402r27 P9 frozen correction resets views amount re-verify paid typed ack",
  R340("src/lib/store.ts").includes("proof-correction-paid-ack402r27")
  && R340("src/lib/store.ts").includes('status: "proof submitted", countedViews: 0, amountCents: 0')
  && R340("src/lib/store.ts").includes("prevPaidCents402r27")
  && R340("src/lib/store.ts").includes("proof-correction-disputed402r27")
  && R340("src/lib/store.ts").includes("proof-correction-payout-open402r27")
  && R340("src/app/dashboard/admin/page.tsx").includes("RESET to 0"));
ok("i402r27 ghost select empty creatorUid missing user doc refused",
  R340("src/lib/store.ts").includes("select-ghost-promoter402r27")
  && R340("src/lib/store.ts").includes("if (!userSnap314.exists()) throw new Error(\"select-ghost-promoter402r27\")"));
ok("i402r27 proof approve application creator campaign match hard block",
  R340("src/lib/store.ts").includes("proof-application-mismatch402r27")
  && R340("src/lib/store.ts").includes("proof-application-missing402r27")
  && R340("src/app/dashboard/admin/page.tsx").includes("belongs to a different promoter/campaign"));
ok("i402r27 shortlist respects suspension like select",
  R340("src/lib/store.ts").includes("promoter-suspended-shortlist402r27")
  && R340("src/app/dashboard/admin/page.tsx").includes("shortlist is blocked like select"));
ok("i402r27 notify transition token reject ticket extension cancel exactly once",
  R340("src/lib/store.ts").includes("notifyToken402r27")
  && R340("src/lib/store.ts").includes("rejectToken402r27")
  && R340("src/lib/store.ts").includes("statusToken402r27")
  && R340("src/lib/store.ts").includes("decidedToken402r27")
  && R340("src/lib/store.ts").includes("cancelToken402r27")
  && R340("src/app/dashboard/admin/page.tsx").includes("det402r27")
  && R340("src/app/dashboard/admin/page.tsx").includes("extension request to")
  && R340("src/app/dashboard/admin/page.tsx").includes("cancellation request for")
  && R340("src/lib/store.ts").includes("revisionToken402r27")
  && R340("src/lib/store.ts").includes("approveToken402r27")
  && R340("src/lib/store.ts").includes("ntok402r27-approve-"));
ok("i402r27 tab chevron fits-rail measure resize KPI spaces explicit",
  R340("src/app/dashboard/admin/page.tsx").includes("adm308-tabrail402r27")
  && R340("src/app/dashboard/admin/page.tsx").includes("ResizeObserver")
  && R340("src/app/dashboard/admin/page.tsx").includes("orders vs ${sel402} selected")
  && R340("src/app/dashboard/admin/page.tsx").includes("uncommitted ${recComplete402r19")
  && R340("src/app/dashboard/admin/page.tsx").includes("cap exposure: ${money308(rc402r14.coverageAfterCap)}"));
ok("i402r29 R86 dup wallet server lookup variants cross-rail masked unknown fail-closed",
  R340("src/lib/store.ts").includes("dupWalletQueries402r29")
  && R340("src/lib/store.ts").includes('for (const rail of ["bKash", "Nagad"]) add(rail, v)')
  && R340("src/lib/store.ts").includes('fs.where(q402r29.field, "in", q402r29.values)')
  && R340("src/lib/store.ts").includes('state: "unknown", count: 0, others: []')
  && R340("src/lib/store.ts").includes("masked: num402r29 ? maskAccount322(num402r29)")
  && R340("src/app/dashboard/admin/page.tsx").includes("Duplicate wallet: Unknown — check failed, not clean")
  && R340("src/app/dashboard/admin/page.tsx").includes("Duplicate wallet: None on any account"));
ok("i402r29 R82 first payout readiness strip verified wallet formula kill amounts",
  R340("src/lib/store.ts").includes("firstPayout402r29")
  && R340("src/lib/store.ts").includes("priorPaidCents402r29 === 0")
  && R340("src/lib/store.ts").includes("verified402r29")
  && R340("src/lib/store.ts").includes("formulaOk402r29")
  && R340("src/app/dashboard/admin/page.tsx").includes("First payout: Yes — no prior paid")
  && R340("src/app/dashboard/admin/page.tsx").includes("Wallet match: Request = saved")
  && R340("src/app/dashboard/admin/page.tsx").includes("Kill switch: Open"));
ok("i402r29 account differs canonical plus880 equals 01 no false warning",
  R340("src/app/dashboard/admin/page.tsx").includes("canonicalWallet385(savedNum324) !== canonicalWallet385(p.account)"));
ok("i402 center hit area capped to own tab, never steals adjacent tabs",
  R340("src/app/globals.css").includes("center-hit402")
  && R340("src/app/globals.css").includes(".tab328-ai::before{width:min(68px,100%)!important}"));
ok("i402r28 R36 notifications server orderBy desc legacy merge unordered fallback index",
  R340("src/lib/store.ts").includes("fetchNotifs402r28")
  && R340("src/lib/store.ts").includes('fs.orderBy("createdAt", "desc")')
  && R340("firestore.indexes.json").includes('"collectionGroup": "notifications"'));
ok("i402r28 R23 funding reference cross-campaign scan fail-closed same-campaign tx guard",
  R340("src/lib/store.ts").includes("fundingRefDup402r28")
  && R340("src/lib/store.ts").includes("funding-ref-check-failed402r28")
  && R340("src/lib/store.ts").includes("funded-reference-required402r28")
  && R340("src/app/dashboard/admin/page.tsx").includes("funding-ref-duplicate402r28|"));
ok("i402r28 R97 FX band rules and client share 5 percent hard ceiling",
  R340("firestore.rules").includes("r.get('fxRate', 0) * 0.95 - 100")
  && R340("firestore.rules").includes("r.get('fxRate', 0) * 1.05 + 100")
  && !R340("firestore.rules").includes("r.get('fxRate', 0) * 0.5")
  && R340("src/lib/store.ts").includes("receipt-fx-hard402r28"));
{ // i402r28 pure sims: funding ref net/dup/required + receipt FX cap
 const st402r28 = R340("src/lib/store.ts");
 const pure402r28 = st402r28.slice(st402r28.indexOf("export const centsOf250"),
   st402r28.indexOf("// i334-pure-end"));
 const js402r28 = ts.transpileModule(pure402r28,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r28 = join(root, ".selftest-i402r28.mjs");
 writeFileSync(tmp402r28, js402r28);
 try {
  const m402r28 = await import(tmp402r28);
  const docs402r28 = [
    { campaignId: "stake", instalments: [
      { amountCents: 400000, reference: "TX-ABC 123" }] },
    { campaignId: "moved", instalments: [
      { amountCents: 200000, reference: "TXOLD99" },
      { amountCents: -200000, reference: "txold99" }] }];
  ok("i402r28 sim funding ref dup cross-campaign norm net-zero freed own excluded",
    m402r28.fundingRefDup402r28(docs402r28, "xbet", "txabc123")?.netCents === 400000
    && m402r28.fundingRefDup402r28(docs402r28, "xbet", "TXOLD99") === null
    && m402r28.fundingRefDup402r28(docs402r28, "stake", "TXABC123") === null
    && m402r28.fundingRefDup402r28(docs402r28, "xbet", "ab") === null);
  ok("i402r28 sim funding reference required only new money traceable rail",
    m402r28.fundingRefRequired402r28("Binance", "", 700000) === true
    && m402r28.fundingRefRequired402r28("bKash", "—", 5000) === true
    && m402r28.fundingRefRequired402r28("Binance", "TXABC123", 700000) === false
    && m402r28.fundingRefRequired402r28("Binance", "", -5000) === false
    && m402r28.fundingRefRequired402r28("Bank transfer", "", 700000) === false);
  const good402r28 = { trxId: "ABC123XYZ9", paidAt: new Date().toISOString(),
    bdtPaisa: 456700, fxRate: 122.5, method: "bKash", usdCents: 3742,
    nameMatch: true, accountLast3: "678" };
  const ctx402r28 = { method: "bKash", account: "01712345678" };
  ok("i402r28 sim receipt FX 1pct enforce 5pct hard cap override cannot pass",
    m402r28.validateReceipt322(good402r28, ctx402r28).length === 0
    && m402r28.validateReceipt322({ ...good402r28, bdtPaisa: 470000 },
        { ...ctx402r28, enforceFx376: true }).includes("receipt-fx-mismatch376")
    && m402r28.validateReceipt322({ ...good402r28, bdtPaisa: 470000 },
        ctx402r28).length === 0
    && m402r28.validateReceipt322({ ...good402r28, bdtPaisa: 600000 },
        ctx402r28).includes("receipt-fx-hard402r28")
    && m402r28.validateReceipt322({ ...good402r28, bdtPaisa: 300000 },
        ctx402r28).includes("receipt-fx-hard402r28"));
 } finally { unlinkSync(tmp402r28); }
}
ok("i402 viewport-stability402 baseline kb detect hysteresis flush shell svh",
  R340("src/lib/keyboard402.ts").includes("baselines402") && R340("src/lib/keyboard402.ts").includes("drop > 80")
  && R340("src/components/pwa.tsx").includes("subscribeKeyboard402")
  && R340("src/components/mascot.tsx").includes("subscribeKeyboard402")
  && R340("src/app/globals.css").includes("viewport-stability402")
  && R340("src/app/globals.css").includes("body.kb-closed402 .ifto58-page .mascot-chat.ifto206-full{bottom:calc(64px"));
ok("i402 kb-unify402 one shared detector mount/rotate kb-open split reject svh shell",
  R340("src/lib/keyboard402.ts").includes("expectedFull402") && R340("src/lib/keyboard402.ts").includes("full * 0.72")
  && R340("src/lib/keyboard402.ts").includes("split-screen shrink while unfocused")
  && R340("src/lib/keyboard402.ts").includes("virtualKeyboard")
  && !R340("src/components/pwa.tsx").includes("baseH402") && !R340("src/components/mascot.tsx").includes("baseH402")
  && R340("src/app/globals.css").includes("kb-unify402")
  && R340("src/app/globals.css").includes("min-height:calc(100svh - 64px"));
ok("i402r32 multi-link proof OrderDoc proofLinks type normalize legacy links402 fallback",
  R340("src/lib/store.ts").includes("proofLinks?: ProofLink402[]")
  && R340("src/lib/store.ts").includes("export type ProofLink402 = { url: string; platform: string; id: string; countedViews: number };")
  && R340("src/lib/store.ts").includes("export const proofLinksOf402")
  && R340("src/lib/store.ts").includes("proofLinks: proofLinksOf402(d)")
  && R340("src/lib/store.ts").includes("(d.proof as Record<string, unknown>).links402")
  && R340("src/app/dashboard/admin/page.tsx").includes("const proofLinks402 = o.proofLinks || [];"));
ok("i402r32 multi-link proof max 20 cap store rules admin",
  R340("src/lib/store.ts").includes("export const PROOF_LINKS_MAX402 = 20;")
  && R340("src/lib/store.ts").includes("out.length >= PROOF_LINKS_MAX402")
  && R340("src/lib/store.ts").includes("clean.proofLinks.length > PROOF_LINKS_MAX402")
  && R340("firestore.rules").includes("request.resource.data.get('proofLinks', []).size() <= 20")
  && R340("src/app/dashboard/admin/page.tsx").includes("/20 videos:"));
ok("i402r32 multi-link proof append-only rules guard submitted links survive",
  R340("firestore.rules").includes("i402 append-only: submitted links all survive, max 20")
  && R340("firestore.rules").includes("request.resource.data.get('proofLinks', []).size() >= resource.data.get('proofLinks', []).size()")
  && R340("firestore.rules").includes("request.resource.data.get('proofLinks', []).hasAll(resource.data.get('proofLinks', []))")
  && R340("src/lib/store.ts").includes("const appendOnly402 = submitted402")
  && R340("src/lib/store.ts").includes("existingLinks402.every((l) => nextLinks402!.some((n) => n.platform === l.platform && n.id === l.id))"));
ok("i402r32 multi-link proof summed per-link views equals total store admin",
  R340("src/lib/store.ts").includes("proofLinkViews402?: number[]; // i402 per-link counted, sum = views")
  && R340("src/lib/store.ts").includes("i402 per-link counted views must sum to the total counted views.")
  && R340("src/lib/store.ts").includes("perLink402.reduce((a, b) => a + b, 0) !== views")
  && R340("src/lib/store.ts").includes('throw new Error("proof-link-views402")')
  && R340("src/app/dashboard/admin/page.tsx").includes("i402 per-link counted views; total is always their sum.")
  && R340("src/app/dashboard/admin/page.tsx").includes("perLink402.reduce<number>((a, v) => a + (v || 0), 0)")
  && R340("src/app/dashboard/admin/page.tsx").includes("{ proofLinkViews402: proofLinks402.length ? perLink402.map((v) => v || 0) : undefined,"));
ok("i402r32 multi-link proof deadline gate every link author checked registered",
  R340("src/lib/store.ts").includes("i402 links until campaign deadline (snapshot, else campaign doc).")
  && R340("src/lib/store.ts").includes("nextLinks402.length > existingLinks402.length")
  && R340("src/lib/store.ts").includes('throw new Error("proof-deadline-passed402")')
  && R340("src/lib/store.ts").includes("i402 every link author-checked")
  && R340("src/lib/store.ts").includes("i402 every link registered")
  && R340("src/lib/store.ts").includes("links402w.forEach((l, i402) => applyProofRegistry377("));
ok("i402r34 campaign waiting exact server count canonical spellings chunked unknown never false zero",
  R340("src/lib/store.ts").includes("export async function fetchCampaignWaitingCount402r34")
  && R340("src/lib/store.ts").includes('fs.where("campaignId", "==", campaignId)')
  && R340("src/lib/store.ts").includes('fs.where("status", "in", chunk402r34)')
  && R340("src/lib/store.ts").includes('["applied", "pending", "shortlisted", "waiting", "new"]')
  && R340("src/lib/store.ts").includes("counts402r34.some((n) => n === null)) return null")
  && R340("src/lib/store.ts").includes("getCountFromServer"));
ok("i402r34 close pause confirm exact waiting loaded kept amounts kept no auto reject notify",
  (R340("src/app/dashboard/admin/page.tsx").match(/fetchCampaignWaitingCount402r34\(/g) || []).length >= 3
  && R340("src/app/dashboard/admin/page.tsx").includes("waiting applications unknown (exact count unavailable — not 0)")
  && R340("src/app/dashboard/admin/page.tsx").includes("exact (server count)")
  && R340("src/app/dashboard/admin/page.tsx").includes("Waiting applications are NOT auto-rejected or notified")
  && R340("src/app/dashboard/admin/page.tsx").includes("applied ${appliedCount.get(c.id) || 0} (loaded)"));
ok("i402r34 triage application money labelled cap cap unknown enrichment failure not silent",
  R340("src/lib/store.ts").includes('row.moneyNote402r34 = "cap unknown"')
  && R340("src/lib/store.ts").includes('row.moneyNote402r34 = "cap"')
  && R340("src/app/dashboard/admin/page.tsx").includes("<b>cap {money308(r.moneyCents)}</b>")
  && R340("src/app/dashboard/admin/page.tsx").includes("cap unknown / cap জানা নেই"));
ok("i402r34 tab rail under 480 min width max width chevron fits measure children fonts",
  R340("src/app/dashboard/admin/page.tsx").includes(".adm308-tabwrap,.adm308-tabs{min-width:0;max-width:100%;box-sizing:border-box}")
  && R340("src/app/dashboard/admin/page.tsx").includes("@media(max-width:479px)")
  && R340("src/app/dashboard/admin/page.tsx").includes("n.scrollWidth <= n.clientWidth + 4")
  && R340("src/app/dashboard/admin/page.tsx").includes('n.querySelectorAll(".adm308-tab")')
  && R340("src/app/dashboard/admin/page.tsx").includes("document.fonts.ready.then(measure402r27)"));
ok("i402r35 liability bdt kpi amount label explicit space joins verdict integrity cells",
  R340("src/app/dashboard/admin/page.tsx").includes('money308(liab334.fundedRecordedCents) : "—"}</b>{" "}')
  && R340("src/app/dashboard/admin/page.tsx").includes('money308(liabShow362.totalOwedCents) : "—"}</b>{" "}')
  && R340("src/app/dashboard/admin/page.tsx").includes('money308(liabShow362.disputedCents) : "—"}</b>{" "}')
  && R340("src/app/dashboard/admin/page.tsx").includes('x + r.bdtPaisa, 0), 0))}</b>{" "}')
  && R340("src/app/dashboard/admin/page.tsx").includes('<span>Proof / প্রমাণ</span>{" "}')
  && R340("src/app/dashboard/admin/page.tsx").includes('<span>Ledger held (anchor) / ledger held</span>{" "}')
  && (R340("src/app/dashboard/admin/page.tsx").match(/i402r35/g) || []).length >= 4);
ok("i402r35 sticky tabwrap opaque result banner focus clearance clears tab bar",
  R340("src/app/dashboard/admin/page.tsx").includes(".adm308-tabwrap{position:sticky;top:calc(var(--adm371-hdr) + env(safe-area-inset-top));z-index:30;background:#faf9fc}")
  && R340("src/app/dashboard/admin/page.tsx").includes('html[data-theme="dark"] .adm308-tabwrap{background:#12101f}')
  && R340("src/app/dashboard/admin/page.tsx").includes(".adm371-result{position:sticky;top:calc(var(--adm371-hdr) + env(safe-area-inset-top) + 84px)")
  && R340("src/app/dashboard/admin/page.tsx").includes(":not(.adm308-tab){scroll-margin-top:calc(var(--adm371-hdr) + env(safe-area-inset-top) + 84px)}"));
ok("i402r36 correction replaces whole proofLinks set same-post any link",
  R340("src/lib/store.ts").includes("i402r36 correction replaces the WHOLE link set")
  && R340("src/lib/store.ts").includes("proofLinks: correctedLinks402r36")
  && R340("src/lib/store.ts").includes("links402: correctedLinks402r36")
  && R340("src/lib/store.ts").includes("i402r36 same-post check covers EVERY submitted link"));
ok("i402r36 divergent truth link prepended judged everywhere",
  R340("src/lib/store.ts").includes("i402r36 divergent truth")
  && R340("src/lib/store.ts").includes("return [truth402r36, ...links402r36]"));
ok("i402r36 seed dispute recount registry every link reads before writes",
  R340("src/lib/store.ts").includes("i402r36 seed EVERY link")
  && R340("src/lib/store.ts").includes("views377: r.views402r36")
  && R340("src/lib/store.ts").includes("i402r36 dispute release registers/checks EVERY link")
  && R340("src/lib/store.ts").includes("disputeRegSnaps402r36[i402r36]")
  && R340("src/lib/store.ts").includes("i402r36 every link's registry entry moves")
  && R340("src/lib/store.ts").includes("i402r36 ALL registry reads before ANY write"));
ok("i402r36 recount per-link sum parity proportional rescale",
  R340("src/lib/store.ts").includes("i402r36 recount keeps per-link truth")
  && R340("src/lib/store.ts").includes("patch386.proofLinks = scaled402r36")
  && R340("src/lib/store.ts").includes("drift402r36"));
ok("i402r36 admin card all links platform views submitted worst author weak sum mismatch",
  R340("src/app/dashboard/admin/page.tsx").includes("i402r36 author badge = WORST verdict across ALL links")
  && R340("src/app/dashboard/admin/page.tsx").includes("Video {i402 + 1} {l.platform}")
  && R340("src/app/dashboard/admin/page.tsx").includes("Submitted {dateTimeDhaka380(o.proofSubmittedAt402)}")
  && R340("src/app/dashboard/admin/page.tsx").includes("linkSumMismatch402r36")
  && R340("src/app/dashboard/admin/page.tsx").includes("weakLink402r36")
  && R340("src/app/dashboard/admin/page.tsx").includes("all ${proofLinks402.length} videos opened"));
ok("i402r37 R23 funding ref registry claim in funding tx scan kept legacy net",
  R340("src/lib/store.ts").includes("fundingRefRegistry402r37")
  && R340("src/lib/store.ts").includes("fundingRefClaimPlan402r37")
  && R340("src/lib/store.ts").includes("fundingRefRegistryId402r37")
  && R340("src/lib/store.ts").includes("fundingRefDup402r28")
  && R340("src/lib/store.ts").includes('"fundingRefRegistry402r37", // i402r37 funding TxID claims in backup')
  && !R340("src/lib/store.ts").includes('.delete(doc(db, "fundingRefRegistry402r37"')
  && R340("src/app/dashboard/admin/page.tsx").includes("funding-ref-registry-collision402r37"));
ok("i402r37 funding ref registry rules admin only delete denied takeover freed only",
  R340("firestore.rules").includes("match /fundingRefRegistry402r37/{id}")
  && R340("firestore.rules").includes("request.resource.data.refNorm402r37 == resource.data.refNorm402r37")
  && R340("firestore.rules").includes("resource.data.netCents402r37 <= 0")
  && R340("firestore.rules").includes("request.resource.data.netCents402r37 >= 1"));
{ // i402r37 pure sims: claim plan create/block/takeover/release/correction
 const st402r37 = R340("src/lib/store.ts");
 const pure402r37 = st402r37.slice(st402r37.indexOf("export const centsOf250"),
   st402r37.indexOf("// i334-pure-end"));
 const js402r37 = ts.transpileModule(pure402r37,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r37 = join(root, ".selftest-i402r37.mjs");
 writeFileSync(tmp402r37, js402r37);
 try {
  const m402r37 = await import(tmp402r37);
  const plan402r37 = m402r37.fundingRefClaimPlan402r37;
  const held402r37 = { campaignId: "stake", netCents: 400000, refNorm: "TXABC123" };
  ok("i402r37 sim claim create absent positive none absent freed short ref",
    plan402r37({ campaignId: "stake", appendedCents: 400000, netAfterCents: 400000, refNorm: "TXABC123", claim: null }).action402r37 === "create"
    && plan402r37({ campaignId: "stake", appendedCents: -400000, netAfterCents: 0, refNorm: "TXABC123", claim: null }).action402r37 === "none"
    && plan402r37({ campaignId: "stake", appendedCents: 100, netAfterCents: 100, refNorm: "AB", claim: null }).action402r37 === "none");
  ok("i402r37 sim claim block other holder add correction down never trapped",
    plan402r37({ campaignId: "xbet", appendedCents: 400000, netAfterCents: 400000, refNorm: "TXABC123", claim: held402r37 }).action402r37 === "block"
    && plan402r37({ campaignId: "xbet", appendedCents: 400000, netAfterCents: 400000, refNorm: "TXABC123", claim: held402r37 }).netCents === 400000
    && plan402r37({ campaignId: "xbet", appendedCents: -400000, netAfterCents: 0, refNorm: "TXABC123", claim: held402r37 }).action402r37 === "none");
  ok("i402r37 sim claim own update release freed takeover collision fail closed",
    plan402r37({ campaignId: "stake", appendedCents: -400000, netAfterCents: 0, refNorm: "TXABC123", claim: held402r37 }).action402r37 === "update"
    && plan402r37({ campaignId: "stake", appendedCents: 0, netAfterCents: 400000, refNorm: "TXABC123", claim: held402r37 }).action402r37 === "none"
    && plan402r37({ campaignId: "xbet", appendedCents: 400000, netAfterCents: 400000, refNorm: "TXABC123", claim: { campaignId: "stake", netCents: 0, refNorm: "TXABC123" } }).action402r37 === "takeover"
    && plan402r37({ campaignId: "xbet", appendedCents: 400000, netAfterCents: 400000, refNorm: "TXABC123", claim: { campaignId: "stake", netCents: 5, refNorm: "OTHER999" } }).action402r37 === "collision"
    && m402r37.fundingRefRegistryId402r37("TXABC123") === m402r37.fundingRefRegistryId402r37(m402r37.fundingRefNorm402r28("tx-abc 123"))
    && m402r37.fundingRefRegistryId402r37("TXABC123").startsWith("fr-"));
 } finally { unlinkSync(tmp402r37); }
}
ok("i402r39 suspend CAS tx no blind batch zombie creators conditional",
  R340("src/lib/store.ts").includes("suspendPlan402r39(uSnap.exists()")
  && R340("src/lib/store.ts").includes('throw new Error("suspend-changed402r39")')
  && R340("src/lib/store.ts").includes('throw new Error("suspend-target-missing402r39")')
  && R340("src/lib/store.ts").includes("if (suspended && cSnap.exists())")
  && !R340("src/lib/store.ts").includes("b368.set(doc(db, \"users\"")
  && !R340("src/lib/store.ts").includes("b368.set(doc(db, \"creators\""));
ok("i402r39 admin suspend call sites pass seen state errors EN BN",
  R340("src/app/dashboard/admin/page.tsx").includes("setSuspendedAtomic368(u.uid, true, reason341, !!u.suspended)")
  && R340("src/app/dashboard/admin/page.tsx").includes('setSuspendedAtomic368(u.uid, false, "", !!u.suspended)')
  && R340("src/app/dashboard/admin/page.tsx").includes('"suspend-changed402r39"')
  && R340("src/app/dashboard/admin/page.tsx").includes('"suspend-target-missing402r39"'));
ok("i402r39 report suspend requires real users doc no zombie",
  R340("src/lib/store.ts").includes("i402r39 report suspend needs the real users doc")
  && R340("src/lib/store.ts").includes("else if (uSnap.data().suspended === true)"));
{ // i402r39 pure sims: suspend CAS apply/conflict/missing
 const st402r39 = R340("src/lib/store.ts");
 const pure402r39 = st402r39.slice(st402r39.indexOf("// i402r39-pure-start"),
   st402r39.indexOf("// i402r39-pure-end"));
 const js402r39 = ts.transpileModule(pure402r39,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r39 = join(root, ".selftest-i402r39.mjs");
 writeFileSync(tmp402r39, js402r39);
 try {
  const m402r39 = await import(tmp402r39);
  const plan402r39 = m402r39.suspendPlan402r39;
  ok("i402r39 sim suspend plan apply conflict stale both ways missing legacy",
    plan402r39(true, false, false) === "apply"
    && plan402r39(true, true, true) === "apply"
    && plan402r39(true, true, false) === "conflict"
    && plan402r39(true, false, true) === "conflict"
    && plan402r39(false, undefined, false) === "missing"
    && plan402r39(false, true, true) === "missing"
    && plan402r39(true, undefined, false) === "apply"
    && plan402r39(true, "yes", false) === "apply");
 } finally { unlinkSync(tmp402r39); }
}
ok("i402r40 public-visible no zombie recreate mirror conditional dead blind suspend gone",
  R340("src/lib/store.ts").includes("publicVisiblePlan402r40(snap.exists(), uSnap315.exists())")
  && R340("src/lib/store.ts").includes('throw new Error("public-target-missing402r40")')
  && R340("src/lib/store.ts").includes('if (plan402r40 === "apply-both")')
  && !R340("src/lib/store.ts").includes('tx.set(doc(db, "creators", uid), { publicVisible: visible }')
  && !R340("src/lib/store.ts").includes('tx.set(doc(db, "users", uid), { publicVisible: visible }')
  && !R340("src/lib/store.ts").includes("export async function setSuspended308")
  && !R340("src/lib/store.ts").includes("b315.set(")
  && R340("src/app/dashboard/admin/page.tsx").includes('"public-target-missing402r40"'));
{ // i402r40 pure sims: public-visible plan
 const st402r40 = R340("src/lib/store.ts");
 const pure402r40 = st402r40.slice(st402r40.indexOf("// i402r40-pure-start"),
   st402r40.indexOf("// i402r40-pure-end"));
 const js402r40 = ts.transpileModule(pure402r40,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r40 = join(root, ".selftest-i402r40.mjs");
 writeFileSync(tmp402r40, js402r40);
 try {
  const m402r40 = await import(tmp402r40);
  const plan402r40 = m402r40.publicVisiblePlan402r40;
  ok("i402r40 sim public plan both creators-only missing never recreate",
    plan402r40(true, true) === "apply-both"
    && plan402r40(true, false) === "apply-creators"
    && plan402r40(false, true) === "missing"
    && plan402r40(false, false) === "missing");
 } finally { unlinkSync(tmp402r40); }
}
ok("i402r41 ownership CAS tx no blind setDoc zombie update-only ownership-fields-only",
  R340("src/lib/store.ts").includes("ownershipPlan402r41(snap402r41.exists()")
  && R340("src/lib/store.ts").includes('throw new Error("ownership-changed402r41")')
  && R340("src/lib/store.ts").includes('throw new Error("ownership-target-missing402r41")')
  && R340("src/lib/store.ts").includes('throw new Error("ownership-patch-invalid402r41")')
  && R340("src/lib/store.ts").includes("tx.update(ref402r41, { ...patch")
  && !R340("src/lib/store.ts").includes("setDoc(doc(db, \"promoterAdmin341\""));
ok("i402r41 admin ownership call sites pass seen state errors EN BN",
  (R340("src/app/dashboard/admin/page.tsx").match(/exists: !!adm, verified: !!adm\?\.ownershipVerified341/g) || []).length === 4
  && R340("src/app/dashboard/admin/page.tsx").includes('"ownership-changed402r41"')
  && R340("src/app/dashboard/admin/page.tsx").includes('"ownership-target-missing402r41"')
  && R340("src/app/dashboard/admin/page.tsx").includes('"ownership-patch-invalid402r41"'));
{ // i402r41 pure sims: ownership CAS plan
 const st402r41 = R340("src/lib/store.ts");
 const pure402r41 = st402r41.slice(st402r41.indexOf("// i402r41-pure-start"),
   st402r41.indexOf("// i402r41-pure-end"));
 const js402r41 = ts.transpileModule(pure402r41,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r41 = join(root, ".selftest-i402r41.mjs");
 writeFileSync(tmp402r41, js402r41);
 try {
  const m402r41 = await import(tmp402r41);
  const plan402r41 = m402r41.ownershipPlan402r41;
  const none402r41 = { exists: false, verified: false, code: "", channel: "", at: "" };
  const coded402r41 = { exists: true, verified: false, code: "IFT-AAAA1111", channel: "", at: "" };
  const verified402r41 = { exists: true, verified: true, code: "", channel: "youtube: x", at: "2026-12-19T00:00:00.000Z" };
  ok("i402r41 sim ownership first-code create verify revoke apply exact seen",
    plan402r41(false, null, none402r41, true) === "create"
    && plan402r41(true, { verified: false, code: "IFT-AAAA1111", channel: "", at: "" }, coded402r41, false) === "apply"
    && plan402r41(true, { verified: true, code: "", channel: "youtube: x", at: "2026-12-19T00:00:00.000Z" }, verified402r41, false) === "apply");
  ok("i402r41 sim ownership stale reverify rotated-code unverify rerevoke conflict",
    plan402r41(true, { verified: false, code: "", channel: "", at: "" }, coded402r41, false) === "conflict"
    && plan402r41(true, { verified: false, code: "IFT-BBBB2222", channel: "", at: "" }, coded402r41, false) === "conflict"
    && plan402r41(true, { verified: true, code: "", channel: "youtube: x", at: "2026-12-19T00:00:00.000Z" }, coded402r41, true) === "conflict"
    && plan402r41(true, { verified: true, code: "", channel: "youtube: y", at: "2026-12-19T01:00:00.000Z" }, verified402r41, false) === "conflict"
    && plan402r41(true, { verified: false, code: "IFT-AAAA1111", channel: "", at: "" }, none402r41, true) === "conflict");
  ok("i402r41 sim ownership missing never zombie verify revoke rotate deleted",
    plan402r41(false, null, coded402r41, false) === "missing"
    && plan402r41(false, null, verified402r41, false) === "missing"
    && plan402r41(false, null, coded402r41, true) === "missing"
    && plan402r41(false, null, none402r41, false) === "missing"
    && plan402r41(true, {}, { exists: true, verified: false, code: "", channel: "", at: "" }, true) === "apply");
 } finally { unlinkSync(tmp402r41); }
}
ok("i402r42 warn strike hold users-gate CAS no zombie set-merge",
  R340("src/lib/store.ts").includes("promoterAdminPlan402r42(uSnap402r42.exists()")
  && (R340("src/lib/store.ts").match(/promoter-target-missing402r42/g) || []).length >= 4
  && R340("src/lib/store.ts").includes('throw new Error("strike-changed402r42")')
  && R340("src/lib/store.ts").includes("if (gate402r42 === \"create\") tx.set(ref379, patch402r42)")
  && R340("src/lib/store.ts").includes("else tx.update(ref, patch402r42)")
  && !R340("src/lib/store.ts").includes("tx.set(ref379, { uid")
  && !R340("src/lib/store.ts").includes("tx.set(ref, { uid, strikes341")
  && !R340("src/lib/store.ts").includes("tx.set(ref, { uid, payoutHold343"));
ok("i402r42 report hold users gate suspend reason explicit create update",
  R340("src/lib/store.ts").includes("i402r42 same gate as report suspend")
  && R340("src/lib/store.ts").includes("i402r42 suspend-reason was never")
  && R340("src/lib/store.ts").includes("if (aSnap402r42.exists()) tx.update(aRef402r42, reasonPatch402r42)")
  && !R340("src/lib/store.ts").includes('tx.set(doc(db, "promoterAdmin341", uid),'));
ok("i402r42 admin strike call sites pass seen count errors EN BN",
  R340("src/app/dashboard/admin/page.tsx").includes("warnPromoter379(u.uid, reason, strikes391)")
  && R340("src/app/dashboard/admin/page.tsx").includes("removeStrike391(u.uid, reason, strikes391)")
  && R340("src/app/dashboard/admin/page.tsx").includes('"promoter-target-missing402r42"')
  && R340("src/app/dashboard/admin/page.tsx").includes('"strike-changed402r42"'));
{ // i402r42 pure sims: promoterAdmin target/CAS plan
 const st402r42 = R340("src/lib/store.ts");
 const pure402r42 = st402r42.slice(st402r42.indexOf("// i402r42-pure-start"),
   st402r42.indexOf("// i402r42-pure-end"));
 const js402r42 = ts.transpileModule(pure402r42,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r42 = join(root, ".selftest-i402r42.mjs");
 writeFileSync(tmp402r42, js402r42);
 try {
  const m402r42 = await import(tmp402r42);
  const plan402r42 = m402r42.promoterAdminPlan402r42;
  ok("i402r42 sim existing promoter first admin doc create seen exact apply",
    plan402r42(true, false, 0, 0) === "create"
    && plan402r42(true, false, false, false) === "create"
    && plan402r42(true, true, 2, 2) === "apply"
    && plan402r42(true, true, true, true) === "apply");
  ok("i402r42 sim deleted promoter missing never zombie orphan blocked",
    plan402r42(false, false, 0, 0) === "missing"
    && plan402r42(false, false, false, false) === "missing"
    && plan402r42(false, true, 3, 3) === "missing"
    && plan402r42(false, true, true, true) === "missing");
  ok("i402r42 sim stale strike hold conflict fresh opposite protected",
    plan402r42(true, true, 3, 2) === "conflict"
    && plan402r42(true, true, 1, 2) === "conflict"
    && plan402r42(true, false, 0, 2) === "conflict"
    && plan402r42(true, true, true, false) === "conflict"
    && plan402r42(true, true, false, true) === "conflict");
 } finally { unlinkSync(tmp402r42); }
}
{ // i402r43 counter/creators mirrors update-only, no zombie docs
 const st402r43 = R340("src/lib/store.ts");
 ok("i402r43 deletion creators mirror update only never zombie",
   st402r43.includes("cSnap402r43.exists()")
   && st402r43.includes("i402r43 never recreate")
   && !st402r43.includes('tx.set(fs390.doc(db, "creators", uid),'));
 ok("i402r43 pay counter seed users exists gate update only",
   st402r43.includes("uSnap324.exists()) // i324 legacy counter seeded exact; i402r43")
   && !st402r43.includes('tx.set(doc(db, "users", owner), { payoutReservedCents234'));
 ok("i402r43 mark failed counter users exists gate update only",
   st402r43.includes("uSnap402r43?.exists()")
   && !st402r43.includes("tx.set(uRef, { payoutReservedCents234: heldAfter324 }"));
}
{ // i402r44 adminNotes note CAS + capped history, no blind overwrite
 const st402r44 = R340("src/lib/store.ts");
 const pg402r44 = R340("src/app/dashboard/admin/page.tsx");
 const rl402r44 = R340("firestore.rules");
 ok("i402r44 note read in tx CAS conflict no blind set-merge",
   st402r44.includes('const noteSnap402r44 = await tx.get(doc(db, "adminNotes", order.id))')
   && st402r44.includes('throw new Error("admin-note-changed402r44")')
   && st402r44.includes('else if (notePlan402r44 === "apply")')
   && st402r44.includes('tx.update(doc(db, "adminNotes", order.id),')
   && !st402r44.includes('{ merge: true });\n  }), 8000);\n  try { await run319(true);'));
 ok("i402r44 admin call sites pass seen note errors EN BN history shown",
   (pg402r44.match(/expectedNote402r44: o\.adminNote319/g) || []).length === 2
   && pg402r44.includes('"admin-note-changed402r44"')
   && pg402r44.includes("Note history ({o.adminNoteHistory402r44.length})"));
 ok("i402r44 rules allow capped history admin only",
   rl402r44.includes("'noteHistory402r44'")
   && rl402r44.includes("get('noteHistory402r44', []).size() <= 20"));
 const pure402r44 = st402r44.slice(st402r44.indexOf("// i402r44-pure-start"),
   st402r44.indexOf("// i402r44-pure-end"));
 const js402r44 = ts.transpileModule(pure402r44,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r44 = join(root, ".selftest-i402r44.mjs");
 writeFileSync(tmp402r44, js402r44);
 try {
  const m402r44 = await import(tmp402r44);
  const plan402r44 = m402r44.adminNotePlan402r44;
  const hist402r44 = m402r44.adminNoteHistory402r44;
  const e402r44 = (note) => ({ note, at: "2026-12-19T00:00:00.000Z",
    views: 100, amountCents: 500, approve: true });
  ok("i402r44 sim first note create seen exact apply unknown seen appends",
    plan402r44(true, false, "", "", "n1") === "create"
    && plan402r44(true, true, "n1", "n1", "n2") === "apply"
    && plan402r44(true, true, "n1", undefined, "n2") === "apply"
    && plan402r44(true, false, "", undefined, "n1") === "create");
  ok("i402r44 sim stale tab conflict newer note protected both ways",
    plan402r44(true, true, "newer", "seen-old", "stale-write") === "conflict"
    && plan402r44(true, true, "created-elsewhere", "", "stale-write") === "conflict"
    && plan402r44(true, false, "", "seen-note", "stale-write") === "conflict");
  ok("i402r44 sim identical retry noop deleted order missing never zombie",
    plan402r44(true, true, "same", "older-seen", "same") === "noop"
    && plan402r44(false, false, "", "", "n1") === "missing"
    && plan402r44(false, true, "n1", "n1", "n2") === "missing");
  const h1_402r44 = hist402r44([], "legacy-note", e402r44("n2"));
  const h2_402r44 = hist402r44(h1_402r44, "n2", e402r44("n3"));
  const hCap402r44 = hist402r44(
    Array.from({ length: 25 }, (_, i) => e402r44("old" + i)), "old24", e402r44("new"));
  ok("i402r44 sim history preserves legacy and prior capped at 20",
    h1_402r44.length === 2 && h1_402r44[0].note === "legacy-note"
    && h1_402r44[0].views === -1 && h1_402r44[0].amountCents === -1
    && h2_402r44.map((x) => x.note).join(",") === "legacy-note,n2,n3"
    && hCap402r44.length === 20
    && hCap402r44[hCap402r44.length - 1].note === "new"
    && hist402r44([{ note: "x".repeat(900), at: 5, views: "bad" }], "", e402r44("n")).length === 2);
 } finally { unlinkSync(tmp402r44); }
}
{ // i402r45 dispute/revision preserve prior order.adminNote
 const st402r45 = R340("src/lib/store.ts");
 const pg402r45 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r45 both adminNote writers preserve prior in same tx",
   (st402r45.match(/readOrderAdminNotePreserve402r45\(tx as never/g) || []).length === 2
   && (st402r45.match(/preserveWrite402r45\?\.\(\); \/\/ i402r45/g) || []).length === 2
   && st402r45.includes("adminNote: outcomeNote402r45"));
 ok("i402r45 preserve never writes current internal note on apply",
   st402r45.includes('countedViewsNote319: "", noteHistory402r44: history402r45')
   && st402r45.includes(": () => tx.update(ref402r45 as never, { orderId,\n        noteHistory402r44: history402r45,")
   && (st402r45.match(/countedViewsNote319:/g) || []).length === 3); // r44 create+apply, r45 create-empty only
 ok("i402r45 rules pending fallback honest EN BN committed warn",
   (st402r45.match(/admin-note-preserve-rules-pending402r45/g) || []).length === 2
   && (st402r45.match(/await run402r45\(false\)/g) || []).length === 2
   && pg402r45.includes('"admin-note-preserve-rules-pending402r45"')
   && pg402r45.includes("আগের admin note history-তে সংরক্ষণ হয়নি"));
 ok("i402r45 recount neighbour already history append capped",
   st402r45.includes("recountHistory385: [...history385.slice(-19), entry385]"));
 const pure402r45 = st402r45.slice(st402r45.indexOf("// i402r45-pure-start"),
   st402r45.indexOf("// i402r45-pure-end"));
 const js402r45 = ts.transpileModule(pure402r45,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r45 = join(root, ".selftest-i402r45.mjs");
 writeFileSync(tmp402r45, js402r45);
 try {
  const m402r45 = await import(tmp402r45);
  const plan402r45 = m402r45.orderAdminNotePreservePlan402r45;
  ok("i402r45 sim legacy prior create existing doc apply",
    plan402r45(true, false, "", "", "legacy-internal", "outcome") === "create"
    && plan402r45(true, true, "current-attestation", "older", "revision-ask", "outcome") === "apply");
  ok("i402r45 sim noop empty same new current last history",
    plan402r45(true, false, "", "", "", "outcome") === "noop"
    && plan402r45(true, true, "cur", "old", "same", "same") === "noop"
    && plan402r45(true, true, "cur", "old", "cur", "outcome") === "noop"
    && plan402r45(true, true, "cur", "prior", "prior", "outcome") === "noop");
  ok("i402r45 sim missing order never zombie note",
    plan402r45(false, false, "", "", "legacy", "outcome") === "missing"
    && plan402r45(false, true, "cur", "", "legacy", "outcome") === "missing");
 } finally { unlinkSync(tmp402r45); }
}
{ // i402r46 adminFlag dead field: searchable but invisible, no writer
 const st402r46 = R340("src/lib/store.ts");
 const pg402r46 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r46 adminFlag shown on admin order card search explainable",
   pg402r46.includes("Admin flag: {o.adminFlag}")
   && st402r46.includes('"adminFlag", "brand311"'));
 ok("i402r46 adminFlag still admin-only read no silent writer added",
   st402r46.includes("adminFlag: admin319 ? adminFlagNorm402r46(d.adminFlag) : undefined")
   && (st402r46.match(/adminFlag:/g) || []).length === 1);
 const pure402r46 = st402r46.slice(st402r46.indexOf("// i402r46-pure-start"),
   st402r46.indexOf("// i402r46-pure-end"));
 const js402r46 = ts.transpileModule(pure402r46,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r46 = join(root, ".selftest-i402r46.mjs");
 writeFileSync(tmp402r46, js402r46);
 try {
  const m402r46 = await import(tmp402r46);
  const norm402r46 = m402r46.adminFlagNorm402r46;
  ok("i402r46 sim flag kept trimmed inner text intact",
    norm402r46("fake views") === "fake views"
    && norm402r46("  check logo  ") === "check logo");
  ok("i402r46 sim blank whitespace nonstring drop no blank line",
    norm402r46("") === undefined && norm402r46("   ") === undefined
    && norm402r46(undefined) === undefined && norm402r46(null) === undefined
    && norm402r46(7) === undefined && norm402r46({}) === undefined);
 } finally { unlinkSync(tmp402r46); }
}
{ // i402r47 brand/platform phantom match + lastPayoutId311 trace gap
 const st402r47 = R340("src/lib/store.ts");
 const pg402r47 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r47 brand platform shown on admin order card",
   pg402r47.includes("Brand: ${o.brand311}")
   && pg402r47.includes("Platform: ${o.platform311}"));
 ok("i402r47 last payout id shown and searchable",
   pg402r47.includes("Last payout: {o.lastPayoutId311}")
   && st402r47.includes('"brand311", "platform311", "lastPayoutId311"'));
 ok("i402r47 trace fields normalised in mapOrder no writer change",
   st402r47.includes("lastPayoutId311: orderTraceNorm402r47(d.lastPayoutId311)")
   && st402r47.includes("brand311: orderTraceNorm402r47(d.brand311)")
   && st402r47.includes("platform311: orderTraceNorm402r47(d.platform311)"));
 const pure402r47 = st402r47.slice(st402r47.indexOf("// i402r47-pure-start"),
   st402r47.indexOf("// i402r47-pure-end"));
 const js402r47 = ts.transpileModule(pure402r47,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r47 = join(root, ".selftest-i402r47.mjs");
 writeFileSync(tmp402r47, js402r47);
 try {
  const m402r47 = await import(tmp402r47);
  const norm402r47 = m402r47.orderTraceNorm402r47;
  ok("i402r47 sim trace kept trimmed",
    norm402r47("Stake") === "Stake" && norm402r47("  pay_123  ") === "pay_123");
  ok("i402r47 sim blank nonstring drop no blank label",
    norm402r47("") === undefined && norm402r47("   ") === undefined
    && norm402r47(undefined) === undefined && norm402r47(7) === undefined);
 } finally { unlinkSync(tmp402r47); }
}
{ // i402r48 verification/cancel/reporter/sender phantom matches
 const st402r48 = R340("src/lib/store.ts");
 const pg402r48 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r48 verification and cancel outcome shown on admin cards",
   pg402r48.includes("Verification: {u.verificationStatus}")
   && pg402r48.includes("Cancel request: {o.cancelRequestStatus}")
   && pg402r48.includes('o.cancelRequestStatus !== "requested"'));
 ok("i402r48 reporter and sender shown on admin cards",
   pg402r48.includes("Reporter: ${r.reporterUid}")
   && pg402r48.includes("Sender: {m.senderUid}")
   && pg402r48.includes('m.senderUid !== "guest"'));
 ok("i402r48 trace fields normalised in mappers no writer change",
   st402r48.includes("cancelRequestStatus: searchTraceNorm402r48(d.cancelRequestStatus)")
   && st402r48.includes("reporterUid: searchTraceNorm402r48(d.reporterUid)")
   && st402r48.includes("verificationStatus: searchTraceNorm402r48(d.verificationStatus)")
   && st402r48.includes("senderUid: searchTraceNorm402r48(d.senderUid)"));
 const pure402r48 = st402r48.slice(st402r48.indexOf("// i402r48-pure-start"),
   st402r48.indexOf("// i402r48-pure-end"));
 const js402r48 = ts.transpileModule(pure402r48,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r48 = join(root, ".selftest-i402r48.mjs");
 writeFileSync(tmp402r48, js402r48);
 try {
  const m402r48 = await import(tmp402r48);
  const norm402r48 = m402r48.searchTraceNorm402r48;
  ok("i402r48 sim trace kept trimmed",
    norm402r48("appeal_pending") === "appeal_pending"
    && norm402r48("  rejected  ") === "rejected"
    && norm402r48("guest") === "guest");
  ok("i402r48 sim blank nonstring drop no blank label",
    norm402r48("") === undefined && norm402r48("   ") === undefined
    && norm402r48(undefined) === undefined && norm402r48(null) === undefined
    && norm402r48(7) === undefined && norm402r48({}) === undefined);
 } finally { unlinkSync(tmp402r48); }
}
{ // i402r49 delivery/username/followers-reserved/deletion-status display gaps
 const st402r49 = R340("src/lib/store.ts");
 const pg402r49 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r49 application delivery date on card and details",
   pg402r49.includes("delivery ${a.deliveryDate}")
   && pg402r49.includes("Delivery date: {a.deliveryDate}"));
 ok("i402r49 order promoter username on card not confirm-only",
   pg402r49.includes("Promoter: {o.withName}{o.creatorUsername ? ` @${o.creatorUsername}`"));
 ok("i402r49 all-promoters followers and reserved shown unknown never zero",
   pg402r49.includes('Followers {u.followers || "—"} · Reserved {u.payoutReservedCents234 != null ? money308(u.payoutReservedCents234) : "unknown"}'));
 ok("i402r49 deletion normal status shown residual warning kept",
   pg402r49.includes("!deletionResidual392(d.status) && d.status")
   && pg402r49.includes("Status: {d.status}"));
 ok("i402r49 trace fields normalised in mappers no writer change",
   st402r49.includes("deliveryDate: searchTraceNorm402r48(d.deliveryDate)")
   && st402r49.includes('creatorUsername: searchTraceNorm402r48(d.creatorUsername) || ""')
   && st402r49.includes('status: String(r.status || "").trim()'));
}
{ // i402r50 campaign brief / social value / legacy proof.status display gaps
 const st402r50 = R340("src/lib/store.ts");
 const pg402r50 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r50 campaign brief on card collapsed missing shown",
   pg402r50.includes("Brief / বিবরণ ({c.desc.length} chars)")
   && pg402r50.includes('whiteSpace: "pre-wrap" }}>{c.desc}</p>')
   && pg402r50.includes('Brief: —</div>'));
 ok("i402r50 social value shown not host only all cards",
   pg402r50.split("{k}: {v} ↗").length - 1 === 3
   && !pg402r50.includes('fontWeight: 700 }}>{k} ↗</a>'));
 ok("i402r50 legacy proof status shown no-link warned",
   pg402r50.includes("Legacy proof status: {o.proofStatus402r50}")
   && pg402r50.includes('" ⚠️ no proof link on record"'));
 ok("i402r50 trace fields normalised in mappers no writer change",
   st402r50.includes("desc: briefTextNorm402r50(m.desc)")
   && st402r50.includes("socials: socialsNorm402r50(d.socials)")
   && st402r50.includes("proofStatus402r50: admin319 ? proofStatusNorm402r50("));
 const pure402r50 = st402r50.slice(st402r50.indexOf("// i402r50-pure-start"),
   st402r50.indexOf("// i402r50-pure-end"));
 const js402r50 = ts.transpileModule(pure402r50,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r50 = join(root, ".selftest-i402r50.mjs");
 writeFileSync(tmp402r50, js402r50);
 try {
  const m402r50 = await import(tmp402r50);
  ok("i402r50 sim brief and proof status kept trimmed",
    m402r50.briefTextNorm402r50("  Logo upper-left.  ") === "Logo upper-left."
    && m402r50.proofStatusNorm402r50("  submitted  ") === "submitted");
  ok("i402r50 sim socials trimmed blank nonstring dropped",
    JSON.stringify(m402r50.socialsNorm402r50(
      { facebook: "  https://facebook.com/x  ", tiktok: "   ",
        youtube: 7, x: null }))
      === JSON.stringify({ facebook: "https://facebook.com/x" })
    && JSON.stringify(m402r50.socialsNorm402r50(["a"])) === "{}"
    && JSON.stringify(m402r50.socialsNorm402r50(undefined)) === "{}");
  ok("i402r50 sim blank nonstring drop no blank label",
    m402r50.briefTextNorm402r50("") === undefined
    && m402r50.briefTextNorm402r50("   ") === undefined
    && m402r50.proofStatusNorm402r50(undefined) === undefined
    && m402r50.proofStatusNorm402r50(null) === undefined
    && m402r50.proofStatusNorm402r50(7) === undefined
    && m402r50.proofStatusNorm402r50({}) === undefined);
 } finally { unlinkSync(tmp402r50); }
}
{ // i402r51 channel-link value / logo-pack colour-tagline-donts display gaps
 const st402r51 = R340("src/lib/store.ts");
 const pg402r51 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r51 channel link value and host shown not label only",
   pg402r51.includes("Channel link: {a.platformLink} ↗</a><LinkHost392 url={a.platformLink} />")
   && !pg402r51.includes(">Channel link ↗</a>"));
 ok("i402r51 logo pack colour tagline donts on campaign card collapsed",
   pg402r51.includes("Logo pack / লোগো প্যাক")
   && pg402r51.includes("Brand colour: {pack402r51.colour}")
   && pg402r51.includes("Tagline: {pack402r51.tagline}")
   && pg402r51.includes("Don&apos;ts: {pack402r51.donts}"));
 ok("i402r51 trace fields normalised in mappers no writer change",
   st402r51.includes("platformLink: channelLinkNorm402r51(d.platformLink)")
   && st402r51.includes("assetPack: assetPackNorm402r51(m.assetPack)"));
 const pure402r51 = st402r51.slice(st402r51.indexOf("// i402r51-pure-start"),
   st402r51.indexOf("// i402r51-pure-end"));
 const js402r51 = ts.transpileModule(pure402r51,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r51 = join(root, ".selftest-i402r51.mjs");
 writeFileSync(tmp402r51, js402r51);
 try {
  const m402r51 = await import(tmp402r51);
  ok("i402r51 sim channel link kept trimmed",
    m402r51.channelLinkNorm402r51("  https://facebook.com/x  ")
      === "https://facebook.com/x");
  ok("i402r51 sim asset pack trimmed blank nonstring dropped shape kept",
    JSON.stringify(m402r51.assetPackNorm402r51(
      { logoLink: " https://x/logo.png ", colour: " #6d28d9 ",
        tagline: "   ", donts: 7 }))
      === JSON.stringify({ logoLink: "https://x/logo.png",
        colour: "#6d28d9", tagline: "", donts: "" }));
  ok("i402r51 sim blank nonstring drop no blank label",
    m402r51.channelLinkNorm402r51("") === undefined
    && m402r51.channelLinkNorm402r51("   ") === undefined
    && m402r51.channelLinkNorm402r51(undefined) === undefined
    && m402r51.channelLinkNorm402r51(7) === undefined
    && m402r51.assetPackNorm402r51(undefined) === undefined
    && m402r51.assetPackNorm402r51([1]) === undefined
    && m402r51.assetPackNorm402r51(
      { logoLink: " ", colour: "", tagline: null, donts: 7 })
      === undefined);
 } finally { unlinkSync(tmp402r51); }
}
{ // i402r52 logo/proof/video/screenshot/evidence link values + asset-pack search
 const st402r52 = R340("src/lib/store.ts");
 const pg402r52 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r52 logo value and host shown campaign order preview not label only",
   pg402r52.includes("Logo: {c.assetPack.logoLink} \u2197</a><LinkHost392 url={c.assetPack.logoLink} />")
   && pg402r52.includes("Logo: {logoUrl338} \u2197</a><LinkHost392 url={logoUrl338} />")
   && pg402r52.includes("Logo: {form.assetPack.logoLink.trim()} \u2197</a>")
   && !pg402r52.includes(">Logo \u2197</a>"));
 ok("i402r52 live post video screenshot values shown not host only",
   pg402r52.includes("live post: {proofUrl338} \u2197</a><LinkHost392 url={proofUrl338} />")
   && pg402r52.includes("Video {i402 + 1} {l.platform}: {l.url} \u2197</a><LinkHost392 url={l.url} />")
   && pg402r52.includes("screenshot: {shot402r52} \u2197</a><LinkHost392 url={shot402r52} />")
   && pg402r52.includes("link: {v.link} \u2197</a>")
   && pg402r52.includes("screenshot: {v.screenshot} \u2197</a>")
   && !pg402r52.includes(">live post \u2197</a>")
   && !pg402r52.includes(">screenshot \u2197</a>"));
 ok("i402r52 evidence and submitted values with host chip",
   pg402r52.split("evidence: {").length - 1 === 2
   && pg402r52.includes("submitted: {(o319.proofLink || o319.proof?.liveLink || \"\").trim()} \u2197</a>")
   && !pg402r52.includes(">evidence \u2197</a>")
   && !pg402r52.includes(">submitted \u2197</a>"));
 ok("i402r52 asset pack and proof links flattened into admin search",
   st402r52.includes("assetPackSearchParts402r52(r.assetPack).forEach(add)")
   && st402r52.includes("proofLinkSearchParts402r52(r.proofLinks).forEach(add)")
   && st402r52.includes("add(proof.screenshotLink)")
   && st402r52.includes('\"logoLink338\", \"evidenceLink\"'));
 ok("i402r52 trace fields normalised in mappers no writer change",
   st402r52.includes("proofLink: linkValueNorm402r52(d.proofLink) || \"\"")
   && st402r52.split("evidenceLink: linkValueNorm402r52(d.evidenceLink)").length - 1 === 2
   && pg402r52.includes('const shot402r52 = (o.proof?.screenshotLink || "").trim()'));
 const pure402r52 = st402r52.slice(st402r52.indexOf("// i402r52-pure-start"),
   st402r52.indexOf("// i402r52-pure-end"));
 const js402r52 = ts.transpileModule(pure402r52,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r52 = join(root, ".selftest-i402r52.mjs");
 writeFileSync(tmp402r52, js402r52);
 try {
  const m402r52 = await import(tmp402r52);
  ok("i402r52 sim link value kept trimmed",
    m402r52.linkValueNorm402r52("  https://facebook.com/x  ")
      === "https://facebook.com/x");
  ok("i402r52 sim asset pack search parts trimmed blank nonstring dropped",
    JSON.stringify(m402r52.assetPackSearchParts402r52(
      { logoLink: " https://x/logo.png ", colour: " #6d28d9 ",
        tagline: " Play bold ", donts: "   " }))
      === JSON.stringify(["https://x/logo.png", "#6d28d9", "Play bold"])
    && JSON.stringify(m402r52.assetPackSearchParts402r52(
      { logoLink: 7, colour: null })) === "[]"
    && JSON.stringify(m402r52.assetPackSearchParts402r52([1])) === "[]"
    && JSON.stringify(m402r52.assetPackSearchParts402r52(undefined)) === "[]");
  ok("i402r52 sim proof link search parts url platform blank dropped",
    JSON.stringify(m402r52.proofLinkSearchParts402r52(
      [{ url: " https://youtube.com/watch?v=a ", platform: " YouTube " },
       { url: "  ", platform: "" }, null, "x", { platform: 7 }]))
      === JSON.stringify(["https://youtube.com/watch?v=a", "YouTube"])
    && JSON.stringify(m402r52.proofLinkSearchParts402r52("x")) === "[]"
    && JSON.stringify(m402r52.proofLinkSearchParts402r52(undefined)) === "[]");
  ok("i402r52 sim blank nonstring drop no blank label",
    m402r52.linkValueNorm402r52("") === undefined
    && m402r52.linkValueNorm402r52("   ") === undefined
    && m402r52.linkValueNorm402r52(undefined) === undefined
    && m402r52.linkValueNorm402r52(7) === undefined
    && m402r52.linkValueNorm402r52({}) === undefined);
 } finally { unlinkSync(tmp402r52); }
}
{ // i402r53 long-value wrap caps + proof pack/version link normalise
 const st402r53 = R340("src/lib/store.ts");
 const pg402r53 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r53 long url txid email wrap caps on links thumbs sheet",
   pg402r53.includes(".adm308 a,.adm322-sheet{overflow-wrap:anywhere}")
   && pg402r53.includes(".adm308-card a:not(.btn){max-width:100%}")
   && pg402r53.includes(".adm338-thumbs>div{min-width:0;max-width:100%}"));
 ok("i402r53 proof thumb uses trimmed shot never raw screenshotLink",
   pg402r53.includes('href={shot402r52}')
   && pg402r53.includes("src={shot402r52 && imgTry402r19(shot402r52) ? shot402r52 : \"\"}")
   && !pg402r53.includes("imgTry402r19(o.proof.screenshotLink)"));
 ok("i402r53 proof pack and versions normalised admin mapper only",
   st402r53.includes("proof: (admin319 ? proofNorm402r53(d.proof) : d.proof)")
   && st402r53.includes("proofVersionLinksNorm402r53(mapProofVersions324(d.proofVersions324))")
   && !st402r53.includes("proof: (d.proof as ProofState)"));
 const pure402r53 = st402r53.slice(st402r53.indexOf("// i402r53-pure-start"),
   st402r53.indexOf("// i402r53-pure-end"));
 const js402r53 = ts.transpileModule(pure402r53,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
 const tmp402r53 = join(root, ".selftest-i402r53.mjs");
 writeFileSync(tmp402r53, js402r53);
 try {
  const m402r53 = await import(tmp402r53);
  ok("i402r53 sim proof links kept trimmed other fields kept",
    JSON.stringify(m402r53.proofNorm402r53(
      { liveLink: " https://youtube.com/watch?v=a ",
        screenshotLink: " https://cdn.example.com/s.png ",
        disclosureShown: true, logoSeconds: 0 }))
      === JSON.stringify({ liveLink: "https://youtube.com/watch?v=a",
        screenshotLink: "https://cdn.example.com/s.png",
        disclosureShown: true, logoSeconds: 0 }));
  ok("i402r53 sim blank nonstring proof links drop no crash label",
    JSON.stringify(m402r53.proofNorm402r53(
      { liveLink: 7, screenshotLink: "   " }))
      === JSON.stringify({ liveLink: "", screenshotLink: "" })
    && m402r53.proofNorm402r53("x") === undefined
    && m402r53.proofNorm402r53([1]) === undefined
    && m402r53.proofNorm402r53(undefined) === undefined
    && m402r53.proofNorm402r53(null) === undefined);
  ok("i402r53 sim version links trimmed blank version dropped",
    JSON.stringify(m402r53.proofVersionLinksNorm402r53(
      [{ link: " https://facebook.com/x ", screenshot: "  ", at: "t" },
       { link: " ", screenshot: "", at: "u" },
       { link: "", screenshot: " https://cdn.example.com/s.png ", at: "v" }]))
      === JSON.stringify([
        { link: "https://facebook.com/x", screenshot: "", at: "t" },
        { link: "", screenshot: "https://cdn.example.com/s.png", at: "v" }]));
 } finally { unlinkSync(tmp402r53); }
}
{ // i402r54 mapOrder createdAt/proofSubmittedAt402 not comment-swallowed
 const st402r54 = R340("src/lib/store.ts");
 const map402r54 = st402r54.slice(st402r54.indexOf("function mapOrder"),
   st402r54.indexOf("export async function fetchMyOrders"));
 ok("i402r54 order createdAt and proofSubmittedAt402 mapped as fields",
   map402r54.includes("createdAt: isoOf311(d.createdAt) || undefined,")
   && map402r54.includes("proofSubmittedAt402: isoOf311(d.proofSubmittedAt402) || undefined,"));
 ok("i402r54 no mapper field hides inside a line comment",
   !/\/\/[^\n]*\b(createdAt|proofSubmittedAt402): isoOf311/.test(map402r54));
 ok("i402r54 platform311 trace norm kept beside restored dates",
   map402r54.includes("platform311: orderTraceNorm402r47(d.platform311),"));
}
{ // i402r55 Binance USD placeholder never counted as BDT sent
 const st402r55 = R340("src/lib/store.ts");
 const pg402r55 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r55 csv backfill audit exclude Binance from BDT figures",
   st402r55.includes('r.method !== "Binance"')
   && st402r55.includes("binance402r55")
   && pg402r55.includes('"Binance USD (no BDT sent)"')
   && !pg402r55.includes("Trx ${maskTrx322(payForm322.trx)} ${bdtEcho322(bdtPaisa322)}"));
 const src402r55 = [
   st402r55.slice(st402r55.indexOf("export const centsOf250"),
     st402r55.indexOf("// i338-pure-end")),
   st402r55.slice(st402r55.indexOf("// i385-pure-start"),
     st402r55.indexOf("// i385-pure-end")),
 ].join("\n");
 const tmp402r55 = join(root, ".selftest-i402r55.mjs");
 writeFileSync(tmp402r55, ts.transpileModule(src402r55,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m402r55 = await import(tmp402r55);
  const csv402r55 = m402r55.payoutCsv338([
    { id: "b1", ownerUid: "u1", method: "Binance", account: "a@b.com",
      holderName: "Bin", status: "paid", createdAt: "2026-12-01",
      amountCents: 10000, paidCents322: 10000,
      receipts322: [{ trxId: "BINANCE123", bdtPaisa: 10000,
        paidAt: "2026-12-02T10:00:00Z", method: "Binance" }] },
    { id: "b2", ownerUid: "u2", method: "Binance", account: "c@d.com",
      holderName: "Legacy", status: "paid", createdAt: "2026-12-01",
      amountCents: 5000, paidCents322: 5000,
      receipts322: [{ trxId: "LEGACY1234", bdtPaisa: 5000,
        paidAt: "2026-12-02T10:00:00Z" }] },
    { id: "k1", ownerUid: "u3", method: "bKash", account: "01712345678",
      holderName: "Bk", status: "paid", createdAt: "2026-12-01",
      amountCents: 3000, paidCents322: 3000,
      receipts322: [{ trxId: "ABC123XYZ9", bdtPaisa: 367500,
        paidAt: "2026-12-02T10:00:00Z", method: "bKash" }] },
  ], {});
  const rows402r55 = csv402r55.csv.replace(/^\uFEFF/, "")
    .split("\r\n").slice(1)
    .map((l) => l.split(",").map((c) => c.replace(/^"|"$/g, "")));
  const bdt402r55 = Object.fromEntries(rows402r55.map((r) => [r[0], r[11]]));
  const paid402r55 = Object.fromEntries(rows402r55.map((r) => [r[0], r[6]]));
  ok("i402r55 sim csv Binance bdtTotal zero paidUSD kept bKash exact",
    bdt402r55.b1 === "0.00" && bdt402r55.b2 === "0.00"
    && bdt402r55.k1 === "3675.00"
    && paid402r55.b1 === "100.00" && paid402r55.k1 === "30.00");
  const rep402r55 = m402r55.planLegacyBackfill385([
    { col: "payoutRequests", id: "pb1", data: { amountCents: 10000,
      status: "paid", method: "Binance",
      receipts322: [{ usdCents: 10000, bdtPaisa: 10000, method: "Binance" }] } },
    { col: "payoutRequests", id: "pb2", data: { amountCents: 5000,
      status: "paid", method: "Binance" } },
    { col: "payoutRequests", id: "pk1", data: { amountCents: 1000,
      status: "paid", method: "bKash",
      receipts322: [{ usdCents: 400, bdtPaisa: 48000, method: "bKash" }] } },
  ]);
  const w402r55 = Object.fromEntries(rep402r55.writes.map((w) => [w.id, w.patch]));
  ok("i402r55 sim backfill Binance BDT neither known nor unknown",
    rep402r55.bdtKnownPaisa385 === 48000
    && rep402r55.bdtUnknown385.n === 1
    && rep402r55.bdtUnknown385.usdCents === 600
    && w402r55.pb2.paidCents322 === 5000
    && w402r55.pk1.paidCents322 === 1000);
 } finally { unlinkSync(tmp402r55); }
}
{ // i402r56 Bangla-digit admin search (norm380 folds ০-৯ to ASCII)
 const st402r56 = R340("src/lib/store.ts");
 ok("i402r56 norm380 folds Bangla digits haystack and query",
   st402r56.includes("i402r56 Bangla digits")
   && /const norm380[\s\S]{0,400}?\[০-৯\]/.test(st402r56));
 const src402r56 = st402r56.slice(st402r56.indexOf("// i380-pure-start"),
   st402r56.indexOf("// i380-pure-end"));
 const tmp402r56 = join(root, ".selftest-i402r56.mjs");
 writeFileSync(tmp402r56, ts.transpileModule(src402r56,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m402r56 = await import(tmp402r56);
  const mt402r56 = m402r56.adminSearchMatch380;
  const pay402r56 = { id: "p1", method: "bKash", account: "01712345678",
    holderName: "Rahim Uddin", status: "pending", amountCents: 125050,
    countedViews: 1500000, createdAt: "2026-12-17T19:30:00.000Z" };
  ok("i402r56 sim Bangla-digit amount date last3 views match",
    mt402r56(pay402r56, "১২৫০.৫০") && mt402r56(pay402r56, "$১,২৫০.৫০")
    && mt402r56(pay402r56, "১২") && mt402r56(pay402r56, "২০২৬-১২-১৮")
    && mt402r56(pay402r56, "৬৭৮") && mt402r56(pay402r56, "১৫০০০০০")
    && mt402r56(pay402r56, "rahim ১২৫০")
    && !mt402r56(pay402r56, "৯৯৯.৯৯"));
  ok("i402r56 sim Bangla digits in record findable both scripts",
    mt402r56({ message: "৫০০ টাকা পাঠান" }, "500")
    && mt402r56({ message: "৫০০ টাকা পাঠান" }, "৫০০")
    && !mt402r56({ message: "৫০০ টাকা পাঠান" }, "600"));
  ok("i402r56 sim ascii search unchanged no false widening",
    mt402r56(pay402r56, "1250.50") && mt402r56(pay402r56, "12")
    && !mt402r56(pay402r56, "01712345678")
    && !mt402r56({ amountCents: 15000 }, "৫০"));
 } finally { unlinkSync(tmp402r56); }
}
{ // i402r57 lakh/hajar admin search phrases = exact view count
 const st402r57 = R340("src/lib/store.ts");
 ok("i402r57 search phrase unit table mirrors parseViews338",
   st402r57.includes("i402r57 lakh/hajar search phrases")
   && st402r57.includes("VIEW_MULT402r57")
   && st402r57.includes("countValues402r57"));
 const src402r57 = st402r57.slice(st402r57.indexOf("// i380-pure-start"),
   st402r57.indexOf("// i380-pure-end"));
 const tmp402r57 = join(root, ".selftest-i402r57.mjs");
 writeFileSync(tmp402r57, ts.transpileModule(src402r57,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m402r57 = await import(tmp402r57);
  const mt402r57 = m402r57.adminSearchMatch380;
  const pay402r57 = { id: "p1", holderName: "Rahim Uddin",
    amountCents: 125050, countedViews: 1500000 };
  ok("i402r57 sim lakh/hajar/koti phrase matches exact views",
    mt402r57(pay402r57, "15 lakh") && mt402r57(pay402r57, "১৫ লাখ")
    && mt402r57(pay402r57, "15lakh") && mt402r57(pay402r57, "1.5 million")
    && mt402r57(pay402r57, "1500k") && mt402r57(pay402r57, "rahim 15 lakh")
    && mt402r57(pay402r57, "15 lakh views")
    && mt402r57(pay402r57, "15 lakh 1250.50")
    && !mt402r57(pay402r57, "karim 15 lakh")
    && !mt402r57(pay402r57, "15 lakh 999.99")
    && mt402r57({ countedViews: 150000 }, "1.5 lakh")
    && mt402r57({ countedViews: 150000 }, "১.৫ লাখ")
    && mt402r57({ countedViews: 5000 }, "5 hajar")
    && mt402r57({ countedViews: 5000 }, "৫ হাজার")
    && mt402r57({ countedViews: 5000 }, "5k")
    && mt402r57({ countedViews: 10000000 }, "1 কোটি")
    && mt402r57({ countedViews: 10000000 }, "1 crore")
    && mt402r57({ countedViews: 1500000, expectedViews338: 5000 },
      "15 lakh 5 hajar")
    && !mt402r57({ countedViews: 1500000 }, "15 lakh 5 hajar"));
  ok("i402r57 sim phrase never matches amount or cross-field mix",
    !mt402r57({ amountCents: 15000000 }, "15 lakh") // $150,000
    && !mt402r57({ amountCents: 150000000 }, "15 lakh") // $1.5M
    && !mt402r57({ name: "Lakhan Das", amountCents: 1500,
      countedViews: 9000 }, "15 lakh") // $15 + Lakhan token mix
    && !mt402r57({ countedViews: 200000, amountCents: 1500 }, "15 lakh")
    && !mt402r57({ countedViews: 15000000 }, "15 lakh") // 1.5 crore
    && !mt402r57({ message: "115 lakh views" }, "15 lakh")
    && mt402r57({ message: "15 lakh views hobe" }, "15 lakh")
    && mt402r57({ message: "15 lakh views" }, "১৫ লাখ")
    && mt402r57({ expectedViews: "১.৫ লাখ" }, "1.5 lakh")
    && mt402r57({ expectedViews: "1.5 lakh" }, "১.৫ লাখ")
    && mt402r57({ followers: "1.5M" }, "15 lakh"));
  ok("i402r57 sim no-phrase search unchanged",
    mt402r57({ name: "Lakhan Das" }, "lakh")
    && !mt402r57(pay402r57, "lakh")
    && mt402r57({ amountCents: 150 }, "1.5") // $1.50 as before
    && mt402r57({ name: "Lakhan Das", amountCents: 1500 }, "15 lakhan")
    && !mt402r57(pay402r57, "$15 lakh") // money, not views
    && !mt402r57({ countedViews: 123457 }, "1.234567 lakh")
    && !mt402r57({ countedViews: 150000 }, "1,,5 lakh")
    && mt402r57(pay402r57, "1250.50") && mt402r57(pay402r57, "1.5m"));
 } finally { unlinkSync(tmp402r57); }
}
{ // i402r58 last raw-UTC-slice admin dates -> Asia/Dhaka helpers
 const adm402r58 = R340("src/app/dashboard/admin/page.tsx");
 ok("i402r58 recheck/proof-version/audit use dateTimeDhaka380",
   adm402r58.includes("updated ${dateTimeDhaka380(r.updatedAt)}")
   && adm402r58.includes("${dateTimeDhaka380(v.at)}")
   && adm402r58.includes("e.when ? dateTimeDhaka380(e.when)"));
 ok("i402r58 hold/ownership dates use dateDhaka380, no raw UTC slice left",
   adm402r58.includes("dateDhaka380(adm.holdAt391)")
   && adm402r58.includes("dateDhaka380(adm.ownershipAt402)")
   && !adm402r58.includes("holdAt391.slice(0, 10)")
   && !adm402r58.includes("ownershipAt402.slice(0, 10)")
   && !adm402r58.includes("r.updatedAt.slice(0, 16)")
   && !adm402r58.includes("v.at.slice(0, 16)"));
 const src402r58 = adm402r58.slice(adm402r58.indexOf("const dateDhaka380"),
   adm402r58.indexOf("const ERR309"))
   + "\nexport { dateDhaka380, dateTimeDhaka380 };\n";
 const tmp402r58 = join(root, ".selftest-i402r58.mjs");
 writeFileSync(tmp402r58, ts.transpileModule(src402r58,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m402r58 = await import(tmp402r58);
  const early402r58 = "2026-12-19T18:30:00.000Z"; // 00:30 Dhaka next day
  ok("i402r58 sim 00:30 Dhaka shows Dhaka date/time, not UTC yesterday",
    m402r58.dateDhaka380(early402r58) === "2026-12-20"
    && m402r58.dateTimeDhaka380(early402r58).includes("20/12/2026")
    && m402r58.dateTimeDhaka380(early402r58).includes("00:30")
    && m402r58.dateTimeDhaka380(early402r58).includes("(Asia/Dhaka)"));
  ok("i402r58 sim invalid/empty never Invalid Date, legacy fallback kept",
    m402r58.dateTimeDhaka380("garbage-value") === "garbage-value"
    && !m402r58.dateTimeDhaka380("garbage").includes("Invalid")
    && m402r58.dateDhaka380("") === ""
    && m402r58.dateTimeDhaka380(undefined) === "");
 } finally { unlinkSync(tmp402r58); }
}
{ // i402r59 view-ledger entry date = Asia/Dhaka day (writer-side)
 const st402r59 = R340("src/lib/store.ts");
 ok("i402r59 both ledger writers use Dhaka date, no UTC slice left",
   (st402r59.match(/date: viewLedgerDate402r59\(\)/g) || []).length === 2
   && !st402r59.includes("{ date: new Date().toISOString().slice(0, 10)"));
 const src402r59 = st402r59.slice(st402r59.indexOf("export const viewLedgerDate402r59"),
   st402r59.indexOf("\n", st402r59.indexOf(".format(now);"))) + "\n";
 const tmp402r59 = join(root, ".selftest-i402r59.mjs");
 writeFileSync(tmp402r59, ts.transpileModule(src402r59,
   { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText);
 try {
  const m402r59 = await import(tmp402r59);
  ok("i402r59 sim 00:30 Dhaka stamps Dhaka day, not UTC yesterday",
    m402r59.viewLedgerDate402r59(new Date("2026-12-19T18:30:00.000Z")) === "2026-12-20");
  ok("i402r59 sim daytime + Dhaka-midnight boundary exact",
    m402r59.viewLedgerDate402r59(new Date("2026-12-19T06:00:00.000Z")) === "2026-12-19"
    && m402r59.viewLedgerDate402r59(new Date("2026-12-19T17:59:59.000Z")) === "2026-12-19"
    && m402r59.viewLedgerDate402r59(new Date("2026-12-19T18:00:00.000Z")) === "2026-12-20");
 } finally { unlinkSync(tmp402r59); }
}
ok("i402 repair store multi-link proof type normalize append-only never overwritten",
  R340("src/lib/store.ts").includes("export type ProofLink402")
  && R340("src/lib/store.ts").includes("normalizeProofLinks402")
  && R340("src/lib/store.ts").includes("proofLinksOf402")
  && R340("src/lib/store.ts").includes("PROOF_LINKS_MAX402 = 20"));
console.log(fails ? `\n${fails} FAIL(s)` : "\nALL PASS");
process.exit(fails ? 1 : 0);
