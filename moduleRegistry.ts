import {
  Briefcase,
  Code2,
  MessageCircle,
  Palette,
  Share2,
} from 'lucide-react';
import type { LocalizedText } from '../i18n/LanguageContext';

export type PlatformGroup = 'create' | 'grow' | 'earn';
export type PlanTier = 'free' | 'pro' | 'business';
export type ModuleStatus = 'live' | 'coming_next';

export type RudraModuleId =
  | 'web-app-builder'
  | 'poster-logo-maker'
  | 'social-media-creator'
  | 'business-launcher'
  | 'whatsapp-marketing';

export type RudraModuleDef = {
  id: RudraModuleId;
  order: number;
  group: PlatformGroup;
  status: ModuleStatus;
  requiredTier: PlanTier;
  icon: typeof Code2;
  name: LocalizedText;
  shortName: LocalizedText;
  description: LocalizedText;
  plannedHighlights: LocalizedText[];
  creditRule: LocalizedText;
  safetyNote: LocalizedText;
};

export const PLATFORM_GROUPS: Array<{
  id: PlatformGroup;
  label: LocalizedText;
  subtitle: LocalizedText;
}> = [
  {
    id: 'create',
    label: { hi: 'Create', en: 'Create' },
    subtitle: {
      hi: 'वेबसाइट, ऐप, कोड, पोस्टर और लोगो बनाएँ',
      en: 'Build websites, apps, code, posters & logos',
    },
  },
  {
    id: 'grow',
    label: { hi: 'Grow', en: 'Grow' },
    subtitle: {
      hi: 'सोशल मीडिया कंटेंट और WhatsApp मार्केटिंग से पहुँच बढ़ाएँ',
      en: 'Grow reach with social content & WhatsApp messaging',
    },
  },
  {
    id: 'earn',
    label: { hi: 'Earn', en: 'Earn' },
    subtitle: {
      hi: 'बिज़नेस लॉन्च किट और क्लाइंट-रेडी प्रोजेक्ट तैयार करें',
      en: 'Launch businesses and client-ready digital assets',
    },
  },
];

export const RUDRA_MODULES: RudraModuleDef[] = [
  {
    id: 'web-app-builder',
    order: 1,
    group: 'create',
    status: 'live',
    requiredTier: 'free',
    icon: Code2,
    name: {
      hi: 'AI Website & App Builder',
      en: 'AI Website & App Builder',
    },
    shortName: {
      hi: 'Web & App Builder',
      en: 'Web & App Builder',
    },
    description: {
      hi: 'मौजूदा सभी RUDRA AI DEVELOPER टूल्स — Website/App Builder, Code Generator, Bug Fixer, Voice Command, Auto Dev, Code Editor, Terminal और Live Preview।',
      en: 'All existing RUDRA AI DEVELOPER tools — Website/App Builder, Code Generator, Bug Fixer, Voice Command, Auto Dev, Code Editor, Terminal & Live Preview.',
    },
    plannedHighlights: [
      {
        hi: 'रेस्पॉन्सिव वेबसाइट व वेब ऐप बिल्डर (ZIP/HTML डाउनलोड सहित)',
        en: 'Responsive website & web app builder with ZIP/HTML export',
      },
      {
        hi: 'AI Auto Developer, AI Code Editor और Developer Terminal',
        en: 'AI Auto Developer, AI Code Editor & Developer Terminal',
      },
      {
        hi: 'हिंदी Voice Command और सुरक्षित Cloud Firestore सिंक',
        en: 'Hindi Voice Commands & UID-isolated Cloud Firestore sync',
      },
    ],
    creditRule: {
      hi: 'अभी मौजूदा सर्वर-साइड सुरक्षा और दैनिक रेट लिमिट लागू है (Phase 2 में AI Credit Ledger से जुड़ेगा)।',
      en: 'Currently protected by server-side rate limiting (connects to AI Credit Ledger in Phase 2).',
    },
    safetyNote: {
      hi: 'सभी प्रोजेक्ट केवल आपके Firebase UID में सुरक्षित रहते हैं।',
      en: 'All projects remain strictly isolated to your Firebase UID.',
    },
  },
  {
    id: 'poster-logo-maker',
    order: 2,
    group: 'create',
    status: 'live',
    requiredTier: 'free',
    icon: Palette,
    name: {
      hi: 'AI Poster & Logo Maker',
      en: 'AI Poster & Logo Maker',
    },
    shortName: {
      hi: 'Poster & Logo',
      en: 'Poster & Logo',
    },
    description: {
      hi: 'Business Logo, Social/Instagram Poster, YouTube Thumbnail, Promo व Festival पोस्टर — Gemini AI कॉपी/SVG, इमेज अपलोड, PNG/SVG डाउनलोड और Cloud Save के साथ।',
      en: 'Business Logo, Social/Instagram Poster, YouTube Thumbnail, Promo & Festival posters with Gemini AI copy/SVG, image upload, PNG/SVG export & Cloud Save.',
    },
    plannedHighlights: [
      {
        hi: 'बिज़नेस नाम और रंग थीम के साथ ओरिजिनल वेक्टर SVG लोगो व PNG/SVG डाउनलोड',
        en: 'Original vector SVG logo concepts with PNG/SVG download',
      },
      {
        hi: '6 फ़ॉर्मैट: Logo, Social, Instagram, YouTube Thumbnail, Promo और Festival',
        en: '6 formats: Logo, Social, Instagram, YouTube Thumbnail, Promo & Festival',
      },
      {
        hi: 'अपनी फोटो अपलोड करें, हिंदी/English टेक्स्ट एडिट करें और My Projects में सेव करें',
        en: 'Upload photos, edit Hindi/English text & save to My Projects',
      },
    ],
    creditRule: {
      hi: 'Free टियर में प्रतिदिन 15 डिज़ाइन जनरेशन की सर्वर-साइड सीमा लागू है (असफल कॉल पर लिमिट वापस)।',
      en: 'Free tier includes 15 server-enforced design generations/day (auto-refund on errors).',
    },
    safetyNote: {
      hi: 'रास्टर AI फोटो जनरेशन (Paid मॉडल) अभी चालू नहीं है — SVG सुरक्षा जाँच सर्वर और क्लाइंट दोनों पर लागू है।',
      en: 'Paid raster AI photo generation is not enabled yet — SVG sanitization runs on both server and client.',
    },
  },
  {
    id: 'social-media-creator',
    order: 3,
    group: 'grow',
    status: 'live',
    requiredTier: 'free',
    icon: Share2,
    name: {
      hi: 'Social Media Content Creator',
      en: 'Social Media Content Creator',
    },
    shortName: {
      hi: 'Social Creator',
      en: 'Social Creator',
    },
    description: {
      hi: 'Instagram Reels, YouTube Shorts/Long स्क्रिप्ट, Facebook पोस्ट, कैप्शन, Viral Hooks, Hashtags, WhatsApp Messages और Product Promo — हिंदी, English व Hinglish में।',
      en: 'Instagram Reels, YouTube Shorts/Long scripts, Facebook posts, captions, viral hooks, hashtags, WhatsApp messages & product promos in Hindi, English & Hinglish.',
    },
    plannedHighlights: [
      {
        hi: '10 टूल्स: Reels/Shorts/YouTube Long सीन-बाय-सीन स्क्रिप्ट, Voiceover, CTA, Hooks और Hashtags',
        en: '10 tools: Reels/Shorts/YouTube Long scene-by-scene scripts, voiceover, CTA, hooks & hashtags',
      },
      {
        hi: 'WhatsApp Business प्रमोशनल मैसेज (सुरक्षित wa.me शेयर) व Product Promo कॉपी',
        en: 'WhatsApp Business promo messages (safe wa.me share) & product promo copy',
      },
      {
        hi: 'हिंदी, Hinglish और English सपोर्ट — Copy, .TXT/.MD डाउनलोड व My Projects Cloud Save',
        en: 'Hindi, Hinglish & English support with copy, .TXT/.MD download & My Projects Cloud Save',
      },
    ],
    creditRule: {
      hi: 'Free टियर में प्रतिदिन 20 कंटेंट जनरेशन की सर्वर-साइड सीमा लागू है (असफल कॉल पर लिमिट वापस)।',
      en: 'Free tier includes 20 server-enforced content generations/day (auto-refund on errors).',
    },
    safetyNote: {
      hi: 'कोई नकली वायरल या कमाई दावा नहीं — सभी ड्राफ्ट केवल आपके निजी Cloud स्टोरेज में सुरक्षित रहते हैं।',
      en: 'No fake viral or revenue guarantees — drafts stay private in your UID-isolated cloud storage.',
    },
  },
  {
    id: 'business-launcher',
    order: 4,
    group: 'earn',
    status: 'live',
    requiredTier: 'free',
    icon: Briefcase,
    name: {
      hi: 'AI Business Launcher',
      en: 'AI Business Launcher',
    },
    shortName: {
      hi: 'Business Launcher',
      en: 'Business Launcher',
    },
    description: {
      hi: 'Smart Business Setup Starter Kit और 12 AI टूल्स — नाम, टैगलाइन, प्लान, टारगेट ग्राहक, प्राइसिंग, स्क्रिप्ट, मार्केटिंग, WhatsApp मैसेज और 30-दिन का रोडमैप।',
      en: 'Smart Business Setup Starter Kit & 12 AI tools — name, tagline, plan, customers, pricing, scripts, marketing, WhatsApp copy & 30-day roadmap.',
    },
    plannedHighlights: [
      {
        hi: 'Smart Business Setup: सिर्फ 4 जानकारी से 7-पार्ट Business Starter Kit तैयार करें',
        en: 'Smart Business Setup: generate a 7-part Business Starter Kit from 4 quick inputs',
      },
      {
        hi: '12 AI टूल्स और तैयार लैंडिंग पेज ब्रीफ सीधे AI Studio (Website Builder) में भेजने की सुविधा',
        en: '12 AI tools plus direct landing page brief handoff into AI Studio (Website Builder)',
      },
      {
        hi: 'हिंदी, Hinglish और English — Copy, .TXT/.MD डाउनलोड, Share, wa.me और My Projects Cloud Save',
        en: 'Hindi, Hinglish & English with copy, .TXT/.MD download, share, wa.me & My Projects Cloud Save',
      },
    ],
    creditRule: {
      hi: 'Free टियर में प्रतिदिन 12 बिज़नेस प्लान/किट जनरेशन की सर्वर-साइड सीमा लागू है (असफल कॉल पर लिमिट वापस)।',
      en: 'Free tier includes 12 server-enforced business plans/kits per day (auto-refund on errors).',
    },
    safetyNote: {
      hi: 'कोई नकली कमाई या गारंटी दावा नहीं — निवेश व कानूनी निर्णयों से पहले वास्तविक लागत स्वयं जाँचें।',
      en: 'No fake revenue claims — verify actual costs, market data, and legal rules before investing.',
    },
  },
  {
    id: 'whatsapp-marketing',
    order: 5,
    group: 'grow',
    status: 'live',
    requiredTier: 'free',
    icon: MessageCircle,
    name: {
      hi: 'WhatsApp Marketing Assistant',
      en: 'WhatsApp Marketing Assistant',
    },
    shortName: {
      hi: 'WhatsApp Asst.',
      en: 'WhatsApp Asst.',
    },
    description: {
      hi: '12 AI टूल्स और Smart Message Studio — प्रमोशनल मैसेज, फ़ॉलो-अप, ग्राहक जवाब, कैटलॉग, ऑफ़र, Status कैप्शन और सुरक्षित सिंगल-चैट wa.me शेयरिंग।',
      en: '12 AI tools & Smart Message Studio — promos, follow-ups, customer replies, catalogs, offers, Status lines & safe single-chat wa.me sharing.',
    },
    plannedHighlights: [
      {
        hi: '12 AI टूल्स: Promo, Follow-up, Reply, Invitation, Catalog, Offer, Welcome, Thank You, Status, Lead, Reminder व Bio',
        en: '12 AI tools: Promo, Follow-up, Reply, Invitation, Catalog, Offer, Welcome, Thank You, Status, Lead, Reminder & Bio',
      },
      {
        hi: 'हिंदी, Hinglish और English — 6 तैयार सुरक्षित टेम्पलेट्स, Copy, .TXT/.MD डाउनलोड और My Projects Cloud Save',
        en: 'Hindi, Hinglish & English — 6 ethical quick templates, Copy, .TXT/.MD download & My Projects Cloud Save',
      },
      {
        hi: 'जिम्मेदार मार्केटिंग: केवल opt-in ग्राहक, कोई बल्क स्पैम बॉट नहीं, सुरक्षित सिंगल wa.me शेयर लिंक',
        en: 'Responsible marketing: opt-in customers only, no bulk spam bots, safe single-recipient wa.me links',
      },
    ],
    creditRule: {
      hi: 'Free टियर में प्रतिदिन 20 WhatsApp मैसेज जनरेशन की सर्वर-साइड सीमा लागू है (असफल कॉल पर लिमिट वापस)।',
      en: 'Free tier includes 20 server-enforced WhatsApp message generations per day (auto-refund on errors).',
    },
    safetyNote: {
      hi: 'कोई अनधिकृत बल्क मैसेजिंग बॉट या नकली कमाई दावा नहीं — केवल सहमति वाले ग्राहकों के लिए सुरक्षित कॉपी।',
      en: 'No unauthorized bulk messaging bots or fake earnings claims — strictly policy-safe opt-in copy.',
    },
  },
];

export type PlanSpec = {
  id: PlanTier;
  name: LocalizedText;
  statusLabel: LocalizedText;
  tagline: LocalizedText;
  isDefaultActive: boolean;
  features: Array<{
    area: LocalizedText;
    value: LocalizedText;
  }>;
};

// Read-only architectural plan overview — NO prices, NO checkout, NO billing active.
export const PLAN_TIERS: PlanSpec[] = [
  {
    id: 'free',
    name: { hi: 'Free', en: 'Free' },
    statusLabel: { hi: 'वर्तमान डिफ़ॉल्ट प्लान', en: 'Current Default Plan' },
    tagline: {
      hi: 'शुरुआती क्रिएटर्स और डेवलपर्स के लिए सुरक्षित मानक उपयोग।',
      en: 'Safe standard access for builders starting out.',
    },
    isDefaultActive: true,
    features: [
      {
        area: { hi: 'AI Website & App Builder', en: 'AI Website & App Builder' },
        value: { hi: 'शामिल (दैनिक मानक सीमा)', en: 'Included (standard daily limit)' },
      },
      {
        area: { hi: 'AI Poster & Logo Maker', en: 'AI Poster & Logo Maker' },
        value: { hi: 'सीमित ट्रायल क्रेडिट (लाइव होने पर)', en: 'Limited trial credits (on launch)' },
      },
      {
        area: { hi: 'Social Media & WhatsApp', en: 'Social Media & WhatsApp' },
        value: { hi: 'बेसिक कॉपी व शेयर (लाइव होने पर)', en: 'Basic copy & share (on launch)' },
      },
      {
        area: { hi: 'AI Business Launcher', en: 'AI Business Launcher' },
        value: { hi: 'बेसिक लॉन्च चेकलिस्ट (लाइव होने पर)', en: 'Basic checklist (on launch)' },
      },
      {
        area: { hi: 'My Projects & Cloud Sync', en: 'My Projects & Cloud Sync' },
        value: { hi: 'UID-सुरक्षित प्रोजेक्ट/ड्राफ्ट सिंक', en: 'UID-isolated project/draft sync' },
      },
      {
        area: { hi: 'AI Credit Tracking', en: 'AI Credit Tracking' },
        value: { hi: 'मानक आवर्ती क्रेडिट पूल (Phase 2)', en: 'Standard recurring pool (Phase 2)' },
      },
    ],
  },
  {
    id: 'pro',
    name: { hi: 'Pro', en: 'Pro' },
    statusLabel: { hi: 'योजना चरण (निष्क्रिय)', en: 'Planned (Inactive)' },
    tagline: {
      hi: 'फ्रीलांसर्स, क्रिएटर्स और नियमित प्रोजेक्ट बिल्ड करने वालों के लिए।',
      en: 'Designed for freelancers, creators & frequent builders.',
    },
    isDefaultActive: false,
    features: [
      {
        area: { hi: 'AI Website & App Builder', en: 'AI Website & App Builder' },
        value: { hi: 'उच्च मासिक जनरेशन लिमिट', en: 'Higher monthly generation limit' },
      },
      {
        area: { hi: 'AI Poster & Logo Maker', en: 'AI Poster & Logo Maker' },
        value: { hi: 'विस्तारित पोस्टर व लोगो क्रेडिट्स', en: 'Expanded poster & logo credits' },
      },
      {
        area: { hi: 'Social Media & WhatsApp', en: 'Social Media & WhatsApp' },
        value: { hi: 'विस्तारित टेम्पलेट्स व कैलेंडर ड्राफ्ट', en: 'Expanded templates & calendar drafts' },
      },
      {
        area: { hi: 'AI Business Launcher', en: 'AI Business Launcher' },
        value: { hi: 'संपूर्ण लॉन्च किट और पिच ड्राफ्ट्स', en: 'Full launch kit & pitch drafts' },
      },
      {
        area: { hi: 'My Projects & Cloud Sync', en: 'My Projects & Cloud Sync' },
        value: { hi: 'विस्तारित एसेट व ड्राफ्ट स्टोरेज', en: 'Expanded asset & draft storage' },
      },
      {
        area: { hi: 'AI Credit Tracking', en: 'AI Credit Tracking' },
        value: { hi: 'बड़ा मासिक क्रेडिट पूल (अनुमति के बाद)', en: 'Larger monthly pool (after approval)' },
      },
    ],
  },
  {
    id: 'business',
    name: { hi: 'Business', en: 'Business' },
    statusLabel: { hi: 'योजना चरण (निष्क्रिय)', en: 'Planned (Inactive)' },
    tagline: {
      hi: 'बढ़ते व्यवसायों, एजेंसियों और मल्टी-ब्रांड प्रोजेक्ट्स के लिए।',
      en: 'Designed for growing businesses, agencies & multi-brand work.',
    },
    isDefaultActive: false,
    features: [
      {
        area: { hi: 'AI Website & App Builder', en: 'AI Website & App Builder' },
        value: { hi: 'एजेंसी/बिज़नेस स्केल उपयोग सीमा', en: 'Agency/business scale usage limits' },
      },
      {
        area: { hi: 'AI Poster & Logo Maker', en: 'AI Poster & Logo Maker' },
        value: { hi: 'ब्रांड किट व उच्चतम क्रेडिट पूल', en: 'Brand kit & highest credit pool' },
      },
      {
        area: { hi: 'Social Media & WhatsApp', en: 'Social Media & WhatsApp' },
        value: { hi: 'मल्टी-ब्रांड कैंपेन व कॉपी लाइब्रेरी', en: 'Multi-brand campaigns & copy library' },
      },
      {
        area: { hi: 'AI Business Launcher', en: 'AI Business Launcher' },
        value: { hi: 'मल्टी-प्रोजेक्ट लॉन्च वर्कस्पेस', en: 'Multi-project launch workspace' },
      },
      {
        area: { hi: 'My Projects & Cloud Sync', en: 'My Projects & Cloud Sync' },
        value: { hi: 'प्राथमिकता स्टोरेज और आर्काइव', en: 'Priority storage & archive' },
      },
      {
        area: { hi: 'AI Credit Tracking', en: 'AI Credit Tracking' },
        value: { hi: 'उच्चतम मासिक क्रेडिट पूल (अनुमति के बाद)', en: 'Highest monthly pool (after approval)' },
      },
    ],
  },
];
