"use client";
// i308 Admin Control — A-to-Z admin, mobile-first. Shell/sidebar unchanged;
// everything lives inside this page. Real queues first, old preview
// panels collapsed at the bottom. Money figures are admin-entered only.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DashShell } from "@/components/dash";
import { categories, accruedFor, safeHttpHref311 } from "@/lib/data";
import { useAuth } from "@/lib/auth";
import { RIGHT_ROWS, DEFAULT_RIGHTS, type RightsMap } from "@/lib/proof";
import { validateAssetPack } from "@/lib/control";
import {
  fetchPendingUsers, fetchAdminCampaigns, setVerification, setCampaignStatus,
  fetchAdminTickets, setTicketStatus, replyTicket, fetchAdminDisputes,
  saveAnnouncement, fetchAdminReports, setReportStatus, logAudit, fetchAuditLogs, flushAuditOutbox402r11,
  selectApplication239, updatePayoutStatus98, payoutStatus98,
  recordPayoutPayment322, claimPayout402, releasePayoutClaim402, forceReleasePayoutClaim402r9, payoutPaidCents322, payoutRemainingCents322, payoutHeldCents322,
  validateReceipt322, trxWarn322, bdtEcho322, groupAccount322, maskAccount322, maskTrx322,
  orderMoneyState98, orderMoneyState311, centsOf250, moneyKnown402r25, proofAuthorVerdict402r25, placementVerdict402r26, briefVersion311, // i402r26 placement truth // i402r25 // i402r12 edit base brief
  adminCreateCampaign308, adminUpdateCampaign308, fetchAdminApplications308,
  rejectApplication308, shortlistApplication308, fetchAdminOrders308,
  restoreApplication402, restoreOrderStatus402, // i402 unknown-status recovery
  orderStatusRecovery402, appStatusRecovery402,
  setCountedViews308, requestRevision308, decideExtension308, decideCancel308,
  fetchAdminPayouts308, createNotification308, fetchAdminUsers308,
  setPublicVisible308, setSuspendedAtomic368, todayDhaka314, // i368
  fetchDeletionRequests308, markDeletionHandled308,
  fetchAdminContactMessages308, setContactStatus308, fetchAdminReviews308,
  deleteReview308, resolveDispute308,
  fetchKillSwitch324, saveKillSwitch324, adminCorrectProof324, // i324 step3
  payoutIntegrity324, walletCooling324, proofFrozen324, type KillSwitch324,
  fetchAdminCounts329, fetchAdminDoc329, fetchAdminUsersByIds329, // i329 step4
  fetchAdminCampaignsByIds329, fetchAdminOrdersByIds329, adminStatusBadge329, fetchPayoutPreflight362,
  fundedTruth334, validateFundedRecord334, fetchLiability334, saveCampaignFunding334, liabilityFromDocs334, // i334 (1.1) + i362 fallback
  parseViews338, viewsEcho338, viewsOverExpected338, duplicateProof338, // i338 (1.3)
  canonicalProofUrl338, payoutRunGroups338, payoutCsv338, payoutRunSummary338, // i338 (1.4)
  seedProofRegistry377, // i377 duplicate-proof registry seed
  fetchPayoutExactPreflight377, proofFingerprint378, proofFingerprintWeak379, fundingSaveGuard379, // i377+i378+i379
  type PayoutExactPreflight377,
  fetchAdminExpectedViews338,
  fetchAdminTriage339, sortTriage339, queueAge339, ageText339, // i339 (1.2)
  bulkSafe339, BULK_CAP339, oldestFirst339,
  adminSearchMatch380, isSelfTarget380, announcementState380, ANNOUNCEMENT_MAX380, // i380 R8
  fetchAnnouncementState381, announcementLiveLabel381, type AnnouncementKind381,
  BACKUP_COLS381, BACKUP_CAP380, fetchBackupCounts381, backupEstimate381,
  formatBytes381, notificationGuard381, NOTIFICATION_MAX381, adminEnter381,
  markAuditBlocked381, // i381 R9
  notificationText382, verifyBackup382, // i382 R10
  dhakaWall383, dhakaWallToIso383, backupDrift383, CAMPAIGN_TEXT_MAX383, // i383 R11
  cutSafe384, revisionPlan387, deadlineState387, // i384 R12 + i387 R15
  runCheckFingerprint388, parseRunChecks388, runCheckValid388, cloneTitle388, // i388 R16
  cloneDeadline388, revisionNotice388, macroAppend388, announcementTurnOff388, litePref388, type RunCheck388,
  triageWaiting389, disputeMoney389, disputeMoneyLine389, ticketCloseGuard389, // i389 R17
  auditExportScope389, disputeOrphanClose389,
  runProgress390, runSnapshot390, mergeStale390, mailto390, // i390 R18
  validDate390,
  fetchReportTarget391, executeReportAction391, type ReportTarget391, // i391 R19
  fetchOrphanReportStatus391, closeOrphanReportStatus391,
  setPayoutHold391, removeStrike391, refreshPages391,
  deletionResidual392, announcementAudience392, deletionActiveOrders398, // i392 R20 + i402 shared deletion-active
  fetchAnnouncementAudience392, budgetCommitments392, fetchCampaignWaitingCount402r34, // i402r34 exact waiting on Close/Pause
  fetchAdminPayoutsByIds392, runMissingIds392, linkHost392,
  dryRunLegacyBackfill385, applyLegacyBackfill385, promoterMoney385,
  type BackfillReport385, // i385 R13
  duplicateFlags341, canonicalWallet385, applicationChannelDup402r24, promoter360Partial402r13, searchAdminById402, queueIntegrity402, capRecon402, dupScope402, type AdminIdHit402, fetchAdminMoney345, type AdminMoney345, exportAdminBackup343, reconcile343, reconCheck402r14, auditCsv368, SUPPORT_MACROS342, contactToTicket342, fetchPromoter360_341, setPromoterAdmin341, warnPromoter379, newOwnershipCode341, syncPayoutLedger353, setRecount341, type Promoter360_341, // i341 (1.5+1.6)
  type TriageRow339, type TriageKind339, type BulkAction339,
  type LiabilityBoard334,
  isWebviewUa329, adminUrlState329, mergeAdminPage329,
  type AdminPage329, type AdminCursor329, type AdminCounts329,
  type PendingUser, type AdminCampaign, type TicketDoc, type DisputeDoc,
  type ReportDoc, type AuditEntry, type AppDoc, type OrderDoc, type PayoutDoc,
  type AdminUser308, type DeletionReq308, type ContactMsg308, type AdminReview308,
  type CampaignForm308,
} from "@/lib/store";

const CSS308 = `
.adm308{max-width:100%;overflow-x:clip;scroll-padding-bottom:140px;scroll-padding-top:150px} /* i398 anchored cards clear sticky tab bar */
.adm308-card,.adm308 .panel{scroll-margin-top:150px} /* i398 */ /* i309 clip preserves sticky; i311 sticky bar never covers fields */
.adm308-tabs{display:flex;flex-wrap:nowrap;gap:8px;overflow-x:auto;-webkit-overflow-scrolling:touch;padding:6px 12px 12px 6px;scroll-padding-inline:8px;scrollbar-width:none;position:sticky;top:calc(64px + env(safe-area-inset-top));z-index:6;background:var(--canvas54,#faf9fc);box-shadow:0 6px 14px rgba(42,16,101,.06)} /* i402r21 no fade mask: it clipped the last tab at the right edge even scrolled to the end */
.adm308-tabs::-webkit-scrollbar{display:none}
.adm308-tab{flex:0 0 auto;min-height:48px;padding:10px 18px;border-radius:999px;border:1px solid var(--border);background:#fff;font-weight:800;font-size:15px;cursor:pointer;white-space:nowrap}
.adm308-tab.on{background:var(--purple,#6217ee);color:#fff;border-color:transparent}
.adm308 .panel{padding:20px;margin-bottom:16px;max-width:100%}
.adm308-card{border:1px solid var(--line,#e5e7eb);border-radius:14px;padding:16px;margin-bottom:12px;max-width:100%;overflow-wrap:anywhere}
.adm308-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}
.adm308-acts .btn{flex:1 1 140px;min-height:48px;padding:10px 14px;font-size:15px}
.adm308-form{display:grid;grid-template-columns:minmax(0,1fr);gap:12px}
.adm308-form label{font-weight:700;font-size:14px;display:flex;flex-direction:column;gap:6px}
.adm308 input,.adm308 select,.adm308 textarea{font-size:16px!important;max-width:100%}
.adm308-kpis{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin-bottom:16px}
.adm308-kpi{background:#fff;border:1px solid var(--border);border-radius:14px;padding:16px;min-width:0;overflow-wrap:anywhere}
.adm308-kpi b{font-size:clamp(18px,5.4vw,24px);display:block;white-space:nowrap;font-variant-numeric:tabular-nums} /* i402r7 $17,000.00 overflowed narrow cards */
.adm308-kpi span{color:var(--gray);font-size:13px}
.adm308-muted{color:#475569;font-size:14px;line-height:1.6;overflow-wrap:anywhere} /* i311 empty-state contrast + payout summary wrap */
html[data-theme="dark"] .adm308-muted{color:#b6c2d9}
.adm371-campform{padding-bottom:96px} /* i371 spacer only above campaign sticky save bar, not every form */
.adm308-sticky{position:sticky;bottom:0;background:#fff;padding:12px 0 calc(12px + env(safe-area-inset-bottom));z-index:5;border-top:1px solid var(--border);box-shadow:0 -8px 20px rgba(42,16,101,.08)}
.adm308-sticky .btn{width:100%;min-height:52px;font-size:16px}
/* i308 desktop polish + dark theme: same pattern, prettier at every size */
.adm308 .panel{border-radius:20px;box-shadow:0 10px 30px rgba(42,16,101,.06)}
.adm308 .panel h3{font-size:20px;letter-spacing:-.01em;margin-bottom:6px}
.adm308-tab{transition:.15s;box-shadow:0 2px 8px rgba(42,16,101,.05)}
.adm308-tab:hover{border-color:var(--purple);color:var(--purple-deep)}
.adm308-tab.on{background:linear-gradient(135deg,var(--purple),var(--purple-deep));color:#fff;box-shadow:0 8px 20px rgba(98,23,238,.28)}
.adm308-card{background:#fff;box-shadow:0 4px 16px rgba(42,16,101,.05);transition:.15s}
.adm308-card:hover{border-color:#ddd6fe;box-shadow:0 10px 26px rgba(42,16,101,.09)}
.adm308-kpi{border-top:4px solid var(--purple);box-shadow:0 6px 18px rgba(42,16,101,.05)}
.adm308-kpi:nth-child(2n){border-top-color:var(--lime-dark)}
.adm308-kpi b{color:var(--purple-dark)}
.adm308 .badge{vertical-align:2px;margin:2px 4px 2px 0} /* i402r17 badges glued pill-to-pill */
@media(min-width:1024px){.adm308 .panel{padding:28px}.adm308-card{padding:20px 22px}
 .adm308-kpis{gap:14px}.adm308-kpi{padding:20px}.adm308-kpi b{font-size:28px}
 .adm308-form{gap:16px}.adm308-tabs{padding-bottom:14px}}
html[data-theme="dark"] .adm308 .panel,html[data-theme="dark"] .adm308-card,
html[data-theme="dark"] .adm308-kpi,html[data-theme="dark"] .adm308-tab{background:#17142b;border-color:#2e2a45;color:#f1f5f9}
html[data-theme="dark"] .adm308-kpi b{color:#c4b5fd}
html[data-theme="dark"] .adm308-tab.on{background:linear-gradient(135deg,var(--purple),var(--purple-deep));color:#fff}
html[data-theme="dark"] .adm308-sticky{background:#17142b}
html[data-theme="dark"] .adm308-card:hover{border-color:#4c3a7d;box-shadow:0 12px 30px rgba(0,0,0,.45)}
@media(min-width:720px){.adm308-form{grid-template-columns:repeat(2,minmax(0,1fr))}.adm308-wide{grid-column:1/-1}
 .adm308-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}.adm308-acts .btn{flex:0 1 auto}}
/* i309 tap targets, focus, desktop tab wrap */
.adm308-card a:not(.btn){display:inline-flex;align-items:center;min-height:44px;padding:0 4px}
.adm308 :focus-visible{outline:3px solid var(--purple);outline-offset:2px}
.adm308-acts .pay{flex:1 1 140px;min-height:48px;font-size:15px}
.adm308-err{background:#fef2f2;border:1px solid #fecaca;color:#991b1b;border-radius:14px;padding:14px 16px;margin-bottom:14px;line-height:1.6}
html[data-theme="dark"] .adm308-tabs{background:#12101f}
html[data-theme="dark"] .adm308-err{background:#2a1215;border-color:#7f1d1d;color:#fecaca}
@media(min-width:1024px){.adm308-tabs{flex-wrap:nowrap;overflow-x:auto}} /* i402r15 two-row sticky bar covered content on scroll; one row like mobile */
@media(prefers-reduced-motion:reduce){.adm308-tab,.adm308-card{transition:none}.adm308-card:hover{transform:none}} /* i313 motion parity */
/* i322 receipt sheet: bottom sheet mobile, centred modal desktop */
.adm322-ovl{position:fixed;inset:0;z-index:90;background:rgba(24,10,54,.55);display:flex;align-items:flex-end;justify-content:center}
.adm322-sheet{background:#fff;color:inherit;width:100%;max-width:560px;max-height:94dvh;overflow-y:auto;border-radius:22px 22px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -12px 40px rgba(42,16,101,.3)}
@media(min-width:720px){.adm322-ovl{align-items:center;padding:24px}.adm322-sheet{border-radius:22px;max-height:92dvh}}
html[data-theme="dark"] .adm322-sheet{background:#17142b;color:#f1f5f9}
.adm322-sheet h3{margin:0 0 4px;font-size:20px}
.adm322-copy{display:flex;gap:8px;align-items:stretch;margin:12px 0}
.adm322-copy code{flex:1;display:flex;align-items:center;font-size:18px;font-weight:800;letter-spacing:.04em;background:var(--canvas54,#faf9fc);border:1px dashed var(--purple,#6217ee);border-radius:12px;padding:12px 14px;overflow-wrap:anywhere}
html[data-theme="dark"] .adm322-copy code{background:#12101f}
.adm322-copy .btn{min-height:52px;flex:0 0 auto}
.adm322-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:12px;margin-top:12px}
@media(min-width:560px){.adm322-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.adm322-wide{grid-column:1/-1}}
.adm322-grid label{font-weight:700;font-size:14px;display:flex;flex-direction:column;gap:6px}
.adm322-grid input{min-height:52px;border:1px solid var(--border);border-radius:12px;padding:10px 12px;background:transparent;color:inherit}
.adm322-check{display:flex;gap:12px;align-items:center;min-height:48px; /* i402r17 tap target */font-weight:700;font-size:15px;line-height:1.5;margin-top:14px;cursor:pointer}
.adm322-check input{width:26px;height:26px;flex:0 0 auto;accent-color:var(--purple,#6217ee)}
.adm322-warn{color:#b45309;font-weight:700;font-size:14px;line-height:1.5}
html[data-theme="dark"] .adm322-warn{color:#fbbf24}
.adm322-echo{font-size:17px;font-weight:800}
.adm322-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}
.adm322-acts .btn{flex:1 1 150px;min-height:54px;font-size:16px}
.adm322-acts .btn:disabled{opacity:.45}
/* i324 integrity/cooling/frozen/kill: same card pattern, mobile stacked */
.adm324-warn{background:#fffbeb;border:1px solid #fde68a;color:#92400e;border-radius:14px;padding:12px 14px;margin-top:10px;line-height:1.6;font-size:14px}
html[data-theme="dark"] .adm324-warn{background:#2a2110;border-color:#92600e;color:#fde68a}
.adm324-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin-top:10px}
@media(min-width:720px){.adm324-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
.adm324-cell{border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:10px 12px;min-width:0;overflow-wrap:anywhere}
html[data-theme="dark"] .adm324-cell{border-color:#2e2a45}
.adm324-cell b{display:block;font-size:17px}
.adm324-cell span{color:#475569;font-size:13px}
html[data-theme="dark"] .adm324-cell span{color:#b6c2d9}
.adm324-danger{border:2px solid #fecaca}
html[data-theme="dark"] .adm324-danger{border-color:#7f1d1d}
.adm324-killrow{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 0;border-top:1px solid var(--line,#e5e7eb)}
.adm324-killrow .btn{min-height:52px;flex:0 1 220px}
/* i329 (0.9+0.10) paginated queues + money-UX safety, admin-scoped only */
.adm308 .badge.red{background:#fef2f2;color:#b91c1c}
.adm308 .badge.blue{background:#eff6ff;color:#1d4ed8}
html[data-theme="dark"] .adm308 .badge.red{background:#2a1215;color:#fca5a5}
html[data-theme="dark"] .adm308 .badge.blue{background:#172554;color:#93c5fd}
html[data-theme="dark"] .adm308 .badge.green{background:#052e16;color:#86efac}
html[data-theme="dark"] .adm308 .badge.amber{background:#2a2110;color:#fcd34d}
html[data-theme="dark"] .adm308 .badge.gray{background:#1e293b;color:#cbd5e1}
.adm329-count{display:inline-flex;align-items:center;justify-content:center;min-width:24px;height:24px;padding:0 7px;margin-left:8px;border-radius:999px;background:#dc2626;color:#fff;font-size:13px;font-weight:900;vertical-align:2px}
.adm308-tab.on .adm329-count{background:#fff;color:#b91c1c}
.adm329-skel{border:1px solid var(--line,#e5e7eb);border-radius:14px;padding:16px;margin-bottom:12px}
.adm329-skel i{display:block;height:16px;border-radius:8px;background:linear-gradient(90deg,#ede9fe,#f5f3ff,#ede9fe);margin-bottom:10px}
.adm329-skel i:last-child{width:55%;margin-bottom:0}
@media(prefers-reduced-motion:no-preference){.adm329-skel i{animation:adm329pulse 1.2s ease-in-out infinite}}
@keyframes adm329pulse{50%{opacity:.45}}
html[data-theme="dark"] .adm329-skel i{background:linear-gradient(90deg,#2e2a45,#3b3560,#2e2a45)}
.adm329-offline{background:#7f1d1d;color:#fff;border-radius:14px;padding:14px 16px;margin-bottom:14px;line-height:1.6;font-weight:700}
.adm329-webview{background:#fffbeb;border:1px solid #fde68a;color:#92400e;border-radius:14px;padding:14px 16px;margin-bottom:14px;line-height:1.6}
html[data-theme="dark"] .adm329-webview{background:#2a2110;border-color:#92600e;color:#fde68a}
.adm329-unconfirmed{background:#fffbeb;border:2px solid #f59e0b;color:#78350f;border-radius:14px;padding:16px;margin-bottom:14px;line-height:1.6}
html[data-theme="dark"] .adm329-unconfirmed{background:#2a2110;color:#fde68a}
.adm329-loadmore{display:flex;flex-direction:column;gap:8px;margin:14px 0}
.adm329-loadmore .btn{min-height:52px;font-size:16px;width:100%}
.adm329-dangerzone{margin-top:16px;padding-top:12px;border-top:1px dashed #fecaca}
.adm308 .btn.adm329-danger{background:#fff;border:2px solid #dc2626;color:#b91c1c;min-height:52px}
html[data-theme="dark"] .adm308 .btn.adm329-danger{background:#2a1215;color:#fca5a5}
.adm308-card.adm329-hit{outline:3px solid var(--purple,#6217ee);outline-offset:2px}
.adm329-linkbtn{min-width:44px;min-height:44px;border:1px solid var(--border);border-radius:10px;background:transparent;cursor:pointer;font-size:16px;vertical-align:middle;margin-left:6px}
.adm329-meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px}
.adm329-meta .btn{min-height:48px}
@media(max-width:900px){.adm308{scroll-padding-bottom:222px}
 .adm371-campform{padding-bottom:202px}} /* i402r17 match raised save bar */
@media(min-width:1200px){.adm308 .panel{padding:32px}.adm308-card{padding:24px}
 .adm308-kpi b{font-size:32px}.adm308-tab{min-height:52px;font-size:16px}}
/* i338 (1.3+1.4) verdict strip, thumbnails, payout run — same card pattern */
.adm338-verdict{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:12px 0}
@media(min-width:720px){.adm338-verdict{grid-template-columns:repeat(4,minmax(0,1fr))}}
.adm338-cell{border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:10px 12px;min-width:0;overflow-wrap:anywhere}
html[data-theme="dark"] .adm338-cell{border-color:#2e2a45}
.adm338-cell b{display:block;font-size:16px}
.adm338-cell span{color:#475569;font-size:13px}
html[data-theme="dark"] .adm338-cell span{color:#b6c2d9}
.adm338-thumbs{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}
.adm338-thumb{width:160px;max-width:46vw}
.adm338-thumb img{width:100%;height:96px;object-fit:contain;background:#6b7280;padding:10px;box-sizing:border-box; /* i402r23 solid mid-gray: r21 split backdrop hid white wordmark letters on its white half (Stake/Betway final letter looked clipped); gray contrasts white AND black logos; contain never crops */border-radius:12px;border:1px solid var(--line,#e5e7eb);display:block}
.adm338-thumb span{font-size:12px;color:#475569;font-weight:700}
html[data-theme="dark"] .adm338-thumb span{color:#b6c2d9}
.adm338-broken{height:84px;border-radius:12px;border:2px dashed #f59e0b;background:#fffbeb;color:#92400e;display:flex;align-items:center;justify-content:center;text-align:center;font-weight:800;font-size:13px;padding:8px}
html[data-theme="dark"] .adm338-broken{background:#2a2110;color:#fde68a}
.adm338-group{margin:18px 0 10px;font-size:17px}
.adm338-progress{height:14px;border-radius:999px;background:#ede9fe;overflow:hidden;margin:8px 0}
.adm338-progress i{display:block;height:100%;background:linear-gradient(90deg,var(--purple,#6217ee),var(--lime-dark,#65a30d));transition:width .3s}
html[data-theme="dark"] .adm338-progress{background:#2e2a45}
.adm338-check{display:flex;gap:10px;align-items:center;font-weight:700;font-size:15px;min-height:48px;cursor:pointer}
.adm338-check input{width:26px;height:26px;flex:0 0 auto;accent-color:var(--purple,#6217ee)}
.adm338-next{outline:3px solid var(--lime-dark,#65a30d);outline-offset:2px}
/* i339 (1.2) triage + age stripes/chips + safe bulk + compact rows:
   same card pattern, colour always paired with icon+text */
.adm339-stripe-fresh{border-left:6px solid var(--lime-dark,#65a30d)}
.adm339-stripe-waiting{border-left:6px solid #f59e0b}
.adm339-stripe-overdue{border-left:6px solid #ea580c}
.adm339-stripe-critical{border-left:6px solid #b91c1c}
.adm339-stripe-unknown{border-left:6px dashed #94a3b8}
.adm308 .badge.adm339-age-fresh{background:#f0fdf4;color:#15803d}
.adm308 .badge.adm339-age-waiting{background:#fffbeb;color:#b45309}
.adm308 .badge.adm339-age-overdue{background:#fff7ed;color:#c2410c}
.adm308 .badge.adm339-age-critical{background:#fef2f2;color:#b91c1c}
.adm308 .badge.adm339-age-unknown{background:#f1f5f9;color:#475569}
html[data-theme="dark"] .adm308 .badge.adm339-age-fresh{background:#052e16;color:#86efac}
html[data-theme="dark"] .adm308 .badge.adm339-age-waiting{background:#2a2110;color:#fcd34d}
html[data-theme="dark"] .adm308 .badge.adm339-age-overdue{background:#2a1a0c;color:#fdba74}
html[data-theme="dark"] .adm308 .badge.adm339-age-critical{background:#2a1215;color:#fca5a5}
html[data-theme="dark"] .adm308 .badge.adm339-age-unknown{background:#1e293b;color:#cbd5e1}
.adm339-row{display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap}
.adm339-row-main{flex:1 1 220px;min-width:0;overflow-wrap:anywhere}
.adm339-check{width:44px;height:44px;flex:0 0 auto;accent-color:var(--purple,#6217ee);cursor:pointer;margin-top:2px}
.adm339-expand{min-height:48px;flex:0 0 auto}
.adm339-bulkbar{border:1px dashed var(--purple,#6217ee);border-radius:14px;padding:12px 14px;margin-bottom:12px}
.adm339-bulkbar .btn{min-height:48px}
.adm339-triage-row{display:flex;gap:10px;align-items:flex-start;width:100%;text-align:left;background:transparent;border:0;border-top:1px solid var(--line,#e5e7eb);padding:12px 4px 12px 10px;cursor:pointer;font:inherit;color:inherit;min-height:56px}
.adm339-triage-row:hover{background:var(--canvas54,#faf9fc)}
html[data-theme="dark"] .adm339-triage-row{border-top-color:#2e2a45}
html[data-theme="dark"] .adm339-triage-row:hover{background:#1e1a38}
.adm339-reveal{min-height:44px;vertical-align:middle;margin-left:6px}

/* i371 glitchfix G1 visual: sticky offsets per real header/tabbar,
   badge wrap no clip, KPI clamp tabular, summary 48, pressed state,
   pay-sheet sticky footer, amber badge admin scope (dash-in77 pastel
   override must not wash out admin warning badges) */
.adm308{--adm371-hdr:64px;--adm371-tab:108px; /* i402r17 clear centre-mascot hit circle (32px above nav) or centre Save tap navigates away */scroll-padding-top:calc(var(--adm371-hdr) + env(safe-area-inset-top) + 140px)}
@media(min-width:901px){.adm308{--adm371-hdr:67px;--adm371-tab:0px}} /* i402r14 real desktop header 67, was stale 92 (25px gap) */
@media(pointer:coarse) and (max-height:500px){.adm308{--adm371-hdr:64px;--adm371-tab:100px}} /* i402r17 mascot hit area, landscape too */ /* i402r14 landscape header never shrinks to 52 (tabs clipped) */
@media(min-width:901px) and (pointer:coarse) and (max-height:500px){.adm308{--adm371-hdr:67px}}
.adm308-tabs{overscroll-behavior-x:contain} /* i402r14 rail end-swipe never chains to back-nav */
.adm308 :is(a,button,input,select,textarea,summary,[tabindex]):not(.adm308-tab){scroll-margin-top:calc(var(--adm371-hdr) + env(safe-area-inset-top) + 84px)} /* i402r35 focused control clears header+72-75px tab bar (was +76, 1px in Firefox) */
@media(min-width:1024px){.adm308 :is(a,button,input,select,textarea,summary,[tabindex]):not(.adm308-tab){scroll-margin-top:calc(var(--adm371-hdr) + 140px)}}
@media(forced-colors:active){.adm308-tab.on{outline:2px solid Highlight}.adm329-count{border:1px solid ButtonText}}
.adm308-tabs{top:calc(var(--adm371-hdr) + env(safe-area-inset-top))}
.adm371-result{position:sticky;top:calc(var(--adm371-hdr) + env(safe-area-inset-top) + 84px);z-index:7;margin-bottom:12px} /* i402r35 tab bar is 6+48+12+scrollbar+border=72-75, old +75 let banner tuck under it (Firefox thin scrollbar); +84 clears it, desktop static below */
@media(min-width:1024px){.adm371-result{position:static} .adm308-card,.adm308 .panel{scroll-margin-top:calc(var(--adm371-hdr) + 150px)}} /* i402 wrapped desktop tab bar: result never overlaps it, anchors clear it */
.adm308-card{scroll-margin-top:calc(var(--adm371-hdr) + env(safe-area-inset-top) + 140px)}
.adm308-sticky{bottom:calc(var(--adm371-tab) + env(safe-area-inset-bottom))}
.adm371-preview{position:sticky;bottom:calc(var(--adm371-tab) + env(safe-area-inset-bottom) + 8px);z-index:3}
@media(max-width:900px){.adm371-preview{position:static}} /* i402r17 preview slid under save bar, toggle hidden */
@media(pointer:coarse) and (max-height:500px){.adm308{scroll-padding-bottom:170px}.adm371-campform{padding-bottom:150px}}
.adm308 .badge{max-width:100%;min-width:0;white-space:normal;overflow-wrap:anywhere;text-align:center;line-height:1.35;align-items:center;justify-content:center}
.adm308 .badge.amber{background:#fffbeb!important;color:#b45309!important}
html[data-theme="dark"] .adm308 .badge.amber{background:#2a2110!important;color:#fcd34d!important}
.adm308-kpi b{font-size:clamp(15px,4.6vw,24px);font-variant-numeric:tabular-nums;white-space:nowrap;line-height:1.25} /* i402 $17,000.00 never wraps mid-number */
@media(min-width:720px){.adm308-kpi b{font-size:clamp(20px,2.4vw,28px)}}
@media(min-width:1200px){.adm308-kpi b{font-size:clamp(24px,2.2vw,32px)}}
/* i402r8 $17,000.00 still overflowed liability KPI cards at wider
   viewports (vw clamp grew faster than the 4-col card): size the
   amount from the CARD width (container units), label wraps inside. */
.adm308-kpi{container-type:inline-size;overflow:hidden}
.adm308-kpi b{font-size:clamp(13px,10.5cqw,28px);max-width:100%}
.adm308-kpi span{display:block;overflow-wrap:anywhere;line-height:1.45}
.adm324-cell,.adm338-cell{container-type:inline-size;overflow:hidden}
.adm324-cell b,.adm338-cell b{font-size:clamp(13px,9cqw,18px);white-space:normal;overflow-wrap:anywhere;max-width:100%} /* i402r17 $400.00 (100% of cap) clipped at 360px */
/* i402r8 sticky tab bar fully opaque (canvas var was translucent,
   card text bled through the top edge) + clear separation. */
.adm308-tabs{background:#faf9fc;border-bottom:1px solid var(--border,#e5e7eb);box-shadow:0 8px 18px rgba(42,16,101,.10);z-index:30;isolation:isolate} /* i402r22 tab bar above every content sticky (result/save/preview), below header60 — content sticky painting over tabs read as overlap */
html[data-theme="dark"] .adm308-tabs{background:#12101f;border-bottom-color:#2e2a45}
/* i402r23 tab rail scroll affordance: hidden scrollbar + right-edge
   clip hid Support/More with no hint more tabs exist. Wrapper holds
   a chevron overlay (fades out at rail end), thin scrollbar, snap. */
.adm308-tabwrap{position:sticky;top:calc(var(--adm371-hdr) + env(safe-area-inset-top));z-index:30;background:#faf9fc} /* i402r35 wrapper itself opaque: chevron fade/subpixel gap let card headings bleed through above tabs */
html[data-theme="dark"] .adm308-tabwrap{background:#12101f}
.adm308-tabwrap .adm308-tabs{position:static;scrollbar-width:thin;scroll-snap-type:x proximity;padding-right:36px}
.adm308-tabwrap .adm308-tabs::-webkit-scrollbar{display:block;height:5px}
.adm308-tabwrap .adm308-tabs::-webkit-scrollbar-thumb{background:#c4b5fd;border-radius:99px}
.adm308-tab{scroll-snap-align:start}
.adm308-tabchev{position:absolute;right:0;top:0;bottom:0;width:34px;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:900;color:var(--purple,#6217ee);background:linear-gradient(90deg,transparent,#faf9fc 55%);pointer-events:none;transition:opacity .15s}
html[data-theme="dark"] .adm308-tabchev{background:linear-gradient(90deg,transparent,#12101f 55%);color:#c4b5fd}
.adm308-tabchev.off{opacity:0}
.adm308-tabwrap,.adm308-tabs{min-width:0;max-width:100%;box-sizing:border-box} /* i402r34 rail never blows past its column (grid/flex min-width:auto) */
@media(max-width:479px){.adm308{min-width:0;max-width:100%}.adm308-tabwrap{max-width:100%}.adm308-tabs{max-width:100%}} /* i402r34 <480px phone rail fits viewport, tabs scroll inside */
.adm308 .panel>h3,.adm308-card>h3,.adm308-card>h4{scroll-margin-top:calc(var(--adm371-hdr) + env(safe-area-inset-top) + 150px)}
.adm308 summary{min-height:48px;display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:800;overflow-wrap:anywhere}
.adm308 .btn[aria-pressed="true"]{background:linear-gradient(135deg,var(--purple,#6217ee),var(--purple-deep,#4c1d95));color:#fff;border-color:transparent;box-shadow:0 6px 16px rgba(98,23,238,.25)}
html[data-theme="dark"] .adm308 .btn[aria-pressed="true"]{background:linear-gradient(135deg,var(--purple,#6217ee),var(--purple-deep,#4c1d95));color:#fff}
.adm322-acts{position:sticky;bottom:0;background:#fff;padding:12px 0 calc(4px + env(safe-area-inset-bottom));margin-top:18px;border-top:1px solid var(--border);z-index:2}
html[data-theme="dark"] .adm322-acts{background:#17142b;border-top-color:#2e2a45}
/* i382 print: payout run / audit / ledger on paper — amounts and
   accounts exactly as on screen (masked stays masked; print never
   unmasks), no nav/tabs/buttons/inputs/sticky bars/overlay. Cards
   never split across pages; dark theme prints black-on-white. */
@media print{
 .adm308-tabs,.adm308 .btn,.adm308 input,.adm308 select,.adm308 textarea,
 .adm308-sticky,.adm322-ovl,.adm339-bulkbar,.adm329-loadmore,.adm329-skel,
 .adm371-result,.adm338-progress,.adm308 summary{display:none!important}
 .adm308,.adm308 .panel,.adm308-card,.adm308-kpi,.adm324-cell,.adm338-cell{
  background:#fff!important;color:#000!important;box-shadow:none!important}
 .adm308-card,.adm308-kpi,.adm324-cell{border:1px solid #999!important;
  break-inside:avoid;page-break-inside:avoid}
 .adm308-muted,.adm324-cell span,.adm338-cell span{color:#333!important}
 .adm308 .badge{background:#fff!important;color:#000!important;border:1px solid #999}
 .adm308 details{display:block}
 .adm308 details[data-print383]>summary{display:block!important;font-weight:800} /* i383 expanded-for-print keeps its heading */
 .adm308 a{color:#000!important;text-decoration:none}
 @page{margin:12mm}
}
/* i397 in-page confirm/prompt/alert: native dialogs auto-dismiss in
   app webviews + automation; same sheet pattern as pay sheet i322 */
.adm397-ovl{position:fixed;inset:0;z-index:120;background:rgba(24,10,54,.6);display:flex;align-items:flex-end;justify-content:center}
.adm397-box{background:#fff;color:inherit;width:100%;max-width:560px;max-height:92dvh;overflow-y:auto;border-radius:22px 22px 0 0;padding:20px 20px calc(20px + env(safe-area-inset-bottom));box-shadow:0 -12px 40px rgba(42,16,101,.35)}
@media(min-width:720px){.adm397-ovl{align-items:center;padding:24px}.adm397-box{border-radius:22px}}
html[data-theme="dark"] .adm397-box{background:#17142b;color:#f1f5f9}
.adm397-msg{white-space:pre-wrap;overflow-wrap:anywhere;font-size:16px;line-height:1.65;font-weight:600}
.adm397-in{width:100%;min-height:54px;border:1px solid var(--border);border-radius:12px;padding:12px;margin-top:14px;background:transparent;color:inherit}
.adm397-acts{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px;position:sticky;bottom:0;background:inherit;padding:12px 0 calc(4px + env(safe-area-inset-bottom));z-index:2} /* i402 sticky: long confirm never pushes Cancel below fold */
.adm402-printonly{display:none}
@media print{.adm402-screenonly{display:none!important}.adm402-printonly{display:inline!important}} /* i402 revealed account never prints full */
/* i402r53 long URL/TxID/email/id values: card/muted already anywhere, but inline-flex links and thumbs flex items need explicit shrink caps or a long unbroken value can push past the card on mobile */
.adm308 a,.adm322-sheet{overflow-wrap:anywhere}
.adm308-card a:not(.btn){max-width:100%}
.adm338-thumbs>div{min-width:0;max-width:100%}
.adm397-acts .btn{flex:1 1 150px;min-height:54px;font-size:16px}
@media print{.adm397-ovl{display:none!important}}
`;
const TABS308 = [ // i329 (0.10) money-first order, badges show waiting counts
  ["overview", "🏠 Overview"], ["payouts", "💰 Payouts"], ["orders", "🎬 Orders & Proof"],
  ["applications", "📨 Applications"], ["campaigns", "📣 Campaigns"], ["promoters", "👥 Promoters"],
  ["support", "🎧 Support"], ["more", "🧰 More"],
] as const;
type Tab308 = (typeof TABS308)[number][0];
const money308 = (cents: number) => (cents < 0 ? "-$" : "$") + (Math.abs(cents) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }); // i334 shortfall sign
// i391 every target amount on one line for report confirms/cards:
// promoter/order-creator money, campaign budget/orders, order gross.
const targetLine391 = (t: ReportTarget391): string => {
  if (!t.found) return t.ambiguous
    ? "⚠️ Target ambiguous (2+ promoters match) — no enforcement / Target অস্পষ্ট"
    : "⚠️ Target not found — status only, no enforcement / Target পাওয়া যায়নি";
  const partial = t.partial ? " · ⚠️ partial (500+ records, amounts are floors)" : "";
  if (t.kind === "campaign")
    return `${t.name} · ${t.status} · budget ${money308(t.budgetCents)} · selected ${t.selected}/${t.slots} · rate ${money308(t.rateCents)}/1M · orders ${money308(t.orderAmountCents)} · paid ${money308(t.orderPaidCents)} · remaining ${money308(t.orderAmountCents - t.orderPaidCents)}${partial}`;
  const money = `available gross ${money308(t.availGrossCents)} · reserved ${money308(t.reservedCents)} · available ${money308(t.availGrossCents - t.reservedCents)} · pending ${money308(t.pendingCents)} · paid ${money308(t.paidCents)}${partial}`;
  if (t.kind === "order")
    return `${t.name} · ${t.status} · order ${money308(t.orderAmountCents)} · paid ${money308(t.orderPaidCents)} · remaining ${money308(t.orderAmountCents - t.orderPaidCents)} · cap ${t.capCents ? money308(t.capCents) : "unknown"} · views ${t.orderViews.toLocaleString("en-US")} · creator @${t.username || t.uid} · ${money}${t.payoutHold ? " · ❄ payout hold ON" : ""}${t.suspended ? " · ⛔ suspended" : ""}`;
  return `${t.name}${t.username ? ` @${t.username}` : ""} · ${t.status || "promoter"} · ${money} · strikes ${t.strikes}${t.payoutHold ? " · ❄ payout hold ON" : ""}${t.suspended ? " · ⛔ suspended" : ""}`;
};
const safeHref309 = safeHttpHref311; // i311 shared sanitizer
// i380 dates shown in Asia/Dhaka (was UTC slice: 00:30 Dhaka showed
// yesterday). Invalid/legacy strings fall back to their date part.
// i402r58 last raw-UTC-slice sites (recheck updated, proof versions,
// payout-hold date, ownership date, audit when) now use these too.
const dateDhaka380 = (iso?: string): string => {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso.slice(0, 10);
  try { return new Intl.DateTimeFormat("en-CA",
    { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(t)); } catch { return iso.slice(0, 10); }
};
const dateTimeDhaka380 = (iso?: string): string => {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return iso.slice(0, 16).replace("T", " ");
  return new Date(t).toLocaleString("en-GB",
    { timeZone: "Asia/Dhaka", hour12: false }).replace(",", "") + " (Asia/Dhaka)";
};
const ERR309: Record<string, string> = {
  "campaign-numbers-required": "Budget, slots and rate must be real numbers above 0 (slots a whole number, budget/rate exact cents — no sub-cent rounding, rate at least $0.01).",
  "campaign-cap-zero383": "Budget gives each slot a cap under $0.01 (budget must be at least $0.01 × slots). Raise the budget or lower slots first. / Budget বাড়ান বা slots কমান — প্রতি slot-এ অন্তত $0.01 cap লাগবে।",
  "campaign-text-too-long383": "A campaign text field is over its limit (title 160, brand 100, platform/category 80, brief 4000, logo link 300, tagline 80, don'ts 200 chars) — shorten it; nothing was silently cut. / লেখা সীমার বেশি — ছোট করুন।",
  "campaign-title-brand-required": "Title and brand are required.",
  "campaign-brief-required-live": "Write the brief before going live.",
  "campaign-deadline-required-live": "Set a future deadline before going live.",
  "campaign-logo-required-live": "Add the public https logo link before going live.",
  "campaign-deadline-invalid": "Deadline date is invalid.",
  "campaign-assetpack-invalid": "Check logo link (public https), colour, tagline and don'ts length.",
  "slots-below-selected": "Slots cannot go below already-selected promoters.",
  "campaign-full": "All slots are already selected.",
  "campaign-not-open": "Campaign is not live/open.",
  "campaign-deadline-passed": "Campaign deadline has passed.",
  "application-not-rejectable": "That application is no longer waiting (already decided). Refreshing…",
  "select-ghost-promoter402r27": "⛔ This application has no promoter account on record (empty/missing user) — selecting would create an order nobody can be paid for. Nothing was selected. / এই application-এর promoter account নেই — select করলে টাকা দেওয়ার কেউ থাকবে না। কিছু select হয়নি।",
  "promoter-suspended-shortlist402r27": "⛔ This promoter is suspended — shortlist is blocked like select. Unsuspend first. / এই প্রমোটার সাসপেন্ড — shortlist-ও বন্ধ, আগে আনসাসপেন্ড করুন।",
  "application-not-shortlistable": "That application is no longer waiting. Refreshing…",
  "application-not-selectable": "That application is no longer waiting. Refreshing…",
  "selected-order-broken402r24": "⛔ This application says Selected but its order is missing/mismatched/cancelled — NOT done. Check Orders before telling the promoter. / Selected লেখা থাকলেও order নেই/মেলে না — Done নয়, Orders দেখুন।",
  "proof-not-submitted309": "Proof has not been submitted yet (or already decided).",
  "application-status-known402": "⛔ That application already has a known status — refresh, nothing changed. / Application-এর status জানা আছে — refresh করুন, কিছু বদলায়নি।",
  "application-has-order402": "⛔ That application already has an order — restoring to waiting could double-order. Nothing changed. / এই application-এর order আছে — waiting-এ ফেরালে double order হতে পারে।",
  "order-status-known402": "⛔ That order already has a known status — refresh, nothing changed. / Order-এর status জানা আছে — refresh করুন, কিছু বদলায়নি।",
  "amount-above-cap309": "Amount is above the per-promoter cap (budget ÷ slots). Lower it or edit the campaign budget/slots first.",
  "amount-needs-views309": "Enter the counted views first — amount cannot be above $0 with 0 views.",
  "order-already-paid": "This order is already paid — views/amount are locked.",
  "order-in-dispute309": "⛔ This order is in dispute — resolve the dispute first (cancel-approve, extension and amount changes stay blocked until then). Nothing changed. / এই order dispute-এ আছে — আগে dispute resolve করুন, তার আগে cancel-approve চলবে না। কিছু বদলায়নি।",
  "order-closed309": "This order is closed/cancelled.",
  "dispute-already-resolved309": "That dispute was already resolved. Refreshing…",
  "payout-terminal-failed309": "That payout already failed and the balance was returned — it cannot be changed.",
  "payout-terminal-paid268": "That payout is already paid — it cannot be changed.",
  "payout-unknown-receipts402": "⛔ Unknown payout status but receipts/paid money exist — type FAIL to override, nothing changed. / অজানা status কিন্তু receipt/paid টাকা আছে — override করতে FAIL লিখুন, কিছু বদলায়নি।",
  "payout-claim-failed402r12": "⛔ Payout claim FAILED — the pay sheet did NOT open. Do NOT send money for this payout until the claim succeeds (check connection / rules). Nothing was sent or recorded. / Claim fail হয়েছে — pay sheet খোলেনি। Claim সফল না হওয়া পর্যন্ত এই payout-এর টাকা পাঠাবেন না।",
  "campaign-base-missing402r12": "⛔ Edit form base could not be read — save blocked so a stale form cannot overwrite newer campaign values. Refresh, reopen Edit, then save. Nothing was saved. / Edit form-এর base পড়া যায়নি — save বন্ধ। Refresh করে আবার Edit খুলুন। কিছু save হয়নি।",
  "payout-claim-required402r15": "⛔ No payout claim held — recording blocked so two sessions can never both send. Close and reopen the Pay sheet (it claims first), then record. Nothing recorded. / Claim নেই — Pay sheet বন্ধ করে আবার খুলুন, তারপর record করুন। কিছু record হয়নি।",
  "payout-not-payable402r15": "⛔ This payout is not pending (already paid/failed/unknown) — pay sheet did NOT open. Refresh. / এই payout pending নয় — pay sheet খোলেনি। Refresh করুন।",
  "cancel-pending402r15": "⛔ Promoter requested cancellation on this order — decide the cancel request first (Reject cancel to keep the order), then approve/revision. Nothing changed. / Promoter cancel চেয়েছে — আগে cancel-এর সিদ্ধান্ত নিন, তারপর approve। কিছু বদলায়নি।",
  "payout-claimed402": "⛔ Another admin session claimed this payout — it may already have been sent. Do NOT send again. Release only if you confirm the transfer did NOT happen. / অন্য session claim করেছে — টাকা পাঠানো হয়ে থাকতে পারে। আবার পাঠাবেন না।",
  "order-restore-paid402": "⛔ This order has paid/approved money evidence — restore blocked so it cannot be paid twice. / এই order-এ paid/approved টাকার প্রমাণ আছে — restore বন্ধ, দুইবার payment হবে না।",
  "promoter-not-verified309": "Only verified promoters can be shown publicly. Verify first.",
  "promoter-suspended315": "This promoter is suspended — unsuspend them before showing their profile publicly.",
  "cannot-suspend-self315": "You cannot suspend your own admin account.",
  "revision-note-required": "Write the revision reason first (at least 3 characters).",
  "revision-note-too-long387": "Revision reason is over 500 characters — shorten it; nothing was cut silently. / Revision কারণ ৫০০ অক্ষরের বেশি — ছোট করুন।",
  "reject-reason-too-long387": "Reject reason is over 500 characters — shorten it; nothing was cut silently. / Reject কারণ ৫০০ অক্ষরের বেশি — ছোট করুন।",
  "cancel-not-pending309": "No pending cancellation request on this order.",
  "extension-not-pending309": "That extension request is no longer pending.",
  "extension-changed402": "⛔ That extension request changed since this card loaded — refresh and decide the current request. Nothing was decided. / Extension request বদলে গেছে — refresh করে বর্তমানটা দেখে সিদ্ধান্ত নিন। কিছু decide হয়নি।",
  "order-money-released309": "Earnings are already released/paid — this order cannot be cancelled.",
  "offline329": "You are offline — money buttons are locked until the connection returns. / আপনি অফলাইন — সংযোগ ফিরে না আসা পর্যন্ত টাকার বাটন বন্ধ আছে।",
  "firestore-timeout": "Network is slow — the change may still have saved. Refresh and check before retrying.",
  "payout-allocation-stale": "Balance doesn't cover this payout from approved orders — investigate, or mark it failed. It was NOT marked paid.",
  "amount-below-paid311": "Amount is below what was already paid out on this order — it cannot go lower.",
  "cap-unknown311": "Per-promoter cap is unknown (budget/slots missing on the order snapshot). Fix campaign budget/slots, or confirm the override.",
  "brief-changed-since-application": "Campaign terms changed since this promoter applied. Confirm to select under the updated terms.",
  "dispute-close-blocked311": "This order already has paid/available money — closing without release is blocked. Release earnings instead.",
  "campaign-status-invalid313": "That campaign status is not allowed.",
  "campaign-transition-invalid360": "That campaign status change is not allowed from its current status (closed/cancelled reopen as draft first; completed is final). / বর্তমান স্ট্যাটাস থেকে এই পরিবর্তন চলবে না।",
  "campaign-not-found": "Campaign no longer exists. Refreshing…",
  "application-not-found": "Application no longer exists. Refreshing…",
  "order-not-found": "Order no longer exists. Refreshing…",
  "dispute-not-found": "Dispute no longer exists. Refreshing…",
  "payout-not-found": "Payout no longer exists. Refreshing…",
  "ticket-not-found": "Ticket no longer exists. Refreshing…",
  "invalid-views-amount": "Counted views and amount must be real numbers, 0 or above (views a whole number).",
  "dispute-order-mismatch313": "Dispute and order do not match — refresh and check before deciding.",
  // i319 friendly bn/en errors (English / বাংলা)
  "payout-hold343": "⛔ Payout hold is ON for this promoter. / এই প্রমোটারের payout hold চালু।",
  "promoter-already-selected402r9": "⛔ This promoter is already selected for this campaign (duplicate application). / এই প্রমোটার ইতিমধ্যে এই ক্যাম্পেইনে সিলেক্ট করা।",
  "deletion-waiting-applications402r9": "⛔ Waiting/selected applications first. / আগে waiting/selected application মেটান।",
  "funding-stale-total402r9": "⛔ Brand money changed in another tab — refresh and re-check the total. / অন্য ট্যাবে brand money বদলেছে — রিফ্রেশ করে মোট আবার দেখুন।",
  "funding-add-total-mismatch402r9": "⛔ Brand money amounts do not add up — refresh and re-check. / Brand money হিসাব মিলছে না — রিফ্রেশ করে আবার দেখুন।",
  "deletion-balance343": "⛔ Balance / pending payout / open dispute first. / আগে balance/payout/dispute মেটান।",
  "promoter-suspended-select319": "This promoter is suspended — unsuspend them before selecting. / এই প্রমোটার সাসপেন্ড করা আছেন — সিলেক্ট করার আগে আনসাসপেন্ড করুন।",
  "dispute-reason-required319": "Write the decision reason first (at least 3 characters). / আগে সিদ্ধান্তের কারণ লিখুন (কমপক্ষে ৩ অক্ষর)।",
  "dispute-amount-confirm-required319": "Confirm the amount at stake before deciding. / সিদ্ধান্তের আগে টাকার পরিমাণ নিশ্চিত করুন।",
  "dispute-amount-changed319": "The order amount changed since this screen loaded — refresh and confirm the new amount. / এই স্ক্রিন লোডের পর অর্ডারের টাকা বদলেছে — রিফ্রেশ করে নতুন পরিমাণ নিশ্চিত করুন।",
  "dispute-release-no-proof319": "No proof on this order — earnings cannot be released without proof. / এই অর্ডারে প্রমাণ নেই — প্রমাণ ছাড়া টাকা ছাড়া যাবে না।",
  "dispute-order-terminal319": "This order is already paid/closed — it cannot enter dispute again. / এই অর্ডার ইতিমধ্যে পেইড/বন্ধ — আবার ডিসপিউটে যাবে না।",
  "dispute-use-resolve319": "Use the dispute decision buttons (reason + amount required). / ডিসপিউটের সিদ্ধান্ত বাটন ব্যবহার করুন (কারণ + টাকা লাগবে)।",
  "ticket-status-admin-only319": "Only admin can mark a ticket answered/closed. / শুধু অ্যাডমিন টিকিট answered/closed করতে পারবেন।",
  "ticket-not-yours319": "That ticket belongs to another promoter. / এই টিকিট অন্য প্রমোটারের।",
  "admin-note-rules-pending319": "Views/amount saved, but the internal note was NOT saved (rules pending). / ভিউ/টাকা সেভ হয়েছে, কিন্তু ভেতরের নোট সেভ হয়নি।",
  "admin-note-changed402r44": "⛔ The internal note changed in another session — blocked from this stale tab so the newer note is not wiped. Refresh and re-check first. Nothing saved. / অন্য session-এ ভেতরের নোট বদলেছে — নতুন নোট মুছবে না বলে এই পুরনো tab থেকে বন্ধ। Refresh করে যাচাই করুন, কিছু সেভ হয়নি।",
  "admin-note-preserve-rules-pending402r45": "⚠️ Decision saved, but the previous admin note could NOT be preserved in note history (rules pending) — it was overwritten. / সিদ্ধান্ত সেভ হয়েছে, কিন্তু আগের admin note history-তে সংরক্ষণ হয়নি (rules pending) — overwrite হয়ে গেছে।",
  "payout-receipt-required322": "Mark Paid needs the receipt sheet (TrxID + BDT + FX). / Mark Paid করতে রসিদ শিট লাগবে (TrxID + টাকা + FX রেট)।",
  "payout-receipt-rules-pending322": "Payment NOT recorded (rules pending) — retry later. Money state unchanged. / পেমেন্ট রেকর্ড হয়নি — পরে আবার চেষ্টা করুন। টাকার অবস্থা বদলায়নি।",
  "payout-duplicate-trxid322": "This TrxID is already recorded on this payout — check the receipt history, do not pay again. / এই TrxID ইতিমধ্যে এই পেআউটে রেকর্ড আছে — রসিদ হিস্ট্রি দেখুন, আবার পেমেন্ট করবেন না।",
  "payout-overpay322": "Amount is more than the remaining balance of this request. / এই রিকোয়েস্টের বাকি টাকার চেয়ে পরিমাণ বেশি।",
  "payout-amount-invalid322": "Enter a valid USD amount above $0. / $0-এর বেশি সঠিক USD পরিমাণ লিখুন।",
  "payout-not-payable322": "This payout is no longer payable. Refreshing… / এই পেআউট আর পেমেন্ট করা যাবে না। রিফ্রেশ হচ্ছে…",
  "receipt-trxid322": "TrxID is required (at least 8 characters). / TrxID লাগবে (কমপক্ষে ৮ অক্ষর)।",
  "receipt-paidat322": "Paid date/time is invalid. / পেমেন্টের তারিখ/সময় ঠিক নেই।",
  "receipt-bdt322": "Enter the BDT amount actually sent. / আসলে যত টাকা পাঠিয়েছেন তা লিখুন।",
  "receipt-fx322": "Enter the FX rate you actually got (৳ per $1). / আসলে যে FX রেট পেয়েছেন তা লিখুন (প্রতি $1 = কত ৳)।",
  "receipt-namematch322": "Tick the name-match check first. / আগে নাম-মিল চেকবক্সে টিক দিন।",
  "receipt-last3-322": "Last 3 digits do not match the account — re-check before paying. / শেষ ৩ ডিজিট অ্যাকাউন্টের সঙ্গে মিলছে না — পেমেন্টের আগে আবার দেখুন।",
  "receipt-method-mismatch322": "Receipt method must match the requested method. / রসিদের মেথড রিকোয়েস্টের মেথডের সঙ্গে মিলতে হবে।",
  "receipt-method322": "Method must be bKash, Nagad or Binance. / মেথড bKash, Nagad বা Binance হতে হবে।",
  "payout-receipts-full322": "Too many partial payments on this request — contact support path / investigate. / এই রিকোয়েস্টে অনেকগুলো আংশিক পেমেন্ট হয়ে গেছে — খতিয়ে দেখুন।",
  // i324 friendly bn/en errors (step3)
  "payout-integrity-mismatch324": "⛔ Payout integrity mismatch — declared gross / reservation counter does not match the recomputed orders+payouts. Payment is HARD-BLOCKED, no override. Investigate, or mark failed so the promoter can re-request. / পেআউটের হিসাব মিলছে না — ঘোষিত gross / রিজার্ভেশন কাউন্টার পুনঃহিসাবের সঙ্গে মেলে না। পেমেন্ট সম্পূর্ণ বন্ধ, কোনো override নেই। খতিয়ে দেখুন, অথবা failed করে দিন যাতে প্রমোটার আবার রিকোয়েস্ট করতে পারেন।",
  "payout-integrity-unverifiable324": "Ledger too large to recompute safely — payment blocked until checked. / হিসাব যাচাই করা যাচ্ছে না — যাচাই না হওয়া পর্যন্ত পেমেন্ট বন্ধ।",
  "wallet-cooling324": "🧊 Wallet changed less than 48 hours ago — withdraw/payment is cooling. Wait, or override with a written reason (audited). / ওয়ালেট ৪৮ ঘণ্টার মধ্যে বদলেছে — উত্তোলন/পেমেন্ট cooling-এ আছে। অপেক্ষা করুন, অথবা লিখিত কারণ দিয়ে override করুন (audit হবে)।",
  "wallet-account-mismatch324": "Payout account does not match the saved wallet for this method. / পেআউট অ্যাকাউন্ট সংরক্ষিত ওয়ালেটের সঙ্গে মিলছে না।",
  "promoter-suspended-withdraw324": "Suspended account cannot withdraw. / সাসপেন্ড করা অ্যাকাউন্ট উত্তোলন করতে পারে না।",
  "promoter-suspended-payout324": "This promoter is suspended — payment blocked. Unsuspend first if the money should go out. / এই প্রমোটার সাসপেন্ড করা — পেমেন্ট বন্ধ। টাকা পাঠাতে হলে আগে আনসাসপেন্ড করুন।",
  "account-suspended-wallet324": "Suspended account cannot change wallet. / সাসপেন্ড করা অ্যাকাউন্ট ওয়ালেট বদলাতে পারে না।",
  "kill-switch-applies324": "⛔ Kill switch: new applications are paused by the owner. / Kill switch: মালিক নতুন আবেদন বন্ধ রেখেছেন।",
  "kill-switch-withdraw324": "⛔ Kill switch: withdraws are paused by the owner. / Kill switch: মালিক উত্তোলন বন্ধ রেখেছেন।",
  "kill-unknown402r25": "⛔ Kill switch state UNKNOWN — Save is disabled until it loads. Do NOT send money yet. / Kill switch-এর অবস্থা অজানা — load না হওয়া পর্যন্ত Save বন্ধ, টাকা পাঠাবেন না।",
  "preflight-unknown402r25": "⛔ Exact preflight could not be verified — Save is disabled. Do NOT send money; close, refresh and reopen the sheet. / Preflight যাচাই হয়নি — Save বন্ধ, টাকা পাঠাবেন না; refresh করে আবার খুলুন।",
  "order-stale402r25": "⛔ This order changed in another session (amount/views/status differ) — blocked from this stale tab (approve and views-only save). Refresh and re-check first. Nothing saved. / অন্য session-এ order বদলেছে — এই পুরনো tab থেকে বন্ধ। Refresh করে যাচাই করুন।",
  // i402r26 views-only proof / author-unknown / recount-above-rate /
  // dispute open-payout + float-views (amounts in errText309 detail)
  "views-only-proof-required402r26": "⛔ Views-only save blocked — no submitted proof link on this order, or its status is not proof-submitted/checking/approved. Counted views are only recorded against a real submitted proof. Nothing saved. / Proof জমা না থাকলে views সেভ বন্ধ। কিছু সেভ হয়নি।",
  "proof-author-unknown402r26": "⛔ Proof author could not be verified — approve needs a typed override reason. Nothing saved. / Author যাচাই হয়নি — typed override কারণ লাগবে।",
  "recount-above-rate402r26": "⛔ Recount final amount is still above counted views × rate — typed override reason required, downward included. Nothing was saved. / Amount এখনো views×rate-এর বেশি — typed override কারণ লাগবে।",
  "dispute-release-payout-open402r26": "⛔ A payout request is open for this promoter — complete or fail it first, then release. Nothing was released. / Payout request খোলা আছে — আগে শেষ/fail করুন, তারপর release।",
  "dispute-release-float-views402r26": "⛔ Counted views are not a whole number — release needs a typed override reason. Nothing was released. / Counted views পূর্ণ সংখ্যা নয় — typed override কারণ লাগবে।",
  "kill-switch-payouts324": "⛔ Kill switch: payouts are paused — turn it off in More → Danger zone to record a payment. / Kill switch: পেআউট বন্ধ আছে — পেমেন্ট রেকর্ড করতে More → Danger zone থেকে বন্ধ করুন।",
  "proof-correction-link324": "Correction link must be a public https link. / সংশোধনের লিংক public https হতে হবে।",
  "proof-correction-reason324": "Write the correction reason first (at least 3 characters). / আগে সংশোধনের কারণ লিখুন (কমপক্ষে ৩ অক্ষর)।",
  "admin-only324": "Owner admin only. / শুধু মালিক অ্যাডমিন।",
  "order-proof-locked311": "🔒 Proof is frozen (approved/paid/dispute) — it cannot be changed by the promoter. / প্রমাণ frozen (approved/paid/dispute) — প্রমোটার বদলাতে পারবেন না।",
  "deletion-not-requested313": "No pending deletion request for this promoter. Refreshing…",
  "campaign-idempotency-mismatch311": "This create form was already submitted with different details. Close and reopen the form to create another campaign.",
  // i334 friendly bn/en errors (1.1 brand money record)
  "funded-amount334": "Brand money amount must be a real USD amount above $0 (or clear all record fields). / ব্র্যান্ডের টাকার পরিমাণ $0-এর বেশি সঠিক USD হতে হবে (অথবা রেকর্ডের সব ঘর খালি করুন)।",
  "funded-date334": "Received date must be a real date, not in the future. / টাকা পাওয়ার তারিখ সঠিক হতে হবে, ভবিষ্যতের তারিখ নয়।",
  "funded-method334": "Write how the brand money arrived (method, e.g. bank / Binance / bKash). / ব্র্যান্ডের টাকা কীভাবে এসেছে লিখুন (method, যেমন bank / Binance / bKash)।",
  "funded-reference334": "Reference is too long (max 120 characters). / Reference বেশি লম্বা (সর্বোচ্চ ১২০ অক্ষর)।",
  "funded-reference-required402r28": "⛔ Binance/bKash/Nagad brand money needs its TxID/reference — new money without a reference is unprovable later. Nothing was recorded. / Binance/bKash/Nagad brand money-তে TxID/reference লাগবেই — reference ছাড়া নতুন টাকা রেকর্ড হবে না। কিছু রেকর্ড হয়নি।",
  "funding-ref-check-failed402r28": "⛔ Could not verify this reference against other campaigns — brand money was NOT recorded. Refresh and save again. / অন্য campaign-এর সঙ্গে reference যাচাই করা যায়নি — brand money রেকর্ড হয়নি। Refresh করে আবার save করুন।",
  "funding-ref-registry-collision402r37": "⛔ Reference registry conflict — brand money was NOT recorded. Refresh and save again. / Reference registry conflict — brand money রেকর্ড হয়নি। Refresh করে আবার save করুন।",
  "receipt-fx-hard402r28": "⛔ BDT is over 5% away from USD × FX — that figure is wrong, no override can save it. Fix BDT or FX. Nothing recorded. / টাকা USD×FX থেকে ৫%-এর বেশি দূরে — এই হিসাব ভুল, override দিয়েও save হবে না। BDT বা FX ঠিক করুন। কিছু রেকর্ড হয়নি।",
  "funded-record-rules-pending334": "Campaign saved, but the brand money record was NOT saved (rules pending) — edit and save the record again. / Campaign সেভ হয়েছে, কিন্তু ব্র্যান্ডের টাকার রেকর্ড সেভ হয়নি — edit করে আবার সেভ করুন।",
  // i338 friendly bn/en errors (1.3 proof verdict)
  "views-decreased338": "Counted views cannot go below the saved count — lower the amount instead if money must come down. / Counted views সেভ করা সংখ্যার নিচে নামানো যাবে না — টাকা কমাতে হলে amount কমান।",
  "views-parse338": "Could not read those views — type e.g. ১.৫ লাখ, 1.5M, 15 lakh or 1,500,000. / এই views পড়া যাচ্ছে না — যেমন ১.৫ লাখ, 1.5M, 15 lakh বা 1,500,000 লিখুন।",
  "approve-amount-zero362": "Approve is blocked at $0.00 — enter counted views and a real amount first. / $0-তে approve বন্ধ — আগে views ও টাকা লিখুন।",
  "ledger-sync-failed362": "Change SAVED, but payout ledger sync failed — tap 🧮 Ledger sync on the payout/promoter before paying; do NOT approve/pay again. / পরিবর্তন সেভ হয়েছে, কিন্তু ledger sync হয়নি — পেমেন্টের আগে Ledger sync করুন; আবার approve/pay করবেন না।",
  "proof-not-frozen362": "Proof is not frozen yet — promoter can still change it; correction is only for frozen proof. / প্রমাণ এখনো frozen নয়।",
  "proof-correction-same362": "That is already the current proof link — nothing to correct. / এটাই বর্তমান প্রমাণ লিংক।",
  "announcement-expiry-past368": "Expiry date is in the past — pick today or a future date, or clear expiry. / মেয়াদের তারিখ পেরিয়ে গেছে — আজ বা ভবিষ্যতের তারিখ দিন, অথবা মেয়াদ খালি রাখুন।",
  "announcement-expiry-invalid368": "Expiry date is invalid. / মেয়াদের তারিখ ঠিক নেই।",
  "announcement-too-long380": "Announcement is over 300 characters — shorten it; nothing was saved or cut. / Announcement ৩০০ অক্ষরের বেশি — ছোট করুন; কিছু সেভ বা কাটা হয়নি।",
  "cannot-warn-self380": "You cannot warn/strike your own admin account. / নিজের admin অ্যাকাউন্টে warn/strike করা যাবে না।",
  "cannot-hold-self380": "You cannot put a payout hold on your own admin account. / নিজের admin অ্যাকাউন্টে payout hold করা যাবে না।",
  "dispute-release-zero368": "Release is blocked at $0.00 — close without release instead. / $0 ছাড়া যাবে না — release ছাড়া close করুন।",
  "receipt-fx-mismatch376": "BDT does not match USD × FX (over 1% off) — fix BDT/FX, or confirm the mismatch in the sheet to record an audited override. / টাকা USD×FX হিসাবের সঙ্গে মিলছে না — ঠিক করুন, অথবা sheet-এ confirm করে override রেকর্ড করুন।",
  "dispute-close-forfeit-required376": "⛔ This order has earned money (proof/views + amount). Closing forfeits it — type the exact remaining amount and a reason of 10+ characters. / এই অর্ডারে উপার্জিত টাকা আছে — close করলে টাকা বাদ যাবে; সঠিক remaining অঙ্ক টাইপ করুন ও ১০+ অক্ষরের কারণ দিন।",
  "amount-frozen371": "⛔ Amount is frozen — this order is pending payment / reserved for a payout request. Use dispute/correction path, not amount edit. / টাকা frozen — pending payment/reserved অবস্থায় amount বদলানো যাবে না।",
  "contact-missing390": "That contact message no longer exists — refreshing. Nothing was changed. / Contact message আর নেই — refresh হচ্ছে।",
  "contact-changed390": "That contact message changed (sender differs) — refresh and recheck. Nothing was changed. / Contact বদলে গেছে — refresh করে দেখুন।",
  "contact-too-long390": "Contact message is over the ticket limit (subject 119 / body 4000 chars) — reply by email instead; nothing was truncated or converted. / Message বড় — ইমেইলে উত্তর দিন, কিছু কাটা হয়নি।",
  "contact-status-changed390": "Contact status already changed elsewhere — refreshing, your click changed nothing. / Status আগেই বদলেছে — refresh হচ্ছে।",
  "report-missing390": "That report no longer exists — refreshing. Nothing was changed. / Report আর নেই — refresh হচ্ছে।",
  "report-status-changed390": "Report status already changed elsewhere — refreshing, your click changed nothing. / Report status আগেই বদলেছে — refresh হচ্ছে।",
  "announcement-target-invalid390": "Announcement target is invalid — pick All, Promoters or Verified. Nothing was saved. / Target ঠিক নেই — কিছু সেভ হয়নি।",
  "deletion-self390": "You cannot mark your own deletion handled. / নিজের deletion handled করা যাবে না।",
  "report-target-unresolved391": "⛔ Report target could not be resolved to a real promoter/campaign/order (guest-typed ID) — no block/freeze was executed. Status decision only. / Target মেলেনি — block/freeze হয়নি।",
  "report-target-self391": "⛔ That report targets your own admin account — enforcement blocked. / নিজের অ্যাকাউন্টে enforcement বন্ধ।",
  "report-dismissed391": "⛔ Report is dismissed — reopen it before executing block/freeze. Nothing was changed. / Report dismissed — আগে reopen করুন।",
  "report-campaign-not-live391": "⛔ Campaign is not live — nothing to pause. Nothing was changed. / Campaign live নয় — pause হয়নি।",
  "report-target-changed391": "⚠️ Report target changed since it loaded — refresh and recheck amounts. Nothing was executed. / Target বদলেছে — refresh করুন।",
  "report-not-orphan391": "⚠️ That public status has a live report — decide it in the reports queue, not the orphan path. / Live report আছে — queue থেকেই সিদ্ধান্ত নিন।",
  "hold-changed391": "⚠️ Payout hold state changed elsewhere — refresh and recheck. Nothing was changed. / Hold অবস্থা বদলেছে — refresh করুন।",
  "suspend-changed402r39": "⚠️ Suspend state changed elsewhere — refresh and recheck. Nothing was changed. / Suspend অবস্থা বদলেছে — refresh করুন, কিছু বদলায়নি।",
  "public-target-missing402r40": "⛔ Promoter profile record not found — show/hide blocked, nothing was changed. / Promoter profile রেকর্ড পাওয়া যায়নি — কিছু বদলায়নি।",
  "suspend-target-missing402r39": "⛔ Promoter account record not found — suspend/unsuspend blocked, nothing was changed. / Promoter-এর অ্যাকাউন্ট রেকর্ড পাওয়া যায়নি — কিছু বদলায়নি।",
  "ownership-changed402r41": "⚠️ Channel ownership state changed elsewhere — refresh and recheck. Nothing was changed. / Channel ownership অবস্থা বদলেছে — refresh করুন, কিছু বদলায়নি।",
  "ownership-target-missing402r41": "⛔ Promoter admin record not found — ownership change blocked, nothing was changed. / Promoter admin রেকর্ড পাওয়া যায়নি — ownership বদল বন্ধ, কিছু বদলায়নি।",
  "ownership-patch-invalid402r41": "⛔ Ownership change blocked — invalid ownership data. Nothing was changed. / Ownership বদল বন্ধ — তথ্য ঠিক নেই, কিছু বদলায়নি।",
  "promoter-target-missing402r42": "⛔ Promoter account record not found — warn/strike/hold/ownership blocked, nothing was changed. / Promoter-এর অ্যাকাউন্ট রেকর্ড পাওয়া যায়নি — কিছু বদলায়নি।",
  "strike-changed402r42": "⚠️ Strike count changed elsewhere — refresh and recheck. Nothing was changed. / Strike সংখ্যা বদলেছে — refresh করুন, কিছু বদলায়নি।",
  "strike-cap391": "⛔ Strike cap (99) reached — warn blocked. / Strike সীমা (৯৯) শেষ।",
  "strike-none391": "⛔ No strike to remove. / সরানোর মতো strike নেই।",
  "deletion-changed390": "Deletion request changed (re-requested?) — refreshing, nothing was handled. / Deletion request বদলেছে — refresh হচ্ছে।",
  "deletion-settlement-unverifiable353": "Settlement could not be verified (balance/dispute check failed or too much history) — nothing was handled. Refresh and retry. / হিসাব যাচাই হয়নি — কিছু handled হয়নি।",
  "contact-guest371": "Guest contact has no account — reply by email, no ticket can be created. / Guest-এর অ্যাকাউন্ট নেই — ইমেইলে উত্তর দিন।",
  "unfunded-override-required334": "This campaign is not fully funded by recorded brand money — selecting needs a written override reason (audited). / এই campaign-এ রেকর্ড করা ব্র্যান্ডের টাকায় পুরো funded নয় — সিলেক্ট করতে লিখিত override কারণ লাগবে (audit হবে)।",
  "proof-link-required377": "⛔ Approve blocked — proof link is missing or not a readable public https post link. Fix the proof link first; money cannot release unregistered. / প্রমাণ লিংক নেই বা পড়া যাচ্ছে না — আগে লিংক ঠিক করুন।",
  "proof-registry-rules-pending377": "⛔ Approve NOT saved — duplicate-proof registry rules are not published yet. Publish firestore.rules, then approve again. Nothing was saved. / Approve সেভ হয়নি — registry rules publish হয়নি।",
  "proof-registry-collision377": "⛔ Proof registry collision — blocked, investigate before approving. Nothing saved. / Registry collision — যাচাই করুন।",
  "funded-add-negative378": "⛔ Add-instalment cannot be negative — use Correct total with a reason for a decrease. Nothing saved. / Instalment যোগ ঋণাত্মক হতে পারে না — কমাতে কারণসহ Correct total ব্যবহার করুন।",
  "funded-add-or-correction378": "⛔ Fill either Add instalment OR Correct total, not both. Nothing saved. / Add instalment অথবা Correct total — যেকোনো একটা পূরণ করুন।",
  "funded-record-unknown378": "⛔ Existing funding record could not load — refresh before changing brand money. Nothing saved. / আগের funding record লোড হয়নি — refresh করে আবার চেষ্টা করুন।",
  "funded-negative-existing379": "⛔ Recorded instalments sum is NEGATIVE — Add instalment is blocked (delta would not match the typed amount). Use Correct total with a reason. Nothing saved. / Instalment যোগফল ঋণাত্মক — Add বন্ধ, কারণসহ Correct total ব্যবহার করুন।",
  "notification-too-long381": "Notification is over 300 characters — shorten it; nothing was sent or cut. / Notification ৩০০ অক্ষরের বেশি — ছোট করুন; কিছু পাঠানো বা কাটা হয়নি।",
  "funded-instalments-full377": "⛔ Funding instalment history is full (50) — record NOT saved, history never truncated. / Instalment history পূর্ণ (৫০)।",
  // i384 friendly bn/en errors (R12)
  "reply-too-long384": "Reply is over 4000 characters — shorten it; nothing was sent or cut. / Reply ৪০০০ অক্ষরের বেশি — ছোট করুন; কিছু পাঠানো বা কাটা হয়নি।",
  "announcement-changed402r11": "⚠️ Announcement changed in another tab — refresh first. Nothing was saved. / Announcement অন্য tab-এ বদলেছে — refresh করুন।",
  "ticket-closed402r11": "🔒 Ticket is closed now — reopen first, then reply. Nothing was sent. / Ticket এখন closed — আগে reopen করুন। কিছু পাঠানো হয়নি।",
  "ticket-changed384": "⚠️ This ticket changed since it loaded (promoter replied) — refresh and read the new message before answering/closing. Nothing was sent. / টিকিট বদলেছে (promoter reply দিয়েছে) — refresh করে নতুন message পড়ুন। কিছু পাঠানো হয়নি।",
  "verification-changed392": "Verification state changed (decided in another tab?) — refreshing, nothing was changed. / Verification অবস্থা বদলেছে — refresh হচ্ছে, কিছু বদলায়নি।",
  "verification-doc-missing384": "That promoter profile no longer exists — refreshing. Nothing was changed. / প্রোফাইল আর নেই — refresh হচ্ছে। কিছু বদলায়নি।",
  "promoter-suspended-verify384": "⛔ This promoter is suspended — unsuspend before verifying. Nothing was changed. / এই প্রমোটার suspended — verify করার আগে unsuspend করুন।",
  // i385 friendly bn/en errors (R13)
  "backfill-admin-only385": "⛔ Backfill is owner-admin only. Nothing was changed. / Backfill শুধু owner-admin-এর জন্য। কিছু বদলায়নি।",
  "recount-note-required385": "⛔ Recount outcome needs a note (3+ characters). Nothing was saved. / Recount outcome-এ note লাগবে। কিছু সেভ হয়নি।",
  "recount-order-missing385": "⛔ That order no longer exists. Nothing was saved. / ওই order আর নেই। কিছু সেভ হয়নি।",
  // i386 friendly bn/en errors (R14 recount money adjustment)
  "recount-amount-required386": "⛔ Views-adjusted needs the new amount — label-only adjustment is blocked. Nothing was saved. / Views-adjusted-এ নতুন amount লাগবে — শুধু label বসবে না। কিছু সেভ হয়নি।",
  "recount-amount-invalid386": "⛔ New amount is invalid. Nothing was saved. / নতুন amount ঠিক নেই। কিছু সেভ হয়নি।",
  "recount-amount-unchanged386": "⛔ New amount equals the current amount — nothing to adjust. / নতুন amount আগেরটাই — বদলানোর কিছু নেই।",
  "recount-not-approved386": "⛔ Recount adjustment is for approved/available orders only — before approval, set the amount in the Approve form. Nothing was saved. / Approve-এর আগে Approve form-এই amount ঠিক করুন। কিছু সেভ হয়নি।",
  "recount-payout-open386": "⛔ A payout request is open for this promoter — complete or fail it first, then adjust. Nothing was saved. / এই promoter-এর payout request খোলা আছে — আগে সেটা শেষ/fail করুন, তারপর adjust। কিছু সেভ হয়নি।",
  "insufficient-available": "⛔ Withdraw amount is more than the available balance (recomputed from approved orders minus held/paid). Nothing was requested. / Available balance-এর বেশি withdraw হবে না — কিছু রিকোয়েস্ট হয়নি।",
  "invalid-payout-request": "⛔ Withdraw request is invalid — check method, amount, account number and holder name. Nothing was requested. / Withdraw তথ্য ঠিক নেই — method/amount/account/name যাচাই করুন।",
  "payout-idempotency-mismatch": "⛔ This withdraw retry carries different amount/method/account than the original request — refresh and check the existing request before trying again. Nothing new was requested. / Retry-তে আগের request-এর সঙ্গে amount/method/account মিলছে না — refresh করে আগেরটা দেখুন।",
  "payout-ledger-not-seeded353": "⛔ Payout ledger is not seeded for this promoter yet — admin: tap Ledger sync on the promoter first, then the promoter can withdraw. Nothing was requested. / Ledger seed হয়নি — admin আগে Ledger sync করুন।",
  "ticket-replies-full398": "⛔ This ticket is near the 200-reply cap — admin reply stopped so the promoter can still reply. Close it and ask for a fresh ticket. Nothing was sent. / Ticket প্রায় 200 reply-এর সীমায় — promoter-এর reply-এর জায়গা রাখতে admin reply বন্ধ। কিছু পাঠানো হয়নি।",
  "report-already-actioned398": "⚠️ This report already had a different action executed — reopen it and check the target again before another action. Nothing was executed. / এই report-এ আগেই অন্য action হয়েছে — reopen করে আবার target যাচাই করুন।",
  // i402r13 missing bn/en entries + override-required codes
  "order-already-exists": "⛔ This order already exists — it was not created again. Refresh and open the existing order. / এই order আগেই আছে — আবার তৈরি হয়নি। Refresh করে আগের order খুলুন।",
  "campaign-commitments-unverifiable374": "⛔ Campaign commitments could not be verified (orders could not be read) — budget was NOT saved. Refresh and try again. / Campaign-এর commitment যাচাই হয়নি — budget সেভ হয়নি। Refresh করে আবার চেষ্টা করুন।",
  "campaign-budget-below-commitments314": "⛔ Budget is below existing commitments (selected promoters' caps / approved amounts) — raise the budget or reduce commitments first. Nothing was saved. / Budget আগের commitment-এর নিচে — আগে budget বাড়ান বা commitment কমান। কিছু সেভ হয়নি।",
  "dispute-release-override-required402r13": "⛔ Release needs a typed override reason (stamp-only proof, unknown cap, or amount above counted views × rate) — nothing was released. / Release-এ typed override কারণ লাগবে — কিছু ছাড়া হয়নি।",
  "recount-upward-override-required402r13": "⛔ Recount needs cover: upward needs canonical proof link + registry within views×rate, and a counted-views correction must leave the amount within corrected views×rate — or a typed override reason. Nothing was saved. / Recount-এ cover লাগবে: amount views×rate-এর মধ্যে থাকতে হবে অথবা typed override কারণ — কিছু সেভ হয়নি।",
  "approve-rate-override-required402r14": "⛔ Approve amount is above counted views × rate (or rate is unknown) — typed override reason required, nothing was saved. / Amount views×rate-এর বেশি (বা rate অজানা) — typed override কারণ লাগবে, কিছু সেভ হয়নি।",
  "recount-views-invalid402r19": "⛔ Corrected counted views must be a whole number ≥ 0 with views-adjusted. Nothing was saved. / Counted views পূর্ণ সংখ্যা লিখুন।",
  "recount-views-down-amount-up402r19": "⛔ Lowering counted views while raising the amount is not a typo fix — blocked. Nothing was saved. / Views কমিয়ে amount বাড়ানো যাবে না।",
  "recount-status-unknown402r19": "⛔ This order's status is unknown/missing — restore its status first, then record the recount outcome. Nothing was saved. / আগে order status ঠিক করুন।",
  "recount-below-held386": "⛔ Adjustment would make earned gross lower than money already held/paid out — that money cannot be un-earned. Nothing was saved. / এই adjustment-এ মোট earned, আগেই দেওয়া/held টাকার নিচে নেমে যাবে — বন্ধ। কিছু সেভ হয়নি।",
};
// i377 duplicate-proof block carries first order + both amounts.
const dupProofText377 = (msg: string): string | null => {
  if (!msg.startsWith("proof-duplicate-registry377|")) return null;
  const [, firstOrder, firstAmt, , , thisAmt] = msg.split("|");
  return `⛔ Duplicate proof — this exact post already released ${money308(Number(firstAmt) || 0)} on order ${firstOrder}. This order would release ${money308(Number(thisAmt) || 0)} again. Blocked. / একই পোস্টে আগেই ${money308(Number(firstAmt) || 0)} ছাড়া হয়েছে (order ${firstOrder}) — আবার ${money308(Number(thisAmt) || 0)} ছাড়া বন্ধ।`;
};
// i377 payout blocks carry exact figures after the code.
const payoutDetailText377 = (msg: string): string | null => {
  const [code, ...v] = msg.split("|");
  const n = (i: number) => money308(Number(v[i]) || 0);
  if (code === "payout-preflight377")
    return `⛔ Pay blocked by exact preflight (${v[0]}). Request gross ${n(1)} · already paid ${n(2)} · remaining ${n(3)} · earned gross ${n(4)} · held ${n(5)} · available ${n(6)} · paying ${n(7)}. Nothing recorded — refresh and re-check. / Exact preflight-এ পেমেন্ট বন্ধ — কিছু রেকর্ড হয়নি, refresh করে যাচাই করুন।`;
  if (code === "payout-overpay322" && v.length >= 4)
    return `⛔ Paying ${n(0)} is more than remaining ${n(1)} (gross ${n(2)}, already paid ${n(3)}). Nothing recorded. / Remaining-এর বেশি পেমেন্ট বন্ধ।`;
  if (code === "payout-duplicate-trxid322" && v.length >= 2)
    return `⛔ This TrxID is already recorded${v[0] ? ` on payout ${v[0]}` : ""} — do not pay ${n(1)} again. Nothing recorded. / এই TrxID আগেই রেকর্ড আছে — আবার পেমেন্ট নয়।`;
  if (code === "payout-integrity-mismatch324" && v.length >= 6)
    return `⛔ Payout integrity mismatch — declared gross ${Number(v[0]) < 0 ? "unknown" : n(0)} · recomputed earned ${n(1)} · held ${n(2)} · counter ${Number(v[3]) < 0 ? "unknown" : n(3)} · this remaining ${n(4)} · paying ${n(5)}. HARD-BLOCKED, no override. / হিসাব মিলছে না — পেমেন্ট সম্পূর্ণ বন্ধ।`;
  if (code === "ledger-anchor-mismatch378" && v.length >= 5)
    return `⛔ Ledger anchor mismatch — anchor gross ${Number(v[0]) < 0 ? "unknown" : n(0)} · recomputed earned ${n(1)} · anchor held ${Number(v[2]) < 0 ? "unknown" : n(2)} · recomputed held ${n(3)} · paying ${n(4)}. Nothing recorded — tap 🧮 Ledger sync, then re-check. / Ledger anchor মিলছে না — Ledger sync করে যাচাই করুন।`;
  if (code === "wallet-changed378" && v.length >= 3)
    return `⛔ Wallet changed since request — request account ${v[0]} · current saved wallet ${v[1]} · paying ${n(2)}. Nothing recorded. / Request-এর পর ওয়ালেট বদলেছে — কিছু রেকর্ড হয়নি।`;
  if (code === "payout-allocation-stale" && v.length >= 4)
    return `⛔ Allocation short — paying ${n(0)} but only ${n(1)} allocatable from orders (earned ${n(2)}, held ${n(3)}). Nothing recorded. / Allocation কম — পেমেন্ট বন্ধ।`;
  return null;
};
const errText309 = (err: unknown) => {
  const m = (err as Error)?.message || "";
  if (m.startsWith("funding-nonce-amount-mismatch398|")) { // i402 changed amount after ambiguous timeout
    const [, marker398, attempted398, current398] = m.split("|").map(Number);
    return `⛔ This funding save already went through with total ${marker398 < 0 ? "unknown" : money308(marker398)} — your changed total ${money308(attempted398 || 0)} was NOT added (current recorded total ${money308(current398 || 0)}). Nothing was double-added. Refresh, reopen the campaign, check the instalment history, then add only the difference as a new instalment. / আগের save-টাই recorded হয়েছে — বদলানো amount যোগ হয়নি, double-ও হয়নি। Refresh করে campaign আবার খুলে history দেখে শুধু পার্থক্যটা নতুন instalment হিসেবে যোগ করুন।`; }
  if (m.startsWith("deletion-active-orders398|")) { // i402 active count + amounts named
    const [, count398, gross398, paid398, rest398, unknown398] =
      m.split("|").map(Number);
    return `⛔ ${count398 || "?"} active order(s) still open (checking/pending/disputed/unknown) — gross ${money308(gross398 || 0)} · paid ${money308(paid398 || 0)} · remaining ${money308(rest398 || 0)}${unknown398 ? ` · ⚠️ ${unknown398} order(s) with unknown amount` : ""}. Deletion cannot be marked handled until every order is paid or closed. Nothing was handled. / এখনো active order খোলা আছে — সব order paid/closed না হলে deletion handled হবে না।`; }
  if (m.startsWith("funding-ref-duplicate402r28|")) { // i402r28 R23 same TxID twice
    const [, camp402r28, net402r28, delta402r28] = m.split("|");
    return `⛔ This reference/TxID is already recorded on campaign ${camp402r28 || "?"} (${money308(Number(net402r28) || 0)} net) — adding ${money308(Number(delta402r28) || 0)} under the same TxID would count one receipt twice. Brand money was NOT recorded. If this is the same receipt being adjusted, use Correct total with a reason on that campaign; if the money moved, clear it there first. / এই reference/TxID আগেই campaign ${camp402r28 || "?"}-তে রেকর্ড আছে (${money308(Number(net402r28) || 0)}) — একই TxID-তে আবার ${money308(Number(delta402r28) || 0)} যোগ করলে এক রসিদ দুইবার গণনা হবে। Brand money রেকর্ড হয়নি। একই রসিদের সংশোধন হলে ওই campaign-এ কারণসহ Correct total ব্যবহার করুন; টাকা সরানো হলে আগে ওখানে clear করুন।`; }
  if (m.startsWith("funding-stale-total402r9|")) { // i402r8 other-tab instalment
    const [, expected402r8, fresh402r8, add402r8] = m.split("|").map(Number);
    return `⛔ Brand money changed after you opened this form — recorded total was ${money308(expected402r8 || 0)}, now ${money308(fresh402r8 || 0)}. Your ${add402r8 ? `instalment ${money308(add402r8)}` : "change"} was NOT saved (nothing cancelled, nothing double-added). Refresh, reopen the campaign, check the instalment history, then save again. / Form খোলার পর brand money বদলে গেছে — কিছু save হয়নি। Refresh করে campaign আবার খুলে history দেখে আবার save করুন।`; }
  if (m.startsWith("payout-status-unknown402r8|")) { // i402r8 unknown status never payable
    const [, status402r8, cents402r8] = m.split("|");
    return `⛔ This payout has unknown status "${status402r8 || "—"}" — paying ${money308(Number(cents402r8) || 0)} is blocked until its status is a known pending state. Nothing recorded. / অজানা status-এর payout পে করা বন্ধ — কিছু রেকর্ড হয়নি।`; }
  if (m.startsWith("campaign-changed402:")) // i402r7 stale edit form
    return `⛔ This campaign changed (${m.slice(20).split(",").join(", ")}) after you opened the edit form — saving would overwrite the newer values. Nothing was saved. Refresh, reopen Edit, check the current title/brief/budget/rate/slots/deadline/status, then re-apply your change. / Edit খোলার পর campaign বদলে গেছে — save করলে নতুন মান মুছে যেত। কিছু save হয়নি। Refresh করে আবার Edit খুলুন।`;
  // i402r26 pipe-detail money blocks: amounts/views named, not bare codes
  if (m.startsWith("views-only-proof-required402r26|")) {
    const [, st402r26, v402r26, amt402r26] = m.split("|");
    return `⛔ Views-only save blocked — order status "${st402r26 || "unknown"}", no submitted proof in a checking/approved state. Saving ${Number(v402r26 || 0).toLocaleString("en-US")} counted views (amount ${money308(Number(amt402r26) || 0)}) was NOT done; views are only recorded against a real submitted proof. / Proof ছাড়া views সেভ বন্ধ — কিছু সেভ হয়নি।`; }
  if (m.startsWith("dispute-release-payout-open402r26|")) {
    const [, open402r26, rem402r26, gross402r26] = m.split("|").map(Number);
    return `⛔ Release blocked — an open payout request (${money308(open402r26 || 0)} still owed) exists for this promoter. Releasing remaining ${money308(rem402r26 || 0)} of ${money308(gross402r26 || 0)} gross now would break its declared gross. Complete or fail the open request first, then release. Nothing was released. / Payout request খোলা আছে — আগে শেষ/fail করুন, তারপর release। কিছু ছাড়া হয়নি।`; }
  if (m.startsWith("dispute-release-float-views402r26|")) {
    const [, v402r26, amt402r26] = m.split("|");
    return `⛔ Counted views ${v402r26 || "?"} are not a whole number — releasing ${money308(Number(amt402r26) || 0)} needs a typed override reason. Nothing was released. / Counted views পূর্ণ সংখ্যা নয় — typed override কারণ লাগবে।`; }
  if (m.startsWith("recount-above-rate402r26|")) {
    const [, amt402r26, formula402r26, rate402r26, v402r26] =
      m.split("|").map(Number);
    return `⛔ Recount final amount ${money308(amt402r26 || 0)} is still above counted views × rate: ${(v402r26 || 0).toLocaleString("en-US")} views × ${rate402r26 ? "$" + (rate402r26 / 100).toFixed(2) + "/1M" : "rate unknown"} = ${money308(formula402r26 || 0)}. Typed override reason required (downward included). Nothing was saved. / Amount এখনো views×rate-এর বেশি — typed override কারণ লাগবে।`; }
  // i402r27 pipe-detail blocks: amounts/views named
  if (m.startsWith("select-rate-invalid402r27|")) {
    const [, bud402r27, slots402r27] = m.split("|").map(Number);
    return `⛔ Campaign rate is $0/invalid — selecting would mint an order that can never earn. Budget ${money308(bud402r27 || 0)} · slots ${slots402r27 || 0}. Fix the campaign rate first. Nothing was selected. / Campaign rate $0/ভুল — আগে rate ঠিক করুন। কিছু select হয়নি।`; }
  if (m.startsWith("select-cap-over-budget402r27|")) {
    const [, exist402r27, newCap402r27, bud402r27] = m.split("|").map(Number);
    return `⛔ Cap commitments already ${money308(exist402r27 || 0)} + this new cap ${money308(newCap402r27 || 0)} would exceed the campaign budget ${money308(bud402r27 || 0)}. Raise the budget or lower slots first. Nothing was selected. / Cap-এর যোগফল budget ছাড়িয়ে যাবে — আগে budget বাড়ান বা slots কমান। কিছু select হয়নি।`; }
  if (m.startsWith("proof-correction-paid-ack402r27|")
      || m.startsWith("proof-correction-disputed402r27|")
      || m.startsWith("proof-correction-payout-open402r27|")) {
    const [, v402r27, amt402r27, paid402r27] = m.split("|").map(Number);
    const why402r27 = m.startsWith("proof-correction-disputed402r27|")
      ? "order is in dispute — resolve the dispute first"
      : m.startsWith("proof-correction-payout-open402r27|")
        ? "an open payout request reserves this amount — complete/fail it first"
        : "paid order needs the typed RESET acknowledgement";
    return `⛔ Proof correction blocked — ${why402r27}. Counted views ${(v402r27 || 0).toLocaleString("en-US")} · amount ${money308(amt402r27 || 0)} · already paid ${money308(paid402r27 || 0)}. Nothing was changed. / প্রমাণ সংশোধন বন্ধ — কিছু বদলায়নি।`; }
  if (m.startsWith("proof-application-mismatch402r27|")
      || m.startsWith("proof-application-missing402r27|")) {
    const [, amt402r27, v402r27] = m.split("|").map(Number);
    return `⛔ Proof approve blocked — the linked application ${m.includes("missing") ? "is missing" : "belongs to a different promoter/campaign than this order"}. Approving ${money308(amt402r27 || 0)} for ${(v402r27 || 0).toLocaleString("en-US")} views was NOT done. Check the order/application link first. / Application এই order-এর নয় — approve বন্ধ, কিছু হয়নি।`; }
  const known402r13 = dupProofText377(m) || payoutDetailText377(m)
    || ERR309[m] || ERR309[m.split("|")[0]]; // i402r9 pipe-detail codes
  if (known402r13) return known402r13;
  // i402r13 unknown code: bn/en guidance, raw code kept in
  // parentheses for diagnosis — never a bare English code alone.
  if (m) return `⛔ Something went wrong — refresh and check the current state before retrying; do not repeat a money action blindly. / কিছু সমস্যা হয়েছে — refresh করে বর্তমান অবস্থা দেখে তারপর আবার চেষ্টা করুন; টাকার কাজ অন্ধভাবে আবার করবেন না। (${m.slice(0, 120)})`;
  return "sync error — check connection/permissions / সংযোগ/permissions যাচাই করুন";
};
// i377 audited override retry: prompt reason with amounts, rerun once.
async function withDupOverride377<T>(run: (reason: string) => Promise<T>,
  askPrompt397: (msg: string, def?: string) => Promise<string | null>): Promise<T> {
  try { return await run(""); } catch (e) {
    const text = dupProofText377((e as Error)?.message || "");
    if (!text) throw e;
    const reason = await askPrompt397(`${text}\nType the override reason to release anyway (audited) / Override-এর কারণ লিখুন (audit হবে):`, "");
    if (!reason || reason.trim().length < 3) throw e;
    return run(reason.trim());
  }
}
// i402r14 rate-override retry: store names amount/suggested/rate/
// views; owner types reason (audited in adminNotes), rerun once.
// Composes inside withDupOverride377 so both gates can prompt.
async function withRateOverride402r14<T>(
  run: (reason: string) => Promise<T>,
  askPrompt397: (msg: string, def?: string) => Promise<string | null>): Promise<T> {
  try { return await run(""); } catch (e) {
    const m402r14 = (e as Error)?.message || "";
    if (!m402r14.startsWith("approve-rate-override-required402r14|")) throw e;
    const [, amt402r14, sug402r14, rate402r14, views402r14] =
      m402r14.split("|").map(Number);
    const reason402r14 = await askPrompt397(
      `⛔ Amount ${money308(amt402r14 || 0)} is above views×rate: ${views402r14 || 0} views × ${rate402r14 ? "$" + (rate402r14 / 100).toFixed(2) + "/1M" : "rate unknown"} = suggested ${money308(sug402r14 || 0)}.\nType the override reason to approve anyway (audited) / Override-এর কারণ লিখুন (audit হবে):`, "");
    if (!reason402r14 || reason402r14.trim().length < 3) throw e;
    return run(reason402r14.trim());
  }
}
// i402r25 author/placement override retry: store names the proof
// author vs promoter channel (or placement vs standard); owner
// types the reason (recorded in adminNotes), rerun once. Composes
// inside the dup/rate wrappers so every gate can prompt.
async function withAuthorPlacement402r25<T>(
  run: (authorReason: string, placementReason: string) => Promise<T>,
  askPrompt397: (msg: string, def?: string) => Promise<string | null>): Promise<T> {
  let author402r25 = "", placement402r25 = "";
  for (let i402r25 = 0; i402r25 < 3; i402r25++) {
    try { return await run(author402r25, placement402r25); }
    catch (e) {
      const m402r25 = (e as Error)?.message || "";
      if (m402r25.startsWith("proof-author-mismatch402r25|") && !author402r25) {
        const [, proofCh402r25, chans402r25, why402r25, amt402r25] = m402r25.split("|");
        const reason402r25 = await askPrompt397(
          `⛔ Proof author does NOT match the promoter channel — another person's post must not be paid.\nProof: ${proofCh402r25 || "unknown"} · promoter channel: ${chans402r25 || "none on record"} · ${why402r25 || ""} · approving ${money308(Number(amt402r25) || 0)}.\nType the override reason ONLY if you verified this is the promoter's own post (recorded) / নিজের পোস্ট যাচাই করলেই override-এর কারণ লিখুন:`, "");
        if (!reason402r25 || reason402r25.trim().length < 3) throw e;
        author402r25 = reason402r25.trim(); continue;
      }
      // i402r26 unknown author: same audited override as mismatch —
      // author could not be verified, other person's post risk.
      if (m402r25.startsWith("proof-author-unknown402r26|") && !author402r25) {
        const [, proofCh402r26, chans402r26, amt402r26, views402r26] =
          m402r25.split("|");
        const reason402r26 = await askPrompt397(
          `⛔ Proof author could NOT be verified (shortlink / watch link / no channel on record) — this could be another person's post.\nProof channel: ${proofCh402r26 || "unknown"} · promoter channel: ${chans402r26 || "none on record"} · approving ${money308(Number(amt402r26) || 0)} for ${Number(views402r26 || 0).toLocaleString("en-US")} views.\nType the override reason ONLY if you opened the post and verified it is the promoter's own (recorded) / নিজের পোস্ট যাচাই করলেই override-এর কারণ লিখুন:`, "");
        if (!reason402r26 || reason402r26.trim().length < 3) throw e;
        author402r25 = reason402r26.trim(); continue;
      }
      if (m402r25.startsWith("proof-placement-override-required402r25|") && !placement402r25) {
        const [, place402r25, secs402r25, amt402r25] = m402r25.split("|");
        const reason402r25 = await askPrompt397(
          `⛔ Logo placement is NOT recorded as the standard (upper-left, full duration): placement ${place402r25 || "not recorded"} · logo ${secs402r25 === "not recorded" || !secs402r25 ? "not recorded ⚠️" : secs402r25 === "0" ? "full duration" : secs402r25 + "s"}. Approving pays ${money308(Number(amt402r25) || 0)} despite this.\nType the override reason to approve anyway (recorded) / তবু approve করতে override-এর কারণ লিখুন:`, "");
        if (!reason402r25 || reason402r25.trim().length < 3) throw e;
        placement402r25 = reason402r25.trim(); continue;
      }
      throw e;
    }
  }
  return run(author402r25, placement402r25);
}
// i338 (1.3) thumbnails: only image-like URLs (or a YouTube poster) are
// rendered as <img>; a Drive/Facebook page link is never shown as a
// "broken image" — it stays a plain link. Tap = open full size (zoom).
const imgLike338 = (url: string) =>
  /^https:\/\/[^\s]+\.(png|jpe?g|webp|gif|avif|svg)(\?[^\s]*)?$/i.test(url.trim());
// i402r19 extensionless CDN logo/screenshot URLs never rendered:
// try the <img> for any https URL that is not a known PAGE host
// (Drive/FB/IG/TikTok/YouTube pages stay plain links, never a
// fake broken-image box); onError falls back to the broken box.
const imgTry402r19 = (url: string) => {
  const u = (url || "").trim();
  if (imgLike338(u)) return true;
  if (!/^https:\/\/[^\s]+$/i.test(u) || linkHost392(u).warn) return false;
  const host = linkHost392(u).host.toLowerCase();
  return !/(^|\.)(drive\.google\.com|docs\.google\.com|facebook\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be|x\.com|twitter\.com)$/.test(host);
};
const ytThumb338 = (url: string) => {
  const c = canonicalProofUrl338(url);
  const id = c.startsWith("youtube.com/watch?v=") ? c.slice("youtube.com/watch?v=".length) : "";
  return id ? `https://img.youtube.com/vi/${id}/hqdefault.jpg` : "";
};
function Thumb338({ src, href, label }: { src: string; href: string; label: string }) {
  const [broken338, setBroken338] = useState(false);
  const [srcSeen402r19, setSrcSeen402r19] = useState(src);
  if (src !== srcSeen402r19) { setSrcSeen402r19(src); setBroken338(false); } // i402r19 corrected URL retries, never stuck broken
  if (!src) return null;
  return <div className="adm338-thumb">
    {broken338
      ? <div className="adm338-broken" role="img" aria-label={`${label} image broken`}>
          ⚠️ Image broken / ছবি ভাঙা</div>
      : <a href={safeHref309(href || src)} target="_blank" rel="noreferrer"
          aria-label={`${label} — open full size`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={src} alt={label} loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken338(true)} /></a>}
    <span>{label}</span>
  </div>;
}
// i392 destination host shown BEFORE the admin tap (mobile has no
// hover): a lookalike/http/credential/private-IP proof or social
// link is named, never hidden behind "live post ↗".
const LinkHost392 = ({ url }: { url?: string }) => {
  const h392 = linkHost392(url || "");
  if (!h392.host) return <span className="adm308-muted"> (⚠️ unreadable link / লিংক পড়া যায় না)</span>;
  return <span className="adm308-muted"> ({h392.host}
    {h392.warn ? ` ⚠️ ${h392.warn === "http" ? "http, not https"
      : h392.warn === "credentials" ? "embedded credentials"
      : "private/local host"}` : ""})</span>;
};
const emptyForm308 = (): CampaignForm308 => ({
  title: "", brand: "", category: categories[0].name, desc: "", budget: 0,
  creatorsNeeded: 1, ratePerMillion: 0, platform: "Facebook · TikTok · YouTube",
  deadlineDate: "", funded: false, status: "draft",
  fundedRecord334: { amountUsd: "", correctionUsd: "", receivedDate: "", method: "", reference: "" }, // i334+i378 blank add-field
  assetPack: { logoLink: "", colour: "", tagline: "", donts: "" },
  rights: { ...DEFAULT_RIGHTS },
});

export default function P() {
  const { user, role, loading: authLoading402 } = useAuth();
  const isAdmin = role === "admin";
  const [tab, setTab] = useState<Tab308>("overview");
  const [tabEnd402r23, setTabEnd402r23] = useState(false); // i402r23 chevron hides at rail end
  const [q, setQ] = useState("");
  const idSearchSeq402r8 = useRef(0); // i402r8 full-search race/stale
  const [idSearch402, setIdSearch402] = useState<{ busy: boolean; q402r8?: string;
    hits: AdminIdHit402[] | null; err: string }>({ busy: false, hits: null, err: "" });
  const [busy, setBusy] = useState("");
  // i362 inline result/error line: toast() is a global no-op (owner
  // removed toasts), so admin results MUST show here, sticky + dismiss.
  const [result362, setResult362] = useState<{ ok: boolean; text: string } | null>(null);
  const [offline329, setOffline329] = useState(false); // i329 (0.10)
  const [webview329, setWebview329] = useState(false);
  const busyRef309 = useRef(false); // i309 synchronous double-click guard
  const dlgOpenRef398 = useRef(false); // i398 dialog vs pay-sheet keyboard
  const paySheetOpenRef398 = useRef(false); // i398 auto-refresh stand-down
  const refreshingRef398 = useRef(0); // i398 act() vs refresh race
  const fundNonceRef398 = useRef(""); // i398 stable funding nonce per attempt
  const itemScrolledRef398 = useRef(""); // i398 deep-link scroll once
  const [itemMiss398, setItemMiss398] = useState(""); // i398 deep-link not loaded
  const refreshSeq309 = useRef(0);
  const [loadErr309, setLoadErr309] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [pending, setPending] = useState<PendingUser[]>([]);
  const [camps, setCamps] = useState<AdminCampaign[]>([]);
  const [apps, setApps] = useState<AppDoc[]>([]);
  const [orders, setOrders] = useState<OrderDoc[]>([]);
  const [payouts, setPayouts] = useState<PayoutDoc[]>([]);
  const [users, setUsers] = useState<AdminUser308[]>([]);
  const [tickets, setTickets] = useState<TicketDoc[]>([]);
  const [disputes, setDisputes] = useState<DisputeDoc[]>([]);
  const [reports, setReports] = useState<ReportDoc[]>([]);
  const [repTarget391, setRepTarget391] = useState<Record<string, ReportTarget391 | "loading" | "error">>({}); // i391 resolved target + amounts
  const [orphan391, setOrphan391] = useState<{ orphans: { id: string; status: string; reason: string; targetType: string }[]; scanned: number; truncated: boolean } | "loading" | "error" | null>(null); // i391 orphan public statuses
  const [contact, setContact] = useState<ContactMsg308[]>([]);
  const [reviews, setReviews] = useState<AdminReview308[]>([]);
  const [deletions, setDeletions] = useState<DeletionReq308[]>([]);
  const [audit, setAudit] = useState<AuditEntry[]>([]);
  const [ann, setAnn] = useState<{ on: boolean; text: string; expiresAt342?: string; target342?: string }>({ on: false, text: "", expiresAt342: "", target342: "all" }); // i380 draft being typed
  const [annLive380, setAnnLive380] = useState<{ on: boolean; text: string; expiresAt342?: string; target342?: string; rawOn402r13?: boolean } | null>(null); // i380 saved/live truth, null = unknown; i402r13 raw stored on for CAS
  const annDirtyRef380 = useRef(false); // i380 refresh never wipes a typed draft
  const [annKind381, setAnnKind381] = useState<AnnouncementKind381>("unknown"); // i381 missing vs failed vs live
  const [annExpired381, setAnnExpired381] = useState(false); // i381 saved ON but past expiry
  const [annInvalid390, setAnnInvalid390] = useState(""); // i390 invalid expiry/target in saved doc
  const [annAudience392, setAnnAudience392] = useState<{ users: number | null; verified: number | null } | null>(null); // i392 exact recipient counts
  const [refreshing390, setRefreshing390] = useState(0); // i390 refresh in-flight count (button busy)
  const [backupScope381, setBackupScope381] = useState("");
  const [backupPart402, setBackupPart402] = useState(1); // i402 part export beyond cap // i381 "" = all collections, else one chunk
  const [auditFilter342, setAuditFilter342] = useState("all");
  const [backupMsg368, setBackupMsg368] = useState(""); // i368 inline backup truth, never toast-only
  const [backupVerify382, setBackupVerify382] = useState(""); // i382 verify-only result, no writes
  const [preview342, setPreview342] = useState(false);
  const [lite343, setLite343] = useState(false); // i343 (2.5) auto on slow/save-data below
  const [kill324, setKill324] = useState<KillSwitch324>({ applies: false, withdraws: false, payouts: false }); // i324 (2.3)
  const [killLoaded374, setKillLoaded374] = useState(false);
  const [cloneFrom388, setCloneFrom388] = useState(""); // i388 clone source label in form // i374 unknown until fetched: stale all-open must never reopen a paused leg
  const [corr324, setCorr324] = useState<Record<string, { link: string; reason: string }>>({}); // i324 proof correction
  const [form, setForm] = useState<CampaignForm308>(emptyForm308());
  // i383 budget/slots/rate typed as RAW strings: a Number-controlled
  // type=number input eats the decimal point / trailing zero mid-type
  // ("10." -> 10 -> next digit makes 100x), a silent money change.
  // form.* stays numeric for save/preview; raw is what the owner sees.
  const [campRaw383, setCampRaw383] = useState({ budget: "", slots: "1", rate: "" });
  const syncCampRaw383 = (f: CampaignForm308) => setCampRaw383({
    budget: f.budget ? String(f.budget) : "",
    slots: f.creatorsNeeded ? String(f.creatorsNeeded) : "",
    rate: f.ratePerMillion ? String(f.ratePerMillion) : "" });
  const [editId, setEditId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [revNotes362, setRevNotes362] = useState<Record<string, string>>({}); // i362 revision reason (promoter sees) ≠ internal note
  const [viewsIn, setViewsIn] = useState<Record<string, string>>({});
  const [linkViewsIn402, setLinkViewsIn402] = useState<Record<string, string[]>>({}); // i402 per-link counted views
  const [fxIn338, setFxIn338] = useState<Record<string, string>>({}); // i338 (1.3) display-only taka echo rate, admin-entered, never saved
  // i338 (1.4) payout run mode: snapshot of pending ids at run start,
  // per-item checklist ticks (local only), CSV status/method filter.
  const [run338, setRun338] = useState(false);
  const [runIds338, setRunIds338] = useState<string[]>([]);
  const runIdsRef402 = useRef<string[]>([]); // i402r9 loaders read run ids via ref, never a stale closure
  runIdsRef402.current = runIds338; // i402r9
  const [check338, setCheck338] = useState<Record<string, RunCheck388>>({}); // i388 fingerprint+at
  // i388 run ticks + snapshot persist on-device (48h, fingerprint-
  // checked per payout at render): a refresh mid-run no longer
  // wipes what was already verified in the payment app.
  const RUN_KEY388 = "iftopia-admin-payout-run388";
  const persistRun388 = (ids: string[], checks: Record<string, RunCheck388>) => {
    try { localStorage.setItem(RUN_KEY388,
      JSON.stringify({ at: Date.now(), ids, checks })); } catch {}
  };
  const setCheck388 = (p: PayoutDoc, patch: Partial<RunCheck388>) => {
    const fp = runCheckFingerprint388(p.method,
      payoutRemainingCents322(p), p.account, p.holderName || "");
    const prev = runCheckValid388(check338[p.id], p.method,
      payoutRemainingCents322(p), p.account, p.holderName || "")
      ? check338[p.id] : { fp, at: Date.now() }; // i402r8 holder in fp
    const next = { ...check338, [p.id]: { ...prev, ...patch, fp, at: Date.now() } };
    setCheck338(next); persistRun388(runIds338, next);
  };
  useEffect(() => { // i388 restore run after refresh (ticks re-validated per payout)
    try { const raw = JSON.parse(localStorage.getItem(RUN_KEY388) || "null");
      const snap390 = runSnapshot390(raw, Date.now()); // i390 future/dup/empty snapshot rejected
      if (snap390) {
        setCheck338(parseRunChecks388(snap390.checks, Date.now()));
        setRunIds338(snap390.ids);
        setRun338(true);
      } else if (raw) localStorage.removeItem(RUN_KEY388);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const [csvFilter338, setCsvFilter338] = useState({ status: "all", method: "all" });
  // i380 mobile clipboard: async API fails in in-app browsers /
  // non-secure contexts — legacy textarea fallback before giving up.
  const writeClipboard380 = async (text: string): Promise<boolean> => {
    try { await navigator.clipboard.writeText(text); return true; } catch {}
    try { const ta380 = document.createElement("textarea");
      ta380.value = text; ta380.style.position = "fixed"; ta380.style.opacity = "0";
      document.body.appendChild(ta380); ta380.focus(); ta380.select();
      const ok380 = document.execCommand("copy"); ta380.remove(); return ok380;
    } catch { return false; }
  };
  const copyText338 = async (text: string, what: string): Promise<boolean> => {
    // i381 returns truth: callers ticking a checklist must not mark
    // "copied" when the clipboard actually failed.
    if (await writeClipboard380(text)) {
      setResult362({ ok: true, text: `${what} copied ✔ / কপি হয়েছে` });
      return true;
    }
    setResult362({ ok: false, text: `Copy failed — long-press to copy manually / কপি হয়নি — নিজে কপি করুন: ${text}` });
    return false;
  };
  // i381 download via in-DOM anchor (detached-anchor click is ignored
  // by some mobile/in-app browsers) + Dhaka stamp so same-day exports
  // never silently overwrite/confuse each other.
  const stampDhaka381 = () => `${todayDhaka314()}-` + new Date()
    .toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka", hour12: false })
    .replace(/:/g, "");
  const downloadBlob381 = (blob: Blob, filename: string) => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  // i380 sensitive-action audit (reveal / full-account copy / CSV
  // export): audit FIRST, fail-closed — if the remote audit write
  // fails, the sensitive action does not happen and the owner sees
  // why. Local-only audit is not enough for account/export access.
  // i382 double-tap guard for sensitive actions outside act(): a
  // second tap on Reveal/Copy/Export while its audit write is in
  // flight used to write a duplicate audit entry (and re-copy).
  // Same action+target in flight = silent no-op; sequential repeats
  // after completion stay allowed.
  const sensitiveBusyRef382 = useRef<Set<string>>(new Set());
  const auditSensitive380 = async (action: string, target: string,
      detail: string): Promise<boolean> => {
    const key382 = action + "|" + target;
    if (sensitiveBusyRef382.current.has(key382)) return false;
    sensitiveBusyRef382.current.add(key382);
    try { return await auditSensitiveInner382(action, target, detail); }
    finally { sensitiveBusyRef382.current.delete(key382); }
  };
  const auditSensitiveInner382 = async (action: string, target: string,
      detail: string): Promise<boolean> => {
    // i381 detail says ATTEMPT: this entry is written before the
    // action runs, so it must never read as proof it completed
    // (clipboard/download can still fail after a saved audit).
    const e380 = await logAudit(user?.uid || "admin", user?.name || "Admin",
      action, target, detail + " [attempt381 audit-first]");
    if (e380.remoteOk362 === false) {
      // i381 blocked attempt marked as blocked in state + local copy
      const blocked381 = " ⛔ BLOCKED381 audit remote save failed — action NOT done";
      e380.detail = cutSafe384(e380.detail + blocked381, 500);
      markAuditBlocked381(e380.id, blocked381);
    }
    setAudit((prev) => [e380, ...prev.filter((x) => x.id !== e380.id)]);
    if (e380.remoteOk362 === false) {
      setResult362({ ok: false, text: `⛔ ${action} blocked — audit log remote save failed, so the account/export was NOT shown/copied/downloaded. Refresh and retry. / Audit সেভ হয়নি বলে বন্ধ — Refresh করে আবার চেষ্টা করুন।` });
      return false;
    }
    return true;
  };
  const exportBusyRef380 = useRef(false); // i380 export double-tap guard
  const copyAccount380 = async (p: PayoutDoc) => { // i380 audited copy
    if (!await auditSensitive380("payout.account-copy380", p.id,
      `${p.method} ${maskAccount322(p.account)}`)) return;
    await copyText338(p.account, `${p.method} account`);
  };
  const [amtIn, setAmtIn] = useState<Record<string, string>>({});
  // i402r25 verify checklist ticks per order (recorded on approve)
  const [verify402r25, setVerify402r25] = useState<Record<string, Record<string, boolean>>>({});
  const [reply, setReply] = useState<Record<string, string>>({});
  const replyIdRef384 = useRef<Record<string, string>>({}); // i384 per-draft id: timeout retry never duplicates
  const [disputeReason319, setDisputeReason319] = useState<Record<string, string>>({}); // i319 required decision reason
  // i322 (0.3+0.4) receipt sheet state: one payout at a time, all
  // figures owner-entered (FX/BDT never invented or pre-filled).
  const [paySheet322, setPaySheet322] = useState<PayoutDoc | null>(null);
  const [preflight362, setPreflight362] = useState<{ ok: boolean;
    holds: Record<string, boolean>;
    ledgers: Record<string, { grossCents: number; heldCents: number } | null> } | null>(null); // i362
  // i374 merge per-page preflight: replacing dropped earlier pages' holds
  const mergePreflight374 = (r: { ok: boolean; holds: Record<string, boolean>;
    ledgers: Record<string, { grossCents: number; heldCents: number } | null> }) =>
    setPreflight362((prev) => prev ? { ok: prev.ok && r.ok,
      holds: { ...prev.holds, ...r.holds },
      ledgers: { ...prev.ledgers, ...r.ledgers } } : r);
  const [payForm322, setPayForm322] = useState({ usd: "", fx: "", bdt: "", bdtTouched: false,
    trx: "", paidAt: "", nameMatch: false, last3: "", override324: "" }); // i324 cooling override reason
  // i378 exact preflight at sheet OPEN (before money is sent
  // externally), re-checked again at submit. Hard blockers disable
  // Save; amount/TrxID-dependent blockers stay submit-time only.
  const [payPre378, setPayPre378] = useState<{ id: string; loading: boolean;
    data: PayoutExactPreflight377 | null; error: string } | null>(null);
  const payPreSeq378 = useRef(0);
  // i382 pay-sheet keyboard/focus: the only admin modal (confirm/
  // prompt are native). Escape closes ONLY when no money action is
  // busy; Tab is trapped inside the sheet; focus moves in on open
  // and returns to the Pay button on close; background scroll locks
  // (phone sheet scroll was chaining to the queue behind it).
  const paySheetRef382 = useRef<HTMLDivElement | null>(null);
  // i402r25 claim generation for the OPEN sheet: every open mints
  // "<pageLoad>.<gen>"; close/submit release only that generation.
  const payClaimGen402r25 = useRef("");
  const closePaySheet382 = () => {
    if (busyRef309.current) return; // never close mid money action
    // i402r9 closing without recording: claim stays unless owner
    // explicitly confirms the transfer did NOT happen.
    if (paySheet322) { const id402r9 = paySheet322.id;
      const gen402r25 = payClaimGen402r25.current; // i402r25 capture THIS sheet's generation
      void confirm309(`⛔ Confirm: transfer did NOT happen?\n${paySheet322.method} ${maskAccount322(paySheet322.account)} · remaining ${money308(payoutRemainingCents322(paySheet322))} · ${paySheet322.holderName || "holder not recorded"}\nOK = release claim, payout payable again. Cancel = claim stays, payout blocked. / টাকা পাঠানো হয়নি নিশ্চিত?`) // i402r19 amount on the double-send gate
        .then(async (ok402r9) => { if (!ok402r9) return;
          // i402r11 claim release is money-sensitive: audit-first,
          // fail-closed (audit fail = claim stays, payout blocked)
          if (!await auditSensitive380("payout.claim-release402r11", id402r9,
            "owner confirmed transfer did NOT happen; own-session claim release")) return;
          void releasePayoutClaim402(id402r9, gen402r25, true); }); } // i402r25 old confirm cannot release a reopened sheet's claim
    payPreSeq378.current++; setPaySheet322(null);
  };
  const paySheetOpen382 = !!paySheet322;
  paySheetOpenRef398.current = paySheetOpen382; // i398
  useEffect(() => {
    if (!paySheetOpen382) return;
    const returnTo382 = document.activeElement as HTMLElement | null;
    const prevOverflow382 = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const sheet382 = paySheetRef382.current;
    const focusables382 = () => sheet382
      ? [...sheet382.querySelectorAll<HTMLElement>(
          "button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex]:not([tabindex='-1'])")]
          .filter((el) => el.getClientRects().length > 0)
      : [];
    // Focus the first field (USD amount), not Copy — keyboard owner
    // lands where the receipt starts; sheet itself if none.
    (sheet382?.querySelector<HTMLElement>("input:not([disabled])")
      || focusables382()[0] || sheet382)?.focus();
    const onKey382 = (e: KeyboardEvent) => {
      if (dlgOpenRef398.current) return; // i398 dialog owns keyboard while open
      if (e.key === "Escape") { e.preventDefault(); closePaySheet382(); return; }
      if (e.key !== "Tab") return;
      const items382 = focusables382();
      if (!items382.length) { e.preventDefault(); return; }
      const first382 = items382[0], last382 = items382[items382.length - 1];
      const active382 = document.activeElement;
      if (e.shiftKey && (active382 === first382 || !sheet382?.contains(active382))) {
        e.preventDefault(); last382.focus();
      } else if (!e.shiftKey && (active382 === last382 || !sheet382?.contains(active382))) {
        e.preventDefault(); first382.focus();
      }
    };
    document.addEventListener("keydown", onKey382, true);
    return () => {
      document.removeEventListener("keydown", onKey382, true);
      document.body.style.overflow = prevOverflow382;
      if (returnTo382 && document.contains(returnTo382)) returnTo382.focus();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paySheetOpen382]);
  // i402r14 claim session: crypto-random PER PAGE LOAD, never
  // sessionStorage — duplicate-tab clones sessionStorage, so two
  // tabs shared one claimant and both could send externally.
  // Reload-after-send recovery = force-release confirm (existing).
  const claimSessionRef402r12 = useRef("");
  if (!claimSessionRef402r12.current) {
    const buf402r12 = new Uint8Array(16);
    try { crypto.getRandomValues(buf402r12); }
    catch { for (let i402r14 = 0; i402r14 < buf402r12.length; i402r14++)
      buf402r12[i402r14] = Math.floor(Math.random() * 256); }
    claimSessionRef402r12.current = "s402-load"
      + [...buf402r12].map((b) => b.toString(36).padStart(2, "0")).join("");
  }
  const claimSession402 = claimSessionRef402r12.current;
  const openPaySheet322 = async (p: PayoutDoc) => {
    // i402r25 fresh claim generation per sheet open
    const gen402r25 = claimSession402 + "."
      + Math.random().toString(36).slice(2, 10)
      + Date.now().toString(36).slice(-4);
    payClaimGen402r25.current = gen402r25;
    // i402m claim BEFORE the sheet (and account) shows: a second
    // session must never send the same payout externally.
    try { await claimPayout402(p.id, gen402r25); }
    catch (e402) {
      if (String((e402 as Error)?.message || "").startsWith("payout-claimed402")) {
        const heldGen402r25 = String((e402 as Error)?.message || "").split("|")[1] || ""; // i402r25 exact held generation
        // i402r9 durable claim: explicit takeover only after owner
        // confirms the earlier transfer did NOT happen.
        if (!await confirm309(ERR309["payout-claimed402"]
            + `\n${p.method} ${maskAccount322(p.account)} · remaining ${money308(payoutRemainingCents322(p))} · ${p.holderName || "holder not recorded"}` // i402r19
            + "\n\nConfirm transfer did NOT happen and release the claim? / টাকা পাঠানো হয়নি নিশ্চিত করে claim ছাড়বেন?")) {
          setResult362({ ok: false, text: ERR309["payout-claimed402"] }); return; }
        // i402r11 force-release audit-first fail-closed: releasing
        // another session's claim can enable a second external send
        if (!await auditSensitive380("payout.claim-force-release402r11", p.id,
          `${p.method} ${maskAccount322(p.account)} ${money308(payoutRemainingCents322(p))} owner confirmed earlier transfer did NOT happen`)) return;
        try { await forceReleasePayoutClaim402r9(p.id, heldGen402r25); // i402r25 only the confirmed generation
          await claimPayout402(p.id, gen402r25); }
        catch { setResult362({ ok: false, text: ERR309["payout-claimed402"] }); return; }
      } else if (String((e402 as Error)?.message || "").includes("payout-not-payable402r15")
          || String((e402 as Error)?.message || "").includes("payout-not-found")) {
        setResult362({ ok: false, text: ERR309["payout-not-payable402r15"] }); return;
      } else {
        // i402r12 FAIL-CLOSED: any other claim error (network,
        // permission, timeout) must NOT open the sheet — sending
        // unclaimed is exactly the double-send the claim prevents.
        // payoutClaims402 rules are published, so a claim error is
        // a real failure, not a deploy-window tolerance case.
        setResult362({ ok: false, text: ERR309["payout-claim-failed402r12"] });
        return;
      }
    }
    // i398 sheet shows the FULL account: audit-first, fail-closed,
    // before it opens (was: full account visible unaudited).
    if (!await auditSensitive380("payout.account-sheet398", p.id,
      `${p.method} ${maskAccount322(p.account)} ${money308(payoutRemainingCents322(p))}`)) return;
    setPayForm322({ usd: (payoutRemainingCents322(p) / 100).toFixed(2), fx: "", bdt: "",
      bdtTouched: false, trx: "", paidAt: dhakaWall383(Date.now()), // i383 Dhaka wall time, device-tz independent
      nameMatch: false, last3: "", override324: "" });
    setPaySheet322(p);
    const seq378 = ++payPreSeq378.current;
    setPayPre378({ id: p.id, loading: true, data: null, error: "" });
    fetchPayoutExactPreflight377(p.id, payoutRemainingCents322(p), "")
      .then((data) => { if (payPreSeq378.current === seq378)
        setPayPre378({ id: p.id, loading: false, data, error: "" }); })
      .catch((e) => { if (payPreSeq378.current === seq378)
        setPayPre378({ id: p.id, loading: false, data: null,
          error: errText309(e) }); });
  };
  const payPreHard378 = (p: PayoutDoc): string[] => {
    const d378 = payPre378 && payPre378.id === p.id ? payPre378.data : null;
    // i402r25 preflight unknown/failed = Save disabled (was: enabled
    // on stale figures, external send then record blocked).
    if (!d378) return payPre378?.loading ? [] : ["preflight-unknown402r25"];
    const soft378 = ["payout-allocation-stale", "payout-overpay322",
      "payout-amount-invalid322", "payout-duplicate-trxid322"];
    const hard378 = d378.blockers.filter((b) => !soft378.includes(b));
    if (d378.grossCents !== centsOf250(p)
        || d378.paidCents !== payoutPaidCents322(p)
        || d378.method !== p.method || d378.account !== p.account
        || d378.status !== p.status) hard378.push("sheet-stale377");
    return hard378;
  };
  // i324 (0.5) wallet age/cooling from the loaded promoter stamp;
  // the store transaction re-checks fresh — this is display + gating.
  const coolingOf324 = (ownerUid?: string) => {
    const u = users.find((x) => x.uid === ownerUid);
    return walletCooling324({ changedAtMs: u?.walletChangedAt324 ? Date.parse(u.walletChangedAt324) : null,
      firstAtMs: u?.walletFirstAt324 ? Date.parse(u.walletFirstAt324) : null,
      changeCount: u?.walletChangeCount324 ?? null, nowMs: Date.now() });
  };
  const ageText324 = (ms: number | null) => ms === null ? "unknown"
    : ms < 3600e3 ? `${Math.max(0, Math.floor(ms / 60e3))}m ago`
    : ms < 48 * 3600e3 ? `${Math.floor(ms / 3600e3)}h ago` : `${Math.floor(ms / 86400e3)}d ago`;
  const payCents322 = Math.round((Number(payForm322.usd) || 0) * 100);
  // i402 Binance pays USD/USDT — no BDT is sent. Blank FX/BDT records
  // the USD equivalent (fx 1, bdtPaisa = usdCents) instead of forcing
  // an invented taka figure; BDT tiles exclude Binance receipts.
  const binance402 = paySheet322?.method === "Binance" && !payForm322.fx && !payForm322.bdt;
  const fxNum322 = binance402 ? 1 : Number(payForm322.fx) || 0;
  const bdtPaisa322 = binance402 ? payCents322 : Math.round((Number(payForm322.bdt) || 0) * 100);
  const sheetErrs322 = paySheet322 ? validateReceipt322(
    { trxId: payForm322.trx, paidAt: dhakaWallToIso383(payForm322.paidAt), // i383 Dhaka wall -> UTC
      bdtPaisa: bdtPaisa322, fxRate: fxNum322, method: paySheet322.method,
      usdCents: payCents322, nameMatch: payForm322.nameMatch, accountLast3: payForm322.last3 },
    { method: paySheet322.method, account: paySheet322.account })
    .concat(payCents322 > payoutRemainingCents322(paySheet322) ? ["payout-overpay322"] : [])
    .concat(coolingOf324(paySheet322.ownerUid).cooling && payForm322.override324.trim().length < 3
      ? ["wallet-cooling324"] : []) // i324 override reason mandatory while cooling
    .concat(kill324.payouts ? ["kill-switch-payouts324"] : [])
    .concat(!killLoaded374 ? ["kill-unknown402r25"] : []) // i402r25 unknown kill state disables Save
    .concat(preflight362?.holds[paySheet322.ownerUid || ""] ? ["payout-hold343"] : []) // i362 preflight in sheet too
    .concat(users.find((x) => x.uid === paySheet322.ownerUid)?.suspended ? ["promoter-suspended-payout324"] : [])
    .concat(offline329 ? ["offline329"] : []) : []; // i324 kill switch; i329 offline lock
  const submitPaySheet322 = async () => {
    const p = paySheet322; if (!p || sheetErrs322.length) return;
    if (payPre378?.loading || payPreHard378(p).length) return; // i378 sheet-open block
    // i362 BDT vs USD×FX mismatch (>1%) needs an explicit confirm:
    // a mistyped FX/BDT must never silently become the receipt truth.
    const expectedBdt362 = Math.round(payCents322 * fxNum322);
    let fxOverride376 = "";
    if (fxNum322 > 0 && bdtPaisa322 > 0 && expectedBdt362 > 0
        && Math.abs(bdtPaisa322 - expectedBdt362) > Math.max(100, expectedBdt362 * 0.01)) {
      // i376 mismatch needs a written audited reason, not a bare confirm
      const typed376 = await prompt397(`⚠️ BDT ${bdtEcho322(bdtPaisa322)} does not match ${money308(payCents322)} × FX ${fxNum322} = ${bdtEcho322(expectedBdt362)} (implied FX ${(bdtPaisa322 / payCents322).toFixed(2)}). Override is allowed only within 5% (i402r28).\nType the override reason to save anyway (audited) / Override-এর কারণ লিখুন (audit হবে):`, "");
      if (!typed376 || typed376.trim().length < 3) return;
      fxOverride376 = typed376.trim();
    }
    const remaining = payoutRemainingCents322(p);
    const completes = payCents322 === remaining;
    let done322 = false;
    await act(completes ? "payout.paid" : "payout.partial", p.id, async () => {
      // i377 exact preflight on fresh reads before money commits: sheet
      // figures (gross/paid/method/account/status) must still match, and
      // earned/held/available/kill/hold/TrxID/allocation must be clean.
      const pre377 = await fetchPayoutExactPreflight377(p.id, payCents322, payForm322.trx.trim());
      const stale377 = pre377.grossCents !== centsOf250(p)
        || pre377.paidCents !== payoutPaidCents322(p)
        || pre377.method !== p.method || pre377.account !== p.account
        || pre377.status !== p.status;
      const blockers377 = [...pre377.blockers, ...(stale377 ? ["sheet-stale377"] : [])];
      if (blockers377.length)
        throw new Error(`payout-preflight377|${blockers377.join(",")}`
          + `|${pre377.grossCents}|${pre377.paidCents}|${pre377.remainingCents}`
          + `|${pre377.earnedGrossCents}|${pre377.heldCents}|${pre377.availableCents}`
          + `|${payCents322}`);
      // i378 wallet swapped since request: typed acknowledgement with
      // both masked accounts + amount, audited in the payment tx.
      let walletChangedReason378 = "";
      if (pre377.walletChanged378) {
        const typed378 = await prompt397(
          `⚠️ Wallet changed since request / Request-এর পর ওয়ালেট বদলেছে\n`
          + `Request account ${maskAccount322(p.account)} · current saved wallet ${pre377.savedAccountMasked378}`
          + `${pre377.savedHolder378 ? ` (${pre377.savedHolder378})` : ""} · paying ${money308(payCents322)} of remaining ${money308(pre377.remainingCents)}.\n`
          + `Type the acknowledgement reason to pay the REQUEST account anyway (audited) / কারণ লিখুন (audit হবে):`, "");
        if (!typed378 || typed378.trim().length < 3)
          throw new Error(`wallet-changed378|${maskAccount322(p.account)}`
            + `|${pre377.savedAccountMasked378}|${payCents322}`);
        walletChangedReason378 = typed378.trim();
      }
      await recordPayoutPayment322(p.id, { trxId: payForm322.trx.trim(),
        paidAt: dhakaWallToIso383(payForm322.paidAt), bdtPaisa: bdtPaisa322, // i383
        fxRate: fxNum322, method: p.method, usdCents: payCents322,
        nameMatch: payForm322.nameMatch, accountLast3: payForm322.last3.trim() }, // i353 true tick
        { walletOverrideReason324: payForm322.override324.trim(),
          fxOverrideReason376: fxOverride376,
          walletChangedReason378, claimSession402: payClaimGen402r25.current }); // i402r25 sheet generation
      done322 = true;
    }, { uid: p.ownerUid || "", icon: "💰",
      text: completes ? `Payout sent: ${money308(payCents322)} to your ${p.method}. TrxID ${payForm322.trx.trim()}.`
        : `Partial payout sent: ${money308(payCents322)} to your ${p.method}. Remaining ${money308(remaining - payCents322)} is still payable. TrxID ${payForm322.trx.trim()}.`,
      href: "/dashboard/payment" },
      // i402r55 blank-FX Binance audit must not record the USD
      // placeholder as taka sent (৳100.00 @1 for a $100 Binance pay)
      `${money308(payCents322)} ${p.method} ${maskAccount322(p.account)} Trx ${maskTrx322(payForm322.trx)} ${binance402 ? "Binance USD (no BDT sent)" : `${bdtEcho322(bdtPaisa322)} @${fxNum322}`}`); // i322 audit masked
    if (done322) { void releasePayoutClaim402(p.id, payClaimGen402r25.current, true); // i402r25 setPaySheet322(null); // i402r9 receipt recorded // i402m
      setCheck338((m) => { const n = { ...m }; delete n[p.id];
        if (run338) persistRun388(runIds338, n); return n; }); } // i338+i390 persist: 48h from last payment, not last tick
  };
  const [notifTo, setNotifTo] = useState("");
  // i329 (0.9+0.10) paginated queues + counts + URL/offline state.
  const [counts329, setCounts329] = useState<AdminCounts329 | null>(null);
  const [liab334, setLiab334] = useState<LiabilityBoard334 | null>(null); // i334 liability board
  const [money345, setMoney345] = useState<AdminMoney345 | null>(null); // i345 all amounts
  const [backfill385, setBackfill385] = useState<BackfillReport385 | null>(null); // i385 dry-run report
  const [stale355, setStale355] = useState<string[]>([]); // i355 stale-on-failure visibly marked
  const countsRef390 = useRef<AdminCounts329 | null>(null); // i390 merge base
  const liabRef390 = useRef<LiabilityBoard334 | null>(null);
  const moneyRef390 = useRef<AdminMoney345 | null>(null);
  const fundInitialRef334 = useRef(JSON.stringify(emptyForm308().fundedRecord334));
  const fundKnownRef334 = useRef(true); // i334 false = record unreadable, empty form must not wipe it
  const formSnapRef376 = useRef(JSON.stringify(emptyForm308())); // i376 full-form dirty snapshot
  type PageMeta329 = { cursor: AdminCursor329 | null; hasMore: boolean;
    total: number | null; indexPending329?: boolean; legacy329?: boolean;
    partial398?: boolean; // i398
    emptyScan402r19?: boolean; // i402r19 load-more scanned, 0 new
    loaded: boolean; loading: boolean; loadedCount391?: number }; // i391 refresh preserve
  const [pageMeta329, setPageMeta329State] = useState<Record<string, PageMeta329>>({});
  const pageMetaRef329 = useRef<Record<string, PageMeta329>>({});
  const setPageMeta329 = (fn: (m: Record<string, PageMeta329>) => Record<string, PageMeta329>) => {
    pageMetaRef329.current = fn(pageMetaRef329.current);
    setPageMeta329State(pageMetaRef329.current);
  };
  const [loadedTabs329, setLoadedTabs329] = useState<string[]>([]);
  const [lookupFail371, setLookupFail371] = useState<string[]>([]); // i371 supporting-lookup failures, never swallowed
  const loadedTabsRef329 = useRef<Set<string>>(new Set());
  const loadersRef329 = useRef<Record<string, () => Promise<boolean>>>({});
  // i375 lazy panels (reviews/audit/deletions): fresh-reload fns + which
  // are currently open, so refresh never leaves stale rows on screen.
  const lazyFreshRef375 = useRef<Record<string, () => Promise<boolean>>>({});
  const lazyOpenRef375 = useRef<Set<string>>(new Set());
  const loadTabRef402 = useRef<((tabId: Tab308, force?: boolean) =>
    Promise<boolean>) | null>(null); // i402r9 popstate calls latest loadTab
  const lastRefreshRef375 = useRef(0); // i375 focus/online resync debounce
  const queueSeqRef329 = useRef<Record<string, number>>({});
  const tabRef329 = useRef<Tab308>("overview");
  const [lastUpdated329, setLastUpdated329] = useState("");
  const [item329, setItem329] = useState("");
  const [unconfirmed329, setUnconfirmed329] = useState<
    { label: string; target: string; at: string; result: string } | null>(null);
  // i338 (1.3) duplicate proof links across the loaded orders (canonical)
  const dupMap338 = useMemo(() => duplicateProof338(orders.map((o) =>
    ({ id: o.id, proofLink: o.proofLink, liveLink: o.proof?.liveLink, proofLinks: o.proofLinks }))), [orders]);
  const trunc311 = Object.entries(pageMeta329)
    .filter(([, m]) => m.hasMore).map(([n]) => n); // i313 truncated queues never hard-block
  const tabReady329 = loadedTabs329.includes(tab);
  // i339 (1.2) triage feed + safe-bulk selection + compact-row expand
  // + payout account reveal (masked by default, reveal is deliberate).
  const [triage339, setTriage339] = useState<TriageRow339[]>([]);
  const [triageMeta339, setTriageMeta339] = useState<
    { loaded: boolean; loading: boolean; failed: string[]; approximate: boolean }>( // i390 capped388 dead, removed
    { loaded: false, loading: false, failed: [], approximate: false });
  const triageSeqRef339 = useRef(0);
  const [sel339, setSel339] = useState<Record<string, string[]>>({});
  const [p360_341, setP360_341] = useState<Record<string, Promoter360_341 | "loading" | "error">>({});
  const dupFlags341 = useMemo(() => duplicateFlags341(users), [users]); // i341 warn-only
  const appChanDup402r24 = useMemo(() => // i402r24 A4 own channel link checked
    applicationChannelDup402r24(apps, users), [apps, users]);
  const [p360Cap387, setP360Cap387] = useState<Record<string, number>>({});
  const [p360Show387, setP360Show387] = useState<Record<string, number>>({});
  const p360Seq402r8 = useRef<Record<string, number>>({}); // i402r8 360 race
  const load360_341 = async (uid: string, cap387?: number) => {
    // i402r8 a slow earlier load (or one started before a refresh
    // cleared the cache) must never overwrite a newer 360.
    const seq402r8 = (p360Seq402r8.current[uid] =
      (p360Seq402r8.current[uid] || 0) + 1);
    setP360_341((m) => ({ ...m, [uid]: "loading" }));
    try { const d = await fetchPromoter360_341(uid,
        cap387 ?? p360Cap387[uid] ?? 500); // i387 load-more cap sticks
      if (p360Seq402r8.current[uid] === seq402r8)
        setP360_341((m) => ({ ...m, [uid]: d })); }
    catch { if (p360Seq402r8.current[uid] === seq402r8)
      setP360_341((m) => ({ ...m, [uid]: "error" })); }
  };
  // i369 verification blind fix: approve/reject/bulk stay disabled
  // until the promoter's full doc (channels/socials/suspended) is
  // actually loaded — never decide from the queue row alone.
  const [verifyDoc369, setVerifyDoc369] = useState<Record<string, "loading" | "error" | "missing">>({});
  const [del360_369, setDel360_369] = useState<Record<string, Promoter360_341 | "loading" | "error">>({});
  const [exp339, setExp339] = useState<Record<string, boolean>>({});
  const [reveal339, setReveal339] = useState<Record<string, boolean>>({});
  const verifySeq402r10 = useRef<Record<string, number>>({}); // i402r10 verify-doc race
  const delSeq402r10 = useRef<Record<string, number>>({}); // i402r10 del360 race
  const loadVerifyDoc369 = async (uid: string) => { // i369 one promoter doc
    // i402r10 slow earlier load / pre-refresh load never repopulates
    const seq402r10 = (verifySeq402r10.current[uid] =
      (verifySeq402r10.current[uid] || 0) + 1);
    setVerifyDoc369((m) => ({ ...m, [uid]: "loading" }));
    try { const found = await fetchAdminUsersByIds329([uid]);
      if (verifySeq402r10.current[uid] !== seq402r10) return;
      if (found.length) { upsert329(setUsers, found, (u) => u.uid);
        setVerifyDoc369((m) => { const n = { ...m }; delete n[uid]; return n; }); }
      else setVerifyDoc369((m) => ({ ...m, [uid]: "missing" })); }
    catch { if (verifySeq402r10.current[uid] === seq402r10)
      setVerifyDoc369((m) => ({ ...m, [uid]: "error" })); }
  };
  const loadDelAmounts369 = async (uid: string) => { // i369 deletion amounts first
    const seq402r10 = (delSeq402r10.current[uid] =
      (delSeq402r10.current[uid] || 0) + 1); // i402r10 stale amounts never actionable
    setDel360_369((m) => ({ ...m, [uid]: "loading" }));
    try { const d = await fetchPromoter360_341(uid);
      if (delSeq402r10.current[uid] === seq402r10)
        setDel360_369((m) => ({ ...m, [uid]: d })); }
    catch { if (delSeq402r10.current[uid] === seq402r10)
      setDel360_369((m) => ({ ...m, [uid]: "error" })); }
  };
  const toggleSel339 = (queue: string, id: string, on: boolean) =>
    setSel339((m) => ({ ...m, [queue]: on
      ? [...new Set([...(m[queue] || []), id])]
      : (m[queue] || []).filter((x) => x !== id) }));
  const campKeyRef311 = useRef(""); const notifNonceRef311 = useRef(0);
  const manualNotifKey402r13 = useRef<{ sig: string; key: string }>(
    { sig: "", key: "" }); // i402r13 manual retry reuses its key
  const newCampKey311 = () => { campKeyRef311.current = Date.now().toString(36) + Math.random().toString(36).slice(2, 12); };
  const [notifText, setNotifText] = useState("");

  // i329 (0.9) per-tab lazy load: opening admin reads counts + the
  // active tab's first pages only (≤150-read budget model in store),
  // never all 13 queues. Load more appends the next cursor page.
  const upsert329 = <T,>(setter: (fn: (prev: T[]) => T[]) => void,
    items: T[], key: (x: T) => string) =>
    setter((prev) => { const m = new Map(prev.map((x) => [key(x), x]));
      items.forEach((x) => m.set(key(x), x)); return [...m.values()]; });
  // i375 returns success so a failed tab is never marked loaded.
  async function loadQueue329<T>(name: string, label: string,
    fetcher: (c: AdminCursor329 | null) => Promise<AdminPage329<T>>,
    setter: (fn: (prev: T[]) => T[]) => void, key: (x: T) => string,
    append = false, after?: (items: T[]) => Promise<void>): Promise<boolean> {
    const meta = pageMetaRef329.current[name];
    if (append && !meta?.cursor) return true;
    const seq = (queueSeqRef329.current[name] = (queueSeqRef329.current[name] || 0) + 1);
    setPageMeta329((m) => ({ ...m, [name]: { cursor: m[name]?.cursor ?? null,
      hasMore: m[name]?.hasMore ?? false, total: m[name]?.total ?? null,
      loaded: m[name]?.loaded ?? false, loading: true,
      loadedCount391: m[name]?.loadedCount391 } })); // i391
    try {
      // i391 refresh/action used to collapse every queue to page 1:
      // rows the owner had paged to (and their scroll place) vanished
      // mid-work on mobile. A fresh load now refetches enough pages
      // to cover the previously loaded rows (bounded 500/queue;
      // QueueFooter still shows loaded/total + Load more).
      let page = await fetcher(append ? meta.cursor : null);
      let allItems391 = page.items;
      if (!append) {
        const pages391 = refreshPages391(meta?.loadedCount391 || 0);
        for (let i391 = 1; i391 < pages391 && page.hasMore
            && page.cursor; i391++) {
          if (queueSeqRef329.current[name] !== seq) return true;
          page = await fetcher(page.cursor);
          allItems391 = mergeAdminPage329(allItems391, page.items, key);
        }
      }
      if (queueSeqRef329.current[name] !== seq) return true; // newer load wins
      setter((prev) => append ? mergeAdminPage329(prev, page.items, key) : allItems391);
      setPageMeta329((m) => ({ ...m, [name]: { cursor: page.cursor,
        hasMore: page.hasMore,
        // i402r19 fresh load takes its OWN total (null = unknown):
        // retaining the old total printed "Showing 40 of 120" after
        // the queue shrank + count failed. Append = same scan, keep.
        total: append ? page.total ?? m[name]?.total ?? null : page.total,
        emptyScan402r19: append && page.items.length === 0 && page.hasMore,
        indexPending329: page.indexPending329, legacy329: page.legacy329,
        partial398: page.partial398,
        loaded: true, loading: false,
        loadedCount391: append
          ? (m[name]?.loadedCount391 || 0) + page.items.length
          : allItems391.length } }));
      setLoadErr309((prev) => prev.filter((x) => x !== label && !x.startsWith(label + " ("))); // i396
      if (after) { try { await after(append ? page.items : allItems391);
          setLookupFail371((prev) => prev.filter((x) => x !== label)); }
        catch { setLookupFail371((prev) => prev.includes(label) ? prev : [...prev, label]); } } // i371 banner + blind actions disabled
      return true;
    } catch (e396) {
      if (queueSeqRef329.current[name] !== seq) return true;
      setPageMeta329((m) => ({ ...m, [name]: { cursor: m[name]?.cursor ?? null,
        hasMore: m[name]?.hasMore ?? false, total: m[name]?.total ?? null,
        loaded: m[name]?.loaded ?? false, loading: false,
        loadedCount391: m[name]?.loadedCount391 } })); // i391
      // i396 keep the error code: "orders" alone hid invalid-argument
      const code396 = String((e396 as { code?: string })?.code || "").slice(0, 40);
      const label396 = code396 ? `${label} (${code396})` : label;
      setLoadErr309((prev) => [...prev.filter((x) => x !== label
        && !x.startsWith(label + " (")), label396]); // i309 failure shown, never fake-empty
      return false; // i375 failed queue: tab stays unloaded, retry on revisit
    }
  }
  const supportUsers329 = async (uids: string[]) => {
    // i391 chunk: by-id lookup caps at 50, preserved refresh can
    // carry 500 rows — names/suspended must not silently stop at 50
    const uniq391 = [...new Set(uids.filter(Boolean))];
    for (let i391 = 0; i391 < uniq391.length; i391 += 50) {
      const found = await fetchAdminUsersByIds329(
        uniq391.slice(i391, i391 + 50));
      upsert329(setUsers, found, (u) => u.uid);
    }
  };
  // i360 supporting campaign lookups live in their OWN map: they must
  // never pollute the campaigns queue list/counts (support rows only).
  const [supportCamps360, setSupportCamps360] = useState<Record<string, AdminCampaign>>({});
  const supportCamps329 = async (ids: string[]) => {
    const uniq391 = [...new Set(ids.filter(Boolean))]; // i391 chunk >50
    for (let i391 = 0; i391 < uniq391.length; i391 += 50) {
      const found = await fetchAdminCampaignsByIds329(
        uniq391.slice(i391, i391 + 50));
      setSupportCamps360((m) => { const n = { ...m };
        found.forEach((c) => { n[c.id] = c; }); return n; });
    }
  };
  const campOf360 = (id?: string) => camps.find((c) => c.id === id)
    || (id ? supportCamps360[id] : undefined);
  function loadTab329(tabId: Tab308, force = false): Promise<boolean> {
    if (!force && loadedTabsRef329.current.has(tabId)) return Promise.resolve(true);
    loadedTabsRef329.current.add(tabId);
    setLoadedTabs329([...loadedTabsRef329.current]);
    const runs371: Promise<boolean>[] = []; // i371 refresh awaits loaders
    const reg = (name: string, run: (append: boolean) => Promise<boolean>) => {
      loadersRef329.current[name] = () => run(true); runs371.push(run(false));
    };
    if (tabId === "overview") { // i339 (1.2) bounded triage feed only
      // i402r9 committed/actual cap KPIs need campaigns+orders;
      // Overview never loaded them, so both showed "—" forever.
      reg("campaigns", (a) => loadQueue329("campaigns", "campaigns",
        fetchAdminCampaigns, setCamps, (c) => c.id, a));
      reg("orders", (a) => loadQueue329("orders", "orders",
        fetchAdminOrders308, setOrders, (o) => o.id, a));
      const seq339 = ++triageSeqRef339.current;
      setTriageMeta339((m) => ({ ...m, loading: true }));
      runs371.push(fetchAdminTriage339().then((r) => {
        if (triageSeqRef339.current !== seq339) return true; // newer load wins
        setTriage339(r.rows);
        setTriageMeta339({ loaded: true, loading: false,
          failed: r.failed, approximate: r.approximate });
        return r.failed.length === 0; // i375 partial triage = not loaded
      }).catch(() => {
        if (triageSeqRef339.current !== seq339) return true;
        setTriageMeta339({ loaded: true, loading: false,
          failed: ["all queues"], approximate: false }); // never fake-empty
        return false;
      }));
    }
    if (tabId === "campaigns") {
      reg("campaigns", (a) => loadQueue329("campaigns", "campaigns",
        fetchAdminCampaigns, setCamps, (c) => c.id, a));
      reg("orders", (a) => loadQueue329("orders", "orders",
        fetchAdminOrders308, setOrders, (o) => o.id, a)); // i356 per-campaign order money
      reg("applications", (a) => loadQueue329("applications", "applications",
        fetchAdminApplications308, setApps, (x) => x.id, a,
        async (items) => { await supportUsers329(items.map((x) => x.creatorUid));
          await supportCamps329(items.map((x) => x.campaignId)); }));
    } else if (tabId === "applications") {
      reg("applications", (a) => loadQueue329("applications", "applications",
        fetchAdminApplications308, setApps, (x) => x.id, a,
        async (items) => { await supportUsers329(items.map((x) => x.creatorUid));
          await supportCamps329(items.map((x) => x.campaignId)); }));
    } else if (tabId === "orders") {
      reg("orders", (a) => loadQueue329("orders", "orders",
        fetchAdminOrders308, setOrders, (o) => o.id, a,
        async (items) => { await supportCamps329(items.map((o) => o.campaignId || ""));
          // i338 (1.3) legacy orders: expected views from application
          const need338 = items.filter((o) => !o.expectedViews338 && o.applicationId);
          if (need338.length) {
            const exp338 = await fetchAdminExpectedViews338(need338.map((o) => o.applicationId!));
            if (exp338.size) setOrders((prev) => prev.map((o) =>
              !o.expectedViews338 && o.applicationId && exp338.has(o.applicationId)
                ? { ...o, expectedViews338: exp338.get(o.applicationId) } : o));
          } }));
    } else if (tabId === "payouts") {
      reg("payouts", (a) => loadQueue329("payouts", "payouts",
        fetchAdminPayouts308, setPayouts, (x) => x.id, a,
        async (items) => { // i392 run snapshot rows the preserved
          // refresh pages dropped (paid rows leave segment 1) are
          // merged back by id — progress/ticks never strand unknown
          if (!a && runIdsRef402.current.length) { // i402r9 ref: []-closure made this merge dead; refresh only, not Load-more
            const missing392 = runMissingIds392(runIdsRef402.current,
              items.map((x) => x.id));
            if (missing392.length) upsert329(setPayouts,
              await fetchAdminPayoutsByIds392(missing392), (x) => x.id);
          }
          const owners362 = items
            .filter((x) => payoutStatus98(x.status) === "pending")
            .map((x) => x.ownerUid || "");
          await supportUsers329(owners362);
          mergePreflight374(await fetchPayoutPreflight362(owners362)); })); // i374 merge, never replace earlier pages
      if (!pageMetaRef329.current.orders?.loaded)
        reg("orders", (a) => loadQueue329("orders", "orders",
          fetchAdminOrders308, setOrders, (o) => o.id, a)); // integrity display
    } else if (tabId === "promoters") {
      reg("verification queue", (a) => loadQueue329("verification queue", "verification queue",
        (c) => fetchPendingUsers(c, countsRef390.current?.pendingVerify) /* i402r9 */, setPending, (u) => u.uid, a));
      reg("promoters", (a) => loadQueue329("promoters", "promoters",
        (c) => fetchAdminUsers308(c, countsRef390.current?.promoters) /* i402r9 */, setUsers, (u) => u.uid, a));
    } else if (tabId === "support") {
      reg("tickets", (a) => loadQueue329("tickets", "tickets",
        fetchAdminTickets, setTickets, (t) => t.id, a,
        async (items) => { await supportUsers329(items.map((t) => t.ownerUid)); })); // i356 promoter names
      reg("contact inbox", (a) => loadQueue329("contact inbox", "contact inbox",
        fetchAdminContactMessages308, setContact, (m) => m.id, a));
    } else if (tabId === "more") {
      // i398 More needs promoters (notify/dispute names) + payouts/
      // orders (reconciliation): load them here instead of the dead
      // "open X tab first" instruction.
      if (!pageMetaRef329.current.promoters?.loaded)
        reg("promoters", (a) => loadQueue329("promoters", "promoters",
          (c) => fetchAdminUsers308(c, countsRef390.current?.promoters) /* i402r9 */, setUsers, (u) => u.uid, a));
      if (!pageMetaRef329.current.payouts?.loaded)
        reg("payouts", (a) => loadQueue329("payouts", "payouts",
          fetchAdminPayouts308, setPayouts, (x) => x.id, a));
      if (!pageMetaRef329.current.orders?.loaded)
        reg("orders", (a) => loadQueue329("orders", "orders",
          fetchAdminOrders308, setOrders, (o) => o.id, a));
      runs371.push(fetchAnnouncementAudience392() // i392 recipient counts
        .then((a392) => { setAnnAudience392(a392); return true; })
        .catch(() => true)); // unknown counts labelled, tab still loads
      reg("disputes", (a) => loadQueue329("disputes", "disputes",
        fetchAdminDisputes, setDisputes, (d) => d.id, a,
        async (items) => { const found = await fetchAdminOrdersByIds329(
            items.map((d) => d.orderId)); // i368 resolved disputes load their order too
          upsert329(setOrders, found, (o) => o.id);
          await supportUsers329(items.map((d) => d.raisedBy)); // i368 promoter names
          await supportCamps329(found.map((o) => o.campaignId || "")); })); // i368 campaign names
      reg("reports", (a) => loadQueue329("reports", "reports",
        fetchAdminReports, setReports, (r) => r.id, a));
      // reviews + audit log load lazily when their panels open (budget)
      loadersRef329.current["reviews"] = () => loadQueue329("reviews", "reviews",
        fetchAdminReviews308, setReviews, (r) => r.id, true);
      loadersRef329.current["audit log"] = () => loadQueue329("audit log", "audit log",
        fetchAuditLogs, setAudit, (e) => e.id, true);
      lazyFreshRef375.current["reviews"] = () => loadQueue329("reviews", "reviews",
        fetchAdminReviews308, setReviews, (r) => r.id);
      lazyFreshRef375.current["audit log"] = () => loadQueue329("audit log", "audit log",
        fetchAuditLogs, setAudit, (e) => e.id);
    }
    if (tabId === "promoters") {
      loadersRef329.current["deletion requests"] = () =>
        loadQueue329("deletion requests", "deletion requests",
          fetchDeletionRequests308, setDeletions, (d) => d.uid, true);
      lazyFreshRef375.current["deletion requests"] = () =>
        loadQueue329("deletion requests", "deletion requests",
          fetchDeletionRequests308, setDeletions, (d) => d.uid);
    }
    // i375 any queue failure un-marks the tab: revisiting retries
    // instead of showing stale/fake-empty as "loaded".
    return Promise.allSettled(runs371).then((rs) => {
      const ok375 = rs.every((r) => r.status === "fulfilled" && r.value);
      if (!ok375) { loadedTabsRef329.current.delete(tabId);
        setLoadedTabs329([...loadedTabsRef329.current]); }
      return ok375;
    });
  }
  // i402r9 refresh identity stays stable for effects, but the work
  // runs through a ref updated every render: useCallback([]) used to
  // capture first-render refreshInner390/loadTab329 (runIds=[],
  // counts=null) forever.
  const refreshInnerRef402 = useRef<((tabOverride?: Tab308) =>
    Promise<void>) | null>(null);
  const refresh = useCallback(async (tabOverride?: Tab308) => {
    refreshingRef398.current++; // i398
    setRefreshing390((n) => n + 1); // i390 button busy / double-tap truth
    try { return await refreshInnerRef402.current?.(tabOverride); }
    finally { refreshingRef398.current = Math.max(0,
        refreshingRef398.current - 1);
      setRefreshing390((n) => Math.max(0, n - 1)); }
  }, []);
  const refreshInner390 = async (tabOverride?: Tab308) => {
    const scrollY391 = typeof window !== "undefined" ? window.scrollY : 0; // i391 keep owner's place
    lastRefreshRef375.current = Date.now(); // i375 focus resync debounce anchor
    const seq309 = ++refreshSeq309.current; // i309 older refresh never overwrites newer
    const active = tabOverride || tabRef329.current;
    const [countsR, annR, killR, liabR, moneyR] = await Promise.allSettled([
      fetchAdminCounts329(), fetchAnnouncementState381(), // i381 missing≠failed
      fetchKillSwitch324(), fetchLiability334(), fetchAdminMoney345()]); // i334+i345 aggregates
    if (refreshSeq309.current !== seq309) return;
    // i390 aggregates return null fields instead of rejecting, so
    // i355 stale-on-reject never fired: a partial refresh replaced
    // good figures with "—". Merge non-null over previous, name
    // every partial board stale (old figures kept, labelled).
    const stale390: string[] = [];
    if (countsR.status === "fulfilled") {
      const m390 = mergeStale390(countsRef390.current as never,
        countsR.value as never);
      countsRef390.current = m390.merged as never;
      setCounts329(m390.merged as never);
      if (m390.staleKeys.length) stale390.push("counts");
    } else stale390.push("counts");
    if (liabR.status === "fulfilled") {
      const m390 = mergeStale390(liabRef390.current as never,
        liabR.value as never);
      liabRef390.current = m390.merged as never;
      setLiab334(m390.merged as never);
      if (m390.staleKeys.length) stale390.push("liability");
    } else stale390.push("liability");
    if (moneyR.status === "fulfilled") {
      const m390 = mergeStale390(moneyRef390.current as never,
        moneyR.value as never);
      moneyRef390.current = m390.merged as never;
      setMoney345(m390.merged as never);
      if (m390.staleKeys.length) stale390.push("all-amounts");
    } else stale390.push("all-amounts");
    setStale355(stale390); // i355+i390
    if (annR.status === "fulfilled") {
      const annS381 = annR.value; setAnnKind381(annS381.kind);
      setAnnExpired381(annS381.expired381);
      setAnnInvalid390([annS381.invalidExpiry390
          ? "saved expiry is not a real date — banner held OFF" : "",
        annS381.targetInvalid390
          ? "saved target invalid — treated as Verified only" : ""]
        .filter(Boolean).join(" · ")); // i390
      if (annS381.value) { setAnnLive380({ ...annS381.value,
          rawOn402r13: annS381.rawOn402r13 }); // i402r13 expired stored-ON
        if (!annDirtyRef380.current) setAnn(annS381.expired381
          ? { ...annS381.value, expiresAt342: "" } // i390 past-expiry draft = Turn-on trap
          : annS381.value); } // i380 draft survives refresh
      // i381 failed: keep last-known live (label says stale), draft kept
    } else setAnnKind381("failed");
    if (killR.status === "fulfilled") { setKill324(killR.value); setKillLoaded374(true); }
    const failed: string[] = [];
    if (countsR.status === "rejected") failed.push("counts");
    if (killR.status === "rejected") failed.push("kill switch");
    setLoadErr309((prev) => [...new Set([...prev.filter((x) =>
      !["counts", "kill switch"].includes(x)), ...failed])]);
    // Other tabs go stale after a refresh/action; they reload on visit.
    const activeQueues329: Record<string, string[]> = {
      campaigns: ["campaigns", "applications", "orders"], applications: ["applications"],
      orders: ["orders"], payouts: ["payouts", "orders"],
      promoters: ["verification queue", "promoters", "deletion requests"],
      support: ["tickets", "contact inbox"],
      more: ["disputes", "reports", "reviews", "audit log"],
      overview: ["campaigns", "orders"] }; // i402r9 cap queues stay loaded on Overview
    setPageMeta329((m) => Object.fromEntries(Object.entries(m).map(([n, v]) =>
      [n, (activeQueues329[active] || []).includes(n)
        && !["reviews", "audit log", "deletion requests"].includes(n) // i371 lazy panels always reload on open
        ? v : { ...v, loaded: false }])));
    loadedTabsRef329.current = new Set([active]);
    setLoadedTabs329([active]);
    setReveal339({}); // i339 accounts re-mask on every refresh
    setSel339({}); // i339 bulk selection never survives a data refresh (bulk retain re-applies after)
    setP360_341({}); setDel360_369({}); setVerifyDoc369({}); // i371 360/verify caches never stale
    // i402r13 NEVER reset seq maps to {}: a pre-refresh in-flight
    // seq=1 would collide with the first post-refresh seq=1 and a
    // stale slow response could overwrite fresh data. Bump every
    // existing generation instead — monotonic, collision-free.
    for (const m402r13 of [p360Seq402r8.current,
        verifySeq402r10.current, delSeq402r10.current])
      for (const k402r13 of Object.keys(m402r13))
        m402r13[k402r13]++;
    setRepTarget391({}); setOrphan391(null); setBackfill385(null); // i398 checked-target/orphan/dry-run never stale-actionable
    setSupportCamps360({}); setPreflight362(null); setLookupFail371([]);
    const tabOk375 = await loadTab329(active, true); // i371 last-updated only after queues actually loaded
    if (tabRef329.current !== active) // i398 switched mid-refresh: load the tab actually shown, never mark it loaded from this refresh
      void loadTab329(tabRef329.current);
    // i375 an OPEN lazy panel reloads fresh too — stale reviews/audit/
    // deletions must never sit actionable after a refresh/action.
    const lazyOk375 = await Promise.all([...lazyOpenRef375.current]
      .map((n) => lazyFreshRef375.current[n]?.() ?? Promise.resolve(true)));
    if (refreshSeq309.current !== seq309) return;
    // i375 last-updated only when everything actually loaded.
    if (tabOk375 && lazyOk375.every(Boolean))
      setLastUpdated329(new Date().toLocaleTimeString("en-GB",
        { timeZone: "Asia/Dhaka", hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    setLoaded(true);
    // i391 restore scroll after an action/focus refresh (rows are
    // preserved above; initial load has scrollY 0 and is untouched)
    if (scrollY391 > 0) requestAnimationFrame(() => {
      if (Math.abs(window.scrollY - scrollY391) > 4)
        window.scrollTo({ top: scrollY391 }); });
  };
  refreshInnerRef402.current = refreshInner390; // i402r9 latest closure every render
  loadTabRef402.current = loadTab329; // i402r9
  const goTab329 = (id: Tab308, el?: HTMLElement | null) => {
    const same398 = tabRef329.current === id; // i398 same-tab tap: no duplicate history, search kept
    tabRef329.current = id; setTab(id);
    if (!same398) { setQ(""); setItem329(""); setItemMiss398(""); // i313 search is per-section
      setReveal339({}); setSel339({}); setResult362(null); // i402r8+i402 reveal/bulk/result never survive a tab switch
      try { window.history.pushState(null, "", `?tab=${id}`); } catch {}
      window.scrollTo({ top: 0 }); } // i374 tab switch never leaves owner deep in old queue
    el?.scrollIntoView({ block: "nearest", inline: "center",
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    loadTab329(id);
  };
  const copyItemLink329 = async (id: string) => {
    setItem329(id);
    const url = `${window.location.pathname}?tab=${tabRef329.current}&item=${encodeURIComponent(id)}`;
    try { window.history.pushState(null, "", url); } catch {}
    if (await writeClipboard380(window.location.origin + url)) // i380 fallback
      setResult362({ ok: true, text: "Link copied ✔ / লিংক কপি হয়েছে" });
    else setResult362({ ok: false, text: "Copy failed — link is in the address bar / লিংক ঠিকানার বারে আছে" });
  };
  useEffect(() => {
    if (!isAdmin) return;
    const st = adminUrlState329(window.location.search,
      TABS308.map(([id]) => id)) as { tab: Tab308; item: string };
    tabRef329.current = st.tab; setTab(st.tab); setItem329(st.item);
    refresh(st.tab);
    setTimeout(() => { // i402r14 deep-linked tab visible in rail, no page jump
      const nav402r14 = document.querySelector(".adm308-tabs");
      const el402r14 = document.querySelector<HTMLElement>(
        `[data-admtab398="${st.tab}"]`);
      if (nav402r14 && el402r14)
        nav402r14.scrollLeft = Math.max(0, el402r14.offsetLeft
          - (nav402r14.clientWidth - el402r14.clientWidth) / 2);
    }, 0);
    const onPop = () => { // i329 back-history restores tab + item
      const s2 = adminUrlState329(window.location.search,
        TABS308.map(([id]) => id)) as { tab: Tab308; item: string };
      tabRef329.current = s2.tab; setTab(s2.tab); setItem329(s2.item);
      setQ(""); setItemMiss398(""); setReveal339({}); setSel339({}); // i398+i402r8 back/forward clears search/reveal/bulk
      document.querySelector(`[data-admtab398="${s2.tab}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "center" }); // i398
      loadTabRef402.current?.(s2.tab); // i402r9 not first-render loadTab
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdmin]);
  useEffect(() => { const c = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    const auto388 = !!(c?.saveData || ["slow-2g", "2g", "3g"].includes(c?.effectiveType || ""));
    let stored388: string | null = null;
    try { stored388 = localStorage.getItem("iftopia-admin-lite388"); } catch {}
    setLite343(litePref388(stored388, auto388)); // i388 manual choice survives refresh
  }, []);
  useEffect(() => { // i329 offline strip + webview banner state
    const sync = () => setOffline329(!navigator.onLine);
    sync(); setWebview329(isWebviewUa329(navigator.userAgent));
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => { window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync); };
  }, []);
  useEffect(() => { // i383 print expansion: closed <details> content
    // never prints (UA hides it; display:block on details does not
    // reveal children), so All-amounts / proof versions printed as
    // nothing. Open ONLY data-print383 panels for the print snapshot
    // and restore after; lazy panels (audit/reviews/deletions) are
    // left as the owner left them — opening them here would trigger
    // a fetch that cannot finish before the snapshot and print a
    // false empty/loading panel.
    let opened383: HTMLDetailsElement[] = [];
    const before383 = () => { opened383 = [];
      document.querySelectorAll<HTMLDetailsElement>(
        ".adm308 details[data-print383]:not([open])")
        .forEach((d) => { d.open = true; opened383.push(d); }); };
    const after383 = () => { opened383.forEach((d) => { d.open = false; });
      opened383 = []; };
    window.addEventListener("beforeprint", before383);
    window.addEventListener("afterprint", after383);
    return () => { window.removeEventListener("beforeprint", before383);
      window.removeEventListener("afterprint", after383); };
  }, []);
  useEffect(() => { // i375 resync on return: focus / visible / back online
    if (!isAdmin) return;
    const resync375 = (force375 = false) => {
      if (document.visibilityState !== "visible" || !navigator.onLine) return;
      if (busyRef309.current) return; // never refresh mid-action
      if (paySheetOpenRef398.current || dlgOpenRef398.current) return; // i398 never yank rows under sheet/dialog
      if (!force375 && Date.now() - lastRefreshRef375.current < 30000) return; // debounce
      refresh();
    };
    const onVis375 = () => { if (document.visibilityState === "visible") resync375(); };
    const onOnline375 = () => { void flushAuditOutbox402r11().catch(() => {});
      resync375(true); }; // offline unlock always resyncs + audit flush
    const onFocus375 = () => { void flushAuditOutbox402r11().catch(() => {});
      resync375(); };
    document.addEventListener("visibilitychange", onVis375);
    window.addEventListener("focus", onFocus375);
    window.addEventListener("online", onOnline375);
    return () => { document.removeEventListener("visibilitychange", onVis375);
      window.removeEventListener("focus", onFocus375);
      window.removeEventListener("online", onOnline375); };
  }, [isAdmin, refresh]);
  useEffect(() => { // i390 Dhaka midnight: expiry/labels re-evaluate
    if (!isAdmin) return;
    let day390 = todayDhaka314();
    const t390 = setInterval(() => { const d390 = todayDhaka314();
      if (d390 !== day390) { day390 = d390;
        if (!busyRef309.current && !paySheetOpenRef398.current
            && !dlgOpenRef398.current) refresh(); } }, 60000); // i398
    return () => clearInterval(t390);
  }, [isAdmin, refresh]);
  useEffect(() => { // i329 ?item= highlight + scroll once its card exists
    if (!item329) return;
    const key398 = tab + "|" + item329;
    if (itemScrolledRef398.current === key398) return; // i398 once, never yank on refresh
    const t = setTimeout(() => {
      const el398 = document.querySelector(
        `[id^="adm329-"][id$="-${CSS.escape(item329)}"]`); // i369 queue-prefixed ids
      if (el398) { itemScrolledRef398.current = key398;
        setItemMiss398("");
        el398.scrollIntoView({ block: "center",
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); }
      else if (loadedTabs329.includes(tab))
        setItemMiss398(item329); // i398 loaded but not here: say so inline
    }, 350);
    return () => clearTimeout(t);
  }, [item329, tab, lastUpdated329, loadedTabs329]);
  useEffect(() => { void (async () => {
      // i402r14 crash-safe audit intent: a leftover intent means the
      // tab died after/while the mutation ran — record it honestly
      // as unconfirmed, never pretend the action certainly happened.
      try { const raw402r14 = localStorage.getItem("bhuiyan-audit-intent402r14");
        if (raw402r14) { const it402r14 = JSON.parse(raw402r14);
          localStorage.removeItem("bhuiyan-audit-intent402r14");
          if (it402r14?.label) await logAudit(it402r14.uid || "admin",
            it402r14.actor || "Admin", `${it402r14.label}-unconfirmed402r14`,
            it402r14.target || "", `${it402r14.detail || ""} [intent ${it402r14.at || "?"}; tab closed/crashed before audit]`); }
      } catch {}
      await flushAuditOutbox402r11().catch(() => {}); })();
    try { const a = JSON.parse(localStorage.getItem("bhuiyan-announcement") || "null");
    if (a) setAnn({ on: false, text: String(a.text || ""),
      expiresAt342: validDate390(a.expiresAt342) ? a.expiresAt342 : "", // i390 invalid seed expiry dropped
      target342: ["all", "promoters", "verified"].includes(a.target342) ? a.target342 : "all" }); } catch {} }, []); // i380 local copy = draft seed only, live status comes from server

  async function act(label: string, target: string, fn: () => Promise<unknown>,
    notify?: { uid: string; icon: string; text: string; href?: string }, detail309 = "") {
    if (busyRef309.current) { setResult362({ ok: false,
      text: "⏳ Another action is running — wait, nothing extra was done. / আরেকটা কাজ চলছে — অপেক্ষা করুন।" });
      return; } // i402 busy rejection is visible, never silent
    if (refreshingRef398.current > 0) { // i398 never act on a row mid-refresh
      setResult362({ ok: false, text: "⏳ Refreshing — wait for fresh figures, then tap again. Nothing was done. / Refresh হচ্ছে — নতুন হিসাব এলে আবার tap করুন।" });
      return; }
    setResult362(null); // i398 old result never reads as this action's
    if (offline329) { // i360 offline locks EVERY money/state action, not just payout/proof/dispute
      setResult362({ ok: false, text: "Failed: " + ERR309["offline329"] }); return; }
    // i383 busy disables the clicked button, dropping keyboard focus
    // to <body>; remember it and restore after, if it still exists
    // (acted card may legitimately leave its queue — then the
    // role=status result line announces, focus is not stolen).
    const focusEl383 = typeof document !== "undefined"
      && document.activeElement instanceof HTMLElement
      && document.activeElement.closest(".adm308")
      ? document.activeElement : null;
    busyRef309.current = true;
    setBusy(label + target);
    try { localStorage.setItem("bhuiyan-audit-intent402r14", JSON.stringify({
      uid: user?.uid || "admin", actor: user?.name || "Admin",
      label, target, detail: detail309, at: new Date().toISOString() })); } catch {}
    try {
      // i375 post-commit failures (ledger sync / internal note) mean
      // the money/state change SAVED — reporting "Failed" invites a
      // double-pay/double-approve retry and skips notify+audit.
      let committedWarn375 = "";
      let fnResult402r11: unknown;
      try { fnResult402r11 = await fn(); } catch (err375) {
        const m375 = (err375 as Error)?.message || "";
        if (!["ledger-sync-failed362", "admin-note-rules-pending319", "admin-note-preserve-rules-pending402r45"].includes(m375)) // i402r45 decision saved, prior note not preserved
          throw err375;
        committedWarn375 = errText309(err375);
      }
      // i402r14 audit immediately after commit, BEFORE notify: a
      // hang/crash in notification must not erase the audit record.
      const e = await logAudit(user?.uid || "admin", user?.name || "Admin", label, target, detail309);
      try { localStorage.removeItem("bhuiyan-audit-intent402r14"); } catch {}
      setAudit((prev) => [e, ...prev.filter((x) => x.id !== e.id)]);
      let notifyFailed309 = false;
      // i382 templated notice past the 1000 store cap is …-truncated
      // in store — say so here, never a silent cut (was 300).
      const notifyTrunc382 = notify?.uid
        ? notificationText382(notify.text) : null;
      // i402r12 already-in-state transition (e.g. ticket already
      // closed by another tab): no duplicate promoter notification
      if (notify?.uid && fnResult402r11 !== "already402r12") { try { // i402r27 token results re-notify deduped, never skipped
        // i402r11 once-only ONLY for contact convert, keyed by the
        // actual transition: re-select / repeat payout outcome /
        // reopened convert are NEW events the promoter must hear
        // about (old label:target key silently swallowed them).
        const once311 = label === "contact.to-ticket";
        const trans402r11 = typeof fnResult402r11 === "string" ? fnResult402r11 : "";
        // i402r13 deterministic event keys where the event itself
        // is once-only: select keyed by the created orderId (a
        // re-select makes a NEW orderId = legit repeat, new key;
        // an idempotent retry returns the same orderId = dedupe),
        // payout outcome keyed by payout+exact text (paid/failed
        // are terminal; partial text carries amount+remaining+
        // TrxID, so each real partial differs). Everything else
        // keeps the nonce — true repeat events must re-notify.
        // i402r27 transition-token labels (reject / ticket close-open
        // / extension / cancel): deterministic key from the token
        // stamped in the transition tx — timeout-retry re-notifies
        // exactly once, a genuinely new transition mints a new token.
        const det402r27 = trans402r11.startsWith("ntok402r27-")
          ? `${label}:${target}:${trans402r11}`
          // i402r27 proof approve committed-warn path (ledger/note
          // failure after commit) loses the token return; the notice
          // text carries the exact amount, so keying on it dedupes an
          // identical retry and re-notifies a changed amount.
          : label.startsWith("order.proof.approve")
            ? `${label}:${target}:${notify.text}` : "";
        const det402r13 = det402r27 || (label.startsWith("application.select")
            && trans402r11
          ? `application.select:${target}:${trans402r11}`
          : ["payout.paid", "payout.partial", "payout.failed"]
              .includes(label)
            ? `${label}:${target}:${notify.text}` : ""); // i402r27 det402r27 short-circuits above
        await createNotification308(notify.uid, notify.icon, notify.text, notify.href,
          det402r13 || (once311 && trans402r11 !== "reopened"
            ? label + ":" + target + ":" + (trans402r11 || "created")
            : `${label}:${target}:${Date.now().toString(36)}${++notifNonceRef311.current}`));
      } catch { notifyFailed309 = true; } }
      // i362 result inline; audit-remote failure reported SEPARATELY
      // from the action result (action done, audit only local).
      setResult362({ ok: committedWarn375 ? true
          : !notifyFailed309 && e.remoteOk362 !== false,
        text: (committedWarn375
          ? `⚠️ Saved — ${label}: ${committedWarn375} Do NOT repeat this action. / সেভ হয়েছে — এই কাজ আবার করবেন না।`
          : "Done ✔ " + label)
          + (notifyFailed309 ? " · ⚠️ promoter notification failed — tell them manually" : "")
          + (!notifyFailed309 && notifyTrunc382?.truncated
            ? ` · ⚠️ promoter notification shortened ${notifyTrunc382.originalChars}→${notifyTrunc382.cap} chars (… at end) / notification ছোট করা হয়েছে` : "")
          + (e.remoteOk362 === false ? " · ⚠️ audit log remote save failed (local copy kept) — action already done, do NOT repeat it / audit সেভ হয়নি — কাজ হয়ে গেছে, আবার করবেন না" : "") });
      if (/reject|revision/.test(label)) setNotes((m) => ({ ...m, [target]: "" })); // i313 extension/cancel never wipe a typed note
      if (label.startsWith("dispute.")) setDisputeReason319((m) => ({ ...m, [target]: "" })); // i319 reason consumed
      if (label === "order.proof.correct324") // i398 correction inputs consumed
        setCorr324((m) => { const n = { ...m }; delete n[target]; return n; });
      if (/proof\.approve|views\.update/.test(label)) {
        setViewsIn((m) => { const n = { ...m }; delete n[target]; return n; });
        setAmtIn((m) => { const n = { ...m }; delete n[target]; return n; });
      }
      await refresh();
    } catch (err) {
      if ((err as Error)?.message !== "firestore-timeout")
        try { localStorage.removeItem("bhuiyan-audit-intent402r14"); } catch {}
      setResult362({ ok: false, text: "Failed: " + errText309(err) }); // i362 inline error
      if ((err as Error)?.message === "firestore-timeout")
        setUnconfirmed329({ label, target, result: "",
          at: new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Dhaka" }) }); // i329 mid-write timeout: may have saved
      await refresh(); // i309 stale UI resyncs after a rejected transition
    } finally { busyRef309.current = false; setBusy("");
      if (focusEl383 && document.contains(focusEl383)
          && document.activeElement === document.body)
        setTimeout(() => { if (document.contains(focusEl383)
          && !(focusEl383 as HTMLButtonElement).disabled)
          focusEl383.focus({ preventScroll: true }); }, 0); }
  }
  // i397 in-page confirm/prompt/alert (was native window.*): native
  // dialogs auto-dismiss in FB/TikTok webviews and automation, so a
  // money confirm could silently cancel. Same semantics: cancel /
  // Escape / backdrop = nothing changes; typed text returned raw for
  // the caller's exact-match checks; queued FIFO so sequential
  // confirms in one handler show one at a time.
  type Dlg397 = { kind: "confirm" | "prompt" | "alert"; msg: string;
    def: string; resolve: (v: boolean | string | null) => void };
  const [dlg397, setDlg397] = useState<Dlg397 | null>(null);
  const [dlgIn397, setDlgIn397] = useState("");
  const dlgChain397 = useRef<Promise<void>>(Promise.resolve());
  const dlgFocus397 = useRef<HTMLElement | null>(null);
  const dlgQueued398 = useRef(0); // i398 sequential dialogs in one handler
  const ask397 = (kind: Dlg397["kind"], msg: string, def = "") =>
    new Promise<boolean | string | null>((resolve) => {
      dlgQueued398.current++;
      dlgChain397.current = dlgChain397.current.then(() =>
        new Promise<void>((done) => {
          if (!dlgOpenRef398.current) // i398 keep FIRST opener for the chain
            dlgFocus397.current = document.activeElement instanceof HTMLElement
              ? document.activeElement : null;
          dlgOpenRef398.current = true;
          setDlgIn397(def);
          setDlg397({ kind, msg, def, resolve: (v) => {
            dlgQueued398.current--;
            const more398 = dlgQueued398.current > 0;
            if (!more398) dlgOpenRef398.current = false;
            setDlg397(null); resolve(v); done();
            // i398 never restore focus behind the NEXT dialog
            if (!more398) { const f = dlgFocus397.current;
              if (f && document.contains(f))
                setTimeout(() => { if (document.contains(f)
                    && !dlgOpenRef398.current)
                  f.focus({ preventScroll: true }); }, 0); }
          } });
        }));
    });
  const confirm309 = (msg: string) =>
    ask397("confirm", msg) as Promise<boolean>; // i309 mis-tap guard, i397 in-page
  const prompt397 = (msg: string, def = "") =>
    ask397("prompt", msg, def) as Promise<string | null>;
  const alert397 = async (msg: string) => { await ask397("alert", msg); };
  useEffect(() => { // i397 scroll-lock while dialog open
    if (!dlg397) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [dlg397]);
  // i380 visible-field search (store adminSearchMatch380): no hidden
  // JSON fields; amount/name/@username/Dhaka-date forms match; rows
  // whose visible name lives in a lookup get it as extra fields.
  const match = (o: unknown) => adminSearchMatch380(o, q);
  const matchPayout380 = (p: PayoutDoc) => { const u = users.find((x) => x.uid === p.ownerUid);
    return adminSearchMatch380(p, q, [u?.name, u?.username]); };
  const matchOrder380 = (o: OrderDoc) => { const c = campOf360(o.campaignId);
    return adminSearchMatch380(o, q, [c?.title, c?.brand]); };
  const matchTicket380 = (t: TicketDoc) => { const u = users.find((x) => x.uid === t.ownerUid);
    return adminSearchMatch380(t, q, [u?.name, u?.username]); };
  const matchDispute380 = (d: DisputeDoc) => { const u = users.find((x) => x.uid === d.raisedBy);
    const o = orders.find((x) => x.id === d.orderId);
    return adminSearchMatch380(d, q, [u?.name, u?.username, o?.campaignTitle, o?.title]); };
  const matchDeletion380 = (d: DeletionReq308) => { const u = users.find((x) => x.uid === d.uid);
    return adminSearchMatch380(d, q, [u?.name, u?.username]); };
  // i380 search warning scoped to the CURRENT tab's queues (was: any
  // truncated queue anywhere warned on every tab).
  const TAB_QUEUES380: Record<string, string[]> = {
    campaigns: ["campaigns"], applications: ["applications"],
    orders: ["orders"], payouts: ["payouts"],
    promoters: ["verification queue", "promoters", "deletion requests"],
    support: ["tickets", "contact inbox"],
    more: ["disputes", "reports", "reviews", "audit log"], overview: [] };
  // i402 search match count per queue on this tab (loaded scope)
  const searchCounts402: [string, number, number][] = !q.trim() ? [] : ({
    payouts: [["payouts", payouts.filter(matchPayout380).length, payouts.length]],
    orders: [["orders", orders.filter(matchOrder380).length, orders.length]],
    applications: [["applications", apps.filter(match).length, apps.length]],
    campaigns: [["campaigns", camps.filter(match).length, camps.length]],
    promoters: [["verification", pending.filter(match).length, pending.length],
      ["promoters", users.filter(match).length, users.length],
      ["deletions", deletions.filter(matchDeletion380).length, deletions.length]],
    support: [["tickets", tickets.filter(matchTicket380).length, tickets.length],
      ["contact", contact.filter(match).length, contact.length]],
    more: [["disputes", disputes.filter(matchDispute380).length, disputes.length],
      ["reports", reports.filter(match).length, reports.length],
      ["reviews", reviews.filter(match).length, reviews.length],
      ["audit", audit.filter(match).length, audit.length]],
    overview: [],
  } as Record<string, [string, number, number][]>)[tab] || [];
  const searchTrunc380 = (TAB_QUEUES380[tab] || [])
    .filter((n) => trunc311.includes(n));
  // i339 (1.2) triage tap: open the item's tab with ?tab=&item= sync.
  const goItem339 = (tabId: Tab308, id: string) => {
    tabRef329.current = tabId; setTab(tabId); setQ(""); setItem329(id);
    try { window.history.pushState(null, "",
      `?tab=${tabId}&item=${encodeURIComponent(id)}`); } catch {}
    loadTab329(tabId);
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  // i339 (1.2) SAFE BULK ONLY: verify / shortlist / processing, gated by
  // the store allowlist bulkSafe339. There is deliberately NO bulk path
  // to recordPayoutPayment322 (mark-paid), selectApplication239,
  // proof-approve, reject, mark-failed, suspend or dispute outcomes —
  // those stay one-by-one. Sequential, per-item audit, partial failures
  // reported by name, capped at BULK_CAP339, one refresh at the end.
  async function bulkAct339(action: BulkAction339, queue: string,
    items: { id: string; label: string }[],
    runOne: (id: string) => Promise<void>,
    notifyOne?: (id: string) => { uid: string; icon: string; text: string; href?: string }) {
    if (!bulkSafe339(action)) { // unreachable by type; runtime belt-and-braces
      setResult362({ ok: false, text: "Failed: bulk is only for verify/shortlist/processing / Bulk শুধু verify/shortlist/processing-এর জন্য" });
      return;
    }
    if (busyRef309.current || !items.length) return;
    if (refreshingRef398.current > 0) { setResult362({ ok: false,
      text: "⏳ Refreshing — wait, then tap again. / Refresh হচ্ছে — অপেক্ষা করুন।" }); return; } // i398
    setResult362(null); // i398
    if (offline329) { // i360 bulk state actions locked offline too
      setResult362({ ok: false, text: "Failed: " + ERR309["offline329"] }); return; }
    busyRef309.current = true; // i402 claim before confirm: double-tap cannot queue twice
    const capped339 = items.slice(0, BULK_CAP339);
    // i392 every identity named in the confirm (cap 25): the old
    // first-8 + "+N more" verified people the owner never saw named
    const names339 = capped339.map((x) => x.label).join("\n");
    if (!await confirm309(`Bulk ${action} ${capped339.length} item(s)?\n${names339}\n`
      + (items.length > BULK_CAP339
        ? `\nOnly the first ${BULK_CAP339} (oldest selected) run now; the rest stay selected in the queue.` : "")
      + `\n/ ${capped339.length}টি আইটেমে bulk ${action} করবেন?`)) {
      busyRef309.current = false; return; } // i402 cancel releases guard
    // i384 bulk focus: busy disables the clicked button (focus -> body)
    // and refresh may unmount the whole bar; act()'s i383 restore does
    // not cover this separate handler. Capture now, restore after
    // refresh + retained re-select, falling back to Select-oldest.
    const focusEl384 = typeof document !== "undefined"
      && document.activeElement instanceof HTMLElement
      && document.activeElement.closest(".adm308")
      ? document.activeElement : null;
    setBusy("bulk339" + queue); // guard already claimed i402
    let ok339 = 0; let auditFail362 = 0; let notifyFail381 = 0; let notifyTrunc382 = 0; const failed339: string[] = []; const failedIds371: string[] = []; // i362+i371+i381+i382
    try {
      for (const item of capped339) {
        try {
          await runOne(item.id);
          const notify = notifyOne?.(item.id);
          if (notify?.uid) { try {
            if (notificationText382(notify.text).truncated) notifyTrunc382++; // i382
            await createNotification308(notify.uid, notify.icon, notify.text,
              notify.href, `bulk339:${action}:${item.id}:${Date.now().toString(36)}${++notifNonceRef311.current}`);
          } catch { notifyFail381++; } } // i381 counted + named in summary below
          const e = await logAudit(user?.uid || "admin", user?.name || "Admin",
            `bulk.${action}339`, item.id, `bulk ${action} (${capped339.length} items)`);
          setAudit((prev) => [e, ...prev.filter((x) => x.id !== e.id)]);
          if (e.remoteOk362 === false) auditFail362++; // i362 separate
          ok339++;
        } catch (err) { failed339.push(`${item.label}: ${errText309(err)}`); failedIds371.push(item.id); }
      }
    } finally { busyRef309.current = false; setBusy(""); }
    const retained371 = [...items.slice(BULK_CAP339).map((x) => x.id), ...failedIds371]; // i371 >25 + failed stay selected
    setResult362({ ok: !failed339.length && !auditFail362 && !notifyFail381, // i362+i381 inline
      text: (failed339.length
        ? `Bulk ${action}: ${ok339} done, ${failed339.length} failed — ${failed339.slice(0, 3).join(" · ")}${failed339.length > 3 ? " …" : ""}`
        : `Done ✔ Bulk ${action}: ${ok339} item(s) / ${ok339}টি হয়ে গেছে`)
        + (retained371.length ? ` · ${retained371.length} retained selected / সিলেক্ট থাকল` : "")
        + (notifyFail381 ? ` · ⚠️ promoter notification failed ×${notifyFail381} — tell them manually / notification যায়নি` : "")
        + (notifyTrunc382 ? ` · ⚠️ notification shortened ×${notifyTrunc382} / notification ছোট করা হয়েছে` : "")
        + (auditFail362 ? ` · ⚠️ audit remote save failed ×${auditFail362} (local copies kept)` : "") });
    await refresh();
    if (retained371.length) setSel339((m) => ({ ...m, [queue]: retained371 })); // i371 after refresh clear
    if (focusEl384 && document.activeElement === document.body)
      setTimeout(() => { // i384 after re-render: button, else Select-oldest, else leave
        if (document.activeElement !== document.body) return;
        const bar384 = document.querySelector(`[data-bulkbar384="${queue}"]`);
        const target384 = (document.contains(focusEl384)
            && !(focusEl384 as HTMLButtonElement).disabled) ? focusEl384
          : bar384?.querySelector<HTMLElement>("[data-bulkselect384]:not([disabled])");
        target384?.focus({ preventScroll: true });
      }, 0);
  }
  // i339 (1.2) age chip + stripe: icon + text + colour together, SLA is
  // an internal aim (never a promise to promoters), unknown stays unknown.
  const AGE_BAND339: Record<string, string> = {
    fresh: "within aim / লক্ষ্যের মধ্যে", waiting: "waiting / অপেক্ষায়",
    overdue: "overdue / দেরি হয়েছে", critical: "critical / জরুরি",
    unknown: "age unknown / বয়স অজানা" };
  const stripe339 = (kind: TriageKind339, createdAt?: string) =>
    `adm339-stripe-${queueAge339(kind, createdAt, Date.now()).band}`;
  const AgeChip339 = ({ kind, createdAt }: { kind: TriageKind339; createdAt?: string }) => {
    const a = queueAge339(kind, createdAt, Date.now());
    return <span className={`badge adm339-age-${a.band}`}
      title={`Internal aim ${a.slaHours}h — not a promise to promoters / অভ্যন্তরীণ লক্ষ্য ${a.slaHours} ঘণ্টা`}>
      {a.band === "critical" ? "🔴" : a.band === "overdue" ? "🟠"
        : a.band === "waiting" ? "🟡" : a.band === "fresh" ? "🟢" : "⚪"}
      {" "}⏱ {a.ageMs === null ? AGE_BAND339.unknown
        : `${ageText339(a.ageMs)} old · ${AGE_BAND339[a.band]} (aim ${a.slaHours}h)`}
    </span>;
  };
  const TRIAGE_KIND339: Record<TriageKind339, string> = {
    payout: "💰 Payout / পেআউট", proof: "🎬 Proof / প্রমাণ",
    application: "📨 Application / আবেদন", dispute: "⚖️ Dispute / বিরোধ",
    ticket: "🎧 Ticket / টিকিট", verification: "✔ Verification / যাচাই",
    report: "🚩 Report / রিপোর্ট", contact: "✉️ Contact / যোগাযোগ" };
  // i338 (1.4) payout run derivations: pending grouped bKash->Nagad->
  // Binance oldest-first; progress counts snapshot ids that have left
  // pending. Run mode shows pending only, in run order.
  const runGroups338 = useMemo(() => payoutRunGroups338(payouts), [payouts]);
  const runFlat338 = runGroups338.flatMap((g) => g.items);
  // i390 run scope = snapshot ids only: a payout arriving mid-run
  // used to join the run list/next/summary while progress kept the
  // old denominator. New arrivals are counted separately below.
  const runScoped390 = run338
    ? runFlat338.filter((x) => runIds338.includes(x.id)) : runFlat338;
  const runNew390 = run338
    ? runFlat338.filter((x) => !runIds338.includes(x.id)) : [];
  const runGroupsScoped390 = run338
    ? payoutRunGroups338(payouts.filter((x) => runIds338.includes(x.id)))
    : runGroups338;
  const nextRunId338 = run338 ? runScoped390[0]?.id : undefined;
  const runProg390 = runProgress390(runIds338, payouts.map((x) => ({
    id: x.id, state: payoutStatus98(x.status),
    remainingCents: payoutRemainingCents322(x),
    paidCents: payoutPaidCents322(x) }))); // i390 paid≠failed≠unknown
  const runDone338 = runProg390.paid;
  const displayPayouts338 = run338 ? runScoped390.filter(matchPayout380) : payouts.filter(matchPayout380); // i380 promoter-name search
  const appliedCount = useMemo(() => {
    const m = new Map<string, number>();
    apps.filter((a) => ["applied", "selected"].includes(a.status)) // i309 withdrawn/rejected are not waiting applicants
      .forEach((a) => m.set(a.campaignId, (m.get(a.campaignId) || 0) + 1));
    return m;
  }, [apps]);
  // i402 applied counter truth: not-loaded = "…", truncated = "N+",
  // never a fake 0 while the applications queue is still loading.
  const appliedLabel402 = (campId: string) => !pageMeta329.applications?.loaded
    ? "…" : `${appliedCount.get(campId) || 0}${pageMeta329.applications?.hasMore ? "+" : ""}`;
  // i402 committed cap exposure: selected promoters can each earn up
  // to cap — Σ selected × floor(budget/slots) over live+paused.
  // Unknown (—) until campaigns queue is fully loaded.
  const capExposure402 = pageMeta329.campaigns?.loaded
      && !pageMeta329.campaigns?.hasMore
    ? camps.filter((c) => ["live", "paused"].includes(c.status))
        .reduce((sum, c) => sum + (c.creatorsNeeded
          ? Math.floor((c.budgetCents ?? Math.round((c.budget || 0) * 100))
              / c.creatorsNeeded) * (c.selected || 0) : 0), 0)
    : null;
  const liabFallback362 = (!liab334?.liability
      && pageMeta329.orders?.loaded && pageMeta329.payouts?.loaded)
    ? liabilityFromDocs334(orders, payouts) : null; // i390 one-sided fallback understated Σ owed
  const liabFallbackPartial390 = !!liabFallback362 && (!pageMeta329.orders?.loaded
    || !!pageMeta329.orders?.hasMore || !pageMeta329.payouts?.loaded
    || !!pageMeta329.payouts?.hasMore); // i390 loaded-page fallback may understate
  const liabShow362 = liab334?.liability || liabFallback362;
  const stats = useMemo(() => { // i329 KPI via count queries
    // i384 loaded-page fallback ONLY when that queue is known-complete:
    // a truncated page (or support-lookup-polluted users list) shown
    // as a total understates waiting money with no label. Unknown = —
    const complete384 = (name: string) => !!pageMeta329[name]?.loaded
      && !pageMeta329[name]?.hasMore;
    return {
    promoters: counts329?.promoters
      ?? (complete384("promoters") ? pageMeta329.promoters.total : null),
    liveCamps: counts329?.liveCamps ?? (complete384("campaigns")
      ? camps.filter((c) => c.status === "live").length : null),
    pendingApps: counts329?.pendingApps ?? (complete384("applications")
      ? apps.filter((a) => a.status === "applied").length : null),
    pendingProofs: counts329?.pendingProofs ?? (complete384("orders")
      ? orders.filter((o) => /proof submitted|proof_submitted|submitted|under review/i.test(o.status)).length : null),
    pendingPayouts: payouts.filter((p) => payoutStatus98(p.status) === "pending"),
    pendingPayoutCount: counts329?.pendingPayouts
      ?? (complete384("payouts") ? payouts.filter((p) => payoutStatus98(p.status) === "pending").length : null),
    pendingPayoutCents: counts329?.pendingPayoutCents
      ?? (complete384("payouts") ? payouts.filter((p) => payoutStatus98(p.status) === "pending")
        .reduce((sum, p) => sum + payoutRemainingCents322(p), 0) : null),
    paidTotal: counts329?.paidCents
      ?? (complete384("payouts") ? payouts.reduce((sum, p) => sum + payoutPaidCents322(p), 0) : null), // i322 partials sent count too
    openTickets: counts329?.openTickets ?? (complete384("tickets")
      ? tickets.filter((t) => t.status === "open").length : null),
    openDisputes: counts329?.openDisputes ?? (complete384("disputes")
      ? disputes.filter((d) => d.status === "open").length : null),
    };
  }, [counts329, pageMeta329, camps, apps, orders, payouts, tickets, disputes]);
  // i389 exact waiting per triage queue: counts329 is getCountFromServer
  // with the same status variants as the triage fetch, so waiting is
  // exact; a missing count discloses "N+ shown", never a fake total.
  const triageWait389 = triageWaiting389(([
    ["payouts", "payout", counts329?.pendingPayouts],
    ["proofs", "proof", counts329?.pendingProofs],
    ["applications", "application", counts329?.pendingApps],
    ["disputes", "dispute", counts329?.openDisputes],
    ["tickets", "ticket", counts329?.openTickets],
    ["verification", "verification", counts329?.pendingVerify],
    ["reports", "report", counts329?.openReports],
    ["contact inbox", "contact", counts329?.openContact],
  ] as [string, TriageKind339, number | null | undefined][]).map(
    ([label, kind, waiting]) => ({ label, waiting: waiting ?? null,
      shown: triage339.filter((r) => r.kind === kind).length,
      failed: triageMeta339.failed.includes(label) })));
  const kpi329 = (v: number | null) => v === null ? "—" : v.toLocaleString("en-US"); // i329 skeleton value, not fake-zero
  const kpiMoney329 = (v: number | null) => v === null ? "—" : money308(v);
  const tabBadge329 = (id: Tab308): number | null => {
    if (!counts329) return null;
    const sum = (a: number | null, b: number | null) =>
      a === null && b === null ? null : (a || 0) + (b || 0);
    switch (id) {
      case "payouts": return counts329.pendingPayouts;
      case "orders": return counts329.pendingProofs;
      case "applications": return counts329.pendingApps;
      case "campaigns": return counts329.draftCamps;
      case "promoters": return sum(counts329.pendingVerify, counts329.deletions); // i368 deletions badge
      case "support": return sum(counts329.openTickets, counts329.openContact);
      case "more": // i402r13 badge = WAITING only (disputes+reports);
        // paused kill legs get their own indicator in the tab row,
        // never inflate the waiting count.
        return sum(counts329.openDisputes, counts329.openReports);
      default: return null;
    }
  };
  // i402r17 badge unknown never hides as zero (More pattern for all):
  // null leg = "?", known + unknown leg = "N+?".
  const tabUnknown402r17 = (id: Tab308): boolean => {
    if (!counts329) return id !== "overview";
    switch (id) {
      case "payouts": return counts329.pendingPayouts === null;
      case "orders": return counts329.pendingProofs === null;
      case "applications": return counts329.pendingApps === null;
      case "campaigns": return counts329.draftCamps === null;
      case "promoters": return counts329.pendingVerify === null
        || counts329.deletions === null;
      case "support": return counts329.openTickets === null
        || counts329.openContact === null;
      case "more": return counts329.openDisputes === null
        || counts329.openReports === null;
      default: return false;
    }
  };
  // i329 (0.10) status badge: colour truth + icon + text together.
  // i402r9 duplicate absence was silent: no badge meant clean,
  // unchecked, and user-not-loaded alike. Flags only cover loaded
  // user records, so absence is labelled with that scope.
  // i402r13 duplicate state + loaded-only scope inside the
  // verify confirm itself (badge alone was easy to miss/tap past)
  const dupConfirm402r13 = (uid: string) => {
    const flags402r13 = dupFlags341.get(uid) || [];
    const scope402r13 = `loaded records only (${users.length} loaded${pageMeta329.promoters?.hasMore ? ` of ${pageMeta329.promoters.total ?? "?"} — more not loaded` : ""})`;
    return flags402r13.length
      ? `⚠️ Duplicate check (${scope402r13}): ${flags402r13.join(", ")}`
      : users.some((x) => x.uid === uid)
        ? `Duplicate check (${scope402r13}): none found`
        : `⚠️ Duplicate check (${scope402r13}): promoter not loaded — unknown`;
  };
  const DupBadge402 = ({ uid }: { uid: string }) => {
    const flags402 = dupFlags341.get(uid) || [];
    if (flags402.length) return <>{flags402.map((f) =>
      <span key={f} className="badge amber">⚠️ duplicate: {f}</span>)}</>;
    return users.some((x) => x.uid === uid)
      ? <span className="badge green">✔ duplicate: none in loaded records</span>
      : <span className="badge gray">? duplicate: not loaded</span>;
  };
  const SB329 = ({ status }: { status: string }) => {
    const b = adminStatusBadge329(status);
    return <span className={`badge ${b.cls}`}>{b.icon} {status}</span>;
  };
  // i334 (1.1) funded truth chip: record vs budget, icon+text+amount.
  const FundedChip334 = ({ c }: { c: AdminCampaign }) => {
    const t = fundedTruth334({ budgetCents: c.budgetCents ?? Math.round((c.budget || 0) * 100),
      fundedFlag: c.funded, record: c.funding334, recordKnown: c.fundingKnown334 });
    if (t.state === "funded") return <span className="badge green">✔ Funded {money308(t.recordedCents)}
      {t.pct !== null && t.pct > 100 ? ` (${t.pct}%)` : ""} / Funded</span>;
    if (t.state === "partial") return <span className="badge amber">⏳ Partial {money308(t.recordedCents)}
      {" "}of {money308(t.budgetCents)} ({t.pct}%) · short {money308(t.shortfallCents)} / আংশিক</span>;
    if (t.state === "legacy") return <span className="badge amber">⚠️ Funded label only — no money record / শুধু লেবেল, টাকার রেকর্ড নেই</span>;
    if (t.state === "unknown") return <span className="badge gray">? Funding record unknown (rules pending) / রেকর্ড অজানা</span>;
    return <span className="badge red">⛔ Unfunded / Funded নয়</span>;
  };
  const ItemLink329 = ({ id }: { id: string }) => (
    <button type="button" className="adm329-linkbtn" aria-label="Copy link to this item / এই আইটেমের লিংক কপি"
      title="Copy link / লিংক কপি" onClick={() => copyItemLink329(id)}>🔗</button>);
  const QueueFooter329 = ({ name, count }: { name: string; count: number }) => {
    const m = pageMeta329[name];
    if (!m?.loaded && !m?.loading) return null;
    return <div className="adm329-loadmore">
      {(m.total !== null || m.hasMore || m.loaded) && <p className="adm308-muted" role="status" style={{ margin: 0 }}>
        Showing {count.toLocaleString("en-US")}{m.total !== null ? ` of ${m.total.toLocaleString("en-US")}${m.hasMore && count >= m.total ? "+" : ""}` : " · total unknown / মোট অজানা"}
        {m.hasMore ? " (Truncated: more below — Load more / আরও আছে)" : ""}
        {lastUpdated329 ? ` · Last updated ${lastUpdated329} (Asia/Dhaka)` : ""}</p>}
      {queueIntegrity402(count, m.total, m.hasMore) && <p className="adm324-warn" role="alert" style={{ margin: 0 }}>
        ⚠️ Queue check: {queueIntegrity402(count, m.total, m.hasMore)} / কিউ হিসাব মিলছে না।</p>}
      {m.indexPending329 && <p className="adm308-muted" style={{ margin: 0 }}>
        ⚠️ Order approximate / ক্রম আনুমানিক।</p>}
      {m.legacy329 && <p className="adm308-muted" style={{ margin: 0 }}>
        ⚠️ Some legacy records have no date/status — fallback list shows all.
        / কিছু পুরনো রেকর্ডে তারিখ/স্ট্যাটাস নেই — fallback-এ সব দেখানো হচ্ছে।</p>}
      {m.partial398 && <p className="adm324-warn" role="alert" style={{ margin: 0 }}>
        ⚠️ Remote load failed — local copy only, total unknown. Refresh. / Remote লোড হয়নি — শুধু local copy, মোট অজানা।</p>}
      {m.emptyScan402r19 && m.hasMore && <p className="adm308-muted" role="status" style={{ margin: 0 }}>
        Scanned a segment — no new rows in that pass, more remain below. Tap Load more again. / এই ধাপে নতুন row নেই, আরও আছে — আবার Load more চাপুন।</p>}
      {m.hasMore && <button type="button" className="btn btn-purple" disabled={m.loading || refreshing390 > 0}
        onClick={async () => loadersRef329.current[name]?.()}>
        {m.loading ? "Loading… / লোড হচ্ছে…" : "⬇ Load more / আরও দেখুন"}</button>}
    </div>;
  };
  const Skeleton329 = ({ name }: { name: string }) =>
    pageMeta329[name]?.loading && !pageMeta329[name]?.loaded
      ? <div aria-label="Loading queue / কিউ লোড হচ্ছে" aria-busy="true">
          {/* i402r23 named loading line: bare bars under a "0 waiting"
              heading read as a stuck queue, not as loading */}
          <p className="adm308-muted" role="status">⏳ Loading {name}… / লোড হচ্ছে…</p>
          {[0, 1, 2].map((i) => <div className="adm329-skel" aria-hidden="true" key={i}><i /><i /><i /></div>)}
        </div> : null;

  if (authLoading402 && !isAdmin) return ( // i402 no false "no access" flash for owner
    <DashShell title="Admin" sub="Admin access only.">
      <div className="panel"><p style={{ color: "var(--gray)" }}>Loading admin… / Admin লোড হচ্ছে…</p></div>
    </DashShell>);
  if (!isAdmin) return ( // i264 non-admin never sees demo queue/actions
    <DashShell title="Admin" sub="Admin access only.">
      {isWebviewUa329(typeof navigator === "undefined" ? "" : navigator.userAgent) &&
        <div className="adm329-webview" role="alert">⚠️ You are inside an app browser (Facebook/Instagram) — Google sign-in often fails here. Open this page in Chrome. / আপনি অ্যাপের ভিতরের ব্রাউজারে আছেন — Google সাইন-ইন এখানে প্রায়ই ব্যর্থ হয়। Chrome-এ এই পেজ খুলুন।</div>}
      <div className="panel"><h3>No admin access</h3>
        <p style={{ color: "var(--gray)", lineHeight: 1.7 }}>This account is not an admin, so no queues or actions are shown. Admin access is owner-only and cannot be requested or applied for.</p>
      </div>
    </DashShell>);

  const formDirty309 = showForm && JSON.stringify(form) !== formSnapRef376.current; // i376 any field (budget/rate/funding/rights) counts, not just title/brand/desc
  const discardForm309 = async () => !formDirty309 || await confirm309("Discard the unsaved campaign form?");
  const saveCampaign = async () => {
    if (busyRef309.current) return; // i379 never prompt/save mid-action
    // i334 brand money record: validate before any write; save after
    // the campaign (needs its id); unchanged record is never rewritten
    // (pre-rules-publish edits keep working), unreadable record with
    // empty fields is never wiped.
    // i378 blank add-instalment model: amountUsd ADDS to the recorded
    // total (blank = no change, cannot double-add or overwrite);
    // correctionUsd explicitly sets the total, reason prompted below.
    const fr = form.fundedRecord334 || { amountUsd: "", correctionUsd: "", receivedDate: "", method: "", reference: "" };
    const existingTotal378 = editId // i379 raw sum (negative shown, not clamped)
      ? camps.find((c) => c.id === editId)?.funding334?.amountCents || 0 : 0;
    const addCents378 = fr.amountUsd.trim() === "" ? 0
      : Math.round(Number(fr.amountUsd) * 100);
    const corrCents378 = (fr.correctionUsd || "").trim() === "" ? null
      : Math.round(Number(fr.correctionUsd) * 100);
    const metaFilled378 = !!(fr.receivedDate || fr.method.trim() || fr.reference.trim());
    const recChanged334 = addCents378 !== 0 || corrCents378 !== null || metaFilled378;
    const lastFund378 = editId
      ? camps.find((c) => c.id === editId)?.funding334 : null;
    const recTotal378 = corrCents378 !== null ? corrCents378
      : existingTotal378 + addCents378;
    // metadata-only / correction saves inherit last date+method when
    // left blank (new instalment money must state its own); a clear
    // to $0 keeps fields blank as validation requires.
    const inheritMeta378 = recTotal378 > 0 && addCents378 === 0
      && (metaFilled378 || corrCents378 !== null);
    const rec334 = { amountCents: recTotal378,
      receivedDate: fr.receivedDate || (inheritMeta378 ? lastFund378?.receivedDate || "" : ""),
      method: fr.method || (inheritMeta378 ? lastFund378?.method || "" : ""),
      reference: fr.reference };
    // i379 validate BEFORE the correction-reason prompt: a negative/
    // NaN/both-filled/unknown-record save must fail with its real
    // error, never ask for a reason first and then throw.
    const today334 = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka" }).format(new Date());
    const guard379 = recChanged334 ? fundingSaveGuard379({
      existingTotalCents: existingTotal378, addCents: addCents378,
      correctionCents: corrCents378,
      recordKnown: fundKnownRef334.current, isEdit: !!editId })
      || validateFundedRecord334(rec334, today334)[0] || null : null;
    let correctionReason378 = "";
    if (!guard379 && corrCents378 !== null && corrCents378 !== existingTotal378) {
      const typed378 = await prompt397(
        `⚠️ Correct brand money total / মোট সংশোধন\nRecorded total ${money308(existingTotal378)} → corrected total ${money308(corrCents378)}`
        + ` (${corrCents378 > existingTotal378 ? "+" : ""}${money308(corrCents378 - existingTotal378)}).\n`
        + `Type the correction reason (audited) / সংশোধনের কারণ লিখুন (audit হবে):`, "");
      if (!typed378 || typed378.trim().length < 3) return;
      correctionReason378 = typed378.trim();
    }
    const truth334 = fundedTruth334({ budgetCents: Math.round((form.budget || 0) * 100),
      fundedFlag: form.funded, record: rec334.amountCents > 0 ? rec334 : null, recordKnown: true });
    // i334 a known record owns the flag: budget edits re-derive it, a
    // cleared record un-funds; manual flag only survives with no record.
    const formToSave334 = fundKnownRef334.current && (rec334.amountCents > 0 || recChanged334)
      ? { ...form, funded: truth334.state === "funded" } : form;
    // i386 edit-form status/budget/rate/slots changes had NO
    // confirm (card Go-live/Pause/Close did): a mis-tap could
    // cancel/complete a campaign or cut budget silently. Confirm
    // with every old→new amount + selected/applied counts.
    if (editId && !guard379) {
      const cur386 = camps.find((c) => c.id === editId);
      if (cur386) {
        const oldBudget386 = cur386.budgetCents ?? Math.round((cur386.budget || 0) * 100);
        const newBudget386 = Math.round((form.budget || 0) * 100);
        const oldRate386 = Math.round((cur386.ratePerMillion || 0) * 100);
        const newRate386 = Math.round((form.ratePerMillion || 0) * 100);
        if (cur386.status !== form.status || oldBudget386 !== newBudget386
            || oldRate386 !== newRate386
            || (cur386.creatorsNeeded || 0) !== form.creatorsNeeded
            || (cur386.deadlineDate || "") !== (form.deadlineDate || "")) { // i402r8 deadline-only change confirms too
          // i392 commitments the tx sentinel enforces, same pure
          // formula, from loaded orders (caveat when truncated)
          const campOrders392 = orders.filter((o) => o.campaignId === editId);
          const commit392 = budgetCommitments392(campOrders392,
            newBudget386, form.creatorsNeeded, cur386.selected || 0);
          const commitLine392 = (cur386.selected || 0) > 0
            ? `\nCommitments (loaded orders ${campOrders392.length}${pageMeta329.orders?.hasMore ? ", truncated — tx re-checks all" : ""}): existing caps ${money308(commit392.capsCents)} · approved ${money308(commit392.approvedCents)} · future slots cap ${money308(commit392.futureCapCents)} · total ${money308(commit392.totalCents)} vs budget ${money308(newBudget386)} · headroom ${money308(commit392.headroomCents)}${commit392.ok ? "" : " ⛔ below commitments — save will be refused"}`
            : "";
          if (!await confirm309(`Save campaign changes?\nStatus ${cur386.status} → ${form.status}\nBudget ${money308(oldBudget386)} → ${money308(newBudget386)} · cap/promoter ${cur386.creatorsNeeded ? money308(Math.floor(oldBudget386 / cur386.creatorsNeeded)) : "—"} → ${form.creatorsNeeded ? money308(Math.floor(newBudget386 / form.creatorsNeeded)) : "—"}\nRate ${money308(oldRate386)}/1M → ${money308(newRate386)}/1M · slots ${cur386.creatorsNeeded || 0} → ${form.creatorsNeeded} · deadline ${cur386.deadlineDate || "—"} → ${form.deadlineDate || "—"}\nSelected ${cur386.selected || 0} · applied ${appliedCount.get(editId) || 0} (loaded) · brand money recorded ${cur386.funding334 ? money308(cur386.funding334.amountCents) : cur386.fundingKnown334 === false ? "unknown" : money308(0)}${recChanged334 ? ` → after save ${money308(recTotal378)}` : ""}${commitLine392}\nAlready-selected promoters keep their agreed order terms. / পরিবর্তন সেভ করবেন?`)) return; // i402r8 deadline + post-save brand total named
        }
      }
    }
    return act(editId ? "campaign.update" : "campaign.create", editId || form.title, async () => {
      const errs = form.assetPack ? validateAssetPack(form.assetPack) : [];
      if (errs.length) throw new Error("Check logo link (public https) / colour / tagline length");
      if (guard379) throw new Error(guard379); // i379 decided pre-prompt
      let campId334 = editId || "";
      if (editId) {
        const cur = camps.find((c) => c.id === editId);
        // i402r7 loaded-form base: store refuses if budget/rate/
        // slots/deadline/status moved since Edit opened (another
        // ID/device) and this form would revert them
        // i402r12 base is REQUIRED and fail-closed: an unreadable
        // form snapshot blocks the save instead of silently saving
        // with no stale guard. briefVersion covers title/brand/
        // category/desc/platform/assetPack/rights on top of the
        // money fields (same truncation as briefVersion308 in store).
        let base402: { budgetCents: number; rateCents: number; slots: number;
          deadlineDate: string; status: string; briefVersion402r12: string };
        try { const snap402 = JSON.parse(formSnapRef376.current || "null");
          if (!snap402 || typeof snap402 !== "object")
            throw new Error("campaign-base-missing402r12");
          base402 = {
            budgetCents: Math.round((Number(snap402.budget) || 0) * 100),
            rateCents: Math.round((Number(snap402.ratePerMillion) || 0) * 100),
            slots: Math.floor(Number(snap402.creatorsNeeded) || 0),
            deadlineDate: String(snap402.deadlineDate || "").slice(0, 10),
            status: String(snap402.status || ""),
            briefVersion402r12: briefVersion311({
              title: String(snap402.title || "").trim().slice(0, 160),
              brand: String(snap402.brand || "").trim().slice(0, 100),
              category: String(snap402.category || "").slice(0, 80),
              desc: String(snap402.desc || "").trim().slice(0, 4000),
              budgetCents: Math.round((Number(snap402.budget) || 0) * 100),
              slots: Math.floor(Number(snap402.creatorsNeeded) || 0),
              rateCents: Math.round((Number(snap402.ratePerMillion) || 0) * 100),
              platform: String(snap402.platform || "").slice(0, 80),
              deadlineDate: String(snap402.deadlineDate || ""),
              assetPack: snap402.assetPack, rights: snap402.rights }) };
        } catch { throw new Error("campaign-base-missing402r12"); }
        await adminUpdateCampaign308(editId, formToSave334, cur?.selected || 0, base402);
      } else { if (!campKeyRef311.current) newCampKey311();
        campId334 = await adminCreateCampaign308(formToSave334, campKeyRef311.current); }
      if (recChanged334) { // i334 record + funded flip + audit, one tx in store
        // i398 ONE stable nonce per form attempt: timeout+retry
        // reuses it (store no-ops), success/reset/edit-target mints new
        if (!fundNonceRef398.current)
          fundNonceRef398.current = Date.now().toString(36)
            + Math.random().toString(36).slice(2, 10);
        await saveCampaignFunding334(user?.uid || "admin", campId334, rec334,
          fundNonceRef398.current,
          // i402r9 stale-total guard: abort if another tab added an
          // instalment since this form loaded (delta would cancel it)
          { addCents402r9: recTotal378 - existingTotal378,
            expectedTotalCents402r9: existingTotal378,
            correctionReason402r19: correctionReason378 || undefined }); // i402r19 reason commits in-tx
        fundNonceRef398.current = ""; // i398 applied: next save is a new attempt
      }
      newCampKey311(); // i311 regenerate after success
      fundInitialRef334.current = JSON.stringify(emptyForm308().fundedRecord334);
      fundKnownRef334.current = true;
      setShowForm(false); setEditId(null); setCloneFrom388(""); setForm(emptyForm308()); syncCampRaw383(emptyForm308()); formSnapRef376.current = JSON.stringify(emptyForm308()); // i376+i383
    }, undefined, recChanged334
      ? `funded334 state ${truth334.state} recorded ${rec334.amountCents}c budget ${truth334.budgetCents}c`
        + (corrCents378 !== null
          ? cutSafe384(` correction378 ${existingTotal378}c->${corrCents378}c ${correctionReason378}`, 400)
          : ` add378 ${addCents378}c`)
      : "");
  };
  const editCampaign = async (c: AdminCampaign, clone = false) => {
    if (busyRef309.current) return; // i376 never swap the form mid-save
    if (!(await discardForm309())) return;
    // i388 clone confirm with every amount: budget/cap/rate/slots
    // copy, funded + selected + applied start at $0/0, draft only,
    // passed/invalid deadline clears instead of stranding the clone.
    const dl388 = clone ? cloneDeadline388(c.deadlineDate || "", todayDhaka314())
      : { deadline: c.deadlineDate || "", cleared: "" as const };
    if (clone) { const bc388 = c.budgetCents ?? Math.round((c.budget || 0) * 100);
      if (!await confirm309(`Clone "${c.title}" as a new DRAFT?\nBudget ${money308(bc388)} · ${c.creatorsNeeded || 0} slots · cap/promoter ${c.creatorsNeeded ? money308(Math.floor(bc388 / c.creatorsNeeded)) : "—"} · rate ${money308(Math.round((c.ratePerMillion || 0) * 100))}/1M\nSource: selected ${c.selected || 0}/${c.creatorsNeeded || 0} · brand money recorded ${c.funding334 ? money308(c.funding334.amountCents) : c.fundingKnown334 === false ? "unknown" : money308(0)}\nClone starts: draft · funded ${money308(0)} · selected 0 · applied 0${dl388.cleared ? `\n⚠️ Deadline ${c.deadlineDate} (${dl388.cleared}) will be CLEARED — pick a new one.` : c.deadlineDate ? ` · deadline ${c.deadlineDate}` : ""}\n/ Clone করবেন?`)) return;
      newCampKey311(); } // i311 clone gets fresh idempotency key
    const loaded376 = {
      title: clone ? cloneTitle388(c.title, CAMPAIGN_TEXT_MAX383.title) : c.title, brand: c.brand,
      category: c.category || categories[0].name, desc: c.desc || "",
      budget: c.budget || 0, creatorsNeeded: c.creatorsNeeded || 1,
      ratePerMillion: c.ratePerMillion || 0, platform: c.platform || "Facebook · TikTok · YouTube",
      deadlineDate: dl388.deadline, funded: clone ? false : !!c.funded, // i334+i388 clone never copies funded/dead deadline
      // i378 add-field loads BLANK (history + total shown above the
      // fields); typing adds an instalment, never overwrites total.
      fundedRecord334: { amountUsd: "", correctionUsd: "",
        receivedDate: "", method: "", reference: "" },
      status: clone ? "draft" : c.status,
      assetPack: c.assetPack || { logoLink: "", colour: "", tagline: "", donts: "" },
      rights: c.rights || { ...DEFAULT_RIGHTS },
    };
    formSnapRef376.current = JSON.stringify(loaded376); setForm(loaded376); syncCampRaw383(loaded376); // i376+i383
    fundKnownRef334.current = clone ? true : c.fundingKnown334 !== false; // i334
    fundInitialRef334.current = JSON.stringify(emptyForm308().fundedRecord334); // i378 blank add-field
    setCloneFrom388(clone ? c.title : "");
    fundNonceRef398.current = ""; // i398 edit target changed
    setEditId(clone ? null : c.id); setShowForm(true); goTab329("campaigns");
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const downloadCsv308 = async () => {
    if (exportBusyRef380.current) return; exportBusyRef380.current = true;
    try { await downloadCsvInner380(); } finally { exportBusyRef380.current = false; }
  };
  const downloadCsvInner380 = async () => {
    // i338 (1.4) masked + filtered CSV: account/TrxID masked, formula-
    // injection safe, status x method filter (payoutCsv338 in store).
    // i380 audit FIRST, fail-closed: no remote audit = no download.
    const { csv, count } = payoutCsv338(payouts, csvFilter338);
    if (pageMeta329.payouts?.hasMore && !await confirm309(
      `CSV covers the loaded ${payouts.length} of ${pageMeta329.payouts.total ?? "?"} requests (${count} after filter). Load more first for a fuller export, or continue with loaded only?`)) return; // i329 export scope honest
    if (!await auditSensitive380("payout.csv-export", "payouts",
      `${count} rows filter=${csvFilter338.status}/${csvFilter338.method} · loaded ${payouts.length} of ${pageMeta329.payouts?.total ?? "unknown total"}${pageMeta329.payouts?.hasMore ? " · TRUNCATED (more in queue)" : ""}`)) return; // i389 scope recorded, like audit CSV
    downloadBlob381(new Blob([csv], { type: "text/csv;charset=utf-8" }),
      `iftopia-payouts-${csvFilter338.status}-${csvFilter338.method}-${stampDhaka381()}.csv`); // i381 dated filename
    setResult362({ ok: true, text: `CSV downloaded ✔ ${count} rows / CSV ডাউনলোড হয়েছে` });
  };

  // i381 manual notification: confirm recipient + exact text before
  // an irreversible send (wrong-promoter mis-tap), 300-cap blocked
  // visibly (was silently sliced in store), strict store backstop.
  const sendManualNotif381 = async () => {
    const guard381 = notificationGuard381(notifText);
    if (!notifTo || !notifText.trim() || guard381.over > 0 || busy) return;
    const who381 = users.find((u) => u.uid === notifTo);
    if (!await confirm309(`Send notification to ${who381 ? `${who381.name}${who381.username ? " (@" + who381.username + ")" : ""}` : notifTo}?\n“${notifText.trim()}”\n(${guard381.chars}/${NOTIFICATION_MAX381})\n/ এই promoter-কে পাঠাবেন?`)) return;
    // i402r13 one key per distinct draft: an ambiguous-failure
    // retry of the SAME draft dedupes; after a success the key
    // clears, so deliberately re-sending the same text is a new
    // notification (legit repeat preserved).
    const sig402r13 = notifTo + "|" + notifText.trim();
    if (manualNotifKey402r13.current.sig !== sig402r13)
      manualNotifKey402r13.current = { sig: sig402r13,
        key: `manual-${Date.now().toString(36)}-${++notifNonceRef311.current}` };
    act("notification.manual", notifTo, async () => {
      await createNotification308(notifTo, "🔔", notifText.trim(), "/dashboard",
        manualNotifKey402r13.current.key, true); // i381 strict
      manualNotifKey402r13.current = { sig: "", key: "" };
      setNotifText("");
    }, undefined, who381 ? `${who381.name}${who381.username ? " (@" + who381.username + ")" : ""} ${guard381.chars} chars` : `${guard381.chars} chars`);
  };
  // i381 backup: count preflight + size estimate + confirm BEFORE any
  // doc download (cancel = no audit "Done", nothing fetched); scope =
  // all collections or one phone-safe chunk; compact JSON (pretty
  // print inflated phone memory); progress + real file size shown.
  const runBackup381 = async () => {
    if (busy || exportBusyRef380.current) return;
    if (offline329) { setBackupMsg368("⛔ Offline — backup locked until connection returns. / অফলাইন — সংযোগ ফিরলে backup হবে।"); return; } // i381
    exportBusyRef380.current = true;
    try {
      const scope381 = backupScope381 || undefined;
      setBackupMsg368("💾 Counting… / গুনছি…");
      const totals381 = await fetchBackupCounts381(scope381);
      const est381 = backupEstimate381(totals381, BACKUP_CAP380, backupPart402);
      if (est381.docs === 0 && est381.unknownCols.length === 0) {
        setBackupMsg368(`⛔ Part ${backupPart402} is beyond the end — 0 docs, nothing downloaded. / Part শেষের বাইরে — কিছু ডাউনলোড হয়নি।`);
        return; }
      // i398 ALWAYS confirm scope + unencrypted full accounts/emails,
      // then audit-first fail-closed before any doc download.
      if (!await confirm309(
        `Backup ${scope381 || `all ${BACKUP_COLS381.length} collections`}${backupPart402 > 1 ? ` part ${backupPart402} (slice)` : ""}: ~${est381.docs.toLocaleString("en-US")} docs.\n⚠️ UNENCRYPTED JSON with full accounts, emails and amounts. Threads/messages, savedSearches, Auth accounts, Storage files and adminClaims are NOT included. Keep the file private.\n/ ⚠️ Encrypt ছাড়া JSON — full account/email থাকবে। ফাইল private রাখুন। Continue?`)) {
        setBackupMsg368("💾 Backup cancelled — nothing downloaded. / Backup বাতিল — কিছু ডাউনলোড হয়নি।");
        return;
      }
      if (!await auditSensitive380("admin.backup.download398", "backup",
        `scope:${scope381 || "all"} part:${backupPart402} estDocs:${est381.docs} unencrypted full accounts/emails; excluded threads/messages+savedSearches+auth+storage+adminClaims`)) {
        setBackupMsg368("⛔ Backup blocked — audit remote save failed, nothing downloaded. / Audit সেভ হয়নি — backup বন্ধ।");
        return;
      }
      if (est381.needsWarn && !await confirm309(
        `Backup ${scope381 || `all ${BACKUP_COLS381.length} collections`}: ~${est381.docs.toLocaleString("en-US")} docs, approx ${formatBytes381(est381.lowBytes)}–${formatBytes381(est381.highBytes)} JSON.`
        + (est381.truncatedCols.length ? `\nTruncated at ${BACKUP_CAP380}/collection: ${est381.truncatedCols.join(", ")}.` : "")
        + (est381.unknownCols.length ? `\n⚠️ Count unknown (estimate at cap): ${est381.unknownCols.join(", ")}.` : "")
        + `\nPhone may be slow — or pick one collection at a time. Continue? / ফোন ধীর হতে পারে — চালাবেন?`)) {
        setBackupMsg368("💾 Backup cancelled — nothing downloaded. / Backup বাতিল — কিছু ডাউনলোড হয়নি।");
        return;
      }
      await act("admin.backup", "backup", async () => {
        const b = await exportAdminBackup343({ only381: scope381, part402: backupPart402,
          onProgress381: (col, done, total) =>
            setBackupMsg368(`💾 ${col} ✔ ${done}/${total} collections…`) });
        const blob381 = new Blob([JSON.stringify(b)],
          { type: "application/json" }); // i381 compact, not pretty
        downloadBlob381(blob381,
          `iftopia-backup${scope381 ? `-${scope381}` : ""}${backupPart402 > 1 ? `-part${backupPart402}` : ""}-${stampDhaka381()}.json`);
        const trunc380 = b.truncated.map((c) =>
          `${c} ${b.counts[c]}/${b.totals380[c] ?? "?"}`).join(", ");
        const detailAudit380 = await logAudit(user?.uid || "admin", user?.name || "Admin",
          "admin.backup.detail379", "backup",
          cutSafe384(`scope:${b.scope381} bytes:${blob381.size} truncated:${trunc380 || "none"} failed:${b.failed.join(",") || "none"} cap:${b.cap380} counts `
          + Object.entries(b.counts).map(([k, v]) => `${k}:${v}`).join(","), 500));
        setBackupMsg368(`💾 ${formatBytes381(blob381.size)} · ${Object.entries(b.counts).map(([k, v]) =>
            `${k} ${v}${b.totals380[k] !== null && b.totals380[k] !== v ? `/${b.totals380[k]}` : ""}`).join(" · ")}`
          + (b.truncated.length ? ` · ⚠️ Truncated (cap ${b.cap380}/collection): ${trunc380}` : "")
          + (b.failed.length ? ` · ⛔ Failed / ব্যর্থ: ${b.failed.join(", ")}` : "")
          + (b.partial402r11?.length ? ` · ⚠️ Partial rows kept / আংশিক rows রাখা হয়েছে: ${b.partial402r11.join(", ")}` : "")
          + ` · excluded (not in backup): ${(b.excluded398 || ["threads", "threads/messages", "savedSearches", "Firebase Auth accounts", "Firebase Storage files", "adminClaims"]).join(", ")}`
          + (detailAudit380.remoteOk362 === false ? " · ⚠️ audit detail remote save failed (local copy kept)" : ""));
      });
    } catch (err) {
      setBackupMsg368("⛔ Backup count failed — nothing downloaded. Refresh and retry. / Backup গোনা ব্যর্থ — Refresh করে আবার চেষ্টা করুন।");
    } finally { exportBusyRef380.current = false; }
  };
  // i382 backup VERIFY-ONLY: owner picks a backup JSON, we parse +
  // schema/count-check it locally and report — ZERO writes, no
  // restore path exists (destructive restore is not implemented).
  // Audit records counts only, never file content. Size guard keeps
  // a phone from choking on a wrong/huge file.
  const verifyBackupFile382 = async (file: File) => {
    if (file.size > 64 * 1024 * 1024) {
      setBackupVerify382(`⛔ ${file.name} · ${formatBytes381(file.size)} — over 64 MB, not read. Verify one collection chunk instead. / 64 MB-এর বেশি — পড়া হয়নি।`);
      return;
    }
    let parsed382: unknown;
    try { parsed382 = JSON.parse(await file.text()); }
    catch {
      setBackupVerify382(`⛔ ${file.name} · ${formatBytes381(file.size)} — not valid JSON. Nothing written. / JSON ঠিক নেই — কিছু লেখা হয়নি।`);
      return;
    }
    const v382 = verifyBackup382(parsed382, BACKUP_COLS381, Date.now());
    // i383 compare against LIVE counts: drift since export is shown
    // as information (never a verify failure); a failed count read
    // stays "unknown", and offline verify still stands on its own.
    let driftText383 = ""; let driftCols383 = -1;
    if (v382.part402 > 1) driftText383 = `\n↔ Part ${v382.part402} slice — live drift not compared (slice counts always differ) / Part slice — live তুলনা হয়নি`;
    else try {
      const live383 = await fetchBackupCounts381(
        v382.scope && v382.scope !== "all" ? v382.scope : undefined);
      const drift383 = backupDrift383(v382.collections, live383);
      driftCols383 = drift383.changed;
      driftText383 = drift383.changed
        ? `\n↔ Live now differs / এখন live-এ আলাদা: ${drift383.rows.map((r) =>
            `${r.name} backup ${r.backup} → live ${r.live} (${r.delta > 0 ? "+" : ""}${r.delta})`).join(" · ")}`
        : "\n↔ Live counts match this backup / Live হিসাব backup-এর সঙ্গে মিলেছে";
      if (drift383.unknown.length)
        driftText383 += ` · live unknown: ${drift383.unknown.join(", ")}`;
    } catch { driftText383 = "\n↔ Live comparison unavailable (offline?) — file check above still stands. / Live তুলনা হয়নি।"; }
    const drill382r14 = `\n🧪 Restore drill (zero writes): would write ${v382.totalDocs} docs · orders amount ${money308(v382.drill402r14.ordersAmountCents)} paid ${money308(v382.drill402r14.ordersPaidCents)} · payout gross ${money308(v382.drill402r14.payoutGrossCents)} paid ${money308(v382.drill402r14.payoutPaidCents)} · campaign budgets ${money308(v382.drill402r14.campaignBudgetCents)} · funding ${money308(v382.drill402r14.fundingCents)} · typed values ${v382.drill402r14.typedValues} · orphans orders ${v382.drill402r14.orphanOrders} applications ${v382.drill402r14.orphanApplications} disputes ${v382.drill402r14.orphanDisputes} / Restore drill — কিছু লেখা হয়নি`;
    const head382 = `${v382.partial398 ? "⚠️ PARTIAL" : v382.ok ? "✔" : "⛔"} ${file.name} · ${formatBytes381(file.size)}${v382.part402 > 1 ? ` · part ${v382.part402} slice` : ""}` // i398 truncated never plain ✔
      + `${v382.at ? ` · backup ${dateTimeDhaka380(v382.at)}` : ""}`
      + ` · scope ${v382.scope || "?"} · ${v382.totalDocs.toLocaleString("en-US")} docs`
      + ` · ${v382.collections.map((c) => `${c.name} ${c.docs}`).join(" · ")}`;
    setBackupVerify382(head382
      + (v382.problems.length ? `\n⛔ Problems: ${v382.problems.join(" · ")}`
        : v382.partial398 ? "\n⚠️ PARTIAL backup — truncated collections above are incomplete / আংশিক backup"
        : "\n✔ No problems found / সমস্যা পাওয়া যায়নি")
      + (v382.warnings.length ? `\n⚠️ ${v382.warnings.join(" · ")}` : "")
      + drill382r14 + driftText383
      + "\nVerify only — nothing was written or restored. / শুধু যাচাই — কিছু লেখা/restore হয়নি।");
    try {
      const e382 = await logAudit(user?.uid || "admin", user?.name || "Admin",
        "admin.backup.verify382", "backup",
        `file ${cutSafe384(file.name, 80)} bytes:${file.size} scope:${v382.scope || "?"} docs:${v382.totalDocs} problems:${v382.problems.length} warnings:${v382.warnings.length} driftCols383:${driftCols383} verify-only no writes`);
      setAudit((prev) => [e382, ...prev.filter((x) => x.id !== e382.id)]);
      if (e382.remoteOk362 === false)
        setBackupVerify382((m) => m + "\n⚠️ Audit remote save failed (local copy kept) — verify result above still stands.");
    } catch { /* verify result stands; audit is bookkeeping only */ }
  };
  return (
    <DashShell title="Admin Control" sub="">
      <style>{CSS308}</style>
      <div className={`adm308 ${lite343 ? "adm343-lite" : ""}`} aria-busy={!!busy || refreshing390 > 0}><style>{".adm343-lite *{animation:none!important;transition:none!important}.adm343-lite video{display:none!important}"}</style>
        <div style={{ marginBottom: 10, display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button type="button" className="btn btn-ghost" aria-pressed={lite343} onClick={() => { const n388 = !lite343; setLite343(n388); try { localStorage.setItem("iftopia-admin-lite388", n388 ? "1" : "0"); } catch {} }}>Lite {lite343 ? "✔" : ""}</button>
        </div>
        {loadErr309.length > 0 && <div className="adm308-err" role="alert">
          ⚠️ Could not load: {loadErr309.join(", ")}. Those sections may be incomplete — this is a connection/permission problem, not an empty queue.
          {loadErr309.includes("contact inbox") && <> </>}
          <div className="adm308-acts"><button className="btn btn-ghost" disabled={!!busy || refreshing390 > 0} onClick={() => refresh()}>{refreshing390 > 0 ? "↻ Refreshing… / রিফ্রেশ হচ্ছে…" : "↻ Retry loading"}</button></div>
        </div>}
        {lookupFail371.length > 0 && <div className="adm308-err" role="alert">
          ⚠️ Lookup failed: {lookupFail371.join(", ")} — names/holds/campaigns may be missing; blind money/bulk actions are disabled. Refresh. / Lookup ব্যর্থ — Refresh করুন।
          <div className="adm308-acts"><button className="btn btn-ghost" disabled={!!busy || refreshing390 > 0} onClick={() => refresh()}>{refreshing390 > 0 ? "↻ Refreshing… / রিফ্রেশ হচ্ছে…" : "↻ Refresh / রিফ্রেশ"}</button></div></div>}
        {offline329 && <div className="adm329-offline" role="alert">
          📴 Offline — money buttons are locked until the connection returns. Do not pay from stale numbers.
          / অফলাইন — সংযোগ ফিরে না আসা পর্যন্ত টাকার বাটন বন্ধ। পুরনো হিসাব দেখে পেমেন্ট করবেন না।</div>}
        {webview329 && <div className="adm329-webview" role="alert">
          ⚠️ App browser (Facebook/Instagram) detected — sign-in, copy and CSV download can fail here. Open Admin in Chrome for money work.
          / অ্যাপ ব্রাউজার ধরা পড়েছে — সাইন-ইন, কপি ও CSV এখানে ব্যর্থ হতে পারে। টাকার কাজ Chrome-এ করুন।
          <div className="adm308-acts"><button className="btn btn-ghost" onClick={async () => {
            try { await navigator.clipboard.writeText(window.location.href);
              setResult362({ ok: true, text: "Admin link copied ✔ / অ্যাডমিন লিংক কপি হয়েছে" }); }
            catch { setResult362({ ok: false, text: "Copy failed — long-press the address bar / কপি হয়নি" }); } }}>
            📋 Copy admin link / লিংক কপি</button></div></div>}
        {unconfirmed329 && <div className="adm329-unconfirmed" role="alert">
          <b>⚠️ Unconfirmed action / অনিশ্চিত কাজ:</b> {unconfirmed329.label} · {unconfirmed329.target}
          {" "}timed out at {unconfirmed329.at} — it may already have saved. Do NOT pay again before rechecking.
          / সময় শেষ হয়ে গেছে — কাজটি সেভ হয়ে থাকতে পারে। যাচাই না করে আবার পেমেন্ট করবেন না।
          {unconfirmed329.result && <div><b>Recheck result / যাচাইয়ের ফল:</b> {unconfirmed329.result}</div>}
          <div className="adm308-acts">
            <button className="btn btn-purple" onClick={async () => {
              const colMap: Record<string, string> = { payout: "payoutRequests",
                order: "orders", application: "applications", campaign: "campaigns",
                dispute: "disputes", ticket: "tickets", verify: "creators",
                promoter: "users", report: "reports", contact: "contactMessages",
                review: "reviews", deletion: "users" };
              const col = colMap[unconfirmed329.label.split(".")[0]] || "";
              if (!col) { setUnconfirmed329({ ...unconfirmed329,
                result: "No direct recheck for this action — refresh the tab and look. / সরাসরি যাচাই নেই — ট্যাব রিফ্রেশ করে দেখুন।" }); return; }
              try { const r = await fetchAdminDoc329(col, unconfirmed329.target); // exactly 1 read
                setUnconfirmed329({ ...unconfirmed329, result: r.exists
                  ? `Record exists, status "${r.status}"${r.updatedAt ? `, updated ${dateTimeDhaka380(r.updatedAt)}` : ""}. / রেকর্ড আছে, স্ট্যাটাস "${r.status}"।`
                  : "Record not found. / রেকর্ড পাওয়া যায়নি।" });
              } catch { setUnconfirmed329({ ...unconfirmed329,
                result: "Recheck failed (connection?) — try again. / যাচাই ব্যর্থ — আবার চেষ্টা করুন।" }); }
            }}>🔎 Recheck (1 read) / যাচাই করুন</button>
            <button className="btn btn-ghost" onClick={() => setUnconfirmed329(null)}>Dismiss / বাদ দিন</button>
          </div></div>}
        {dlg397 && <div className="adm397-ovl" role="presentation"
          onMouseDown={(e) => { if (e.target === e.currentTarget)
            dlg397.resolve(dlg397.kind === "alert" ? true : dlg397.kind === "prompt" ? null : false); }}>
          <div className="adm397-box" role={dlg397.kind === "alert" ? "alertdialog" : "dialog"}
            aria-modal="true" aria-label="Confirm / নিশ্চিত করুন"
            onKeyDown={(e) => {
              if (e.key === "Escape") { e.preventDefault();
                dlg397.resolve(dlg397.kind === "alert" ? true : dlg397.kind === "prompt" ? null : false); }
              // i398 held Enter/Space must not re-activate Confirm
              if ((e.key === "Enter" || e.key === " ") && e.repeat)
                e.preventDefault();
              if (e.key === "Tab") { // keep focus inside the dialog
                const els = Array.from(e.currentTarget.querySelectorAll<HTMLElement>(
                  "input,button:not([disabled])"));
                if (!els.length) return;
                const first = els[0], last = els[els.length - 1];
                const outside398 = !e.currentTarget.contains(document.activeElement);
                if (e.shiftKey && (document.activeElement === first || outside398)) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && (document.activeElement === last || outside398)) { e.preventDefault(); first.focus(); }
              }
            }}>
            <div className="adm397-msg">{dlg397.msg}</div>
            {dlg397.kind === "prompt" && <input className="adm397-in input" autoFocus
              value={dlgIn397} onChange={(e) => setDlgIn397(e.target.value)}
              inputMode={/amount|USD|\$|টাকা|remaining/i.test(dlg397.msg)
                  || /^\d+(\.\d+)?$/.test(dlg397.def.trim()) ? "decimal" : "text"} // i398 amount prompts get decimal pad
              onFocus={(e) => e.currentTarget.select()} // i398 default text selected
              onKeyDown={(e) => { if (e.key === "Enter"
                  && !e.nativeEvent.isComposing && !e.repeat) { // i398 IME/repeat safe
                e.preventDefault(); dlg397.resolve(dlgIn397); } }}
              aria-label="Type here / এখানে লিখুন" />}
            <div className="adm397-acts">
              {dlg397.kind !== "alert" &&
                <button type="button" className="btn btn-ghost" autoFocus={dlg397.kind === "confirm"}
                  onClick={() => dlg397.resolve(dlg397.kind === "prompt" ? null : false)}>
                  ✖ Cancel / বাতিল</button>}
              <button type="button" autoFocus={dlg397.kind === "alert"} /* i402 confirm focuses Cancel: stray Enter never executes */
                className={"btn " + (dlg397.msg.includes("⛔") ? "adm329-danger" : "btn-purple")}
                onClick={() => dlg397.resolve(dlg397.kind === "prompt" ? dlgIn397 : true)}>
                ✔ {dlg397.kind === "confirm" ? "Confirm / নিশ্চিত" : "OK / ঠিক আছে"}</button>
            </div>
          </div>
        </div>}
        <div className="adm308-tabwrap"><nav className="adm308-tabs" aria-label="Admin sections" id="adm308-tabrail402r27"
          ref={(n) => { // i402r27 chevron truth on mount/resize too: rail that FITS must not show a stale chevron (was scroll-only)
            if (!n || typeof ResizeObserver === "undefined") return;
            const measure402r27 = () => setTabEnd402r23(
              n.scrollWidth <= n.clientWidth + 4
              || n.scrollLeft + n.clientWidth >= n.scrollWidth - 4);
            measure402r27();
            const ro402r27 = new ResizeObserver(measure402r27);
            ro402r27.observe(n);
            // i402r34 badge counts/font load widen scrollWidth
            // without resizing the nav box: observe tabs too, and
            // re-measure when fonts land, so a fitting rail never
            // keeps a stale chevron (and a grown rail gains one).
            n.querySelectorAll(".adm308-tab").forEach((el402r34) =>
              ro402r27.observe(el402r34));
            if (typeof document !== "undefined" && document.fonts?.ready)
              document.fonts.ready.then(measure402r27).catch(() => {});
            return () => ro402r27.disconnect();
          }}
          onScroll={(e) => { const n = e.currentTarget;
            setTabEnd402r23(n.scrollWidth <= n.clientWidth + 4 // i402r34 fits = no chevron
              || n.scrollLeft + n.clientWidth >= n.scrollWidth - 4); }}>
          {TABS308.map(([id, label]) => { const n = tabBadge329(id);
            // i402r13 More: paused kill legs = separate indicator;
            // null dispute/report counts = unknown state shown,
            // never hidden as if zero.
            const paused368 = id === "more"
              ? [kill324.applies, kill324.withdraws, kill324.payouts]
                  .filter(Boolean).length : 0;
            const moreUnknown402r13 = tabUnknown402r17(id); // i402r17 all tabs
            const aria402r13 = id === "more"
              ? `${label}, ${counts329?.openDisputes ?? "?"} disputes + ${counts329?.openReports ?? "?"} reports waiting`
                + (paused368
                  ? `, ${paused368} kill switch leg(s) paused` : "")
              : id === "support" && (n || moreUnknown402r13)
                ? `${label}, ${counts329?.openTickets ?? "?"} tickets + ${counts329?.openContact ?? "?"} contact waiting`
              : id === "promoters" && (n || moreUnknown402r13)
                ? `${label}, ${counts329?.pendingVerify ?? "?"} verification + ${counts329?.deletions ?? "?"} deletions waiting`
              : n ? `${label}, ${n} waiting` : moreUnknown402r13 ? `${label}, waiting count unknown` : label;
            return (
            <button key={id} data-admtab398={id} className={`adm308-tab ${tab === id ? "on" : ""}`}
              aria-pressed={tab === id} aria-current={tab === id ? "page" : undefined}
              aria-label={aria402r13}
              onClick={(e) => goTab329(id, e.currentTarget)}>{label}
              {(!!n || moreUnknown402r13) && <span className="adm329-count"
                title={id === "more"
                  ? `${counts329?.openDisputes ?? "?"} disputes + ${counts329?.openReports ?? "?"} reports waiting / disputes + reports`
                  : undefined}>
                {n === null || (moreUnknown402r13 && n === 0) ? "?"
                  : `${n > 99 ? "99+" : n}${moreUnknown402r13 ? "+?" : ""}`}</span>}
              {paused368 > 0 && <span className="badge red"
                title="Kill switch paused leg(s) — not waiting items / Kill switch বন্ধ">
                ⛔ {paused368}</span>}</button>
          ); })}
        </nav><span aria-hidden="true" className={`adm308-tabchev ${tabEnd402r23 ? "off" : ""}`}>›</span></div>
        <div className="adm329-meta">
          <span className="adm308-muted" role="status">
            {lastUpdated329 ? `Last updated / সর্বশেষ আপডেট: ${lastUpdated329} (Asia/Dhaka)` : "Loading counts… / হিসাব লোড হচ্ছে…"}</span>
          <button className="btn btn-ghost" disabled={!!busy || refreshing390 > 0} onClick={() => refresh()}>{refreshing390 > 0 ? "↻ Refreshing… / রিফ্রেশ হচ্ছে…" : "↻ Refresh / রিফ্রেশ"}</button>
        </div>
        {!!busy && !result362 && <div className="adm324-warn adm371-result" role="status"> {/* i402r22 busy+result both sticky at same top overlapped; result replaces busy */}
          ⏳ Working… / কাজ হচ্ছে… ({busy})</div>}
        {itemMiss398 && item329 === itemMiss398 &&
          <p className="adm324-warn" role="status">⚠️ Linked item {itemMiss398} is not in the loaded list — Load more or search for it. / Linked item লোড করা তালিকায় নেই — Load more/search করুন।
            <button type="button" className="btn btn-ghost" style={{ marginLeft: 8, minHeight: 44 }}
              aria-label="Dismiss linked-item warning / বাদ দিন" onClick={() => setItemMiss398("")}>✖</button></p>}
        {result362 && <div role={result362.ok ? "status" : "alert"}
          className={(result362.ok ? "adm324-warn" : "adm308-err") + " adm371-result"}>
          {result362.ok ? "✔" : "⛔"} {result362.text}
          <button type="button" className="btn btn-ghost" style={{ marginLeft: 8, minHeight: 44 }}
            aria-label="Dismiss result / বাদ দিন" onClick={() => setResult362(null)}>✖</button>
        </div>}
        {tab !== "overview" && stale355.length > 0 &&
          <p className="adm324-warn" role="alert">⚠️ Stale / পুরনো হিসাব: {stale355.join(", ")} — partial refresh: previous figures kept where shown, may be old; “—” = unknown, not $0. / আংশিক refresh।</p>}
        {tab !== "overview" && <>
        <input className="input" type="search" enterKeyHint="search" style={{ marginBottom: 14 }}
          placeholder={{ payouts: "🔎 Search payouts (method, holder, amount, status)…",
            orders: "🔎 Search orders & proof (promoter, campaign, status)…",
            applications: "🔎 Search applications (promoter, campaign, status)…",
            campaigns: "🔎 Search campaigns (title, brand, status)…",
            promoters: "🔎 Search promoters & verification (name, @username)…",
            support: "🔎 Search tickets & contact (subject, email)…",
            more: "🔎 Search disputes, reports, reviews, audit…",
            overview: "" }[tab]}
          aria-label={`Search ${tab}`} value={q} onChange={(e) => { setQ(e.target.value);
            if (idSearch402.q402r8 !== undefined
                && idSearch402.q402r8 !== e.target.value.trim())
              setIdSearch402({ busy: false, hits: null, err: "" }); }}
          onKeyDown={(e) => { // i381 Enter = dismiss keyboard only (live filter already applied; no form submit exists)
            if (adminEnter381(e.key, e.nativeEvent.isComposing, "blur"))
              e.currentTarget.blur();
            else if (e.key === "Escape" && !e.nativeEvent.isComposing) { // i382 Escape clears search
              setQ(""); e.currentTarget.blur(); } }} />
        {q && <div className="adm308-acts" style={{ marginTop: 0, marginBottom: 10 }}>
          <button type="button" className="btn btn-ghost" style={{ minHeight: 44 }}
            onClick={() => setQ("")}>✖ Clear search / সার্চ মুছুন (“{q}”)</button></div>}
        {q.trim() && <p className="adm308-muted" role="status">
          🔎 {searchCounts402.map(([n402, m402, t402]) => `${n402} ${m402}/${t402}`).join(" · ")} match — Search checks loaded records only{searchTrunc380.length > 0
            ? ` — ⚠️ ${searchTrunc380.join(", ")} truncated, Load more or use full search below`
            : ""}. / সার্চ শুধু লোড করা রেকর্ডে।
          {" "}<button type="button" className="btn btn-ghost" style={{ minHeight: 44 }}
            disabled={idSearch402.busy}
            onClick={async () => { const q402r8 = q.trim();
              const seq402r8 = ++idSearchSeq402r8.current; // i402r8 older search never overwrites newer
              setIdSearch402({ busy: true, hits: null, err: "", q402r8 });
              try { const hits402r8 = await searchAdminById402(q402r8);
                if (idSearchSeq402r8.current === seq402r8)
                  setIdSearch402({ busy: false, err: "", hits: hits402r8, q402r8 }); }
              catch { if (idSearchSeq402r8.current === seq402r8)
                setIdSearch402({ busy: false, hits: null, q402r8,
                err: "Full search failed — not the same as no match. Retry. / Full search ব্যর্থ — আবার চেষ্টা করুন।" }); } }}>
            {idSearch402.busy ? "Searching all…" : "Search all records by exact ID / channel URL"}</button></p>}
        {idSearch402.err && <p className="adm308-err" role="alert">⛔ {idSearch402.err}</p>}
        {idSearch402.hits && idSearch402.q402r8 === q.trim() && <p className="adm308-muted" role="status">
          {idSearch402.hits.length
            ? "✔ Found in full search: " + idSearch402.hits.map((h) =>
              `${h.col}/${h.id} (${h.label})`).join(" · ")
            : "No exact ID/channel match in any collection checked. / কোনো collection-এ exact match নেই।"}</p>}
        </>}
        {!loaded && <p className="adm308-muted">Loading admin data…</p>}

        {tab === "overview" && <>
          <div className="adm308-kpis">
            <div className="adm308-kpi"><b>{kpi329(stats.promoters)}</b>{" "}<span>Promoters</span></div>
            <div className="adm308-kpi"><b>{kpi329(stats.liveCamps)}</b>{" "}<span>Live campaigns</span></div>
            <div className="adm308-kpi"><b>{kpi329(stats.pendingApps)}</b>{" "}<span>Applications waiting</span></div>
            <div className="adm308-kpi"><b>{kpi329(stats.pendingProofs)}</b>{" "}<span>Proofs to review</span></div>
            <div className="adm308-kpi"><b>{kpi329(stats.pendingPayoutCount)}</b>{" "}<span>Payouts waiting</span></div>
            <div className="adm308-kpi"><b>{kpiMoney329(stats.pendingPayoutCents)}</b>{" "}<span>Payout pending total</span></div>
            <div className="adm308-kpi"><b>{kpiMoney329(stats.paidTotal)}</b>{" "}<span>Paid out (receipts recorded)</span></div>
            <div className="adm308-kpi"><b>{stats.openTickets === null && stats.openDisputes === null ? "—" : stats.openTickets === null || stats.openDisputes === null ? `${(stats.openTickets || 0) + (stats.openDisputes || 0)}+?` : stats.openTickets + stats.openDisputes}</b>{" "}<span>Open tickets + disputes{stats.openTickets === null || stats.openDisputes === null ? " (+? = one count unknown / একটা হিসাব অজানা)" : ""}</span></div>
          </div>
          {/* i339 (1.2) needs-me-now triage: oldest actionable items of
              every waiting queue, sorted age × recorded money. Tap a
              row to open it in its tab. SLA = internal aim only. */}
          <div className="panel"><h3>🚦 Needs-me-now triage / এখনই যা দরকার</h3>
            {triageMeta339.loading && !triageMeta339.loaded &&
              <p className="adm308-muted" role="status">Loading triage… / ট্রায়াজ লোড হচ্ছে…</p>}
            {triageMeta339.failed.length > 0 && <div className="adm308-err" role="alert">
              ⚠️ Triage could not load: {triageMeta339.failed.join(", ")}. Those queues may still have waiting items — open their tabs. This is a load problem, not an empty queue.
              / ট্রায়াজ লোড হয়নি: {triageMeta339.failed.join(", ")} — সেই ট্যাবগুলো খুলে দেখুন।</div>}
            {triageMeta339.approximate && <p className="adm308-muted">
              ⚠️ Triage order approximate / ক্রম আনুমানিক।</p>}
            {/* i389 exact waiting per queue (counts329 aggregation);
                capped/failed/unknown queues named with real numbers */}
            {counts329?.missing392 && (counts329.missing392.orders
                || counts329.missing392.payouts
                || counts329.missing392.disputes
                || counts329.missing392.applications
                || counts329.missing392.orders === null
                || counts329.missing392.payouts === null
                || counts329.missing392.disputes === null
                || counts329.missing392.applications === null)
              && <p className="adm324-warn" role="alert">⚠️ No-status records (not in triage/counts above — open the tab): orders {counts329.missing392.orders ?? "unknown"} · payouts {counts329.missing392.payouts ?? "unknown"} · disputes {counts329.missing392.disputes ?? "unknown"} · applications {counts329.missing392.applications ?? "unknown"} / status-ছাড়া রেকর্ড triage-তে নেই — tab খুলুন।</p>}
            {triageMeta339.loaded && triageWait389.lines.map((l) =>
              <p key={l} className="adm324-warn" role="alert">⚠️ {l} — open the tab for the full queue / পুরো queue-র জন্য tab খুলুন।</p>)}
            {triageMeta339.loaded && !triage339.length && !triageMeta339.failed.length
              && triageWait389.totalWaiting === 0 &&
              <p className="adm308-muted">🎉 Nothing waiting right now — waiting total 0 exact. / এখন কিছু waiting নেই (মোট ০, সঠিক)।</p>}
            {triageMeta339.loaded && !triage339.length && !triageMeta339.failed.length
              && triageWait389.totalWaiting !== 0 &&
              <p className="adm324-warn" role="alert">⚠️ {triageWait389.totalLine} — triage rows are empty (undated legacy records or counts still loading); open the tabs. / Triage খালি হলেও waiting থাকতে পারে — tab খুলুন।</p>}
            {sortTriage339(triage339, Date.now()).slice(0, 12).map((r) => (
              <button type="button" key={r.kind + r.id}
                className={`adm339-triage-row ${stripe339(r.kind, r.createdAt)}`}
                aria-label={`Open ${TRIAGE_KIND339[r.kind]}: ${r.title}`}
                onClick={() => goItem339(r.tab as Tab308, r.id)}>
                <span className="adm339-row-main">
                  <b>{TRIAGE_KIND339[r.kind]}</b> · {r.title}
                  {r.kind === "application"
                    ? r.moneyCents !== null
                      ? <> · <b>cap {money308(r.moneyCents)}</b></> /* i402r34 cap, not owed money */
                      : <> · <b>cap unknown / cap জানা নেই</b></>
                    : r.moneyCents !== null && <> · <b>{money308(r.moneyCents)}</b></>}
                  <br /><small className="adm308-muted">{r.detail} · {r.status}
                    {r.createdAt ? ` · since ${dateDhaka380(r.createdAt)}` : " · no date on record / তারিখ নেই"}</small>
                </span>
                <AgeChip339 kind={r.kind} createdAt={r.createdAt} />
                <span aria-hidden="true">›</span>
              </button>
            ))}
            {triageMeta339.loaded && !!triage339.length && <p className="adm308-muted">
              {triage339.length > 12 ? `Top 12 of ${triage339.length} fetched shown · ` : ""}
              {triageWait389.totalLine}</p>}
          </div>
          <div className="panel"><h3>💰 Liability board / দায়ের হিসাব</h3> {/* i402r35 KPI amount/label explicit space joins: multiline b/span glued in text/screen-reader, r27 fixed other KPIs, liability missed */}
            <div className="adm308-kpis" style={{ marginBottom: 8 }}>
              <div className="adm308-kpi"><b>{liabShow362 ? money308(liabShow362.totalOwedCents) : "—"}</b>{" "}
                <span>Σ Owed total / মোট দায়</span></div>
              <div className="adm308-kpi"><b>{liabShow362 ? money308(liabShow362.availableCents) : "—"}</b>{" "}
                <span>Available, not yet requested / Available, এখনো রিকোয়েস্ট হয়নি</span></div>
              <div className="adm308-kpi"><b>{liabShow362 ? money308(liabShow362.pendingCents) : "—"}</b>{" "}
                <span>Pending (approved, not available) / Pending (approved)</span></div>
              <div className="adm308-kpi"><b>{liabShow362 ? money308(liabShow362.reservedCents) : "—"}</b>{" "}
                <span>Reserved (payout requested) / Reserved (পেআউট রিকোয়েস্ট)</span></div>
              <div className="adm308-kpi"><b>{liab334?.fundedRecordedCents != null ? money308(liab334.fundedRecordedCents) : "—"}</b>{" "}
                <span>{`Brand money recorded${liab334?.fundedRecords != null ? ` (${liab334.fundedRecords} records)` : ""} / রেকর্ড করা ব্র্যান্ডের টাকা`}</span></div>
              <div className="adm308-kpi"><b>{liab334?.coverageCents != null ? money308(liab334.coverageCents) : "—"}</b>{" "}
                <span>{liab334?.coverageCents != null && liab334.coverageCents < 0
                  ? "⚠️ Shortfall vs owed / দায়ের তুলনায় ঘাটতি" : "Coverage vs owed / দায়ের তুলনায় কভারেজ"}</span></div>
              <div className="adm308-kpi"><b>{liab334?.liveBudgetCents != null ? money308(liab334.liveBudgetCents) : "—"}</b>{" "}
                <span>Live + paused campaign budgets / Live + paused বাজেট</span></div>
              <div className="adm308-kpi"><b>{capExposure402 !== null ? money308(capExposure402) : "—"}</b>{" "}
                <span>Committed cap exposure (live+paused, selected × cap){capExposure402 === null ? " — campaigns not fully loaded / পুরো লোড হয়নি" : ""}</span></div>
              {(() => { const sel402 = camps.filter((c) => ["live", "paused"].includes(c.status))
                  .reduce((n, c) => n + (c.selected || 0), 0);
                const ord402 = orders.filter((o) => camps.some((c) =>
                  c.id === o.campaignId && ["live", "paused"].includes(c.status)));
                const ordCap402 = ord402.reduce((n, o) => n + (o.capCents309 || 0), 0);
                const rec402 = capRecon402(capExposure402 || 0, ordCap402, sel402, ord402.length);
                // i402r19 verdict only on COMPLETE campaigns+orders:
                // partial lists that agree printed an exact ✔ and an
                // overstated uncommitted figure.
                const recComplete402r19 = capExposure402 !== null
                  && pageMeta329.orders?.loaded && !pageMeta329.orders?.hasMore;
                return <div className="adm308-kpi"><b>{recComplete402r19
                  ? money308(rec402.orderCapCents) : "—"}</b>{" "}
                  <span>{`Actual order cap commitments (${ord402.length} orders vs ${sel402} selected${recComplete402r19 ? rec402.mismatch ? " ⚠️ mismatch — inspect / মিলছে না" : " ✔" : " · partial — verdict unknown / আংশিক, রায় অজানা"}) · uncommitted ${recComplete402r19 ? money308(rec402.uncommittedCents) : "—"}${!pageMeta329.orders?.loaded || pageMeta329.orders?.hasMore ? " — orders not fully loaded" : ""}`}</span></div>; })()}
              <div className="adm308-kpi"><b>{liabShow362 && liabShow362.disputedCents !== null ? money308(liabShow362.disputedCents) : "—"}</b>{" "}
                <span>Disputed (at stake, not in Σ owed) / Disputed (মোট দায়ে নেই)</span></div>
            </div>
            {(() => { const rc402r14 = reconCheck402r14({
                liabilityOwed: liab334?.liability?.totalOwedCents ?? null,
                moneyOwed: money345?.owedTotal ?? null,
                liabilityCoverage: liab334?.coverageCents ?? null,
                moneyCoverage: money345?.coverage ?? null,
                payoutPaid: liab334?.payoutPaidCents402r14 ?? money345?.payoutPaid ?? null,
                ordersPaid: liab334?.ordersPaidCents402r14 ?? money345?.ordersPaid ?? null,
                capExposure: capExposure402 });
              return <>
                {(rc402r14.owedDiff || rc402r14.coverageDiff) ? <p className="adm324-warn" role="alert">
                  ⚠️ Reconciliation: boards disagree — Σ owed diff {rc402r14.owedDiff !== null ? money308(rc402r14.owedDiff) : "—"} · coverage diff {rc402r14.coverageDiff !== null ? money308(rc402r14.coverageDiff) : "—"} — refresh before money decisions. / হিসাব মিলছে না — টাকার সিদ্ধান্তের আগে refresh করুন।</p> : null}
                {rc402r14.paidDrift ? <p className="adm324-warn" role="alert">
                  ⚠️ Reconciliation: payout paid − orders paid = {money308(rc402r14.paidDrift)} — paid drift, inspect before paying. / Paid হিসাব মিলছে না — পেমেন্টের আগে দেখুন।</p> : null}
                {rc402r14.coverageAfterCap !== null && <p className={rc402r14.coverageAfterCap < 0 ? "adm324-warn" : "adm308-muted"} role={rc402r14.coverageAfterCap < 0 ? "alert" : undefined}>
                  {`Coverage after committed cap exposure: ${money308(rc402r14.coverageAfterCap)}${rc402r14.coverageAfterCap < 0 ? " ⚠️ cap exposure exceeds coverage / cap exposure coverage-এর বেশি" : ""}`}</p>}
              </>; })()}
            {!!liabShow362?.overReservedCents && <p className="adm324-warn" role="alert">
              ⚠️ Reserved exceeds available gross by {money308(liabShow362.overReservedCents)} — payout requests claim more than approved orders prove. Investigate before paying.
              / Reserved, available-এর চেয়ে {money308(liabShow362.overReservedCents)} বেশি — পেমেন্টের আগে খতিয়ে দেখুন।</p>}
            {(liab334 === null || liab334.liability === null
              || liab334.fundedRecordedCents === null
              || liab334.liveBudgetCents === null
              || liab334.coverageCents === null
              || liab334.fundedRecords === null) &&
              <p className="adm308-muted">
              {liab334 === null ? (loaded && refreshing390 === 0 // i402r9 fetch rejected: error, not Loading forever
                  ? "⚠️ Liability could not load — “—” = unknown, not $0. / হিসাব লোড হয়নি — “—” মানে অজানা, $0 নয়।"
                  : "Loading… / লোড হচ্ছে…")
                : liab334.liability === null ? (liabFallback362 ? `Loaded queue হিসাব / Loaded-queue figures (aggregate unavailable) · loaded ${orders.length} orders${pageMeta329.orders?.total != null ? `/${pageMeta329.orders.total}` : ""} · ${payouts.length} payouts${pageMeta329.payouts?.total != null ? `/${pageMeta329.payouts.total}` : ""}${liabFallbackPartial390 ? " · ⚠️ PARTIAL — queues not fully loaded, figures may understate / আংশিক, হিসাব কম হতে পারে" : ""}` : "⚠️ Liability could not load — “—” = unknown, not $0. / হিসাব লোড হয়নি — “—” মানে অজানা, $0 নয়।")
                : "⚠️ Some liability figures could not load — “—” = unknown, not $0. / কিছু হিসাব লোড হয়নি — “—” মানে অজানা।"}
              {((liab334 === null && loaded) || (liab334 !== null // i402r9 retry
                  && liab334.liability === null && !liabFallback362)) &&
                <button type="button" className="btn btn-ghost"
                  style={{ marginLeft: 8, minHeight: 44 }}
                  disabled={!!busy || refreshing390 > 0}
                  onClick={() => refresh()}>↻ Retry / আবার</button>}
              </p>}
          </div>
          {stale355.length > 0 && <p className="adm324-warn" role="alert">⚠️ Stale / পুরনো হিসাব: {stale355.join(", ")} — partial refresh: previous figures kept where shown, may be old; “—” = unknown, not $0. / আংশিক refresh: আগের হিসাব রাখা, পুরনো হতে পারে; “—” মানে অজানা।</p>}
          <p className="adm308-muted">Recorded-cents figures — legacy amount-only records (no cents field) are excluded until backfilled. / Recorded-cents হিসাব — cents field ছাড়া পুরনো record বাদ।</p>
          <details className="panel" data-print383="1"><summary style={{ fontWeight: 800, cursor: "pointer", minHeight: 48 }}>
            🧮 All amounts / সব হিসাব{money345?.owedTotal != null ? ` · Σ owed ${money308(money345.owedTotal)}` : ""}</summary>
            {stale355.length > 0 && <p className="adm324-warn" role="alert">⚠️ Stale / পুরনো হিসাব: {stale355.join(", ")} — partial refresh: previous figures kept where shown, may be old; “—” = unknown, not $0. / আংশিক refresh: আগের হিসাব রাখা, পুরনো হতে পারে; “—” মানে অজানা।</p>}
            {([["Campaigns + brand money", [["Budget (all)", "budgetAll", 1], ["Budget live", "budgetLive", 1],
                ["Budget paused", "budgetPaused", 1], ["Budget draft", "budgetDraft", 1], ["Budget closed/completed/cancelled", "budgetClosed", 1],
                ["Brand money received", "funded", 1], ["Σ Owed total", "owedTotal", 1],
                ["Coverage / shortfall vs Σ owed", "coverage", 1]]],
              ["Orders", [["Orders amount", "ordersAmount", 1], ["Orders paid", "ordersPaid", 1],
                ["Orders amount − paid (all statuses)", "ordersRemaining", 1],
                ["Orders other-status amount", "ordersOtherAmount384", 1],
                ["Available gross (incl. reserved)", "available", 1],
                ["Available unrequested", "availableUnrequested", 1],
                ["Pending (approved)", "pendingApproved", 1],
                ["Reserved (pending + unknown payout)", "reserved", 1], // i385
                ["Disputed (at stake, not in Σ owed)", "disputed375", 1],
                ["Counted views (all)", "ordersViews", 0]]],
              ["Payouts", [["Payout gross (all)", "payoutGross", 1], ["Payout paid", "payoutPaid", 1],
                ["Payout remaining (pending)", "payoutRemaining", 1], ["Failed payout gross", "payoutFailedGross", 1],
                ["Failed: already sent", "payoutFailedPaid", 1],
                ["Failed: returned to balance", "payoutFailedReturned", 1],
                ["Paid-status gross", "payoutPaidGross384", 1],
                ["Unknown-status gross", "payoutUnknownGross384", 1],
                ["Unknown-status remaining", "payoutUnknownRemaining384", 1]]],
              ["By method", [["bKash pending", "bkashPending", 1], ["Nagad pending", "nagadPending", 1],
                ["Binance pending", "binancePending", 1], ["bKash paid", "bkashPaid", 1],
                ["Nagad paid", "nagadPaid", 1], ["Binance paid", "binancePaid", 1],
                ["bKash gross (all)", "bkashGross", 1],
                ["Nagad gross (all)", "nagadGross", 1], ["Binance gross (all)", "binanceGross", 1],
                ["Other method pending", "otherMethodPending384", 1],
                ["Other method paid", "otherMethodPaid384", 1],
                ["Other method gross", "otherMethodGross384", 1]]],
              ["Counts", [["Campaigns", "campsAll", 0], ["Live", "campsLive", 0], ["Draft", "campsDraft", 0],
                ["Paused", "campsPaused", 0], ["Closed/completed/cancelled", "campsClosed", 0], ["Orders", "ordersAll", 0],
                ["Proof waiting", "proofWaiting", 0], ["Disputed orders", "disputedCount375", 0],
                ["Applied", "appliedApps", 0], ["Selected", "selectedApps", 0],
                ["Rejected", "rejectedApps", 0], ["Withdrawn", "withdrawnApps384", 0],
                ["Applications (all)", "appsAll384", 0], ["Paid payouts", "payoutPaidCount", 0],
                ["Failed payouts", "payoutFailed", 0], ["Verified", "verified", 0], ["Public", "publicVisible", 0],
                ["Suspended", "suspended", 0]]],
            ] as [string, [string, string, number][]][]).map(([group, rows]) => (
              <div key={group}><h4 style={{ margin: "14px 0 8px" }}>{group}</h4>
                <div className="adm308-kpis" style={{ marginBottom: 8 }}>
                  {rows.map(([label, key, isMoney]) => (
                    <div className="adm308-kpi" key={key}><b>{!money345 || money345[key] === null || money345[key] === undefined
                      ? "—" : isMoney ? money308(money345[key]!) : money345[key]!.toLocaleString("en-US")}</b>{" "}<span>{label}</span></div>))}
                </div></div>))}
          </details>
          {/* i385 legacy cents backfill: dry-run report first (no
              writes), explicit confirm with every amount, apply
              re-plans per doc; ambiguous money is reported only. */}
          <div className="panel"><h3>🧮 Legacy cents backfill / পুরনো cents হিসাব</h3>
            <div className="adm308-acts">
              <button className="btn btn-ghost" disabled={!!busy || offline329} onClick={async () => {
                if (busyRef309.current) return;
                busyRef309.current = true; setBusy("backfill.dry385");
                try { setBackfill385(await dryRunLegacyBackfill385()); }
                catch (e385) { setResult362({ ok: false,
                  text: "Failed: " + errText309(e385) }); }
                finally { busyRef309.current = false; setBusy(""); }
              }}>🔎 Dry-run / আগে হিসাব দেখুন</button>
              <button className="btn btn-lime"
                disabled={!!busy || offline329 || !backfill385?.writes.length}
                onClick={async () => {
                  if (busyRef309.current || !backfill385) return;
                  const fields385 = Object.entries(backfill385.fieldCounts)
                    .map(([k, v]) => `${k} ×${v.n} = ${money308(v.cents)}`).join("\n");
                  if (!await confirm309(`Apply backfill to ${backfill385.writes.length} doc(s)?\n${fields385}\nUnknown allocation ${backfill385.unknownAlloc385.n} (${money308(backfill385.unknownAlloc385.cents)}) NOT written · BDT unknown ${backfill385.bdtUnknown385.n} (${money308(backfill385.bdtUnknown385.usdCents)}) NOT guessed.\n/ Backfill apply করবেন?`)) return;
                  busyRef309.current = true; setBusy("backfill.apply385");
                  try {
                    const r385 = await applyLegacyBackfill385(backfill385.writes);
                    const audit385 = await logAudit(user?.uid || "admin",
                      user?.name || "Admin", "backfill.legacy-cents385",
                      "campaigns+orders+payoutRequests",
                      `applied ${r385.applied} skipped-changed ${r385.skippedChanged} failed ${r385.failed} remaining ${r385.remaining} writes ${backfill385.writes.length} `
                      + Object.entries(backfill385.fieldCounts)
                        .map(([k, v]) => `${k}x${v.n}=${v.cents}c`).join(" "));
                    setBackfill385(null); // stale plan never re-applied
                    setResult362({ ok: r385.failed === 0,
                      text: `Backfill: applied ${r385.applied} · skipped-changed ${r385.skippedChanged} · failed ${r385.failed}${r385.firstError ? " (" + r385.firstError + ")" : ""} · remaining ${r385.remaining} — dry-run again to verify. / আবার dry-run করে যাচাই করুন।`
                        + (audit385.remoteOk362 === false
                          ? " · ⚠️ audit remote save failed (local copy kept)" : "") });
                    refresh();
                  } catch (e385) { setResult362({ ok: false,
                    text: "Failed: " + errText309(e385) }); }
                  finally { busyRef309.current = false; setBusy(""); }
                }}>✔ Apply{backfill385 ? ` (${backfill385.writes.length})` : ""} / Apply করুন</button>
            </div>
            {backfill385 && <div className="adm308-muted" style={{ lineHeight: 1.8 }}>
              Scanned: {Object.entries(backfill385.scanned)
                .map(([k, v]) => `${k} ${v}`).join(" · ")}
              {backfill385.truncated385.length > 0 &&
                <> · ⚠️ truncated: {backfill385.truncated385.join(", ")}</>}
              <br />Writes: {backfill385.writes.length} doc(s)
              {Object.entries(backfill385.fieldCounts).map(([k, v]) =>
                <span key={k}> · {k} ×{v.n} = <b>{money308(v.cents)}</b></span>)}
              <br />Unknown allocation: {backfill385.unknownAlloc385.n} ({money308(backfill385.unknownAlloc385.cents)}) · Unknown status: {backfill385.unknownStatus385.n} ({money308(backfill385.unknownStatus385.cents)}) · Corrupt: {backfill385.corrupt385} · Mismatch: {backfill385.mismatch385} · Sub-cent rounded: {backfill385.subCent385} · $0 skipped: {backfill385.zeroSkip385}
              <br />BDT receipts recorded: <b>{bdtEcho322(backfill385.bdtKnownPaisa385)}</b> · BDT unknown: {backfill385.bdtUnknown385.n} payout(s), {money308(backfill385.bdtUnknown385.usdCents)} USD
              <br />Funding report-only: {backfill385.fundingReport385.n} ({money308(backfill385.fundingReport385.cents)})
            </div>}
          </div>
          <div className="adm308-acts">
            <button className="btn btn-purple" disabled={!!busy} onClick={async () => { if (!(await discardForm309())) return; newCampKey311(); fundNonceRef398.current = ""; setShowForm(true); setEditId(null); setCloneFrom388(""); setForm(emptyForm308()); syncCampRaw383(emptyForm308()); formSnapRef376.current=JSON.stringify(emptyForm308()); fundInitialRef334.current=JSON.stringify(emptyForm308().fundedRecord334); fundKnownRef334.current=true; goTab329("campaigns"); }}>＋ New Campaign</button>
            <button className="btn btn-ghost" disabled={!!busy || refreshing390 > 0} onClick={() => refresh()}>{refreshing390 > 0 ? "↻ Refreshing… / রিফ্রেশ হচ্ছে…" : "↻ Refresh data"}</button>
          </div>
        </>}

        {tab === "campaigns" && <>
          <div className="panel"><h3>Campaign moderation</h3>
            {pageMeta329.applications?.hasMore && <p className="adm308-muted">⚠️ Applied counts: loaded applications only.</p>}
            <div className="adm308-acts">
              <button className="btn btn-purple" disabled={!!busy} onClick={async () => { if (showForm && !(await discardForm309())) return; if (!showForm) { newCampKey311(); fundNonceRef398.current = ""; } setShowForm(!showForm); setEditId(null); setCloneFrom388(""); setForm(emptyForm308()); syncCampRaw383(emptyForm308()); formSnapRef376.current=JSON.stringify(emptyForm308()); fundInitialRef334.current=JSON.stringify(emptyForm308().fundedRecord334); fundKnownRef334.current=true; }}>
                {showForm ? "Close form" : "＋ New Campaign"}</button>
            </div>
            {showForm && <fieldset disabled={!!busy} style={{ marginTop: 16, border: 0, padding: 0, minWidth: 0 }}>
              <h4>{editId ? "Edit campaign" : cloneFrom388 ? `Clone of "${cloneFrom388}" — draft · funded ${money308(0)} · selected 0` : "New campaign"}</h4>
              {["passed", "invalid"].includes(deadlineState387(form.deadlineDate, todayDhaka314())) &&
                <p className="adm324-warn" role="alert">⛔ Deadline {form.deadlineDate} is {deadlineState387(form.deadlineDate, todayDhaka314())} — this campaign cannot go live until a future deadline is picked. / Deadline ঠিক করুন।</p>}
              {editId && <p className="adm308-muted">⚠️ Changing title/brief/rate creates a new brief version — already-selected promoters keep their agreed order terms.</p>}
              <div className="adm308-form">
                <label>Title ({form.title.trim().length}/{CAMPAIGN_TEXT_MAX383.title})<input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Logo promotion for…" /></label>
                <label>Brand ({form.brand.trim().length}/{CAMPAIGN_TEXT_MAX383.brand})<input className="input" value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} placeholder="Brand name" /></label>
                <label>Category<select className="input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                  {categories.map((c) => <option key={c.name} value={c.name}>{c.icon} {c.name}</option>)}</select></label>
                <label>Platform ({form.platform.length}/{CAMPAIGN_TEXT_MAX383.platform})<input className="input" value={form.platform} onChange={(e) => setForm({ ...form, platform: e.target.value })} /></label>
                <label>Budget (USD)<input className="input" type="number" inputMode="decimal" min="0" step="0.01" value={campRaw383.budget} onChange={(e) => { setCampRaw383({ ...campRaw383, budget: e.target.value }); setForm({ ...form, budget: Number(e.target.value) }); }} /></label>
                <label>Promoter slots<input className="input" type="number" inputMode="numeric" min="1" step="1" value={campRaw383.slots} onChange={(e) => { setCampRaw383({ ...campRaw383, slots: e.target.value }); setForm({ ...form, creatorsNeeded: Number(e.target.value) }); }} /></label>
                <label>Rate per 1M counted views (USD)<input className="input" type="number" inputMode="decimal" min="0" step="0.01" value={campRaw383.rate} onChange={(e) => { setCampRaw383({ ...campRaw383, rate: e.target.value }); setForm({ ...form, ratePerMillion: Number(e.target.value) }); }} /></label>
                <label>Deadline<input className="input" type="date" value={form.deadlineDate} onChange={(e) => setForm({ ...form, deadlineDate: e.target.value })} /></label>
                <label>Status<select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  {/* i360 only legal transitions offered (store re-checks) */}
                  {[...new Set([form.status, ...(editId
                    ? ({ draft: ["live", "paused", "closed", "cancelled"], live: ["paused", "closed", "completed", "cancelled"],
                        paused: ["live", "closed", "completed", "cancelled"], closed: ["draft"],
                        completed: [], cancelled: ["draft"] } as Record<string, string[]>)[camps.find((c) => c.id === editId)?.status || "draft"] || []
                    : ["draft", "live", "paused"])])].map((s) => <option key={s} value={s}>{s}</option>)}</select></label>
                {/* i376 no funded label: only the brand money record below derives funded */}
                {/* i334 brand money record: admin-only, derives the real chip */}
                <div className="adm308-wide adm324-cell">
                  <b>🏦 Brand money record / ব্র্যান্ডের টাকার রেকর্ড</b>
                  {!fundKnownRef334.current && <p className="adm324-warn" role="alert">
                    ⚠️ Existing record could not load — leaving these fields empty will NOT erase it.
                    / আগের রেকর্ড লোড হয়নি — খালি রাখলে মুছবে না।</p>}
                  {editId && (camps.find((x) => x.id === editId)?.funding334?.instalments377 || []).length > 0 && (() => {
                    const f377 = camps.find((x) => x.id === editId)!.funding334!;
                    const budget377 = Math.round((form.budget || 0) * 100);
                    return <div className="adm308-muted" style={{ margin: "8px 0" }}>
                      {f377.instalments377!.map((x, i) => <div key={i}>
                        #{i + 1} {money308(x.amountCents)} · {x.receivedDate} · {x.method}
                        {x.reference ? ` · Ref ${x.reference}` : ""}</div>)}
                      <b>Total received {money308(f377.amountCents)} · Budget {money308(budget377)}
                        {" "}· Remaining {money308(budget377 - f377.amountCents)}
                        {f377.amountCents > budget377 ? ` · Over budget ${money308(f377.amountCents - budget377)}` : ""}</b>
                    </div>; })()}
                  <div className="adm308-form">
                    <label>Add instalment (USD) / নতুন instalment যোগ (USD)
                      <input className="input" type="number" inputMode="decimal" min="0" step="0.01"
                        value={form.fundedRecord334?.amountUsd || ""} placeholder="Blank = no change / খালি = পরিবর্তন নেই"
                        onChange={(e) => setForm({ ...form, fundedRecord334: { ...(form.fundedRecord334!), amountUsd: e.target.value } })} />
                      {editId && <span className="adm308-muted">Recorded total {money308(camps.find((x) => x.id === editId)?.funding334?.amountCents || 0)}
                        {(camps.find((x) => x.id === editId)?.funding334?.amountCents || 0) < 0
                          ? " ⛔ negative sum — Correct total only / ঋণাত্মক — শুধু Correct total" : ""}
                        {(form.fundedRecord334?.amountUsd || "").trim() !== "" && Number.isFinite(Number(form.fundedRecord334?.amountUsd))
                          ? ` + ${money308(Math.round(Number(form.fundedRecord334!.amountUsd) * 100))} = ${money308((camps.find((x) => x.id === editId)?.funding334?.amountCents || 0) + Math.round(Number(form.fundedRecord334!.amountUsd) * 100))}` : ""}</span>}</label>
                    <label>Correct total to (USD) / মোট সংশোধন (USD)
                      <input className="input" type="number" inputMode="decimal" min="0" step="0.01"
                        value={form.fundedRecord334?.correctionUsd || ""} placeholder="Blank = no correction / খালি = সংশোধন নয়"
                        onChange={(e) => setForm({ ...form, fundedRecord334: { ...(form.fundedRecord334!), correctionUsd: e.target.value } })} /></label>
                    <label>Received date / পাওয়ার তারিখ
                      <input className="input" type="date" value={form.fundedRecord334?.receivedDate || ""}
                        onChange={(e) => setForm({ ...form, fundedRecord334: { ...(form.fundedRecord334!), receivedDate: e.target.value } })} /></label>
                    <label>Method / মাধ্যম
                      <input className="input" value={form.fundedRecord334?.method || ""}
                        placeholder="Bank / Binance / bKash / cash"
                        onChange={(e) => setForm({ ...form, fundedRecord334: { ...(form.fundedRecord334!), method: e.target.value } })} /></label>
                    <label>Reference / রেফারেন্স
                      <input className="input" value={form.fundedRecord334?.reference || ""}
                        placeholder="TrxID / invoice / note"
                        onChange={(e) => setForm({ ...form, fundedRecord334: { ...(form.fundedRecord334!), reference: e.target.value } })} /></label>
                  </div>
                  <p style={{ margin: "10px 0 0" }}>
                    {(() => { const fr = form.fundedRecord334;
                      const existing378 = editId // i379 raw, negative visible
                        ? camps.find((x) => x.id === editId)?.funding334?.amountCents || 0 : 0;
                      const cents = fr && (fr.correctionUsd || "").trim() !== ""
                          && Number.isFinite(Number(fr.correctionUsd))
                        ? Math.round(Number(fr.correctionUsd) * 100)
                        : existing378 + (fr && fr.amountUsd.trim() !== ""
                            && Number.isFinite(Number(fr.amountUsd))
                          ? Math.round(Number(fr.amountUsd) * 100) : 0); // i378
                      const t = fundedTruth334({ budgetCents: Math.round((form.budget || 0) * 100),
                        fundedFlag: false, // i376 record-only truth in preview too
                        record: cents > 0 ? { amountCents: cents, receivedDate: fr!.receivedDate,
                          method: fr!.method, reference: fr!.reference } : null, recordKnown: true });
                      return <span className={`badge ${t.state === "funded" ? "green" : t.state === "unfunded" ? "red" : "amber"}`}>
                        {t.state === "funded" ? `✔ Funded ${money308(t.recordedCents)}`
                          : t.state === "partial" ? `⏳ Partial ${money308(t.recordedCents)} of ${money308(t.budgetCents)} (${t.pct}%) · short ${money308(t.shortfallCents)}`
                          : t.state === "legacy" ? "⚠️ Funded label only — no money record"
                          : "⛔ Unfunded / Funded নয়"}</span>; })()}
                  </p>
                </div>
                <label className="adm308-wide">Brief / description ({form.desc.trim().length}/{CAMPAIGN_TEXT_MAX383.desc})<textarea className="input" rows={4} value={form.desc}
                  onChange={(e) => setForm({ ...form, desc: e.target.value })}
                  placeholder="Logo placement, duration, what promoters must do…" /></label>
                <label className="adm308-wide">Logo link (public https, no upload) ({(form.assetPack?.logoLink || "").trim().length}/{CAMPAIGN_TEXT_MAX383.logoLink})<input className="input" inputMode="url" value={form.assetPack?.logoLink || ""}
                  onChange={(e) => setForm({ ...form, assetPack: { ...(form.assetPack!), logoLink: e.target.value } })} placeholder="https://…" /></label>
                <label>Brand colour<input className="input" value={form.assetPack?.colour || ""} placeholder="#6d28d9"
                  onChange={(e) => setForm({ ...form, assetPack: { ...(form.assetPack!), colour: e.target.value } })} /></label>
                <label>Tagline ({(form.assetPack?.tagline || "").trim().length}/{CAMPAIGN_TEXT_MAX383.tagline})<input className="input" value={form.assetPack?.tagline || ""}
                  onChange={(e) => setForm({ ...form, assetPack: { ...(form.assetPack!), tagline: e.target.value } })} /></label>
                <label className="adm308-wide">Don&apos;ts ({(form.assetPack?.donts || "").trim().length}/{CAMPAIGN_TEXT_MAX383.donts})<input className="input" value={form.assetPack?.donts || ""}
                  onChange={(e) => setForm({ ...form, assetPack: { ...(form.assetPack!), donts: e.target.value } })} placeholder="Never cover the logo, no competitor logos…" /></label>
              </div>
              <div className="adm308-card adm371-preview">
                <b>{money308(Math.round((form.budget || 0) * 100))}</b> · {form.creatorsNeeded || 0} slots · cap {form.creatorsNeeded ? money308(Math.floor(Math.round((form.budget || 0) * 100) / form.creatorsNeeded)) : "—"} · {money308(Math.round((form.ratePerMillion || 0) * 100))}/1M · {form.deadlineDate || "—"}
                <div className="adm308-acts"><button type="button" className="btn btn-ghost" aria-pressed={preview342} onClick={() => setPreview342(!preview342)}>Preview / প্রিভিউ</button></div>
                {preview342 && <div style={{ marginTop: 8 }}><b>{form.title || "—"}</b> · {form.brand || "—"}<br /><span className="adm308-muted">{form.category} · {form.platform} · {form.deadlineDate || "—"}</span><p style={{ lineHeight: 1.6 }}>{form.desc || "—"}</p>{form.assetPack?.logoLink?.trim() && <><a href={safeHref309(form.assetPack.logoLink.trim())} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>Logo: {form.assetPack.logoLink.trim()} ↗</a><LinkHost392 url={form.assetPack.logoLink.trim()} /></>}</div>}
              </div>
              <h4 style={{ marginTop: 16 }}>Usage rights</h4>
              <div className="adm308-form adm371-campform">
                {RIGHT_ROWS.map((r) => (
                  <label key={r.key}>{r.label}<select className="input" value={form.rights?.[r.key] || "optional"}
                    onChange={(e) => setForm({ ...form, rights: { ...(form.rights as RightsMap), [r.key]: e.target.value as RightsMap[typeof r.key] } })}>
                    <option value="included">Included</option><option value="optional">Optional</option><option value="unavailable">Unavailable</option>
                  </select></label>
                ))}
              </div>
              <div className="adm308-sticky">
                <button className="btn btn-purple" disabled={!!busy} onClick={saveCampaign}>
                  {editId ? "💾 Save campaign" : "💾 Create campaign"}</button>
              </div>
            </fieldset>}
          </div>
          {camps.length > 0 && <p className="adm308-muted" role="status">
            🏦 Brand money recorded on loaded campaigns: {money308(camps.reduce((s, c) => s + (c.funding334?.amountCents || 0), 0))}
            {pageMeta329.campaigns?.hasMore
              ? ` — loaded ${camps.length} of ${pageMeta329.campaigns.total ?? "?"} campaigns only (truncated, Load more for the rest) / শুধু লোড করা campaign-এর হিসাব`
              : " — all campaigns loaded / সব campaign লোড হয়েছে"}
            {camps.some((c) => c.fundingKnown334 === false)
              ? " · ⚠️ some funding records could not load, sum may be incomplete" : ""}
          </p>}
          {camps.filter(match).map((c) => (
            <div className={`adm308-card ${item329 === c.id ? "adm329-hit" : ""}`} id={`adm329-camp-${c.id}`} key={c.id}>
              <b>{c.title}</b> <SB329 status={c.status} /> <FundedChip334 c={c} />
              {c.deadlineDate && (() => { const days369 = Math.round(
                  (Date.parse(c.deadlineDate) - Date.parse(todayDhaka314())) / 86400e3);
                return days369 < 0
                  ? <span className="badge red">⛔ Deadline passed {c.deadlineDate} ({-days369}d ago) / মেয়াদ শেষ</span>
                  : days369 === 0
                  ? <span className="badge amber">⚠️ Deadline today {c.deadlineDate} / আজই মেয়াদ শেষ</span>
                  : days369 <= 3
                  ? <span className="badge amber">⚠️ Deadline in {days369}d · {c.deadlineDate} / মেয়াদ কাছাকাছি</span>
                  : <span className="badge">Deadline {c.deadlineDate} ({days369}d left)</span>; })()}
              {c.assetPack?.logoLink && <div className="adm338-thumbs">
                <Thumb338 label="Brand logo / লোগো" href={c.assetPack.logoLink}
                  src={imgTry402r19(c.assetPack.logoLink) ? c.assetPack.logoLink : ""} />
                <div><a href={safeHref309(c.assetPack.logoLink)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>Logo: {c.assetPack.logoLink} ↗</a><LinkHost392 url={c.assetPack.logoLink} /></div>{/* i402r52 logo value was label-only without thumbnail */}
              </div>}
              <div className="adm308-muted">{c.brand} · {c.category} · {c.platform}<br />
                Budget {money308(c.budgetCents ?? Math.round(c.budget * 100))} · Rate {c.ratePerMillion ? money308(Math.round(c.ratePerMillion * 100)) : "—"}/1M views<br />
                {c.funding334 && (c.funding334.instalments377 || []).length > 0
                  ? <>🏦 Total received {money308(c.funding334.amountCents)}
                      {" "}· Remaining vs budget {money308((c.budgetCents ?? Math.round(c.budget * 100)) - c.funding334.amountCents)}
                      {c.funding334.amountCents > (c.budgetCents ?? Math.round(c.budget * 100))
                        ? ` · Over budget ${money308(c.funding334.amountCents - (c.budgetCents ?? Math.round(c.budget * 100)))}` : ""}
                      <br />
                      {c.funding334.instalments377!.map((x, i) => <span key={i}>
                        #{i + 1} {money308(x.amountCents)} · {x.receivedDate} · {x.method}
                        {x.reference ? ` · Ref ${x.reference}` : ""}<br /></span>)}</>
                  : c.funding334 && c.funding334.amountCents > 0
                    ? <>🏦 Received {money308(c.funding334.amountCents)} · {c.funding334.receivedDate} · {c.funding334.method}
                        {c.funding334.reference ? ` · Ref ${c.funding334.reference}` : ""}<br /></>
                    : c.fundingKnown334 === false
                      ? <>🏦 Funding record unknown<br /></>
                      : <>🏦 No brand money record yet / এখনো টাকার রেকর্ড নেই<br /></>}
                Slots {c.selected || 0}/{c.creatorsNeeded || 0} selected · {appliedLabel402(c.id)} applied<br />
                Cap / promoter {c.creatorsNeeded ? money308(Math.floor((c.budgetCents ?? Math.round(c.budget * 100)) / c.creatorsNeeded)) : "—"}
                {" "}· Cap exposure (selected × cap) {c.creatorsNeeded ? money308(Math.floor((c.budgetCents ?? Math.round(c.budget * 100)) / c.creatorsNeeded) * (c.selected || 0)) : "—"}
                {" "}· Budget − cap exposure {money308((c.budgetCents ?? Math.round(c.budget * 100)) - (c.creatorsNeeded ? Math.floor((c.budgetCents ?? Math.round(c.budget * 100)) / c.creatorsNeeded) * (c.selected || 0) : 0))}
                {" "}· Unallocatable remainder {c.creatorsNeeded ? money308((c.budgetCents ?? Math.round(c.budget * 100)) - Math.floor((c.budgetCents ?? Math.round(c.budget * 100)) / c.creatorsNeeded) * c.creatorsNeeded) : "—"}
                <br />
                {(() => { const co356 = orders.filter((o) => o.campaignId === c.id);
                  const amt356 = co356.reduce((x, o) => x + centsOf250(o), 0);
                  const paid356 = co356.reduce((x, o) => x + (o.paidCents311 || 0), 0);
                  return <>Orders {co356.length} · Order amount {money308(amt356)} · Paid {money308(paid356)} · Remaining {money308(amt356 - paid356)}{amt356 - paid356 < 0 ? " ⚠️ OVERPAID" : ""}{pageMeta329.orders?.hasMore ? " (loaded orders only)" : ""}</>; })()}
                {c.deadlineDate ? ` · Deadline ${c.deadlineDate}` : ""}
                {c.status === "live" && deadlineState387(c.deadlineDate, todayDhaka314()) !== "open"
                  && deadlineState387(c.deadlineDate, todayDhaka314()) !== "today"
                  && deadlineState387(c.deadlineDate, todayDhaka314()) !== "none" && (() => {
                  // i387 amounts at risk on an expired-but-live campaign:
                  // waiting applications can never be selected, and
                  // selected-not-submitted orders hold cap exposure.
                  const co387 = orders.filter((o) => o.campaignId === c.id);
                  const notSub387 = co387.filter((o) =>
                    ["selected", "working", "in progress", "open", "active"]
                      .includes(o.status.trim().toLowerCase()));
                  const cap387 = c.creatorsNeeded
                    ? Math.floor((c.budgetCents ?? Math.round(c.budget * 100)) / c.creatorsNeeded) : 0;
                  return <><br /><span className="badge red">⛔ {deadlineState387(c.deadlineDate, todayDhaka314()) === "invalid" ? "Deadline invalid" : "Deadline passed"} — still live</span>
                    {" "}Waiting applications {appliedLabel402(c.id)} (loaded, cannot select)
                    {" "}· Selected-not-submitted {notSub387.length} (loaded orders)
                    {" "}· Cap at risk {money308(cap387 * notSub387.length)}
                    {pageMeta329.orders?.hasMore ? " (loaded orders only)" : ""}</>; })()}
                </div>
              {c.desc ? <details className="adm308-muted" data-print383="1" style={{ marginTop: 8 }}>
                <summary style={{ cursor: "pointer", fontWeight: 800, minHeight: 48 }}>
                  Brief / বিবরণ ({c.desc.length} chars)</summary>
                <p style={{ lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{c.desc}</p>
              </details> : <div className="adm308-muted">Brief: —</div>}{/* i402r50 brief was Edit/preview-only */}
              {(() => { const pack402r51 = c.assetPack;
                if (!pack402r51 || (!pack402r51.colour
                    && !pack402r51.tagline && !pack402r51.donts))
                  return null;
                return <details className="adm308-muted" data-print383="1" style={{ marginTop: 8 }}>
                  <summary style={{ cursor: "pointer", fontWeight: 800, minHeight: 48 }}>
                    Logo pack / লোগো প্যাক</summary>
                  {pack402r51.colour ? <div>Brand colour: {pack402r51.colour}</div> : null}
                  {pack402r51.tagline ? <div>Tagline: {pack402r51.tagline}</div> : null}
                  {pack402r51.donts ? <div>Don&apos;ts: {pack402r51.donts}</div> : null}
                </details>; })()}{/* i402r51 colour/tagline/donts were Edit-form-only */}
              <div className="adm308-acts">
                <button className="btn btn-ghost" disabled={!!busy} onClick={async () => editCampaign(c)}>✏️ Edit</button>
                <button className="btn btn-ghost" disabled={!!busy} onClick={async () => editCampaign(c, true)}>📄 Clone</button>
                {["draft", "paused"].includes(c.status) && <button className="btn btn-lime" disabled={!!busy || offline329}
                  onClick={async () => { const bc376 = c.budgetCents ?? Math.round((c.budget || 0) * 100);
                    if (await confirm309(`Go live with "${c.title}"?\nBudget ${money308(bc376)} · ${c.creatorsNeeded || 0} slots · cap/promoter ${c.creatorsNeeded ? money308(Math.floor(bc376 / c.creatorsNeeded)) : "—"} · rate ${money308(Math.round((c.ratePerMillion || 0) * 100))}/1M · brand money recorded ${c.funding334 ? money308(c.funding334.amountCents) : c.fundingKnown334 === false ? "unknown" : money308(0)}${c.deadlineDate ? ` · deadline ${c.deadlineDate}` : ""}\nPromoters will see it and can apply. / লাইভ করবেন?`)) act("campaign.live", c.id, () => setCampaignStatus(c.id, "live")); }}>✔ Go live</button>}
                {c.status === "live" && <button className="btn btn-ghost" disabled={!!busy || offline329}
                  onClick={async () => { const bc376 = c.budgetCents ?? Math.round((c.budget || 0) * 100);
                    const co386 = orders.filter((o) => o.campaignId === c.id);
                    const rem386 = co386.reduce((x, o) => x + centsOf250(o) - (o.paidCents311 || 0), 0);
                    const wait402r34 = await fetchCampaignWaitingCount402r34(c.id); // i402r34 exact server count, unknown never 0
                    const waitLine402r34 = wait402r34 === null
                      ? "waiting applications unknown (exact count unavailable — not 0) / waiting-এর সঠিক হিসাব পাওয়া যায়নি"
                      : `waiting applications ${wait402r34} exact (server count)`;
                    if (await confirm309(`Pause "${c.title}"?\nBudget ${money308(bc376)} · selected ${c.selected || 0}/${c.creatorsNeeded || 0} · applied ${appliedCount.get(c.id) || 0} (loaded) · ${waitLine402r34} · brand money recorded ${c.funding334 ? money308(c.funding334.amountCents) : c.fundingKnown334 === false ? "unknown" : money308(0)}\nLoaded orders ${co386.length} · remaining ${money308(rem386)}${pageMeta329.orders?.hasMore ? " (loaded orders only)" : ""}. Unpaid orders stay payable; new applications stop. Waiting applications are NOT auto-rejected or notified. / Pause করবেন? waiting application auto-reject/notify হবে না।`)) act("campaign.paused", c.id, () => setCampaignStatus(c.id, "paused")); }}>⏸ Pause</button>}
                {["draft", "live", "paused"].includes(c.status) && <button className="btn adm329-danger" disabled={!!busy || offline329}
                  onClick={async () => { const bc376 = c.budgetCents ?? Math.round((c.budget || 0) * 100);
                    const co386 = orders.filter((o) => o.campaignId === c.id);
                    const rem386 = co386.reduce((x, o) => x + centsOf250(o) - (o.paidCents311 || 0), 0);
                    const wait402r34 = await fetchCampaignWaitingCount402r34(c.id); // i402r34 exact server count, unknown never 0
                    const waitLine402r34 = wait402r34 === null
                      ? "waiting applications unknown (exact count unavailable — not 0) / waiting-এর সঠিক হিসাব পাওয়া যায়নি"
                      : `waiting applications ${wait402r34} exact (server count)`;
                    if (await confirm309(`Close "${c.title}"?\nBudget ${money308(bc376)} · selected ${c.selected || 0}/${c.creatorsNeeded || 0} · applied ${appliedCount.get(c.id) || 0} (loaded) · ${waitLine402r34} · brand money recorded ${c.funding334 ? money308(c.funding334.amountCents) : c.fundingKnown334 === false ? "unknown" : money308(0)}\nLoaded orders ${co386.length} · remaining ${money308(rem386)}${pageMeta329.orders?.hasMore ? " (loaded orders only)" : ""}. Unpaid orders stay payable; applied promoters can no longer be selected unless reopened as draft and gone live again. Waiting applications are NOT auto-rejected or notified. / Close করবেন? waiting application auto-reject/notify হবে না।`)) act("campaign.closed", c.id, () => setCampaignStatus(c.id, "closed")); }}>🗄 Close</button>}
                {["closed", "cancelled"].includes(c.status) && <button className="btn btn-ghost" disabled={!!busy || offline329}
                  onClick={async () => { const bc402r19 = c.budgetCents ?? Math.round((c.budget || 0) * 100); if (await confirm309(`Reopen "${c.title}" as draft? It stays hidden until you go live again.\nBudget ${money308(bc402r19)} · cap/promoter ${c.creatorsNeeded ? money308(Math.floor(bc402r19 / c.creatorsNeeded)) : "—"} · rate ${money308(Math.round((c.ratePerMillion || 0) * 100))}/1M · selected ${c.selected || 0}/${c.creatorsNeeded || 0} · brand money recorded ${c.funding334 ? money308(c.funding334.amountCents) : c.fundingKnown334 === false ? "unknown" : money308(0)}\n/ Draft হিসেবে আবার খুলবেন?`)) act("campaign.draft", c.id, () => setCampaignStatus(c.id, "draft")); }}>↩ Reopen as draft</button>}
                {!["draft", "live", "paused", "closed", "completed", "cancelled"].includes(c.status) && <button className="btn btn-ghost" disabled={!!busy || offline329}
                  onClick={async () => { if (await confirm309(`Unknown status "${c.status}" on "${c.title}" — move to draft? Budget ${money308(c.budgetCents ?? Math.round((c.budget || 0) * 100))} · selected ${c.selected || 0}/${c.creatorsNeeded || 0}. It stays hidden until you go live again. / অজানা status — draft-এ নেবেন?`)) act("campaign.draft", c.id, () => setCampaignStatus(c.id, "draft")); }}>↩ Move to draft (unknown status)</button>}
              </div>
            </div>
          ))}
          <Skeleton329 name="campaigns" /><QueueFooter329 name="campaigns" count={camps.length} />
          {tabReady329 && q.trim() && camps.length > 0 && !camps.filter(match).length && <p className="adm308-muted">No campaigns match “{q}”.</p>}
          {tabReady329 && pageMeta329.campaigns?.loaded && !camps.length && <p className="adm308-muted">No campaigns yet.</p>}
        </>}

        {tab === "applications" && <div className="panel"><h3>Applications</h3>
          {/* i339 (1.2) safe bulk: shortlist ONLY — select/reject stay one-by-one */}
          {(() => { const eligible339 = oldestFirst339(apps.filter(match).filter((a) => // i360 visible-only: search-hidden rows never bulk-selected
              a.status === "applied" && !a.shortlisted308
              && !users.find((x) => x.uid === a.creatorUid)?.suspended));
            const chosen339 = eligible339.filter((a) => (sel339.applications || []).includes(a.id));
            return eligible339.length > 0 && <div className="adm339-bulkbar" data-bulkbar384="applications">
              <b>⭐ Bulk shortlist / একসঙ্গে shortlist</b>
              <span className="adm308-muted"> · {chosen339.length}/{eligible339.length} selected / সিলেক্ট করা{(sel339.applications || []).length > chosen339.length ? ` · ⚠️ ${(sel339.applications || []).length - chosen339.length} more selected but hidden by search/filter — not in this action` : ""}{pageMeta329.applications?.hasMore ? ` · ⚠️ loaded ${apps.length} of ${pageMeta329.applications.total ?? "?"} only — Load more below for the rest / শুধু লোড করা` : ""}</span>
              <div className="adm308-acts">
                <button className="btn btn-ghost" data-bulkselect384="1" disabled={!!busy}
                  onClick={async () => setSel339((m) => ({ ...m,
                    applications: eligible339.slice(0, BULK_CAP339).map((a) => a.id) }))}>
                  Select oldest {Math.min(BULK_CAP339, eligible339.length)} / পুরনো {Math.min(BULK_CAP339, eligible339.length)}টি সিলেক্ট</button>
                <button className="btn btn-purple" disabled={!!busy || !chosen339.length || lookupFail371.includes("applications")}
                  onClick={async () => bulkAct339("shortlist", "applications",
                    chosen339.map((a) => { const bc387 = campOf360(a.campaignId);
                      return { id: a.id, // i387 bulk confirm shows cap at stake
                        label: `${users.find((x) => x.uid === a.creatorUid)?.name || a.creatorName || "Promoter"} — ${a.campaignTitle}${bc387?.creatorsNeeded ? ` · cap ${money308(Math.floor((bc387.budgetCents ?? Math.round(bc387.budget * 100)) / bc387.creatorsNeeded))}` : ""}` }; }),
                    (id) => shortlistApplication308(id, true))}>
                  ⭐ Shortlist selected ({chosen339.length}) / সিলেক্ট করা shortlist করুন</button>
                {!!chosen339.length && <button className="btn btn-ghost" disabled={!!busy}
                  onClick={async (e) => { e.currentTarget.closest("[data-bulkbar384]")?.querySelector<HTMLElement>("[data-bulkselect384]")?.focus({ preventScroll: true }); setSel339((m) => ({ ...m, applications: [] })); }}>Clear / বাদ দিন</button>}
              </div></div>; })()}
          {[...oldestFirst339(apps.filter((a) => a.status === "applied")),
            ...oldestFirst339(apps.filter((a) => a.status !== "applied"))]
            .filter(match).map((a) => {
            const u = users.find((x) => x.uid === a.creatorUid);
            const camp311 = campOf360(a.campaignId);
            const briefState311 = !a.briefVersion?.startsWith("bv2-") ? "legacy"
              : camp311 && a.briefVersion !== camp311.briefVersion ? "changed" : "current"; // i311
            const expKey339 = "app:" + a.id;
            const open339 = exp339[expKey339] ?? item329 === a.id; // i339 compact row, deep link opens
            const bulkOk339 = a.status === "applied" && !a.shortlisted308 && !u?.suspended;
            return <div className={`adm308-card ${item329 === a.id ? "adm329-hit" : ""} ${a.status === "applied" ? stripe339("application", a.createdAt) : ""}`} id={`adm329-app-${a.id}`} key={a.id}>
              <div className="adm339-row">
                {bulkOk339 && <input type="checkbox" className="adm339-check"
                  aria-label={`Select ${u?.name || a.creatorName || "promoter"} for bulk shortlist`}
                  checked={(sel339.applications || []).includes(a.id)}
                  onChange={(e) => toggleSel339("applications", a.id, e.target.checked)} />}
                <span className="adm339-row-main">
                  <b>{u?.name || a.creatorName || "Promoter"}</b> <SB329 status={a.status} /><ItemLink329 id={a.id} />
                  {a.status === "applied" && <> <AgeChip339 kind="application" createdAt={a.createdAt} /></>}
                  {u?.suspended && <span className="badge red">⛔ Suspended</span>}
                  <DupBadge402 uid={a.creatorUid} />
                  {(appChanDup402r24.get(a.id) || []).map((f) =>
                    <span key={f} className="badge amber">{f}</span>)}
                  {a.shortlisted308 && <span className="badge blue">⭐ shortlisted</span>}
                  {briefState311 === "changed" && <span className="badge amber"> ⚠️ terms changed since application</span>}
                  {briefState311 === "legacy" && <span className="badge gray"> brief version unknown (legacy)</span>}
                  {camp311 && <> <FundedChip334 c={camp311} /></>}
                  <br /><span className="adm308-muted">{a.campaignTitle}
                    {a.expectedViews ? ` · expected views ${a.expectedViews}` : ""}
                    {a.deliveryDate ? ` · delivery ${a.deliveryDate}` : ""}{/* i402r49 delivery date was searchable, never on card */}
                    {a.createdAt ? ` · applied ${dateDhaka380(a.createdAt)}` : ""}
                    {camp311 ? <><br />Budget {money308(camp311.budgetCents ?? Math.round(camp311.budget * 100))} · Rate {money308(Math.round((camp311.ratePerMillion || 0) * 100))}/1M · Cap {camp311.creatorsNeeded ? money308(Math.floor((camp311.budgetCents ?? Math.round(camp311.budget * 100)) / camp311.creatorsNeeded)) : "—"} · Slots {camp311.selected || 0}/{camp311.creatorsNeeded || 0}{camp311.funding334?.amountCents ? ` · Received ${money308(camp311.funding334.amountCents)}` : ""}</> : null}
                    {(() => { const expViews369 = parseViews338(String(a.expectedViews || "")) || 0;
                      const cap369 = camp311?.creatorsNeeded
                        ? Math.floor((camp311.budgetCents ?? Math.round(camp311.budget * 100)) / camp311.creatorsNeeded) : 0;
                      const raw369 = camp311?.ratePerMillion && expViews369
                        ? Math.round(expViews369 * camp311.ratePerMillion * 100 / 1e6) : null;
                      const capped369 = raw369 !== null && cap369 > 0 ? Math.min(raw369, cap369) : raw369;
                      return <><br />Quote <b>{a.quote > 0 ? money308(Math.round(a.quote * 100)) : "—"}</b>
                        {" "}· Followers <b>{u?.followers || "—"}</b>
                        {" "}· Expected earnings <b>{capped369 !== null ? money308(capped369) : "—"}</b>
                        {raw369 !== null && cap369 > 0 && raw369 > cap369
                          ? <> (uncapped {money308(raw369)}, cap {money308(cap369)})</> : null}
                        {expViews369 ? <> · expected views {expViews369.toLocaleString("en-US")}</> : null}</>; })()}
                  </span>
                </span>
                <button type="button" className="btn btn-ghost adm339-expand"
                  aria-expanded={open339}
                  aria-label={`${open339 ? "Hide" : "Show"} details for ${u?.name || a.creatorName || "promoter"}`}
                  onClick={async () => setExp339((m) => ({ ...m, [expKey339]: !open339 }))}>
                  {open339 ? "▴ Hide / লুকান" : "▾ Details / বিস্তারিত"}</button>
              </div>
              {open339 && <>
              <div className="adm308-muted">Campaign: {a.campaignTitle}<br />
                {u ? `${u.username ? "@" + u.username : "no username"} · ${u.category} · ${u.platforms.join(", ")} · ${u.verified ? "Verified ✔" : "Not verified"}` : a.creatorUid}
                {a.expectedViews ? <><br />Expected views: {a.expectedViews}</> : null}
                {a.deliveryDate ? <><br />Delivery date: {a.deliveryDate}</> : null}{/* i402r49 */}
                {a.pitch ? <><br />Pitch: {a.pitch}</> : null}
                {a.platformLink ? <><br /><a href={safeHref309(a.platformLink)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>Channel link: {a.platformLink} ↗</a><LinkHost392 url={a.platformLink} /></> : null}{/* i402r51 channel value was label-only, no host chip */}
                {u && Object.entries(u.socials).filter(([, v]) => v).map(([k, v]) => (
                  <span key={k}> · <a href={safeHref309(v)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>{k}: {v} ↗</a><LinkHost392 url={v} /></span>))}{/* i402r50 social value was host-only */}
                {a.reason ? <><br />Reason: {a.reason}</> : null}
              </div>
              {/* i402 unknown/missing status: no select/reject path
                  existed (missing even looked waiting while clicks
                  failed) — one audited restore into the normal queue */}
              {(a.statusMissing402
                  || !["applied", "selected", "rejected", "withdrawn"].includes(a.status))
                && <div style={{ marginTop: 8 }}>
                  <span className="badge amber">⚠️ {a.statusMissing402
                    ? "No status on record / status নেই"
                    : `Unknown status "${a.status}" / অজানা status`}</span>
                  {appStatusRecovery402(a.statusMissing402 ? "" : a.status, a.orderId)
                    ? <div className="adm308-acts">
                        <button className="btn btn-ghost" disabled={!!busy || offline329}
                          onClick={async () => { if (!await confirm309(
                            `Restore ${u?.name || a.creatorName || "promoter"} to waiting — "${a.campaignTitle}"?${camp311 ? `\nBudget ${money308(camp311.budgetCents ?? Math.round(camp311.budget * 100))} · cap/promoter ${camp311.creatorsNeeded ? money308(Math.floor((camp311.budgetCents ?? Math.round(camp311.budget * 100)) / camp311.creatorsNeeded)) : "—"} · rate ${money308(Math.round((camp311.ratePerMillion || 0) * 100))}/1M · slots ${camp311.selected || 0}/${camp311.creatorsNeeded || 0} · brand money recorded ${camp311.funding334 ? money308(camp311.funding334.amountCents) : camp311.fundingKnown334 === false ? "unknown" : money308(0)}` : ""}\nNo money moves — you can then select or reject normally.\n/ Waiting-এ ফেরাবেন? টাকা নড়বে না।`)) return;
                            act("application.restore402", a.id,
                              () => restoreApplication402(a.id)); }}>
                          ↩ Restore to waiting / waiting-এ ফেরান</button>
                      </div>
                    : <p className="adm308-muted">⛔ Order already exists for this application — restoring could double-order, so no restore button. / Order আছে — restore বন্ধ।</p>}
                </div>}
              {a.status === "applied" && !a.statusMissing402 && (() => {
                const selectBlock369: string | null = lookupFail371.includes("applications")
                  ? "⛔ Lookup failed — Select disabled until refresh (no blind decision). / Lookup ব্যর্থ — refresh না করে সিলেক্ট বন্ধ।"
                  : !u ? "⏳ Promoter not loaded — Select disabled until known. Refresh. / Promoter লোড হয়নি — সিলেক্ট বন্ধ, refresh করুন।"
                  : u?.suspended
                  ? "⛔ Suspended — Select disabled. / সাসপেন্ড করা — সিলেক্ট বন্ধ।"
                  : !camp311 ? "⏳ Campaign not loaded — Select disabled until known. / Campaign লোড হয়নি — সিলেক্ট বন্ধ।"
                  : camp311.status !== "live"
                    ? `⛔ Campaign ${camp311.status} — Select disabled (go live first). / Campaign ${camp311.status} — সিলেক্ট বন্ধ।`
                  : (camp311.creatorsNeeded || 0) > 0 && (camp311.selected || 0) >= (camp311.creatorsNeeded || 0)
                    ? `⛔ Slots full ${camp311.selected || 0}/${camp311.creatorsNeeded || 0} — Select disabled. / স্লট পূর্ণ — সিলেক্ট বন্ধ।`
                  : camp311.deadlineDate && camp311.deadlineDate < todayDhaka314()
                    ? `⛔ Deadline passed ${camp311.deadlineDate} — Select disabled. / মেয়াদ শেষ — সিলেক্ট বন্ধ।`
                  : null;
                return <>
                <input className="input" style={{ marginTop: 10 }} placeholder="Reject reason (optional)"
                  aria-label="Reject reason" value={notes[a.id] || ""}
                  onChange={(e) => setNotes({ ...notes, [a.id]: e.target.value })} />
                <div className="adm308-muted">{(notes[a.id] || "").trim().length}/500{(notes[a.id] || "").trim().length > 500 ? " — over limit, shorten / সীমার বেশি, ছোট করুন" : ""}</div>
                <div className="adm308-acts">
                  <button className="btn btn-lime" disabled={!!busy || offline329 || !!selectBlock369}
                    title={selectBlock369 || undefined}
                    aria-disabled={!!selectBlock369} onClick={async () => {
                    const camp314 = campOf360(a.campaignId);
                    // i402r24 A5+A3 confirm truth: deadline, followers,
                    // channel, duplicate flags, kill-switch warning —
                    // no blind yes/no decision.
                    const dupLines402r24 = [...(dupFlags341.get(a.creatorUid) || []),
                      ...(appChanDup402r24.get(a.id) || [])];
                    const decideInfo402r24 = `\nDeadline ${camp314?.deadlineDate || "—"}`
                      + ` · Followers ${u?.followers || "—"} (self-declared)`
                      + ` · Verified ${u?.verified ? "✔" : "✖"}`
                      + (a.platformLink ? `\nChannel: ${a.platformLink}` : "\nChannel: —")
                      + (dupLines402r24.length
                        ? `\n⚠️ Duplicate: ${dupLines402r24.join(", ")}`
                        : "\nDuplicate: none in loaded records")
                      + (!killLoaded374
                        ? "\n⚠️ Kill switch state UNKNOWN — payouts may be paused."
                        : kill324.payouts
                          ? "\n⚠️ Kill switch: payouts PAUSED — selecting creates liability you cannot pay until reopened."
                          : "");
                    // i334 warn + override with audited reason unless the
                    // recorded brand money fully funds the budget.
                    const truth334 = camp314 ? fundedTruth334({
                      budgetCents: camp314.budgetCents ?? Math.round((camp314.budget || 0) * 100),
                      fundedFlag: camp314.funded, record: camp314.funding334,
                      recordKnown: camp314.fundingKnown334 }) : null;
                    let unfundedReason334 = "";
                    if (!truth334 || truth334.state !== "funded") {
                      const why334 = !truth334 ? "Funding status is unknown (campaign not loaded)."
                        : truth334.state === "partial" ? `Only partially funded: ${money308(truth334.recordedCents)} of ${money308(truth334.budgetCents)} recorded, short ${money308(truth334.shortfallCents)}.`
                        : truth334.state === "legacy" ? "Funded label only — no brand money record."
                        : truth334.state === "unknown" ? "Funding record unknown."
                        : "This campaign is UNFUNDED — no brand money recorded.";
                      const cap376 = camp314 && (camp314.creatorsNeeded || 0) > 0
                        ? Math.floor((camp314.budgetCents ?? Math.round((camp314.budget || 0) * 100)) / camp314.creatorsNeeded!) : null;
                      const typed334 = await prompt397(
                        `⚠️ ${why334}\n${u?.name || a.creatorName || "Promoter"} — "${a.campaignTitle}"${cap376 !== null ? ` · cap/promoter ${money308(cap376)}` : ""}${camp314 ? ` · budget ${money308(camp314.budgetCents ?? Math.round((camp314.budget || 0) * 100))} · slots ${camp314.selected || 0}/${camp314.creatorsNeeded || 0} · rate ${money308(Math.round((camp314.ratePerMillion || 0) * 100))}/1M` : ""}\nSelecting creates a real payout liability.\n`
                        + decideInfo402r24
                        + "\nType the override reason to continue (audited) / Override-এর কারণ লিখুন (audit হবে):", "");
                      if (!typed334 || typed334.trim().length < 3) return;
                      unfundedReason334 = typed334.trim();
                    }
                    if (!unfundedReason334 && camp314 && !await confirm309(
                      `Select ${u?.name || a.creatorName || "promoter"} for "${a.campaignTitle}"?\nBudget ${money308(camp314.budgetCents ?? Math.round((camp314.budget || 0) * 100))} · brand money recorded ${money308(truth334?.recordedCents || 0)} · slots ${camp314.selected || 0}/${camp314.creatorsNeeded || 0} · cap/promoter ${(camp314.creatorsNeeded || 0) > 0 ? money308(Math.floor((camp314.budgetCents ?? Math.round((camp314.budget || 0) * 100)) / camp314.creatorsNeeded!)) : "—"} · rate ${money308(Math.round((camp314.ratePerMillion || 0) * 100))}/1M${decideInfo402r24}\n/ সিলেক্ট করবেন?`)) return; // i376 funded select was one-tap, no amounts
                    if (u && !u.verified && !await confirm309(`This promoter is not verified yet — ${u.name || a.creatorName || "Promoter"}, "${a.campaignTitle}".${decideInfo402r24}\nSelect anyway?`)) return;
                    const override311 = briefState311 === "changed";
                    if (override311 && !await confirm309(`Campaign terms changed since this promoter applied — "${a.campaignTitle}".${decideInfo402r24}\nSelect them under the UPDATED terms?`)) return;
                    act("application.select" + (override311 ? ".brief-override" : "")
                      + (unfundedReason334 ? ".unfunded-override334" : ""), a.id,
                    async () => selectApplication239(user?.uid || "admin", a.id, // i402r13 orderId = notify event key
                      { overrideBrief311: override311, unfundedOverrideReason334: unfundedReason334 }),
                    { uid: a.creatorUid, icon: "🎉", text: `You were selected for "${a.campaignTitle}"${override311 ? " under the updated campaign terms — please re-check the brief, rate and deadline" : ""}. Post the logo and submit proof from your order.`, href: "/dashboard/my-work?view=orders" });
                  }}>
                    ✔ Select promoter</button>
                  <button className="btn btn-ghost" disabled={!!busy || (!!u?.suspended && !a.shortlisted308)} title={u?.suspended && !a.shortlisted308 ? "⛔ Suspended — shortlist blocked like select / সাসপেন্ড — shortlist বন্ধ" : undefined} onClick={async () => act("application.shortlist", a.id,
                    () => shortlistApplication308(a.id, !a.shortlisted308))}>{a.shortlisted308 ? "☆ Unshortlist" : "⭐ Shortlist"}</button>
                  <button className="btn btn-ghost" disabled={!!busy || (notes[a.id] || "").trim().length > 500} onClick={async () => { if (!await confirm309(
                    `Reject ${u?.name || a.creatorName || "promoter"} — "${a.campaignTitle}"?${camp311 ? `\nBudget ${money308(camp311.budgetCents ?? Math.round(camp311.budget * 100))} · cap/promoter ${(camp311.creatorsNeeded || 0) > 0 ? money308(Math.floor((camp311.budgetCents ?? Math.round(camp311.budget * 100)) / camp311.creatorsNeeded!)) : "—"} · rate ${money308(Math.round((camp311.ratePerMillion || 0) * 100))}/1M · slots ${camp311.selected || 0}/${camp311.creatorsNeeded || 0}` : ""}${notes[a.id]?.trim() ? `\nReason sent: ${notes[a.id].trim()}` : "\nNo reason written."}\nThey may reapply. / Reject করবেন?`)) return; act("application.reject", a.id,
                    () => rejectApplication308(a.id, notes[a.id] || ""),
                    { uid: a.creatorUid, icon: "📨", text: `Your application for "${a.campaignTitle}" was not selected this time.${notes[a.id]?.trim() ? " Reason: " + notes[a.id].trim() : ""} You may apply again or to other campaigns.`, href: "/dashboard/campaigns" }); }}>
                    Reject</button>
                </div>
                {selectBlock369 && <p className="adm308-muted" style={{ marginTop: 8 }}>{selectBlock369}</p>}
                </>; })()}
              </>}
            </div>;
          })}
          <Skeleton329 name="applications" /><QueueFooter329 name="applications" count={apps.length} />
          {tabReady329 && q.trim() && apps.length > 0 && !apps.filter(match).length && <p className="adm308-muted">No applications match “{q}”.</p>}
          {tabReady329 && pageMeta329.applications?.loaded && !apps.length && <p className="adm308-muted">No applications yet.</p>}
        </div>}

        {tab === "orders" && <div className="panel"><h3>Orders &amp; proof review</h3>
          {/* i368 orders totals: aggregate truth (all orders) + loaded-page sums, labelled */}
          <div className="adm308-kpis">
            <div className="adm308-kpi"><b>{money345?.ordersAll != null ? money345.ordersAll.toLocaleString("en-US") : "—"}</b>{" "}<span>All orders / সব অর্ডার</span></div>
            <div className="adm308-kpi"><b>{money345?.ordersAmount != null ? money308(money345.ordersAmount) : "—"}</b>{" "}<span>All orders amount / মোট টাকা</span></div>
            <div className="adm308-kpi"><b>{money345?.ordersPaid != null ? money308(money345.ordersPaid) : "—"}</b>{" "}<span>All orders paid / পেইড</span></div>
            <div className="adm308-kpi"><b>{money345?.ordersRemaining != null ? money308(money345.ordersRemaining) : "—"}</b>{" "}<span>All orders remaining / বাকি</span></div>
            <div className="adm308-kpi"><b>{money345?.proofWaiting != null ? money345.proofWaiting.toLocaleString("en-US") : "—"}</b>{" "}<span>Proof waiting / প্রমাণ অপেক্ষায়</span></div>
            <div className="adm308-kpi"><b>{money345?.ordersViews != null ? money345.ordersViews.toLocaleString("en-US") : "—"}</b>{" "}<span>Counted views (all) / মোট ভিউ</span></div>
            <div className="adm308-kpi"><b>{orders.length.toLocaleString("en-US")}{pageMeta329.orders?.total != null ? ` / ${pageMeta329.orders.total.toLocaleString("en-US")}` : ""}</b>{" "}<span>Loaded orders{pageMeta329.orders?.hasMore ? " (truncated)" : ""} / লোড করা</span></div>
            <div className="adm308-kpi"><b>{money308(orders.reduce((s, o) => s + centsOf250(o), 0))}</b>{" "}<span>Loaded amount / লোড করা টাকা</span></div>
            <div className="adm308-kpi"><b>{money308(orders.reduce((s, o) => s + (o.paidCents311 || 0), 0))}</b>{" "}<span>Loaded paid / লোড করা পেইড</span></div>
            <div className="adm308-kpi"><b>{money308(orders.reduce((s, o) => s + Math.max(0, centsOf250(o) - (o.paidCents311 || 0)), 0))}</b>{" "}<span>Loaded remaining / লোড করা বাকি</span></div>
          </div>
          <div className="adm308-acts">
            <button className="btn btn-ghost" disabled={!!busy || offline329} onClick={async () => {
              if (busyRef309.current) return;
              if (!await confirm309("Register already-approved proof links into the duplicate registry? Existing registrations are never overwritten; duplicates are reported with amounts. / আগের approved proof registry-তে তুলবেন?")) { setResult362({ ok: false, text: "Proof registry seed cancelled / বাতিল হয়েছে — কিছু বদলায়নি" }); return; } // i396 cancel was silent
              busyRef309.current = true; setBusy("proof.registry.seed377");
              try {
                const r377 = await seedProofRegistry377();
                const seedAudit380 = await logAudit(user?.uid || "admin", user?.name || "Admin",
                  "proof.registry.seed377", "orders",
                  `scanned ${r377.scanned} registered ${r377.registered} already ${r377.already} duplicates ${r377.duplicates.length} failed ${r377.failed398 || 0}`); // i380+i398
                setResult362({ ok: r377.duplicates.length === 0 && !(r377.failed398 || 0),
                  text: `Proof registry seed: scanned ${r377.scanned} · registered ${r377.registered} · already ${r377.already}`
                    + ((r377.failed398 || 0) ? ` · ⛔ failed ${r377.failed398} (retry seed)` : "")
                    + (r377.truncated ? " · ⚠️ truncated at scan cap — run seed again after checking duplicates" : "")
                    + (seedAudit380.remoteOk362 === false ? " · ⚠️ audit remote save failed (local copy kept)" : "")
                    + (r377.duplicates.length
                      ? ` · ⛔ ${r377.duplicates.length} duplicate(s): ` + r377.duplicates.slice(0, 5)
                        .map((x) => `${x.orderId} ${money308(x.amountCents)} = ${x.existingOrderId} ${money308(x.existingAmountCents)}`).join("; ")
                      : " · no duplicates ✔") });
              } catch (e377) {
                setResult362({ ok: false, text: "Failed: " + errText309(e377) });
              } finally { busyRef309.current = false; setBusy(""); }
            }}>🧾 Register approved proofs / approved proof registry</button>
          </div>
          {orders.filter(matchOrder380).map((o) => {
            const camp = campOf360(o.campaignId);
            const cap = camp && Number.isInteger(camp.creatorsNeeded) && (camp.creatorsNeeded as number) >= 1 ? camp.budget / (camp.creatorsNeeded as number) : 0; // i402m slots missing = cap UNKNOWN, never full budget
            // i338 (1.3) lakh/Bangla-digit/M/comma parse; cleared input
            // keeps saved views (i309), unreadable input is an error,
            // never silently 0.
            const viewsRaw338 = viewsIn[o.id];
            const parsed338 = viewsRaw338 !== undefined && viewsRaw338.trim() !== ""
              ? parseViews338(viewsRaw338) : (o.countedViews || 0);
            // i402 per-link counted views; total is always their sum.
            const proofLinks402 = o.proofLinks || [];
            const perLink402 = proofLinks402.map((l, i402) => {
              const raw402 = linkViewsIn402[o.id]?.[i402];
              if (raw402 !== undefined) return raw402.trim() === "" ? 0 : parseViews338(raw402);
              return l.countedViews || (i402 === 0 && proofLinks402.every((x) => !x.countedViews) ? (o.countedViews || 0) : 0);
            });
            const viewsParseErr338 = parsed338 === null || perLink402.some((v) => v === null);
            const views = proofLinks402.length
              ? perLink402.reduce<number>((a, v) => a + (v || 0), 0)
              : (parsed338 ?? (o.countedViews || 0));
            const capCents309 = o.capCents309 && o.capCents309 > 0 ? o.capCents309 : Math.floor(cap * 100);
            const suggested = o.ratePerMillion ? accruedFor(views, o.ratePerMillion, capCents309 > 0 ? capCents309 / 100 : cap) : 0;
            const amt = amtIn[o.id] !== undefined && amtIn[o.id] !== "" ? Number(amtIn[o.id])
              : suggested > 0 ? suggested : centsOf250(o) / 100; // i309 missing campaign/rate never zeroes a saved amount
            const paid = orderMoneyState98(o.status) === "paid";
            const paidCents311 = o.paidCents311 || 0;
            // i338 (1.3) verdict derivations (display + guards mirror store/rules)
            const dup338 = dupMap338.get(o.id) || [];
            const expected338 = o.expectedViews338
              || parseViews338(apps.find((a) => a.id === o.applicationId)?.expectedViews || "") || 0;
            const overExpected338 = viewsOverExpected338(views, expected338);
            const decreased338 = views < (o.countedViews || 0);
            const amtCents338 = Math.round(amt * 100);
            const overCap338 = capCents309 > 0 && amtCents338 > capCents309;
            const amtNoViews338 = amtCents338 > 0 && views === 0;
            const verdictBlock338 = viewsParseErr338 || decreased338 || overCap338 || amtNoViews338;
            const fx338 = Number(fxIn338[o.id]) || 0;
            const proofUrl338 = (o.proofLink || o.proof?.liveLink || "").trim(); // i402r25 one truth: submitted proofLink wins; i402r52 whitespace-only is no proof
            const shot402r52 = (o.proof?.screenshotLink || "").trim(); // i402r52 blank screenshot never a label
            // i402r36 author badge = WORST verdict across ALL links
            // (was primary only: video #2 wrong author showed green
            // while store blocked approve — confusing + unsafe glance)
            const authorVerdicts402r36 = (proofLinks402.length
              ? proofLinks402.map((l) => l.url) : [proofUrl338])
              .filter(Boolean).map((u402r36) => proofAuthorVerdict402r25(
                u402r36,
                [apps.find((a) => a.id === o.applicationId)?.platformLink,
                  ...Object.values(users.find((u) => u.uid === o.creatorUid)?.socials || {})],
                o.platform311));
            const author402r25 = authorVerdicts402r36
              .find((v) => v.state === "mismatch")
              || authorVerdicts402r36.find((v) => v.state === "unknown")
              || authorVerdicts402r36[0] || null; // i402r25+i402r36
            const savedLinkSum402r36 = proofLinks402
              .reduce((a, l) => a + (l.countedViews || 0), 0);
            const linkSumMismatch402r36 = proofLinks402.length > 0
              && savedLinkSum402r36 > 0
              && savedLinkSum402r36 !== (o.countedViews || 0); // i402r36
            const weakLink402r36 = proofLinks402.length
              ? proofLinks402.some((l) => proofFingerprintWeak379(l.url))
              : proofUrl338 ? proofFingerprintWeak379(proofUrl338) : false;
            // i402r26 placement truth: defaulted/absent proof pack
            // is "not recorded ⚠️", never full-duration green
            const place402r26 = placementVerdict402r26(
              o as unknown as Record<string, unknown>);
            const placeLabel402r26 = !place402r26.recorded
              ? "not recorded ⚠️"
              : place402r26.standard ? "upper-left, full duration ✔"
              : `${place402r26.placement} · logo ${place402r26.logoSeconds === 0 ? "full duration" : place402r26.logoSeconds + "s ⚠️"}`;
            const ticks402r25 = verify402r25[o.id] || {};
            const allTicks402r25 = ["author", "logo", "competitor", "views"]
              .every((k) => ticks402r25[k]); // i402r25
            const logoUrl338 = o.logoLink338 || camp?.assetPack?.logoLink || "";
            const proofWaiting339 = /proof submitted|proof_submitted|submitted|under review/i.test(o.status);
            return <div className={`adm308-card ${item329 === o.id ? "adm329-hit" : ""} ${proofWaiting339 ? stripe339("proof", o.createdAt) : ""}`} id={`adm329-ord-${o.id}`} key={o.id}>
              <b>{o.campaignTitle || o.title}</b> <SB329 status={o.status} /><ItemLink329 id={o.id} />
              {proofWaiting339 && <> <AgeChip339 kind="proof" createdAt={o.proofSubmittedAt402 || o.createdAt} />
                <span className="adm308-muted"> ({o.proofSubmittedAt402 ? "proof age" : "order age"} / বয়স)</span></>}
              {paidCents311 > 0 && <span className="badge green"> 💰 {money308(paidCents311)} already paid out</span>}
              {o.lastPayoutId311 && <span className="adm308-muted"> · Last payout: {o.lastPayoutId311}</span>}{/* i402r47 trace: which payout paid this order */}
              <div className="adm308-muted">Promoter: {o.withName}{o.creatorUsername ? ` @${o.creatorUsername}` : ""}{/* i402r49 username was confirm-only */}{o.brand311 ? ` · Brand: ${o.brand311}` : ""}{o.platform311 ? ` · Platform: ${o.platform311}` : ""} · Rate ${o.ratePerMillion ?? "—"}/1M{/* i402r47 brand/platform were searchable but invisible */}
                {` · Snapshot cap ${o.capCents309 ? money308(o.capCents309) : "unknown"}`}{camp ? ` · Campaign cap $${cap.toFixed(2)}` : ""} · Counted views: {(o.countedViews || 0).toLocaleString("en-US")}
                · Amount: {o.amountKnown402r25 === false ? "Unknown / অজানা" : money308(centsOf250(o))}{o.deliveryDate ? ` · Due ${o.deliveryDate}` : ""}</div>
              {proofUrl338 && <div className="adm308-muted">
                Proof: <a href={safeHref309(proofUrl338)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>live post: {proofUrl338} ↗</a><LinkHost392 url={proofUrl338} />{/* i402r52 proof value was host-only, search phantom */}{proofLinks402.length > 0 && <> · {proofLinks402.length}/20 videos: {proofLinks402.map((l, i402) => <span key={l.platform + l.id}> <a href={safeHref309(l.url)} target="_blank" rel="noreferrer">Video {i402 + 1} {l.platform}: {l.url} ↗</a><LinkHost392 url={l.url} /> ({(l.countedViews || 0).toLocaleString("en-US")} views)</span>)}</>}{o.proofSubmittedAt402 ? <> · Submitted {dateTimeDhaka380(o.proofSubmittedAt402)}</> : null}{linkSumMismatch402r36 ? <span className="badge amber"> ⚠️ per-link sum {savedLinkSum402r36.toLocaleString("en-US")} ≠ counted {(o.countedViews || 0).toLocaleString("en-US")}</span> : null}
                {author402r25?.state === "match" && <span className="badge green"> ✔ author matches channel ({author402r25.proofChannel})</span>}
                {author402r25?.state === "mismatch" && <span className="badge red"> ⛔ author {author402r25.proofChannel} ≠ promoter channel — approve needs typed override</span>}
                {author402r25?.state === "unknown" && <span className="badge amber"> ⚠️ author not auto-verifiable — approve needs typed override</span>}
                {shot402r52 ? <> · <a href={safeHref309(shot402r52)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>screenshot: {shot402r52} ↗</a><LinkHost392 url={shot402r52} /></> : null}
                <br />Placement: {placeLabel402r26}
                {place402r26.recorded && !place402r26.standard
                  ? " ⚠️ not upper-left full duration — approve needs typed override" : ""}
                {!place402r26.recorded
                  ? " ⚠️ placement/logo duration not recorded — approve needs typed override" : ""}
                {o.proof ? <> · Disclosure {o.proof.disclosureShown ? "✔" : "✖"} · Pinned comment {o.proof.pinnedComment ? "✔" : "✖"}</> : null}
              </div>}
              {/* i338 (1.3) one-glance verdict: proof + views + amount + cap */}
              <div className="adm338-verdict">
                <div className="adm338-cell"><span>Proof / প্রমাণ</span>{" "}
                  <b>{proofUrl338 ? "✔ Submitted" : "— Not yet"}</b>{" "}
                  <span>{proofUrl338 ? placeLabel402r26 : "waiting for promoter"}</span></div>
                <div className="adm338-cell"><span>Counted views / গণনা করা ভিউ</span>{" "}
                  <b>{viewsParseErr338 ? "⚠️ unreadable" : viewsEcho338(views)}</b>{" "}
                  <span>saved {viewsEcho338(o.countedViews || 0)}</span></div>
                <div className="adm338-cell"><span>Expected / আশা করা ভিউ</span>{" "}
                  <b>{expected338 > 0 ? viewsEcho338(expected338) : "unknown"}</b>{" "}
                  <span>{expected338 > 0 ? "promoter's own estimate" : "no estimate on record"}</span></div>
                <div className="adm338-cell"><span>Amount / টাকা · cap {capCents309 > 0 ? money308(capCents309) : "unknown"}</span>{" "}
                  <b>{money308(amtCents338)}{capCents309 > 0 ? ` (${Math.round(amtCents338 / capCents309 * 100)}% of cap)` : ""}</b>{" "}
                  <span>suggested ${suggested.toFixed(2)} · rate ${o.ratePerMillion ?? "—"}/1M
                    {fx338 > 0 ? ` · ≈ ${bdtEcho322(Math.round(amt * fx338 * 100))} @ your ৳${fx338}/$1 (display only)` : ""}</span></div>
              </div>
              {o.proofStatus402r50 && <div className="adm308-muted">Legacy proof status: {o.proofStatus402r50}{!proofUrl338 ? " ⚠️ no proof link on record" : ""}</div>}{/* i402r50 legacy proof.status was searchable but invisible */}
              {/* i402 standard proof/views verification checklist — same every order */}
              {/* i402r25 checklist ticks, recorded on approve —
                  approve stays disabled until every tick is on */}
              <div className="adm308-muted" style={{ marginTop: 8, lineHeight: 1.7 }}>
                <b>Verify / যাচাই</b> (tick all to approve · amount = views/1M × rate, capped {capCents309 > 0 ? money308(capCents309) : "unknown"} · duplicate {dup338.length ? "⚠️ found" : "✔ none loaded"}):
                {([["author", proofLinks402.length > 1 ? `all ${proofLinks402.length} videos opened, author = promoter channel` : "live post opened, author = promoter channel"],
                  ["logo", proofLinks402.length > 1 ? "every video: original logo upper-left ~20%, first-to-last frame" : "original logo upper-left ~20%, first-to-last frame"],
                  ["competitor", proofLinks402.length > 1 ? "no competitor logo in any video" : "no competitor logo"],
                  ["views", proofLinks402.length > 1 ? "counted views read from every live post" : "counted views read from live post"]] as const).map(([k, label]) =>
                  <label key={k} style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 48, cursor: "pointer" }}>
                    <input type="checkbox" checked={!!ticks402r25[k]}
                      style={{ width: 22, height: 22 }}
                      onChange={(e) => setVerify402r25({ ...verify402r25,
                        [o.id]: { ...ticks402r25, [k]: e.target.checked } })} />
                    <span>{label}</span></label>)}
              </div>
              {proofWaiting339 && !proofUrl338 && <div className="adm308-err" role="alert">
                ⛔ Status says proof submitted but NO proof link on record — approve is blocked until the promoter submits the live link. / Status submitted কিন্তু proof link নাই — approve বন্ধ।</div>}
              <div className="adm338-thumbs">
                <Thumb338 label="Proof screenshot / প্রমাণ ছবি" href={shot402r52}
                  src={shot402r52 && imgTry402r19(shot402r52) ? shot402r52 : ""} />{/* i402r53 thumb = trimmed text-link value, never raw padded */}{/* i392 never auto-load http/private/credential screenshot hosts; i402r19 extensionless tries too */}
                <Thumb338 label="Live post / লাইভ পোস্ট" href={proofUrl338} src={ytThumb338(proofUrl338)} />
                <Thumb338 label="Brand logo / লোগো" href={logoUrl338}
                  src={logoUrl338 && imgTry402r19(logoUrl338) ? logoUrl338 : ""} />
                {logoUrl338 && <div><a href={safeHref309(logoUrl338)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>Logo: {logoUrl338} ↗</a><LinkHost392 url={logoUrl338} /></div>}{/* i402r52 logo value was label-only without thumbnail */}
              </div>
              {dup338.length > 0 && <div className="adm308-err" role="alert">
                ⚠️ <b>Duplicate proof link</b> — same post on {dup338.length} other loaded order(s): {dup338.join(", ")}.
                Check before approving; one post must not be paid twice.
                / একই প্রমাণ লিংক অন্য অর্ডারেও আছে — approve করার আগে যাচাই করুন, এক পোস্টে দুইবার টাকা নয়।
                {pageMeta329.orders?.hasMore ? " (checked loaded orders only / শুধু লোড করা অর্ডার যাচাই হয়েছে)" : ""}</div>}
              {proofUrl338 && weakLink402r36 && <div className="adm324-warn" role="alert">{/* i402r36 any link */}
                ⚠️ <b>Shortlink / no post id</b> — this link hides the post id, so the same post via its long link would not auto-block as duplicate. Amount at stake {money308(amtCents338)}. Open it and check the post before approving.
                / Shortlink — পোস্ট id লুকানো, long link-এ একই পোস্ট duplicate হিসেবে auto-block হবে না। Approve-এর আগে খুলে যাচাই করুন।</div>}
              {overExpected338 && <div className="adm324-warn" role="alert">
                ⚠️ Counted views {viewsEcho338(views)} are <b>over 3× expected</b> {viewsEcho338(expected338)} — re-check the live post before approving.
                / Counted views আশা করা ভিউয়ের ৩ গুণের বেশি — approve করার আগে লাইভ পোস্ট আবার দেখুন।</div>}
              {viewsParseErr338 && <div className="adm308-err" role="alert">{ERR309["views-parse338"]}</div>}
              {decreased338 && <div className="adm308-err" role="alert">{ERR309["views-decreased338"]}</div>}
              {overCap338 && <div className="adm308-err" role="alert">
                ⛔ Amount {money308(amtCents338)} is above cap {money308(capCents309)} — lower it first.
                / টাকা cap-এর বেশি — আগে কমান।</div>}
              {amtNoViews338 && <div className="adm308-err" role="alert">{ERR309["amount-needs-views309"]}</div>}
              {/* i402 unknown/missing status: approve/revision/
                  correction all refuse it, money held with no path —
                  one audited restore into the normal queue */}
              {orderStatusRecovery402(o.status, !!proofUrl338) && <div style={{ marginTop: 8 }}>
                <span className="badge amber">⚠️ Unknown status "{o.status}" / অজানা status</span>
                <div className="adm308-acts">
                  <button className="btn btn-ghost" disabled={!!busy || offline329}
                    onClick={async () => { const target402 = orderStatusRecovery402(o.status, !!proofUrl338);
                      if (!target402 || !await confirm309(
                        `Restore this order to "${target402}" — "${o.campaignTitle || o.title}"?\nPromoter: ${o.withName} · amount ${money308(centsOf250(o))} · counted views ${(o.countedViews || 0).toLocaleString("en-US")} · cap ${capCents309 > 0 ? money308(capCents309) : "unknown"} · already paid ${money308(paidCents311)} · proof ${proofUrl338 ? "on file" : "not submitted"}\nNo money moves — ${target402 === "Proof submitted" ? "then verify proof/views above and approve or request revision" : "promoter can then submit proof"}.\n/ Order restore করবেন? টাকা নড়বে না।`)) return;
                      act("order.restore402", o.id,
                        () => restoreOrderStatus402(o.id),
                        undefined, `unknown status "${o.status}" -> ${target402}`); }}>
                    ↩ Restore to {orderStatusRecovery402(o.status, !!proofUrl338)} / restore করুন</button>
                </div>
              </div>}
              {proofFrozen324(o.status) && <span className="badge amber">🔒 Proof frozen / প্রমাণ frozen</span>}
              {(o.proofVersions324 || []).length > 0 && <details className="adm308-muted" data-print383="1" style={{ marginTop: 8 }}>
                <summary style={{ cursor: "pointer", fontWeight: 800, minHeight: 48 }}>
                  Previous proof versions ({o.proofVersions324!.length}) / আগের প্রমাণ সংস্করণ</summary>
                {o.proofVersions324!.map((v, i) => <div key={i}>
                  v{i + 1}: <a href={safeHref309(v.link)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>link: {v.link} ↗</a><LinkHost392 url={v.link} />
                  {v.screenshot ? <> · <a href={safeHref309(v.screenshot)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>screenshot: {v.screenshot} ↗</a><LinkHost392 url={v.screenshot} /></> : null}
                  {` · ${dateTimeDhaka380(v.at)} · by ${v.by === "admin" ? "admin" : "promoter"}`}</div>)}
              </details>}
              {proofFrozen324(o.status) && <div className="adm308-form" style={{ marginTop: 8 }}>
                <label>Admin proof correction link (https) / সংশোধনের লিংক
                  <input className="input" value={corr324[o.id]?.link || ""} placeholder="https://…"
                    aria-label="Admin proof correction link"
                    onChange={(e) => setCorr324({ ...corr324, [o.id]: { link: e.target.value, reason: corr324[o.id]?.reason || "" } })} /></label>
                <label>Correction reason (audited) / কারণ (audit হবে)
                  <input className="input" value={corr324[o.id]?.reason || ""}
                    aria-label="Proof correction reason"
                    onChange={(e) => setCorr324({ ...corr324, [o.id]: { link: corr324[o.id]?.link || "", reason: e.target.value } })} /></label>
                <div className="adm308-acts">
                  <button className="btn btn-ghost" disabled={!!busy || !(corr324[o.id]?.link || "").trim()
                    || (corr324[o.id]?.reason || "").trim().length < 3}
                    onClick={async () => { const dupCorr362 = orders.filter((x) => x.id !== o.id
                        && proofFingerprint378(x.proof?.liveLink || x.proofLink || "")
                          === proofFingerprint378(corr324[o.id].link.trim())); // i378 variants too
                      if (dupCorr362.length && !await confirm309(`⚠️ This correction link is already the proof on ${dupCorr362.length} other loaded order(s): ${dupCorr362.map((x) => x.id).join(", ")}. One post must not be paid twice. Order amount ${money308(centsOf250(o))} · cap ${capCents309 > 0 ? money308(capCents309) : "unknown"} · already paid ${money308(paidCents311)}. Correct anyway? / এই লিংক অন্য অর্ডারের প্রমাণ — তবু সংশোধন করবেন?`)) return; // i362 dup guard; i402r19 amounts
                      if (proofFingerprintWeak379(corr324[o.id].link.trim()) && !await confirm309(`⚠️ Correction link is a shortlink / has no post id — long-form duplicate would not auto-block. Order amount ${money308(centsOf250(o))}. Correct anyway? / সংশোধনের লিংক shortlink — তবু সংশোধন করবেন?`)) return; // i379
                      if (!await confirm309(`Correct the frozen proof link onto a NEW post? Counted views ${(o.countedViews || 0).toLocaleString("en-US")} and amount ${money308(centsOf250(o))} RESET to 0 — the new post must be re-verified before any money. Already paid ${money308(paidCents311)} stays on record. Cap ${capCents309 > 0 ? money308(capCents309) : "unknown"}. Old version + reason stay in history, audited.\n/ নতুন পোস্টে সংশোধন — views/amount 0 হয়ে আবার যাচাই লাগবে।`)) return; // i402r19+i402r27 P9
                      let paidAck402r27 = "";
                      if (paidCents311 > 0) { // i402r27 paid = typed ack naming paid amount
                        const typed402r27 = await prompt397(`⚠️ This order already PAID ${money308(paidCents311)} (amount ${money308(centsOf250(o))} · views ${(o.countedViews || 0).toLocaleString("en-US")}). Correcting resets views/amount to 0 for re-verification; paid money stays recorded.\nType RESET ${(paidCents311 / 100).toFixed(2)} to continue / চালাতে RESET ${(paidCents311 / 100).toFixed(2)} লিখুন:`, "");
                        if (!typed402r27 || typed402r27.trim() !== `RESET ${(paidCents311 / 100).toFixed(2)}`) return;
                        paidAck402r27 = typed402r27.trim();
                      }
                      act("order.proof.correct324", o.id,
                        () => withDupOverride377((dupReason377) => adminCorrectProof324(o.id, corr324[o.id].link, corr324[o.id].reason, dupReason377, paidAck402r27), prompt397), // i377 registry; i402r27 P9 ack
                        undefined, cutSafe384(corr324[o.id].reason.trim(), 300)); }}>
                    🔒 Correct frozen proof / frozen প্রমাণ সংশোধন</button>
                </div>
              </div>}
              {o.viewLedger308?.length ? <div className="adm308-muted">
                View ledger: {o.viewLedger308.map((l) => `${l.date}: ${l.views.toLocaleString("en-US")}`).join(" · ")}</div> : null}
              {o.recount341 && <div className="adm308-muted">Recount: <b>{o.recount341.status}</b>{o.recount341.note ? ` · ${o.recount341.note}` : ""} · {dateDhaka380(o.recount341.at)}
                {o.recountHistory385 && o.recountHistory385.length > 1 &&
                  <> · history ×{o.recountHistory385.length}: {o.recountHistory385.slice(-4).map((h) => h.status
                    + (h.newAmountCents386 !== undefined
                      ? ` ${money308(h.prevAmountCents386 || 0)}→${money308(h.newAmountCents386)}` : "")).join(" → ")}</>}</div>}
              <div className="adm308-acts">
                {["open", "recount-ok", "views-adjusted", "fake-views-warning", "fake-views-strike"].map((st) =>
                  <button key={st} className="btn btn-ghost" disabled={!!busy || o.recount341?.status === st}
                    onClick={async () => {
                      // i386 views-adjusted moves REAL money now:
                      // new amount + note + confirm with old→new,
                      // paid-so-far and delta; other outcomes state
                      // plainly that money does not move.
                      if (st === "views-adjusted") {
                        const cur386 = centsOf250(o);
                        const typed386 = await prompt397(
                          `Views-adjusted recount — ${o.withName}\nCurrent amount ${money308(cur386)} · already paid out ${money308(paidCents311)} · counted views ${(o.countedViews || 0).toLocaleString("en-US")} · cap ${capCents309 > 0 ? money308(capCents309) : "unknown"}\nType the NEW amount in USD (exact cents):\n/ নতুন amount USD-তে লিখুন:`,
                          (cur386 / 100).toFixed(2));
                        if (typed386 === null) return;
                        const newCents386 = Math.round(Number(typed386) * 100);
                        if (!typed386.trim() || !Number.isFinite(Number(typed386)) || newCents386 < 0
                            || Math.abs(Number(typed386) * 100 - newCents386) > 0.001) {
                          setResult362({ ok: false, text: "⛔ New amount must be exact USD cents. Nothing was saved. / Amount ঠিক cents-এ লিখুন। কিছু সেভ হয়নি।" }); return; }
                        // i402r19 counted-views typo correction: blank
                        // keeps current views; a typed whole number
                        // rewrites countedViews in the same tx.
                        const typedViews402r19 = await prompt397(
                          `Counted views now ${(o.countedViews || 0).toLocaleString("en-US")}. Type the CORRECTED counted views, or leave blank to keep:\n/ সঠিক counted views লিখুন, না বদলালে খালি রাখুন:`, "");
                        if (typedViews402r19 === null) return;
                        const newViews402r19 = typedViews402r19.trim() === ""
                          ? undefined : Number(typedViews402r19.trim());
                        if (newViews402r19 !== undefined
                            && (!Number.isInteger(newViews402r19) || newViews402r19 < 0)) {
                          setResult362({ ok: false, text: "⛔ Corrected counted views must be a whole number ≥ 0. Nothing was saved. / Counted views পূর্ণ সংখ্যা লিখুন।" }); return; }
                        const note386 = await prompt397(
                          `Recount views-adjusted ${money308(cur386)} → ${money308(newCents386)} (${newCents386 >= cur386 ? "+" : "−"}${money308(Math.abs(newCents386 - cur386))})${newViews402r19 !== undefined ? ` · views ${(o.countedViews || 0).toLocaleString("en-US")} → ${newViews402r19.toLocaleString("en-US")}` : ""} — reason (promoter is notified):`);
                        if (note386 === null) return;
                        if (note386.trim().length < 3) {
                          setResult362({ ok: false, text: "⛔ Recount outcome needs a note (3+ characters). Nothing was saved. / Note লাগবে।" }); return; }
                        if (!await confirm309(`Adjust ${o.withName}'s amount ${money308(cur386)} → ${money308(newCents386)}${newViews402r19 !== undefined ? ` · counted views ${(o.countedViews || 0).toLocaleString("en-US")} → ${newViews402r19.toLocaleString("en-US")}` : ""}? Earned/available recompute immediately; already paid ${money308(paidCents311)} does not move. Blocked while a payout request is open.\n/ Amount ${money308(cur386)} → ${money308(newCents386)} করবেন?`)) return;
                        act("order.recount.views-adjusted", o.id,
                          async () => { // i402r13 upward gate: store
                            // names the missing proof/registry/rate
                            // cover; typed override reason retries once
                            try { await setRecount341(o.id, st, note386, newCents386, undefined, newViews402r19); } // i402r19
                            catch (e402r13) {
                              const msg402r26 = (e402r13 as Error)?.message || "";
                              // i402r26 downward staying above views×rate
                              // prompts the same audited override
                              if (msg402r26 !== "recount-upward-override-required402r13"
                                  && !msg402r26.startsWith("recount-above-rate402r26|"))
                                throw e402r13;
                              const [, , formula402r26, rate402r26] =
                                msg402r26.split("|").map(Number);
                              const typed402r13 = await prompt397(
                                msg402r26.startsWith("recount-above-rate402r26|")
                                  ? `⛔ Recount ${money308(cur386)} → ${money308(newCents386)} is still ABOVE counted views × rate: ${(o.countedViews || 0).toLocaleString("en-US")} views × ${rate402r26 ? "$" + (rate402r26 / 100).toFixed(2) + "/1M" : "rate unknown"} = ${money308(formula402r26 || 0)} (cap-aware).\nType the override reason to adjust anyway (audited) / Override-এর কারণ লিখুন (audit হবে):`
                                  : `⛔ Recount ${money308(cur386)} → ${money308(newCents386)}${newViews402r19 !== undefined ? ` · views ${(o.countedViews || 0).toLocaleString("en-US")} → ${newViews402r19.toLocaleString("en-US")}` : ""} lacks cover: canonical proof link + registry within counted views × rate could not all be verified (a views correction must leave amount within corrected views × rate).\nType the override reason to adjust anyway (audited) / Override-এর কারণ লিখুন (audit হবে):`, "");
                              if (!typed402r13
                                  || typed402r13.trim().length < 3)
                                throw e402r13;
                              await setRecount341(o.id, st, note386,
                                newCents386, typed402r13.trim(), newViews402r19); // i402r19
                            }
                          },
                          { uid: o.creatorUid, icon: "🧮", text: `Recount adjustment for "${o.campaignTitle || o.title}": amount ${money308(cur386)} → ${money308(newCents386)}. Reason: ${note386.trim()}`, href: "/dashboard/payment" },
                          `${money308(cur386)}->${money308(newCents386)} ${note386.trim()}`);
                        return;
                      }
                      const note = st === "open" ? "" : await prompt397(`Recount ${st} — note (money stays ${money308(centsOf250(o))})`);
                      if (note === null) return; // i356 cancel = no penalty
                      if (st !== "open" && (note || "").trim().length < 3) {
                        setResult362({ ok: false, text: "⛔ Recount outcome needs a note (3+ characters). Nothing was saved. / Note লাগবে।" }); return; } // i385
                      if (st !== "open" && !await confirm309(`Recount ${st} for ${o.withName}? Amount stays ${money308(centsOf250(o))} — this outcome moves no money${st.startsWith("fake-views") ? " and applies NO strike/hold by itself (label only — use Warn/Strike/Hold on the promoter card to enforce)" : ""}. / টাকা ${money308(centsOf250(o))}-ই থাকবে।`)) return; // i386; i402r19 fake-views label honesty
                      act("order.recount." + st, o.id, () => setRecount341(o.id, st, note || ""), undefined, note || st); }}>{st}</button>)}
              </div>
              {o.adminNote && <div className="adm308-muted">Admin note: {o.adminNote}</div>}
              {o.adminFlag && <div className="adm308-muted">🚩 Admin flag: {o.adminFlag}</div>}{/* i402r46 was searchable but invisible */}
              {o.cancelRequestStatus && o.cancelRequestStatus !== "requested" && <div className="adm308-muted">Cancel request: {o.cancelRequestStatus}</div>}{/* i402r48 approved/rejected was searchable but invisible */}
              {!!o.adminNoteHistory402r44?.length && <details><summary className="adm308-muted" style={{ cursor: "pointer", minHeight: 48 }}>📝 Note history ({o.adminNoteHistory402r44.length}) / আগের নোট</summary>
                {o.adminNoteHistory402r44.map((h402r44, i402r44) => <div key={i402r44} className="adm308-muted">#{i402r44 + 1} · {h402r44.at ? dateTimeDhaka380(h402r44.at) : "—"} · {h402r44.approve ? "approve" : "views"} · views {h402r44.views >= 0 ? h402r44.views.toLocaleString("en-US") : "—"} · amount {h402r44.amountCents >= 0 ? money308(h402r44.amountCents) : "—"} — {h402r44.note}</div>)}</details>}
              {o.extensions.filter((e) => e.status === "requested").map((e) => {
                const idx = o.extensions.indexOf(e);
                return <div key={idx} className="adm308-muted" style={{ marginTop: 8 }}>
                  ⏳ Extension requested to {e.newDate}: {e.reason}
                  <div className="adm308-acts">
                    {/* i402 was one-tap: deadline moves only after a confirm naming dates + amount */}
                    <button className="btn btn-lime" disabled={!!busy} onClick={async () => { if (!await confirm309(`Extend deadline ${o.deliveryDate || "—"} → ${e.newDate} — "${o.campaignTitle || o.title}"?\nPromoter: ${o.withName} · amount ${money308(centsOf250(o))} · cap ${capCents309 > 0 ? money308(capCents309) : "unknown"} · reason: ${e.reason}${o.deliveryDate && e.newDate <= o.deliveryDate ? `\n⚠️ Current deadline ${o.deliveryDate} is already later — confirming keeps ${o.deliveryDate}, never moves it back. / বর্তমান deadline-ই পরে আছে — confirm করলেও সেটাই থাকবে।` : ""}\n/ Deadline বাড়াবেন?`)) return; act("order.extension.confirm", o.id,
                      () => decideExtension308(o, idx, true, { newDate: e.newDate, at: e.at }),
                      { uid: o.creatorUid, icon: "⏳", text: `Deadline extended to ${e.newDate} for "${o.campaignTitle || o.title}".`, href: "/dashboard/my-work?view=orders" }); }}>Confirm extension</button>
                    <button className="btn btn-ghost" disabled={!!busy} onClick={async () => { if (!await confirm309(`Decline extension to ${e.newDate} — "${o.campaignTitle || o.title}"? Deadline stays ${o.deliveryDate || "—"} · amount ${money308(centsOf250(o))}.\n/ Extension decline করবেন?`)) return; act("order.extension.decline", o.id,
                      () => decideExtension308(o, idx, false, { newDate: e.newDate, at: e.at }),
                      { uid: o.creatorUid, icon: "⏳", text: `Your extension request to ${e.newDate} for "${o.campaignTitle || o.title}" was declined — deadline stays ${o.deliveryDate || "as set"}.`, href: "/dashboard/my-work?view=orders" }); }}>Decline</button>
                  </div></div>;
              })}
              {o.cancelRequestStatus === "requested" && <div className="adm308-muted" style={{ marginTop: 8 }}>
                🚫 Promoter requested cancellation.
                <div className="adm308-acts">
                  {/* i402 was one-tap destructive: cancel frees the slot + closes the order */}
                  <button className="btn btn-ghost" disabled={!!busy} onClick={async () => { if (!await confirm309(`Approve cancellation — "${o.campaignTitle || o.title}"?\nPromoter: ${o.withName} · amount ${money308(centsOf250(o))} · counted views ${(o.countedViews || 0).toLocaleString("en-US")} · already paid ${money308(paidCents311)} · cap ${capCents309 > 0 ? money308(capCents309) : "unknown"}\nOrder closes and the slot frees. Approved/paid money or an open DISPUTE blocks this in the store — resolve any dispute first.\n/ Cancel approve করবেন? Slot খালি হবে।`)) return; act("order.cancel.approve", o.id,
                    () => decideCancel308(o, true),
                    { uid: o.creatorUid, icon: "🚫", text: `Your order "${o.campaignTitle || o.title}" was cancelled.`, href: "/dashboard/my-work?view=orders" }); }}>Approve cancel</button>
                  <button className="btn btn-ghost" disabled={!!busy} onClick={async () => { if (!await confirm309(`Reject cancellation — "${o.campaignTitle || o.title}"? Order stays open · amount ${money308(centsOf250(o))} · already paid ${money308(paidCents311)}.\n/ Cancel reject করবেন?`)) return; act("order.cancel.reject", o.id,
                    () => decideCancel308(o, false),
                    { uid: o.creatorUid, icon: "🚫", text: `Your cancellation request for "${o.campaignTitle || o.title}" was declined — the order stays open.`, href: "/dashboard/my-work?view=orders" }); }}>Reject cancel</button>
                </div></div>}
              {!paid && <>
                <div className="adm308-form" style={{ marginTop: 12 }}>
                  {proofLinks402.map((l, i402) => (
                    <label key={l.platform + l.id}>Video {i402 + 1} counted views / ভিউ — <a href={safeHref309(l.url)} target="_blank" rel="noreferrer">{l.platform}: {l.url} ↗</a><LinkHost392 url={l.url} />
                      <input className="input" type="text" inputMode="numeric" autoComplete="off"
                        aria-label={`Video ${i402 + 1} counted views`}
                        value={linkViewsIn402[o.id]?.[i402] ?? String(perLink402[i402] || "")}
                        onChange={(e) => { const arr = proofLinks402.map((_, j) => linkViewsIn402[o.id]?.[j] ?? String(perLink402[j] || "")); arr[i402] = e.target.value; setLinkViewsIn402({ ...linkViewsIn402, [o.id]: arr }); }} />
                      <span className="adm308-muted">{perLink402[i402] === null ? ERR309["views-parse338"] : `= ${viewsEcho338(perLink402[i402] || 0)} views`}</span></label>))}
                  <label>Counted views / গণনা করা ভিউ (১.৫ লাখ · 1.5M · 15 lakh · 1,500,000)
                    <input className="input" type="text" inputMode="text" autoComplete="off"
                      aria-label="Counted views, lakh Bangla digits or M allowed"
                      placeholder="১.৫ লাখ / 1.5M / 1,500,000"
                      value={proofLinks402.length ? String(views) : (viewsIn[o.id] ?? (o.countedViews || ""))}
                      disabled={proofLinks402.length > 0}
                      onChange={(e) => setViewsIn({ ...viewsIn, [o.id]: e.target.value })} />
                    <span className="adm308-muted">{viewsParseErr338 ? ERR309["views-parse338"]
                      : `= ${viewsEcho338(views)} views`}</span></label>
                  <label>Amount (USD) — suggested ${suggested.toFixed(2)} · cap {capCents309 > 0 ? money308(capCents309) : "unknown"}
                    <input className="input" type="number"
                      inputMode="decimal" min="0" step="0.01" placeholder={suggested.toFixed(2)}
                      value={amtIn[o.id] ?? ""} onChange={(e) => setAmtIn({ ...amtIn, [o.id]: e.target.value })} />
                    <span className="adm308-muted">{capCents309 > 0
                      ? `${money308(amtCents338)} of ${money308(capCents309)} cap · ${money308(Math.max(0, capCents309 - amtCents338))} cap left`
                      : "cap unknown — override confirm will ask"}</span></label>
                  <label>FX for ৳ echo only (৳ per $1, optional, not saved) / শুধু টাকা দেখার জন্য
                    <input className="input" type="number" inputMode="decimal" min="0" step="0.01"
                      placeholder="e.g. 122.50" aria-label="FX rate for taka echo only"
                      value={fxIn338[o.id] ?? ""} onChange={(e) => setFxIn338({ ...fxIn338, [o.id]: e.target.value })} />
                    <span className="adm308-muted">{fx338 > 0
                      ? `≈ ${bdtEcho322(Math.round(amt * fx338 * 100))} at your rate — display only, receipt FX is entered at payout`
                      : "—"}</span></label>
                  <label className="adm308-wide">Internal note (admin only, promoter never sees) / ভেতরের নোট<input className="input"
                    value={notes[o.id] || ""} onChange={(e) => setNotes({ ...notes, [o.id]: e.target.value })}
                    placeholder="e.g. views checked on live link" /></label>
                  <label className="adm308-wide">Revision reason (promoter sees this) / revision কারণ<input className="input"
                    value={revNotes362[o.id] || ""} onChange={(e) => setRevNotes362({ ...revNotes362, [o.id]: e.target.value })}
                    placeholder="e.g. logo too small, fix placement" />
                    <span className="adm308-muted">{(revNotes362[o.id] || "").trim().length}/500{(revNotes362[o.id] || "").trim().length > 500 ? " — over limit, shorten / সীমার বেশি, ছোট করুন" : ""}{o.revisionHistory387?.length ? ` · 🔁 ${o.revisionHistory387.length} revision(s) already` : ""}</span></label>
                  {!!o.revisionHistory387?.length && <details className="adm308-wide"><summary className="adm308-muted" style={{ cursor: "pointer", minHeight: 48 }}>🔁 Revision history ({o.revisionHistory387.length}) / আগের revision</summary>
                    {o.revisionHistory387.map((h388, i388) => <div key={i388} className="adm308-muted">#{i388 + 1} · {h388.at ? dateTimeDhaka380(h388.at) : ""} · amount held {money308(h388.amountCents)} · from {h388.prevStatus} — {h388.note}</div>)}</details>}
                </div>
                {!o.proofLink && !o.proof?.liveLink && <p className="adm308-muted">No proof submitted yet. / এখনো প্রমাণ জমা হয়নি।</p>}
                {amtCents338 <= 0 && (o.proofLink || o.proof?.liveLink) && <p className="adm308-muted">⛔ Approve blocked: amount is $0.00 — enter counted views / amount first. / টাকা $0 — আগে views/amount লিখুন।</p>}
                <div className="adm308-acts">
                  <button className="btn btn-lime" disabled={!!busy || offline329 || verdictBlock338 || amtCents338 <= 0 || !proofUrl338 || !allTicks402r25} title={offline329 ? ERR309["offline329"] : amtCents338 <= 0 ? ERR309["approve-amount-zero362"] : !allTicks402r25 ? "Tick the full verify checklist first / আগে checklist-এর সব tick দিন" : undefined} onClick={async () => {
                    if (!Number.isFinite(views) || views < 0 || !Number.isFinite(amt) || amt < 0) { setResult362({ ok: false, text: "Failed: " + ERR309["invalid-views-amount"] }); return; } // i313 NaN never reaches store
                    // i398 approve ALWAYS confirms with every figure
                    // i402r13 nonstandard logo placement/duration is
                    // repeated IN the confirm (standard: upper-left,
                    // full duration) — approving pays despite it.
                    // i402r26 absent/not-recorded placement warns too
                    const placementWarn402r13 = !place402r26.standard
                      ? `\n⚠️ Logo placement: ${placeLabel402r26} — standard is upper-left, full duration. Approving pays despite this (typed override will be asked). / Logo standard (upper-left, full duration) রেকর্ড নেই — তবু approve করলে টাকা ছাড়বে।`
                      : "";
                    if (!await confirm309(`✔ Approve proof?\nPromoter: ${o.creatorUsername ? "@" + o.creatorUsername : o.creatorUid} · Campaign: ${o.campaignTitle || o.title}\nAmount ${money308(amtCents338)} · counted views ${viewsEcho338(views)} · cap ${capCents309 > 0 ? money308(capCents309) : "unknown"} · already paid ${money308(paidCents311)} · remaining after approve ${money308(Math.max(0, amtCents338 - paidCents311))}${placementWarn402r13}\n/ Approve করবেন?`)) return;
                    if (dup338.length && !await confirm309(`⚠️ Same proof link is on ${dup338.length} other order(s). Approve anyway? One post must not be paid twice. / একই প্রমাণ লিংক অন্য অর্ডারে আছে — তবু approve করবেন?`)) return; // i338 duplicate guard
                    if (proofUrl338 && weakLink402r36 && !await confirm309(`⚠️ Shortlink proof — post id hidden, long-form duplicate would not auto-block. You opened it and verified this exact post? Approve ${money308(amtCents338)} anyway? / Shortlink — খুলে এই পোস্টটাই যাচাই করেছেন? ${money308(amtCents338)} approve করবেন?`)) return; // i379 weak fingerprint
                    if (overExpected338 && !await confirm309(`⚠️ Counted views ${viewsEcho338(views)} are over 3x expected ${viewsEcho338(expected338)}. You re-checked the live post? Approve anyway? / ভিউ আশার ৩ গুণের বেশি — লাইভ পোস্ট আবার দেখেছেন?`)) return; // i338 >3x guard
                    if (paidCents311 > 0 && Math.round(amt * 100) > centsOf250(o) && !await confirm309(`This order already paid out ${money308(paidCents311)}. Increase its amount to ${money308(Math.round(amt * 100))}?`)) return;
                    if (suggested > 0 && Math.abs(amt - suggested) > Math.max(0.01, suggested * 0.1) && !await confirm309(`Amount $${amt.toFixed(2)} differs from views×rate suggestion $${suggested.toFixed(2)}. Continue?`)) return; // i314 extra-zero typo guard
                    const capOverride311 = capCents309 <= 0 && amt > 0;
                    // i375 unknown cap = no ceiling exists, so a plain
                    // OK tap is not enough: owner types the exact USD
                    // amount, seeing amount + views + rate together.
                    if (capOverride311) {
                      const typed375 = await prompt397(
                        `⛔ Per-promoter cap is UNKNOWN — no ceiling protects this approve.\nAmount: ${money308(amtCents338)} · Counted views: ${viewsEcho338(views)} · Rate: $${o.ratePerMillion ?? "—"}/1M · Suggested: $${suggested.toFixed(2)}\nType the exact amount in USD to approve (e.g. ${(amtCents338 / 100).toFixed(2)}):\n/ Cap অজানা — approve করতে ঠিক amount-টা USD-তে লিখুন:`, "");
                      if (typed375 === null || Math.round(Number(typed375) * 100) !== amtCents338) {
                        setResult362({ ok: false, text: "Approve cancelled — typed amount did not match " + money308(amtCents338) + ". Nothing saved. / Approve বাতিল — লেখা amount মেলেনি, কিছু সেভ হয়নি।" });
                        return;
                      }
                    }
                    act("order.proof.approve" + (capOverride311 ? ".cap-override" : ""), o.id,
                    () => withDupOverride377((dupReason377) => withRateOverride402r14((rateReason402r14) => withAuthorPlacement402r25((authorReason402r25, placementReason402r25) => setCountedViews308(o, Math.floor(views), Math.round(amt * 100), notes[o.id] || "", true, capCents309, capOverride311, dupReason377, rateReason402r14,
                      { proofLinkViews402: proofLinks402.length ? perLink402.map((v) => v || 0) : undefined,
                        authorOverrideReason402r25: authorReason402r25,
                        placementOverrideReason402r25: placementReason402r25,
                        attestation402r25: `author+logo+competitor+views ticked; author=${author402r25?.state || "unknown"} ${author402r25?.proofChannel || ""}`,
                        expectedPrev402r25: { amountCents: centsOf250(o),
                          countedViews: o.countedViews || 0, status: o.status },
                        expectedNote402r44: o.adminNote319 }), // i402r44 seen note CAS
                      prompt397), prompt397), prompt397), // i402r25 author/placement/attestation/CAS
                    { uid: o.creatorUid, icon: "✅", text: `Proof approved for "${o.campaignTitle || o.title}" — ${money308(Math.round(amt * 100))} is now in your available balance.`, href: "/dashboard/payment" }, `${Math.floor(views)} views, ${money308(Math.round(amt * 100))}`); }}>
                    ✔ Approve {money308(amtCents338)} · {viewsEcho338(views)} views</button>
                  {/* i375 views-only truly leaves amountCents untouched
                      (saved amount passed back verbatim); amount input,
                      cap and suggestion guards belong to Approve only. */}
                  <button className="btn btn-ghost" disabled={!!busy || viewsParseErr338 || decreased338} onClick={async () => {
                    if (!Number.isFinite(views) || views < 0) { setResult362({ ok: false, text: "Failed: " + ERR309["invalid-views-amount"] }); return; } // i313
                    if (overExpected338 && !await confirm309(`⚠️ Counted views ${viewsEcho338(views)} are over 3x expected ${viewsEcho338(expected338)}. Save anyway? / ভিউ আশার ৩ গুণের বেশি — তবু সেভ করবেন?`)) return; // i338 >3x guard
                    act("order.views.update", o.id,
                    // i402r26 views-only carries the CAS snapshot +
                    // proof/status whitelist in store; stale tab throws
                    () => setCountedViews308(o, Math.floor(views), centsOf250(o), notes[o.id] || "", false, capCents309, false, "", "",
                      { proofLinkViews402: proofLinks402.length ? perLink402.map((v) => v || 0) : undefined,
                        expectedPrev402r25: { amountCents: centsOf250(o),
                          countedViews: o.countedViews || 0,
                          status: o.status },
                        expectedNote402r44: o.adminNote319 }), // i402r44 seen note CAS // i402m views-only never writes amount (store)
                    undefined, `${Math.floor(views)} views, amount unchanged ${money308(centsOf250(o))}`);
                  }}>
                    Save views only · amount stays {money308(centsOf250(o))}</button>
                  <button className="btn btn-ghost" disabled={!!busy || offline329 || !revisionPlan387(o.status, revNotes362[o.id] || "").ok}
                    title={!revisionPlan387(o.status, "ok reason").ok ? `Revision only from submitted proof — this order is "${o.status}" / শুধু submitted proof থেকে revision` : (revNotes362[o.id] || "").trim().length < 3 ? "Write the revision reason first (promoter sees it) / আগে revision কারণ লিখুন" : (revNotes362[o.id] || "").trim().length > 500 ? "Revision reason over 500 — shorten / কারণ ছোট করুন" : undefined}
                    onClick={async () => { if (!await confirm309(`Request revision on "${o.campaignTitle || o.title}"?\nAmount ${money308(centsOf250(o))} · counted views ${(o.countedViews || 0).toLocaleString("en-US")} · cap ${capCents309 > 0 ? money308(capCents309) : "unknown"} · revision #${(o.revisionHistory387?.length || 0) + 1}\nReason sent: ${(revNotes362[o.id] || "").trim()}\n/ Revision চাইবেন?`)) return; act("order.revision", o.id,
                    () => requestRevision308(o.id, revNotes362[o.id] || ""),
                    { uid: o.creatorUid, icon: "🔁", text: revisionNotice388({ title: o.campaignTitle || o.title, reason: revNotes362[o.id] || "", amountCents: centsOf250(o), countedViews: o.countedViews || 0, capCents: capCents309, revisionNo: (o.revisionHistory387?.length || 0) + 1 }), href: "/dashboard/my-work?view=orders" }); }}>
                    🔁 Request revision</button>
                </div></>}
              {paid && <p className="adm308-muted">Paid — views/amount locked.</p>}
            </div>;
          })}
          <Skeleton329 name="orders" /><QueueFooter329 name="orders" count={orders.length} />
          {tabReady329 && q.trim() && orders.length > 0 && !orders.filter(matchOrder380).length && <p className="adm308-muted">No orders match “{q}”.</p>}
          {tabReady329 && pageMeta329.orders?.loaded && !orders.length && <p className="adm308-muted">No orders yet.</p>}
        </div>}

        {tab === "payouts" && <div className="panel"><h3>Payout requests</h3>
          <div className="adm308-kpis">
            <div className="adm308-kpi"><b>{kpi329(stats.pendingPayoutCount)}</b>{" "}<span>Waiting</span></div>
            <div className="adm308-kpi"><b>{kpiMoney329(stats.pendingPayoutCents)}</b>{" "}<span>Pending total</span></div>
            <div className="adm308-kpi"><b>{kpiMoney329(stats.paidTotal)}</b>{" "}<span>Paid (receipts recorded)</span></div>
            <div className="adm308-kpi"><b>{kpi329(pageMeta329.payouts?.total ?? null)}</b>{" "}<span>All requests</span></div>
            {/* i368 failed + method pending/paid (aggregates, all requests) */}
            <div className="adm308-kpi"><b>{money345?.payoutFailed != null ? money345.payoutFailed.toLocaleString("en-US") : "—"}</b>{" "}<span>Failed payouts / Failed সংখ্যা</span></div>
            <div className="adm308-kpi"><b>{money345?.payoutFailedGross != null ? money308(money345.payoutFailedGross) : "—"}</b>{" "}<span>Failed gross / Failed মোট</span></div>
            <div className="adm308-kpi"><b>{money345?.payoutFailedPaid != null ? money308(money345.payoutFailedPaid) : "—"}</b>{" "}<span>Failed: already sent / Failed-এ পাঠানো</span></div>
            <div className="adm308-kpi"><b>{money345?.payoutFailedReturned != null ? money308(money345.payoutFailedReturned) : "—"}</b>{" "}<span>Failed: returned / ফেরত গেছে</span></div>
            <div className="adm308-kpi"><b>{money345?.bkashPending != null ? money308(money345.bkashPending) : "—"}</b>{" "}<span>bKash pending</span></div>
            <div className="adm308-kpi"><b>{money345?.nagadPending != null ? money308(money345.nagadPending) : "—"}</b>{" "}<span>Nagad pending</span></div>
            <div className="adm308-kpi"><b>{money345?.binancePending != null ? money308(money345.binancePending) : "—"}</b>{" "}<span>Binance pending</span></div>
            <div className="adm308-kpi"><b>{money345?.bkashPaid != null ? money308(money345.bkashPaid) : "—"}</b>{" "}<span>bKash paid</span></div>
            <div className="adm308-kpi"><b>{money345?.nagadPaid != null ? money308(money345.nagadPaid) : "—"}</b>{" "}<span>Nagad paid</span></div>
            <div className="adm308-kpi"><b>{money345?.binancePaid != null ? money308(money345.binancePaid) : "—"}</b>{" "}<span>Binance paid</span></div>
            {/* i368 BDT paid from loaded receipts only (nested receipts cannot aggregate) */}
            <div className="adm308-kpi"><b>{bdtEcho322(payouts.reduce((s, p) => s + (p.receipts322 || []).filter((r) => r.method !== "Binance").reduce((x, r) => x + r.bdtPaisa, 0), 0))}</b>{" "}
              <span>BDT paid, loaded receipts ({payouts.length}{pageMeta329.payouts?.total != null ? `/${pageMeta329.payouts.total}` : ""}{pageMeta329.payouts?.hasMore ? ", truncated — Load more" : ""}) / টাকা পেইড (লোড করা রসিদ)</span></div>
          </div>
          <div className="adm308-acts" style={{ marginBottom: 12 }}>
            {!run338
              ? <button className="btn btn-lime" disabled={!runFlat338.length} onClick={async () => {
                  if (pageMeta329.payouts?.hasMore && !await confirm309(
                    `Payout queue is truncated: loaded ${payouts.length} of ${pageMeta329.payouts.total ?? "?"} — this run covers only the ${runFlat338.length} loaded waiting. Load more first for a fuller run, or start with loaded only? / Queue truncated — শুধু loaded দিয়ে run শুরু করবেন?`)) return; // i398
                  // i388 keep still-valid persisted ticks (refresh
                  // recovery); stale-fingerprint ticks drop at render
                  const ids388 = runFlat338.map((x) => x.id);
                  const kept388 = Object.fromEntries(Object.entries(check338)
                    .filter(([id388]) => ids388.includes(id388)));
                  setQ(""); setCheck338(kept388); setRunIds338(ids388); setRun338(true);
                  persistRun388(ids388, kept388);
                }}>▶ Payout run / পেআউট রান ({" "}{runFlat338.length}{" "}waiting · bKash → Nagad → Binance)</button>
              : <button className="btn btn-ghost" disabled={!!busy} onClick={async () => {
                  // i390 exit wipes ticks+snapshot: confirm while
                  // anything is unpaid/unknown (mis-tap = lost run)
                  if ((runProg390.waiting || runProg390.unknown
                      || Object.keys(check338).length)
                    && !await confirm309(`Exit payout run? ${runProg390.paid}/${runProg390.total} paid · ${runProg390.waiting} waiting (${money308(runProg390.waitingCents)})${runProg390.failed ? ` · ${runProg390.failed} failed (${money308(runProg390.failedCents)})` : ""}${runProg390.unknown ? ` · ${runProg390.unknown} unknown (not in loaded queue)` : ""}. Checklist ticks will be cleared. / রান বন্ধ করবেন? Tick মুছে যাবে।`)) return;
                  setRun338(false);
                  setCheck338({}); setRunIds338([]);
                  try { localStorage.removeItem(RUN_KEY388); } catch {} }}>✖ Exit run / রান বন্ধ</button>}
            <label className="adm308-muted">CSV status
              <select className="input" aria-label="CSV status filter" value={csvFilter338.status}
                onChange={(e) => setCsvFilter338({ ...csvFilter338, status: e.target.value })}>
                <option value="all">All</option><option value="pending">Pending</option>
                <option value="paid">Paid</option><option value="failed">Failed</option></select></label>
            <label className="adm308-muted">CSV method
              <select className="input" aria-label="CSV method filter" value={csvFilter338.method}
                onChange={(e) => setCsvFilter338({ ...csvFilter338, method: e.target.value })}>
                <option value="all">All</option><option value="bKash">bKash</option>
                <option value="Nagad">Nagad</option><option value="Binance">Binance</option></select></label>
            <button className="btn btn-ghost" disabled={!payoutCsv338(payouts, csvFilter338).count} onClick={downloadCsv308}>⬇ Export CSV masked ({" "}{payoutCsv338(payouts, csvFilter338).count}{" "}rows{pageMeta329.payouts?.total ? ` · loaded ${payouts.length} of ${pageMeta329.payouts.total}` : ""})</button>
            <button className="btn btn-ghost" disabled={!displayPayouts338.length} onClick={() => window.print()}>🖨 Print / প্রিন্ট</button>{/* i382 print CSS: amounts/accounts as shown, no nav/buttons */}
          </div>
          {run338 && <div className="adm308-card">
            <b>▶ Payout run / পেআউট রান — {pageMeta329.payouts?.loaded ? `${runProg390.paid}/${runProg390.total} paid · ${runProg390.waiting} waiting (${money308(runProg390.waitingCents)})${runProg390.failed ? ` · ⚠️ ${runProg390.failed} failed (${money308(runProg390.failedCents)} returned)` : ""}${runProg390.unknown ? ` · ⚠️ ${runProg390.unknown} unknown — not in loaded queue, NOT counted done` : ""}${runProg390.other ? ` · ${runProg390.other} other-status` : ""}` : `${runIds338.length} in run · queue loading… / লোড হচ্ছে`}</b>
            <span className="adm308-muted"> · ticks saved on this device / tick এই ডিভাইসে সেভ থাকে</span>
            <div className="adm338-progress" role="progressbar" aria-valuenow={pageMeta329.payouts?.loaded ? runDone338 : 0}
              aria-valuemin={0} aria-valuemax={runIds338.length}>
              <i style={{ width: `${runIds338.length && pageMeta329.payouts?.loaded ? Math.round(runDone338 / runIds338.length * 100) : 0}%` }} /></div>
            <div className="adm308-muted">
              {runGroupsScoped390.length
                ? runGroupsScoped390.map((g) => `${g.method}: ${g.items.length} waiting · ${money308(g.remainingCents)}`).join(" · ")
                : runProg390.unknown
                  ? `⚠️ ${runProg390.unknown} run item(s) not in loaded queue — Load more / Refresh before calling this run complete. / রান শেষ বলার আগে Load more/Refresh করুন।`
                  : "🎉 Nothing waiting in this run — run complete. / এই রানে কিছু বাকি নেই — রান শেষ।"}
              {runNew390.length ? <><br />🆕 {runNew390.length} new waiting ({money308(runNew390.reduce((x, y) => x + payoutRemainingCents322(y), 0))}) arrived after run start — not in this run; Exit + restart to include. / রান শুরুর পর নতুন এসেছে — এই রানে নেই।</> : null}
              {pageMeta329.payouts?.hasMore ? <><br />⚠️ More requests are not loaded yet — Load more below, then restart the run to include them. / আরও রিকোয়েস্ট লোড হয়নি — Load more করে রান আবার শুরু করুন।</> : null}
            </div>
            <div className="adm308-acts">
              {nextRunId338 && <button className="btn btn-lime" onClick={() => {
                // i392 a search typed mid-run can hide the next row:
                // clear it instead of a dead tap, then scroll
                if (!document.getElementById("adm329-pay-" + nextRunId338))
                  setQ("");
                setTimeout(() => document.getElementById(
                  "adm329-pay-" + nextRunId338)
                  ?.scrollIntoView({ block: "center", behavior: "smooth" }), 0);
              }}>▶ Go to next / পরেরটায় যান</button>}
              <button className="btn btn-ghost" onClick={async () => {
                const text338 = payoutRunSummary338(payouts.filter((x) => runIds338.includes(x.id)), runDone338, runIds338.length) // i390 run-scoped summary
                  + (runProg390.failed ? `\nFailed in run: ${runProg390.failed} · $${(runProg390.failedCents / 100).toFixed(2)} returned` : "")
                  + (runProg390.unknown ? `\nUnknown (not in loaded queue): ${runProg390.unknown}` : "")
                  + (runNew390.length ? `\nNew waiting not in run: ${runNew390.length} · $${(runNew390.reduce((x, y) => x + payoutRemainingCents322(y), 0) / 100).toFixed(2)}` : "")
                  + `\nPaid in run (loaded): ${runProg390.paid} · $${(runProg390.paidCents / 100).toFixed(2)} sent`
                  + (pageMeta329.payouts?.hasMore ? `\n⚠️ Queue truncated: loaded ${payouts.length} of ${pageMeta329.payouts.total ?? "?"} — remaining may understate` : "")
                  + (q.trim() ? `\nSearch filter active: "${q.trim()}" (summary is full run)` : "");
                try { if (navigator.share) { await navigator.share({ text: text338 }); return; } throw new Error("no-share"); }
                catch (e398) { if ((e398 as Error)?.name === "AbortError") {
                    setResult362({ ok: true, text: "Share cancelled — nothing copied. / Share বাতিল — কিছু কপি হয়নি।" }); return; }
                  copyText338(text338, "Run summary (masked)"); } // i398
              }}>📤 Share / copy summary (masked)</button>
              <button className="btn btn-ghost" onClick={async () => { if (!await confirm309("Reset all checklist ticks in this run? / সব tick মুছবেন?")) return;
                setCheck338({}); persistRun388(runIds338, {}); }}>↺ Reset ticks / tick মুছুন</button>
            </div>
          </div>}
          {/* i339 (1.2) safe bulk: processing ONLY — recording payment
              (mark-paid) is NEVER bulk; every payment keeps its own
              TrxID receipt sheet, one by one. */}
          {!run338 && (() => { const eligible339 = oldestFirst339(payouts.filter(matchPayout380).filter((p) => // i371 search-hidden never bulk-eligible
              payoutStatus98(p.status) === "pending"
              && p.status.toLowerCase() !== "processing"));
            const chosen339 = eligible339.filter((p) => (sel339.payouts || []).includes(p.id));
            return eligible339.length > 0 && <div className="adm339-bulkbar" data-bulkbar384="payouts">
              <b>⏳ Bulk processing / একসঙ্গে processing</b>
              <span className="adm308-muted"> · {chosen339.length}/{eligible339.length} selected / সিলেক্ট করা{(sel339.payouts || []).length > chosen339.length ? ` · ⚠️ ${(sel339.payouts || []).length - chosen339.length} more selected but hidden by search/filter — not in this action` : ""}{pageMeta329.payouts?.hasMore ? ` · ⚠️ loaded ${payouts.length} of ${pageMeta329.payouts.total ?? "?"} only — Load more below for the rest / শুধু লোড করা` : ""}</span>
              <div className="adm308-acts">
                <button className="btn btn-ghost" data-bulkselect384="1" disabled={!!busy || offline329}
                  onClick={() => setSel339((m) => ({ ...m,
                    payouts: eligible339.slice(0, BULK_CAP339).map((p) => p.id) }))}>
                  Select oldest {Math.min(BULK_CAP339, eligible339.length)} / পুরনো {Math.min(BULK_CAP339, eligible339.length)}টি সিলেক্ট</button>
                <button className="btn btn-purple" disabled={!!busy || offline329 || !chosen339.length}
                  onClick={() => bulkAct339("processing", "payouts",
                    chosen339.map((p) => ({ id: p.id,
                      label: `${money308(payoutRemainingCents322(p))} ${p.method} ${maskAccount322(p.account)}` })),
                    (id) => updatePayoutStatus98(id, "processing", { claimSession402 }))}>
                  ⏳ Mark processing ({chosen339.length}) / processing করুন</button>
                {!!chosen339.length && <button className="btn btn-ghost" disabled={!!busy}
                  onClick={(e) => { e.currentTarget.closest("[data-bulkbar384]")?.querySelector<HTMLElement>("[data-bulkselect384]")?.focus({ preventScroll: true }); setSel339((m) => ({ ...m, payouts: [] })); }}>Clear / বাদ দিন</button>}
              </div></div>; })()}
          {displayPayouts338.map((p, idx338) => {
            const st = payoutStatus98(p.status);
            const u = users.find((x) => x.uid === p.ownerUid);
            const paid322 = payoutPaidCents322(p), remain322 = payoutRemainingCents322(p);
            // i324 (0.1) declared vs recomputed integrity from loaded
            // orders+payouts+counter; truncated queues never hard-block
            // the button (the store transaction recomputes fresh).
            const integ324 = payoutIntegrity324({ declaredGrossCents: p.grossCents234,
              counterCents: u?.payoutReservedCents234,
              orders: orders.filter((o) => o.creatorUid === p.ownerUid),
              payouts: payouts.filter((x) => x.ownerUid === p.ownerUid),
              thisRemainingCents: st === "pending" ? remain322 : 0 });
            const gross311 = integ324.recomputedGrossCents, held311 = integ324.heldCents;
            const avail311 = integ324.availableCents;
            const truncated324 = trunc311.includes("orders") || trunc311.includes("payouts");
            const mismatch324 = st === "pending" && integ324.mismatch && !truncated324; // i324 hard block, no override
            const over311 = mismatch324;
            const cool324 = coolingOf324(p.ownerUid); // i324 (0.5)
            const changedBeforeWithdraw324 = !!(u?.walletChangedAt324 && p.createdAt
              && u.walletChangedAt324 > p.createdAt);
            const savedNum324 = u?.walletNums324?.[p.method] || "";
            const accountDiffers324 = !!savedNum324 // i402r29 canonical: +880… = 01… same wallet, no false differs
              && canonicalWallet385(savedNum324) !== canonicalWallet385(p.account);
            // i338 (1.4) run checklist: copy + name + amount ticks gate
            // opening the receipt sheet in run mode (sheet itself, with
            // TrxID/name-match/last-3, can never be skipped).
            const chkRaw388 = check338[p.id];
            const chkValid388 = runCheckValid388(chkRaw388, p.method, remain322, p.account, p.holderName || ""); // i402r8
            const chk338: Partial<RunCheck388> = chkValid388 ? chkRaw388! : {}; // i388 changed amount/account = ticks invalid
            const chkDone338 = !run338 || !!(chk338.copied && chk338.name && chk338.amount);
            const group338 = runGroupsScoped390.find((g) => g.method === (p.method || "Unknown")); // i390 run-scoped group totals
            // i362 preflight: hold / suspended / integrity disable Pay
            // WITH the reason on the card; cooling warns (override in
            // sheet); unknown preflight is shown, never faked clean.
            const hold362 = preflight362?.holds[p.ownerUid || ""];
            const ledger362 = preflight362?.ledgers[p.ownerUid || ""];
            const preflightBlock362: string[] = st !== "pending" ? [] : [
              ...(hold362 ? ["⛔ Payout hold ON / payout hold চালু"] : []),
              ...(u?.suspended ? ["⛔ Promoter suspended / সাসপেন্ড করা"] : []),
              ...(mismatch324 ? ["⛔ Integrity mismatch / হিসাব মিলছে না"] : []),
              ...(kill324.payouts ? ["⛔ Kill switch: payouts paused / পেআউট বন্ধ"] : []),
              ...(offline329 ? ["📴 Offline / অফলাইন"] : []),
              ...(lookupFail371.includes("payouts") ? ["⚠️ Lookup failed — refresh / Lookup ব্যর্থ"] : []), // i371 no blind pay
              ...(run338 && !chkDone338 ? ["⏳ Run checklist ticks pending / checklist বাকি"] : [])];
            const showGroup338 = run338 && (idx338 === 0
              || (displayPayouts338[idx338 - 1].method || "Unknown") !== (p.method || "Unknown"));
            return <div key={p.id}>
              {showGroup338 && <h4 className="adm338-group">{p.method || "Unknown"} — {group338?.items.length ?? 0} waiting · {money308(group338?.remainingCents ?? 0)} remaining / বাকি</h4>}
            <div className={`adm308-card ${item329 === p.id ? "adm329-hit" : ""} ${run338 && p.id === nextRunId338 ? "adm338-next" : ""} ${st === "pending" ? stripe339("payout", p.createdAt) : ""}`} id={`adm329-pay-${p.id}`}>
              {!run338 && st === "pending" && p.status.toLowerCase() !== "processing" &&
                <input type="checkbox" className="adm339-check" style={{ marginRight: 8 }}
                  aria-label={`Select payout ${money308(remain322)} ${p.method} ${maskAccount322(p.account)} for bulk processing`}
                  checked={(sel339.payouts || []).includes(p.id)}
                  onChange={(e) => toggleSel339("payouts", p.id, e.target.checked)} />}
              <b>{p.amountKnown402r25 === false ? "Unknown / অজানা" : money308(centsOf250(p))}</b> <SB329 status={p.status} /><ItemLink329 id={p.id} />
              {st === "pending" && <> <AgeChip339 kind="payout" createdAt={p.createdAt} /></>}
              {run338 && p.id === nextRunId338 && <span className="badge green">▶ Next / পরেরটা</span>}
              {paid322 > 0 && st !== "paid" && <span className="badge amber">আংশিক পেইড · Partially paid</span>}
              {u?.suspended && <span className="badge red">⛔ Suspended / সাসপেন্ড</span>}
              <DupBadge402 uid={p.ownerUid || ""} />
              {cool324.cooling && <span className="badge amber">🧊 Wallet changed {ageText324(cool324.ageMs)} — cooling 48h / ওয়ালেট বদলেছে, cooling চলছে</span>}
              {!cool324.cooling && u?.walletChangedAt324 && <span className="badge">Wallet changed {ageText324(cool324.ageMs)}</span>}
              {changedBeforeWithdraw324 && <span className="badge amber">⚠️ Wallet changed after this request / রিকোয়েস্টের পর ওয়ালেট বদলেছে</span>}
              {accountDiffers324 && <span className="badge amber">⚠️ Account differs from current saved wallet / সংরক্ষিত ওয়ালেট থেকে আলাদা</span>}
              {/* i339 (1.2) account masked by default in every row;
                  reveal is a deliberate tap (audited), copy still works
                  masked, and the receipt sheet shows it at pay moment. */}
              <div className="adm308-muted">{p.method} · {reveal339[p.id]
                ? <><span className="adm402-screenonly">{groupAccount322(p.account)}</span><span className="adm402-printonly">{maskAccount322(p.account)} (masked)</span></>
                : `${maskAccount322(p.account)} (masked / masked আছে)`}
                <button type="button" className="btn btn-ghost adm339-reveal"
                  aria-pressed={!!reveal339[p.id]}
                  aria-label={`${reveal339[p.id] ? "Hide" : "Reveal"} ${p.method} account ${maskAccount322(p.account)}`}
                  onClick={async () => { const next339 = !reveal339[p.id];
                    // i380 reveal only AFTER remote audit succeeds
                    if (next339 && !await auditSensitive380(
                      "payout.account-reveal339", p.id,
                      `${p.method} ${maskAccount322(p.account)}`)) return;
                    setReveal339((m) => ({ ...m, [p.id]: next339 })); }}>
                  {reveal339[p.id] ? "🙈 Hide / লুকান" : "👁 Reveal / দেখুন"}</button>
                <button type="button" className="btn btn-ghost adm339-reveal"
                  aria-label={`Copy ${p.method} account ${maskAccount322(p.account)}`}
                  onClick={() => copyAccount380(p)}>
                  📋 Copy / কপি</button>
                {p.holderName ? ` · ${p.holderName}` : ""}
                <br />Promoter: {u ? `${u.name}${u.username ? " (@" + u.username + ")" : ""}` : p.ownerUid}
                {p.reference ? ` · Ref ${p.reference}` : ""}{p.createdAt ? ` · ${dateDhaka380(p.createdAt)}` : ""}
                {paid322 > 0 && <><br /><b>Paid so far / এখন পর্যন্ত পেইড: {money308(paid322)} · Remaining / বাকি: {money308(remain322)}</b></>}
              </div>
              <div className="adm324-grid">
                <div className="adm324-cell"><span>Declared gross (request snapshot) / ঘোষিত gross</span>{" "}
                  <b>{integ324.declaredGrossCents === null ? "— (legacy)" : money308(integ324.declaredGrossCents)}</b></div>
                <div className="adm324-cell"><span>Recomputed gross (orders) / পুনঃহিসাব gross</span>{" "}
                  <b>{money308(gross311)}</b></div>
                <div className="adm324-cell"><span>Held+paid payouts · counter {integ324.counterCents === null ? "—" : money308(integ324.counterCents)}</span>{" "}
                  <b>{money308(held311)}</b></div>
                <div className="adm324-cell"><span>Recomputed available for remainder / বাকির জন্য available</span>{" "}
                  <b>{money308(avail311)}</b></div>
                <div className="adm324-cell"><span>Ledger gross (anchor) / ledger gross</span>{" "}
                  <b>{!preflight362 ? "…" : !preflight362.ok ? "unknown" : ledger362 ? money308(ledger362.grossCents) : "— none"}</b></div>
                <div className="adm324-cell"><span>Ledger held (anchor) / ledger held</span>{" "}
                  <b>{!preflight362 ? "…" : !preflight362.ok ? "unknown" : ledger362 ? money308(ledger362.heldCents) : "— none"}</b></div>
              </div>
              {st === "pending" && preflight362 && !preflight362.ok &&
                <div className="adm324-warn">⚠️ Preflight (hold/ledger) could not load — unknown, not clean. Payment transaction still re-checks hold/integrity. / Preflight লোড হয়নি — অজানা।</div>}
              {preflightBlock362.length > 0 &&
                <div className="adm308-err" role="alert" style={{ marginTop: 10 }}>
                  Pay disabled / পেমেন্ট বন্ধ: {preflightBlock362.join(" · ")}</div>}
              {st === "pending" && cool324.cooling &&
                <div className="adm324-warn">🧊 Cooling 48h — Pay opens the sheet, override reason required there. / Cooling চলছে — sheet-এ override কারণ লাগবে।</div>}
              {mismatch324 && <div className="adm308-err" role="alert" style={{ marginTop: 10 }}>
                ⛔ <b>Integrity mismatch — payment HARD-BLOCKED, no override.</b> {integ324.reasons.join(" · ")}
                {integ324.counterDriftCents !== null && integ324.counterDriftCents !== 0
                  ? ` · counter drift ${money308(Math.abs(integ324.counterDriftCents))}` : ""}
                <br />Investigate, or mark failed so the promoter can re-request. / হিসাব মিলছে না — পেমেন্ট সম্পূর্ণ বন্ধ, override নেই। খতিয়ে দেখুন অথবা failed করুন।</div>}
              {st === "pending" && integ324.mismatch && truncated324 &&
                <div className="adm324-warn">⚠️ Queue truncated — integrity rechecked inside the payment transaction. / কিউ truncated — পেমেন্টের সময় আবার যাচাই হবে।</div>}
              <div className="adm308-muted">
                {(p.receipts322 || []).map((r, i) => <span key={i}><br />🧾 Receipt {i + 1}: TrxID {r.trxId} · {money308(r.usdCents)} · {r.method === "Binance" && r.fxRate === 1 ? "Binance USD (no BDT sent)" : `${bdtEcho322(r.bdtPaisa)} @ FX ${r.fxRate}`} · {r.method} · {dateTimeDhaka380(r.paidAt)}</span>)}
                {st === "paid" && !(p.receipts322 || []).length && <><br />🧾 Receipt not recorded (paid before the receipt system) / রসিদ রেকর্ড নেই (রসিদ সিস্টেমের আগে পেইড)</>}
              </div>
              {run338 && st === "pending" && chkRaw388 && !chkValid388 &&
                <div className="adm324-warn" role="alert">⚠️ Checklist ticks reset — amount/account changed since they were ticked. Re-check {money308(remain322)} {p.method} {maskAccount322(p.account)}. / Amount/account বদলেছে — আবার যাচাই করুন।</div>}
              {run338 && st === "pending" && <div style={{ marginTop: 10 }}>
                <div className="adm308-acts" style={{ marginTop: 0 }}>
                  <button className="btn btn-ghost" onClick={async () => {
                    // i380 tick only when audited copy actually ran
                    if (!await auditSensitive380("payout.account-copy380", p.id,
                      `${p.method} ${maskAccount322(p.account)}`)) return;
                    // i381 tick ONLY on real clipboard success
                    if (await copyText338(p.account, `${p.method} account`))
                      setCheck388(p, { copied: true });
                  }}>📋 Copy account {maskAccount322(p.account)}</button>
                  <button className="btn btn-ghost" onClick={() =>
                    copyText338((remain322 / 100).toFixed(2), "USD amount")}>
                    📋 Copy amount {money308(remain322)}</button>
                </div>
                <label className="adm338-check"><input type="checkbox" checked={!!chk338.copied}
                  onChange={(e) => setCheck388(p, { copied: e.target.checked })} />
                  Account copied / অ্যাকাউন্ট কপি হয়েছে</label>
                <label className="adm338-check"><input type="checkbox" checked={!!chk338.name}
                  onChange={(e) => setCheck388(p, { name: e.target.checked })} />
                  Holder name checked in {p.method} app{p.holderName ? `: ${p.holderName}` : ""} / অ্যাপে নাম মিলিয়েছি</label>
                <label className="adm338-check"><input type="checkbox" checked={!!chk338.amount}
                  onChange={(e) => setCheck388(p, { amount: e.target.checked })} />
                  Amount checked: {money308(remain322)} remaining / টাকার পরিমাণ মিলিয়েছি</label>
              </div>}
              {st === "unknown" && <div className="adm308-acts">
                <span className="adm324-warn" role="alert">⚠️ Unknown status “{p.status}” — held as owed, not payable until canonicalised. / অজানা status — owed ধরা আছে।</span>
                <button className="btn btn-lime" disabled={!!busy || offline329} onClick={async () => {
                  if (!await confirm309(`Canonicalise this payout to processing (payable)?\nPromoter: ${u ? u.name : p.ownerUid} · ${p.method} ${maskAccount322(p.account)} · gross ${money308(centsOf250(p))} · paid so far ${money308(paid322)} · remaining ${money308(remain322)} · status “${p.status}” → processing\n/ Processing করবেন?`)) return;
                  let typed402 = "";
                  if (paid322 > 0) { const t402 = await prompt397(`⚠️ Receipts/paid money exist on an unknown-status payout. Type FAIL to override / Override করতে FAIL লিখুন:`, ""); if (t402 !== "FAIL") return; typed402 = t402; }
                  act("payout.canonicalise398", p.id,
                    () => updatePayoutStatus98(p.id, "processing", { typedOverride402: typed402, claimSession402 }),
                    undefined, `${p.status} -> processing ${money308(remain322)} ${p.method} ${maskAccount322(p.account)}`); }}>
                  ✔ Make processing / Processing করুন</button>
                <button className="btn adm329-danger" disabled={!!busy || offline329} onClick={async () => {
                  if (!await confirm309(`Mark FAILED? Promoter: ${u ? u.name : p.ownerUid} · ${p.method} ${maskAccount322(p.account)} · remaining ${money308(remain322)} returns to balance${paid322 > 0 ? ` · ${money308(paid322)} already sent stays paid` : ""}. Cannot be undone. If another admin session claimed this payout (may have sent it), failing is blocked. / Failed করবেন? অন্য session claim করে থাকলে fail বন্ধ হবে।`)) return;
                  let typed402 = "";
                  if (paid322 > 0) { const t402 = await prompt397(`⚠️ Receipts/paid money exist on an unknown-status payout — failing returns the remainder and could double-pay. Type FAIL to override / Override করতে FAIL লিখুন:`, ""); if (t402 !== "FAIL") return; typed402 = t402; }
                  act("payout.failed", p.id, () => updatePayoutStatus98(p.id, "failed", { typedOverride402: typed402, claimSession402 }), // i402r12 claim guard
                    { uid: p.ownerUid || "", icon: "⚠️", text: `Your ${p.method} payout could not be completed and the amount returned to your balance.`, href: "/dashboard/payment" },
                    `${money308(remain322)} returned ${p.method} unknown-status398`); }}>
                  ⚠️ Mark failed — returns {money308(remain322)} / failed করুন</button>
              </div>}
              {st === "pending" && <div className="adm308-acts">
                <button className="btn btn-lime" disabled={!!busy || preflightBlock362.length > 0} title={preflightBlock362.join(" · ") || undefined} onClick={() => openPaySheet322(p)}>
                  ✔ {paid322 > 0 ? `Pay remaining ${money308(remain322)} / বাকি পেমেন্ট` : `Record payment ${money308(remain322)} / পেমেন্ট রেকর্ড`}</button>
                <button className="btn btn-ghost" disabled={!!busy || offline329 || !p.ownerUid}
                  onClick={() => act("promoter.ledger-sync353", p.ownerUid || "", async () => {
                    await syncPayoutLedger353(p.ownerUid || "");
                    mergePreflight374(await fetchPayoutPreflight362([p.ownerUid || ""])); })}>🧮 Ledger sync</button>
                {p.status.toLowerCase() !== "processing" && <button className="btn btn-ghost" disabled={!!busy || offline329} onClick={() => act("payout.processing", p.id,
                  () => updatePayoutStatus98(p.id, "processing", { claimSession402 }))}>Processing</button>}
                <button className="btn adm329-danger" style={{ flexBasis: "100%", marginTop: 12 }}
                  disabled={!!busy || offline329} onClick={async () => { if (!await confirm309(paid322 > 0
                    ? `Mark FAILED? Promoter: ${u ? u.name : p.ownerUid} · ${p.method} ${maskAccount322(p.account)}. Only the unpaid remainder ${money308(remain322)} returns to the promoter balance. ${money308(paid322)} already sent stays paid. This cannot be undone.`
                    : `Mark this payout FAILED? Promoter: ${u ? u.name : p.ownerUid} · ${p.method} ${maskAccount322(p.account)} · ${money308(remain322)} returns to the promoter balance and this cannot be undone. If another admin session claimed this payout (may have sent it), failing is blocked. / অন্য session claim করে থাকলে fail বন্ধ হবে।`)) return; act("payout.failed", p.id,
                  () => updatePayoutStatus98(p.id, "failed", { claimSession402 }), // i402r12 another session's claim blocks the return
                  { uid: p.ownerUid || "", icon: "⚠️", text: paid322 > 0
                      ? `Your ${p.method} payout could not be completed in full. ${money308(paid322)} was already sent; the remaining ${money308(remain322)} returned to your balance.`
                      : `Your ${p.method} payout could not be completed and the amount returned to your balance. Check your payout details and request again.`, href: "/dashboard/payment" },
                  `${money308(remain322)} returned ${p.method}${paid322 > 0 ? ` (${money308(paid322)} already sent)` : ""}`); }}>
                  ⚠️ Mark failed — returns {money308(remain322)} / failed করুন</button>
              </div>}
            </div></div>;
          })}
          <Skeleton329 name="payouts" /><QueueFooter329 name="payouts" count={payouts.length} />
          {tabReady329 && q.trim() && payouts.length > 0 && !payouts.filter(matchPayout380).length && <p className="adm308-muted">No payouts match “{q}”.</p>}
          {tabReady329 && pageMeta329.payouts?.loaded && !payouts.length && <p className="adm308-muted">No payout requests yet.</p>}
        </div>}

        {tab === "promoters" && <>
          <div className="panel"><h3 id="adm-verify-heading385" tabIndex={-1}>Verification queue</h3>
            {/* i339 (1.2) safe bulk: verify ONLY — reject/revoke stay one-by-one */}
            {(() => { const eligible339 = oldestFirst339(pending.filter(match).filter((u) => { // i369 known doc only, never self; i371 search-filtered
                const full369 = users.find((x) => x.uid === u.uid);
                return !!full369 && !full369.suspended && u.uid !== user?.uid; }));
              const unknown369 = pending.filter((u) => !users.find((x) => x.uid === u.uid)
                && verifyDoc369[u.uid] !== "missing");
              const chosen339 = eligible339.filter((u) => (sel339.verification || []).includes(u.uid));
              return (eligible339.length > 0 || unknown369.length > 0) && <div className="adm339-bulkbar" data-bulkbar384="verification">
                <b>✔ Bulk verify / একসঙ্গে verify</b>
                {unknown369.length > 0 && <span className="adm308-muted"> · {unknown369.length} profile(s) not loaded — load before deciding / প্রোফাইল লোড হয়নি</span>}
                {unknown369.length > 0 && <div className="adm308-acts">
                  <button className="btn btn-ghost"
                    disabled={!!busy || unknown369.some((u) =>
                      verifyDoc369[u.uid] === "loading")}
                    aria-busy={unknown369.some((u) =>
                      verifyDoc369[u.uid] === "loading")}
                    onClick={async () => { const uids369 = unknown369.map((u) => u.uid);
                      const seqs402r10 = uids369.map((id) => // i402r10 bulk race guard
                        verifySeq402r10.current[id] = (verifySeq402r10.current[id] || 0) + 1);
                      uids369.forEach((id) => setVerifyDoc369((m) => ({ ...m, [id]: "loading" })));
                      try { const found = await fetchAdminUsersByIds329(uids369);
                        const freshNow402r10 = uids369.filter((id, i) =>
                          verifySeq402r10.current[id] === seqs402r10[i]);
                        upsert329(setUsers, found.filter((f) =>
                          freshNow402r10.includes(f.uid)), (u) => u.uid);
                        setVerifyDoc369((m) => { const n = { ...m };
                          freshNow402r10.forEach((id) => { if (found.some((f) => f.uid === id)) delete n[id];
                            else n[id] = "missing"; }); return n; }); }
                      catch { setVerifyDoc369((m) => { const n = { ...m };
                        uids369.filter((id, i) => verifySeq402r10.current[id] === seqs402r10[i])
                          .forEach((id) => { n[id] = "error"; }); return n; }); }
                      // i385 success unmounts this button: restore
                      // keyboard place (Select-oldest, else heading)
                      setTimeout(() => {
                        if (document.activeElement !== document.body) return;
                        (document.querySelector<HTMLElement>(
                          '[data-bulkbar384="verification"] [data-bulkselect384]:not([disabled])')
                          || document.getElementById("adm-verify-heading385"))
                          ?.focus({ preventScroll: true });
                      }, 0); }}>
                    ⬇ Load profiles ({unknown369.length}) / প্রোফাইল লোড করুন</button></div>}
                <span className="adm308-muted"> · {chosen339.length}/{eligible339.length} selected / সিলেক্ট করা{pageMeta329["verification queue"]?.hasMore ? ` · ⚠️ loaded ${pending.length} of ${pageMeta329["verification queue"].total ?? "?"} only — Load more below / শুধু লোড করা` : ""}</span>
                <div className="adm308-acts">
                  <button className="btn btn-ghost" data-bulkselect384="1" disabled={!!busy}
                    onClick={() => setSel339((m) => ({ ...m,
                    verification: eligible339.slice(0, BULK_CAP339).map((u) => u.uid) }))}>
                    Select oldest {Math.min(BULK_CAP339, eligible339.length)} / পুরনো {Math.min(BULK_CAP339, eligible339.length)}টি সিলেক্ট</button>
                  <button className="btn btn-lime" disabled={!!busy || !chosen339.length || lookupFail371.includes("verification queue")}
                    onClick={() => bulkAct339("verify", "verification",
                      chosen339.map((u) => { const f392 = users.find((x) => x.uid === u.uid);
                        return { id: u.uid, label: `${u.name}${u.username ? " (@" + u.username + ")" : ""} · ${u.category} · followers ${f392?.followers || "—"} · reserved ${f392?.payoutReservedCents234 != null ? money308(f392.payoutReservedCents234) : "unknown"} · ${dupConfirm402r13(u.uid)}` }; }), // i392 amounts + i402r13 duplicate state/scope per person in bulk confirm
                      (id) => setVerification(id, true, "pending"), // i392 CAS
                      (id) => ({ uid: id, icon: "✔",
                        text: "Your promoter profile is verified ✔. You can apply to campaigns now.",
                        href: "/dashboard/campaigns" }))}>
                    ✔ Verify selected ({chosen339.length}) / সিলেক্ট করা verify করুন</button>
                  {!!chosen339.length && <button className="btn btn-ghost" disabled={!!busy}
                    onClick={(e) => { e.currentTarget.closest("[data-bulkbar384]")?.querySelector<HTMLElement>("[data-bulkselect384]")?.focus({ preventScroll: true }); setSel339((m) => ({ ...m, verification: [] })); }}>Clear / বাদ দিন</button>}
                </div></div>; })()}
            {oldestFirst339(pending.filter(match)).map((u) => { const full313 = users.find((x) => x.uid === u.uid);
              const expKey339 = "verify:" + u.uid;
              const open339 = exp339[expKey339] ?? item329 === u.uid;
              return (
              <div className={`adm308-card ${item329 === u.uid ? "adm329-hit" : ""} ${stripe339("verification", u.createdAt)}`} id={`adm329-verify-${u.uid}`} key={u.uid}>
                <div className="adm339-row">
                  {full313 && !full313.suspended && u.uid !== user?.uid && <input type="checkbox" className="adm339-check"
                    aria-label={`Select ${u.name} for bulk verify`}
                    checked={(sel339.verification || []).includes(u.uid)}
                    onChange={(e) => toggleSel339("verification", u.uid, e.target.checked)} />}
                  <span className="adm339-row-main">
                    <b>{u.name}</b> <SB329 status={u.status} /> <AgeChip339 kind="verification" createdAt={u.createdAt} />
                    {full313?.suspended && <span className="badge red">⛔ Suspended</span>}
                    <DupBadge402 uid={u.uid} />{/* i402r10 duplicate state on the decision card itself */}
                    <br /><span className="adm308-muted">{u.username ? "@" + u.username : "no username"} · {u.category} · {u.location}</span>
                  </span>
                  <button type="button" className="btn btn-ghost adm339-expand"
                    aria-expanded={open339}
                    aria-label={`${open339 ? "Hide" : "Show"} details for ${u.name}`}
                    onClick={() => { setExp339((m) => ({ ...m, [expKey339]: !open339 }));
                      if (!open339 && !full313 && verifyDoc369[u.uid] !== "loading")
                        loadVerifyDoc369(u.uid); }}> {/* i369 fetch doc on open */}
                    {open339 ? "▴ Hide / লুকান" : "▾ Details / বিস্তারিত"}</button>
                </div>
                {open339 && <>
                <div className="adm308-muted">{u.username ? "@" + u.username : "no username"} · {u.category} · {u.location}
                  {full313?.platforms?.length ? <> · {full313.platforms.join(", ")}</> : null}
                  {full313 && Object.entries(full313.socials).filter(([, v]) => v).map(([k, v]) => (
                    <span key={k}> · <a href={safeHref309(v)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>{k}: {v} ↗</a><LinkHost392 url={v} /></span>))}{/* i402r50 social value was host-only */}
                  {full313?.bio ? <><br />{full313.bio}</> : null}
                  {u.appeal314 ? <><br />Appeal: {u.appeal314}</> : null}
                  {full313 ? <><br />Followers: {full313.followers}</> : null}
                  {!full313 && verifyDoc369[u.uid] === "loading" && <><br />⏳ Loading promoter profile… / প্রোফাইল লোড হচ্ছে…</>}
                  {!full313 && verifyDoc369[u.uid] === "missing" && <><br />⛔ Promoter profile doc not found — approve/reject disabled. / প্রোফাইল পাওয়া যায়নি — সিদ্ধান্ত বন্ধ।</>}
                  {!full313 && verifyDoc369[u.uid] === "error" && <><br />⚠️ Profile load failed — retry before deciding. / লোড ব্যর্থ — আবার চেষ্টা করুন।</>}
                  {!full313 && !verifyDoc369[u.uid] && <><br />Profile not loaded yet — decision disabled until loaded. / প্রোফাইল লোড না হলে সিদ্ধান্ত বন্ধ।</>}
                </div>
                {u.uid === user?.uid
                  ? <p className="adm308-muted">You / আপনি — self verification hidden.</p>
                  : <div className="adm308-acts">
                  {!full313 && verifyDoc369[u.uid] !== "loading" && verifyDoc369[u.uid] !== "missing" &&
                    <button className="btn btn-ghost" onClick={() => loadVerifyDoc369(u.uid)}>⬇ Load profile / প্রোফাইল লোড</button>}
                  <button className="btn btn-lime" disabled={!!busy || !full313 || full313.suspended}
                    title={!full313 ? "Load the promoter profile first / আগে প্রোফাইল লোড করুন" : full313.suspended ? "Suspended / সাসপেন্ড করা" : undefined}
                    onClick={async () => { // i392 approve was one-tap, no confirm
                      if (!await confirm309(`✔ Verify ${u.name}${u.username ? " @" + u.username : ""}?\n${u.category} · ${u.location}${full313?.platforms?.length ? ` · ${full313.platforms.join(", ")}` : ""} · followers ${full313?.followers || "—"}\nReserved ${full313?.payoutReservedCents234 != null ? money308(full313.payoutReservedCents234) : "unknown"} · profile stays ${full313?.publicVisible ? "public" : "hidden"} until shown${u.appeal314 ? `\nAppeal: ${u.appeal314}` : ""}\n${dupConfirm402r13(u.uid)}\n/ Verify করবেন?`)) return;
                      act("verify.approve", u.uid,
                    () => setVerification(u.uid, true, "pending"), // i392 CAS
                    { uid: u.uid, icon: "✔", text: "Your promoter profile is verified ✔. You can apply to campaigns now.", href: "/dashboard/campaigns" }); }}>
                    ✔ Approve</button>
                  <button className="btn btn-ghost" disabled={!!busy || !full313}
                    title={!full313 ? "Load the promoter profile first / আগে প্রোফাইল লোড করুন" : undefined}
                    onClick={async () => { if (!await confirm309(`Reject verification for ${u.name}${u.username ? " (@" + u.username + ")" : ""}? Reserved ${full313?.payoutReservedCents234 != null ? money308(full313.payoutReservedCents234) : "unknown"}. They will be notified and must request again. / ${u.name}-এর verification reject করবেন?`)) return; act("verify.reject", u.uid,
                    () => setVerification(u.uid, false, "pending"), // i392 CAS
                    { uid: u.uid, icon: "📨", text: "Verification was not approved. Complete your profile and channel links, then request again.", href: "/dashboard/profile" }); }}>
                    Reject</button>
                </div>}
                </>}
              </div>
            ); })}
            <Skeleton329 name="verification queue" /><QueueFooter329 name="verification queue" count={pending.length} />
            {tabReady329 && pageMeta329["verification queue"]?.loaded && !pending.length && <p className="adm308-muted">No promoters waiting for verification right now. 🎉</p>}
            {tabReady329 && q.trim() && pending.length > 0 && !pending.filter(match).length && <p className="adm308-muted">No verification requests match “{q}” in loaded {pending.length}. / মিল নেই।</p>}
          </div>
          <div className="panel"><h3>All promoters ({users.length})</h3>
            {users.filter(match).map((u) => (
              <div className={`adm308-card ${item329 === u.uid ? "adm329-hit" : ""}`} id={`adm329-user-${u.uid}`} key={u.uid}>
                <b>{u.name}</b> {u.verified && <span className="badge green">✔ verified</span>}
                {u.suspended && <span className="badge red">⛔ Suspended</span>}
                {coolingOf324(u.uid).cooling && <span className="badge amber">🧊 Wallet cooling 48h (changed {ageText324(coolingOf324(u.uid).ageMs)})</span>}
                {!coolingOf324(u.uid).cooling && u.walletChangedAt324 &&
                  <span className="badge">Wallet changed {ageText324(coolingOf324(u.uid).ageMs)}</span>}
                <span className={`badge ${u.publicVisible ? "green" : "gray"}`}>{u.publicVisible ? "✔ public" : "🗄 hidden"}</span>
                <div className="adm308-muted">{u.username ? "@" + u.username : "no username"} · {u.category} · {u.location} · {u.platforms.join(", ")}
                  {u.verificationStatus ? <><br />Verification: {u.verificationStatus}</> : null}{/* i402r48 was searchable, badge only */}
                  <br />Followers {u.followers || "—"} · Reserved {u.payoutReservedCents234 != null ? money308(u.payoutReservedCents234) : "unknown"}{/* i402r49 followers/reserved were confirm-only; unknown never $0 */}
                  {u.bio ? <><br />{u.bio}</> : null}
                  {Object.entries(u.socials).filter(([, v]) => v).map(([k, v]) => (
                    <span key={k}> · <a href={safeHref309(v)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>{k}: {v} ↗</a><LinkHost392 url={v} /></span>))}{/* i402r50 social value was host-only */}
                </div>
                {(dupFlags341.get(u.uid) || []).map((f) => <span key={f} className="badge amber">{f}</span>)}
                <span className="adm308-muted">{dupScope402(dupFlags341.get(u.uid) || [],
                  users.length, pageMeta329.promoters?.total ?? null)}</span>
                <div className="adm308-acts">
                  <button className="btn btn-ghost" disabled={p360_341[u.uid] === "loading"}
                    onClick={async () => p360_341[u.uid] && p360_341[u.uid] !== "error"
                      ? setP360_341((m) => { const n = { ...m }; delete n[u.uid]; return n; })
                      : load360_341(u.uid)}>360°</button>
                  {u.uid !== user?.uid && <button className="btn btn-ghost" disabled={!!busy || (!u.publicVisible && (!u.verified || u.suspended))} title={!u.publicVisible && u.suspended ? "Suspended — unsuspend first" : !u.publicVisible && !u.verified ? "Verify first" : undefined} onClick={async () => act(
                    u.publicVisible ? "promoter.hide" : "promoter.show", u.uid,
                    () => setPublicVisible308(u.uid, !u.publicVisible))}>
                    {u.publicVisible ? "🙈 Hide from public" : "👀 Show publicly"}</button>}
                  {!u.suspended && u.uid !== user?.uid && <button className="btn adm329-danger" disabled={!!busy} onClick={async () => {
                    // i391 suspend confirm carries every amount (fresh
                    // bounded read; failure = amounts unknown, owner decides)
                    let line391 = "⚠️ Amounts could not load / টাকা লোড হয়নি";
                    try { line391 = targetLine391(await fetchReportTarget391("promoter", u.uid)); } catch {}
                    const reason341 = (await prompt397(`Suspend ${u.name} — reason / কারণ\n${line391}`))?.trim(); if (!reason341) return;
                    if (reason341.length > 500) { await alert397("Reason over 500 characters — shorten it; nothing was saved. / কারণ ৫০০ অক্ষরের বেশি।"); return; }
                    if (!await confirm309(`⛔ Suspend ${u.name}?\n${line391}\nReason: ${reason341}\nThey cannot apply; profile hidden; earned money stays recorded. / Suspend করবেন?`)) return;
                    act("promoter.suspend", u.uid,
                    () => setSuspendedAtomic368(u.uid, true, reason341, !!u.suspended), // i402r39 CAS vs seen state, flag+unpublish+reason in one tx
                    { uid: u.uid, icon: "⛔", text: "Your promoter account has been suspended. You cannot apply to new campaigns right now. Contact support if you think this is a mistake.", href: "/dashboard/support" },
                    `${line391} · ${reason341}`); }}>⛔ Suspend</button>}
                  {u.suspended && u.uid !== user?.uid && <button className="btn btn-lime" disabled={!!busy} onClick={async () => {
                    let line391 = "⚠️ Amounts could not load / টাকা লোড হয়নি";
                    try { line391 = targetLine391(await fetchReportTarget391("promoter", u.uid)); } catch {}
                    if (!await confirm309(`Unsuspend ${u.name}?\n${line391}\nThey can apply to campaigns again. Their profile stays hidden until you show it publicly. / Unsuspend করবেন?`)) return;
                    act("promoter.unsuspend", u.uid,
                    () => setSuspendedAtomic368(u.uid, false, "", !!u.suspended), // i402r39 CAS vs seen state; clears stale suspend reason
                    { uid: u.uid, icon: "✔", text: "Your suspension has been lifted. You can apply to campaigns again.", href: "/dashboard/campaigns" },
                    line391); }}>✔ Unsuspend</button>}
                  {!u.verified && u.uid !== user?.uid && <button className="btn btn-lime" disabled={!!busy || u.suspended} title={u.suspended ? "Suspended — unsuspend first / Suspended — আগে unsuspend করুন" : undefined} onClick={async () => { if (!await confirm309(`✔ Verify ${u.name}${u.username ? " @" + u.username : ""}?\n${u.category} · ${u.location} · ${u.platforms.join(", ")} · followers ${u.followers}\nReserved ${u.payoutReservedCents234 != null ? money308(u.payoutReservedCents234) : "unknown"} · Verified badge only — profile stays ${u.publicVisible ? "public" : "hidden"} until shown.\n${dupConfirm402r13(u.uid)}\n/ Verify করবেন?`)) return; act("verify.approve", u.uid,
                    () => setVerification(u.uid, true, "unverified"), // i392 CAS
                    { uid: u.uid, icon: "✔", text: "Your promoter profile is verified.", href: "/dashboard/campaigns" }); }}>✔ Verify</button>}
                  {u.verified && u.uid !== user?.uid && <button className="btn adm329-danger" disabled={!!busy} onClick={async () => { if (!await confirm309(`Revoke verification for ${u.name}${u.username ? " @" + u.username : ""}? Reserved ${u.payoutReservedCents234 != null ? money308(u.payoutReservedCents234) : "unknown"}. Their profile will also be hidden. / Revoke করবেন?`)) return; act("verify.revoke", u.uid,
                    () => setVerification(u.uid, false, "verified"), // i392 CAS
                    { uid: u.uid, icon: "📨", text: "Your verification badge was removed. Complete your profile and channel links, then request verification again.", href: "/dashboard/profile" }); }}>Revoke verification</button>}
                  {u.uid !== user?.uid && <button className="btn btn-ghost" onClick={async () => { setNotifTo(u.uid); goTab329("more"); }}>🔔 Notify</button>}
                  {u.uid === user?.uid && <span className="badge">You / আপনি</span>}
                </div>
                {p360_341[u.uid] === "loading" && <p className="adm308-muted">…</p>}
                {p360_341[u.uid] === "error" && <p className="adm308-muted">⚠️ 360° load failed / লোড হয়নি</p>}
                {p360_341[u.uid] && p360_341[u.uid] !== "loading" && p360_341[u.uid] !== "error" && (() => {
                  const d = p360_341[u.uid] as Promoter360_341; const adm = d.admin;
                  // i368+i385 one promoter-money formula: legacy paid
                  // orders never re-enter available; unknown-status
                  // payout remainder is reserved.
                  const money385 = promoterMoney385(d.orders, d.payouts);
                  const paid = money385.paidCents;
                  const bdtPaid368 = d.payouts.filter((x) => x.method !== "Binance").reduce((a, x) => a + x.bdtPaisa, 0); // i402 Binance USD is not BDT
                  const availGross368 = money385.availGrossCents;
                  const reserved368 = money385.reservedCents;
                  const pending368 = money385.pendingCents;
                  // i386 exact truncation (sentinel) + true totals;
                  // money reads 500 orders/payouts, lists 20.
                  const trunc386 = d.truncated386 || {};
                  // i402r13 totals>loaded forces partial + kills
                  // the "money exact" badge even if flags lag
                  const pp402r13 = promoter360Partial402r13(
                    d.totals386,
                    { applications: d.applications.length,
                      orders: d.orders.length,
                      payouts: d.payouts.length,
                      disputes: d.disputes.length,
                      tickets: d.tickets.length }, trunc386);
                  const partial368 = pp402r13.anyPartial;
                  const moneyPartial402r13 = pp402r13.moneyPartial;
                  const tot386 = (k: string, loaded: number) => {
                    const t = d.totals386?.[k];
                    return t != null && t > loaded ? `${loaded} of ${t}`
                      : trunc386[k] ? `${loaded}+` : `${loaded}`; };
                  return <div className="adm308-muted" style={{ marginTop: 8, lineHeight: 1.7 }}>
                    {partial368 && <><span className="badge amber">⚠️ Partial lists{d.approx385 ? " (order approximate)" : ""}{moneyPartial402r13 ? ` · ⚠️ money partial — latest ${d.moneyCap387 || 500} orders/payouts only` : ` · money exact (≤${d.moneyCap387 || 500} orders/payouts)`} / আংশিক</span><br /></>}
                    Applications {tot386("applications", d.applications.length)} · Orders {tot386("orders", d.orders.length)} · Payouts {tot386("payouts", d.payouts.length)} ({money308(paid)} paid{bdtPaid368 ? ` · ${bdtEcho322(bdtPaid368)}` : ""}{moneyPartial402r13 ? " · partial" : ""}) · Disputes {tot386("disputes", d.disputes.length)} · Tickets {tot386("tickets", d.tickets.length)}
                    <br />Available gross {money308(availGross368)} · Reserved {money308(reserved368)}
                    {" "}· <b>Available (unrequested) {money308(availGross368 - reserved368)}</b>
                    {" "}· Pending (approved) {money308(pending368)}
                    {" "}· Disputed {money308(money385.disputedCents)} · Checking (proof/views) {money308(money385.checkingCents)}
                    {" "}· Views {d.orders.reduce((a, o) => a + o.countedViews, 0).toLocaleString("en-US")}{pp402r13.truncated.orders ? " (partial)" : ""}
                    {adm?.strikes341 ? <> · ⚠️ Strikes {adm.strikes341}</> : null}
                    {adm?.lastWarning341 ? <><br />⚠️ {adm.lastWarning341}</> : null}
                    {adm?.suspendReason341 ? <><br />⛔ {adm.suspendReason341}</> : null}
                    {adm?.payoutHold343 ? <><br />❄ Payout hold ON{adm.holdAt391 ? ` · ${dateDhaka380(adm.holdAt391)}` : ""}{adm.holdReason391 ? ` · ${adm.holdReason391}` : ""}</> : null}
                    {adm?.lastStrikeChange391 ? <><br />⚠️ {adm.lastStrikeChange391}</> : null}
                    <br />{adm?.ownershipVerified341 ? `✔ Channel ownership${adm.ownershipChannel402 ? ` · ${adm.ownershipChannel402}` : " (channel not recorded — re-verify)"}${adm.ownershipAt402 ? ` · ${dateDhaka380(adm.ownershipAt402)}` : ""}` : adm?.ownershipCode341 ? `Ownership code: ${adm.ownershipCode341}` : "Channel ownership: —"}
                    <div className="adm308-acts">
                      {!adm?.ownershipVerified341 && <button className="btn btn-ghost" disabled={!!busy} onClick={async () => {
                        const code356 = adm?.ownershipCode341 || newOwnershipCode341(); // i356 code generated BEFORE notify
                        act("promoter.ownership-code", u.uid, async () => {
                        await setPromoterAdmin341(u.uid, { ownershipCode341: code356, ownershipVerified341: false }, { exists: !!adm, verified: !!adm?.ownershipVerified341, code: adm?.ownershipCode341 || "", channel: adm?.ownershipChannel402 || "", at: adm?.ownershipAt402 || "" }); // i402r41 CAS vs seen ownership
                        await load360_341(u.uid); }, { uid: u.uid, icon: "🔑", text: `Channel ownership check: put this code in your channel bio/about, then tell Support: ${code356}`, href: "/dashboard/support" }); }}>🔑 Ownership code</button>}
                      {!adm?.ownershipVerified341 && adm?.ownershipCode341 && <button className="btn btn-ghost" disabled={!!busy} onClick={async () => {
                        if (!await confirm309(`New ownership code for ${u.name}? Old code ${adm.ownershipCode341} stops working. / নতুন code দেবেন? পুরনো code আর কাজ করবে না।`)) return;
                        const code385 = newOwnershipCode341();
                        act("promoter.ownership-code-rotate385", u.uid, async () => {
                        await setPromoterAdmin341(u.uid, { ownershipCode341: code385, ownershipVerified341: false }, { exists: !!adm, verified: !!adm?.ownershipVerified341, code: adm?.ownershipCode341 || "", channel: adm?.ownershipChannel402 || "", at: adm?.ownershipAt402 || "" }); // i402r41 CAS vs seen ownership
                        await load360_341(u.uid); }, { uid: u.uid, icon: "🔑", text: `Channel ownership check: put this code in your channel bio/about, then tell Support: ${code385}`, href: "/dashboard/support" }); }}>↻ New code</button>}
                      {!adm?.ownershipVerified341 && adm?.ownershipCode341 && <button className="btn btn-lime" disabled={!!busy} onClick={async () => { if (!await confirm309(`Code ${adm.ownershipCode341} seen on ${u.name}'s channel?`)) return;
                        act("promoter.ownership-verified", u.uid, async () => { await setPromoterAdmin341(u.uid, { ownershipVerified341: true, ownershipCode341: "", ownershipChannel402: Object.entries(u.socials).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(" · ").slice(0, 600), ownershipAt402: new Date().toISOString() }, { exists: !!adm, verified: !!adm?.ownershipVerified341, code: adm?.ownershipCode341 || "", channel: adm?.ownershipChannel402 || "", at: adm?.ownershipAt402 || "" }); await load360_341(u.uid); },
                        { uid: u.uid, icon: "✔", text: "Channel ownership verified ✔", href: "/dashboard/profile" }); }}>✔ Code seen</button>}
                      {adm?.ownershipVerified341 && <button className="btn adm329-danger" disabled={!!busy} onClick={async () => { if (!await confirm309(`⛔ Revoke channel ownership for ${u.name}?\nRecorded: ${adm.ownershipChannel402 || "—"}\nThey must redo the code check. / Ownership বাতিল করবেন?`)) return;
                        act("promoter.ownership-revoked402", u.uid, async () => { await setPromoterAdmin341(u.uid, { ownershipVerified341: false, ownershipCode341: "", ownershipChannel402: "", ownershipAt402: "" }, { exists: !!adm, verified: !!adm?.ownershipVerified341, code: adm?.ownershipCode341 || "", channel: adm?.ownershipChannel402 || "", at: adm?.ownershipAt402 || "" }); await load360_341(u.uid); }); }}>⛔ Revoke ownership</button>}
                      {isSelfTarget380(u.uid, (u as { email?: string }).email, user?.uid, user?.email)
                        ? <span className="badge">You / আপনি — warn/hold blocked</span>
                        : <><button className="btn btn-ghost" disabled={!!busy} onClick={async () => {
                          const strikes391 = adm?.strikes341 || 0;
                          const line391 = `available ${money308(availGross368 - reserved368)} · reserved ${money308(reserved368)} · pending ${money308(pending368)} · paid ${money308(paid)}${d.moneyPartial386 ? " · ⚠️ partial" : ""}`;
                          const reason = (await prompt397(`Warning / সতর্কবার্তা — ${u.name} · strikes ${strikes391} → ${strikes391 + 1}\n${line391}`))?.trim(); if (!reason) return;
                          if (reason.length > 500) { await alert397("Warning over 500 characters — shorten it; nothing was saved or cut. / সতর্কবার্তা ৫০০ অক্ষরের বেশি।"); return; }
                          if (!await confirm309(`⚠️ Warn ${u.name}? Strikes ${strikes391} → ${strikes391 + 1}\n${line391}\nWarning sent: ${reason}\n/ Warn করবেন?`)) return;
                          act("promoter.warn", u.uid, async () => { await warnPromoter379(u.uid, reason, strikes391); await load360_341(u.uid); }, // i402r42 CAS vs seen strikes
                          { uid: u.uid, icon: "⚠️", text: `Warning (strike ${strikes391 + 1}): ${reason}`, href: "/dashboard/support" },
                          `strikes ${strikes391}→${strikes391 + 1} · ${line391} · ${reason}`); }}>⚠️ Warn</button>
                        {(adm?.strikes341 || 0) > 0 && <button className="btn btn-ghost" disabled={!!busy} onClick={async () => {
                          const strikes391 = adm?.strikes341 || 0;
                          const reason = (await prompt397(`Remove 1 strike — ${u.name} · strikes ${strikes391} → ${strikes391 - 1} — reason / কারণ`))?.trim(); if (!reason) return;
                          if (reason.length > 500) { await alert397("Reason over 500 characters — shorten it; nothing was saved. / কারণ ৫০০ অক্ষরের বেশি।"); return; }
                          if (!await confirm309(`Remove 1 strike from ${u.name}? Strikes ${strikes391} → ${strikes391 - 1}\nReason: ${reason}\n/ Strike সরাবেন?`)) return;
                          act("promoter.strike-remove391", u.uid, async () => { await removeStrike391(u.uid, reason, strikes391); await load360_341(u.uid); }, // i402r42 CAS vs seen strikes
                          { uid: u.uid, icon: "✔", text: `One strike was removed (now ${strikes391 - 1}). Reason: ${reason}`, href: "/dashboard/support" },
                          `strikes ${strikes391}→${strikes391 - 1} · ${reason}`); }}>✔ Remove strike</button>}</>}
                      <button className="btn btn-ghost" disabled={!!busy} onClick={async () => act("promoter.ledger-sync353", u.uid, async () => {
                        await syncPayoutLedger353(u.uid); await load360_341(u.uid); })}>🧮 Ledger sync</button>
                      {(!isSelfTarget380(u.uid, (u as { email?: string }).email, user?.uid, user?.email)
                        || adm?.payoutHold343) && <button className="btn btn-ghost" disabled={!!busy} onClick={async () => {
                        const on391 = !adm?.payoutHold343;
                        const line391 = `available ${money308(availGross368 - reserved368)} · reserved ${money308(reserved368)} · pending ${money308(pending368)} · paid ${money308(paid)}${d.moneyPartial386 ? " · ⚠️ partial" : ""}`;
                        let reason391 = "";
                        if (on391) { reason391 = (await prompt397(`❄ Payout hold — ${u.name} — reason / কারণ\n${line391}`))?.trim() || "";
                          if (!reason391) return;
                          if (reason391.length > 500) { await alert397("Reason over 500 characters — shorten it; nothing was saved. / কারণ ৫০০ অক্ষরের বেশি।"); return; } }
                        if (!await confirm309(`${on391 ? "❄ Payout hold ON" : "✔ Payout hold OFF"} — ${u.name}?\n${line391}${reason391 ? `\nReason: ${reason391}` : ""}${adm?.holdReason391 && !on391 ? `\nHold was: ${adm.holdReason391}` : ""}\n${on391 ? "No payout can be paid while hold is ON." : "Payouts can be paid again."} / নিশ্চিত?`)) return;
                        act("promoter.payout-hold", u.uid, async () => {
                          await setPayoutHold391(u.uid, on391, !!adm?.payoutHold343, reason391);
                          await load360_341(u.uid); },
                          { uid: u.uid, icon: on391 ? "❄" : "✔",
                            text: on391 ? `A payout hold was placed on your account. Reason: ${reason391} Contact support for details.`
                              : "Your payout hold was lifted. Payouts can be paid again.",
                            href: "/dashboard/support" },
                          `${on391 ? "hold ON" : "hold OFF"} · ${line391}${reason391 ? ` · ${reason391}` : ""}`); }}>
                        {adm?.payoutHold343 ? "✔ Payout hold OFF" : "⛔ Payout hold"}</button>}
                    </div>
                    {d.orders.slice(0, p360Show387[u.uid] || 5).map((o) => <div key={o.id}>Order {o.id.slice(0, 8)} · {o.status} · {money308(o.amountCents)} · {o.countedViews.toLocaleString("en-US")} views</div>)}
                    {d.orders.length > (p360Show387[u.uid] || 5) && <div>+{d.orders.length - (p360Show387[u.uid] || 5)} more orders loaded{d.totals386?.orders != null ? ` of ${d.totals386.orders} total` : ""} — Orders tab / আরও order</div>}
                    {d.payouts.slice(0, p360Show387[u.uid] || 5).map((x) => <div key={x.id}>Payout {x.id.slice(0, 8)} · {x.status} · {money308(x.amountCents)}{x.paidCents322 ? ` · paid ${money308(x.paidCents322)}` : ""}{x.bdtPaisa && x.method !== "Binance" ? ` · ${bdtEcho322(x.bdtPaisa)}` : x.method === "Binance" ? " · Binance USD" : ""} · {x.method}</div>)}
                    {d.payouts.length > (p360Show387[u.uid] || 5) && <div>+{d.payouts.length - (p360Show387[u.uid] || 5)} more payouts loaded{d.totals386?.payouts != null ? ` of ${d.totals386.payouts} total` : ""} — Payouts tab / আরও payout</div>}
                    <div className="adm308-acts">
                      {(d.orders.length > (p360Show387[u.uid] || 5)
                        || d.payouts.length > (p360Show387[u.uid] || 5)) &&
                        <button className="btn btn-ghost" disabled={!!busy}
                          onClick={() => setP360Show387((m) => ({ ...m,
                            [u.uid]: (m[u.uid] || 5) + 20 }))}>
                          Show more rows / আরও সারি</button>}
                      {d.moneyPartial386 && (d.moneyCap387 || 500) < 2000 &&
                        <button className="btn btn-ghost" disabled={!!busy}
                          onClick={() => { const next387 = Math.min(2000,
                              (d.moneyCap387 || 500) + 500);
                            setP360Cap387((m) => ({ ...m, [u.uid]: next387 }));
                            load360_341(u.uid, next387); }}>
                          Load more history ({d.moneyCap387 || 500} → {Math.min(2000, (d.moneyCap387 || 500) + 500)}) / আরও ইতিহাস</button>}
                      {d.moneyPartial386 && (d.moneyCap387 || 500) >= 2000 &&
                        <span className="badge amber">⚠️ History cap 2000 reached — totals still partial / ২০০০ সীমা শেষ</span>}
                    </div>
                  </div>; })()}
              </div>
            ))}
            <Skeleton329 name="promoters" /><QueueFooter329 name="promoters" count={users.length} />
            {tabReady329 && q.trim() && users.length > 0 && !users.filter(match).length && <p className="adm308-muted">No promoters match “{q}”.</p>}
          {tabReady329 && pageMeta329.promoters?.loaded && !users.length && <p className="adm308-muted">No promoter profiles yet.</p>}
          </div>
          <details className="panel" onToggle={(e) => { const open375 = (e.target as HTMLDetailsElement).open;
              if (open375) lazyOpenRef375.current.add("deletion requests"); else lazyOpenRef375.current.delete("deletion requests"); // i375 refresh reloads open panels
              if (open375) { setDel360_369({}); // i390 amounts never stale on reopen
              loadQueue329("deletion requests", "deletion requests",
                fetchDeletionRequests308, setDeletions, (d) => d.uid); } }}>
            <summary style={{ fontWeight: 800, cursor: "pointer", minHeight: 48 }}>
              Account deletion requests{counts329?.deletions ? ` (${counts329.deletions} waiting)` : ""}</summary>
            {deletions.filter(matchDeletion380).map((d) => { const dd369 = del360_369[d.uid]; // i374 search applies
              const ready369 = !!dd369 && dd369 !== "loading" && dd369 !== "error";
              const money369_385 = ready369 ? promoterMoney385(
                (dd369 as Promoter360_341).orders,
                (dd369 as Promoter360_341).payouts) : null; // i385
              const avail369 = money369_385?.availGrossCents || 0;
              const reserved369 = money369_385?.reservedCents || 0;
              const paid369 = money369_385?.paidCents || 0;
              const pending369 = money369_385?.pendingCents || 0; // i390 approved-pending
              const openDisp369 = ready369 ? (dd369 as Promoter360_341).disputes
                .filter((x) => String(x.status || "").trim().toLowerCase()
                  .replace(/[_-]+/g, " ") === "open").length : 0; // i390 variants
              // i386 exact truncation incl. disputes (open-dispute
              // count under-stated past 20) + money-partial flag.
              // i402r13 totals>loaded forces del360 partial too
              const ppDel402r13 = ready369
                ? promoter360Partial402r13(
                    (dd369 as Promoter360_341).totals386,
                    { orders: (dd369 as Promoter360_341).orders.length,
                      payouts: (dd369 as Promoter360_341).payouts.length,
                      disputes: (dd369 as Promoter360_341).disputes.length },
                    (dd369 as Promoter360_341).truncated386)
                : null;
              const partial369 = ready369 && !!(ppDel402r13?.moneyPartial
                || ppDel402r13?.truncated.disputes);
              return (
              <div className={`adm308-card ${item329 === d.uid ? "adm329-hit" : ""}`} id={`adm329-del-${d.uid}`} key={d.uid}>
                <b>{users.find((u) => u.uid === d.uid)?.name || d.uid}</b>
                {deletionResidual392(d.status) && <span className="badge amber">⚠️ status {d.status ? `"${d.status}"` : "missing"} / status নেই</span>}
                {!deletionResidual392(d.status) && d.status && <span className="badge">Status: {d.status}</span>}{/* i402r49 normal status text was absent */}
                <div className="adm308-muted">{d.reason} · {dateDhaka380(d.at)}<br />
                  Login deletion: Firebase Console → Authentication.
                  {ready369 && <><br />Available gross <b>{money308(avail369)}</b> · Reserved <b>{money308(reserved369)}</b>
                    {" "}· Available (unrequested) <b>{money308(avail369 - reserved369)}</b> · Pending (approved) <b>{money308(pending369)}</b>
                    {" "}· Paid <b>{money308(paid369)}</b> · Open disputes <b>{openDisp369}{ppDel402r13?.truncated.disputes ? "+" : ""}</b>
                    {partial369 ? ` · ⚠️ Partial (orders ${(dd369 as Promoter360_341).orders.length}${(dd369 as Promoter360_341).totals386?.orders != null ? `/${(dd369 as Promoter360_341).totals386!.orders}` : ""} · payouts ${(dd369 as Promoter360_341).payouts.length}${(dd369 as Promoter360_341).totals386?.payouts != null ? `/${(dd369 as Promoter360_341).totals386!.payouts}` : ""}) / আংশিক` : ""}</>}
                  {dd369 === "loading" && <><br />⏳ Loading amounts… / হিসাব লোড হচ্ছে…</>}
                  {dd369 === "error" && <><br />⚠️ Amounts load failed — retry. / হিসাব লোড ব্যর্থ।</>}
                </div>
                {d.uid === user?.uid
                  ? <p className="adm308-muted">You / আপনি — self deletion hidden.</p>
                  : <div className="adm308-acts">
                  {!ready369 && <button className="btn btn-ghost" disabled={dd369 === "loading"}
                    onClick={async () => loadDelAmounts369(d.uid)}>💰 Load amounts / হিসাব দেখুন</button>}
                  <button className="btn btn-ghost" disabled={!!busy || !ready369}
                    title={!ready369 ? "Load amounts first / আগে হিসাব দেখুন" : undefined}
                    onClick={async () => { // i392 residual status: typed HANDLE
                      const residual392 = deletionResidual392(d.status);
                      if (residual392 && await prompt397(
                        `⚠️ Deletion status is ${d.status ? `"${d.status}"` : "MISSING"} — no clear request on record.\nMark handled anyway (profile hidden, settlement re-checked)?\nType HANDLE to continue / চালাতে HANDLE টাইপ করুন:`, "") !== "HANDLE") return;
                      if (!await confirm309(
                      `Mark deletion handled for ${users.find((u) => u.uid === d.uid)?.name || d.uid}?
`
                      + `Active orders ${ready369 ? (() => { const da402 = deletionActiveOrders398((dd369 as Promoter360_341).orders); return `${da402.count} (gross ${money308(da402.grossCents)} · paid ${money308(da402.paidCents)} · remaining ${money308(da402.remainingCents)}${da402.unknownCount ? ` · ⚠️ ${da402.unknownCount} unknown amount` : ""})`; })() : "?"} · Available (unrequested) ${money308(avail369 - reserved369)} · Pending (approved) ${money308(pending369)} · Reserved ${money308(reserved369)} · Paid ${money308(paid369)} · Open disputes ${openDisp369}`
                      + `${partial369 ? " (partial history — store re-checks settlement fresh)" : ""}
Profile will be hidden. Login deletion stays in Firebase Console.`)) return;
                      act("deletion.handled", d.uid, () => markDeletionHandled308(d.uid, residual392),
                        undefined, `${residual392 ? `residual-status392 "${d.status || "missing"}" typed-HANDLE · ` : ""}avail ${money308(avail369 - reserved369)} pending ${money308(pending369)} reserved ${money308(reserved369)} paid ${money308(paid369)} disputes ${openDisp369}`); }}>
                    ✔ Mark handled</button>
                </div>}
              </div>
            ); })}
            <Skeleton329 name="deletion requests" /><QueueFooter329 name="deletion requests" count={deletions.length} />
            {pageMeta329["deletion requests"]?.loaded && !deletions.length && <p className="adm308-muted">No deletion requests.</p>}
            {pageMeta329["deletion requests"]?.loaded && q.trim() && deletions.length > 0 && !deletions.filter(matchDeletion380).length && <p className="adm308-muted">No deletion requests match “{q}” in loaded {deletions.length}. / মিল নেই।</p>}
            {!pageMeta329["deletion requests"]?.loaded && !pageMeta329["deletion requests"]?.loading && <p className="adm308-muted">Not loaded yet — open to load. / এখনো লোড হয়নি।</p>}
          </details>
        </>}

        {tab === "support" && <>
          <div className="panel"><h3>🎧 Support ticket queue</h3>
            {[...oldestFirst339(tickets.filter((t) => t.status === "open")),
              ...oldestFirst339(tickets.filter((t) => t.status === "answered")),
              ...oldestFirst339(tickets.filter((t) => !["open", "answered"].includes(t.status)))]
              .filter(matchTicket380).map((tk) => {
              const expKey339 = "ticket:" + tk.id;
              const open339 = exp339[expKey339] ?? item329 === tk.id;
              return (
              <div className={`adm308-card ${item329 === tk.id ? "adm329-hit" : ""} ${tk.status === "open" ? stripe339("ticket", tk.createdAt) : ""}`} id={`adm329-ticket-${tk.id}`} key={tk.id}>
                <div className="adm339-row">
                  <span className="adm339-row-main">
                    <b>{tk.subject}</b> <SB329 status={tk.status} /><ItemLink329 id={tk.id} />
                    {["open", "answered"].includes(tk.status) && <> <AgeChip339 kind="ticket" createdAt={tk.createdAt} /></>}
                    {/* i385 unsent draft visible while collapsed */}
                    {!open339 && (reply[tk.id] || "").trim() &&
                      <> <span className="badge amber">✏️ Draft ({(reply[tk.id] || "").trim().length}) / খসড়া</span></>}
                    <br /><span className="adm308-muted">{users.find((x) => x.uid === tk.ownerUid)?.name || tk.ownerUid.slice(0, 8)} · {tk.category} · ref {tk.id.slice(0, 8)}
                      {tk.createdAt ? ` · ${dateDhaka380(tk.createdAt)}` : ""}</span>
                  </span>
                  <button type="button" className="btn btn-ghost adm339-expand"
                    aria-expanded={open339}
                    aria-label={`${open339 ? "Hide" : "Show"} ticket ${tk.subject}`}
                    onClick={async () => setExp339((m) => ({ ...m, [expKey339]: !open339 }))}>
                    {open339 ? "▴ Hide / লুকান" : "▾ Details / বিস্তারিত"}</button>
                </div>
                {open339 && <>
                <div className="adm308-muted">{tk.category} · ref {tk.id.slice(0, 8)}</div>
                <p style={{ lineHeight: 1.6 }}>{tk.body}</p>
                {tk.replies.map((r, i) => <div key={i} className="ok" style={{ marginTop: 8 }}><b>{r.from}:</b> {r.text}</div>)}
                <div className="adm308-acts">{SUPPORT_MACROS342.map((m) => <button key={m} type="button" className="btn btn-ghost"
                  onClick={async () => setReply((prev384) => ({ ...prev384, [tk.id]:
                    macroAppend388(prev384[tk.id] || "", m) }))}>{cutSafe384(m.split(" / ")[0], 28)}…</button>)}</div>
                {tk.status === "closed" && <p className="adm324-warn" role="alert">🔒 Ticket closed — Reopen first, then reply (reply never silently reopens). / Ticket closed — আগে Reopen, তারপর reply।</p>}
                {!tk.ownerUid && <p className="adm324-warn" role="alert">⛔ No promoter account on this ticket — reply would reach nobody. / এই টিকিটে promoter account নেই — reply কারো কাছে যাবে না।</p>}
                <textarea className="input" style={{ marginTop: 10 }} rows={3} placeholder="Reply as Support…"
                  id={`reply384-${tk.id}`}
                  aria-label={"Reply to " + tk.subject} value={reply[tk.id] || ""}
                  onChange={(e) => setReply((prev384) => ({ ...prev384, [tk.id]: e.target.value }))} />
                <div className="adm308-muted" style={{ marginTop: 4 }}>{(reply[tk.id] || "").trim().length}/4000{(reply[tk.id] || "").trim().length > 4000 ? " — over limit, shorten / সীমার বেশি, ছোট করুন" : ""} · replies {tk.replies.length}/200{tk.replies.length >= 190 ? " ⛔ near cap — admin reply stopped so promoter can still reply / সীমার কাছে" : ""}</div>
                <div className="adm308-acts">
                  <button className="btn btn-purple" disabled={!!busy || tk.status === "closed" || !tk.ownerUid || tk.replies.length >= 190 || !(reply[tk.id] || "").trim() || (reply[tk.id] || "").trim().length > 4000} onClick={async () => {
                    const text = (reply[tk.id] || "").trim(); if (!text) return;
                    if (!replyIdRef384.current[tk.id])
                      replyIdRef384.current[tk.id] = "r384-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
                    await act("ticket.reply", tk.id, async () => {
                      await replyTicket(tk.id, "Support", text, "answered",
                        { expectedReplies384: tk.replies.length, replyId384: replyIdRef384.current[tk.id] }); // i313 atomic; i384 race+retry guards
                      delete replyIdRef384.current[tk.id];
                      setReply((prev384) => ({ ...prev384, [tk.id]: "" })); // i384 functional: other drafts survive
                    }, { uid: tk.ownerUid, icon: "🎧", text: `Support replied to "${tk.subject}".`, href: "/dashboard/support" });
                    // i384 Reply disables itself after clear; keep keyboard place in the box
                    if (document.activeElement === document.body)
                      document.getElementById(`reply384-${tk.id}`)?.focus({ preventScroll: true });
                  }}>Reply</button>
                  {tk.status !== "closed" && <button className="btn btn-ghost" disabled={!!busy} onClick={async () => {
                    const guard389 = ticketCloseGuard389(reply[tk.id] || ""); // i389 unsent draft never closed silently; draft stays in box, not sent
                    if (guard389.needsConfirm && !await confirm309(guard389.message)) return;
                    act("ticket.closed", tk.id,
                    () => setTicketStatus(tk.id, "closed", tk.replies.length, tk.status), // i384+i402r11 status CAS
                    tk.ownerUid ? { uid: tk.ownerUid, icon: "🎧", text: `Support closed your ticket "${tk.subject}". Reply there if you still need help.`, href: "/dashboard/support" } : undefined,
                    guard389.needsConfirm ? `closed with unsent draft kept389 (${guard389.chars} chars)` : undefined);
                  }}>Close{(reply[tk.id] || "").trim() ? ` (draft ${(reply[tk.id] || "").trim().length} unsent)` : ""}</button>}
                  {tk.status === "closed" && <button className="btn btn-ghost" disabled={!!busy} onClick={async () => act("ticket.open", tk.id,
                    () => setTicketStatus(tk.id, "open", tk.replies.length, tk.status), // i402r11 status CAS
                    tk.ownerUid ? { uid: tk.ownerUid, icon: "🎧", text: `Support reopened your ticket "${tk.subject}".`, href: "/dashboard/support" } : undefined)}>Reopen</button>}
                </div>
                </>}
              </div>
              ); })}
            <Skeleton329 name="tickets" /><QueueFooter329 name="tickets" count={tickets.length} />
            {tabReady329 && q.trim() && tickets.length > 0 && !tickets.filter(matchTicket380).length && <p className="adm308-muted">No tickets match “{q}”.</p>}
          {tabReady329 && pageMeta329.tickets?.loaded && !tickets.length && <p className="adm308-muted">No support tickets yet.</p>}
          </div>
          <div className="panel"><h3>✉️ Contact inbox</h3>
            {[...oldestFirst339(contact.filter((m) => m.status === "open")),
              ...oldestFirst339(contact.filter((m) => m.status !== "open"))]
              .filter(match).map((m) => { const expKey384 = "contact:" + m.id;
                const open384 = exp339[expKey384] ?? item329 === m.id;
                return (
              <div className={`adm308-card ${item329 === m.id ? "adm329-hit" : ""} ${m.status === "open" ? stripe339("contact", m.createdAt) : ""}`} id={`adm329-contact-${m.id}`} key={m.id}>
                <div className="adm339-row">
                  <span className="adm339-row-main">
                    <b>{m.topic || "Contact"}</b> <SB329 status={m.status} /><ItemLink329 id={m.id} />
                    {m.status === "open" && <> <AgeChip339 kind="contact" createdAt={m.createdAt} /></>}
                    <br /><span className="adm308-muted">{m.email}{m.reference ? ` · ref ${m.reference}` : ""}{m.createdAt ? ` · ${dateDhaka380(m.createdAt)}` : " · no date / তারিখ নেই"}</span>
                  </span>
                  <button type="button" className="btn btn-ghost adm339-expand"
                    aria-expanded={open384}
                    aria-label={`${open384 ? "Hide" : "Show"} contact message ${m.topic || ""}`}
                    onClick={async () => setExp339((mm) => ({ ...mm, [expKey384]: !open384 }))}>
                    {open384 ? "▴ Hide / লুকান" : "▾ Details / বিস্তারিত"}</button>
                </div>
                {open384 && <>
                <p style={{ lineHeight: 1.6 }}>{m.message}</p>
                {m.senderUid && m.senderUid !== "guest" && <div className="adm308-muted">Sender: {m.senderUid}</div>}{/* i402r48 sender uid was searchable, guest badge only */}
                <div className="adm308-acts">
                  {mailto390(m.email, m.topic) && <a className="btn btn-ghost" href={mailto390(m.email, m.topic)!}>Reply by email</a>}
                  {!mailto390(m.email, m.topic) && <span className="badge amber">⚠️ No valid email{m.email ? `: ${m.email}` : ""} / বৈধ ইমেইল নেই</span>}
                  {m.senderUid && m.senderUid !== "guest" && m.status !== "closed" && <button className="btn btn-ghost" disabled={!!busy}
                    onClick={async () => { if (!await confirm309(`Convert to support ticket?\n"${m.topic || "Contact"}" · ${m.email}\nContact will close, promoter will be notified; an existing closed ticket for this message will reopen.${m.message.length > 4000 || (m.topic || "").length > 119 ? "\n⚠️ Over ticket length limit — convert will block, reply by email." : ""}\n/ Ticket করবেন? Contact বন্ধ হবে, promoter জানবে।`)) return;
                      act("contact.to-ticket", m.id, async () => (await contactToTicket342(m)).transition390,
                      { uid: m.senderUid, icon: "🎧", text: `Your contact message "${m.topic || "Contact"}" is now a support ticket — reply there.`, href: "/dashboard/support" },
                      `${m.topic || "Contact"} · ${m.email}`); }}>🎧 Ticket</button>}
                  {(!m.senderUid || m.senderUid === "guest") && <span className="badge amber">Guest — email only / Guest, ইমেইল</span>}
                  {m.status !== "closed" && <button className="btn btn-ghost" disabled={!!busy}
                    onClick={async () => act("contact.closed", m.id, () => setContactStatus308(m.id, "closed", m.status))}>Mark closed</button>}
                  {m.status === "closed" && <button className="btn btn-ghost" disabled={!!busy}
                    onClick={async () => act("contact.open", m.id, () => setContactStatus308(m.id, "open", m.status))}>Reopen</button>}
                </div>
                </>}
              </div>
              ); })}
            <Skeleton329 name="contact inbox" /><QueueFooter329 name="contact inbox" count={contact.length} />
            {tabReady329 && q.trim() && contact.length > 0 && !contact.filter(match).length && <p className="adm308-muted">No contact messages match “{q}” in loaded {contact.length}{pageMeta329["contact inbox"]?.total != null ? ` of ${pageMeta329["contact inbox"].total}` : ""}{pageMeta329["contact inbox"]?.hasMore ? " — Load more to search the rest" : ""}.</p>}
          {tabReady329 && pageMeta329["contact inbox"]?.loaded && !contact.length && <p className="adm308-muted">No contact messages yet.</p>}
          </div>
        </>}

        {tab === "more" && <>
          <div className="panel"><h3>⚖️ Dispute queue · {counts329?.openDisputes ?? "?"} waiting</h3>
            {[...oldestFirst339(disputes.filter((d) => d.status === "open")),
              ...oldestFirst339(disputes.filter((d) => d.status !== "open"))]
              .filter(matchDispute380).map((d) => {
              const o319 = orders.find((x) => x.id === d.orderId);
              const cents319 = o319 ? centsOf250(o319) : 0;
              const proof319 = !!(o319 && (o319.proofLink || o319.proof?.liveLink));
              // i402r13 stamp-only proof (approved stamp, no link)
              // or unknown cap (no snapshot, no derivable campaign
              // cap) = typed override reason before release
              const stampOnly402r13 = !!o319 && !proof319
                && !!o319.proofApprovedAt308;
              const campCap402r13 = campOf360(o319?.campaignId);
              const capKnown402r13 = (o319?.capCents309 || 0) > 0
                || (!!campCap402r13
                  && Number.isInteger(campCap402r13.creatorsNeeded)
                  && (campCap402r13.creatorsNeeded || 0) >= 1
                  && (campCap402r13.budgetCents
                    ?? Math.round((campCap402r13.budget || 0) * 100)) > 0);
              // i402r18 views x rate gate parity with store release:
              // amount above countedViews x rate (or rate/views
              // unknown) needs the same typed override prompt.
              const rateOver402r18 = !!o319 && cents319 > 0
                && !((o319.ratePerMillion || 0) > 0
                  && (o319.countedViews || 0) > 0
                  && cents319 <= Math.ceil((o319.countedViews || 0)
                    * (o319.ratePerMillion || 0) * 100 / 1000000) + 1);
              // i402r26 float countedViews needs the same override
              const floatViews402r26 = !!o319
                && o319.countedViews !== undefined
                && !Number.isInteger(o319.countedViews);
              const releaseOverride402r13 = stampOnly402r13
                || rateOver402r18 || floatViews402r26
                || (o319 ? !capKnown402r13 : false);
              const reason319 = (disputeReason319[d.id] || "").trim();
              const reasonOk319 = reason319.length >= 3 && reason319.length <= 500; // i384 over-limit blocked, never silently cut
              // i389 every amount on card + confirms; lookup-failed
              // disputes are blind money actions (banner promises off)
              const money389 = o319 ? disputeMoney389({ grossCents: cents319,
                paidCents: o319.paidCents311 || 0, capCents: o319.capCents309,
                countedViews: o319.countedViews, ratePerMillion: o319.ratePerMillion }) : null;
              const moneyLine389 = money389 ? disputeMoneyLine389(money389) : "";
              const dispLookupFail389 = lookupFail371.includes("disputes");
              const orphan389 = disputeOrphanClose389({ hasOrder: !!o319,
                queueLoaded: !!pageMeta329.disputes?.loaded,
                queueLoading: !!pageMeta329.disputes?.loading,
                lookupFailed: dispLookupFail389 });
              return <div className={`adm308-card ${item329 === d.id ? "adm329-hit" : ""} ${d.status === "open" ? stripe339("dispute", d.createdAt) : ""}`} id={`adm329-dispute-${d.id}`} key={d.id}>
                <b>{d.reason || "Dispute"}</b> <SB329 status={d.status} /><ItemLink329 id={d.id} />
                {d.status === "open" && <> <AgeChip339 kind="dispute" createdAt={d.createdAt} /></>}
                <div className="adm308-muted">Promoter: <b>{users.find((x) => x.uid === d.raisedBy)?.name || d.raisedBy.slice(0, 12)}</b>
                  {" "}· Campaign: <b>{o319?.campaignTitle || campOf360(o319?.campaignId)?.title || "—"}</b>
                  {o319 ? <> · Remaining: <b>{money308(Math.max(0, cents319 - (o319.paidCents311 || 0)))}</b></> : null}
                  <br />Order {d.orderId.slice(0, 12)} · {d.detail}
                  {d.evidenceLink ? <> · <a href={safeHref309(d.evidenceLink)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>evidence: {d.evidenceLink} ↗</a><LinkHost392 url={d.evidenceLink} /></> : null}{/* i402r52 evidence was label-only, no host chip */}</div>
                <div className="adm308-muted" style={{ marginTop: 6 }}>
                  {o319 ? <>Order state: <b>{o319.status}</b> · {moneyLine389}
                    {" "}· Proof: {proof319
                      ? <><a href={safeHref309((o319.proofLink || o319.proof?.liveLink || "").trim())} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>submitted: {(o319.proofLink || o319.proof?.liveLink || "").trim()} ↗</a><LinkHost392 url={(o319.proofLink || o319.proof?.liveLink || "").trim()} /></>
                      : stampOnly402r13
                        ? <b>⚠️ approval stamp only, no proof link — override reason required to release</b>
                        : <b>none submitted</b>}
                    {o319 && !capKnown402r13
                      ? <> · <b>⚠️ cap unknown — override reason required to release</b></> : null}
                    {rateOver402r18
                      ? <> · <b>⚠️ amount above counted views × rate — override reason required to release</b></> : null}
                    {floatViews402r26
                      ? <> · <b>⚠️ counted views {o319.countedViews} not a whole number — override reason required to release</b></> : null}</>
                    : orphan389
                      ? <>⚠️ Order record missing{d.orderId ? ` (${d.orderId.slice(0, 12)})` : " (no orderId on dispute)"} — gross/paid/held/cap/views unknown, release impossible. Close-without-release only (store re-checks $0 in-tx). / Order record নেই — শুধু close করা যাবে।</>
                      : <>Order not loaded yet — refresh before deciding. Amount at stake unknown here. / Order লোড হয়নি — refresh করুন।</>}
                </div>
                {d.status !== "open" && d.resolutionReason319 && <div className="adm308-muted" style={{ marginTop: 6 }}>
                  Decision reason: {d.resolutionReason319}
                  {d.resolvedAmountCents319 !== undefined ? <> · Amount decided: {money308(d.resolvedAmountCents319)}</> : null}</div>}
                {d.status === "open" && <>
                  <input className="input" style={{ marginTop: 10 }} required minLength={3}
                    placeholder="Decision reason (required) / সিদ্ধান্তের কারণ (আবশ্যক)"
                    aria-label="Dispute decision reason" value={disputeReason319[d.id] || ""}
                    onChange={(e) => setDisputeReason319((prev384) => ({ ...prev384, [d.id]: e.target.value }))} />
                  <div className="adm308-muted" style={{ marginTop: 4 }}>{reason319.length}/500{reason319.length > 500 ? " — over limit, shorten / সীমার বেশি, ছোট করুন" : ""}</div>
                  <div className="adm308-acts">
                    <button className="btn btn-lime" disabled={!!busy || offline329 || dispLookupFail389 || !reasonOk319 || !o319 || !(proof319 || stampOnly402r13) || cents319 - (o319?.paidCents311 || 0) <= 0} // i371 remaining only; i389 lookup-failed = blind, off; i402r13 stamp-only releasable ONLY via typed override
                      title={dispLookupFail389 ? "Lookup failed — refresh before deciding / Lookup ব্যর্থ — refresh করুন" : cents319 - (o319?.paidCents311 || 0) <= 0 ? "Release blocked at $0.00 remaining — close without release / $0 ছাড়া যাবে না" : !(proof319 || stampOnly402r13) ? "No proof submitted — release is blocked / প্রমাণ নেই — টাকা ছাড়া বন্ধ" : undefined}
                      onClick={async () => { if (!await confirm309(`Release remaining ${money308(Math.max(0, cents319 - (o319?.paidCents311 || 0)))} to ${users.find((x) => x.uid === d.raisedBy)?.name || d.raisedBy.slice(0, 12)}?\nCampaign: ${o319?.campaignTitle || campOf360(o319?.campaignId)?.title || "—"}\n${moneyLine389}\nReason: ${reason319}${releaseOverride402r13 ? `\n⚠️ ${stampOnly402r13 ? "Stamp-only proof (no canonical link, registry skipped)" : "Cap unknown"} — a typed override reason will be required next (audited).` : ""}\n/ Promoter-কে remaining ছাড়বেন?`)) return;
                      let override402r13 = "";
                      if (releaseOverride402r13) { // i402r13 typed override, audited
                        const typed402r13 = await prompt397(
                          `⛔ ${stampOnly402r13 ? "Stamp-only proof — no canonical proof link, duplicate registry cannot check this release" : floatViews402r26 ? `Counted views ${o319?.countedViews} are not a whole number` : rateOver402r18 ? `Amount ${money308(cents319)} is above counted views × rate (${(o319?.countedViews || 0).toLocaleString("en-US")} views × $${o319?.ratePerMillion ?? "—"}/1M)` : "Per-promoter cap is UNKNOWN — no ceiling protects this release"}.\nReleasing remaining ${money308(Math.max(0, cents319 - (o319?.paidCents311 || 0)))} of ${money308(cents319)} gross.\nType the override reason to release anyway (audited) / Override-এর কারণ লিখুন (audit হবে):`, "");
                        if (!typed402r13 || typed402r13.trim().length < 3) return;
                        override402r13 = typed402r13.trim();
                      }
                      act("dispute.release-promoter" + (override402r13 ? ".override402r13" : ""), d.id,
                      () => withDupOverride377((dupReason377) => resolveDispute308(d.id, d.orderId, true, { reason319, confirmedAmountCents319: cents319, dupOverrideReason377: dupReason377, overrideReason402r13: override402r13 }), prompt397), // i377 registry
                      { uid: d.raisedBy, icon: "⚖️", text: `Your dispute was resolved and ${money308(Math.max(0, cents319 - (o319?.paidCents311 || 0)))} was released to your balance. Reason: ${reason319}`, href: "/dashboard/payment" },
                      `${moneyLine389} · ${reason319}${override402r13 ? ` · OVERRIDE402r13: ${override402r13}` : ""}`); }}>
                      Release remaining {money308(Math.max(0, cents319 - (o319?.paidCents311 || 0)))} of {money308(cents319)} to promoter</button>
                  </div>
                  {!proof319 && !stampOnly402r13 && o319 && <p className="adm308-muted" style={{ marginTop: 6 }}>Release is blocked: no proof submitted on this order. / টাকা ছাড়া বন্ধ আছে: এই অর্ডারে প্রমাণ জমা হয়নি।</p>}
                  {o319 && cents319 <= 0 && <p className="adm308-muted" style={{ marginTop: 6 }}>⛔ Release blocked: amount is $0.00 — close without release instead. / টাকা $0 — release ছাড়া close করুন।</p>}
                  <div style={{ marginTop: 16, paddingTop: 12, borderTop: "1px dashed var(--line,#ddd)" }}>
                    <p className="adm308-muted" style={{ margin: "0 0 8px" }}>⚠️ Danger zone / বিপদ এলাকা</p>
                    {!!o319 && ((o319.paidCents311 || 0) > 0 || o319.proofApprovedAt308) &&
                      <p className="adm308-muted">⛔ Close without release is blocked — money was already approved/paid on this order. Release only. / Close বন্ধ — এই অর্ডারে টাকা আগেই approved/paid। শুধু release।</p>}
                    <button className="btn adm329-danger" style={{ marginTop: 12 }} disabled={!!busy || offline329 || dispLookupFail389 || !reasonOk319 || (!o319 && !orphan389) || (o319?.paidCents311 || 0) > 0 || !!o319?.proofApprovedAt308}
                      onClick={async () => { const rem376 = Math.max(0, cents319 - (o319?.paidCents311 || 0));
                        const earned376 = rem376 > 0 && !!(proof319 || (o319?.countedViews || 0) > 0);
                        let forfeit376: number | undefined;
                        if (orphan389) { // i389 order record missing: typed CLOSE + 10+ reason; store tx fail-closes on any real amount
                          if (reason319.length < 10) { await alert397("Reason must be 10+ characters to close a dispute with a missing order record. / Order record ছাড়া close করতে কারণ ১০+ অক্ষর হতে হবে।"); return; }
                          const typed389 = await prompt397(`⛔ Order record missing — gross/paid/held/cap/views unknown, nothing can be released. Closing confirms $0.00; if a real amount exists the store blocks this.\nReason: ${reason319}\nType CLOSE to continue / চালাতে CLOSE টাইপ করুন:`, "");
                          if (typed389 === null || typed389.trim().toUpperCase() !== "CLOSE") return;
                        } else if (earned376) { // i376 legacy earned money: exact typed forfeit
                          if (reason319.length < 10) { await alert397("Reason must be 10+ characters to forfeit earned money. / টাকা বাদ দিতে কারণ ১০+ অক্ষর হতে হবে।"); return; }
                          const typed376 = await prompt397(`⛔ Closing FORFEITS the earned remaining ${money308(rem376)} — the order will be cancelled and this money erased.\n${moneyLine389}\nReason: ${reason319}\nType the exact remaining amount in USD (${(rem376 / 100).toFixed(2)}) to continue / হুবহু remaining অঙ্ক USD-তে টাইপ করুন:`, "");
                          if (typed376 === null || Math.round(Number(typed376) * 100) !== rem376) return;
                          forfeit376 = rem376;
                        } else if (!await confirm309(`Close this dispute WITHOUT releasing ${money308(rem376)} remaining? Promoter: ${users.find((x) => x.uid === d.raisedBy)?.name || d.raisedBy.slice(0, 12)} · Campaign: ${o319?.campaignTitle || campOf360(o319?.campaignId)?.title || "—"}. The order will be cancelled.\n${moneyLine389}\nReason: ${reason319}\n/ Release ছাড়া close করবেন?`)) return;
                        act("dispute.close-no-release", d.id,
                      () => resolveDispute308(d.id, d.orderId, false, { reason319, confirmedAmountCents319: orphan389 ? 0 : cents319, forfeitTypedCents376: forfeit376 }),
                      { uid: d.raisedBy, icon: "⚖️", text: orphan389 ? `Your dispute was closed (order record missing, nothing released). Reason: ${reason319} Contact support if you think this is a mistake.` : `Your dispute was closed without release (${money308(rem376)} remaining of ${money308(cents319)} gross not released). Reason: ${reason319} Contact support if you think this is a mistake.`, href: "/dashboard/support" },
                      orphan389 ? `order-missing389 $0.00 confirmed · ${reason319}` : `${moneyLine389} · ${reason319}`); }}>⚠️ {orphan389 ? "Close dispute (order missing, $0.00 confirmed) / Order নেই — close" : proof319 || (o319?.countedViews || 0) > 0 ? `Forfeit ${money308(Math.max(0, cents319 - (o319?.paidCents311 || 0)))} / টাকা বাদ যাবে` : "Close without release"} (remaining {money308(Math.max(0, cents319 - (o319?.paidCents311 || 0)))} of {money308(cents319)})</button>
                  </div>
                </>}
              </div>;
            })}
            <Skeleton329 name="disputes" /><QueueFooter329 name="disputes" count={disputes.length} />
            {tabReady329 && q.trim() && disputes.length > 0 && !disputes.filter(matchDispute380).length && <p className="adm308-muted">No disputes match “{q}”.</p>}
          {tabReady329 && pageMeta329.disputes?.loaded && !disputes.length && <p className="adm308-muted">No disputes.</p>}
          </div>
          <div className="panel"><h3>🚩 Guest reports queue · {counts329?.openReports ?? "?"} waiting</h3>
            {[...oldestFirst339(reports.filter((r) => ["open", "under-review"].includes(r.status))),
              ...oldestFirst339(reports.filter((r) => !["open", "under-review"].includes(r.status)))]
              .filter(match).map((r) => (
              <div className={`adm308-card ${item329 === r.id ? "adm329-hit" : ""} ${["open", "under-review"].includes(r.status) ? stripe339("report", r.createdAt) : ""}`} id={`adm329-report-${r.id}`} key={r.id}>
                <b>{r.reason}</b> <SB329 status={r.status} /><ItemLink329 id={r.id} />
                {["open", "under-review"].includes(r.status) && <> <AgeChip339 kind="report" createdAt={r.createdAt} /></>}
                <div className="adm308-muted">{r.id} · {r.targetType}: {r.targetName || r.targetId} · {r.detail}{r.createdAt ? ` · ${dateDhaka380(r.createdAt)}` : " · no date / তারিখ নেই"}
                  {r.evidenceLink ? <> · <a href={safeHref309(r.evidenceLink)} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>evidence: {r.evidenceLink} ↗</a><LinkHost392 url={r.evidenceLink} /></> : null}{/* i402r52 evidence was label-only, no host chip */}
                  {r.blockRequested ? " · block requested" : ""}{r.freezeRequested ? " · ❄ freeze requested" : ""}{r.urgency && r.urgency !== "normal" ? ` · ⚠️ ${r.urgency}` : ""}{r.contact ? ` · contact: ${r.contact}` : ""}{r.reporterUid ? ` · Reporter: ${r.reporterUid}` : ""}</div>{/* i402r48 reporter was searchable but invisible */}
                {(() => { const t391 = repTarget391[r.id]; return <>
                  {t391 && t391 !== "loading" && t391 !== "error" &&
                    <div className="adm308-muted">🎯 {targetLine391(t391)}</div>}
                  {t391 === "error" && <div className="adm308-muted">⚠️ Target check failed — retry / Target যাচাই হয়নি</div>}
                  <div className="adm308-acts">
                    <button className="btn btn-ghost" disabled={!!busy || t391 === "loading"}
                      onClick={async () => { setRepTarget391((m) => ({ ...m, [r.id]: "loading" }));
                        try { const found391 = await fetchReportTarget391(r.targetType, r.targetId);
                          setRepTarget391((m) => ({ ...m, [r.id]: found391 })); }
                        catch { setRepTarget391((m) => ({ ...m, [r.id]: "error" })); } }}>
                      {t391 === "loading" ? "…" : "🎯 Check target + amounts / Target ও টাকা দেখুন"}</button>
                    {t391 && t391 !== "loading" && t391 !== "error" && t391.found && r.status !== "dismissed" && r.status !== "action-taken" && <>
                      {(t391.kind === "promoter") && !t391.suspended &&
                        <button className="btn adm329-danger" disabled={!!busy} onClick={async () => {
                          if (!await confirm309(`⛔ Suspend ${t391.name} from this report + mark action-taken?\n${targetLine391(t391)}\nReport: ${r.reason}${r.freezeRequested ? " · ❄ freeze requested" : ""}${r.blockRequested ? " · block requested" : ""}\nThey cannot apply; profile hidden. Earned money stays recorded. / Suspend করবেন?`)) return;
                          act("report.suspend391", r.id, async () => { await executeReportAction391(r.id, "suspend", "", { uid: t391.uid, kind: t391.kind, id: t391.id }); },
                            { uid: t391.uid, icon: "⛔", text: "Your promoter account has been suspended after a report review. Contact support if you think this is a mistake.", href: "/dashboard/support" },
                            `suspend ${t391.name} · ${targetLine391(t391)} · ${r.reason}`); }}>⛔ Suspend target</button>}
                      {(t391.kind === "promoter" || t391.kind === "order") && !t391.payoutHold &&
                        <button className="btn adm329-danger" disabled={!!busy} onClick={async () => {
                          if (!await confirm309(`❄ Payout hold (freeze) ${t391.kind === "order" ? "the order creator" : t391.name} + mark action-taken?\n${targetLine391(t391)}\nReport: ${r.reason}\nNo payout can be paid while hold is ON. / Payout hold করবেন?`)) return;
                          act("report.payout-hold391", r.id, async () => { await executeReportAction391(r.id, "payout-hold", "", { uid: t391.uid, kind: t391.kind, id: t391.id }); },
                            t391.uid ? { uid: t391.uid, icon: "❄", text: "A payout hold was placed on your account after a report review. Contact support for details.", href: "/dashboard/support" } : undefined,
                            `payout-hold ${t391.name} · ${targetLine391(t391)} · ${r.reason}`); }}>❄ Payout hold target</button>}
                      {t391.kind === "campaign" && t391.status === "live" &&
                        <button className="btn adm329-danger" disabled={!!busy} onClick={async () => {
                          const wait402r34 = await fetchCampaignWaitingCount402r34(t391.id); // i402r34 exact, unknown never 0
                          const waitLine402r34 = wait402r34 === null
                            ? "waiting applications unknown (exact count unavailable — not 0) / waiting-এর সঠিক হিসাব পাওয়া যায়নি"
                            : `waiting applications ${wait402r34} exact (server count)`;
                          if (!await confirm309(`⏸ Pause campaign "${t391.name}" + mark action-taken?\n${targetLine391(t391)} · ${waitLine402r34}\nReport: ${r.reason}\nNew applications stop; unpaid orders stay payable. Waiting applications are NOT auto-rejected or notified. / Pause করবেন? waiting application auto-reject/notify হবে না।`)) return;
                          act("report.pause-campaign391", r.id, async () => { await executeReportAction391(r.id, "pause-campaign", "", { uid: t391.uid, kind: t391.kind, id: t391.id }); },
                            undefined, `pause ${t391.name} · ${targetLine391(t391)} · ${r.reason}`); }}>⏸ Pause campaign</button>}
                    </>}
                  </div>
                </>; })()}
                <div className="adm308-acts">
                  {(r.status === "open" ? ["under-review", "action-taken", "dismissed"]
                    : ["open", "under-review", "action-taken", "dismissed"]).map((s) => (
                    <button key={s} className="btn btn-ghost" disabled={!!busy} aria-pressed={r.status === s}
                      onClick={async () => {
                        // i390 terminal = confirm w/ flags; same-status
                        // click = public-status resync; action-taken
                        // is STATUS ONLY (no block/freeze executes)
                        const flags390 = [r.urgency && r.urgency !== "normal" ? `⚠️ ${r.urgency}` : "",
                          r.blockRequested ? "block requested" : "",
                          r.freezeRequested ? "❄ freeze requested" : ""].filter(Boolean).join(" · ");
                        if (s === r.status && !await confirm309(`Resync public status to "${s}"?\n${r.reason} · ${r.targetType}: ${r.targetName || r.targetId}${flags390 ? `\n${flags390}` : ""}\n/ Public status আবার মিলিয়ে দেবেন?`)) return;
                        const checked391 = repTarget391[r.id];
                        const targetNote391 = checked391 && checked391 !== "loading" && checked391 !== "error"
                          ? `\n🎯 ${targetLine391(checked391)}`
                          : (r.blockRequested || r.freezeRequested)
                            ? "\n⚠️ Target amounts NOT checked — use 🎯 Check target first if block/freeze should execute. / Target টাকা যাচাই হয়নি।" : "";
                        if (s !== r.status && ["action-taken", "dismissed"].includes(s)
                          && !await confirm309(`Mark report ${s}?${s === "action-taken" ? " STATUS ONLY — no block/freeze/money action runs from this button (use the 🎯 target buttons to execute)." : ""}\n${r.reason} · ${r.targetType}: ${r.targetName || r.targetId}${flags390 ? `\n${flags390}` : ""}${targetNote391}\nReporter sees "${s}" on the public status page. / Reporter public page-এ "${s}" দেখবে।`)) return;
                        act("report." + s, r.id, () => setReportStatus(r.id, s, r.status),
                          undefined, `${r.status} → ${s} · ${r.reason} · ${r.targetType}: ${r.targetName || r.targetId}${flags390 ? ` · ${flags390}` : ""}`);
                      }}>{s === "open" ? "↩ Reopen" : s === "action-taken" ? "action-taken (status only)" : s}{r.status === s ? " ✔ (resync)" : ""}</button>
                  ))}
                </div>
              </div>
            ))}
            <Skeleton329 name="reports" /><QueueFooter329 name="reports" count={reports.length} />
            {tabReady329 && q.trim() && reports.length > 0 && !reports.filter(match).length && <p className="adm308-muted">No reports match “{q}” in loaded {reports.length}{pageMeta329.reports?.total != null ? ` of ${pageMeta329.reports.total}` : ""}{pageMeta329.reports?.hasMore ? " — Load more to search the rest" : ""}.</p>}
          {tabReady329 && pageMeta329.reports?.loaded && !reports.length && <p className="adm308-muted">No guest reports yet.</p>}
            <div className="adm308-acts">
              <button className="btn btn-ghost" disabled={!!busy || orphan391 === "loading"}
                onClick={async () => { setOrphan391("loading");
                  try { setOrphan391(await fetchOrphanReportStatus391()); }
                  catch { setOrphan391("error"); } }}>
                {orphan391 === "loading" ? "…" : "🔎 Orphan public statuses / Orphan status দেখুন"}</button>
            </div>
            {orphan391 === "error" && <p className="adm308-muted">⚠️ Orphan check failed — retry / যাচাই হয়নি</p>}
            {orphan391 && orphan391 !== "loading" && orphan391 !== "error" && <>
              <p className="adm308-muted">Scanned {orphan391.scanned} public statuses{orphan391.truncated ? " · ⚠️ TRUNCATED at scan cap — more may exist" : ""} · orphans {orphan391.orphans.length}</p>
              {orphan391.orphans.map((o391) => (
                <div className="adm308-card" key={o391.id}>
                  <b>{o391.reason || "Report"}</b> <SB329 status={o391.status} />
                  <div className="adm308-muted">{o391.id} · {o391.targetType} · ⚠️ private report missing — public status stuck / Private report নেই</div>
                  <div className="adm308-acts">
                    <button className="btn adm329-danger" disabled={!!busy} onClick={async () => {
                      const typed391 = await prompt397(`Close orphan public status ${o391.id} as dismissed? No private report exists; no money/target action runs.\nType CLOSE to continue / চালাতে CLOSE টাইপ করুন:`, "");
                      if (typed391 === null || typed391.trim().toUpperCase() !== "CLOSE") return;
                      act("report.orphan-close391", o391.id,
                        async () => { await closeOrphanReportStatus391(o391.id); setOrphan391(null); },
                        undefined, `orphan ${o391.status} → dismissed · ${o391.reason}`); }}>
                      Close orphan status / Orphan close</button>
                  </div>
                </div>))}
            </>}
          </div>
          <details className="panel" onToggle={(e) => { const open375 = (e.target as HTMLDetailsElement).open;
              if (open375) lazyOpenRef375.current.add("reviews"); else lazyOpenRef375.current.delete("reviews"); // i375 refresh reloads open panels
              if (open375) // i371 lazy panel reloads fresh on every open
              loadQueue329("reviews", "reviews", fetchAdminReviews308, setReviews, (r) => r.id); }}>
            <summary style={{ fontWeight: 800, cursor: "pointer", minHeight: 48 }}>
              ⭐ Reviews moderation</summary>
            {reviews.filter(match).map((r) => (
              <div className={`adm308-card ${item329 === r.id ? "adm329-hit" : ""}`} id={`adm329-review-${r.id}`} key={r.id}>
                <b>{r.stars > 0 ? "★".repeat(r.stars) + ` ${r.stars}/5` : "☆ No rating / রেটিং নেই"}</b> {r.name}
                <div className="adm308-muted">{r.creatorUsername ? "@" + r.creatorUsername : "no username"} · {r.when}<br />{r.text}</div>
                <div className="adm308-acts">
                  <button className="btn adm329-danger" disabled={!!busy}
                    onClick={async () => { if (await confirm309(`Delete this review permanently?\n${r.stars > 0 ? `${r.stars}/5` : "No rating"} · ${r.name}${r.creatorUsername ? " · @" + r.creatorUsername : ""}${r.when ? ` · ${r.when}` : ""}\n"${r.text.slice(0, 200)}${r.text.length > 200 ? "…" : ""}"\n/ এই review স্থায়ীভাবে মুছবেন?`)) act("review.delete", r.id, () => deleteReview308(r.id), undefined, `${r.stars}/5 ${r.name}${r.creatorUsername ? " @" + r.creatorUsername : ""}`); }}>🗑 Delete review</button>
                </div>
              </div>
            ))}
            <Skeleton329 name="reviews" /><QueueFooter329 name="reviews" count={reviews.length} />
            {tabReady329 && q.trim() && reviews.length > 0 && !reviews.filter(match).length && <p className="adm308-muted">No reviews match “{q}”.</p>}
          {pageMeta329.reviews?.loaded && !reviews.length && <p className="adm308-muted">No reviews yet.</p>}
          </details>
          <div className="panel"><h3>🔔 Send notification to a promoter</h3>
            <div className="adm308-form">
              <label>Promoter<select className="input" value={notifTo} onChange={(e) => setNotifTo(e.target.value)}>
                <option value="">Choose promoter…</option>
                {notifTo && !users.some((u) => u.uid === notifTo) &&
                  <option value={notifTo}>Selected promoter ({notifTo.slice(0, 12)}…)</option>}
                {[...users].sort((x, y) => (x.name || "").localeCompare(y.name || "") || (x.username || "").localeCompare(y.username || "")).map((u) => <option key={u.uid} value={u.uid}>{u.name}{u.username ? ` (@${u.username})` : ""} · {u.uid.slice(0, 6)}</option>)}
              </select></label>
              <label>Message<input className="input" value={notifText} onChange={(e) => setNotifText(e.target.value)}
                placeholder="Message shown in their notifications"
                onKeyDown={(e) => { // i381 Enter = send (confirm-gated, IME-safe)
                  if (adminEnter381(e.key, e.nativeEvent.isComposing, "send"))
                    sendManualNotif381(); }} /></label>
            </div>
            {(() => { const g381 = notificationGuard381(notifText); return notifText.trim() &&
              <p className={g381.over ? "adm322-warn" : "adm308-muted"} role={g381.over ? "alert" : undefined}>
                {g381.chars}/{NOTIFICATION_MAX381}{g381.over ? ` · ⛔ ${g381.over} over — shorten, send blocked / বেশি — ছোট করুন` : ""}</p>; })()}
            {!pageMeta329.promoters?.loaded
              ? <p className="adm308-muted">⏳ Promoter list loading… / প্রমোটার তালিকা লোড হচ্ছে…</p>
              : pageMeta329.promoters?.hasMore && <p className="adm308-muted">
              ⚠️ Loaded promoters only ({users.length}{pageMeta329.promoters.total != null ? ` of ${pageMeta329.promoters.total}` : ""} — Load more in Promoters tab for the rest). / শুধু লোড করা প্রমোটার।</p>}
            <div className="adm308-acts">
              <button className="btn btn-purple" disabled={!!busy || !notifTo || !notifText.trim()
                  || notificationGuard381(notifText).over > 0}
                onClick={sendManualNotif381}>Send notification</button>
            </div>
          </div>
          <div className="panel adm324-danger"><h3>⛔ Danger zone — kill switch / জরুরি বন্ধ</h3>
            {([["applies", "New applications / নতুন আবেদন",
                 "Promoters cannot apply to campaigns until reopened / Reopen না করলে promoter apply করতে পারবে না",
                 "Promoters can apply to campaigns now / এখন promoter apply করতে পারবে"],
               ["withdraws", "Withdraw requests / উত্তোলন রিকোয়েস্ট",
                 "Promoters cannot request a payout until reopened / Reopen না করলে payout request করা যাবে না",
                 "Promoters can request a payout now / এখন payout request করা যাবে"],
               ["payouts", "Record payouts / পেআউট রেকর্ড",
                 "You cannot record a payment until reopened / Reopen না করলে payment record করা যাবে না",
                 "You can record payments now / এখন payment record করা যাবে"]] as const).map(([k, label, pausedDesc402r13, openDesc402r13]) => (
              <div className="adm324-killrow" key={k}>
                <div><b>{label}</b> <span className={kill324[k] ? "badge red" : "badge green"}>
                  {!killLoaded374 ? "… unknown / অজানা" : kill324[k] ? "⛔ PAUSED / বন্ধ" : "✔ Open / চালু"}</span>
                  {/* i402r13 description follows the actual state —
                      an Open leg never reads "cannot ... until reopened" */}
                  <div className="adm308-muted">{!killLoaded374
                    ? "State unknown — loading / অবস্থা অজানা — লোড হচ্ছে"
                    : kill324[k] ? pausedDesc402r13 : openDesc402r13}</div></div>
                <button className={kill324[k] ? "btn btn-lime" : "btn btn-ghost"} disabled={!!busy || !killLoaded374}
                  aria-pressed={kill324[k]}
                  onClick={async () => { const next324 = { ...kill324, [k]: !kill324[k] };
                    if (!kill324[k] && !await confirm309(`PAUSE ${label}? This takes effect immediately.\nWaiting now: applications ${stats.pendingApps ?? "—"} · proofs ${stats.pendingProofs ?? "—"} · payouts ${stats.pendingPayoutCount ?? "—"} (${stats.pendingPayoutCents != null ? money308(stats.pendingPayoutCents) : "—"}).\n/ বন্ধ করবেন?`)) return; // i402r19 pause names figures like reopen
                    // i388 reopen was one-tap with no figures
                    if (kill324[k] && !await confirm309(`REOPEN ${label}?\nWaiting now: applications ${stats.pendingApps ?? "—"} · proofs ${stats.pendingProofs ?? "—"} · payouts ${stats.pendingPayoutCount ?? "—"} (${stats.pendingPayoutCents != null ? money308(stats.pendingPayoutCents) : "—"}).\n/ আবার চালু করবেন?`)) return;
                    act(`kill.${k}.${next324[k] ? "pause" : "open"}324`, "siteConfig",
                      async () => { await saveKillSwitch324(next324, k); setKill324(next324); }); }}>
                  {kill324[k] ? "✔ Reopen / আবার চালু" : "⛔ Pause / বন্ধ করুন"}</button>
              </div>))}
          </div>
          <div className="panel"><h3>📣 Announcement banner</h3>
            {(() => { const st380 = announcementState380(annLive380, ann); return <>
            <p className="adm308-muted">Live / লাইভ: <b>{announcementLiveLabel381(annKind381, annLive380, annExpired381, annLive380 !== null)}</b>
              {annLive380?.text && annKind381 !== "missing" ? ` · “${annLive380.text}”` : ""}
              {annLive380 && annKind381 === "live" ? ` · Target: ${annLive380.target342 || "all"} · Expiry: ${annLive380.expiresAt342 ? `${annLive380.expiresAt342} (Asia/Dhaka, last day)` : "—"}` : ""}
              {annInvalid390 ? <><br /><span role="alert">⚠️ Saved announcement: {annInvalid390}. Turn on with a valid expiry/target to fix. / সেভ করা announcement-এ সমস্যা।</span></> : null}
              <br />Audience / কারা দেখবে: All = {announcementAudience392("all", annAudience392)} · Promoters = {announcementAudience392("promoters", annAudience392)} · Verified = {announcementAudience392("verified", annAudience392)}</p>
            <input className="input" placeholder="Banner text…" aria-label="Announcement text"
              value={ann.text} onChange={(e) => { annDirtyRef380.current = true;
                setAnn({ ...ann, text: e.target.value }); }}
              onKeyDown={(e) => { // i381 Enter never turns banner on — blur only
                if (adminEnter381(e.key, e.nativeEvent.isComposing, "blur"))
                  e.currentTarget.blur(); }} />
            <p className={st380.over ? "adm322-warn" : "adm308-muted"} role={st380.over ? "alert" : undefined}>
              {st380.chars}/{ANNOUNCEMENT_MAX380}{st380.over ? ` · ⛔ ${st380.over} over — shorten, Turn on blocked / বেশি — ছোট করুন` : ""}
              {st380.dirty && annLive380 ? " · ✏️ Draft not live / Draft লাইভ নয়" : ""}</p>
            <div className="adm308-form" style={{ marginTop: 8 }}>
              <label>Expiry (Asia/Dhaka)<input className="input" type="date" min={todayDhaka314()} value={ann.expiresAt342 || ""} onChange={(e) => { annDirtyRef380.current = true; setAnn({ ...ann, expiresAt342: e.target.value }); }} /></label>
              <label>Target<select className="input" value={ann.target342 || "all"} onChange={(e) => { annDirtyRef380.current = true; setAnn({ ...ann, target342: e.target.value }); }}>
                <option value="all">All</option><option value="promoters">Promoters</option><option value="verified">Verified</option></select></label>
            </div>
            {ann.text.trim() && <div className="adm308-card" style={{ marginTop: 8 }}>
              <span className="badge amber">Draft preview / Draft</span> 📣 {ann.text.trim()}</div>}
            <div className="adm308-acts">
              <button className="btn btn-purple" disabled={!!busy || !ann.text.trim() || st380.over > 0 || (!!ann.expiresAt342 && ann.expiresAt342 < todayDhaka314())}
                title={st380.over ? ERR309["announcement-too-long380"] : ann.expiresAt342 && ann.expiresAt342 < todayDhaka314() ? ERR309["announcement-expiry-past368"] : undefined}
                onClick={async () => { // i381 live unknown (load failed): confirm overwrite unseen banner
                if ((annKind381 === "failed" || annKind381 === "unknown")
                    && !await confirm309(`Live announcement could not load — turning ON will replace whatever is live now with:\n“${ann.text.trim()}”\n/ লাইভ অবস্থা লোড হয়নি — এখন যা লাইভ আছে তা বদলে যাবে।`)) return;
                // i392 turn-on always confirms with exact audience
                // (was: fresh banner one-tap, recipient count unseen;
                // a Verified banner could reach 0 people silently)
                if (!await confirm309(`${annLive380?.on ? "Replace live announcement?" : "Turn announcement ON?"}\n${annLive380?.on ? `Now: “${annLive380.text}” · target ${annLive380.target342 || "all"} · expiry ${annLive380.expiresAt342 || "—"}\n` : ""}New: “${ann.text.trim()}” · target ${ann.target342 || "all"} · expiry ${ann.expiresAt342 || "—"}\nAudience: ${announcementAudience392(ann.target342 || "all", annAudience392)}\n/ Announcement চালু করবেন?`)) return;
                act("announcement.on", "siteConfig", async () => {
                const v = { on: true, text: ann.text.trim(), expiresAt342: ann.expiresAt342 || "", target342: ann.target342 || "all" };
                // i402r13 CAS on RAW stored on/expiry/target; a
                // failed/unknown load already confirmed overwrite
                // of the unseen banner, so no CAS then.
                const cas402r13 = (annKind381 === "failed"
                    || annKind381 === "unknown") ? {}
                  : { expectedOn402r11: annLive380
                        ? (annLive380.rawOn402r13 ?? annLive380.on) : false,
                      expectedText402r11: annLive380?.text || "",
                      expectedExpires402r13: annLive380?.expiresAt342 || "",
                      expectedTarget402r13: annLive380?.target342 || "all" };
                await saveAnnouncement(true, v.text, { ...v, ...cas402r13 }); // i309 remote first; i380 no silent truncate
                annDirtyRef380.current = false; setAnn(v);
                setAnnLive380({ ...v, rawOn402r13: true });
                setAnnKind381("live"); setAnnExpired381(false); setAnnInvalid390(""); // i381+i390
                try { localStorage.setItem("bhuiyan-announcement", JSON.stringify(v)); } catch {}
              }); }}>Turn on{st380.dirty && annLive380?.on ? " (update live)" : ""}</button>
              <button className="btn btn-ghost" disabled={!!busy || !(announcementTurnOff388(annKind381, annLive380 ? annLive380.on : null).can || annExpired381)} onClick={async () => { // i390 expired-ON stored doc clearable
                // i388 live unknown/failed: owner can still turn an
                // unseen banner OFF (confirm); text saved off is the
                // draft only in that case, never shown (on:false)
                if (announcementTurnOff388(annKind381, annLive380 ? annLive380.on : null).confirm
                    && !await confirm309("Live announcement could not load — turn it OFF anyway? Whatever banner is live will stop showing. / লাইভ অবস্থা লোড হয়নি — তবু বন্ধ করবেন?")) return;
                act("announcement.off", "siteConfig", async () => {
                // i380 turn-off saves the LIVE text off — the unsaved
                // draft is never persisted as the announcement, and
                // stays in the box as a draft.
                const live380 = annLive380 || { on: false, text: ann.text.trim(),
                  expiresAt342: ann.expiresAt342 || "", target342: ann.target342 || "all" };
                const v = { ...live380, on: false };
                const cas402r13 = (annKind381 === "failed"
                    || annKind381 === "unknown") ? {} // i402r13 confirmed unseen overwrite
                  : { expectedOn402r11: annLive380
                        ? (annLive380.rawOn402r13 ?? annLive380.on) : false,
                      expectedText402r11: annLive380?.text || "",
                      expectedExpires402r13: annLive380?.expiresAt342 || "",
                      expectedTarget402r13: annLive380?.target342 || "all" };
                await saveAnnouncement(false, v.text, { ...v, ...cas402r13 });
                setAnnLive380({ ...v, rawOn402r13: false });
                setAnnKind381("live"); setAnnExpired381(false); setAnnInvalid390(""); // i381+i390
                try { localStorage.setItem("bhuiyan-announcement", JSON.stringify(v)); } catch {}
              }); }}>Turn off</button>
            </div>
            {!!ann.expiresAt342 && ann.expiresAt342 < todayDhaka314() &&
              <p className="adm324-warn" role="alert">⛔ {ERR309["announcement-expiry-past368"]}</p>}
            </>; })()}
          </div>
          <details className="panel" onToggle={(e) => { const open375 = (e.target as HTMLDetailsElement).open;
              if (open375) lazyOpenRef375.current.add("audit log"); else lazyOpenRef375.current.delete("audit log"); // i375 refresh reloads open panels
              if (open375) // i371 lazy panel reloads fresh on every open
              loadQueue329("audit log", "audit log", fetchAuditLogs, setAudit, (x) => x.id); }}>
            <summary style={{ fontWeight: 800, cursor: "pointer", minHeight: 48 }}>
              🧾 Admin audit log</summary>
            {(() => { const rows369 = audit.filter((e) => (auditFilter342 === "all" || e.action.includes(auditFilter342))
                && match(e)); // i369 filter AND search, CSV = shown rows
              return <div className="adm308-acts">
              {["all", "payout", "campaign", "application", "order", "promoter", "verify", "dispute",
                "ticket", "contact", "report", "review", "notification", "kill", "announcement",
                "backup", "deletion", "bulk"].map((f) =>
              <button key={f} className="btn btn-ghost" aria-pressed={auditFilter342 === f} onClick={() => setAuditFilter342(f)}>{f}</button>)}
              <button className="btn btn-ghost" disabled={!rows369.length} onClick={async () => {
                // i380 audit-CSV export is itself audited, fail-closed;
                // i389 scope (filter+search+loaded/total+truncation)
                // confirmed like payout CSV and recorded in the entry
                const scope389 = auditExportScope389({ rows: rows369.length,
                  filter: auditFilter342, search: q, loaded: audit.length,
                  total: pageMeta329["audit log"]?.total ?? null,
                  hasMore: !!pageMeta329["audit log"]?.hasMore });
                if (scope389.needsConfirm && !await confirm309(scope389.confirmText)) return;
                if (exportBusyRef380.current) return; exportBusyRef380.current = true;
                try {
                if (!await auditSensitive380("audit.csv-export380", "auditLogs",
                  scope389.auditDetail)) return;
                downloadBlob381(new Blob([auditCsv368(rows369)], { type: "text/csv;charset=utf-8" }),
                  `iftopia-audit-${auditFilter342}-${stampDhaka381()}.csv`); // i381 dated filename
                setResult362({ ok: true, text: `Audit CSV downloaded ✔ ${scope389.scope}` });
                } finally { exportBusyRef380.current = false; } }}>⬇ CSV ({rows369.length})</button>
              <span className="adm308-muted">{rows369.length} of {audit.length} loaded{pageMeta329["audit log"]?.total != null ? ` of ${pageMeta329["audit log"]!.total} total` : ""}{pageMeta329["audit log"]?.hasMore ? " (truncated — Load more)" : ""}{q.trim() ? ` · search “${q.trim()}”` : ""}</span>
              </div>; })()}
            {audit.filter((e) => (auditFilter342 === "all" || e.action.includes(auditFilter342)) && match(e)).map((e) => ( // i374 actor searchable, count=CSV=rows
              <div className={`adm308-card ${item329 === e.id ? "adm329-hit" : ""}`} id={`adm329-audit-${e.id}`} key={e.id}>
                <b>{e.action}</b> · {e.target}{e.detail ? ` · ${e.detail}` : ""}
                {e.remoteOk362 === false && <span className="badge red">⚠️ local only — remote audit save failed / শুধু local</span>}
                <div className="adm308-muted">{e.actor} · {e.when ? dateTimeDhaka380(e.when) : ""}</div>
              </div>
            ))}
            {pageMeta329["audit log"]?.partial398 &&
              <p className="adm324-warn" role="alert">⚠️ Remote audit load failed — local copy only, total unknown (not complete). Refresh. / Remote audit লোড হয়নি — শুধু local, মোট অজানা।</p>}
            <Skeleton329 name="audit log" /><QueueFooter329 name="audit log" count={audit.length} />
            {pageMeta329["audit log"]?.loaded && !audit.length && <p className="adm308-muted">No admin actions recorded yet.</p>}
            {pageMeta329["audit log"]?.loaded && audit.length > 0
              && !audit.some((e) => (auditFilter342 === "all" || e.action.includes(auditFilter342)) && match(e))
              && <p className="adm308-muted">No audit entries match filter “{auditFilter342}”{q.trim() ? ` + search “${q}”` : ""} in loaded {audit.length}. / মিল নেই।</p>}
          </details>
          <div className="panel"><h3>💾 Backup export (inspection only — no restore yet) · Reconciliation</h3>
            <p className="adm308-muted">⚠️ Export for inspection/record only: there is NO restore button yet, so this file alone cannot rebuild the site. Cap {BACKUP_CAP380.toLocaleString("en-US")} docs/collection — use Part 2, 3… for collections beyond the cap (truncated collections are named, never silent); threads, savedSearches and Auth accounts are excluded. / Restore এখনো নেই — এই ফাইল দিয়ে site ফেরত আনা যাবে না।</p>
            {backupMsg368 && <p className="adm324-warn" role="status">{backupMsg368}</p>}
            <div className="adm308-muted">{(() => { const r = reconcile343(payouts, orders);
              const full356 = money345?.payoutPaid != null && money345?.ordersPaid != null;
              const payLoaded369 = !!pageMeta329.payouts?.loaded, ordLoaded369 = !!pageMeta329.orders?.loaded;
              return <>{full356
                ? <>All payouts paid {money308(money345!.payoutPaid!)} · orders paid {money308(money345!.ordersPaid!)} · drift <b>{money308(money345!.payoutPaid! - money345!.ordersPaid!)}</b><br /></>
                : <>⚠️ Full totals unknown (aggregate unavailable) — “—” is unknown, not $0. Refresh. / পূর্ণ হিসাব অজানা — $0 নয়।<br /></>}
                {payLoaded369
                  ? <>Loaded payouts ({payouts.length}{pageMeta329.payouts?.total != null ? `/${pageMeta329.payouts.total}` : ""}{pageMeta329.payouts?.hasMore ? ", truncated" : ""}) gross {money308(r.gross)} · paid {money308(r.paid)} · held {money308(r.held)}</>
                  : <>Loaded payouts: — loading… / লোড হচ্ছে</>}
                {" · "}
                {ordLoaded369
                  ? <>loaded orders ({orders.length}{pageMeta329.orders?.total != null ? `/${pageMeta329.orders.total}` : ""}{pageMeta329.orders?.hasMore ? ", truncated" : ""}) paid {money308(r.orderPaid)}{payLoaded369 ? <> · loaded drift {money308(r.drift)}</> : null}</>
                  : <>loaded orders: — loading… / লোড হচ্ছে</>}
              </>; })()}</div>
            <div className="adm308-acts">
              <label>Scope<select className="input" value={backupScope381}
                aria-label="Backup scope"
                onChange={(e) => setBackupScope381(e.target.value)}>
                <option value="">All collections ({BACKUP_COLS381.length})</option>
                {BACKUP_COLS381.map((c) => <option key={c} value={c}>{c} only</option>)}
              </select></label>
              <label>Part<input className="input" type="number" min="1" max="99" value={backupPart402}
                aria-label="Backup part number" style={{ width: 72 }}
                onChange={(e) => setBackupPart402(Math.max(1, Math.min(99, Math.floor(Number(e.target.value) || 1))))} /></label>
              <button className="btn btn-purple" disabled={!!busy}
                onClick={runBackup381}>💾 Backup JSON{backupPart402 > 1 ? ` part ${backupPart402}` : ""}</button>
              {/* i382 verify-only: parse/check a backup file, no writes */}
              <label className="btn btn-ghost" style={{ minHeight: 48, display: "inline-flex", alignItems: "center", cursor: "pointer" }}>
                🔎 Verify backup file / যাচাই
                <input type="file" accept="application/json,.json" aria-label="Verify backup JSON file (no writes)"
                  style={{ display: "none" }}
                  onChange={(e) => { const f382 = e.target.files?.[0];
                    e.target.value = ""; // same file can be re-picked
                    if (f382) void verifyBackupFile382(f382); }} />
              </label>
            </div>
            {backupVerify382 && <p className="adm324-warn" role="status"
              style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{backupVerify382}</p>}
          </div>
        </>}
        {paySheet322 && <div className="adm322-ovl" role="dialog" aria-modal="true"
            aria-labelledby="adm382-pay-title"
            onClick={(e) => { if (e.target === e.currentTarget) closePaySheet382(); }}>
          <div className="adm322-sheet" ref={paySheetRef382} tabIndex={-1}>
            <h3 id="adm382-pay-title">🧾 Record payment / পেমেন্ট রেকর্ড</h3>
            {result362 && <div role={result362.ok ? "status" : "alert"}
              className={result362.ok ? "adm324-warn" : "adm308-err"}
              style={{ marginBottom: 10 }}>
              {result362.ok ? "✔" : "⛔"} {result362.text}</div>}
            {unconfirmed329 && <div className="adm329-unconfirmed" role="alert">
              <b>⚠️ Unconfirmed / অনিশ্চিত:</b> {unconfirmed329.label} · {unconfirmed329.target} — may already have saved. Do NOT pay again before rechecking. / যাচাই না করে আবার পেমেন্ট নয়।</div>}
            <p className="adm308-muted">{paySheet322.method} · {paySheet322.holderName || "—"} · Request {paySheet322.amountKnown402r25 === false ? "Unknown / অজানা" : money308(centsOf250(paySheet322))}
              {payoutPaidCents322(paySheet322) > 0 && <> · Paid so far {money308(payoutPaidCents322(paySheet322))} · <b>Remaining {money308(payoutRemainingCents322(paySheet322))}</b></>}
              <br /></p>
            <div className="adm322-copy">
              <code>{groupAccount322(paySheet322.account)}</code>
              <button type="button" className="btn btn-ghost" aria-label={`Copy ${paySheet322.method} account number`}
                onClick={async () => { // i380 audited copy + clipboard fallback
                  if (!await auditSensitive380("payout.account-copy380", paySheet322.id,
                    `${paySheet322.method} ${maskAccount322(paySheet322.account)}`)) return;
                  if (await writeClipboard380(paySheet322.account.replace(/\s+/g, "")))
                    setResult362({ ok: true, text: "Account copied ✔ / অ্যাকাউন্ট কপি হয়েছে" });
                  else setResult362({ ok: false, text: "Copy failed — long-press the number / কপি হয়নি — নম্বরে চেপে ধরুন" }); }}>📋 Copy</button>
            </div>
            {/* i378 sheet-open exact figures: fresh, before money sent */}
            {payPre378 && payPre378.id === paySheet322.id && (payPre378.loading
              ? <div className="adm324-warn" role="status">⏳ Exact figures loading… / সঠিক হিসাব লোড হচ্ছে…</div>
              : payPre378.error
              ? <div className="adm308-err" role="alert">⛔ Exact figures failed: {payPre378.error} / সঠিক হিসাব লোড হয়নি — refresh করে আবার খুলুন।</div>
              : payPre378.data && (() => { const d378 = payPre378.data!;
                  const hard378 = payPreHard378(paySheet322);
                  return <div className={hard378.length ? "adm308-err" : "adm324-cell"}
                      role={hard378.length ? "alert" : undefined} style={{ marginBottom: 12 }}>
                    <div>✔ Fresh · Request gross {money308(d378.grossCents)} · Paid {money308(d378.paidCents)} · <b>Remaining {money308(d378.remainingCents)}</b></div>
                    <div>Earned gross {money308(d378.earnedGrossCents)} · Held {money308(d378.heldCents)} · Available {money308(d378.availableCents)}
                      {" "}· Declared {d378.declaredGrossCents === null ? "—" : money308(d378.declaredGrossCents)}
                      {" "}· Counter {d378.counterCents === null ? "—" : money308(d378.counterCents)}</div>
                    <div>Ledger anchor gross {d378.anchorGrossCents378 === null ? "—" : money308(d378.anchorGrossCents378)}
                      {" "}vs earned {money308(d378.earnedGrossCents)}
                      {d378.anchorGrossCents378 !== null && d378.anchorGrossCents378 < d378.earnedGrossCents
                        ? ` (+${money308(d378.earnedGrossCents - d378.anchorGrossCents378)} new since anchor)` : ""}
                      {" "}· Anchor held {d378.anchorHeldCents378 === null ? "—" : money308(d378.anchorHeldCents378)}
                      {" "}vs held {money308(d378.heldCents)}</div>
                    <div>Request account {maskAccount322(paySheet322.account)}
                      {" "}· Saved wallet {d378.walletKnown378
                        ? `${d378.savedAccountMasked378}${d378.savedHolder378 ? ` (${d378.savedHolder378})` : ""}`
                        : "— unknown"}</div>
                    {/* i402r29 R82 first-payout readiness + R86 duplicate
                        lookup: labels/values/status only, one place */}
                    <div>{d378.firstPayout402r29 === null
                        ? "❔ First payout: Unknown / প্রথম পেআউট: অজানা"
                        : d378.firstPayout402r29
                        ? "🆕 First payout: Yes — no prior paid / প্রথম পেআউট: হ্যাঁ"
                        : `✔ First payout: No — prior paid ${money308(d378.priorPaidCents402r29 || 0)} / আগে পেয়েছেন`}
                      {" "}· {d378.verified402r29 === null
                        ? "❔ Verified: Unknown / অজানা"
                        : d378.verified402r29 ? "✔ Verified / যাচাইকৃত"
                        : `⚠️ Verified: No${d378.verificationStatus402r29 ? ` (${d378.verificationStatus402r29})` : ""} / যাচাই হয়নি`}
                      {" "}· {d378.killOpen402r29
                        ? "✔ Kill switch: Open / চালু" : "⛔ Kill switch: Paused / বন্ধ"}</div>
                    <div>{!d378.walletKnown378
                        ? "❔ Wallet match: Unknown (no saved wallet) / অজানা"
                        : d378.walletChanged378
                        ? "⚠️ Wallet match: Request ≠ saved / মিলছে না"
                        : "✔ Wallet match: Request = saved / মিলেছে"}
                      {" "}· {d378.formulaOk402r29 === null
                        ? "❔ Amount formula: Unknown / অজানা"
                        : d378.formulaOk402r29
                        ? `✔ Amount formula: Earned ${money308(d378.earnedGrossCents)} − Held ${money308(d378.heldCents)} = Available ${money308(d378.availableCents)}`
                        : "⛔ Amount formula: Mismatch / হিসাব মিলছে না"}</div>
                    <div>{d378.dup402r29.state === "unknown"
                        ? "❔ Duplicate wallet: Unknown — check failed, not clean / যাচাই হয়নি"
                        : d378.dup402r29.state === "none"
                        ? "✔ Duplicate wallet: None on any account / অন্য অ্যাকাউন্টে নেই"
                        : `⚠️ Duplicate wallet: ${d378.dup402r29.count} other account(s) — ${d378.dup402r29.others.map((o402r29) => `${o402r29.name}${o402r29.username ? ` @${o402r29.username}` : ""} (${o402r29.method} ${o402r29.masked})`).join(", ")} / একই ওয়ালেট অন্য অ্যাকাউন্টে`}</div>
                    {d378.walletChanged378 && <div>⚠️ Wallet changed since request — typed acknowledgement required at Save / Request-এর পর ওয়ালেট বদলেছে</div>}
                    {d378.warnings378.filter((w) => w !== "wallet-changed378").map((w) =>
                      <div key={w}>⚠️ {w}</div>)}
                    {hard378.length > 0 && <div>⛔ Blocked: {hard378.join(", ")} — do not send money / টাকা পাঠাবেন না</div>}
                  </div>; })())}
            <fieldset disabled={!!busy} className="adm322-grid" style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
              <label>USD amount sent / পাঠানো USD
                <input inputMode="decimal" type="number" min="0" step="0.01" value={payForm322.usd}
                  aria-label="USD amount sent"
                  onChange={(e) => { const usd = e.target.value;
                    setPayForm322((f) => ({ ...f, usd,
                      bdt: f.bdtTouched ? f.bdt : (fxNum322 > 0 && Number(usd) > 0 ? (Number(usd) * fxNum322).toFixed(2) : f.bdt) })); }} />
                <span className="adm308-muted">Remaining {money308(payoutRemainingCents322(paySheet322))} — less = partial payment / কম হলে আংশিক পেমেন্ট</span>
              </label>
              <label>FX rate ৳ per $1 / FX রেট{paySheet322.method === "Binance" ? " (Binance USD: leave blank)" : ""}
                <input inputMode="decimal" type="number" min="0" step="0.01" value={payForm322.fx}
                  aria-label="FX rate taka per dollar" placeholder="Rate you actually got / আসল রেট"
                  onChange={(e) => { const fx = e.target.value;
                    setPayForm322((f) => ({ ...f, fx,
                      bdt: f.bdtTouched ? f.bdt : (Number(fx) > 0 && Number(f.usd) > 0 ? (Number(f.usd) * Number(fx)).toFixed(2) : f.bdt) })); }} />
              </label>
              <label>BDT amount sent / পাঠানো টাকা (৳){paySheet322.method === "Binance" ? " (Binance USD: leave blank)" : ""}
                <input inputMode="decimal" type="number" min="0" step="0.01" value={payForm322.bdt}
                  aria-label="BDT amount sent"
                  onChange={(e) => setPayForm322((f) => ({ ...f, bdt: e.target.value, bdtTouched: true }))} />
                {binance402 ? <span className="adm322-echo">Binance USD — no BDT sent / BDT পাঠানো হয়নি</span>
                : bdtPaisa322 > 0 && <span className="adm322-echo">{bdtEcho322(bdtPaisa322)}
                  {payCents322 > 0 && <> · implied FX {(bdtPaisa322 / payCents322).toFixed(2)} ৳/$</>}</span>}
                {!payForm322.bdtTouched && bdtPaisa322 > 0 && <span className="adm308-muted"></span>}
              </label>
              <label>TrxID / লেনদেন আইডি
                <input type="text" autoCapitalize="characters" autoCorrect="off" value={payForm322.trx}
                  aria-label="Transaction ID" placeholder={paySheet322.method === "Binance" ? "Tx hash / order ID" : "e.g. from SMS / app history"}
                  onChange={(e) => setPayForm322((f) => ({ ...f, trx: e.target.value }))} />
                {payForm322.trx.trim().length >= 8 && trxWarn322(paySheet322.method, payForm322.trx) &&
                  <span className="adm322-warn">⚠️ Format looks unusual for {paySheet322.method} ({paySheet322.method === "Binance" ? "free-text, min 8" : "8–12 letters/numbers"}) — double-check, you can still save. / ফরম্যাট অস্বাভাবিক — যাচাই করুন, তবু সেভ করা যাবে।</span>}
              </label>
              <label>Paid date &amp; time (Asia/Dhaka) / পেমেন্টের সময় (ঢাকা)
                <input type="datetime-local" value={payForm322.paidAt} aria-label="Paid date and time, Asia Dhaka"
                  onChange={(e) => setPayForm322((f) => ({ ...f, paidAt: e.target.value }))} />
              </label>
              <label>{paySheet322.account.includes("@")
                ? "Re-enter last 3 letters of the email name (before @) / ইমেইলের নামের শেষ ৩ অক্ষর (@-এর আগে)"
                : "Re-enter last 3 of account / অ্যাকাউন্টের শেষ ৩ ডিজিট"}
                <input type="text" inputMode="text" maxLength={3} value={payForm322.last3}
                  aria-label="Re-enter last 3 characters of account"
                  onChange={(e) => setPayForm322((f) => ({ ...f, last3: e.target.value }))} />
              </label>
            </fieldset>
            {offline329 && <div className="adm329-offline" role="alert" style={{ marginTop: 12 }}>
              📴 Offline — saving this receipt is locked. / অফলাইন — রসিদ সেভ বন্ধ আছে।</div>}
            {kill324.payouts && <div className="adm308-err" role="alert" style={{ marginTop: 12 }}>
              ⛔ Kill switch: payouts are paused. Reopen in More → Danger zone first. / পেআউট বন্ধ আছে — আগে More → Danger zone থেকে চালু করুন।</div>}
            {coolingOf324(paySheet322.ownerUid).cooling && <div className="adm324-warn" role="alert">
              🧊 <b>Wallet changed {ageText324(coolingOf324(paySheet322.ownerUid).ageMs)} — 48h cooling.</b>
              Payment is blocked unless you override with a written reason (audited). / ওয়ালেট সম্প্রতি বদলেছে — কারণ লিখে override না করলে পেমেন্ট বন্ধ।
              <label style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 10, fontWeight: 700 }}>
                Override reason (required, audited) / Override-এর কারণ (বাধ্যতামূলক, audit হবে)
                <input className="input" disabled={!!busy} value={payForm322.override324} aria-label="Wallet cooling override reason"
                  placeholder="e.g. promoter confirmed on call / ফোনে নিশ্চিত করেছেন"
                  onChange={(e) => setPayForm322((f) => ({ ...f, override324: e.target.value }))} />
              </label></div>}
            <label className="adm322-check">
              <input type="checkbox" disabled={!!busy} checked={payForm322.nameMatch}
                onChange={(e) => setPayForm322((f) => ({ ...f, nameMatch: e.target.checked }))} />
              <span>{paySheet322.method === "Binance"
                ? "UID / email matched in the Binance app before sending / পাঠানোর আগে Binance অ্যাপে UID/ইমেইল মিলিয়েছি"
                : `Holder name matched in the ${paySheet322.method} app before sending / পাঠানোর আগে ${paySheet322.method} অ্যাপে নাম মিলিয়েছি`}</span>
            </label>
            {(sheetErrs322.length > 0 || payPre378?.loading || payPreHard378(paySheet322).length > 0) &&
              <div className="adm322-warn" role="alert">{[ // i402 Save-disabled reasons always shown, never hidden
                ...(payPre378?.loading ? ["⏳ Preflight checking… / যাচাই চলছে"] : []),
                ...payPreHard378(paySheet322).map((c402) => errText309(new Error(c402))),
                ...sheetErrs322.slice(0, 3).map((c402) => errText309(new Error(c402))),
                ...(sheetErrs322.length > 3 ? [`+${sheetErrs322.length - 3} more / আরো আছে`] : []),
              ].join(" · ")}</div>}
            <div className="adm322-acts">
              <button type="button" className="btn btn-ghost" disabled={!!busy} onClick={closePaySheet382}>Cancel / বাতিল</button>
              <button type="button" className="btn btn-lime" disabled={!!busy || sheetErrs322.length > 0 || !!payPre378?.loading || payPreHard378(paySheet322).length > 0} onClick={submitPaySheet322}>
                ✔ {payCents322 === payoutRemainingCents322(paySheet322)
                  ? `Save receipt · Mark paid ${money308(payCents322)}`
                  : `Save receipt · Partial ${money308(payCents322)} of ${money308(payoutRemainingCents322(paySheet322))}`}</button>
            </div>
          </div>
        </div>}
      </div>
    </DashShell>
  );
}
