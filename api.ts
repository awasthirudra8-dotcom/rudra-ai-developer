import { auth } from '../firebase';
import {
  classifyGeminiApiError,
  COPYRIGHT_RECITATION_HINDI_ERROR,
  COPYRIGHT_RECITATION_HINDI_HINT,
  isCopyrightRecitationText,
  type RudraGeminiErrorCode,
} from './geminiErrors';

export type ChatHistoryTurn = {
  role: 'user' | 'assistant';
  text: string;
};

export class RudraApiError extends Error {
  status?: number;
  code?: RudraGeminiErrorCode | string;
  hint?: string;
  isCopyrightBlocked: boolean;

  constructor(
    message: string,
    options?: {
      status?: number;
      code?: RudraGeminiErrorCode | string;
      hint?: string;
    }
  ) {
    super(message);
    this.name = 'RudraApiError';
    this.status = options?.status;
    this.code = options?.code;
    this.hint = options?.hint;
    this.isCopyrightBlocked =
      options?.code === 'COPYRIGHT_RECITATION_BLOCKED' ||
      isCopyrightRecitationText(message);
  }
}

export function isCopyrightRecitationError(err: unknown): boolean {
  if (err instanceof RudraApiError) {
    return err.isCopyrightBlocked;
  }
  if (err instanceof Error) {
    return isCopyrightRecitationText(err.message);
  }
  if (typeof err === 'string') {
    return isCopyrightRecitationText(err);
  }
  return false;
}

export async function callRudraChatApi(params: {
  message: string;
  feature: string;
  history?: ChatHistoryTurn[];
}): Promise<string> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }

  const token = await currentUser.getIdToken();

  let response: Response;
  try {
    response = await fetch('/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        message: params.message,
        feature: params.feature,
        history: params.history,
      }),
    });
  } catch (networkErr) {
    const detail =
      networkErr instanceof Error ? networkErr.message : 'Network error';
    throw new RudraApiError(`नेटवर्क कनेक्शन त्रुटि: ${detail}`, {
      code: 'NETWORK_ERROR',
    });
  }

  const rawText = await response.text();
  let data: {
    reply?: string;
    message?: string;
    error?: string;
    code?: string;
    hint?: string;
  } | null = null;

  if (rawText) {
    try {
      data = JSON.parse(rawText) as {
        reply?: string;
        message?: string;
        error?: string;
        code?: string;
        hint?: string;
      };
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const rawErrText = data?.error || rawText;
    if (
      data?.code === 'COPYRIGHT_RECITATION_BLOCKED' ||
      isCopyrightRecitationText(rawErrText)
    ) {
      const hasHindiMessage =
        Boolean(data?.error) && /[\u0900-\u097F]/.test(String(data?.error || ''));
      throw new RudraApiError(
        hasHindiMessage ? String(data?.error) : COPYRIGHT_RECITATION_HINDI_ERROR,
        {
          status: response.status || 400,
          code: 'COPYRIGHT_RECITATION_BLOCKED',
          hint: data?.hint || COPYRIGHT_RECITATION_HINDI_HINT,
        }
      );
    }

    if (data?.error) {
      throw new RudraApiError(data.error, {
        status: response.status,
        code: data.code,
        hint: data.hint,
      });
    }

    const cleanSnippet = rawText.replace(/<[^>]+>/g, ' ').trim().slice(0, 180);
    const classified = classifyGeminiApiError({
      status: response.status,
      message: cleanSnippet || `HTTP ${response.status}`,
    });
    throw new RudraApiError(
      cleanSnippet && classified.code === 'GEMINI_SERVER_ERROR'
        ? `Server Error (${response.status}): ${cleanSnippet}`
        : classified.error,
      {
        status: response.status,
        code: classified.code,
        hint: classified.hint,
      }
    );
  }

  const reply = data?.reply || data?.message;
  if (!reply) {
    throw new RudraApiError('Gemini API से खाली उत्तर प्राप्त हुआ।', {
      code: 'GEMINI_EMPTY_RESPONSE',
    });
  }

  return reply;
}

export type ImageGenStatusInfo = {
  enabled: boolean;
  apiKeyConfigured: boolean;
  available: boolean;
  defaultModel: 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3';
  allowedModels: Array<'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3'>;
  tier: 'free' | 'pro' | 'business';
  used: number;
  limit: number;
  remaining: number;
  freeDailyLimit: number;
  paidDailyLimit: number;
  resetAt: string;
  scope: 'server-session';
  reason?: string;
};

export type DesignUsageInfo = {
  tier: 'free' | 'pro' | 'business';
  used: number;
  limit: number;
  remaining: number;
  resetAt: string;
  scope: 'server-session';
  imageGenerationAvailable: boolean;
  imageGen?: ImageGenStatusInfo;
};

export type DesignGenerateRequest = {
  designType: 'logo' | 'social' | 'instagram' | 'youtube' | 'promo' | 'festival';
  language: 'hi' | 'en';
  prompt: string;
  brandName?: string;
  tagline?: string;
  offerBadge?: string;
  ctaText?: string;
  primaryColor?: string;
  accentColor?: string;
};

export type DesignGenerateResponse = {
  design: {
    headline: string;
    subheadline: string;
    badgeText: string;
    ctaText: string;
    hashtags: string[];
    layoutStyle:
      | 'center-spotlight'
      | 'bold-split'
      | 'editorial'
      | 'minimal-frame'
      | 'diagonal-accent';
    decorativeMotif:
      | 'geometric'
      | 'radial'
      | 'grid'
      | 'festive'
      | 'spotlight'
      | 'waves';
    palette: {
      bgStart: string;
      bgEnd: string;
      primary: string;
      accent: string;
      textPrimary: string;
      textSecondary: string;
    };
    logoSvg: string;
    designNotes: string;
    svgFallbackUsed: boolean;
  };
  usage: DesignUsageInfo;
};

export async function fetchDesignUsage(): Promise<DesignUsageInfo> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  const response = await fetch('/api/design/usage', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const text = await response.text();
  let data: (DesignUsageInfo & { error?: string }) | null = null;
  try {
    data = text ? (JSON.parse(text) as DesignUsageInfo & { error?: string }) : null;
  } catch {
    data = null;
  }
  if (!response.ok || !data || typeof data.limit !== 'number') {
    throw new RudraApiError(data?.error || 'Usage limit लोड नहीं हो सका।', {
      status: response.status,
    });
  }
  return data;
}

export async function generatePosterLogoDesign(
  payload: DesignGenerateRequest
): Promise<DesignGenerateResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }

  const token = await currentUser.getIdToken();
  let response: Response;
  try {
    response = await fetch('/api/design/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (networkErr) {
    const detail = networkErr instanceof Error ? networkErr.message : 'Network error';
    throw new RudraApiError(`नेटवर्क कनेक्शन त्रुटि: ${detail}`, {
      code: 'NETWORK_ERROR',
    });
  }

  const rawText = await response.text();
  let data:
    | (Partial<DesignGenerateResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      })
    | null = null;

  if (rawText) {
    try {
      data = JSON.parse(rawText) as Partial<DesignGenerateResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      };
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const rawErrText = data?.error || rawText;
    if (
      data?.code === 'COPYRIGHT_RECITATION_BLOCKED' ||
      isCopyrightRecitationText(rawErrText)
    ) {
      throw new RudraApiError(
        data?.error || COPYRIGHT_RECITATION_HINDI_ERROR,
        {
          status: response.status || 400,
          code: 'COPYRIGHT_RECITATION_BLOCKED',
          hint: data?.hint || COPYRIGHT_RECITATION_HINDI_HINT,
        }
      );
    }
    throw new RudraApiError(
      data?.error || `Server Error (${response.status})`,
      {
        status: response.status,
        code: data?.code,
        hint: data?.hint,
      }
    );
  }

  if (!data?.design || !data?.usage) {
    throw new RudraApiError('Gemini डिज़ाइन रिस्पॉन्स अधूरा प्राप्त हुआ।', {
      code: 'GEMINI_EMPTY_RESPONSE',
    });
  }

  return data as DesignGenerateResponse;
}

export type GenerateAiImageRequest = {
  prompt: string;
  category:
    | 'text-to-image'
    | 'business-promo'
    | 'poster-background'
    | 'youtube-thumbnail'
    | 'instagram-creative'
    | 'festival-offer';
  aspectRatio: '1:1' | '4:5' | '16:9' | '9:16';
  model: 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3';
  imageSize?: '1K' | '2K' | '4K';
};

export type GenerateAiImageResponse = {
  imageDataUrl: string;
  mimeType: string;
  model: string;
  aspectRatio: string;
  imageSize: string;
  imageGen: ImageGenStatusInfo;
};

export async function fetchImageGenStatus(): Promise<ImageGenStatusInfo> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  const response = await fetch('/api/design/image-status', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await response.text();
  let data: (ImageGenStatusInfo & { error?: string }) | null = null;
  try {
    data = text ? (JSON.parse(text) as ImageGenStatusInfo & { error?: string }) : null;
  } catch {
    data = null;
  }
  if (!response.ok || !data || typeof data.enabled !== 'boolean') {
    throw new RudraApiError(data?.error || 'AI Image स्थिति लोड नहीं हो सकी।', {
      status: response.status,
    });
  }
  return data;
}

export async function generateRealAiImage(
  payload: GenerateAiImageRequest
): Promise<GenerateAiImageResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  let response: Response;
  try {
    response = await fetch('/api/design/generate-image', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (networkErr) {
    const detail = networkErr instanceof Error ? networkErr.message : 'Network error';
    throw new RudraApiError(`नेटवर्क कनेक्शन त्रुटि: ${detail}`, {
      code: 'NETWORK_ERROR',
    });
  }

  const rawText = await response.text();
  let data:
    | (Partial<GenerateAiImageResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      })
    | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Partial<GenerateAiImageResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      };
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    throw new RudraApiError(
      data?.error || `Server Error (${response.status})`,
      {
        status: response.status,
        code: data?.code,
        hint: data?.hint,
      }
    );
  }

  if (!data?.imageDataUrl || !data?.imageGen) {
    throw new RudraApiError('सर्वर से इमेज डेटा प्राप्त नहीं हुआ।', {
      code: 'EMPTY_IMAGE',
    });
  }
  return data as GenerateAiImageResponse;
}

export type SocialUsageInfo = {
  tier: 'free' | 'pro' | 'business';
  used: number;
  limit: number;
  remaining: number;
  tiers: {
    free: number;
    pro: number;
    business: number;
  };
  resetAt: string;
  scope: 'server-session';
  billingActive: boolean;
};

export type SocialGenerateRequest = {
  format:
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
  topic: string;
  brandName?: string;
  audience: 'students' | 'creators' | 'professionals' | 'business-owners' | 'general';
  category:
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
  language: 'hi' | 'en' | 'hinglish';
  length: 'short' | 'medium' | 'long';
  extraDetails?: string;
};

export type SocialGenerateResponse = {
  content: {
    title: string;
    description: string;
    hook: string;
    viralHooks: string[];
    mainContent: string;
    scenes: Array<{
      timeRange: string;
      visual: string;
      dialogue: string;
    }>;
    voiceover: string;
    cta: string;
    hashtags: string[];
    whatsappVariations: string[];
    tips: string[];
  };
  usage: SocialUsageInfo;
};

export async function fetchSocialUsage(): Promise<SocialUsageInfo> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  const response = await fetch('/api/social/usage', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await response.text();
  let data: (SocialUsageInfo & { error?: string }) | null = null;
  try {
    data = text ? (JSON.parse(text) as SocialUsageInfo & { error?: string }) : null;
  } catch {
    data = null;
  }
  if (!response.ok || !data || typeof data.limit !== 'number') {
    throw new RudraApiError(data?.error || 'Usage limit जानकारी लोड नहीं हो सकी।', {
      status: response.status,
    });
  }
  return data;
}

export async function generateSocialContent(
  payload: SocialGenerateRequest
): Promise<SocialGenerateResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  let response: Response;
  try {
    response = await fetch('/api/social/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (networkErr) {
    const detail = networkErr instanceof Error ? networkErr.message : 'Network error';
    throw new RudraApiError(`नेटवर्क कनेक्शन त्रुटि: ${detail}`, {
      code: 'NETWORK_ERROR',
    });
  }

  const rawText = await response.text();
  let data:
    | (Partial<SocialGenerateResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      })
    | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Partial<SocialGenerateResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      };
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const rawErrText = data?.error || rawText;
    if (
      data?.code === 'COPYRIGHT_RECITATION_BLOCKED' ||
      isCopyrightRecitationText(rawErrText)
    ) {
      throw new RudraApiError(
        data?.error || COPYRIGHT_RECITATION_HINDI_ERROR,
        {
          status: response.status || 400,
          code: 'COPYRIGHT_RECITATION_BLOCKED',
          hint: data?.hint || COPYRIGHT_RECITATION_HINDI_HINT,
        }
      );
    }
    throw new RudraApiError(data?.error || `Server Error (${response.status})`, {
      status: response.status,
      code: data?.code,
      hint: data?.hint,
    });
  }

  if (!data?.content || !data?.usage) {
    throw new RudraApiError('Gemini कंटेंट रिस्पॉन्स अधूरा प्राप्त हुआ।', {
      code: 'GEMINI_EMPTY_RESPONSE',
    });
  }

  return data as SocialGenerateResponse;
}

export type BusinessUsageInfo = {
  tier: 'free' | 'pro' | 'business';
  used: number;
  limit: number;
  remaining: number;
  tiers: {
    free: number;
    pro: number;
    business: number;
  };
  resetAt: string;
  scope: 'server-session';
  billingActive: boolean;
};

export type BusinessGenerateRequest = {
  toolId:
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
  businessIdea: string;
  category:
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
  businessType:
    | 'online'
    | 'offline-local'
    | 'hybrid'
    | 'service-agency'
    | 'product-ecommerce'
    | 'digital-product';
  budget: 'under-10k' | '10k-50k' | '50k-2l' | '2l-10l' | 'above-10l';
  location?: string;
  targetAudience?: string;
  level: 'beginner' | 'advanced';
  language: 'hi' | 'hinglish' | 'en';
  extraNotes?: string;
};

export type BusinessGenerateResponse = {
  result: {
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
  usage: BusinessUsageInfo;
};

export async function fetchBusinessUsage(): Promise<BusinessUsageInfo> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  const response = await fetch('/api/business/usage', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await response.text();
  let data: (BusinessUsageInfo & { error?: string }) | null = null;
  try {
    data = text ? (JSON.parse(text) as BusinessUsageInfo & { error?: string }) : null;
  } catch {
    data = null;
  }
  if (!response.ok || !data || typeof data.limit !== 'number') {
    throw new RudraApiError(data?.error || 'Usage limit जानकारी लोड नहीं हो सकी।', {
      status: response.status,
    });
  }
  return data;
}

export async function generateBusinessContent(
  payload: BusinessGenerateRequest
): Promise<BusinessGenerateResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  let response: Response;
  try {
    response = await fetch('/api/business/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (networkErr) {
    const detail = networkErr instanceof Error ? networkErr.message : 'Network error';
    throw new RudraApiError(`नेटवर्क कनेक्शन त्रुटि: ${detail}`, {
      code: 'NETWORK_ERROR',
    });
  }

  const rawText = await response.text();
  let data:
    | (Partial<BusinessGenerateResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      })
    | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Partial<BusinessGenerateResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      };
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const rawErrText = data?.error || rawText;
    if (
      data?.code === 'COPYRIGHT_RECITATION_BLOCKED' ||
      isCopyrightRecitationText(rawErrText)
    ) {
      throw new RudraApiError(
        data?.error || COPYRIGHT_RECITATION_HINDI_ERROR,
        {
          status: response.status || 400,
          code: 'COPYRIGHT_RECITATION_BLOCKED',
          hint: data?.hint || COPYRIGHT_RECITATION_HINDI_HINT,
        }
      );
    }
    throw new RudraApiError(data?.error || `Server Error (${response.status})`, {
      status: response.status,
      code: data?.code,
      hint: data?.hint,
    });
  }

  if (!data?.result || !data?.usage) {
    throw new RudraApiError('Gemini Business रिस्पॉन्स अधूरा प्राप्त हुआ।', {
      code: 'GEMINI_EMPTY_RESPONSE',
    });
  }

  return data as BusinessGenerateResponse;
}

export type WhatsAppUsageInfo = {
  tier: 'free' | 'pro' | 'business';
  used: number;
  limit: number;
  remaining: number;
  tiers: {
    free: number;
    pro: number;
    business: number;
  };
  resetAt: string;
  scope: 'server-session';
  billingActive: boolean;
};

export type WhatsAppGenerateRequest = {
  toolId:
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
  businessName: string;
  productOrService: string;
  targetCustomer?: string;
  purpose: string;
  customerQuery?: string;
  language: 'hi' | 'hinglish' | 'en';
  tone: 'professional' | 'friendly' | 'attractive' | 'emotional';
  length: 'short' | 'medium' | 'long';
};

export type WhatsAppGenerateResponse = {
  result: {
    openingLine: string;
    mainMessage: string;
    cta: string;
    followUpMessage: string;
    variants: Array<{ label: string; message: string }>;
    statusCaptions: string[];
    complianceTips: string[];
  };
  usage: WhatsAppUsageInfo;
};

export async function fetchWhatsAppUsage(): Promise<WhatsAppUsageInfo> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  const response = await fetch('/api/whatsapp/usage', {
    method: 'GET',
    headers: { Authorization: `Bearer ${token}` },
  });
  const text = await response.text();
  let data: (WhatsAppUsageInfo & { error?: string }) | null = null;
  try {
    data = text ? (JSON.parse(text) as WhatsAppUsageInfo & { error?: string }) : null;
  } catch {
    data = null;
  }
  if (!response.ok || !data || typeof data.limit !== 'number') {
    throw new RudraApiError(data?.error || 'Usage limit जानकारी लोड नहीं हो सकी।', {
      status: response.status,
    });
  }
  return data;
}

export async function generateWhatsAppMessage(
  payload: WhatsAppGenerateRequest
): Promise<WhatsAppGenerateResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  let response: Response;
  try {
    response = await fetch('/api/whatsapp/generate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (networkErr) {
    const detail = networkErr instanceof Error ? networkErr.message : 'Network error';
    throw new RudraApiError(`नेटवर्क कनेक्शन त्रुटि: ${detail}`, {
      code: 'NETWORK_ERROR',
    });
  }

  const rawText = await response.text();
  let data:
    | (Partial<WhatsAppGenerateResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      })
    | null = null;
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Partial<WhatsAppGenerateResponse> & {
        error?: string;
        code?: string;
        hint?: string;
      };
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const rawErrText = data?.error || rawText;
    if (
      data?.code === 'COPYRIGHT_RECITATION_BLOCKED' ||
      isCopyrightRecitationText(rawErrText)
    ) {
      throw new RudraApiError(
        data?.error || COPYRIGHT_RECITATION_HINDI_ERROR,
        {
          status: response.status || 400,
          code: 'COPYRIGHT_RECITATION_BLOCKED',
          hint: data?.hint || COPYRIGHT_RECITATION_HINDI_HINT,
        }
      );
    }
    throw new RudraApiError(data?.error || `Server Error (${response.status})`, {
      status: response.status,
      code: data?.code,
      hint: data?.hint,
    });
  }

  if (!data?.result || !data?.usage) {
    throw new RudraApiError('Gemini WhatsApp रिस्पॉन्स अधूरा प्राप्त हुआ।', {
      code: 'GEMINI_EMPTY_RESPONSE',
    });
  }

  return data as WhatsAppGenerateResponse;
}

// ---- Phase 6: SaaS Plans, AI Credit Wallet, Payment Prep & Admin APIs ----

export type SaasPlanTier = 'free' | 'pro' | 'business';
export type SaasRole = 'user' | 'admin';
export type SaasSubscriptionStatus = 'active' | 'expired' | 'cancelled' | 'inactive';
export type SaasModuleKey = 'chat' | 'poster' | 'image' | 'social' | 'business' | 'whatsapp';

export type SaasPlanConfig = {
  id: SaasPlanTier;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  currency: 'INR';
  isProposedPricing: boolean;
  monthlyCredits: number;
  dailyLimit: number;
  moduleDailyLimits: Record<SaasModuleKey, number>;
  features: string[];
  badge: string;
  activeForCheckout: boolean;
  updatedAt: string;
  updatedBy: string;
};

export type SaasCreditTransaction = {
  id: string;
  uid: string;
  email: string;
  type: 'grant' | 'debit' | 'refund' | 'admin_adjust' | 'plan_renewal' | 'payment_credit';
  amount: number;
  balanceAfter: number;
  module?: SaasModuleKey;
  feature?: string;
  reason: string;
  status: 'completed' | 'reserved' | 'refunded';
  refId?: string;
  actorUid?: string;
  createdAt: string;
};

export type SaasPaymentStatus = {
  paymentsEnabled: boolean;
  flagEnabled: boolean;
  provider: string;
  keyIdConfigured: boolean;
  keySecretConfigured: boolean;
  webhookSecretConfigured: boolean;
  currency: 'INR';
  mode: 'active' | 'preparation-only';
  message: string;
};

export type SaasWalletSnapshot = {
  user: {
    uid: string;
    email: string;
    emailVerified: boolean;
    displayName: string;
    role: SaasRole;
    createdAt: string;
    lastSeenAt: string;
  };
  isAdmin: boolean;
  adminHint?: string;
  wallet: {
    balance: number;
    lifetimeGranted: number;
    lifetimeUsed: number;
    lifetimeRefunded: number;
    updatedAt: string;
  };
  subscription: {
    planId: SaasPlanTier;
    planName: string;
    status: SaasSubscriptionStatus;
    billingCycle: 'monthly';
    startedAt: string;
    expiresAt: string | null;
    source: 'default-free' | 'admin-grant' | 'verified-payment';
    autoRenew: boolean;
    monthlyPriceInr: number;
    monthlyCredits: number;
    dailyLimit: number;
    moduleDailyLimits: Record<SaasModuleKey, number>;
    updatedAt: string;
  };
  usageToday: {
    dayKey: string;
    resetAt: string;
    total: number;
    limit: number;
    remaining: number;
    creditsUsed: number;
    byModule: Partial<Record<SaasModuleKey, number>>;
  };
  totalGenerations: number;
  byModuleTotal: Record<SaasModuleKey, number>;
  creditCosts: Record<SaasModuleKey, number>;
  transactions: SaasCreditTransaction[];
  paymentsStatus: SaasPaymentStatus;
};

export type SaasPlansResponse = {
  plans: SaasPlanConfig[];
  creditCosts: Record<SaasModuleKey, number>;
  paymentsStatus: SaasPaymentStatus;
};

export type SaasActivityEvent = {
  id: string;
  type: string;
  actorUid: string;
  targetUid?: string;
  summary: string;
  createdAt: string;
};

export type SaasAdminOverview = {
  totalUsers: number;
  freeUsers: number;
  proUsers: number;
  businessUsers: number;
  activePaidSubscriptions: number;
  expiredSubscriptions: number;
  totalGenerations: number;
  totalCreditsInCirculation: number;
  totalCreditsUsed: number;
  dailyStats: Array<{ dayKey: string; generations: number; creditsUsed: number }>;
  plans: SaasPlanConfig[];
  recentActivity: SaasActivityEvent[];
  paymentsStatus: SaasPaymentStatus;
  persistenceAvailable: boolean;
};

export type SaasAdminUserRow = {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string;
  role: SaasRole;
  createdAt: string;
  lastSeenAt: string;
  wallet: {
    balance: number;
    lifetimeGranted: number;
    lifetimeUsed: number;
    lifetimeRefunded: number;
    updatedAt: string;
  };
  subscription: {
    planId: SaasPlanTier;
    status: SaasSubscriptionStatus;
    billingCycle: 'monthly';
    startedAt: string;
    expiresAt: string | null;
    source: string;
    autoRenew: boolean;
    updatedAt: string;
  };
  totalGenerations: number;
};

async function authFetchJson<T>(
  url: string,
  init?: RequestInit,
  forceRefreshToken = false
): Promise<T> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken(forceRefreshToken);
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      Authorization: `Bearer ${token}`,
      ...(init?.headers || {}),
    },
  });
  const text = await response.text();
  let data: (T & { error?: string; code?: string; hint?: string }) | null = null;
  try {
    data = text ? (JSON.parse(text) as T & { error?: string; code?: string; hint?: string }) : null;
  } catch {
    data = null;
  }
  if (!response.ok || !data) {
    throw new RudraApiError(data?.error || `Server Error (${response.status})`, {
      status: response.status,
      code: data?.code,
      hint: data?.hint,
    });
  }
  return data;
}

export async function fetchPublicPlans(): Promise<SaasPlansResponse> {
  const response = await fetch('/api/plans', { method: 'GET' });
  const data = (await response.json()) as SaasPlansResponse & { error?: string };
  if (!response.ok || !Array.isArray(data.plans)) {
    throw new RudraApiError(data?.error || 'Plans लोड नहीं हो सके।', {
      status: response.status,
    });
  }
  return data;
}

export async function fetchMyWallet(forceRefreshToken = false): Promise<SaasWalletSnapshot> {
  return authFetchJson<SaasWalletSnapshot>(
    '/api/wallet/me',
    { method: 'GET' },
    forceRefreshToken
  );
}

export async function fetchAdminOverview(): Promise<SaasAdminOverview> {
  return authFetchJson<SaasAdminOverview>('/api/admin/overview', { method: 'GET' });
}

export async function fetchAdminUsers(params?: {
  search?: string;
  plan?: string;
}): Promise<{ users: SaasAdminUserRow[] }> {
  const qs = new URLSearchParams();
  if (params?.search) qs.set('search', params.search);
  if (params?.plan && params.plan !== 'all') qs.set('plan', params.plan);
  const query = qs.toString() ? `?${qs.toString()}` : '';
  return authFetchJson<{ users: SaasAdminUserRow[] }>(`/api/admin/users${query}`, {
    method: 'GET',
  });
}

export async function fetchAdminTransactions(
  limit = 100
): Promise<{ transactions: SaasCreditTransaction[] }> {
  return authFetchJson<{ transactions: SaasCreditTransaction[] }>(
    `/api/admin/transactions?limit=${encodeURIComponent(String(limit))}`,
    { method: 'GET' }
  );
}

export async function adminUpdatePlan(
  planId: SaasPlanTier,
  patch: {
    name?: string;
    tagline?: string;
    monthlyPriceInr?: number;
    monthlyCredits?: number;
    dailyLimit?: number;
  }
): Promise<{ plan: SaasPlanConfig; plans: SaasPlanConfig[] }> {
  return authFetchJson<{ plan: SaasPlanConfig; plans: SaasPlanConfig[] }>(
    `/api/admin/plans/${encodeURIComponent(planId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
}

export async function adminAdjustCredits(
  targetUid: string,
  amount: number,
  reason: string
): Promise<unknown> {
  return authFetchJson(`/api/admin/users/${encodeURIComponent(targetUid)}/credits`, {
    method: 'POST',
    body: JSON.stringify({ amount, reason }),
  });
}

export async function adminUpdateSubscription(
  targetUid: string,
  payload: {
    planId: SaasPlanTier;
    status?: SaasSubscriptionStatus;
    durationDays?: number;
    grantPlanCredits?: boolean;
    note?: string;
  }
): Promise<unknown> {
  return authFetchJson(`/api/admin/users/${encodeURIComponent(targetUid)}/subscription`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function adminUpdateRole(
  targetUid: string,
  role: SaasRole
): Promise<unknown> {
  return authFetchJson(`/api/admin/users/${encodeURIComponent(targetUid)}/role`, {
    method: 'POST',
    body: JSON.stringify({ role }),
  });
}

export async function downloadAdminSourceZip(): Promise<{
  filename: string;
  fileCount: number;
  skippedCount: number;
}> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new RudraApiError('कृपया पहले Firebase से Login करें।', {
      status: 401,
      code: 'AUTH_REQUIRED',
    });
  }
  const token = await currentUser.getIdToken();
  const response = await fetch('/api/admin/export-source-zip', {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!response.ok) {
    let message = `Export failed (${response.status})`;
    try {
      const data = (await response.json()) as { error?: string };
      if (data?.error) message = data.error;
    } catch {
      // Ignore JSON parse errors on non-JSON failure responses
    }
    throw new RudraApiError(message, { status: response.status });
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const nameMatch = /filename="([^"]+)"/.exec(disposition);
  const filename = nameMatch?.[1] || 'rudra-ai-source-safe.zip';
  const fileCount = Number(response.headers.get('X-Export-File-Count') || '0');
  const skippedCount = Number(response.headers.get('X-Export-Skipped-Count') || '0');

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);

  return { filename, fileCount, skippedCount };
}

