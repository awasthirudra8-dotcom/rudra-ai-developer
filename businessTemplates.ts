import {
  BadgeIndianRupee,
  BarChart3,
  Briefcase,
  FileText,
  Globe,
  Lightbulb,
  Megaphone,
  MessageSquareText,
  Package,
  Sparkles,
  Tag,
  TrendingUp,
  Users,
} from 'lucide-react';
import type { LocalizedText } from '../i18n/LanguageContext';

export type BusinessToolId =
  | 'starter-kit'
  | 'business-idea'
  | 'business-name'
  | 'brand-tagline'
  | 'business-plan'
  | 'target-audience'
  | 'product-service-ideas'
  | 'marketing-strategy'
  | 'offer-pricing'
  | 'customer-script'
  | 'landing-page-content'
  | 'growth-planner'
  | 'competitor-analysis';

export type BusinessLanguage = 'hi' | 'hinglish' | 'en';
export type BusinessLevel = 'beginner' | 'advanced';

export type BusinessTypeId =
  | 'online'
  | 'offline-local'
  | 'hybrid'
  | 'service-agency'
  | 'product-ecommerce'
  | 'digital-product';

export type BusinessCategoryId =
  | 'retail-shop'
  | 'food-bakery'
  | 'education-coaching'
  | 'digital-agency'
  | 'fashion-beauty'
  | 'health-fitness'
  | 'tech-saas'
  | 'freelancing'
  | 'home-business'
  | 'local-services';

export type BusinessBudgetId =
  | 'under-10k'
  | '10k-50k'
  | '50k-2l'
  | '2l-10l'
  | 'above-10l';

export type BusinessToolSpec = {
  id: Exclude<BusinessToolId, 'starter-kit'>;
  order: number;
  icon: typeof Lightbulb;
  label: LocalizedText;
  shortLabel: LocalizedText;
  description: LocalizedText;
  sampleIdea: Record<BusinessLanguage, string>;
};

export const BUSINESS_TOOLS: BusinessToolSpec[] = [
  {
    id: 'business-idea',
    order: 1,
    icon: Lightbulb,
    label: { hi: 'AI Business Idea Generator', en: 'AI Business Idea Generator' },
    shortLabel: { hi: 'Business Ideas', en: 'Business Ideas' },
    description: {
      hi: 'बजट, शहर और कौशल के अनुसार व्यावहारिक बिज़नेस आइडिया पाएँ।',
      en: 'Practical business ideas tailored to your budget, city & skills.',
    },
    sampleIdea: {
      hi: 'टियर-2 शहर में मोबाइल से शुरू होने वाला कम बजट बिज़नेस',
      hinglish: 'Tier-2 city mein mobile se start hone wala low-budget business',
      en: 'Low-budget mobile-first business idea for a Tier-2 city',
    },
  },
  {
    id: 'business-name',
    order: 2,
    icon: Briefcase,
    label: { hi: 'Business Name Generator', en: 'Business Name Generator' },
    shortLabel: { hi: 'Business Name', en: 'Business Name' },
    description: {
      hi: 'यादगार और भरोसेमंद बिज़नेस नामों के रचनात्मक विकल्प।',
      en: 'Memorable, trustworthy business name suggestions.',
    },
    sampleIdea: {
      hi: 'ताज़े होममेड टिफिन और हेल्दी लंच डिलीवरी सर्विस',
      hinglish: 'Fresh homemade tiffin aur healthy lunch delivery service',
      en: 'Fresh homemade tiffin and healthy lunch delivery service',
    },
  },
  {
    id: 'brand-tagline',
    order: 3,
    icon: Tag,
    label: { hi: 'Brand Name & Tagline Generator', en: 'Brand Name & Tagline Generator' },
    shortLabel: { hi: 'Brand & Tagline', en: 'Brand & Tagline' },
    description: {
      hi: 'प्रीमियम ब्रांड नाम और आकर्षक टैगलाइन एक साथ तैयार करें।',
      en: 'Craft cohesive brand names paired with punchy taglines.',
    },
    sampleIdea: {
      hi: 'युवाओं के लिए ऑर्गेनिक स्किनकेयर और हर्बल प्रोडक्ट ब्रांड',
      hinglish: 'Youth ke liye organic skincare aur herbal product brand',
      en: 'Organic skincare and herbal wellness brand for young adults',
    },
  },
  {
    id: 'business-plan',
    order: 4,
    icon: FileText,
    label: { hi: 'Complete Business Plan Creator', en: 'Complete Business Plan Creator' },
    shortLabel: { hi: 'Business Plan', en: 'Business Plan' },
    description: {
      hi: 'मॉडल, खर्च संरचना, ऑपरेशन, ग्राहक और ग्रोथ रोडमैप।',
      en: 'Business model, cost plan, operations, customers & roadmap.',
    },
    sampleIdea: {
      hi: 'लोकल दुकानों के लिए वेबसाइट और सोशल मीडिया सर्विस एजेंसी',
      hinglish: 'Local shops ke liye website aur social media service agency',
      en: 'Website & social media agency for local businesses',
    },
  },
  {
    id: 'target-audience',
    order: 5,
    icon: Users,
    label: { hi: 'Target Audience Finder', en: 'Target Audience Finder' },
    shortLabel: { hi: 'Audience Finder', en: 'Audience Finder' },
    description: {
      hi: 'सही ग्राहक वर्ग, उनकी ज़रूरतें और पहुँचने के चैनल खोजें।',
      en: 'Identify key customer segments, pain points & best channels.',
    },
    sampleIdea: {
      hi: 'ऑनलाइन स्पोकन इंग्लिश और इंटरव्यू तैयारी कोचिंग',
      hinglish: 'Online spoken English aur interview preparation coaching',
      en: 'Online spoken English and interview prep coaching',
    },
  },
  {
    id: 'product-service-ideas',
    order: 6,
    icon: Package,
    label: { hi: 'Product & Service Ideas', en: 'Product & Service Ideas' },
    shortLabel: { hi: 'Products/Services', en: 'Products/Services' },
    description: {
      hi: 'बेचने के लिए नए प्रोडक्ट, पैकेज और ऐड-ऑन सर्विस आइडिया।',
      en: 'New products, service tiers & add-on bundle ideas.',
    },
    sampleIdea: {
      hi: 'होम बेकरी और फेस्टिव गिफ्ट हैम्पर बिज़नेस',
      hinglish: 'Home bakery aur festive gift hamper business',
      en: 'Home bakery and festive gift hamper business',
    },
  },
  {
    id: 'marketing-strategy',
    order: 7,
    icon: Megaphone,
    label: { hi: 'Marketing Strategy Generator', en: 'Marketing Strategy Generator' },
    shortLabel: { hi: 'Marketing Plan', en: 'Marketing Plan' },
    description: {
      hi: 'ऑनलाइन + ऑफ़लाइन प्रचार और सोशल मीडिया प्रमोशन योजना।',
      en: 'Online & offline promotion channels with social media plan.',
    },
    sampleIdea: {
      hi: 'नया लोकल जिम और फ़िटनेस स्टूडियो लॉन्च करना',
      hinglish: 'Naya local gym aur fitness studio launch karna',
      en: 'Launching a new neighborhood gym and fitness studio',
    },
  },
  {
    id: 'offer-pricing',
    order: 8,
    icon: BadgeIndianRupee,
    label: { hi: 'Offer & Pricing Ideas', en: 'Offer & Pricing Ideas' },
    shortLabel: { hi: 'Offers & Pricing', en: 'Offers & Pricing' },
    description: {
      hi: 'बंडल, शुरुआती लॉन्च ऑफ़र और वैल्यू-आधारित प्राइसिंग संरचना।',
      en: 'Launch bundles, introductory offers & pricing tiers.',
    },
    sampleIdea: {
      hi: 'फ्रीलांस ग्राफिक डिज़ाइन और वीडियो एडिटिंग सर्विस',
      hinglish: 'Freelance graphic design aur video editing service',
      en: 'Freelance graphic design and video editing services',
    },
  },
  {
    id: 'customer-script',
    order: 9,
    icon: MessageSquareText,
    label: { hi: 'Customer Attraction Script', en: 'Customer Attraction Script' },
    shortLabel: { hi: 'Sales Script', en: 'Sales Script' },
    description: {
      hi: 'कॉल, DM और WhatsApp पर ग्राहकों से बात करने की विनम्र स्क्रिप्ट।',
      en: 'Polite pitch, DM & WhatsApp scripts to win first customers.',
    },
    sampleIdea: {
      hi: 'क्लिनिक और सलून को वेबसाइट व WhatsApp सेटअप बेचना',
      hinglish: 'Clinics aur salons ko website aur WhatsApp setup offer karna',
      en: 'Offering website & WhatsApp booking setup to clinics and salons',
    },
  },
  {
    id: 'landing-page-content',
    order: 10,
    icon: Globe,
    label: { hi: 'Landing Page Content Creator', en: 'Landing Page Content Creator' },
    shortLabel: { hi: 'Landing Copy', en: 'Landing Copy' },
    description: {
      hi: 'वेबसाइट के लिए Headline, फायदे, CTA और पूरा कॉपी स्ट्रक्चर।',
      en: 'Hero headline, subheadline, benefits & CTA ready for your site.',
    },
    sampleIdea: {
      hi: 'सोलर पैनल इंस्टॉलेशन और घरेलू एनर्जी बचत सेवा',
      hinglish: 'Solar panel installation aur home energy saving service',
      en: 'Residential solar panel installation and energy saving service',
    },
  },
  {
    id: 'growth-planner',
    order: 11,
    icon: TrendingUp,
    label: { hi: 'Business Growth Planner', en: 'Business Growth Planner' },
    shortLabel: { hi: 'Growth Planner', en: 'Growth Planner' },
    description: {
      hi: 'रिपीट ग्राहक, रेफरल और स्केलिंग के लिए व्यावहारिक 30-दिन प्लान।',
      en: 'Practical 30-day plan for repeat buyers, referrals & growth.',
    },
    sampleIdea: {
      hi: 'पहले से चल रही किराना या कपड़े की दुकान की बिक्री बढ़ाना',
      hinglish: 'Already running kirana ya clothing shop ki sales badhana',
      en: 'Growing sales for an existing neighborhood retail store',
    },
  },
  {
    id: 'competitor-analysis',
    order: 12,
    icon: BarChart3,
    label: { hi: 'Competitor Analysis Framework', en: 'Competitor Analysis Framework' },
    shortLabel: { hi: 'Competitor Check', en: 'Competitor Check' },
    description: {
      hi: 'बाज़ार में प्रतिस्पर्धियों की तुलना और अपनी अलग पहचान का ढाँचा।',
      en: 'Structured framework to compare competitors & stand out.',
    },
    sampleIdea: {
      hi: 'स्थानीय शहर में कंप्यूटर प्रशिक्षण और कोडिंग क्लास',
      hinglish: 'Local city mein computer training aur coding institute',
      en: 'Local computer training and coding institute',
    },
  },
];

export const BUSINESS_CATEGORIES: Array<{ id: BusinessCategoryId; label: LocalizedText }> = [
  { id: 'digital-agency', label: { hi: 'डिजिटल / वेबसाइट एजेंसी', en: 'Digital / Web Agency' } },
  { id: 'retail-shop', label: { hi: 'रिटेल दुकान / किराना', en: 'Retail Shop / Store' } },
  { id: 'food-bakery', label: { hi: 'फ़ूड, टिफिन और बेकरी', en: 'Food, Tiffin & Bakery' } },
  { id: 'education-coaching', label: { hi: 'शिक्षा और कोचिंग', en: 'Education & Coaching' } },
  { id: 'fashion-beauty', label: { hi: 'फैशन, बुटीक व ब्यूटी', en: 'Fashion, Boutique & Beauty' } },
  { id: 'health-fitness', label: { hi: 'हेल्थ, जिम व वेलनेस', en: 'Health, Gym & Wellness' } },
  { id: 'tech-saas', label: { hi: 'टेक, ऐप और AI सर्विस', en: 'Tech, App & AI Service' } },
  { id: 'freelancing', label: { hi: 'फ्रीलांसिंग और कंसल्टिंग', en: 'Freelancing & Consulting' } },
  { id: 'home-business', label: { hi: 'होम-बेस्ड बिज़नेस', en: 'Home-Based Business' } },
  { id: 'local-services', label: { hi: 'लोकल सेवाएँ (रिपेयर/इवेंट)', en: 'Local Services (Repair/Event)' } },
];

export const BUSINESS_TYPES: Array<{ id: BusinessTypeId; label: LocalizedText }> = [
  { id: 'online', label: { hi: 'ऑनलाइन (Online)', en: 'Online' } },
  { id: 'offline-local', label: { hi: 'ऑफ़लाइन / लोकल (Offline)', en: 'Offline / Local' } },
  { id: 'hybrid', label: { hi: 'हाइब्रिड (दोनों)', en: 'Hybrid (Both)' } },
  { id: 'service-agency', label: { hi: 'सर्विस / एजेंसी', en: 'Service / Agency' } },
  { id: 'product-ecommerce', label: { hi: 'प्रोडक्ट / ई-कॉमर्स', en: 'Product / E-commerce' } },
  { id: 'digital-product', label: { hi: 'डिजिटल प्रोडक्ट / कोर्स', en: 'Digital Product / Course' } },
];

export const BUSINESS_BUDGETS: Array<{ id: BusinessBudgetId; label: LocalizedText }> = [
  { id: 'under-10k', label: { hi: '₹10,000 से कम', en: 'Under ₹10,000' } },
  { id: '10k-50k', label: { hi: '₹10,000 – ₹50,000', en: '₹10,000 – ₹50,000' } },
  { id: '50k-2l', label: { hi: '₹50,000 – ₹2 लाख', en: '₹50,000 – ₹2 Lakh' } },
  { id: '2l-10l', label: { hi: '₹2 लाख – ₹10 लाख', en: '₹2 Lakh – ₹10 Lakh' } },
  { id: 'above-10l', label: { hi: '₹10 लाख से अधिक', en: 'Above ₹10 Lakh' } },
];

export const BUSINESS_LEVELS: Array<{ id: BusinessLevel; label: LocalizedText }> = [
  { id: 'beginner', label: { hi: 'Beginner (शुरुआती)', en: 'Beginner' } },
  { id: 'advanced', label: { hi: 'Advanced (विस्तृत)', en: 'Advanced' } },
];

export const BUSINESS_LANGUAGES: Array<{ id: BusinessLanguage; label: string }> = [
  { id: 'hi', label: 'हिंदी' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'en', label: 'English' },
];

export const SMART_SETUP_ICON = Sparkles;

export type BusinessGeneratedResult = {
  businessName: string;
  tagline: string;
  summary: string;
  nameIdeas: Array<{ name: string; tagline: string; reason: string }>;
  mainPlan: string;
  targetCustomers: Array<{ segment: string; needs: string; channel: string }>;
  productsOrOffers: Array<{ name: string; priceSuggestion: string; value: string }>;
  marketingStrategy: string[];
  socialMediaPlan: string[];
  whatsappMessages: string[];
  roadmap30Days: Array<{ phase: string; actions: string[] }>;
  landingPageDraft: {
    headline: string;
    subheadline: string;
    benefits: string[];
    cta: string;
  };
  competitorFramework: Array<{
    aspect: string;
    howToCompare: string;
    differentiationIdea: string;
  }>;
  disclaimerNote: string;
};

export type BusinessResultMeta = {
  toolId: BusinessToolId;
  toolLabel: string;
  businessIdea: string;
  categoryLabel: string;
  businessTypeLabel: string;
  budgetLabel: string;
  location: string;
  targetAudience: string;
  level: BusinessLevel;
  language: BusinessLanguage;
};

export function formatBusinessResultAsMarkdown(
  result: BusinessGeneratedResult,
  meta: BusinessResultMeta
): string {
  const lines: string[] = [
    `# ${result.businessName || meta.toolLabel}`,
    result.tagline ? `> ${result.tagline}` : '',
    '',
    `- **Module Tool:** ${meta.toolLabel}`,
    `- **Business Idea:** ${meta.businessIdea}`,
    `- **Category:** ${meta.categoryLabel}`,
    `- **Business Type:** ${meta.businessTypeLabel}`,
    `- **Budget:** ${meta.budgetLabel}`,
    meta.location ? `- **Location / Market:** ${meta.location}` : '',
    meta.targetAudience ? `- **Target Audience:** ${meta.targetAudience}` : '',
    `- **Level:** ${meta.level.toUpperCase()}`,
    `- **Language:** ${meta.language === 'hi' ? 'Hindi' : meta.language === 'hinglish' ? 'Hinglish' : 'English'}`,
    '',
  ];

  if (result.summary) {
    lines.push('## Summary', result.summary, '');
  }

  if (result.nameIdeas.length > 0) {
    lines.push('## Name & Tagline Ideas');
    result.nameIdeas.forEach((idea, i) => {
      lines.push(`${i + 1}. **${idea.name}** — ${idea.tagline}${idea.reason ? ` (${idea.reason})` : ''}`);
    });
    lines.push('');
  }

  if (result.mainPlan) {
    lines.push('## Complete Plan / Output', result.mainPlan, '');
  }

  if (result.targetCustomers.length > 0) {
    lines.push('## Target Customers');
    result.targetCustomers.forEach((c, i) => {
      lines.push(`${i + 1}. **${c.segment}**`);
      if (c.needs) lines.push(`   - Needs: ${c.needs}`);
      if (c.channel) lines.push(`   - Channel: ${c.channel}`);
    });
    lines.push('');
  }

  if (result.productsOrOffers.length > 0) {
    lines.push('## Product, Service & Pricing Ideas');
    result.productsOrOffers.forEach((item, i) => {
      lines.push(
        `${i + 1}. **${item.name}**${item.priceSuggestion ? ` (${item.priceSuggestion})` : ''} — ${item.value}`
      );
    });
    lines.push('');
  }

  if (result.marketingStrategy.length > 0) {
    lines.push('## Marketing Strategy');
    result.marketingStrategy.forEach((m) => lines.push(`- ${m}`));
    lines.push('');
  }

  if (result.socialMediaPlan.length > 0) {
    lines.push('## Social Media Promotion Plan');
    result.socialMediaPlan.forEach((s) => lines.push(`- ${s}`));
    lines.push('');
  }

  if (result.whatsappMessages.length > 0) {
    lines.push('## WhatsApp Marketing Messages');
    result.whatsappMessages.forEach((w, i) => {
      lines.push(`### Message ${i + 1}`, w, '');
    });
  }

  if (result.roadmap30Days.length > 0) {
    lines.push('## 30-Day Step-by-Step Roadmap');
    result.roadmap30Days.forEach((phase) => {
      lines.push(`### ${phase.phase}`);
      phase.actions.forEach((act) => lines.push(`- ${act}`));
      lines.push('');
    });
  }

  if (result.landingPageDraft.headline) {
    lines.push('## Landing Page Content Draft');
    lines.push(`- **Headline:** ${result.landingPageDraft.headline}`);
    if (result.landingPageDraft.subheadline) {
      lines.push(`- **Subheadline:** ${result.landingPageDraft.subheadline}`);
    }
    if (result.landingPageDraft.benefits.length > 0) {
      lines.push('- **Key Benefits:**');
      result.landingPageDraft.benefits.forEach((b) => lines.push(`  - ${b}`));
    }
    if (result.landingPageDraft.cta) {
      lines.push(`- **CTA:** ${result.landingPageDraft.cta}`);
    }
    lines.push('');
  }

  if (result.competitorFramework.length > 0) {
    lines.push('## Competitor Analysis Framework');
    result.competitorFramework.forEach((item) => {
      lines.push(`- **${item.aspect}:** ${item.howToCompare} | Differentiation: ${item.differentiationIdea}`);
    });
    lines.push('');
  }

  if (result.disclaimerNote) {
    lines.push('---', `_${result.disclaimerNote}_`);
  }

  return lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n').trim();
}

export function buildSafeWhatsAppShareUrl(text: string): string {
  const safeText = text.trim().slice(0, 3500);
  return `https://wa.me/?text=${encodeURIComponent(safeText)}`;
}

export function buildWebsitePromptFromBusinessResult(
  result: BusinessGeneratedResult,
  meta: BusinessResultMeta
): string {
  const benefits = result.landingPageDraft.benefits.slice(0, 4).join(', ');
  return [
    `Create a modern, mobile-responsive landing page website for "${result.businessName || meta.businessIdea}".`,
    result.tagline ? `Tagline: ${result.tagline}` : '',
    meta.location ? `Target Market: ${meta.location}` : '',
    result.landingPageDraft.headline ? `Hero Headline: ${result.landingPageDraft.headline}` : '',
    result.landingPageDraft.subheadline ? `Subheadline: ${result.landingPageDraft.subheadline}` : '',
    benefits ? `Key Benefits/Services: ${benefits}` : '',
    result.landingPageDraft.cta ? `Primary CTA Button: ${result.landingPageDraft.cta}` : '',
    `Language for website text: ${meta.language === 'hi' ? 'Hindi (Devanagari)' : meta.language === 'hinglish' ? 'Hinglish' : 'English'}.`,
    'Include Home, About, Services/Offers, Testimonials placeholder (no fake reviews), FAQ, and Contact Form sections.',
  ]
    .filter(Boolean)
    .join('\n');
}
