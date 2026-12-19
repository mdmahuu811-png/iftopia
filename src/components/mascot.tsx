"use client";
// Mascot AI chat (confirmed, replaces Messages/support entry):
// chameleon avatar, answers English/Bangla only (owner decision i307/i309) from the server AI route
// (/api/iftopia-ai) when an API key is configured, with the built-in
// smart FAQ engine below (scored intents, Banglish, typo-tolerant) as automatic fallback so the chat never breaks.
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { useLang, type Lang } from "@/lib/i18n";
import { useAuth } from "@/lib/auth"; // i232 account-scoped chat history
import { MASCOT_FINAL178 } from "@/lib/mascot-url224";
import { safeInternalHref311 } from "@/lib/data"; // i311 chat href sanitizer
import { IFTO179_POSTER } from "@/lib/mascot-url224"; // i216 video lazy below
import { LineIcon } from "@/components/line-icon";
import { MascotVideo300 } from "@/components/mascot-video300"; // i300 no native play overlay
type QA = { keys: string[]; href?: string; a: Record<Lang, string> };
const FAQ: QA[] = [
  { href: "/calculator", keys: ["pay", "price", "rate", "million", "অর্থ", "পেমেন্ট", "रेट", "भुक्तानी", "दर"], a: {
    en: "Iftopia pays per million counted views at a rate agreed per campaign before work starts. The calculator shows the maths with your own rate — no platform rate is locked yet.",
    bn: "Iftopia কাজ শুরুর আগে ঠিক করা রেটে প্রতি মিলিয়ন গণনা করা ভিউতে পেমেন্ট করে। ক্যালকুলেটরে নিজের রেট দিয়ে হিসাব দেখো — প্ল্যাটফর্ম রেট এখনো lock হয়নি।",
    hi: "Iftopia काम शुरू होने से पहले तय दर पर प्रति मिलियन गिने व्यूज़ का भुगतान करते हैं। कैलकुलेटर में अपनी दर से हिसाब देखें — प्लेटफ़ॉर्म दर अभी तय नहीं है।",
    ne: "Iftopia ले काम सुरु हुनुअघि तय दरमा प्रति मिलियन गनिएको भ्युको भुक्तानी गर्छ। क्यालकुलेटरमा आफ्नो दरले हिसाब हेर्नुहोस् — प्लेटफर्म दर अझै तय छैन।" } },
  { href: "/get-started", keys: ["verif", "badge", "ভেরিফাই", "सत्यापन", "प्रमाणीकरण"], a: {
    en: "Complete your profile, add real platform + portfolio links, then submit for review. Verification, completion % and public visibility are three separate states.",
    bn: "প্রোফাইল সম্পূর্ণ করো, আসল প্ল্যাটফর্ম + পোর্টফোলিও লিংক দাও, তারপর রিভিউতে জমা দাও। ভেরিফিকেশন, সম্পূর্ণতা আর দৃশ্যমানতা তিনটি আলাদা অবস্থা।",
    hi: "प्रोफ़ाइल पूरी करें, असली प्लेटफ़ॉर्म + पोर्टफ़ोलियो लिंक दें, फिर समीक्षा के लिए भेजें। सत्यापन, पूर्णता और दृश्यता तीन अलग स्थितियाँ हैं।",
    ne: "प्रोफाइल पूरा गर्नुहोस्, वास्तविक प्लेटफर्म + पोर्टफोलियो लिङ्क दिनुहोस्, त्यसपछि समीक्षाका लागि पठाउनुहोस्। प्रमाणीकरण, पूर्णता र दृश्यता तीन फरक अवस्था हुन्।" } },
  { href: "/dashboard/payment", keys: ["payout", "withdraw", "bkash", "nagad", "পেআউট", "তুল", "निकासी", "झिक"], a: {
    en: "Approved earnings become Available; request payout to bKash, Nagad or Binance from Payment Overview. Payout is only to bKash, Nagad or Binance.",
    bn: "অনুমোদিত আয় Available হয়; Payment Overview থেকে bKash, Nagad বা Binance-এ তোলো। সব rail দেখানো আছে; প্রাপ্যতা অর্ডারের সময় নিশ্চিত হয়।",
    hi: "स्वीकृत कमाई Available होती है; Payment Overview से bKash, Nagad या Binance में निकालें। सभी रेल दिखाए गए हैं; उपलब्धता ऑर्डर पर तय होती है।",
    ne: "स्वीकृत कमाइ Available हुन्छ; Payment Overview बाट bKash, Nagad वा Binance मा झिक्नुहोस्। सबै रेल देखाइएका छन्; उपलब्धता अर्डरमा तय हुन्छ।" } },
  { href: "/refund-policy", keys: ["dispute", "refund", "বিরোধ", "রিফান্ড", "विवाद", "रिफ़ंड"], a: {
    en: "Open your order in My Work first — the live post link and a clear message solve most issues. Still stuck? Raise a dispute with evidence; earnings stay Pending until a decision. Escalate below if urgent.",
    bn: "আগে অর্ডার রুম খোলো — লাইভ লিংক + স্পষ্ট মেসেজে বেশিরভাগ মিটে যায়। না মিটলে প্রমাণসহ বিরোধ খোলো; সিদ্ধান্ত না হওয়া পর্যন্ত অর্থ freeze থাকে।",
    hi: "पहले ऑर्डर रूम खोलें — लाइव लिंक + स्पष्ट संदेश से ज़्यादातर मामले सुलझते हैं। न सुलझे तो प्रमाण सहित विवाद खोलें; निर्णय तक राशि रुकी रहती है।",
    ne: "पहिले अर्डर रुम खोल्नुहोस् — लाइभ लिङ्क + स्पष्ट सन्देशले धेरैजसो मिल्छ। नमिले प्रमाणसहित विवाद खोल्नुहोस्; निर्णय नहुँदासम्म रकम रोकिन्छ।" } },
  { href: "/dashboard/campaigns", keys: ["campaign", "apply", "ক্যাম্পেইন", "आवेदन", "क्याम्पेन"], a: {
    en: "Iftopia posts every campaign — companies deal with Iftopia personally, there is no brand account. Browse campaigns, check the dollar rate, then apply with your platform link.",
    bn: "সব campaign Iftopia-ই দেয় — company সরাসরি Iftopia-এর সাথে কথা বলে, brand account নেই। Campaign দেখো, dollar rate দেখো, তারপর platform link দিয়ে apply করো।",
    hi: "हर campaign Iftopia ही देता है — company सीधे Iftopia से बात करती है, brand account नहीं है। Campaign देखें, dollar rate देखें, फिर platform link से apply करें।",
    ne: "हरेक campaign Iftopia ले नै दिन्छ — company सिधै Iftopia सँग कुरा गर्छ, brand account छैन। Campaign हेर्नुहोस्, dollar rate हेर्नुहोस्, त्यसपछि platform link ले apply गर्नुहोस्।" } },
  { href: "/view-verification", keys: ["order", "logo", "proof", "views", "অর্ডার", "লোগো", "ভিউ", "ऑर्डर", "लोगो", "अर्डर"], a: {
    en: "When Iftopia selects you, you get the logo, post with it in your video, then submit the live link as proof from My Work. Counted views are checked per campaign; payment in US dollars ($) follows approval.",
    bn: "Iftopia বেছে নিলে logo পাবা, ভিডিওতে logo রেখে post করে My Work থেকে live link proof দিবা। Counted views campaign অনুযায়ী check হয়; approve হলে US dollar ($)-এ payment।",
    hi: "Iftopia चुने तो logo मिलेगा, video में logo रखकर post करें और My Work से live link proof दें। Counted views campaign अनुसार check होते हैं; approve होने पर US dollar ($) में payment।",
    ne: "Iftopia ले छानेपछि logo पाउनुहुन्छ, video मा logo राखेर post गर्नुहोस् र My Work बाट live link proof दिनुहोस्। Counted views campaign अनुसार check हुन्छ; approve भएपछि US dollar ($)-मा payment।" } },
  { href: "/get-started", keys: ["signup", "join", "creator", "brand", "সাইন", "যোগ", "साइन", "जोडिन"], a: {
    en: "Tap Get Started and create your promoter account — one account type only. Finish your profile, add platform links and a work sample, then apply to Iftopia campaigns.",
    bn: "Get Started চাপো আর promoter account বানাও — একটাই account type। Profile শেষ করো, platform link আর work sample দাও, তারপর Iftopia campaign-এ apply করো।",
    hi: "Get Started दबाएँ और promoter account बनाएँ — एक ही account type। Profile पूरी करें, platform link और work sample दें, फिर Iftopia campaign में apply करें।",
    ne: "Get Started थिच्नुहोस् र promoter account बनाउनुहोस् — एउटै account type। Profile पूरा गर्नुहोस्, platform link र work sample दिनुहोस्, त्यसपछि Iftopia campaign मा apply गर्नुहोस्।" } },
  { href: "/pricing", keys: ["advance", "deposit", "অগ্রিম", "अग्रिम"], a: {
    en: "Companies settle terms with Iftopia personally before a campaign opens. As a promoter you only see the campaign dollar rate and your own payout status — no checkout, no advance from you.",
    bn: "Campaign খোলার আগে company Iftopia-এর সাথে ব্যক্তিগতভাবে terms ঠিক করে। Promoter হিসেবে তুমি শুধু campaign-এর dollar rate আর নিজের payout status দেখবা — কোনো checkout নেই, তোমার কোনো advance নেই।",
    hi: "अग्रिम % मालिक का निर्णय है, अभी open — checkout में selectable preview और due-now + due-later विभाजन confirm से पहले दिखेगा। Preview में कोई charge नहीं।",
    ne: "अग्रिम % मालिकको निर्णय हो, अझै open — checkout मा selectable preview र due-now + due-later विभाजन confirm अघि देखिन्छ। Preview मा कुनै charge छैन।" } },
  { href: "/pricing", keys: ["fee", "charge", "commission", "ফি", "शुल्क"], a: {
    en: "Every fee figure names its base beside it; illustrative examples are labelled and the terms snapshot at checkout wins. Final fee policy is owner/counsel-open.",
    bn: "প্রতিটি ফি এর পাশে তার base লেখা থাকে; illustrative উদাহরণ labelled, checkout এর terms snapshot ই চূড়ান্ত। ফি নীতি owner/counsel-open।",
    hi: "हर शुल्क के पास उसका base लिखा होता है; illustrative उदाहरण labelled हैं, checkout का terms snapshot अंतिम है। शुल्क नीति owner/counsel-open है।",
    ne: "हरेक शुल्कसँग त्यसको base लेखिएको हुन्छ; illustrative उदाहरण labelled छन्, checkout को terms snapshot अन्तिम हो। शुल्क नीति owner/counsel-open छ।" } },
  { href: "/view-verification", keys: ["counted", "keep-live", "keep live", "revision", "গণনা", "गिने", "गनिएको"], a: {
    en: "Counted views = highest dated verified count on the live post minus invalid removals, within the campaign cap/threshold. Keep the post live for the agreed window; revision rounds are in the package/order terms.",
    bn: "গণনা করা ভিউ = লাইভ পোস্টের সর্বোচ্চ dated verified count থেকে invalid বাদ, ক্যাম্পেইন cap/threshold এর মধ্যে। ঠিক করা সময় পোস্ট live রাখো; revision rounds package/order terms এ থাকে।",
    hi: "गिने व्यूज़ = लाइव पोस्ट की सबसे ऊँची dated verified count से invalid घटाकर, कैंपेन cap/threshold के भीतर। तय समय तक पोस्ट live रखें; revision rounds package/order terms में होते हैं।",
    ne: "गनिएको भ्यु = लाइभ पोस्टको सबैभन्दा उच्च dated verified count बाट invalid घटाएर, क्याम्पेन cap/threshold भित्र। तय समयसम्म पोस्ट live राख्नुहोस्; revision rounds package/order terms मा हुन्छ।" } },
  { href: "/privacy", keys: ["privacy", "data", "delete", "ডেটা", "डेटा"], a: {
    en: "I only remember this chat on your device — delete a chat from history anytime. For account data requests, contact us through the Help Centre; held money and dispute evidence are never deleted.",
    bn: "আমি শুধু তোমার ডিভাইসে এই চ্যাট মনে রাখি — History থেকে যেকোনো সময় chat মুছে ফেলো। Account data-র জন্য Help Centre দিয়ে যোগাযোগ করো; held money আর dispute evidence কখনো delete হয় না।",
    hi: "मुझे केवल आपके डिवाइस पर यह चैट याद है — नीचे कभी भी मिटाएँ। Account data के लिए Help Centre से संपर्क करें; held money और dispute evidence कभी delete नहीं होते।",
    ne: "मलाई तपाईंको डिभाइसमा यो च्याट मात्र याद छ — तल जुनसुकै बेला मेटाउनुहोस्। Account data का लागि Help Centre बाट सम्पर्क गर्नुहोस्; held money र dispute evidence कहिल्यै delete हुँदैन।" } },
  { href: "/dashboard", keys: ["next step", "work", "পরের step", "अगला step", "अर्को step", "compare", "finish my profile", "profile কীভাবে", "profile कैसे", "profile कसरी"], a: {
    en: "Open Work: needs action first, then active, then done. To compare promoters, check category, platform, average views and the per-million rate together — average views are not a guarantee. Finish your profile from You/Profile, one section at a time.",
    bn: "Work খোলো: আগে needs action, তারপর active, তারপর done। Promoter compare করতে category, platform, average views আর per-million rate একসাথে দেখো — average views guarantee নয়। Profile একটা একটা section করে শেষ করো।",
    hi: "Work खोलें: पहले needs action, फिर active, फिर done। Promoters compare करने के लिए category, platform, average views और per-million rate साथ देखें — average views guarantee नहीं है। Profile एक-एक section करके पूरी करें।",
    ne: "Work खोल्नुहोस्: पहिले needs action, त्यसपछि active, त्यसपछि done। Promoters compare गर्न category, platform, average views र per-million rate सँगै हेर्नुहोस् — average views guarantee होइन। Profile एक-एक section गरेर पूरा गर्नुहोस्।" } },
];
FAQ.push({ href: "/get-started", keys: ["how does", "কীভাবে কাজ", "कैसे काम", "कसरी काम", "create a campaign", "বানাতে সাহায্য", "बनाने में मदद", "बनाउन मद्दत"], a: {
  en: "Simple: 1) Iftopia posts a campaign, 2) you apply and get selected, 3) you carry the logo in your video and submit the live link as proof; counted views are checked and paid per million in US dollars ($).",
  bn: "সহজ: 1) Iftopia campaign দেয়, 2) তুমি apply করে selected হও, 3) ভিডিওতে logo রেখে live link proof দাও; counted views check করে প্রতি million-এ US dollar ($)-এ payment।",
  hi: "सरल: 1) Iftopia campaign देता है, 2) आप apply करके selected होते हैं, 3) video में logo रखकर live link proof दें; counted views check करके प्रति million US dollar ($) में payment।",
  ne: "सरल: 1) Iftopia ले campaign दिन्छ, 2) तपाईं apply गरेर selected हुनुहुन्छ, 3) video मा logo राखेर live link proof दिनुहोस्; counted views check गरेर प्रति million US dollar ($)-मा payment।" } });

FAQ.push({ href: "/get-started", keys: ["same account", "same login", "একই account", "same account চলবে", "app use", "web and app"], a: {
  en: "Yes — one account for both. Web now, Android app next, same login, same Work, same Iftopia.",
  bn: "হ্যাঁ — দুই জায়গাতেই একটাই account। এখন web, এরপর Android app, same login, same Work, same Iftopia।",
  hi: "हाँ — दोनों के लिए एक ही account। अभी web, फिर Android app, same login, same Work, same Iftopia।",
  ne: "हो — दुवैका लागि एउटै account। अहिले web, त्यसपछि Android app, same login, same Work, same Iftopia।" } });
FAQ.push({ href: "/trust", keys: ["demo and what is real", "কোনটা demo", "क्या demo", "के demo", "identity checked"], a: {
  en: "Identity checked means identity only, not content, audience or performance. Average views are an estimate, never a guarantee.",
  bn: "Identity checked মানে শুধু identity, content/audience/performance নয়। Average views আনুমানিক, guarantee নয়।",
  hi: "Identity checked का मतलब सिर्फ identity है, content/audience/performance नहीं। Average views अनुमानित हैं, guarantee नहीं।",
  ne: "Identity checked भनेको identity मात्र हो, content/audience/performance होइन। Average views अनुमानित हो, guarantee होइन।" } });

// i208 training: more real Iftopia questions answered in 4 languages
FAQ.push(
{ href:"/dashboard/campaigns", keys:["hello","hi","hey","hii","helo","how are you","kemon acho","কেমন আছো","কেমন আছ","नमस्ते","कैसे हो","नमस्कार","कस्तो छ"], a:{
 en:"Hello! I am Iftopia AI, an assistant — not a human. I can answer help questions, but I cannot decide disputes or move money; for that, use Support and a person will reply in your thread. Ask me about campaigns, proof, earnings, payout or your profile.",
 bn:"হ্যালো! আমি Iftopia AI, একজন assistant — মানুষ নই। Help প্রশ্নের উত্তর দিতে পারি, কিন্তু dispute-এর সিদ্ধান্ত বা money move করতে পারি না; সেজন্য Support ব্যবহার করো, একজন মানুষ তোমার thread-এ reply দেবে। Campaign, proof, earnings, payout বা profile নিয়ে জিজ্ঞেস করো।",
 hi:"नमस्ते! मैं ठीक हूँ, धन्यवाद। Campaign, proof, earnings, payout या profile के बारे में पूछें — आपकी भाषा में जवाब दूँगा।",
 ne:"नमस्कार! म ठीक छु, धन्यवाद। Campaign, proof, earnings, payout वा profile बारे सोध्नुहोस् — तपाईंको भाषामै जवाफ दिन्छु।"}},
{ href:"/dashboard/payment?view=methods", keys:["wallet","ওয়ালেট","वालेट","वालेटमा"], a:{
 en:"Payment Methods hold your payout destinations — only bKash, Nagad and Binance. Add one, confirm directly (no OTP), set the default, and request payout there when Available is above $0.",
 bn:"Payment Methods-এ payout destination থাকে — শুধু bKash, Nagad আর Binance। একটা যোগ করে সরাসরি Confirm করো (OTP নেই), default ঠিক করো, Available $0-এর বেশি হলে ওখান থেকেই payout request করো।",
 hi:"Payment Methods में payout destination रहते हैं — केवल bKash, Nagad और Binance। एक जोड़कर सीधे Confirm करें (OTP नहीं), default तय करें, Available $0 से ज़्यादा हो तो वहीं से payout request करें।",
 ne:"Payment Methods मा payout destination हुन्छन् — केवल bKash, Nagad र Binance। एउटा थपेर सिधै Confirm गर्नुहोस् (OTP छैन), default तय गर्नुहोस्, Available $0 भन्दा बढी भए त्यहीँबाट payout request गर्नुहोस्।"}},
{ href:"/dashboard/payment", keys:["earnings","available balance","pending balance","আয় কত","कमाई","कमाइ कति"], a:{
 en:"Payment Overview shows Available, Pending, Paid out and Total in US dollars ($). Pending means views are still being checked; Available can be requested from Payment Overview.",
 bn:"Payment Overview-এ Available, Pending, Paid out আর Total US dollar ($)-এ দেখায়। Pending মানে views এখনো check হচ্ছে; Available হলে Payment Overview থেকে request করা যায়।",
 hi:"Payment Overview में Available, Pending, Paid out और Total US dollar ($) में दिखते हैं। Pending मतलब views अभी check हो रहे हैं; Available हो तो Payment Overview से request करें।",
 ne:"Payment Overview मा Available, Pending, Paid out र Total US dollar ($)-मा देखिन्छ। Pending भनेको views अझै check हुँदैछ; Available भए Payment Methods बाट request गर्न सकिन्छ।"}},
{ href:"/dashboard/profile", keys:["edit profile","profile edit","bio","channel add","প্রোফাইল ঠিক","profile ठीक","profile मिलाउने"], a:{
 en:"Open Profile from your name card, tap Edit Profile — identity, bio and My Channels (Facebook, TikTok, YouTube) edit together in one tab. Confirm and the saved data shows on your profile.",
 bn:"নামের card থেকে Profile খোলো, Edit Profile চাপো — identity, bio আর My Channels (Facebook, TikTok, YouTube) এক tab-এই edit হয়। Confirm করলে saved data profile-এ দেখাবে।",
 hi:"नाम card से Profile खोलें, Edit Profile दबाएँ — identity, bio और My Channels (Facebook, TikTok, YouTube) एक ही tab में edit होते हैं। Confirm करने पर saved data profile पर दिखेगा।",
 ne:"नाम card बाट Profile खोल्नुहोस्, Edit Profile थिच्नुहोस् — identity, bio र My Channels (Facebook, TikTok, YouTube) एउटै tab मा edit हुन्छन्। Confirm गरेपछि saved data profile मा देखिन्छ।"}},
{ href:"/dashboard/my-work?view=applications", keys:["application status","applied","selected","আবেদন","application কী","आवेदन स्थिति","आवेदन स्थिति"], a:{
 en:"My Work Applications shows All, Pending and Approved. Approved means Iftopia selected you; then the work appears in My Work Orders where you submit proof.",
 bn:"My Work-এ All, Pending, Approved আর Rejected — প্রতিটা আলাদা tab। Approved মানে Iftopia তোমাকে বেছে নিয়েছে; তারপর কাজটা My Work-এ আসবে, ওখান থেকে proof দিবা।",
 hi:"My Work में All, Pending, Approved और Rejected — हर एक अलग tab। Approved मतलब Iftopia ने आपको चुना; फिर काम My Work में आएगा, वहाँ से proof दें।",
 ne:"My Work मा All, Pending, Approved र Rejected — हरेक अलग tab। Approved भनेको Iftopia ले तपाईंलाई छान्यो; त्यसपछि काम My Work मा आउँछ, त्यहाँबाट proof दिनुहोस्।"}},
{ href:"/dashboard/settings", keys:["language change","theme","dark","black theme","ভাষা বদল","ভাষা change","भाषा बदल","भाषा परिवर्तन"], a:{
 en:"Language and Theme live in Settings. Language order is English and Bangla in this chat. Theme is White for now — Black is shown disabled while it is being developed properly.",
 bn:"Language আর Theme Settings-এ আছে। Language order English, Bangla, Hindi, Nepali। Theme এখন White — Black ঠিকমতো develop হওয়ার আগ পর্যন্ত disabled দেখানো আছে।",
 hi:"Language और Theme Settings में हैं। Language order English, Bangla, Hindi, Nepali है। Theme अभी White है — Black ठीक से develop होने तक disabled दिखाया गया है।",
 ne:"Language र Theme Settings मा छन्। Language order English, Bangla, Hindi, Nepali हो। Theme अहिले White हो — Black ठीकसँग develop नहुँदासम्म disabled देखाइएको छ।"}},
{ href:"/dashboard/settings", keys:["password","notification","পাসওয়ার্ড","नोटिफिकेशन","पासवर्ड","सूचना"], a:{
 en:"Settings opens in layers: Account, Notification preferences, Security — Change password sits deeper inside Security. The bell at the top shows notifications, small and thin.",
 bn:"Settings স্তরে স্তরে খোলে: Account, Notification preferences, Security — Change password Security-র ভিতরে আরো গভীরে। উপরের bell-এ notification দেখায়, ছোট আর পাতলা করে।",
 hi:"Settings परतों में खुलता है: Account, Notification preferences, Security — Change password Security के अंदर और गहरा है। ऊपर bell में notification दिखते हैं, छोटे और पतले।",
 ne:"Settings तह-तहमा खुल्छ: Account, Notification preferences, Security — Change password Security भित्र अझ गहिरो छ। माथिको bell मा notification देखिन्छ, सानो र पातलो।"}},
{ href:"/dashboard/payment?view=methods", keys:["binance","binance uid","uid","minimum payout","minimum","সর্বনিম্ন","न्यूनतम"], a:{
 en:"For Binance, save your UID as the destination in Payment Methods. No minimum payout, fee or timing is locked yet — I will not invent one; the campaign terms and your payout status show the real figures.",
 bn:"Binance-এর জন্য Payment Methods-এ UID destination হিসেবে save করো। Minimum payout, fee বা timing এখনো lock হয়নি — আমি বানিয়ে বলবো না; campaign terms আর payout status-এ আসল হিসাব দেখাবে।",
 hi:"Binance के लिए Payment Methods में UID destination के रूप में save करें। Minimum payout, fee या timing अभी तय नहीं है — मैं बनाकर नहीं कहूँगा; campaign terms और payout status में असली आँकड़े दिखेंगे।",
 ne:"Binance का लागि Payment Methods मा UID destination को रूपमा save गर्नुहोस्। Minimum payout, fee वा timing अझै तय छैन — म बनाएर भन्दिनँ; campaign terms र payout status मा वास्तविक आँकडा देखिन्छ।"}},
{ href:"/help", keys:["contact","support","help me","যোগাযোগ","সাহায্য","संपर्क","मदद","सम्पर्क","मद्दत"], a:{
 en:"Companies contact Iftopia personally — there is no brand account or Work-with form. For your own question, ask me here first; the Help page covers the rest in your language.",
 bn:"Company সরাসরি Iftopia-এর সাথে যোগাযোগ করে — brand account বা Work-with form নেই। নিজের প্রশ্ন আগে এখানে আমাকে জিজ্ঞেস করো; বাকিটা Help page-এ তোমার ভাষায় আছে।",
 hi:"Company सीधे Iftopia से संपर्क करती है — brand account या Work-with form नहीं है। अपना सवाल पहले यहाँ मुझसे पूछें; बाकी Help page पर आपकी भाषा में है।",
 ne:"Company सिधै Iftopia सँग सम्पर्क गर्छ — brand account वा Work-with form छैन। आफ्नो प्रश्न पहिले यहाँ मलाई सोध्नुहोस्; बाँकी Help page मा तपाईंको भाषामा छ।"}},
{ href:"/dashboard/iftopia", keys:["voice","speak","listen","ভয়েস","শুনতে","आवाज़","सुनो","भ्वाइस","सुन्न"], a:{
 en:"Tap the mic and speak — words appear while you talk, tap again to stop. Tap the speaker under my answer and I read it aloud in your language.",
 bn:"Mic চাপ দিয়ে বলো — বলতে বলতেই শব্দ উঠবে, আবার চাপলে থামবে। আমার উত্তরের নিচে speaker চাপলে তোমার ভাষায় পড়ে শোনাবো।",
 hi:"Mic दबाकर बोलें — बोलते ही शब्द आएँगे, फिर दबाने से रुकेगा। मेरे जवाब के नीचे speaker दबाएँ तो आपकी भाषा में पढ़कर सुनाऊँगा।",
 ne:"Mic थिचेर बोल्नुहोस् — बोल्दै गर्दा शब्द आउँछ, फेरि थिचे रोकिन्छ। मेरो जवाफमुनि speaker थिचे तपाईंको भाषामा पढेर सुनाउँछु।"}},
);
// i211 training: orders, rejection, channels, bell, payout change, safety
FAQ.push(
{ href:"/dashboard/my-work?view=orders", keys:["my orders","order status","proof status","revision","অর্ডার কোথায়","proof দিছি","ऑर्डर स्थिति","अर्डर स्थिति"], a:{
 en:"My Work Orders tabs are Active, Pending and Completed. Submit the live post link as proof from the active order; revision means fix what the note says and resubmit.",
 bn:"My Work-এর tab Active, Pending, Completed, Revision আর Dispute — প্রতিটা আলাদা view খোলে। Active order থেকে live post link proof দাও; revision মানে note অনুযায়ী ঠিক করে আবার জমা দাও।",
 hi:"My Work के tab Active, Pending, Completed, Revision और Dispute हैं — हर एक अलग view खोलता है। Active order से live post link proof दें; revision मतलब note अनुसार ठीक करके फिर भेजें।",
 ne:"My Work का tab Active, Pending, Completed, Revision र Dispute हुन् — हरेक अलग view खोल्छ। Active order बाट live post link proof दिनुहोस्; revision भनेको note अनुसार मिलाएर फेरि पठाउनुहोस्।"}},
{ href:"/dashboard/my-work?view=applications", keys:["rejected","not selected","reject কেন","কেন বাদ","अस्वीकृत","अस्वीकृत किन"], a:{
 en:"Rejected in My Work means that campaign slot went to other promoters this time — it is not a ban. Keep channels updated and apply to the next campaign that fits your audience.",
 bn:"My Work-এ Rejected মানে এইবার campaign slot অন্য promoter-রা পেয়েছে — এটা ban নয়। Channel update রেখে audience-এর সাথে মেলে এমন পরের campaign-এ apply করো।",
 hi:"My Work में Rejected मतलब इस बार campaign slot दूसरे promoters को मिला — यह ban नहीं है। Channel update रखकर audience से मेल खाने वाले अगले campaign में apply करें।",
 ne:"My Work मा Rejected भनेको यसपालि campaign slot अरू promoter ले पाए — यो ban होइन। Channel update राखेर audience सँग मिल्ने अर्को campaign मा apply गर्नुहोस्।"}},
{ href:"/dashboard/profile", keys:["channel link","facebook link","tiktok link","youtube link","channel যোগ","channel जोड़","channel थप"], a:{
 en:"Add Facebook, TikTok and YouTube links in Profile → Edit Profile → My Channels, all in the same combined tab. Use your real public channel links so selection can check your audience.",
 bn:"Profile → Edit Profile → My Channels-এ Facebook, TikTok আর YouTube link যোগ করো, সব একই combined tab-এ। আসল public channel link দাও যাতে selection-এ audience check করা যায়।",
 hi:"Profile → Edit Profile → My Channels में Facebook, TikTok और YouTube link जोड़ें, सब एक ही combined tab में। असली public channel link दें ताकि selection में audience check हो सके।",
 ne:"Profile → Edit Profile → My Channels मा Facebook, TikTok र YouTube link थप्नुहोस्, सबै एउटै combined tab मा। वास्तविक public channel link दिनुहोस् ताकि selection मा audience check गर्न सकियोस्।"}},
{ href:"/dashboard/settings", keys:["bell","notification koi","নোটিফিকেশন কোথায়","notification कहाँ","सूचना कहाँ"], a:{
 en:"The small bell at the top opens notifications; Mark all read appears only when something is unread. Choose what you receive in Settings → Notification preferences.",
 bn:"উপরের ছোট bell চাপলে notification খোলে; unread থাকলেই Mark all read আসে। কী notification পাবা Settings → Notification preferences থেকে ঠিক করো।",
 hi:"ऊपर छोटा bell दबाने से notification खुलते हैं; unread हो तभी Mark all read आता है। क्या मिलेगा Settings → Notification preferences से तय करें।",
 ne:"माथिको सानो bell थिचे notification खुल्छ; unread भए मात्र Mark all read आउँछ। के पाउने Settings → Notification preferences बाट तय गर्नुहोस्।"}},
{ href:"/dashboard/payment?view=methods", keys:["change payout","default payout","wrong number","ভুল নম্বর","payout বদল","गलत नंबर","गलत नम्बर"], a:{
 en:"Fix a wrong payout number in Payment Methods before requesting: edit the bKash, Nagad or Binance destination, confirm directly, and set the correct one as default. Never request payout to a number you do not control.",
 bn:"Payout request-এর আগে Payment Methods-এ ভুল নম্বর ঠিক করো: bKash, Nagad বা Binance destination edit করে সরাসরি Confirm করো, ঠিকটাকে default করো। নিজের নিয়ন্ত্রণে নেই এমন নম্বরে কখনো payout request করো না।",
 hi:"Payout request से पहले Payment Methods में गलत नंबर ठीक करें: bKash, Nagad या Binance destination edit करके सीधे Confirm करें, सही को default करें। अपने नियंत्रण में न हो ऐसे नंबर पर payout request कभी न करें।",
 ne:"Payout request अघि Payment Methods मा गलत नम्बर मिलाउनुहोस्: bKash, Nagad वा Binance destination edit गरेर सिधै Confirm गर्नुहोस्, ठीकलाई default गर्नुहोस्। आफ्नो नियन्त्रणमा नभएको नम्बरमा payout request कहिल्यै नगर्नुहोस्।"}},
{ href:"/trust", keys:["scam","fake","password chaiche","otp chaiche","pin chaiche","otp","pin","asked my password","share otp","share password","give otp","give your otp","share your password","joining money","join korte taka","প্রতারণা","धोखा","ठगी"], a:{ // i309 plain-English OTP/PIN requests hit safety first
 en:"Safety first: Iftopia never asks for your password, PIN or OTP in chat. If anyone asks, do not share it — stop, screenshot it, and report it through Help.",
 bn:"Safety আগে: Iftopia chat-এ কখনো password, PIN বা OTP চায় না। কেউ চাইলে দিও না — থামো, screenshot নাও, Help দিয়ে report করো।",
 hi:"Safety पहले: Iftopia chat में कभी password, PIN या OTP नहीं माँगता। कोई माँगे तो न दें — रुकें, screenshot लें, Help से report करें।",
 ne:"Safety पहिले: Iftopia ले chat मा कहिल्यै password, PIN वा OTP माग्दैन। कसैले मागे नदिनुहोस् — रोक्नुहोस्, screenshot लिनुहोस्, Help बाट report गर्नुहोस्।"}},
);
// i307 smart FAQ expansion: full promoter journey, Banglish + misspellings
const qa307 = (href: string, keys: string[], en: string, bn: string, hi: string, ne: string) => FAQ.push({ href, keys, a: { en, bn, hi, ne } });
qa307("/dashboard/campaigns",["thank","thanks","dhonnobad","dhanyabad","ধন্যবাদ","शुक्रिया","धन्यवाद","धन्यवाद छ"],
 "You are welcome! Next, browse campaigns and apply to one that fits your audience.",
 "স্বাগতম! এরপর campaign দেখে audience-এর সাথে মেলে এমন একটায় apply করো।",
 "आपका स्वागत है! आगे campaign देखें और audience से मेल खाने वाले में apply करें।",
 "स्वागत छ! त्यसपछि campaign हेरेर audience सँग मिल्ने एउटामा apply गर्नुहोस्।");
qa307("/dashboard/campaigns",["bye","goodbye","allah hafez","বিদায়","अलविदा","बिदा"],
 "Goodbye for now! Your campaigns, earnings and chat history stay saved — come back anytime.",
 "এখনকার মতো বিদায়! Campaign, earnings আর chat history saved থাকবে — যেকোনো সময় ফিরে এসো।",
 "अभी के लिए अलविदा! Campaign, earnings और chat history saved रहेंगे — कभी भी वापस आएँ।",
 "अहिलेलाई बिदा! Campaign, earnings र chat history saved रहन्छ — जुनसुकै बेला फर्कनुहोस्।");
qa307("/dashboard/iftopia",["who are you","your name","tumi ke","tomar nam","তুমি কে","তোমার নাম","तुम कौन","तपाईं को"],
 "I am Iftopia AI, your guide inside Iftopia. I help with campaigns, applying, proof, earnings, payout and profile — ask in Bangla, English or Banglish.",
 "আমি Iftopia AI, Iftopia-র ভেতরে তোমার গাইড। Campaign, apply, proof, earnings, payout আর profile নিয়ে সাহায্য করি — বাংলা, English বা Banglish-এ জিজ্ঞেস করো।",
 "मैं Iftopia AI हूँ, Iftopia के अंदर आपका गाइड। Campaign, apply, proof, earnings, payout और profile में मदद करता हूँ — Bangla, English, Hindi, Nepali या Banglish में पूछें।",
 "म Iftopia AI हुँ, Iftopia भित्र तपाईंको गाइड। Campaign, apply, proof, earnings, payout र profile मा मद्दत गर्छु — Bangla, English, Hindi, Nepali वा Banglish मा सोध्नुहोस्।");
qa307("/login",["login hocche na","login problem","cant login","cannot login","sign in problem","লগইন হচ্ছে না","लॉगिन नहीं","लगइन भएन"],
 "Check the email and password, then try again from Login. If Google sign-in was used before, use the same Google account. Still stuck? Use forgot password, then open Help.",
 "Email আর password মিলিয়ে Login থেকে আবার চেষ্টা করো। আগে Google দিয়ে ঢুকে থাকলে একই Google account ব্যবহার করো। তবু না হলে forgot password ব্যবহার করে Help খোলো।",
 "Email और password मिलाकर Login से फिर कोशिश करें। पहले Google से आए थे तो वही Google account इस्तेमाल करें। फिर भी न हो तो forgot password इस्तेमाल करके Help खोलें।",
 "Email र password मिलाएर Login बाट फेरि प्रयास गर्नुहोस्। पहिले Google बाट आउनुभएको भए त्यही Google account प्रयोग गर्नुहोस्। अझै नभए forgot password प्रयोग गरेर Help खोल्नुहोस्।");
qa307("/forgot-password",["forgot password","password vule","password bhule","reset password","পাসওয়ার্ড ভুলে","पासवर्ड भूल","पासवर्ड बिर्से"],
 "Tap forgot password on the login page and follow the email link to set a new password. Never share the reset link, password or OTP with anyone.",
 "Login page-এ forgot password চাপো, email-এর link দিয়ে নতুন password বসাও। Reset link, password বা OTP কারো সাথে share করো না।",
 "Login page पर forgot password दबाएँ, email link से नया password बनाएँ। Reset link, password या OTP किसी से share न करें।",
 "Login page मा forgot password थिच्नुहोस्, email link बाट नयाँ password बनाउनुहोस्। Reset link, password वा OTP कसैसँग share नगर्नुहोस्।");
qa307("/dashboard/profile",["followers koto lagbe","follower requirement","minimum followers","কত follower","कितने follower","कति follower"],
 "No single follower number is locked for every campaign. Add your real channels and follower counts in Profile, then check each campaign's requirements before applying.",
 "সব campaign-এর জন্য একটা follower সংখ্যা lock করা নেই। Profile-এ আসল channel আর follower সংখ্যা দাও, apply করার আগে প্রতিটা campaign-এর শর্ত দেখো।",
 "हर campaign के लिए एक follower संख्या तय नहीं है। Profile में असली channel और follower संख्या दें, apply से पहले हर campaign की शर्त देखें।",
 "हरेक campaign का लागि एउटै follower संख्या तय छैन। Profile मा वास्तविक channel र follower संख्या दिनुहोस्, apply अघि हरेक campaign को सर्त हेर्नुहोस्।");
qa307("/dashboard/profile",["profile complete","profile %","profile koto","প্রোফাইল সম্পূর্ণ","profile पूरा","profile पूरा"],
 "Finish Profile section by section: identity, bio, photo and My Channels with real public links. A complete profile helps selection and verification.",
 "Profile একটা একটা section করে শেষ করো: identity, bio, photo আর My Channels-এ আসল public link। সম্পূর্ণ profile selection আর verification-এ সাহায্য করে।",
 "Profile एक-एक section करके पूरी करें: identity, bio, photo और My Channels में असली public link। पूरी profile selection और verification में मदद करती है।",
 "Profile एक-एक section गरेर पूरा गर्नुहोस्: identity, bio, photo र My Channels मा वास्तविक public link। पूरा profile ले selection र verification मा मद्दत गर्छ।");
qa307("/get-started",["verification pending","verify hote koto din","verification kotodin","ভেরিফাই হতে কত","सत्यापन कब","प्रमाणीकरण कहिले"],
 "Verification is reviewed by Iftopia; no fixed timeline is promised. Keep profile and channel links real and public, and check your profile status — apply only when a campaign fits.",
 "Verification Iftopia review করে; নির্দিষ্ট সময়ের প্রতিশ্রুতি নেই। Profile আর channel link আসল ও public রাখো, profile status দেখো — মানানসই campaign এলেই apply করো।",
 "Verification Iftopia review करता है; तय समय का वादा नहीं है। Profile और channel link असली व public रखें, profile status देखें — मेल खाने वाला campaign आए तभी apply करें।",
 "Verification Iftopia ले review गर्छ; तय समयको वाचा छैन। Profile र channel link वास्तविक र public राख्नुहोस्, profile status हेर्नुहोस् — मिल्ने campaign आए मात्र apply गर्नुहोस्।");
qa307("/dashboard/profile",["verification rejected","verify reject","ভেরিফাই বাতিল","सत्यापन अस्वीकृत","प्रमाणीकरण अस्वीकृत"],
 "Fix what may have failed: real identity details, public channel links and a work sample, then submit again from Profile. If it still fails, ask through Help with what you changed.",
 "যা ভুল হতে পারে ঠিক করো: আসল identity তথ্য, public channel link আর work sample দিয়ে Profile থেকে আবার জমা দাও। তবু না হলে কী বদলেছো জানিয়ে Help-এ জিজ্ঞেস করো।",
 "जो गलत हो सकता है ठीक करें: असली identity जानकारी, public channel link और work sample देकर Profile से फिर भेजें। फिर भी न हो तो क्या बदला बताकर Help में पूछें।",
 "गलत हुन सक्ने कुरा मिलाउनुहोस्: वास्तविक identity जानकारी, public channel link र work sample दिएर Profile बाट फेरि पठाउनुहोस्। अझै नभए के बदल्नुभयो भनेर Help मा सोध्नुहोस्।");
qa307("/dashboard/campaigns",["sample campaign","demo campaign","sample ki","স্যাম্পল","नमूना campaign","नमुना campaign"],
 "Sample campaigns are examples only — they are labelled Sample, Apply stays disabled, and they never pay. Wait for a real active campaign, then apply from Browse Campaigns.",
 "Sample campaign শুধু উদাহরণ — Sample লেখা থাকে, Apply বন্ধ থাকে, এতে payment হয় না। আসল active campaign এলে Browse Campaigns থেকে apply করো।",
 "Sample campaign केवल उदाहरण हैं — Sample लिखा रहता है, Apply बंद रहता है, इनमें payment नहीं होता। असली active campaign आए तो Browse Campaigns से apply करें।",
 "Sample campaign उदाहरण मात्र हुन् — Sample लेखिएको हुन्छ, Apply बन्द रहन्छ, यसमा payment हुँदैन। वास्तविक active campaign आए Browse Campaigns बाट apply गर्नुहोस्।");
qa307("/dashboard/campaigns",["campaign nai","no campaign","campaign kokhon asbe","ক্যাম্পেইন নেই","campaign नहीं है","campaign छैन"],
 "No fitting campaign right now does not mean none will come. Keep profile and channels ready, check Browse Campaigns again later, and turn notifications on in Settings.",
 "এখন মানানসই campaign নেই মানে আর আসবে না তা নয়। Profile আর channel তৈরি রাখো, পরে আবার Browse Campaigns দেখো, Settings-এ notification চালু রাখো।",
 "अभी मेल खाने वाला campaign नहीं है मतलब आगे नहीं आएगा ऐसा नहीं। Profile और channel तैयार रखें, बाद में फिर Browse Campaigns देखें, Settings में notification चालू रखें।",
 "अहिले मिल्ने campaign छैन भनेको पछि आउँदैन भन्ने होइन। Profile र channel तयार राख्नुहोस्, पछि फेरि Browse Campaigns हेर्नुहोस्, Settings मा notification चालू राख्नुहोस्।");
qa307("/dashboard/campaigns",["slot full","slots full","slot sesh","স্লট শেষ","slot खत्म","slot सकियो"],
 "If slots are full, that campaign cannot take more promoters. Do not pay anyone for a slot — check Browse Campaigns for the next fitting campaign.",
 "Slot শেষ হলে ওই campaign আর promoter নিতে পারে না। Slot-এর জন্য কাউকে টাকা দিও না — পরের মানানসই campaign Browse Campaigns-এ দেখো।",
 "Slot खत्म हो तो वह campaign और promoter नहीं ले सकता। Slot के लिए किसी को पैसे न दें — अगला मेल खाने वाला campaign Browse Campaigns में देखें।",
 "Slot सकिए त्यो campaign ले थप promoter लिन सक्दैन। Slot का लागि कसैलाई पैसा नदिनुहोस् — अर्को मिल्ने campaign Browse Campaigns मा हेर्नुहोस्।");
qa307("/dashboard/my-work?view=applications",["reapply","apply again","abar apply","আবার apply","फिर apply","फेरि apply"],
 "You can apply again after an application is withdrawn or rejected, if the campaign is still open. One live application per campaign — check My Work first.",
 "Application withdrawn বা rejected হলে, campaign খোলা থাকলে আবার apply করা যায়। এক campaign-এ একটাই live application — আগে My Work দেখো।",
 "Application withdrawn या rejected हो तो, campaign खुला हो तो फिर apply कर सकते हैं। एक campaign में एक ही live application — पहले My Work देखें।",
 "Application withdrawn वा rejected भए, campaign खुला भए फेरि apply गर्न सकिन्छ। एउटा campaign मा एउटै live application — पहिले My Work हेर्नुहोस्।");
qa307("/dashboard/my-work?view=applications",["withdraw application","apply cancel","application batil","আবেদন বাতিল","आवेदन रद्द","आवेदन रद्द गर्न"],
 "Open My Work and withdraw your own pending application there. After withdrawing, you may apply again if the campaign is still open.",
 "My Work খুলে নিজের pending application withdraw করো। Withdraw-এর পর campaign খোলা থাকলে আবার apply করা যাবে।",
 "My Work खोलकर अपनी pending application withdraw करें। Withdraw के बाद campaign खुला हो तो फिर apply कर सकते हैं।",
 "My Work खोलेर आफ्नो pending application withdraw गर्नुहोस्। Withdraw पछि campaign खुला भए फेरि apply गर्न सकिन्छ।");
qa307("/dashboard/my-work?view=orders",["selected hoisi","selected hoyechi","ami selected","সিলেক্ট হয়েছি","selected हो गया","selected भएँ"],
 "Congratulations! Open My Work — your active order has the logo and brief. Post with the logo visible, then submit the live post link as proof from that order.",
 "অভিনন্দন! My Work খোলো — active order-এ logo আর brief আছে। Logo দেখা যায় এমনভাবে post করে ওই order থেকে live post link proof দাও।",
 "बधाई हो! My Work खोलें — active order में logo और brief है। Logo दिखे ऐसे post करके उसी order से live post link proof दें।",
 "बधाई छ! My Work खोल्नुहोस् — active order मा logo र brief छ। Logo देखिने गरी post गरेर त्यही order बाट live post link proof दिनुहोस्।");
qa307("/dashboard/my-work?view=orders",["logo kothay pabo","logo download","logo pai nai","লোগো কোথায়","logo कहाँ","logo कहाँ पाउने"],
 "Your logo comes with the selected order in My Work. If the order is active but no logo/brief shows, note the order and ask through Help — do not post with a wrong logo.",
 "Logo selected order-এর সাথে My Work-এ আসে। Order active কিন্তু logo/brief না দেখালে order টা নোট করে Help-এ জানাও — ভুল logo দিয়ে post করো না।",
 "Logo selected order के साथ My Work में आता है। Order active हो पर logo/brief न दिखे तो order नोट करके Help में बताएँ — गलत logo से post न करें।",
 "Logo selected order सँग My Work मा आउँछ। Order active भए पनि logo/brief नदेखिए order नोट गरेर Help मा भन्नुहोस् — गलत logo ले post नगर्नुहोस्।");
qa307("/dashboard/my-work?view=orders",["logo kivabe bosabo","logo placement","logo lagabo","লোগো বসাবো","logo लगाना","logo राख्ने"],
 "Follow the order brief: keep the logo clearly visible in your video/post for the agreed window, and do not cover or crop it out. Then submit the live link as proof.",
 "Order brief মানো: ঠিক করা সময় জুড়ে ভিডিও/post-এ logo পরিষ্কার দেখা যেতে হবে, ঢেকে বা কেটে ফেলো না। তারপর live link proof দাও।",
 "Order brief मानें: तय समय तक video/post में logo साफ दिखना चाहिए, ढकें या काटें नहीं। फिर live link proof दें।",
 "Order brief मान्नुहोस्: तय समयभरि video/post मा logo स्पष्ट देखिनुपर्छ, नछोप्नुहोस् नकाट्नुहोस्। त्यसपछि live link proof दिनुहोस्।");
qa307("/dashboard/my-work?view=orders",["post delete","delete post","post muche","পোস্ট মুছে","post हटाना","post मेटाउने"],
 "Do not delete the post during the agreed keep-live window — counted views need the live post. If something is wrong, message through the order/Help before deleting.",
 "ঠিক করা keep-live সময়ে post মুছো না — counted views-এর জন্য live post লাগে। কিছু ভুল হলে মোছার আগে order/Help দিয়ে জানাও।",
 "तय keep-live समय में post न हटाएँ — counted views के लिए live post चाहिए। कुछ गलत हो तो हटाने से पहले order/Help से बताएँ।",
 "तय keep-live समयमा post नमेटाउनुहोस् — counted views का लागि live post चाहिन्छ। केही गलत भए मेटाउनुअघि order/Help बाट भन्नुहोस्।");
qa307("/dashboard/my-work?view=orders",["proof link vul","wrong proof","proof edit","ভুল proof","गलत proof","गलत proof link"],
 "Open the order in My Work and correct/resubmit the live post link if the order allows it. Use the exact public post link, not your profile or channel link.",
 "My Work-এ order খুলে সুযোগ থাকলে live post link ঠিক করে আবার জমা দাও। Profile/channel link নয়, ঠিক public post link টাই দাও।",
 "My Work में order खोलकर मौका हो तो live post link ठीक करके फिर भेजें। Profile/channel link नहीं, ठीक public post link ही दें।",
 "My Work मा order खोलेर मौका भए live post link मिलाएर फेरि पठाउनुहोस्। Profile/channel link होइन, ठीक public post link नै दिनुहोस्।");
qa307("/dashboard/my-work?view=orders",["proof rejected","proof batil","proof reject hoise","proof বাতিল","proof अस्वीकृत","proof अस्वीकृत भयो"],
 "Read the revision/rejection note on the order, fix exactly that — logo visibility, live link or brief — then resubmit proof from My Work. If you disagree, raise a dispute with evidence.",
 "Order-এর revision/rejection note পড়ো, ঠিক সেটাই ঠিক করো — logo দেখা, live link বা brief — তারপর My Work থেকে আবার proof দাও। একমত না হলে প্রমাণসহ dispute খোলো।",
 "Order का revision/rejection note पढ़ें, ठीक वही ठीक करें — logo दिखना, live link या brief — फिर My Work से proof फिर भेजें। सहमत न हों तो प्रमाण सहित dispute खोलें।",
 "Order को revision/rejection note पढ्नुहोस्, ठीक त्यही मिलाउनुहोस् — logo देखिनु, live link वा brief — त्यसपछि My Work बाट proof फेरि पठाउनुहोस्। सहमत नभए प्रमाणसहित dispute खोल्नुहोस्।");
qa307("/view-verification",["views count hocche na","view kom","views not counting","ভিউ কম","views कम","view कम"],
 "Counted views are verified from the live post and invalid views are removed, so counted can be lower than the platform number. Keep the post live and public, then check Payment/order status.",
 "Counted views live post থেকে verify হয় আর invalid views বাদ যায়, তাই platform সংখ্যার চেয়ে কম হতে পারে। Post live ও public রাখো, তারপর Payment/order status দেখো।",
 "Counted views live post से verify होते हैं और invalid views हटते हैं, इसलिए platform संख्या से कम हो सकते हैं। Post live व public रखें, फिर Payment/order status देखें।",
 "Counted views live post बाट verify हुन्छ र invalid views हट्छ, त्यसैले platform संख्याभन्दा कम हुन सक्छ। Post live र public राख्नुहोस्, त्यसपछि Payment/order status हेर्नुहोस्।");
qa307("/view-verification",["fake views","bot views","view kinbo","ভুয়া ভিউ","नकली views","नक्कली view"],
 "Never buy or bot views — invalid views are removed from counted views and can harm your account. Grow views from your real audience and keep the post live.",
 "Views কিনো না বা bot ব্যবহার করো না — invalid views counted থেকে বাদ যায় আর account-এর ক্ষতি হতে পারে। আসল audience থেকে views বাড়াও, post live রাখো।",
 "Views न खरीदें न bot इस्तेमाल करें — invalid views counted से हटते हैं और account को नुकसान हो सकता है। असली audience से views बढ़ाएँ, post live रखें।",
 "Views नकिन्नुहोस् न bot प्रयोग गर्नुहोस् — invalid views counted बाट हट्छ र account लाई हानि हुन सक्छ। वास्तविक audience बाट views बढाउनुहोस्, post live राख्नुहोस्।");
qa307("/dashboard/payment",["pending keno","taka pending","earnings pending","পেন্ডিং কেন","pending क्यों","pending किन"],
 "Pending means proof/views are still being checked or a decision is open. It moves to Available after approval — check the order in My Work and Earnings for the current state.",
 "Pending মানে proof/views এখনো check হচ্ছে বা সিদ্ধান্ত বাকি। Approve হলে Available-এ যাবে — বর্তমান অবস্থা My Work আর Payment Overview-এ দেখো।",
 "Pending मतलब proof/views अभी check हो रहे हैं या निर्णय बाकी है। Approve होने पर Available में जाएगा — वर्तमान स्थिति My Work और Payment Overview में देखें।",
 "Pending भनेको proof/views अझै check हुँदैछ वा निर्णय बाँकी छ। Approve भएपछि Available मा जान्छ — वर्तमान अवस्था My Work र Payment Overview मा हेर्नुहोस्।");
qa307("/dashboard/payment?view=methods",["payout kivabe tulbo","taka tulbo","taka uthabo","টাকা তুলবো","पैसे निकालना","पैसा झिक्ने"],
 "When Payment Overview shows Available above $0, open Payment Overview, choose your saved bKash, Nagad or Binance destination, and request payout there. Add the destination first if none is saved.",
 "Payment Overview-এ Available $0-এর বেশি দেখালে Payment Methods খোলো, saved bKash, Nagad বা Binance destination বেছে payout request করো। Destination save করা না থাকলে আগে যোগ করো।",
 "Payment Overview में Available $0 से ज़्यादा दिखे तो Payment Methods खोलें, saved bKash, Nagad या Binance destination चुनकर payout request करें। Destination save न हो तो पहले जोड़ें।",
 "Payment Overview मा Available $0 भन्दा बढी देखिए Payment Methods खोल्नुहोस्, saved bKash, Nagad वा Binance destination छानेर payout request गर्नुहोस्। Destination save नभए पहिले थप्नुहोस्।");
qa307("/dashboard/payment?view=methods",["payout delayed","payout pai nai","taka pai nai","payout আসে নাই","payout नहीं आया","payout आएन"],
 "Check Payment Overview payout status first and confirm the destination number/UID is yours. No fixed payout timing is promised; if status shows paid but nothing arrived, contact Help with the payout reference.",
 "আগে Payment Overview-এ payout status দেখো আর destination নম্বর/UID তোমার কিনা মিলাও। নির্দিষ্ট payout সময়ের প্রতিশ্রুতি নেই; status paid কিন্তু টাকা না এলে payout reference দিয়ে Help-এ জানাও।",
 "पहले Payment Overview में payout status देखें और destination नंबर/UID आपका है या नहीं मिलाएँ। तय payout समय का वादा नहीं है; status paid हो पर पैसे न आएँ तो payout reference देकर Help में बताएँ।",
 "पहिले Payment Overview मा payout status हेर्नुहोस् र destination नम्बर/UID तपाईंको हो कि मिलाउनुहोस्। तय payout समयको वाचा छैन; status paid भए पनि पैसा नआए payout reference दिएर Help मा भन्नुहोस्।");
qa307("/dashboard/payment?view=methods",["payout failed","payout fail","পেআউট ব্যর্থ","payout विफल","payout असफल"],
 "A failed payout returns to Available so you can request again. Fix the destination in Payment Methods first — correct bKash/Nagad number or Binance UID — then request again.",
 "Failed payout Available-এ ফিরে আসে, আবার request করা যায়। আগে Payment Methods-এ destination ঠিক করো — সঠিক bKash/Nagad নম্বর বা Binance UID — তারপর আবার request করো।",
 "Failed payout Available में लौट आता है, फिर request कर सकते हैं। पहले Payment Methods में destination ठीक करें — सही bKash/Nagad नंबर या Binance UID — फिर request करें।",
 "Failed payout Available मा फर्कन्छ, फेरि request गर्न सकिन्छ। पहिले Payment Methods मा destination मिलाउनुहोस् — सही bKash/Nagad नम्बर वा Binance UID — त्यसपछि फेरि request गर्नुहोस्।");
qa307("/dashboard/payment?view=methods",["bkash payout","bkash e payout","bkash number add","bkash add korbo","বিকাশ নম্বর","bKash जोड़ना","bKash थप्ने"],
 "Open Payment Methods, add bKash with your own number, and Confirm directly — no OTP step. Set it as default if that is where you want payout.",
 "Payment Methods খুলে নিজের নম্বর দিয়ে bKash যোগ করে সরাসরি Confirm করো — OTP ধাপ নেই। ওখানেই payout চাইলে default করে রাখো।",
 "Payment Methods खोलकर अपने नंबर से bKash जोड़कर सीधे Confirm करें — OTP चरण नहीं है। वहीं payout चाहिए तो default कर रखें।",
 "Payment Methods खोलेर आफ्नो नम्बरले bKash थपेर सिधै Confirm गर्नुहोस् — OTP चरण छैन। त्यहीँ payout चाहियो भने default गरेर राख्नुहोस्।");
qa307("/dashboard/payment?view=methods",["nagad","nagad number add","nagad add","নগদ নম্বর","Nagad जोड़ना","Nagad थप्ने"],
 "Open Payment Methods, add Nagad with your own number, and Confirm directly — no OTP step. Set it as default if that is where you want payout.",
 "Payment Methods খুলে নিজের নম্বর দিয়ে Nagad যোগ করে সরাসরি Confirm করো — OTP ধাপ নেই। ওখানেই payout চাইলে default করে রাখো।",
 "Payment Methods खोलकर अपने नंबर से Nagad जोड़कर सीधे Confirm करें — OTP चरण नहीं है। वहीं payout चाहिए तो default कर रखें।",
 "Payment Methods खोलेर आफ्नो नम्बरले Nagad थपेर सिधै Confirm गर्नुहोस् — OTP चरण छैन। त्यहीँ payout चाहियो भने default गरेर राख्नुहोस्।");
qa307("/dashboard/payment",["dollar rate","currency","usd","ডলার","डॉलर","डलर"],
 "Earnings and campaign rates are in US dollars ($). If your payout method converts currency, that conversion is handled by the provider — check the received amount there.",
 "Earnings আর campaign rate US dollar ($)-এ হয়। Payout method currency বদলালে সেই conversion provider করে — পাওয়া অঙ্কটা ওখানেই মিলিয়ে দেখো।",
 "Earnings और campaign rate US dollar ($) में होते हैं। Payout method currency बदले तो conversion provider करता है — मिली राशि वहीं मिलाकर देखें।",
 "Earnings र campaign rate US dollar ($)-मा हुन्छन्। Payout method ले currency बदले conversion provider ले गर्छ — पाएको रकम त्यहीँ मिलाएर हेर्नुहोस्।");
qa307("/dashboard/notifications",["notification ashe na","notification nai","নোটিফিকেশন আসে না","notification नहीं आ रहा","notification आएन"],
 "Check the bell at the top and Settings → Notification preferences. Also allow browser notifications if you turned them off, then check My Work/My Work directly for status.",
 "উপরের bell আর Settings → Notification preferences দেখো। Browser notification বন্ধ করে থাকলে allow করো, তারপর status সরাসরি My Work/My Work-এ দেখো।",
 "ऊपर bell और Settings → Notification preferences देखें। Browser notification बंद किया हो तो allow करें, फिर status सीधे My Work/My Work में देखें।",
 "माथिको bell र Settings → Notification preferences हेर्नुहोस्। Browser notification बन्द गरेको भए allow गर्नुहोस्, त्यसपछि status सिधै My Work/My Work मा हेर्नुहोस्।");
qa307("/dashboard/settings",["delete account","profile delete","delete profile","account delete","account delete korbo","অ্যাকাউন্ট মুছবো","account मिटाना","account मेटाउने"],
 "For account deletion/data requests, contact us through the Help Centre. Held money, open orders and dispute evidence cannot simply be deleted — finish or resolve those first.",
 "Account deletion/data-র জন্য Help Centre দিয়ে যোগাযোগ করো। Held money, open order আর dispute evidence সহজে মোছা যায় না — আগে সেগুলো শেষ/মীমাংসা করো।",
 "Account deletion/data के लिए Help Centre से संपर्क करें। Held money, open order और dispute evidence आसानी से नहीं मिटते — पहले वे खत्म/सुलझाएँ।",
 "Account deletion/data का लागि Help Centre बाट सम्पर्क गर्नुहोस्। Held money, open order र dispute evidence सजिलै मेटिँदैन — पहिले ती सकाउनुहोस्/मिलाउनुहोस्।");
qa307("/help",["company campaign","brand campaign","amar company","কোম্পানির campaign","company campaign चलाना","company को campaign"],
 "Companies deal with Iftopia personally outside the site — there are no brand accounts. A company should contact Iftopia directly; promoters only apply to campaigns Iftopia posts.",
 "Company সাইটের বাইরে সরাসরি Iftopia-এর সাথে কথা বলে — brand account নেই। Company-কে সরাসরি Iftopia-র সাথে যোগাযোগ করতে হবে; promoter শুধু Iftopia-র দেওয়া campaign-এ apply করে।",
 "Company साइट के बाहर सीधे Iftopia से बात करती है — brand account नहीं है। Company को सीधे Iftopia से संपर्क करना होगा; promoter केवल Iftopia के दिए campaign में apply करता है।",
 "Company ले साइटबाहिर सिधै Iftopia सँग कुरा गर्छ — brand account छैन। Company ले सिधै Iftopia सँग सम्पर्क गर्नुपर्छ; promoter ले Iftopia ले दिएको campaign मा मात्र apply गर्छ।");
qa307("/trust",["registration fee","joining fee","taka diye join","যোগ দিতে টাকা","join करने के पैसे","join गर्न पैसा"],
 "Do not pay anyone to join or to get a campaign slot. Promoter signup is through Get Started; if someone asks for joining money, stop and report it through Help.",
 "যোগ দিতে বা campaign slot পেতে কাউকে টাকা দিও না। Promoter signup Get Started দিয়ে; কেউ joining-এর টাকা চাইলে থামো আর Help দিয়ে report করো।",
 "Join करने या campaign slot पाने के लिए किसी को पैसे न दें। Promoter signup Get Started से होता है; कोई joining के पैसे माँगे तो रुकें और Help से report करें।",
 "Join गर्न वा campaign slot पाउन कसैलाई पैसा नदिनुहोस्। Promoter signup Get Started बाट हुन्छ; कसैले joining को पैसा मागे रोक्नुहोस् र Help बाट report गर्नुहोस्।");
qa307("/dashboard/settings",["multiple account","two account","duita account","দুইটা account","दो account","दुई account"],
 "Use one account that is truly yours, with your real channels. Multiple or borrowed accounts can cause verification and payout problems — keep everything in your main account.",
 "নিজের আসল একটা account ব্যবহার করো, আসল channelসহ। একাধিক বা ধার করা account verification আর payout-এ সমস্যা করতে পারে — সবকিছু মূল account-এই রাখো।",
 "अपना असली एक account इस्तेमाल करें, असली channel सहित। कई या उधार के account verification और payout में समस्या कर सकते हैं — सब कुछ मुख्य account में रखें।",
 "आफ्नो वास्तविक एउटा account प्रयोग गर्नुहोस्, वास्तविक channel सहित। धेरै वा सापटी account ले verification र payout मा समस्या गर्न सक्छ — सबै मुख्य account मै राख्नुहोस्।");
qa307("/terms",["age requirement","boyosh koto","age limit","বয়স কত","उम्र कितनी","उमेर कति"],
 "I will not invent an age rule here — check Terms for eligibility before signup, and use only an account and payout destination that are legally yours.",
 "বয়সের নিয়ম আমি বানিয়ে বলবো না — signup-এর আগে Terms-এ eligibility দেখো, আর শুধু আইনত তোমার নিজের account ও payout destination ব্যবহার করো।",
 "उम्र का नियम मैं बनाकर नहीं कहूँगा — signup से पहले Terms में eligibility देखें, और केवल कानूनी रूप से अपने account व payout destination इस्तेमाल करें।",
 "उमेरको नियम म बनाएर भन्दिनँ — signup अघि Terms मा eligibility हेर्नुहोस्, र कानुनी रूपमा आफ्नै account र payout destination मात्र प्रयोग गर्नुहोस्।");
qa307("/help",["human support","real person","manush er sathe","মানুষের সাথে","इंसान से बात","मान्छेसँग कुरा"],
 "Ask me first — most campaign, proof and payout questions I can answer here. If it needs a person, open Help/support with your order or payout reference so they can find it fast.",
 "আগে আমাকে জিজ্ঞেস করো — বেশিরভাগ campaign, proof আর payout প্রশ্নের উত্তর এখানেই দিতে পারি। মানুষ লাগলে order/payout reference দিয়ে Help/support খোলো, তাহলে দ্রুত খুঁজে পাবে।",
 "पहले मुझसे पूछें — ज़्यादातर campaign, proof और payout सवालों का जवाब यहीं दे सकता हूँ। इंसान चाहिए तो order/payout reference देकर Help/support खोलें, ताकि जल्दी मिले।",
 "पहिले मलाई सोध्नुहोस् — धेरैजसो campaign, proof र payout प्रश्नको जवाफ यहीँ दिन सक्छु। मान्छे चाहियो भने order/payout reference दिएर Help/support खोल्नुहोस्, छिटो भेटिन्छ।");
qa307("/referral",["referral","invite friend","bondhu invite","রেফারেল","referral कैसे","referral कसरी"],
 "Open the Referral page to see your invite details and current terms. I will not invent a referral reward — whatever that page shows is the real offer.",
 "Referral page খুলে invite-এর বিবরণ আর বর্তমান শর্ত দেখো। Referral reward আমি বানিয়ে বলবো না — ওই page-এ যা দেখায় সেটাই আসল offer।",
 "Referral page खोलकर invite विवरण और वर्तमान शर्तें देखें। Referral reward मैं बनाकर नहीं कहूँगा — उस page पर जो दिखे वही असली offer है।",
 "Referral page खोलेर invite विवरण र वर्तमान सर्त हेर्नुहोस्। Referral reward म बनाएर भन्दिनँ — त्यो page मा जे देखिन्छ त्यही वास्तविक offer हो।");
qa307("/dashboard/saved",["saved campaign","save korechi","সেভ করা campaign","saved campaign कहाँ","saved campaign कहाँ"],
 "Saved campaigns live in Saved in your dashboard. Open one from there and apply while it is still open — saving alone does not reserve a slot.",
 "Saved campaign ড্যাশবোর্ডের Saved-এ থাকে। ওখান থেকে খুলে campaign খোলা থাকতেই apply করো — শুধু save করলে slot reserve হয় না।",
 "Saved campaign dashboard के Saved में रहते हैं। वहाँ से खोलकर campaign खुला रहते apply करें — केवल save करने से slot reserve नहीं होता।",
 "Saved campaign dashboard को Saved मा हुन्छन्। त्यहाँबाट खोलेर campaign खुला छँदै apply गर्नुहोस् — save मात्र गरे slot reserve हुँदैन।");
qa307("/dashboard/profile",["profile link share","username link","amar profile link","প্রোফাইল লিংক","profile link साझा","profile link साझा गर्ने"],
 "Your public profile link is on your Profile page — share that exact link. Keep channels and work sample updated so visitors see your real audience.",
 "Public profile link তোমার Profile page-এ আছে — ঠিক ওই link টাই share করো। Channel আর work sample update রাখো যাতে visitor আসল audience দেখে।",
 "Public profile link आपके Profile page पर है — ठीक वही link share करें। Channel और work sample update रखें ताकि visitor असली audience देखे।",
 "Public profile link तपाईंको Profile page मा छ — ठीक त्यही link share गर्नुहोस्। Channel र work sample update राख्नुहोस् ताकि visitor ले वास्तविक audience देखोस्।");
qa307("/dashboard/settings",["change email","email bodlabo","ইমেইল বদল","email बदलना","email बदल्ने"],
 "Email/account changes live in Settings → Account/Security. Use an email only you control, and never share password or OTP while changing it.",
 "Email/account বদল Settings → Account/Security-তে আছে। শুধু তোমার নিয়ন্ত্রণে থাকা email ব্যবহার করো, বদলানোর সময় password/OTP কারো সাথে share করো না।",
 "Email/account बदलाव Settings → Account/Security में हैं। केवल अपने नियंत्रण वाला email इस्तेमाल करें, बदलते समय password/OTP किसी से share न करें।",
 "Email/account परिवर्तन Settings → Account/Security मा छन्। आफ्नो नियन्त्रणमा भएको email मात्र प्रयोग गर्नुहोस्, बदल्दा password/OTP कसैसँग share नगर्नुहोस्।");
qa307("/dashboard/campaigns",["apply korbo kivabe","kivabe apply","apply korte chai","apply করবো","apply कैसे करूँ","apply कसरी गर्ने"],
 "Open Browse Campaigns, pick a campaign that fits your audience, check its dollar rate and brief, then Apply with your real platform link. Track the result in My Work.",
 "Browse Campaigns খোলো, audience-এর সাথে মেলে এমন campaign বেছে dollar rate আর brief দেখো, তারপর আসল platform link দিয়ে Apply করো। ফলাফল My Work-এ দেখো।",
 "Browse Campaigns खोलें, audience से मेल खाने वाला campaign चुनकर dollar rate और brief देखें, फिर असली platform link से Apply करें। परिणाम My Work में देखें।",
 "Browse Campaigns खोल्नुहोस्, audience सँग मिल्ने campaign छानेर dollar rate र brief हेर्नुहोस्, त्यसपछि वास्तविक platform link ले Apply गर्नुहोस्। नतिजा My Work मा हेर्नुहोस्।");
qa307("/dashboard/my-work?view=orders",["proof dibo kivabe","kivabe proof","proof dite chai","proof দিবো","proof कैसे दूँ","proof कसरी दिने"],
 "After selection, post with the logo visible, copy the live public post link, open the active order in My Work and submit that link as proof. Then watch order/Payment status.",
 "Selected হওয়ার পর logo দেখা যায় এমনভাবে post করো, live public post link copy করো, My Work-এ active order খুলে ওই link proof হিসেবে জমা দাও। তারপর order/Payment status দেখো।",
 "Selected होने के बाद logo दिखे ऐसे post करें, live public post link copy करें, My Work में active order खोलकर वही link proof के रूप में भेजें। फिर order/Payment status देखें।",
 "Selected भएपछि logo देखिने गरी post गर्नुहोस्, live public post link copy गर्नुहोस्, My Work मा active order खोलेर त्यही link proof को रूपमा पठाउनुहोस्। त्यसपछि order/Payment status हेर्नुहोस्।");
qa307("/calculator",["koto taka pabo","koto pabo","rate koto","কত টাকা পাবো","कितने पैसे मिलेंगे","कति पैसा पाउँछु"],
 "That depends on the campaign's agreed dollar rate per million counted views — I will not invent a figure. Check the rate on the campaign, then use the calculator with that rate and your expected counted views.",
 "এটা campaign-এর ঠিক করা প্রতি million counted views-এর dollar rate-এর উপর নির্ভর করে — আমি অঙ্ক বানিয়ে বলবো না। Campaign-এ rate দেখো, তারপর calculator-এ ওই rate আর সম্ভাব্য counted views দিয়ে হিসাব করো।",
 "यह campaign की तय प्रति million counted views dollar rate पर निर्भर है — मैं आँकड़ा बनाकर नहीं कहूँगा। Campaign में rate देखें, फिर calculator में वही rate और संभावित counted views से हिसाब करें।",
 "यो campaign को तय प्रति million counted views dollar rate मा निर्भर छ — म आँकडा बनाएर भन्दिनँ। Campaign मा rate हेर्नुहोस्, त्यसपछि calculator मा त्यही rate र सम्भावित counted views ले हिसाब गर्नुहोस्।");
qa307("/dashboard/campaigns",["assalamu alaikum","assalamualaikum","salam","আসসালামু আলাইকুম","সালাম","अस्सलामु अलैकुम","सलाम"],
 "Wa alaikum assalam! Welcome to Iftopia. Ask me about campaigns, applying, proof, earnings or payout — in your own language.",
 "ওয়ালাইকুম আসসালাম! Iftopia-তে স্বাগতম। Campaign, apply, proof, earnings বা payout নিয়ে নিজের ভাষায় জিজ্ঞেস করো।",
 "व अलैकुम अस्सलाम! Iftopia में स्वागत है। Campaign, apply, proof, earnings या payout के बारे में अपनी भाषा में पूछें।",
 "व अलैकुम अस्सलाम! Iftopia मा स्वागत छ। Campaign, apply, proof, earnings वा payout बारे आफ्नै भाषामा सोध्नुहोस्।");
qa307("/dashboard/campaigns",["good morning","shuvo sokal","শুভ সকাল","सुप्रभात","शुभ प्रभात"],
 "Good morning! Ready when you are — browse campaigns, check applications, or ask me anything about Iftopia.",
 "শুভ সকাল! আমি তৈরি — campaign দেখো, application দেখো, বা Iftopia নিয়ে যেকোনো প্রশ্ন করো।",
 "सुप्रभात! मैं तैयार हूँ — campaign देखें, application देखें, या Iftopia के बारे में कुछ भी पूछें।",
 "शुभ प्रभात! म तयार छु — campaign हेर्नुहोस्, application हेर्नुहोस्, वा Iftopia बारे जे पनि सोध्नुहोस्।");
qa307("/dashboard/campaigns",["good night","shuvo ratri","শুভ রাত্রি","शुभ रात्रि","शुभ रात्री"],
 "Good night! Your campaigns, earnings and chat history stay saved. Come back anytime — I will be here.",
 "শুভ রাত্রি! Campaign, earnings আর chat history saved থাকবে। যেকোনো সময় ফিরে এসো — আমি এখানেই আছি।",
 "शुभ रात्रि! Campaign, earnings और chat history saved रहेंगे। कभी भी वापस आएँ — मैं यहीं हूँ।",
 "शुभ रात्री! Campaign, earnings र chat history saved रहन्छ। जुनसुकै बेला फर्कनुहोस् — म यहीँ छु।");
qa307("/dashboard/iftopia",["what can you do","ki korte paro","tumi ki paro","তুমি কী পারো","क्या कर सकते हो","के गर्न सक्छौ"],
 "I can explain campaigns, applying, selection, logo posting, proof, view counting, earnings, wallet and payout, verification, profile, settings and support — in Bangla, English, Hindi, Nepali or Banglish. Try asking one.",
 "আমি campaign, apply, selection, logo post, proof, view counting, earnings, wallet ও payout, verification, profile, settings আর support বুঝিয়ে দিতে পারি — বাংলা, English, Hindi, Nepali বা Banglish-এ। একটা জিজ্ঞেস করে দেখো।",
 "मैं campaign, apply, selection, logo post, proof, view counting, earnings, wallet व payout, verification, profile, settings और support समझा सकता हूँ — Bangla, English, Hindi, Nepali या Banglish में। एक पूछकर देखें।",
 "म campaign, apply, selection, logo post, proof, view counting, earnings, wallet र payout, verification, profile, settings र support बुझाउन सक्छु — Bangla, English, Hindi, Nepali वा Banglish मा। एउटा सोधेर हेर्नुहोस्।");
qa307("/dashboard/iftopia",["are you human","are you real","real ai","tumi ki manush","তুমি কি মানুষ","क्या तुम इंसान हो","तिमी मान्छे हौ"],
 "I am Iftopia AI, a trained assistant inside Iftopia — not a human. I answer from Iftopia platform knowledge; for account-specific decisions, check your dashboard or Help.",
 "আমি Iftopia AI, Iftopia-র ভেতরের trained assistant — মানুষ নই। Iftopia platform knowledge থেকে উত্তর দিই; account-এর সিদ্ধান্তের জন্য dashboard বা Help দেখো।",
 "मैं Iftopia AI हूँ, Iftopia के अंदर trained assistant — इंसान नहीं। Iftopia platform knowledge से जवाब देता हूँ; account फैसलों के लिए dashboard या Help देखें।",
 "म Iftopia AI हुँ, Iftopia भित्रको trained assistant — मान्छे होइन। Iftopia platform knowledge बाट जवाफ दिन्छु; account निर्णयका लागि dashboard वा Help हेर्नुहोस्।");
qa307("/dashboard/iftopia",["where are you from","kotha theke ascho","তুমি কোথা থেকে","कहाँ से हो","कहाँबाट हौ"],
 "I live inside Iftopia, right in this chat box. Wherever you open Iftopia, I am here to help with campaigns, proof, earnings and payout.",
 "আমি Iftopia-র ভেতরেই থাকি, এই চ্যাট বক্সেই। যেখান থেকে Iftopia খুলবে, campaign, proof, earnings আর payout নিয়ে সাহায্য করতে আমি এখানেই আছি।",
 "मैं Iftopia के अंदर ही रहता हूँ, इसी chat box में। जहाँ से Iftopia खोलें, campaign, proof, earnings और payout में मदद के लिए मैं यहीं हूँ।",
 "म Iftopia भित्रै बस्छु, यही chat box मा। जहाँबाट Iftopia खोल्नुहुन्छ, campaign, proof, earnings र payout मा मद्दत गर्न म यहीँ छु।");
qa307("/dashboard/settings",["banglay bolo","bangla te bolo","speak bangla","in bangla","বাংলায় বলো","bangla mein bolo","nepali ma bola"],
 "Sure — ask in Bangla or Banglish and I will answer in Bangla. You can also change the site language in Settings: English and Bangla in this chat.",
 "অবশ্যই — বাংলা বা Banglish-এ জিজ্ঞেস করো, বাংলাতেই উত্তর দেবো। সাইটের ভাষাও Settings থেকে বদলাতে পারো: English, Bangla, Hindi, Nepali।",
 "ज़रूर — Bangla या Banglish में पूछें, Bangla में ही जवाब दूँगा। Site की भाषा Settings से भी बदल सकते हैं: English, Bangla, Hindi, Nepali।",
 "अवश्य — Bangla वा Banglish मा सोध्नुहोस्, Bangla मै जवाफ दिन्छु। Site को भाषा Settings बाट पनि बदल्न सकिन्छ: English, Bangla, Hindi, Nepali।");
qa307("/dashboard/campaigns",["ki khobor","whats up","what is up","কী খবর","क्या हाल है","के छ खबर"],
 "All good here! Campaigns, applications, proof and earnings — tell me which one you want to check or learn about.",
 "সব ভালো! Campaign, application, proof আর earnings — কোনটা দেখতে বা জানতে চাও বলো।",
 "सब ठीक है! Campaign, application, proof और earnings — बताएँ कौन सा देखना या जानना चाहते हैं।",
 "सब ठीक छ! Campaign, application, proof र earnings — कुन हेर्न वा जान्न चाहनुहुन्छ भन्नुहोस्।");
qa307("/help",["help me please","please help","sahajjo koro","সাহায্য করো","मदद करो","मद्दत गर"],
 "Of course. Tell me the topic — campaign apply, proof, earnings, payout, verification or profile — or open Help for the full guide in your language.",
 "অবশ্যই। বিষয়টা বলো — campaign apply, proof, earnings, payout, verification বা profile — অথবা পুরো guide-এর জন্য Help খোলো নিজের ভাষায়।",
 "ज़रूर। विषय बताएँ — campaign apply, proof, earnings, payout, verification या profile — या पूरी guide के लिए Help खोलें अपनी भाषा में।",
 "अवश्य। विषय भन्नुहोस् — campaign apply, proof, earnings, payout, verification वा profile — वा पूरा guide का लागि Help खोल्नुहोस् आफ्नै भाषामा।");
qa307("/dashboard/campaigns",["ok","okay","accha","thik ache","আচ্ছা","ठीक है","हुन्छ"],
 "Great. Next step: browse campaigns and apply to one that fits, or ask me about proof, earnings or payout.",
 "দারুণ। পরের ধাপ: campaign দেখে মানানসই একটায় apply করো, বা proof, earnings, payout নিয়ে জিজ্ঞেস করো।",
 "बढ़िया। अगला कदम: campaign देखकर मेल खाने वाले में apply करें, या proof, earnings, payout के बारे में पूछें।",
 "राम्रो। अर्को कदम: campaign हेरेर मिल्ने एउटामा apply गर्नुहोस्, वा proof, earnings, payout बारे सोध्नुहोस्।");
const FALLBACK: Record<Lang, string> = {
  en: "I could not match that exactly, but I can help with: applying to campaigns, proof, earnings, payout (bKash/Nagad/Binance), verification, profile and support. Ask about one of those, or open Help.",
  bn: "ঠিক মেলাতে পারিনি, তবে এসব বিষয়ে সাহায্য করতে পারি: campaign-এ apply, proof, earnings, payout (bKash/Nagad/Binance), verification, profile আর support। এর একটা নিয়ে জিজ্ঞেস করো, অথবা Help খোলো।",
  hi: "ठीक से मेल नहीं खाया, लेकिन इनमें मदद कर सकता हूँ: campaign में apply, proof, earnings, payout (bKash/Nagad/Binance), verification, profile और support। इनमें से एक पूछें, या Help खोलें।",
  ne: "ठीकसँग मेल खाएन, तर यीमा मद्दत गर्न सक्छु: campaign मा apply, proof, earnings, payout (bKash/Nagad/Binance), verification, profile र support। एउटा सोध्नुहोस्, वा Help खोल्नुहोस्।",
};
type Msg206 = { id: string; from: "me" | "mascot"; text: string; href?: string; fb208?: "up" | "down"; attach208?: string };
type Thread206 = { id: string; title: string; updated: number; msgs: Msg206[] };
const CHATS206 = "bhuiyan-iftopia-chats206"; // i206 history on device only
const L206: Record<Lang, Record<string, string>> = {
  en: { search208: "Search chats", rename208: "Rename chat", good208: "Helpful", bad208: "Not helpful", share208: "Share chat", attach208: "Attach proof file", attached208: "Name only — not uploaded, stays on this device", newChat: "New chat", history: "History", copy: "Copy", copied: "Copied", retry: "Retry", edit: "Edit", del: "Delete chat", stop: "Stop", untitled: "New chat", ctx: "Following on from that — ", voiceOn: "Listening… tap mic to stop", voiceOff: "Voice input is not supported in this browser", voiceErr: "Microphone permission was blocked — allow it and try again", listen: "Listen", listenStop: "Stop listening", open: "Open" },
  bn: { search208: "Chat খুঁজো", rename208: "Chat-এর নাম বদলাও", good208: "উপকারি", bad208: "উপকারি না", share208: "Chat share করো", attach208: "Proof file যোগ করো", attached208: "শুধু নাম — upload হয়নি, এই device-এই থাকে", newChat: "নতুন chat", history: "History", copy: "Copy করো", copied: "Copy হয়েছে", retry: "আবার চেষ্টা", edit: "Edit করো", del: "Chat মুছে ফেলো", stop: "থামাও", untitled: "নতুন chat", ctx: "আগের কথার সূত্রে — ", voiceOn: "শুনতেছি… থামাতে mic চাপো", voiceOff: "এই browser-এ voice input চলবে না", voiceErr: "Microphone permission বন্ধ আছে — allow করে আবার চেষ্টা করো", listen: "শোনো", listenStop: "শোনা থামাও", open: "খোলো" },
  hi: { search208: "Chat खोजें", rename208: "Chat का नाम बदलें", good208: "उपयोगी", bad208: "उपयोगी नहीं", share208: "Chat share करें", attach208: "Proof file जोड़ें", attached208: "केवल नाम — upload नहीं हुआ, इसी device पर रहता है", newChat: "नई chat", history: "History", copy: "Copy करें", copied: "Copy हो गया", retry: "फिर कोशिश", edit: "Edit करें", del: "Chat मिटाएँ", stop: "रोकें", untitled: "नई chat", ctx: "पिछली बात से — ", voiceOn: "सुन रहा हूँ… रोकने के लिए mic दबाएँ", voiceOff: "इस browser में voice input नहीं चलेगा", voiceErr: "Microphone permission बंद है — allow करके फिर कोशिश करें", listen: "सुनें", listenStop: "सुनना रोकें", open: "खोलें" },
  ne: { search208: "Chat खोज्नुहोस्", rename208: "Chat को नाम बदल्नुहोस्", good208: "उपयोगी", bad208: "उपयोगी छैन", share208: "Chat share गर्नुहोस्", attach208: "Proof file थप्नुहोस्", attached208: "नाम मात्र — upload भएको छैन, यही device मा रहन्छ", newChat: "नयाँ chat", history: "History", copy: "Copy गर्नुहोस्", copied: "Copy भयो", retry: "फेरि प्रयास", edit: "Edit गर्नुहोस्", del: "Chat मेटाउनुहोस्", stop: "रोक्नुहोस्", untitled: "नयाँ chat", ctx: "अघिल्लो कुराबाट — ", voiceOn: "सुन्दैछु… रोक्न mic थिच्नुहोस्", voiceOff: "यो browser मा voice input चल्दैन", voiceErr: "Microphone permission बन्द छ — allow गरेर फेरि प्रयास गर्नुहोस्", listen: "सुन्नुहोस्", listenStop: "सुन्न रोक्नुहोस्", open: "खोल्नुहोस्" },
};
const ACTION206: Record<string, Record<Lang, string>> = {
  "/calculator": { en: "Open calculator", bn: "Calculator খোলো", hi: "Calculator खोलें", ne: "Calculator खोल्नुहोस्" },
  "/get-started": { en: "Get started", bn: "শুরু করো", hi: "शुरू करें", ne: "सुरु गर्नुहोस्" },
  "/dashboard/payment": { en: "Open Payment", bn: "Payment খোলো", hi: "Payment खोलें", ne: "Payment खोल्नुहोस्" },
  "/dashboard/campaigns": { en: "Browse campaigns", bn: "Campaign দেখো", hi: "Campaign देखें", ne: "Campaign हेर्नुहोस्" },
  "/view-verification": { en: "How proof is checked", bn: "Proof কীভাবে check হয়", hi: "Proof कैसे check होता है", ne: "Proof कसरी check हुन्छ" },
  "/dashboard": { en: "Open dashboard", bn: "Dashboard খোলো", hi: "Dashboard खोलें", ne: "Dashboard खोल्नुहोस्" },
  "/privacy": { en: "Privacy policy", bn: "Privacy policy", hi: "Privacy policy", ne: "Privacy policy" },
  "/pricing": { en: "See pricing", bn: "Pricing দেখো", hi: "Pricing देखें", ne: "Pricing हेर्नुहोस्" },
  "/refund-policy": { en: "Earnings & Cancellations", bn: "আয় ও বাতিল", hi: "कमाई और रद्दीकरण", ne: "आम्दानी र रद्दीकरण" },
  "/dashboard/payment?view=methods": { en: "Open Payment", bn: "Payment খোলো", hi: "Payment खोलें", ne: "Payment खोल्नुहोस्" },
  "/dashboard/profile": { en: "Open Profile", bn: "Profile খোলো", hi: "Profile खोलें", ne: "Profile खोल्नुहोस्" },
  "/dashboard/applications": { en: "My Work", bn: "My Work", hi: "My Work", ne: "My Work" },
  "/dashboard/settings": { en: "Open Settings", bn: "Settings খোলো", hi: "Settings खोलें", ne: "Settings खोल्नुहोस्" },
  "/help": { en: "Open Help", bn: "Help খোলো", hi: "Help खोलें", ne: "Help खोल्नुहोस्" },
  "/dashboard/iftopia": { en: "Iftopia chat", bn: "Iftopia chat", hi: "Iftopia chat", ne: "Iftopia chat" },
  "/dashboard/orders": { en: "Open My Work", bn: "My Work খোলো", hi: "My Work खोलें", ne: "My Work खोल्नुहोस्" },
  "/dashboard/notifications": { en: "Notifications", bn: "Notification দেখো", hi: "Notification देखें", ne: "Notification हेर्नुहोस्" },
  "/dashboard/saved": { en: "Saved campaigns", bn: "Saved campaign দেখো", hi: "Saved campaign देखें", ne: "Saved campaign हेर्नुहोस्" },
  "/referral": { en: "Referral", bn: "Referral দেখো", hi: "Referral देखें", ne: "Referral हेर्नुहोस्" },
  "/terms": { en: "Terms", bn: "Terms দেখো", hi: "Terms देखें", ne: "Terms हेर्नुहोस्" },
  "/login": { en: "Log in", bn: "Login করো", hi: "Login करें", ne: "Login गर्नुहोस्" },
  "/forgot-password": { en: "Reset password", bn: "Password reset করো", hi: "Password reset करें", ne: "Password reset गर्नुहोस्" },
  "/trust": { en: "Trust & safety", bn: "Trust ও safety", hi: "Trust और safety", ne: "Trust र safety" },
};
FAQ.push({ href: "/dashboard/payment?view=methods", keys: ["unsupportedrail314"], a: {
  en: "Iftopia pays only by bKash, Nagad or Binance — Rocket, Payoneer, Wise and bank transfer are not supported. Add one of the three in Payment Methods before requesting payout.",
  bn: "Iftopia শুধু bKash, Nagad বা Binance-এ payout দেয় — Rocket, Payoneer, Wise বা bank transfer চলবে না। Payout চাওয়ার আগে Payment Methods-এ এই তিনটার একটা যোগ করো।",
  hi: "Iftopia pays only by bKash, Nagad or Binance.", ne: "Iftopia pays only by bKash, Nagad or Binance." } });
FAQ.push({ href: "/dashboard/campaigns", keys: ["unsupportedplatform314"], a: {
  en: "Campaigns here are for Facebook, TikTok and YouTube promoters. Check each campaign's platform in Browse Campaigns before applying.",
  bn: "এখানকার campaign Facebook, TikTok আর YouTube promoter-দের জন্য। Apply করার আগে Browse Campaigns-এ প্রতিটা campaign-এর platform দেখে নাও।",
  hi: "Campaigns are for Facebook, TikTok and YouTube.", ne: "Campaigns are for Facebook, TikTok and YouTube." } });
// i307 smart FAQ engine: normalize + synonym/intent scoring + typo tolerance
// + follow-up context. Pure functions so behaviour is predictable offline.
const SYN307: Record<string, string> = {
  campain: "campaign", campen: "campaign", kampain: "campaign", kampaign: "campaign",
  aply: "apply", applai: "apply", abedon: "apply", pruf: "proof", pruff: "proof",
  pyout: "payout", pement: "payment", tk: "taka", poysa: "taka", paisa: "taka",
  bkashh: "bkash", nagadd: "nagad", binence: "binance", walet: "wallet",
  arning: "earnings", earning: "earnings", bhiew: "views", viu: "views",
  selcted: "selected", rejcted: "rejected", verifi: "verification", profail: "profile",
  payments: "payout", payment: "payout", fees: "fee", balances: "earnings", balance: "earnings", loging: "login",
  withdrawal: "withdraw", withdrawl: "withdraw", earn: "earnings", money: "earnings", cash: "payout",
  hack: "scam", hacked: "scam", rocket: "unsupportedrail314", payoneer: "unsupportedrail314",
  wise: "unsupportedrail314", bank: "unsupportedrail314", instagram: "unsupportedplatform314",
};
function normalize307(s: string): string {
  const clean = s.toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim()
    .replace(/\bsign up\b/g, "signup").replace(/\blog in\b/g, "login") // i314 two-word forms
    .replace(/\bcash out\b/g, "payout").replace(/\bbank transfer\b/g, "unsupportedrail314");
  if (!clean) return clean;
  return clean.split(" ").map((w) => SYN307[w] || w).join(" ");
}
function editDist307(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const dp: number[] = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]; dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cur = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
  }
  return dp[b.length];
}
type Scored307 = { f: QA; score: number };
function scoreFaq307(s: string): Scored307[] {
  const norm = normalize307(s);
  if (!norm) return [];
  const tokens = norm.split(" ");
  const scored: Scored307[] = [];
  for (const f of FAQ) {
    const keyScores: number[] = [];
    for (const rawKey of f.keys) {
      const key = normalize307(rawKey);
      if (!key) continue;
      let ks = 0;
      if (key.includes(" ")) {
        if ((" " + norm + " ").includes(" " + key + " ")) ks = 16 + Math.min(key.length, 24); // i309 word boundaries, no cross-word substring
        else {
          const kt = key.split(" ");
          const hit = kt.filter((t) => tokens.includes(t)).length;
          if (hit === kt.length) ks = 12 + kt.length * 2;
          else if (hit >= 2) ks = hit * 3;
        }
      } else if (tokens.includes(key)) {
        ks = 8 + Math.min(key.length, 12);
      } else if (key.length >= 4 && tokens.some((t) => t.startsWith(key) && ["", "s", "es", "ing", "ed", "er", "ers"].includes(t.slice(key.length)))) {
        ks = 7 + Math.min(key.length, 10); // i309 stem+suffix only: logout/workout/database no longer match
      } else if (key.length >= 5 && tokens.some((t) => t.length >= 4 && t[0] === key[0] && editDist307(t, key) <= (key.length >= 8 ? 2 : 1))) {
        ks = 6; // i309 typo must share first letter: learning/elected/apple-tier noise drops
      }
      if (ks > 0) keyScores.push(ks);
    }
    if (!keyScores.length) continue;
    keyScores.sort((a, b) => b - a);
    // i309 overlapping keys must not triple-count: best key + small bonus
    const score = keyScores[0] + Math.min(8, (keyScores[1] || 0) * 0.3 + (keyScores[2] || 0) * 0.15);
    scored.push({ f, score });
  }
  return scored.sort((a, b) => b.score - a.score);
}
const STRONG307 = 13;
let aiUnavailable314 = false; // i314 session cache: no doomed AI round-trip per question // strong FAQ match answers instantly, no AI call
const FOLLOW307 = ["then", "tarpor", "erpor", "next", "how long", "koto din", "kotodin", "ar ki", "তারপর", "এরপর", "কতদিন", "কত দিন", "फिर", "कितने दिन", "त्यसपछि", "कति दिन", "ani"];
const NEXT307: Record<string, Record<Lang, string>> = {
  "/dashboard/campaigns": { en: "Next: open the campaign, check the dollar rate and brief, then Apply with your real platform link. Track it in My Work.", bn: "এরপর: campaign খুলে dollar rate আর brief দেখো, তারপর আসল platform link দিয়ে Apply করো। My Work-এ অবস্থা দেখো।", hi: "आगे: campaign खोलकर dollar rate और brief देखें, फिर असली platform link से Apply करें। स्थिति My Work में देखें।", ne: "त्यसपछि: campaign खोलेर dollar rate र brief हेर्नुहोस्, त्यसपछि वास्तविक platform link ले Apply गर्नुहोस्। अवस्था My Work मा हेर्नुहोस्।" },
  "/dashboard/applications": { en: "Next: check the status tab in My Work. If Approved, open My Work, post with the logo visible and submit the live link as proof.", bn: "এরপর: My Work-এ status tab দেখো। Approved হলে My Work খুলে logo দেখা যায় এমনভাবে post করে live link proof দাও।", hi: "आगे: My Work में status tab देखें। Approved हो तो My Work खोलकर logo दिखे ऐसे post करें और live link proof दें।", ne: "त्यसपछि: My Work मा status tab हेर्नुहोस्। Approved भए My Work खोलेर logo देखिने गरी post गर्नुहोस् र live link proof दिनुहोस्।" },
  "/dashboard/orders": { en: "Next: keep the post live and public for the agreed window. Counted views are checked, then Payment Overview shows Pending moving to Available after approval.", bn: "এরপর: ঠিক করা সময় post live ও public রাখো। Counted views check হবে, তারপর Payment Overview-এ Pending থেকে approve হয়ে Available হবে।", hi: "आगे: तय समय तक post live व public रखें। Counted views check होंगे, फिर Payment Overview में Pending से approve होकर Available होगा।", ne: "त्यसपछि: तय समयसम्म post live र public राख्नुहोस्। Counted views check हुन्छ, त्यसपछि Payment Overview मा Pending बाट approve भएर Available हुन्छ।" },
  "/dashboard/payment": { en: "Next: when Available is above $0, open Payment Overview, choose your saved bKash, Nagad or Binance destination and request payout there.", bn: "এরপর: Available $0-এর বেশি হলে Payment Methods খুলে saved bKash, Nagad বা Binance destination বেছে payout request করো।", hi: "आगे: Available $0 से ज़्यादा हो तो Payment Methods खोलकर saved bKash, Nagad या Binance destination चुनकर payout request करें।", ne: "त्यसपछि: Available $0 भन्दा बढी भए Payment Methods खोलेर saved bKash, Nagad वा Binance destination छानेर payout request गर्नुहोस्।" },
  "/dashboard/payment?view=methods": { en: "Next: confirm the destination is yours and set as default, then request payout from Payment Overview and watch the payout status there.", bn: "এরপর: destination তোমার কিনা আর default করা আছে কিনা মিলাও, তারপর Payment Methods থেকে payout request করে status দেখো।", hi: "आगे: destination आपका है और default है या नहीं मिलाएँ, फिर Payment Methods से payout request करके status देखें।", ne: "त्यसपछि: destination तपाईंको हो र default छ कि मिलाउनुहोस्, त्यसपछि Payment Methods बाट payout request गरेर status हेर्नुहोस्।" },
  "/dashboard/profile": { en: "Next: finish Profile and My Channels with real public links, then apply to a fitting campaign from Browse Campaigns.", bn: "এরপর: Profile আর My Channels আসল public link দিয়ে শেষ করো, তারপর Browse Campaigns থেকে মানানসই campaign-এ apply করো।", hi: "आगे: Profile और My Channels असली public link से पूरी करें, फिर Browse Campaigns से मेल खाने वाले campaign में apply करें।", ne: "त्यसपछि: Profile र My Channels वास्तविक public link ले पूरा गर्नुहोस्, त्यसपछि Browse Campaigns बाट मिल्ने campaign मा apply गर्नुहोस्।" },
};
function lang307(s: string, fallback: Lang): Lang {
  // Owner decision: chat answers only in English and Bangla (Banglish ok).
  const low = s.toLowerCase();
  if (/[\u0980-\u09FF]/.test(s) || /\b(bangla|bengali)\b/.test(low)) return "bn";
  const banglish309 = (low.match(/\b(ami|amar|tumi|tomar|kivabe|korbo|korte|parbo|chai|hocche|keno|koto|dibo|pabo|nai|ache|hoise|korchi|lagbe|bujhi|dhonnobad|hoisi|vule|gesi|chaiche|ekjon|ekhon|kothay|koi|dilam|disi|gesilo|bhai|diye|valo|ta|ki|na|hobe|korun|bolen|janen)\b/g) || []).length;
  if (/\b(kivabe|korbo|chaiche|dhonnobad|assalamu|kemon acho|taka pai nai)\b/.test(low) || banglish309 >= 2) return "bn"; // i309 Banglish needs real signal, one "taka" in English stays English
  if (/\b(how|what|where|when|why|can|do|does|is|are|my|the|please|help|want|need)\b/.test(low)) return "en"; // i314 clear English answers English even if site lang is bn
  return fallback === "bn" ? "bn" : "en"; // Hindi/Nepali/other -> simple English
}
export function IftopiaChat({ full = false, onClose }: { full?: boolean; onClose?: () => void }) {
  const { t, lang } = useLang(); const { user } = useAuth();
  const chatKey232 = `${CHATS206}-${user?.uid ?? "guest"}`; // i232 next account never sees prior chats
  const L = L206[lang === "bn" ? "bn" : "en"]; // chat UI en/bn only
  const [q, setQ] = useState("");
  const [threads, setThreads] = useState<Thread206[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [typing, setTyping] = useState(false);
  const [status321, setStatus321] = useState(0); // i321 Mino rotating typing status
  useEffect(() => { if (!typing) { setStatus321(0); return; } const iv = setInterval(() => setStatus321((v) => v + 1), 1400); return () => clearInterval(iv); }, [typing]);
  const [copied206, setCopied206] = useState("");
  const [editing206, setEditing206] = useState<string | null>(null); const preEdit397 = useRef(""); // i397 cancel restores draft
  const pathname = usePathname();
  const [reduce180, setReduce180] = useState(false); const [portrait361, setPortrait361] = useState(false);
  const timer206 = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortAiRef = useRef<AbortController | null>(null); // stop cancels the AI request
  const replySeqRef = useRef(0); // stale AI replies never land after Stop / New chat
  const msgsRef206 = useRef<HTMLDivElement | null>(null);
  const nearBottom303 = useRef(true); // don't yank the list while reading history
  const taRef206 = useRef<HTMLTextAreaElement | null>(null);
  const sectionRef311 = useRef<HTMLElement | null>(null);
  const hydrated206 = useRef<string | null>(null); // i232 key that finished loading
  const [loadedKey309, setLoadedKey309] = useState<string | null>(null); // i309 save only threads loaded for this key
  useEffect(() => { setReduce180(window.matchMedia("(prefers-reduced-motion: reduce)").matches); const mq361=window.matchMedia("(max-width:900px) and (orientation:portrait), (pointer:coarse)"); const f361=()=>setPortrait361(mq361.matches); f361(); mq361.addEventListener?.("change",f361); return ()=>mq361.removeEventListener?.("change",f361); }, []); // i361 portrait AI blank: no chat video decode portrait
  const [video216, setVideo216] = useState<string | undefined>(undefined); // i216 lazy clip
  const wantVideo311 = !portrait361 && typeof window!=="undefined" && !window.matchMedia("(pointer:coarse)").matches && !threads.some((th) => th.id === activeId && th.msgs.length > 0); // i311 import only when empty state shows
  useEffect(() => { if (!wantVideo311 || video216) return; let live = true;
    import("@/lib/mascot-video216").then((m) => { if (live) setVideo216(m.IFTO179_VIDEO); }).catch(() => {});
    return () => { live = false; }; }, [wantVideo311, video216]);
  // i206 Muse pattern: conversation history persists on this device,
  // reload resumes the last chat instead of clearing it.
  useEffect(() => {
    hydrated206.current = null;
    try {
      const raw = localStorage.getItem(chatKey232);
      const parsed = raw ? JSON.parse(raw) as Thread206[] : [];
      // i212: corrupt/old saved chats must never crash the page
      // (th.title.toLowerCase on a malformed thread = client error).
      const clean212 = (Array.isArray(parsed) ? parsed : []).filter((th) =>
        th && typeof th.id === "string" && typeof th.title === "string" && Array.isArray(th.msgs))
        .map((th) => ({ ...th, updated: Number(th.updated) || 0,
          msgs: th.msgs.filter((m) => m && typeof m.id === "string" && typeof m.text === "string" && (m.from === "me" || m.from === "mascot"))
          .map((m) => ({ ...m, href: typeof m.href === "string" ? safeInternalHref311(m.href, "") || undefined : undefined,
            attach208: typeof m.attach208 === "string" ? m.attach208.slice(0, 120) : undefined,
            fb208: m.fb208 === "up" || m.fb208 === "down" ? m.fb208 : undefined })).slice(-120) })) // i309 corrupt fields never crash render
        .slice(0, 30);
      setThreads(clean212); setActiveId(clean212.length ? clean212[0].id : null); // i232 account switch clears prior view
    } catch { setThreads([]); setActiveId(null); /* private mode: chat still works, just not saved */ }
    hydrated206.current = chatKey232;
    setLoadedKey309(chatKey232);
  }, [chatKey232]);
  useEffect(() => {
    if (hydrated206.current !== chatKey232 || loadedKey309 !== chatKey232) return; // i309 previous account threads never write into new key
    try { if (user && localStorage.getItem("bhuiyan-chat-sealed238") === user.uid) return; } catch {} // i238 delayed write after sign-out never recreates history
    try { // i309 cap messages per thread so quota failure never silently stops saving
      localStorage.setItem(chatKey232, JSON.stringify(threads.slice(0, 30).map((th) => ({ ...th, msgs: th.msgs.slice(-120) }))));
    } catch { try { localStorage.setItem(chatKey232, JSON.stringify(threads.slice(0, 10).map((th) => ({ ...th, msgs: th.msgs.slice(-40) })))); } catch { /* quota/private */ } }
  }, [threads, chatKey232, loadedKey309, user]);
  const active206 = threads.find((th) => th.id === activeId) || null;
  const msgs = active206 ? active206.msgs : [];
  // i303: scroll the message list inside the box (never the page), after
  // paint — but only when already near the bottom, or for your own message,
  // so reading older messages is never yanked away by an arriving answer.
  useEffect(() => {
    const el = msgsRef206.current; if (!el) return;
    if (!nearBottom303.current && msgs[msgs.length - 1]?.from !== "me") return;
    requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; nearBottom303.current = true; });
  }, [msgs.length, typing, activeId]);
  useEffect(() => { resetTransient309(); try { setQ(sessionStorage.getItem(`draft367-${chatKey232}`) || ""); } catch { setQ(""); } }, [chatKey232]); // i367 draft367 restore per account
  useEffect(() => { try { if (q) sessionStorage.setItem(`draft367-${chatKey232}`, q.slice(0,2000)); else sessionStorage.removeItem(`draft367-${chatKey232}`); } catch {} }, [q, chatKey232]);
  useEffect(() => { // i402 portrait blank watchdog: shell must have real height, else force vh sizing
    if (!full) return; const check402 = () => { const el = sectionRef311.current; if (!el) return; const kbOpen402 = el.classList.contains("kb-open397"); el.classList.toggle("chat402-force", !kbOpen402 && el.getBoundingClientRect().height < 300); }; // overnight-local force toggles OFF too, never clips header in landscape/keyboard
    const t402 = setTimeout(check402, 350); window.addEventListener("resize", check402); window.addEventListener("orientationchange", check402);
    return () => { clearTimeout(t402); window.removeEventListener("resize", check402); window.removeEventListener("orientationchange", check402); };
  }, [full]);
  useEffect(() => { // i311 iOS keyboard: shrink full chat box to visual viewport, restore after
    if (!full || typeof window === "undefined" || !window.visualViewport) return;
    const vv = window.visualViewport; let raf311 = 0;
    // i402 viewport-stability: same baseline detection as pwa.tsx —
    // Android resizes-content shrinks innerHeight with the keyboard,
    // so the old innerHeight-vv.height never fired there and the
    // shell never entered kb-open397 (chips/empty stayed, shell
    // bottom stayed at tabbar offset under the keyboard).
    let baseH402 = vv.height; let baseW402 = window.innerWidth; let kbOpen402 = false;
    const apply311 = () => { cancelAnimationFrame(raf311); raf311 = requestAnimationFrame(() => {
      const el = sectionRef311.current; if (!el) return;
      if (window.innerWidth !== baseW402) { baseW402 = window.innerWidth; baseH402 = vv.height; kbOpen402 = false; }
      const focused402 = document.activeElement instanceof HTMLElement
        && (document.activeElement.tagName === "TEXTAREA" || document.activeElement.tagName === "INPUT");
      if (!kbOpen402 && !focused402) baseH402 = Math.max(baseH402, vv.height);
      const drop402 = Math.max(0, baseH402 - vv.height);
      kbOpen402 = kbOpen402 ? drop402 > 80 : drop402 > 120 && focused402;
      // --kb397 = layout offset only (iOS); Android layout already
      // shrank, bottom:0 is already on the keyboard, no double lift.
      const kb397 = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      el.style.setProperty("--kb397", kbOpen402 ? `${kb397}px` : "0px");
      el.classList.toggle("kb-open397", kbOpen402);
    }); };
    vv.addEventListener("resize", apply311); vv.addEventListener("scroll", apply311); apply311(); // i398 keyboard already open on entry
    return () => { cancelAnimationFrame(raf311); vv.removeEventListener("resize", apply311);
      vv.removeEventListener("scroll", apply311); const el397 = sectionRef311.current; if (el397) { el397.style.removeProperty("--kb397"); el397.classList.remove("kb-open397"); } };
  }, [full]);
  useEffect(() => { // i206 multi-line composer auto-grows like Muse
    const ta = taRef206.current; if (!ta) return;
    ta.style.height = "auto"; ta.style.height = `${Math.min(ta.scrollHeight, 140)}px`;
  }, [q]);
  function patch206(id: string, fn: (th: Thread206) => Thread206) {
    setThreads((all) => all.map((th) => th.id === id ? fn(th) : th).sort((a, b) => b.updated - a.updated));
  }
  function answer206(s: string, prior: Msg206[]): Msg206 {
    const aLang = lang307(s, lang);
    const norm = normalize307(s);
    const scored = scoreFaq307(s);
    const top = scored[0];
    const social309 = (f: QA) => f.keys.some((k) => ["hello", "hi", "thank", "thanks", "bye", "ok", "assalamu alaikum", "good morning", "good night", "please help", "help me please", "sahajjo koro"].includes(k));
    const effTop = top && social309(top.f) && norm.split(" ").length > 4 ? (scored.find((x) => !social309(x.f) && x.score >= 8) || top) : top; // i309 "thank you, how do I apply" answers the question
    if (effTop && effTop.score >= 8) {
      const top = effTop;
      const second = scored.find((x) => x.f !== top.f);
      const multi = /\b(and|ar|ebong|also|plus)\b/.test(norm) || (s.match(/\?/g) || []).length > 1 || norm.includes("এবং") || norm.includes(",");
      if (second && second.score >= 10 && second.score >= top.score * 0.45 && multi && !social309(second.f))
        return { id: `a${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: "mascot", text: [top.f.a[aLang], second.f.a[aLang]].join("\n\n"), href: top.f.href };
      return { id: `a${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: "mascot", text: top.f.a[aLang], href: top.f.href };
    }
    // Short follow-ups continue the previous topic with its next step.
    if (prior.length && (FOLLOW307.some((k) => norm === k || norm.startsWith(k + " ")) || /^(what next|and then|ekhon ki|ekhon ki korbo|then what)\b/.test(norm))) {
      const lastMsg309 = [...prior].reverse().find((m) => m.from === "mascot"); // i309 only the latest answer, never stale thread history
      const lastHref = lastMsg309?.href;
      const next = lastHref ? NEXT307[lastHref] : undefined;
      if (next) return { id: `a${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: "mascot", text: next[aLang], href: lastHref };
      const ctxHit = lastHref ? FAQ.find((f) => f.href === lastHref) : undefined;
      if (ctxHit) return { id: `a${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: "mascot", text: L206[aLang].ctx + ctxHit.a[aLang], href: ctxHit.href };
    }
    if (effTop && effTop.score >= 7) return { id: `a${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: "mascot", text: effTop.f.a[aLang], href: effTop.f.href }; // i309 edit-distance-only (6) never answers alone
    // i356 closest-topic fallback: without an AI key the chat still
    // answers usefully from the nearest built-in topic instead of a
    // dead generic line; truly unknown gets guided topics.
    if (effTop && effTop.score >= 4) return { id: `a${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: "mascot", text: effTop.f.a[aLang], href: effTop.f.href };
    return { id: `a${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: "mascot", text: FALLBACK[aLang], href: "/help" };
  }
  function reply206(threadId: string, s: string, prior: Msg206[]) {
    setTyping(true);
    const seq = ++replySeqRef.current;
    const started = Date.now();
    // i307: strong FAQ match answers instantly offline (no AI call, no
    // quota). Weak/no match still tries the AI route for when a key exists.
    const strong307 = scoreFaq307(s)[0];
    const socialStrong309 = strong307 && strong307.f.keys.some((k) => ["hello", "hi", "thank", "thanks", "bye", "ok", "please help", "help me please"].includes(k)) && normalize307(s).split(" ").length > 4;
    const words314 = normalize307(s).split(" ").length;
    if (strong307 && strong307.score >= STRONG307 && !socialStrong309
        && (words314 <= 6 || strong307.score >= 24)) { // i314 long nuanced question reaches AI when key exists
      timer206.current = setTimeout(() => {
        if (replySeqRef.current !== seq) return;
        patch206(threadId, (th) => ({ ...th, updated: Date.now(), msgs: [...th.msgs, answer206(s, prior)] }));
        setTyping(false);
      }, 450);
      return;
    }
    if (aiUnavailable314) { // answer FAQ immediately, same typing feel
      timer206.current = setTimeout(() => { if (replySeqRef.current !== seq) return;
        patch206(threadId, (th) => ({ ...th, updated: Date.now(), msgs: [...th.msgs, answer206(s, prior)] }));
        setTyping(false); }, 450);
      return;
    }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    abortAiRef.current = ctrl;
    const timeout = ctrl ? setTimeout(() => ctrl.abort(), 25000) : null;
    (async () => {
      let msg: Msg206;
      try {
        // Real AI first (server route holds the key). Any failure —
        // not configured, offline, timeout, upstream error — falls back
        // to the existing keyword-FAQ answer below.
        let idToken309 = "";
        try { const { auth } = await import("@/lib/firebase"); idToken309 = (await auth.currentUser?.getIdToken()) || ""; } catch { /* guest: FAQ fallback */ }
        const res = await fetch("/api/iftopia-ai", {
          method: "POST",
          headers: { "Content-Type": "application/json", ...(idToken309 ? { Authorization: `Bearer ${idToken309}` } : {}) },
          signal: ctrl?.signal,
          body: JSON.stringify({
            message: s.slice(0, 2000),
            lang: lang307(s, lang), // i309 chat answers English/Bangla only
            history: prior.slice(-10).map((m) => ({ from: m.from, text: m.text.slice(0, 1000) })),
          }),
        });
        const data = (await res.json().catch(() => null)) as { ok?: boolean; text?: string } | null;
        if (res.status === 503 || res.status === 401) aiUnavailable314 = true;
        if (!res.ok || !data?.ok || !data.text?.trim()) throw new Error("ai-unavailable");
        // Keep the FAQ's page shortcut button when the question matches one.
        const faq314 = answer206(s, prior);
        msg = { id: `a${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: "mascot", text: data.text.trim(),
          href: (scoreFaq307(s)[0]?.score || 0) >= 8 ? faq314.href : undefined }; // i314 no wrong Help button on AI answers
      } catch {
        msg = answer206(s, prior);
      } finally {
        if (timeout) clearTimeout(timeout);
      }
      // Mino pattern: typing visible at least ~1100ms before the answer.
      const wait = Math.max(0, 1100 - (Date.now() - started));
      timer206.current = setTimeout(() => {
        if (replySeqRef.current !== seq) return; // stopped / new chat meanwhile
        patch206(threadId, (th) => ({ ...th, updated: Date.now(), msgs: [...th.msgs, msg] }));
        setTyping(false);
      }, wait);
    })();
  }
  const asking309 = useRef(false);
  function ask(text: string) {
    const s = text.trim().slice(0, 2000); if (!s || typing || asking309.current) return; // i309 same-tick double submit + hard cap
    asking309.current = true; setTimeout(() => { asking309.current = false; }, 600);
    let threadId = activeId;
    let prior = msgs;
    if (editing206 && active206) { // Muse edit-and-resend: branch from edited message
      const idx = active206.msgs.findIndex((m) => m.id === editing206);
      prior = idx >= 0 ? active206.msgs.slice(0, idx) : msgs;
      patch206(active206.id, (th) => ({ ...th, msgs: prior }));
      setEditing206(null);
    }
    if (!threadId || !threads.some((th) => th.id === threadId)) {
      threadId = `c${Date.now()}`;
      const th: Thread206 = { id: threadId, title: s.slice(0, 42), updated: Date.now(), msgs: [] };
      setThreads((all) => [th, ...all].slice(0, 30)); setActiveId(threadId); prior = [];
    }
    const userMsg: Msg206 = { id: `u${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, from: "me", text: s, attach208: attach208 || undefined }; setAttach208("");
    const tid = threadId;
    setThreads((all) => all.map((th) => th.id === tid
      ? { ...th, title: th.msgs.length ? th.title : s.slice(0, 42), updated: Date.now(), msgs: [...prior, userMsg] } : th)
      .sort((a, b) => b.updated - a.updated));
    setQ("");
    reply206(tid, s, prior);
  }
  function stop206() { replySeqRef.current++; abortAiRef.current?.abort(); if (timer206.current) clearTimeout(timer206.current); setTyping(false); if ("speechSynthesis" in window) window.speechSynthesis.cancel(); setSpeaking207(""); }
  function retry206(msgId: string) { // regenerate: replace this answer, keep the question
    if (!active206 || typing) return;
    const idx = active206.msgs.findIndex((m) => m.id === msgId);
    const qMsg = [...active206.msgs.slice(0, idx)].reverse().find((m) => m.from === "me");
    if (!qMsg) return;
    const prior = active206.msgs.slice(0, idx);
    patch206(active206.id, (th) => ({ ...th, msgs: prior }));
    reply206(active206.id, qMsg.text, prior.slice(0, -1));
  }
  async function copy206(m: Msg206) {
    let ok232 = false;
    try { await navigator.clipboard.writeText(m.text); ok232 = true; }
    catch {
      const ta = document.createElement("textarea"); ta.value = m.text; document.body.appendChild(ta);
      ta.select(); ok232 = document.execCommand("copy"); ta.remove();
    }
    if (!ok232) { setCopied206("fail401"); setTimeout(() => setCopied206(""), 2000); return; } // i401 copy failure visible, never claim Copied
    setCopied206(m.id); setTimeout(() => setCopied206(""), 1600);
  }
  function feedback208(msgId: string, fb: "up" | "down") { if (!active206) return;
    patch206(active206.id, (th) => ({ ...th, msgs: th.msgs.map((x) => x.id === msgId ? { ...x, fb208: x.fb208 === fb ? undefined : fb } : x) })); }
  async function share208() { if (!active206) return;
    const text = active206.msgs.map((x) => `${x.from === "me" ? "Me" : "Iftopia"}: ${x.text}`).join("\n\n");
    try { if (navigator.share) { await navigator.share({ title: active206.title, text }); return; } throw new Error("no-share"); }
    catch { try { await navigator.clipboard.writeText(text); setCopied206("share208"); setTimeout(() => setCopied206(""), 1600); } catch { setCopied206("fail401"); setTimeout(() => setCopied206(""), 2000); } } } // i401 share/copy failure visible
  function resetTransient309() { // i309 voice/attach/edit never leak across threads/accounts
    stop206(); setEditing206(null); setAttach208("");
    try { recRef207.current?.stop(); } catch { /* already stopped */ }
  }
  function newChat206() { resetTransient309(); setActiveId(null); setQ(""); if (window.matchMedia("(pointer:fine)").matches) taRef206.current?.focus(); }
  function delete206(id: string) {
    if (activeId === id) { resetTransient309(); setActiveId(null); }
    setThreads((all) => all.filter((th) => th.id !== id));
  }
  useEffect(() => () => { // i309 unmount: no fetch/timer/speech/recognition outlives the page
    replySeqRef.current++; abortAiRef.current?.abort();
    if (timer206.current) clearTimeout(timer206.current);
    try { recRef207.current?.stop(); } catch { /* noop */ }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  }, []);
  const [listening194, setListening194] = useState(false);
  const [voiceNote207, setVoiceNote207] = useState("");
  const [speaking207, setSpeaking207] = useState("");
  const [search208, setSearch208] = useState("");
  const [renaming208, setRenaming208] = useState<string | null>(null);
  const [attach208, setAttach208] = useState("");
  const file208 = useRef<HTMLInputElement | null>(null);
  const recRef207 = useRef<{ stop: () => void } | null>(null);
  function voice194() { // i207 voice upgrade: toggle stop, final+interim
    // segments accumulated once (no duplication), unsupported/denied
    // browsers get a plain message instead of silent nothing.
    if (listening194) { recRef207.current?.stop(); return; }
    type Rec207 = { lang: string; interimResults: boolean; continuous: boolean;
      onresult: ((e: { resultIndex: number; results: { length: number; [i: number]: { isFinal: boolean; [j: number]: { transcript: string } } } }) => void) | null;
      onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null;
      start: () => void; stop: () => void };
    const w = window as unknown as { SpeechRecognition?: new () => Rec207; webkitSpeechRecognition?: new () => Rec207 };
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) { setVoiceNote207(L.voiceOff); return; }
    const rec = new SR(); recRef207.current = rec;
    const base207 = q ? `${q.trimEnd()} ` : "";
    let final207 = "";
    rec.lang = lang === "bn" ? "bn-BD" : "en-US";
    rec.interimResults = true; rec.continuous = true;
    rec.onresult = (e) => {
      let interim207 = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const seg = e.results[i][0].transcript;
        if (e.results[i].isFinal) final207 += seg; else interim207 += seg;
      }
      setQ((base207 + final207 + interim207).slice(0, 2000)); // i309 voice respects the cap
    };
    rec.onend = () => { setListening194(false); recRef207.current = null; };
    rec.onerror = (e) => { setListening194(false); recRef207.current = null;
      if (e.error !== "aborted" && e.error !== "no-speech") setVoiceNote207(L.voiceErr); };
    setVoiceNote207(""); setListening194(true);
    try { rec.start(); } catch { setListening194(false); setVoiceNote207(L.voiceErr); }
  }
  function listen207(m: Msg206) { // read the answer aloud, tap again to stop
    if (!("speechSynthesis" in window)) return;
    if (speaking207 === m.id) { window.speechSynthesis.cancel(); setSpeaking207(""); return; }
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(m.text);
    u.lang = /[\u0980-\u09FF]/.test(m.text) ? "bn-BD" : "en-US";
    u.onend = () => setSpeaking207(""); u.onerror = () => setSpeaking207("");
    setSpeaking207(m.id); window.speechSynthesis.speak(u);
  }
  useEffect(() => { setSearch208(""); setRenaming208(null); setCopied206(""); }, [chatKey232]); // i311 account switch
  const chips = pathname?.startsWith("/dashboard") ? [t("chipHow56"), t("chip61"), t("chipTrust57"), t("chipRate55")] // i397 4 chips = balanced 2x2
    : pathname?.startsWith("/campaigns") ? [t("chipApply55"), t("chipRate55")]
    : pathname?.startsWith("/creators") ? [t("chipRate55"), t("chipCompare54")]
    : pathname?.startsWith("/pricing") || pathname?.startsWith("/calculator") || pathname?.startsWith("/checkout") ? [t("chipAdvance"), t("chipFee")]
    : [t("chipHow56"), t("chipTrust57"), t("chip61"), t("chipRate55")];
  const last206 = msgs[msgs.length - 1];
  // i393 contextual follow-ups: next questions follow the answer's topic
  const FOLLOW393: Record<string, { en: string[]; bn: string[] }> = {
    "/dashboard/payment": { en: ["How do I add bKash?", "When does Pending become Available?"], bn: ["bKash কীভাবে যোগ করব?", "Pending কখন Available হবে?"] },
    "/dashboard/payment?view=methods": { en: ["How do I request payout?", "Can I change my payout number?"], bn: ["Payout request কীভাবে করব?", "Payout number বদলাতে পারব?"] },
    "/dashboard/campaigns": { en: ["How do I apply?", "What rate per million views?"], bn: ["Apply কীভাবে করব?", "প্রতি মিলিয়ন view-তে rate কত?"] },
    "/dashboard/my-work?view=applications": { en: ["What happens after approval?", "How do I submit proof?"], bn: ["Approve হলে এরপর কী?", "Proof কীভাবে জমা দেব?"] },
    "/dashboard/profile": { en: ["How do I get verified?", "How do I add my channel?"], bn: ["Verified কীভাবে হব?", "Channel কীভাবে যোগ করব?"] },
  };
  const follow206 = last206?.from === "mascot" && !typing
    ? (FOLLOW393[last206.href || ""]?.[lang === "bn" ? "bn" : "en"] || chips.slice(0, 3)) : [];
  return (
    <section ref={sectionRef311} data-testid="chat" data-state={typing ? "loading" : "ready"} className={`mascot-chat mascot51 mascot54 ifto58 ifto59 ifto206${full ? " ifto58-full ifto206-full" : ""}`} aria-label={t("mascotChat")}>
      <header className="ifto64-head ifto303-head"><span className="ifto64-logo ifto180-logo ifto303-avatar"><img src={MASCOT_FINAL178} alt="" width={34} height={34} /></span>
        <span className="ifto303-id"><b>Iftopia AI</b></span>
        {onClose && <button type="button" aria-label={lang === "bn" ? "বন্ধ করো" : "Close"} onClick={onClose}>✕</button>}</header>
      <div className="ifto206-wrap">
        {full && <aside className="ifto206-rail" aria-label={L.history}>
          <button type="button" className="ifto206-new" onClick={newChat206}><LineIcon name="plus206" size={16} />{L.newChat}</button>
          <label className="ifto208-search"><LineIcon name="search" size={14} /><input value={search208} onChange={(e) => setSearch208(e.target.value)} placeholder={L.search208} aria-label={L.search208} /></label>
          <div className="ifto206-threads">
            {threads.filter((th) => !search208.trim() || th.title.toLowerCase().includes(search208.trim().toLowerCase()) || th.msgs.some((x) => x.text.toLowerCase().includes(search208.trim().toLowerCase()))).map((th) => <div key={th.id} className={`ifto206-thread${th.id === activeId ? " on" : ""}`}>
              {renaming208 === th.id
                ? <input className="ifto208-rename" defaultValue={th.title} autoFocus aria-label={L.rename208}
                    onBlur={(e) => { const v = e.target.value.trim(); if (v) patch206(th.id, (x) => ({ ...x, title: v.slice(0, 60) })); setRenaming208(null); }}
                    onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); if (e.key === "Escape") setRenaming208(null); }} />
                : <button type="button" className="ifto206-thread-main" onClick={() => { resetTransient309(); nearBottom303.current = true; setActiveId(th.id); }} aria-current={th.id === activeId ? "true" : undefined}>{th.title || L.untitled}</button>}
              <button type="button" className="ifto206-thread-del" aria-label={L.rename208} title={L.rename208} onClick={() => setRenaming208(th.id)}><LineIcon name="edit206" size={13} /></button>
              <button type="button" className="ifto206-thread-del" aria-label={L.del} title={L.del} onClick={() => delete206(th.id)}><LineIcon name="trash" size={14} /></button>
            </div>)}
          </div>
          {active206 && active206.msgs.length > 0 && <button type="button" className="ifto208-share" onClick={share208}><LineIcon name="share" size={14} />{copied206 === "share208" ? L.copied : copied206 === "fail401" ? "Copy failed" : L.share208}</button>}
        </aside>}
        <div className="ifto206-main">
          {msgs.length === 0 && <div className="ifto59-empty">
            <span className="ifto59-stage ifto180-stage">{(reduce180||portrait361) ? <img src={IFTO179_POSTER} alt="" width={140} height={140} /> : <MascotVideo300 src={video216} poster={IFTO179_POSTER} width={140} height={140} />}</span>
            <p className="ifto321-greet">{t("hello58")}</p>
          </div>}
          <div className="mascot-msgs" role="log" aria-live="polite" ref={msgsRef206} onScroll={(e) => { const el = e.currentTarget; nearBottom303.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }}>
            {msgs.map((m) => m.from === "me"
              ? <div key={m.id} className="ifto206-row me"><div className="mascot-msg me">{m.text}{m.attach208 && <small className="ifto208-attachchip">{m.attach208}</small>}</div>
                  <span className="ifto206-actions"><button type="button" aria-label={L.edit} title={L.edit} onClick={() => { preEdit397.current = q; setEditing206(m.id); setQ(m.text); taRef206.current?.focus(); }}><LineIcon name="edit206" size={14} /></button></span></div>
              : <div key={m.id} className="ifto206-row"><img className="ifto206-avatar" src={MASCOT_FINAL178} alt="" width={26} height={26} />
                  <div className="ifto206-answer"><div className="mascot-msg ifto311-reply ifto314-reply">{m.text.trim()}
                    {m.href && <Link className="ifto206-action" href={safeInternalHref311(m.href)}>{(ACTION206[m.href] || {})[lang] || L.open} →</Link>}</div>
                    <span className="ifto206-actions">
                      <button type="button" aria-label={copied206 === m.id ? L.copied : L.copy} title={copied206 === m.id ? L.copied : L.copy} onClick={() => copy206(m)}><LineIcon name={copied206 === m.id ? "check" : "copy206"} size={14} /></button>
                      <button type="button" aria-label={L.retry} title={L.retry} onClick={() => retry206(m.id)}><LineIcon name="refresh206" size={14} /></button>
                      <button type="button" aria-label={speaking207 === m.id ? L.listenStop : L.listen} title={speaking207 === m.id ? L.listenStop : L.listen} aria-pressed={speaking207 === m.id} onClick={() => listen207(m)}><LineIcon name={speaking207 === m.id ? "stop207" : "speaker207"} size={14} /></button>
                      <button type="button" className={m.fb208 === "up" ? "on208" : ""} aria-label={L.good208} title={L.good208} aria-pressed={m.fb208 === "up"} onClick={() => feedback208(m.id, "up")}><LineIcon name="thumb208" size={14} /></button>
                      <button type="button" className={m.fb208 === "down" ? "on208" : ""} aria-label={L.bad208} title={L.bad208} aria-pressed={m.fb208 === "down"} onClick={() => feedback208(m.id, "down")}><LineIcon name="thumbDown208" size={14} /></button>
                    </span></div></div>)}
            {typing && <div className="ifto321-typing" role="status" aria-label={lang === "bn" ? "Iftopia উত্তর টাইপ করতেছে" : "Iftopia is typing"}>{(reduce180||portrait361) ? <img src={IFTO179_POSTER} alt="" width={110} height={110} /> : <MascotVideo300 src={video216} poster={IFTO179_POSTER} width={110} height={110} />}<span>{(lang === "bn" ? ["ভাবতেছি…", "তোমার campaign দেখতেছি…", "উত্তর সাজাইতেছি…"] : ["Thinking…", "Checking your campaigns…", "Writing your answer…"])[status321 % 3]}</span><span className="ifto194-dots" aria-hidden><i /><i /><i /></span></div>}
          </div>
          {msgs.length === 0 && <div className="mascot-chips ifto59-suggest ifto321-chips">
            {chips.slice(0, 4).map((c) => <button key={c} type="button" onClick={() => ask(c)}>{c}</button>)}
          </div>}
          {follow206.length > 0 && <div className="mascot-chips ifto206-follow">
            {follow206.map((c) => <button key={c} type="button" onClick={() => ask(c)}>{c}</button>)}
          </div>}
          {editing206 && <p className="ifto207-voicenote" role="status">{lang === "bn" ? "Message edit করতেছো — পাঠালে এইখান থেকে নতুন করে শুরু হবে।" : "Editing message — sending restarts the chat from here."} <button type="button" style={{minHeight:44,fontWeight:800}} onClick={() => { setEditing206(null); setQ(preEdit397.current); }}>{lang === "bn" ? "বাতিল" : "Cancel"}</button></p>}
          {attach208 && <p className="ifto208-attachnote">{attach208} — {L.attached208} <button type="button" aria-label={L.del} onClick={() => setAttach208("")}>✕</button></p>}
          {(listening194 || voiceNote207) && <p className="ifto207-voicenote" role="status">{listening194 ? L.voiceOn : voiceNote207}</p>}
          <form className="ifto58-composer ifto199-composer ifto206-composer ifto207-composer" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
            <textarea ref={taRef206} value={q} rows={1} maxLength={2000} enterKeyHint="send"
              onFocus={() => { const el = msgsRef206.current; if (el && nearBottom303.current)
                requestAnimationFrame(() => { el.scrollTop = el.scrollHeight; }); }} // i311 focus keeps bottom in view
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(q); } }} // i309 Bangla IME composition Enter never sends half-typed text
              placeholder={t("ask58")} aria-label={t("ask58")} />
            {q.length > 1600 && <small className="ifto206-count">{q.length}/2000</small>}
            <input ref={file208} type="file" accept="image/*,.pdf" hidden aria-label={L.attach208}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) setAttach208(f.name); e.target.value = ""; }} />
            <button type="button" className="ifto208-clip" aria-label={L.attach208} title={L.attach208} onClick={() => file208.current?.click()}><LineIcon name="clip208" size={18} /></button>
            <button type="button" className={`ifto194-mic${listening194 ? " on" : ""}`} aria-label={lang === "bn" ? "ভয়েসে বলো" : "Voice input"} aria-pressed={listening194} onClick={voice194}><LineIcon name="mic" size={20} /></button>
            {typing
              ? <button type="button" className="ifto194-send-on ifto206-stop" aria-label={L.stop} title={L.stop} onClick={stop206}><LineIcon name="stop207" size={15} /></button>
              : <button type="submit" className={q.trim() ? "ifto194-send-on" : "ifto194-send-off"} aria-label={t("mascotSend")} disabled={!q.trim()}><LineIcon name="send207" size={18} /></button>}
          </form>
        </div>
      </div>
    </section>
  );
}
export function MascotCoach() { return null; } // i372 owner: floating AI popup removed everywhere (no hooks, never mounts)
/** Coach hint (Mino system): personality at help moments only, never dense grids. */
export function MascotHint({ textKey }: { textKey: string }) {
  const { t } = useLang();
  return <div className="mascot-hint"><img src={MASCOT_FINAL178} alt="" width={72} height={76} loading="lazy" /><p>{t(textKey)}</p></div>;
}
