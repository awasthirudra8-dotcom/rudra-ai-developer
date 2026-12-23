import {
  BellRing,
  Gift,
  HeartHandshake,
  MailOpen,
  Megaphone,
  MessageCircle,
  MessageSquareReply,
  Package,
  Radio,
  Repeat,
  Target,
  UserCircle2,
} from 'lucide-react';
import type { LocalizedText } from '../i18n/LanguageContext';

export type WhatsAppToolId =
  | 'promo-message'
  | 'follow-up'
  | 'customer-reply'
  | 'business-invitation'
  | 'catalog-description'
  | 'offer-discount'
  | 'welcome-message'
  | 'thank-you'
  | 'status-broadcast'
  | 'lead-conversion'
  | 'appointment-reminder'
  | 'business-bio';

export type WhatsAppLanguage = 'hi' | 'hinglish' | 'en';
export type WhatsAppTone = 'professional' | 'friendly' | 'attractive' | 'emotional';
export type WhatsAppLength = 'short' | 'medium' | 'long';

export type WhatsAppToolSpec = {
  id: WhatsAppToolId;
  order: number;
  icon: typeof MessageCircle;
  label: LocalizedText;
  shortLabel: LocalizedText;
  description: LocalizedText;
  defaultPurpose: Record<WhatsAppLanguage, string>;
};

export const WHATSAPP_TOOLS: WhatsAppToolSpec[] = [
  {
    id: 'promo-message',
    order: 1,
    icon: Megaphone,
    label: { hi: 'Promotional Message Generator', en: 'Promotional Message Generator' },
    shortLabel: { hi: 'Promo Message', en: 'Promo Message' },
    description: {
      hi: 'नए प्रोडक्ट या सर्विस के लिए आकर्षक और सभ्य प्रमोशनल संदेश।',
      en: 'Clear, respectful promotional copy for products or services.',
    },
    defaultPurpose: {
      hi: 'सहमति वाले ग्राहकों को हमारी नई सर्विस के बारे में बताना',
      hinglish: 'Opt-in customers ko humari nayi service introduce karna',
      en: 'Introduce our new service to opted-in customers',
    },
  },
  {
    id: 'follow-up',
    order: 2,
    icon: Repeat,
    label: { hi: 'Customer Follow-up Message', en: 'Customer Follow-up Message' },
    shortLabel: { hi: 'Follow-up', en: 'Follow-up' },
    description: {
      hi: 'पूछताछ के बाद विनम्र और मददगार फॉलो-अप संदेश।',
      en: 'Polite, helpful follow-up after an inquiry or quote.',
    },
    defaultPurpose: {
      hi: 'पिछली पूछताछ के बाद ग्राहक का फीडबैक और अगला कदम पूछना',
      hinglish: 'Pichli inquiry ke baad politely status aur help puchhna',
      en: 'Politely check in after a recent customer inquiry',
    },
  },
  {
    id: 'customer-reply',
    order: 3,
    icon: MessageSquareReply,
    label: { hi: 'Customer Reply Assistant', en: 'Customer Reply Assistant' },
    shortLabel: { hi: 'Reply Assistant', en: 'Reply Assistant' },
    description: {
      hi: 'ग्राहक के सवाल, कीमत या शिकायत का सभ्य और स्पष्ट जवाब।',
      en: 'Professional, empathetic replies to customer questions.',
    },
    defaultPurpose: {
      hi: 'ग्राहक के कीमत और डिलीवरी वाले सवाल का स्पष्ट जवाब देना',
      hinglish: 'Customer ke pricing aur delivery sawaal ka polite jawab',
      en: 'Answer a customer pricing and delivery question clearly',
    },
  },
  {
    id: 'business-invitation',
    order: 4,
    icon: MailOpen,
    label: { hi: 'Business Invitation Message', en: 'Business Invitation Message' },
    shortLabel: { hi: 'Invitation', en: 'Invitation' },
    description: {
      hi: 'ओपनिंग, इवेंट, वेबिनार या डेमो के लिए निमंत्रण संदेश।',
      en: 'Warm invites for store openings, demos, or events.',
    },
    defaultPurpose: {
      hi: 'नई दुकान/सर्विस की ओपनिंग पर ग्राहकों को आमंत्रित करना',
      hinglish: 'Nayi shop opening ya live demo ke liye invite bhejna',
      en: 'Invite contacts to a shop opening or live demo session',
    },
  },
  {
    id: 'catalog-description',
    order: 5,
    icon: Package,
    label: { hi: 'Product Catalog Description', en: 'Product Catalog Description' },
    shortLabel: { hi: 'Catalog Desc', en: 'Catalog Desc' },
    description: {
      hi: 'WhatsApp Business कैटलॉग के लिए साफ-सुथरा विवरण।',
      en: 'Crisp, scannable descriptions for WhatsApp Catalog items.',
    },
    defaultPurpose: {
      hi: 'WhatsApp कैटलॉग में प्रोडक्ट के फायदे और ऑर्डर तरीका लिखना',
      hinglish: 'WhatsApp Catalog mein product details aur order info likhna',
      en: 'Highlight product features and ordering steps for Catalog',
    },
  },
  {
    id: 'offer-discount',
    order: 6,
    icon: Gift,
    label: { hi: 'Offer & Discount Message', en: 'Offer & Discount Message' },
    shortLabel: { hi: 'Offer & Discount', en: 'Offer & Discount' },
    description: {
      hi: 'फेस्टिवल, वीकेंड या सीमित छूट का स्पष्ट संदेश।',
      en: 'Clear festive, weekend, or seasonal offer announcements.',
    },
    defaultPurpose: {
      hi: 'वीकेंड स्पेशल 15% छूट ऑफ़र की ईमानदार जानकारी देना',
      hinglish: 'Weekend special 15% discount offer share karna',
      en: 'Share an honest weekend 15% discount offer',
    },
  },
  {
    id: 'welcome-message',
    order: 7,
    icon: MessageCircle,
    label: { hi: 'Welcome Message Generator', en: 'Welcome Message Generator' },
    shortLabel: { hi: 'Welcome Msg', en: 'Welcome Msg' },
    description: {
      hi: 'नए ग्राहकों या पहली चैट के लिए गर्मजोशी भरा स्वागत संदेश।',
      en: 'Warm greeting for first-time chats and new subscribers.',
    },
    defaultPurpose: {
      hi: 'नए ग्राहक का स्वागत करना और सेवा समय बताना',
      hinglish: 'Naye customer ka swagat karke business hours batana',
      en: 'Welcome a new customer and share business hours',
    },
  },
  {
    id: 'thank-you',
    order: 8,
    icon: HeartHandshake,
    label: { hi: 'Customer Thank You Message', en: 'Customer Thank You Message' },
    shortLabel: { hi: 'Thank You', en: 'Thank You' },
    description: {
      hi: 'ऑर्डर या बुकिंग के बाद धन्यवाद और फीडबैक अनुरोध।',
      en: 'Appreciation message after a purchase with polite feedback ask.',
    },
    defaultPurpose: {
      hi: 'ऑर्डर पूरा होने पर धन्यवाद कहना और अनुभव पूछना',
      hinglish: 'Order ke baad thank you bolkar feedback maangna',
      en: 'Thank a customer after purchase and invite honest feedback',
    },
  },
  {
    id: 'status-broadcast',
    order: 9,
    icon: Radio,
    label: { hi: 'Status & Broadcast Content', en: 'Status & Broadcast' },
    shortLabel: { hi: 'Status/Broadcast', en: 'Status/Broadcast' },
    description: {
      hi: 'WhatsApp Status कैप्शन और ऑप्ट-इन ब्रॉडकास्ट अपडेट्स।',
      en: 'WhatsApp Status lines & opt-in broadcast list updates.',
    },
    defaultPurpose: {
      hi: 'साप्ताहिक टिप्स और नए अपडेट स्टेटस/ब्रॉडकास्ट के लिए',
      hinglish: 'Weekly update aur WhatsApp Status captions banana',
      en: 'Create crisp WhatsApp Status lines and opt-in updates',
    },
  },
  {
    id: 'lead-conversion',
    order: 10,
    icon: Target,
    label: { hi: 'Lead Conversion Message', en: 'Lead Conversion' },
    shortLabel: { hi: 'Lead Convert', en: 'Lead Convert' },
    description: {
      hi: 'दिलचस्पी दिखा चुके ग्राहक को विनम्रता से अगले कदम तक ले जाएँ।',
      en: 'Guide warm leads respectfully toward booking or ordering.',
    },
    defaultPurpose: {
      hi: 'रुचि दिखा चुके लीड को डेमो या कॉल बुक करने का निमंत्रण',
      hinglish: 'Interested lead ko free demo ya call book karne ka CTA',
      en: 'Invite a warm lead to book a short consultation or demo',
    },
  },
  {
    id: 'appointment-reminder',
    order: 11,
    icon: BellRing,
    label: { hi: 'Appointment Reminder', en: 'Appointment Reminder' },
    shortLabel: { hi: 'Reminder', en: 'Reminder' },
    description: {
      hi: 'बुकिंग, क्लास, मीटिंग या विज़िट के लिए समय रिमाइंडर।',
      en: 'Clear, polite reminders for bookings, classes, or visits.',
    },
    defaultPurpose: {
      hi: 'कल के निर्धारित अपॉइंटमेंट का समय और पता याद दिलाना',
      hinglish: 'Kal ke appointment ka time aur location remind karna',
      en: 'Remind a client of tomorrow’s scheduled appointment',
    },
  },
  {
    id: 'business-bio',
    order: 12,
    icon: UserCircle2,
    label: { hi: 'WhatsApp Business Bio', en: 'WhatsApp Business Bio' },
    shortLabel: { hi: 'Business Bio', en: 'Business Bio' },
    description: {
      hi: 'प्रोफ़ाइल के लिए स्पष्ट, विश्वसनीय और आकर्षक Business Bio।',
      en: 'Trustworthy, concise About/Bio text for WhatsApp Business.',
    },
    defaultPurpose: {
      hi: 'WhatsApp Business प्रोफ़ाइल के लिए संक्षिप्त परिचय व सेवाएँ',
      hinglish: 'WhatsApp Business About section ke liye crisp bio',
      en: 'Write a clear WhatsApp Business profile bio with CTA',
    },
  },
];

export const WHATSAPP_LANGUAGES: Array<{ id: WhatsAppLanguage; label: string }> = [
  { id: 'hi', label: 'हिंदी' },
  { id: 'hinglish', label: 'Hinglish' },
  { id: 'en', label: 'English' },
];

export const WHATSAPP_TONES: Array<{ id: WhatsAppTone; label: LocalizedText }> = [
  { id: 'professional', label: { hi: 'Professional', en: 'Professional' } },
  { id: 'friendly', label: { hi: 'Friendly', en: 'Friendly' } },
  { id: 'attractive', label: { hi: 'Attractive', en: 'Attractive' } },
  { id: 'emotional', label: { hi: 'Emotional', en: 'Emotional' } },
];

export const WHATSAPP_LENGTHS: Array<{
  id: WhatsAppLength;
  label: LocalizedText;
  hint: LocalizedText;
}> = [
  {
    id: 'short',
    label: { hi: 'Short', en: 'Short' },
    hint: { hi: '2–4 पंक्तियाँ', en: '2–4 lines' },
  },
  {
    id: 'medium',
    label: { hi: 'Medium', en: 'Medium' },
    hint: { hi: '5–8 पंक्तियाँ', en: '5–8 lines' },
  },
  {
    id: 'long',
    label: { hi: 'Long', en: 'Long' },
    hint: { hi: 'विस्तृत विवरण', en: 'Detailed copy' },
  },
];

export type QuickWhatsAppTemplate = {
  id: string;
  toolId: WhatsAppToolId;
  title: LocalizedText;
  message: Record<'hi' | 'en', string>;
};

// Ready-to-use ethical templates (no fake urgency or spam)
export const WHATSAPP_QUICK_TEMPLATES: QuickWhatsAppTemplate[] = [
  {
    id: 'tpl-welcome',
    toolId: 'welcome-message',
    title: { hi: 'स्वागत संदेश (Welcome)', en: 'Welcome Greeting' },
    message: {
      hi: 'नमस्ते! *[Business Name]* से जुड़ने के लिए आपका स्वागत है।\n\nहम आपकी कैसे मदद कर सकते हैं? कृपया अपनी आवश्यकता लिखें या हमारी सेवाओं की जानकारी पूछें।\n\nसमय: सुबह 10:00 – शाम 7:00 बजे',
      en: 'Hello! Welcome to *[Business Name]*.\n\nHow can we help you today? Reply with your question and our team will respond shortly.\n\nHours: 10:00 AM – 7:00 PM',
    },
  },
  {
    id: 'tpl-followup',
    toolId: 'follow-up',
    title: { hi: 'विनम्र फॉलो-अप (Follow-up)', en: 'Polite Follow-up' },
    message: {
      hi: 'नमस्ते! आपने हाल ही में *[Product/Service]* के बारे में जानकारी माँगी थी।\n\nअगर आपके मन में कोई सवाल हो या आप डेमो/कीमत की डिटेल्स दोबारा देखना चाहें, तो बस इस मैसेज का जवाब दें।',
      en: 'Hi! Just following up on your recent inquiry about *[Product/Service]*.\n\nIf you have any questions or would like updated pricing/details, simply reply to this message. No rush!',
    },
  },
  {
    id: 'tpl-offer',
    toolId: 'offer-discount',
    title: { hi: 'सीमित ऑफ़र सूचना (Offer)', en: 'Honest Offer Update' },
    message: {
      hi: 'नमस्ते! इस वीकेंड *[Business Name]* पर *[Product/Service]* पर विशेष छूट उपलब्ध है।\n\nअधिक जानकारी और ऑर्डर के लिए जवाब दें: *INFO*\n\n(यदि आप अपडेट नहीं चाहते, तो *STOP* लिखें।)',
      en: 'Hello! This weekend *[Business Name]* has a special offer on *[Product/Service]*.\n\nReply *INFO* for exact details & availability.\n\n(Reply *STOP* anytime to opt out of updates.)',
    },
  },
  {
    id: 'tpl-thankyou',
    toolId: 'thank-you',
    title: { hi: 'धन्यवाद संदेश (Thank You)', en: 'Order Thank You' },
    message: {
      hi: 'आपका बहुत-बहुत धन्यवाद! *[Business Name]* से ऑर्डर करने के लिए हम आभारी हैं।\n\nआपका अनुभव कैसा रहा? अपने ईमानदार सुझाव हमें यहीं लिखकर बता सकते हैं।',
      en: 'Thank you so much for choosing *[Business Name]*!\n\nWe truly appreciate your trust. Feel free to share your honest feedback or let us know if you need any support.',
    },
  },
  {
    id: 'tpl-reminder',
    toolId: 'appointment-reminder',
    title: { hi: 'अपॉइंटमेंट रिमाइंडर', en: 'Appointment Reminder' },
    message: {
      hi: 'नमस्ते! यह *[Business Name]* की ओर से आपके अपॉइंटमेंट का विनम्र रिमाइंडर है:\n\nतारीख: [Date]\nसमय: [Time]\n\nकन्फ़र्म करने के लिए *YES* या समय बदलने के लिए *RESCHEDULE* लिखें।',
      en: 'Hello! Friendly reminder for your upcoming appointment with *[Business Name]*:\n\nDate: [Date]\nTime: [Time]\n\nReply *YES* to confirm or *RESCHEDULE* if you need another slot.',
    },
  },
  {
    id: 'tpl-bio',
    toolId: 'business-bio',
    title: { hi: 'WhatsApp Business Bio', en: 'Business Bio' },
    message: {
      hi: '[Business Name] | आपकी विश्वसनीय [Service/Product] सेवा। सही जानकारी और समय पर सहायता के लिए अभी मैसेज करें।',
      en: '[Business Name] | Quality [Service/Product] tailored for you. Message us for details, pricing & support.',
    },
  },
];

export type WhatsAppGeneratedResult = {
  openingLine: string;
  mainMessage: string;
  cta: string;
  followUpMessage: string;
  variants: Array<{ label: string; message: string }>;
  statusCaptions: string[];
  complianceTips: string[];
};

export type WhatsAppResultMeta = {
  toolId: WhatsAppToolId;
  toolLabel: string;
  businessName: string;
  productOrService: string;
  targetCustomer: string;
  purpose: string;
  language: WhatsAppLanguage;
  tone: WhatsAppTone;
  length: WhatsAppLength;
};

export function sanitizeWhatsAppPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) return '';
  return digits;
}

export function buildSafeWhatsAppShareUrl(text: string, rawPhone?: string): string {
  const safeText = text.trim().slice(0, 3500);
  const phone = rawPhone ? sanitizeWhatsAppPhone(rawPhone) : '';
  const encoded = encodeURIComponent(safeText);
  return phone
    ? `https://wa.me/${phone}?text=${encoded}`
    : `https://wa.me/?text=${encoded}`;
}

export function formatWhatsAppResultAsMarkdown(
  result: WhatsAppGeneratedResult,
  meta: WhatsAppResultMeta
): string {
  const lines: string[] = [
    `# ${meta.businessName || 'WhatsApp Message'} — ${meta.toolLabel}`,
    '',
    `- **Product / Service:** ${meta.productOrService}`,
    meta.targetCustomer ? `- **Target Customer:** ${meta.targetCustomer}` : '',
    `- **Purpose:** ${meta.purpose}`,
    `- **Language:** ${meta.language === 'hi' ? 'Hindi' : meta.language === 'hinglish' ? 'Hinglish' : 'English'}`,
    `- **Tone:** ${meta.tone}`,
    `- **Length:** ${meta.length.toUpperCase()}`,
    '',
    '## Opening Line',
    result.openingLine,
    '',
    '## Complete WhatsApp Message',
    result.mainMessage,
    '',
  ];

  if (result.cta) {
    lines.push('## Call To Action (CTA)', result.cta, '');
  }

  if (result.followUpMessage) {
    lines.push('## Follow-up Message', result.followUpMessage, '');
  }

  if (result.variants.length > 0) {
    lines.push('## Alternate Message Variants');
    result.variants.forEach((v, idx) => {
      lines.push(`### ${v.label || `Variant ${idx + 1}`}`, v.message, '');
    });
  }

  if (result.statusCaptions.length > 0) {
    lines.push('## WhatsApp Status Captions');
    result.statusCaptions.forEach((cap) => lines.push(`- ${cap}`));
    lines.push('');
  }

  if (result.complianceTips.length > 0) {
    lines.push('## Responsible Marketing Tips');
    result.complianceTips.forEach((tip) => lines.push(`- ${tip}`));
    lines.push('');
  }

  return lines.filter((line, idx, arr) => !(line === '' && arr[idx - 1] === '')).join('\n').trim();
}
