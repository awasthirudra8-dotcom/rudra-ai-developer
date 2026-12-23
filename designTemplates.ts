import type { LocalizedText } from '../i18n/LanguageContext';

export type DesignFormatId =
  | 'logo'
  | 'social'
  | 'instagram'
  | 'youtube'
  | 'promo'
  | 'festival';

export type DesignLayoutStyle =
  | 'center-spotlight'
  | 'bold-split'
  | 'editorial'
  | 'minimal-frame'
  | 'diagonal-accent';

export type DecorativeMotif =
  | 'geometric'
  | 'radial'
  | 'grid'
  | 'festive'
  | 'spotlight'
  | 'waves';

export type DesignPalette = {
  bgStart: string;
  bgEnd: string;
  primary: string;
  accent: string;
  textPrimary: string;
  textSecondary: string;
};

export type DesignFormatSpec = {
  id: DesignFormatId;
  width: number;
  height: number;
  aspectLabel: string;
  name: LocalizedText;
  description: LocalizedText;
  sampleHeadline: LocalizedText;
  sampleSubheadline: LocalizedText;
  sampleBadge: LocalizedText;
  sampleCta: LocalizedText;
  defaultLayout: DesignLayoutStyle;
  defaultMotif: DecorativeMotif;
  defaultPalette: DesignPalette;
};

export const DESIGN_FORMATS: DesignFormatSpec[] = [
  {
    id: 'logo',
    width: 1024,
    height: 1024,
    aspectLabel: '1:1',
    name: {
      hi: 'AI Business Logo',
      en: 'AI Business Logo',
    },
    description: {
      hi: 'साफ़ वेक्टर SVG लोगो चिह्न + PNG व SVG डाउनलोड',
      en: 'Clean vector SVG logo mark with PNG & SVG download',
    },
    sampleHeadline: {
      hi: 'RUDRA STUDIO',
      en: 'RUDRA STUDIO',
    },
    sampleSubheadline: {
      hi: 'Create • Grow • Earn',
      en: 'Create • Grow • Earn',
    },
    sampleBadge: {
      hi: '',
      en: '',
    },
    sampleCta: {
      hi: '',
      en: '',
    },
    defaultLayout: 'center-spotlight',
    defaultMotif: 'radial',
    defaultPalette: {
      bgStart: '#0b1224',
      bgEnd: '#1a1038',
      primary: '#2563eb',
      accent: '#7c3aed',
      textPrimary: '#f8fafc',
      textSecondary: '#cbd5e1',
    },
  },
  {
    id: 'social',
    width: 1080,
    height: 1080,
    aspectLabel: '1:1',
    name: {
      hi: 'Social Media Poster',
      en: 'Social Media Poster',
    },
    description: {
      hi: 'Facebook, WhatsApp और सोशल शेयरिंग पोस्टर',
      en: 'Balanced square poster for Facebook & WhatsApp',
    },
    sampleHeadline: {
      hi: 'अपने बिज़नेस को ऑनलाइन बढ़ाएँ',
      en: 'Grow Your Business Online',
    },
    sampleSubheadline: {
      hi: 'आकर्षक डिज़ाइन और सही डिजिटल पहचान के साथ नए ग्राहकों तक पहुँचें।',
      en: 'Reach more customers with sharp visuals and clear messaging.',
    },
    sampleBadge: {
      hi: 'नया लॉन्च',
      en: 'NEW LAUNCH',
    },
    sampleCta: {
      hi: 'आज ही संपर्क करें',
      en: 'Contact Today',
    },
    defaultLayout: 'bold-split',
    defaultMotif: 'geometric',
    defaultPalette: {
      bgStart: '#091022',
      bgEnd: '#16254a',
      primary: '#2563eb',
      accent: '#38bdf8',
      textPrimary: '#f8fafc',
      textSecondary: '#cbd5e1',
    },
  },
  {
    id: 'instagram',
    width: 1080,
    height: 1350,
    aspectLabel: '4:5',
    name: {
      hi: 'Instagram Post',
      en: 'Instagram Post',
    },
    description: {
      hi: 'पोर्ट्रेट फ़ीड डिज़ाइन (1080 × 1350 px)',
      en: 'Portrait Instagram feed design (1080 × 1350 px)',
    },
    sampleHeadline: {
      hi: 'बेहतर ब्रांड, ज़्यादा भरोसा',
      en: 'Stronger Brand, More Trust',
    },
    sampleSubheadline: {
      hi: 'हर पोस्ट में साफ़ विज़ुअल और याद रहने वाला संदेश बनाएँ।',
      en: 'Stand out on every feed with clean typography and layout.',
    },
    sampleBadge: {
      hi: 'PRO TIP',
      en: 'PRO TIP',
    },
    sampleCta: {
      hi: 'सेव और शेयर करें',
      en: 'Save & Share',
    },
    defaultLayout: 'editorial',
    defaultMotif: 'waves',
    defaultPalette: {
      bgStart: '#120f26',
      bgEnd: '#2b1647',
      primary: '#7c3aed',
      accent: '#ec4899',
      textPrimary: '#f8fafc',
      textSecondary: '#e2e8f0',
    },
  },
  {
    id: 'youtube',
    width: 1280,
    height: 720,
    aspectLabel: '16:9',
    name: {
      hi: 'YouTube Thumbnail',
      en: 'YouTube Thumbnail',
    },
    description: {
      hi: 'हाई-कंट्रास्ट वाइड थंबनेल (1280 × 720 px)',
      en: 'High-contrast widescreen thumbnail (1280 × 720 px)',
    },
    sampleHeadline: {
      hi: 'AI से 5 मिनट में वेबसाइट बनाएं!',
      en: 'BUILD WEBSITES WITH AI FAST!',
    },
    sampleSubheadline: {
      hi: 'पूरी हिंदी गाइड · स्टेप बाय स्टेप',
      en: 'Complete Step-by-Step Guide',
    },
    sampleBadge: {
      hi: 'FULL GUIDE',
      en: 'FULL GUIDE',
    },
    sampleCta: {
      hi: 'अभी देखें',
      en: 'WATCH NOW',
    },
    defaultLayout: 'diagonal-accent',
    defaultMotif: 'spotlight',
    defaultPalette: {
      bgStart: '#0b0f1c',
      bgEnd: '#1e1b4b',
      primary: '#ef4444',
      accent: '#facc15',
      textPrimary: '#ffffff',
      textSecondary: '#e2e8f0',
    },
  },
  {
    id: 'promo',
    width: 1080,
    height: 1350,
    aspectLabel: '4:5',
    name: {
      hi: 'Business Promotion',
      en: 'Business Promotion',
    },
    description: {
      hi: 'ऑफ़र, सर्विस व प्रोडक्ट प्रमोशन पोस्टर',
      en: 'Service, product & business promo poster',
    },
    sampleHeadline: {
      hi: 'स्पेशल बिज़नेस पैकेज',
      en: 'Special Business Package',
    },
    sampleSubheadline: {
      hi: 'वेबसाइट, ब्रांड पहचान और डिजिटल सपोर्ट — एक ही छत के नीचे।',
      en: 'Website, brand identity & digital support in one place.',
    },
    sampleBadge: {
      hi: 'सीमित समय',
      en: 'LIMITED TIME',
    },
    sampleCta: {
      hi: 'कॉल / WhatsApp करें',
      en: 'Call / WhatsApp Now',
    },
    defaultLayout: 'minimal-frame',
    defaultMotif: 'grid',
    defaultPalette: {
      bgStart: '#071923',
      bgEnd: '#0f2f3f',
      primary: '#0ea5e9',
      accent: '#10b981',
      textPrimary: '#f8fafc',
      textSecondary: '#cbd5e1',
    },
  },
  {
    id: 'festival',
    width: 1080,
    height: 1080,
    aspectLabel: '1:1',
    name: {
      hi: 'Festival & Offer Poster',
      en: 'Festival & Offer Poster',
    },
    description: {
      hi: 'त्योहार शुभकामना और स्पेशल डिस्काउंट पोस्टर',
      en: 'Festival greetings & special sale offer poster',
    },
    sampleHeadline: {
      hi: 'शुभ उत्सव · विशेष ऑफ़र',
      en: 'Festive Greetings · Special Offer',
    },
    sampleSubheadline: {
      hi: 'इस त्योहार अपने प्रियजनों के साथ खुशियाँ और बचत बाँटें।',
      en: 'Celebrate the season with exclusive offers for your customers.',
    },
    sampleBadge: {
      hi: 'फेस्टिव सेल',
      en: 'FESTIVE SALE',
    },
    sampleCta: {
      hi: 'आज ही विज़िट करें',
      en: 'Visit Us Today',
    },
    defaultLayout: 'center-spotlight',
    defaultMotif: 'festive',
    defaultPalette: {
      bgStart: '#23100b',
      bgEnd: '#4c1d12',
      primary: '#f59e0b',
      accent: '#fb7185',
      textPrimary: '#fffbeb',
      textSecondary: '#fde68a',
    },
  },
];

export const PALETTE_PRESETS: Array<{
  id: string;
  label: LocalizedText;
  palette: DesignPalette;
}> = [
  {
    id: 'royal-blue',
    label: { hi: 'Royal Blue', en: 'Royal Blue' },
    palette: {
      bgStart: '#0b1224',
      bgEnd: '#1a1038',
      primary: '#2563eb',
      accent: '#7c3aed',
      textPrimary: '#f8fafc',
      textSecondary: '#cbd5e1',
    },
  },
  {
    id: 'emerald-tech',
    label: { hi: 'Emerald', en: 'Emerald' },
    palette: {
      bgStart: '#071921',
      bgEnd: '#0f2d38',
      primary: '#0ea5e9',
      accent: '#10b981',
      textPrimary: '#f8fafc',
      textSecondary: '#cbd5e1',
    },
  },
  {
    id: 'festive-gold',
    label: { hi: 'Festive Gold', en: 'Festive Gold' },
    palette: {
      bgStart: '#23100b',
      bgEnd: '#4c1d12',
      primary: '#f59e0b',
      accent: '#fb7185',
      textPrimary: '#fffbeb',
      textSecondary: '#fde68a',
    },
  },
  {
    id: 'bold-crimson',
    label: { hi: 'Bold Red', en: 'Bold Red' },
    palette: {
      bgStart: '#0f0c18',
      bgEnd: '#2e1021',
      primary: '#ef4444',
      accent: '#facc15',
      textPrimary: '#ffffff',
      textSecondary: '#e2e8f0',
    },
  },
  {
    id: 'clean-light',
    label: { hi: 'Clean Light', en: 'Clean Light' },
    palette: {
      bgStart: '#f8fafc',
      bgEnd: '#e2e8f0',
      primary: '#2563eb',
      accent: '#7c3aed',
      textPrimary: '#0f172a',
      textSecondary: '#475569',
    },
  },
];
