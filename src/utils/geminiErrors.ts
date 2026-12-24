export type RudraGeminiErrorCode =
  | 'COPYRIGHT_RECITATION_BLOCKED'
  | 'SAFETY_CONTENT_BLOCKED'
  | 'GEMINI_AUTH_ERROR'
  | 'GEMINI_RATE_LIMITED'
  | 'GEMINI_BAD_REQUEST'
  | 'GEMINI_EMPTY_RESPONSE'
  | 'GEMINI_SERVER_ERROR'
  | 'AUTH_REQUIRED'
  | 'NETWORK_ERROR';

export interface ClassifiedGeminiError {
  httpStatus: number;
  code: RudraGeminiErrorCode;
  error: string;
  hint?: string;
}

export const COPYRIGHT_RECITATION_HINDI_ERROR =
  'Gemini सुरक्षा फ़िल्टर (Copyright / Recitation Content) के कारण यह अनुरोध पूरा नहीं हो सका। आपका मूल Prompt सुरक्षित है — कृपया इसे नए और मौलिक शब्दों में लिखकर पुनः प्रयास करें।';

export const COPYRIGHT_RECITATION_HINDI_HINT =
  'सुझाव: किसी कॉपीराइट सामग्री, ब्रांडेड टेक्स्ट या मौजूदा कोड की सीधी नकल की जगह अपने ऐप/डिज़ाइन की ज़रूरत अपने नए शब्दों में लिखें।';

export function isCopyrightRecitationText(text: string): boolean {
  const normalized = String(text || '').toLowerCase();
  if (!normalized) return false;
  return (
    normalized.includes('copyright') ||
    normalized.includes('recitation') ||
    normalized.includes('copyright_recitation_blocked')
  );
}

function extractRawErrorInfo(err: unknown): {
  status?: number;
  rawCode?: string;
  rawMessage: string;
  combinedText: string;
} {
  if (typeof err === 'string') {
    const trimmed = err.trim();
    const statusMatch = trimmed.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    return {
      status: statusMatch ? Number(statusMatch[1]) : undefined,
      rawMessage: trimmed,
      combinedText: trimmed,
    };
  }

  if (!err || typeof err !== 'object') {
    const fallback = String(err || '');
    return { rawMessage: fallback, combinedText: fallback };
  }

  const record = err as Record<string, unknown>;
  const nestedError =
    record.error && typeof record.error === 'object'
      ? (record.error as Record<string, unknown>)
      : undefined;
  const cause =
    record.cause && typeof record.cause === 'object'
      ? (record.cause as Record<string, unknown>)
      : undefined;

  const statusCandidate =
    record.status ??
    record.statusCode ??
    nestedError?.code ??
    nestedError?.statusCode ??
    cause?.status ??
    cause?.statusCode;

  let status =
    typeof statusCandidate === 'number' && Number.isFinite(statusCandidate)
      ? statusCandidate
      : undefined;

  const rawCode =
    typeof record.code === 'string'
      ? record.code
      : typeof nestedError?.status === 'string'
        ? nestedError.status
        : undefined;

  const parts: string[] = [];
  for (const val of [
    record.message,
    nestedError?.message,
    nestedError?.status,
    cause?.message,
    record.details,
    record.statusText,
  ]) {
    if (typeof val === 'string' && val.trim()) {
      parts.push(val.trim());
    }
  }

  if (err instanceof Error && err.message && !parts.includes(err.message)) {
    parts.unshift(err.message);
  }

  const rawMessage = parts[0] || 'Unknown Gemini error';
  const combinedText = [rawCode, ...parts].filter(Boolean).join(' | ');

  if (!status) {
    const statusMatch = combinedText.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
    if (statusMatch) {
      status = Number(statusMatch[1]);
    }
  }

  return { status, rawCode, rawMessage, combinedText };
}

export function classifyGeminiApiError(err: unknown): ClassifiedGeminiError {
  const { status, rawCode, rawMessage, combinedText } = extractRawErrorInfo(err);
  const lower = combinedText.toLowerCase();

  if (
    rawCode === 'COPYRIGHT_RECITATION_BLOCKED' ||
    isCopyrightRecitationText(combinedText)
  ) {
    return {
      httpStatus: 400,
      code: 'COPYRIGHT_RECITATION_BLOCKED',
      error: COPYRIGHT_RECITATION_HINDI_ERROR,
      hint: COPYRIGHT_RECITATION_HINDI_HINT,
    };
  }

  if (
    rawCode === 'SAFETY_CONTENT_BLOCKED' ||
    /prohibited_content|safety|block_reason|blocked_reason|harm_category|content_filter/i.test(
      combinedText
    )
  ) {
    return {
      httpStatus: 400,
      code: 'SAFETY_CONTENT_BLOCKED',
      error:
        'Gemini सुरक्षा नीति के कारण यह अनुरोध पूरा नहीं हो सका। कृपया अपने Prompt को सुरक्षित, स्पष्ट और मौलिक शब्दों में लिखकर पुनः प्रयास करें।',
      hint: 'सुझाव: निर्देश को सरल और रचनात्मक शब्दों में लिखकर दोबारा भेजें।',
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    lower.includes('api_key_invalid') ||
    lower.includes('api key not valid') ||
    lower.includes('permission_denied')
  ) {
    return {
      httpStatus: 502,
      code: 'GEMINI_AUTH_ERROR',
      error:
        'सर्वर की Gemini API Key अमान्य या निष्क्रिय है। कृपया Settings > Secrets में GEMINI_API_KEY की जाँच करें।',
    };
  }

  if (
    status === 429 ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota') ||
    lower.includes('rate limit')
  ) {
    return {
      httpStatus: 429,
      code: 'GEMINI_RATE_LIMITED',
      error:
        'Gemini API की सीमा अभी पूरी हो गई है। कृपया कुछ सेकंड रुककर पुनः प्रयास करें।',
    };
  }

  if (
    lower.includes('खाली जवाब') ||
    lower.includes('empty response') ||
    lower.includes('interaction failed')
  ) {
    return {
      httpStatus: 502,
      code: 'GEMINI_EMPTY_RESPONSE',
      error:
        'Gemini से इस बार कोई आउटपुट नहीं मिला। कृपया थोड़ा अधिक स्पष्ट और मौलिक निर्देश लिखकर पुनः प्रयास करें।',
    };
  }

  if (status === 400) {
    return {
      httpStatus: 400,
      code: 'GEMINI_BAD_REQUEST',
      error:
        'Gemini ने यह अनुरोध स्वीकार नहीं किया (400)। कृपया अपना Prompt छोटा, स्पष्ट और नए शब्दों में लिखकर पुनः प्रयास करें।',
      hint: COPYRIGHT_RECITATION_HINDI_HINT,
    };
  }

  return {
    httpStatus: 502,
    code: 'GEMINI_SERVER_ERROR',
    error: `Gemini Server Error: ${rawMessage}`,
  };
}
