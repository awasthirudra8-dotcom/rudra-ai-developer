import {
  Clapperboard,
  Flame,
  Hash,
  Heart,
  Instagram,
  MessageCircle,
  Package,
  Share2,
  Smartphone,
  Youtube,
} from 'lucide-react';
import type { LocalizedText } from '../i18n/LanguageContext';

export type SocialFormatId =
  | 'instagram-reels'
  | 'youtube-shorts'
  | 'youtube-long'
  | 'facebook-post'
  | 'instagram-caption'
  | 'viral-hooks'
  | 'trending-hashtags'
  | 'whatsapp-business'
  | 'product-promotion'
  | 'motivational-edu';

export type SocialLanguage = 'hi' | 'en' | 'hinglish';
export type SocialLength = 'short' | 'medium' | 'long';

export type SocialAudienceId =
  | 'students'
  | 'creators'
  | 'professionals'
  | 'business-owners'
  | 'general';

export type SocialCategoryId =
  | 'education'
  | 'business'
  | 'technology'
  | 'motivation'
  | 'fitness'
  | 'food'
  | 'fashion'
  | 'finance'
  | 'entertainment'
  | 'local-service';

export type SocialFormatSpec = {
  id: SocialFormatId;
  icon: typeof Clapperboard;
  isVideoScript: boolean;
  label: LocalizedText;
  shortLabel: LocalizedText;
  description: LocalizedText;
  sampleTopic: Record<SocialLanguage, string>;
};

export const SOCIAL_FORMATS: SocialFormatSpec[] = [
  {
    id: 'instagram-reels',
    icon: Clapperboard,
    isVideoScript: true,
    label: {
      hi: 'Instagram Reels Script',
      en: 'Instagram Reels Script',
    },
    shortLabel: { hi: 'Reels Script', en: 'Reels Script' },
    description: {
      hi: 'सीन-बाय-सीन स्क्रिप्ट, हुक, वॉयसओवर और CTA सहित',
      en: 'Scene-by-scene script with hook, voiceover & CTA',
    },
    sampleTopic: {
      hi: 'छोटे व्यापारियों के लिए 3 मुफ्त डिजिटल मार्केटिंग टिप्स',
      hinglish: 'Chhote businesses ke liye 3 free digital marketing tips',
      en: '3 free digital marketing tips for small businesses',
    },
  },
  {
    id: 'youtube-shorts',
    icon: Smartphone,
    isVideoScript: true,
    label: {
      hi: 'YouTube Shorts Script',
      en: 'YouTube Shorts Script',
    },
    shortLabel: { hi: 'YT Shorts', en: 'YT Shorts' },
    description: {
      hi: 'तेज़ पेस 30–60 सेकंड स्क्रिप्ट और रिटेंशन हुक्स',
      en: 'Fast-paced 30–60s script with retention hooks',
    },
    sampleTopic: {
      hi: 'छात्रों के लिए पढ़ाई में फोकस बढ़ाने की 5 स्मार्ट तकनीक',
      hinglish: 'Students ke liye padhai mein focus badhane ki 5 smart techniques',
      en: '5 smart study techniques for better focus',
    },
  },
  {
    id: 'youtube-long',
    icon: Youtube,
    isVideoScript: true,
    label: {
      hi: 'YouTube Long Video Script',
      en: 'YouTube Long Video Script',
    },
    shortLabel: { hi: 'YT Long Video', en: 'YT Long Video' },
    description: {
      hi: 'Intro, सेक्शन-वाइज़ सीन, वॉयसओवर और Outro CTA',
      en: 'Intro, structured scenes, full voiceover & outro CTA',
    },
    sampleTopic: {
      hi: '2026 में मोबाइल से अपना ऑनलाइन बिज़नेस कैसे शुरू करें',
      hinglish: '2026 mein mobile se apna online business kaise start karein',
      en: 'How to start an online business from your phone in 2026',
    },
  },
  {
    id: 'facebook-post',
    icon: Share2,
    isVideoScript: false,
    label: {
      hi: 'Facebook Post Creator',
      en: 'Facebook Post Creator',
    },
    shortLabel: { hi: 'Facebook Post', en: 'Facebook Post' },
    description: {
      hi: 'कम्युनिटी एंगेजमेंट व बिज़नेस शेयरिंग के लिए तैयार पोस्ट',
      en: 'Engaging post copy built for reach & comments',
    },
    sampleTopic: {
      hi: 'लोकल कोचिंग सेंटर के नए बैच की घोषणा',
      hinglish: 'Local coaching center ke naye batch ki announcement',
      en: 'New batch announcement for a local coaching institute',
    },
  },
  {
    id: 'instagram-caption',
    icon: Instagram,
    isVideoScript: false,
    label: {
      hi: 'Instagram Caption',
      en: 'Instagram Caption',
    },
    shortLabel: { hi: 'IG Caption', en: 'IG Caption' },
    description: {
      hi: 'हुक लाइन, पठनीय कैप्शन, CTA और हैशटैग',
      en: 'Hook line, scannable caption, CTA & hashtags',
    },
    sampleTopic: {
      hi: 'सुबह की फिटनेस आदत और हेल्दी लाइफस्टाइल',
      hinglish: 'Morning fitness routine aur healthy lifestyle habits',
      en: 'Morning fitness routine and healthy lifestyle',
    },
  },
  {
    id: 'viral-hooks',
    icon: Flame,
    isVideoScript: false,
    label: {
      hi: 'Viral Hooks Generator',
      en: 'Viral Hooks Generator',
    },
    shortLabel: { hi: 'Viral Hooks', en: 'Viral Hooks' },
    description: {
      hi: 'पहली 3 सेकंड में ध्यान खींचने वाली ओपनिंग लाइन्स',
      en: 'Scroll-stopping opening lines for the first 3 seconds',
    },
    sampleTopic: {
      hi: 'वेबसाइट डेवलपमेंट और फ्रीलांसिंग से पहली क्लाइंट डील',
      hinglish: 'Website development aur freelancing se pehla client kaise mile',
      en: 'Landing your first freelance web development client',
    },
  },
  {
    id: 'trending-hashtags',
    icon: Hash,
    isVideoScript: false,
    label: {
      hi: 'Trending Hashtags',
      en: 'Trending Hashtags',
    },
    shortLabel: { hi: 'Hashtags', en: 'Hashtags' },
    description: {
      hi: 'विषय और ऑडियंस के अनुसार ब्रॉड + नीश हैशटैग सेट',
      en: 'Broad & niche hashtag suggestions by topic & audience',
    },
    sampleTopic: {
      hi: 'भारतीय होम बेकरी और कस्टमाइज्ड केक बिज़नेस',
      hinglish: 'Indian home bakery aur customized cake business',
      en: 'Indian home bakery and customized cake business',
    },
  },
  {
    id: 'whatsapp-business',
    icon: MessageCircle,
    isVideoScript: false,
    label: {
      hi: 'WhatsApp Business Messages',
      en: 'WhatsApp Business Messages',
    },
    shortLabel: { hi: 'WhatsApp Msg', en: 'WhatsApp Msg' },
    description: {
      hi: 'प्रमोशन, ऑफ़र और ग्राहक फ़ॉलो-अप मैसेज (wa.me शेयर सहित)',
      en: 'Promo, offer & customer follow-up messages (wa.me share)',
    },
    sampleTopic: {
      hi: 'वीकेंड स्पेशल 20% डिस्काउंट ऑफ़र — कपड़े की दुकान',
      hinglish: 'Weekend special 20% discount offer — clothing store',
      en: 'Weekend special 20% discount offer for a clothing store',
    },
  },
  {
    id: 'product-promotion',
    icon: Package,
    isVideoScript: false,
    label: {
      hi: 'Product Promotion Content',
      en: 'Product Promotion Content',
    },
    shortLabel: { hi: 'Product Promo', en: 'Product Promo' },
    description: {
      hi: 'फीचर्स, फायदे, ऑफ़र और कॉल-टू-एक्शन के साथ सेल्स कॉपी',
      en: 'Benefit-driven promo copy with offer & clear CTA',
    },
    sampleTopic: {
      hi: 'हर्बल हेयर ऑयल — प्राकृतिक और केमिकल-फ्री फॉर्मूला',
      hinglish: 'Herbal hair oil — natural aur chemical-free formula',
      en: 'Herbal hair oil with natural chemical-free formula',
    },
  },
  {
    id: 'motivational-edu',
    icon: Heart,
    isVideoScript: false,
    label: {
      hi: 'Motivational & Educational',
      en: 'Motivational & Educational',
    },
    shortLabel: { hi: 'Motivation/Edu', en: 'Motivation/Edu' },
    description: {
      hi: 'प्रेरणादायक विचार, स्टोरी और सीखने योग्य पोस्ट कंटेंट',
      en: 'Inspiring thoughts, stories & educational post content',
    },
    sampleTopic: {
      hi: 'असफलता से सीखकर लगातार आगे बढ़ने का माइंडसेट',
      hinglish: 'Failure se seekhkar consistent rehne ka growth mindset',
      en: 'Growth mindset: learning from setbacks and staying consistent',
    },
  },
];

export const SOCIAL_AUDIENCES: Array<{ id: SocialAudienceId; label: LocalizedText }> = [
  { id: 'general', label: { hi: 'सभी दर्शक (General)', en: 'General Audience' } },
  { id: 'students', label: { hi: 'छात्र (Students)', en: 'Students' } },
  { id: 'creators', label: { hi: 'क्रिएटर्स (Creators)', en: 'Creators' } },
  { id: 'professionals', label: { hi: 'प्रोफेशनल्स (Professionals)', en: 'Professionals' } },
  { id: 'business-owners', label: { hi: 'बिज़नेस ओनर्स (Business Owners)', en: 'Business Owners' } },
];

export const SOCIAL_CATEGORIES: Array<{ id: SocialCategoryId; label: LocalizedText }> = [
  { id: 'business', label: { hi: 'बिज़नेस और मार्केटिंग', en: 'Business & Marketing' } },
  { id: 'education', label: { hi: 'शिक्षा और करियर', en: 'Education & Career' } },
  { id: 'technology', label: { hi: 'टेक्नोलॉजी और AI', en: 'Technology & AI' } },
  { id: 'motivation', label: { hi: 'मोटिवेशन और ग्रोथ', en: 'Motivation & Growth' } },
  { id: 'fitness', label: { hi: 'फिटनेस और हेल्थ', en: 'Fitness & Health' } },
  { id: 'food', label: { hi: 'फ़ूड और रेसिपी', en: 'Food & Recipes' } },
  { id: 'fashion', label: { hi: 'फैशन और लाइफस्टाइल', en: 'Fashion & Lifestyle' } },
  { id: 'finance', label: { hi: 'फाइनेंस और बचत', en: 'Finance & Savings' } },
  { id: 'entertainment', label: { hi: 'एंटरटेनमेंट और ट्रेंड्स', en: 'Entertainment & Trends' } },
  { id: 'local-service', label: { hi: 'लोकल दुकान और सेवाएँ', en: 'Local Shop & Services' } },
];

export const SOCIAL_LANGUAGES: Array<{ id: SocialLanguage; label: string }> = [
  { id: 'hi', label: 'हिंदी' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'en', label: 'English' },
];

export const SOCIAL_LENGTHS: Array<{ id: SocialLength; label: LocalizedText; hint: LocalizedText }> = [
  {
    id: 'short',
    label: { hi: 'Short', en: 'Short' },
    hint: { hi: 'संक्षिप्त / 15–30s', en: 'Concise / 15–30s' },
  },
  {
    id: 'medium',
    label: { hi: 'Medium', en: 'Medium' },
    hint: { hi: 'संतुलित / 45–90s', en: 'Balanced / 45–90s' },
  },
  {
    id: 'long',
    label: { hi: 'Long', en: 'Long' },
    hint: { hi: 'विस्तृत / 3–8 min', en: 'Detailed / 3–8 min' },
  },
];

export type SocialScriptScene = {
  timeRange: string;
  visual: string;
  dialogue: string;
};

export type SocialContentPayload = {
  title: string;
  description: string;
  hook: string;
  viralHooks: string[];
  mainContent: string;
  scenes: SocialScriptScene[];
  voiceover: string;
  cta: string;
  hashtags: string[];
  whatsappVariations: string[];
  tips: string[];
};

export function formatSocialContentAsMarkdown(
  content: SocialContentPayload,
  meta: {
    formatLabel: string;
    topic: string;
    language: SocialLanguage;
    length: SocialLength;
    audienceLabel: string;
    categoryLabel: string;
    brandName?: string;
  }
): string {
  const lines: string[] = [
    `# ${content.title}`,
    '',
    `- **Format:** ${meta.formatLabel}`,
    `- **Topic:** ${meta.topic}`,
    meta.brandName ? `- **Brand / Channel:** ${meta.brandName}` : '',
    `- **Audience:** ${meta.audienceLabel}`,
    `- **Category:** ${meta.categoryLabel}`,
    `- **Language:** ${meta.language === 'hi' ? 'Hindi' : meta.language === 'hinglish' ? 'Hinglish' : 'English'}`,
    `- **Length:** ${meta.length.toUpperCase()}`,
    '',
    '## Description',
    content.description,
    '',
    '## Opening Hook',
    content.hook,
    '',
  ].filter((line) => line !== undefined);

  if (content.viralHooks.length > 0) {
    lines.push('## Viral Hooks');
    content.viralHooks.forEach((h, i) => lines.push(`${i + 1}. ${h}`));
    lines.push('');
  }

  if (content.mainContent) {
    lines.push('## Main Content');
    lines.push(content.mainContent);
    lines.push('');
  }

  if (content.scenes.length > 0) {
    lines.push('## Scene-by-Scene Script');
    content.scenes.forEach((scene, i) => {
      lines.push(`### Scene ${i + 1} (${scene.timeRange})`);
      lines.push(`- **Visual:** ${scene.visual}`);
      lines.push(`- **Dialogue / Text:** ${scene.dialogue}`);
      lines.push('');
    });
  }

  if (content.voiceover) {
    lines.push('## Voiceover Script');
    lines.push(content.voiceover);
    lines.push('');
  }

  if (content.cta) {
    lines.push('## Call To Action (CTA)');
    lines.push(content.cta);
    lines.push('');
  }

  if (content.whatsappVariations.length > 0) {
    lines.push('## WhatsApp / Promo Variations');
    content.whatsappVariations.forEach((v, i) => {
      lines.push(`### Variant ${i + 1}`);
      lines.push(v);
      lines.push('');
    });
  }

  if (content.hashtags.length > 0) {
    lines.push('## Hashtags');
    lines.push(content.hashtags.join(' '));
    lines.push('');
  }

  if (content.tips.length > 0) {
    lines.push('## Creator Tips');
    content.tips.forEach((tip) => lines.push(`- ${tip}`));
    lines.push('');
  }

  return lines.filter((l, idx, arr) => !(l === '' && arr[idx - 1] === '')).join('\n').trim();
}

export function buildSafeWhatsAppShareUrl(text: string): string {
  const safeText = text.trim().slice(0, 3500);
  return `https://wa.me/?text=${encodeURIComponent(safeText)}`;
}
