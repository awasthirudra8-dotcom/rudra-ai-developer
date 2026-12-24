export const LEAD_STATUSES = [
  'new',
  'contacted',
  'interested',
  'follow-up',
  'converted',
  'lost',
] as const;

export type LeadStatus = (typeof LEAD_STATUSES)[number];

export const LEAD_SOURCES = [
  'whatsapp',
  'instagram',
  'facebook',
  'website',
  'referral',
  'walk-in',
  'call',
  'other',
] as const;

export type LeadSource = (typeof LEAD_SOURCES)[number];

export type LocalizedLabel = {
  hi: string;
  en: string;
};

export const LEAD_STATUS_LABELS: Record<LeadStatus, LocalizedLabel> = {
  new: { hi: 'नया (New)', en: 'New' },
  contacted: { hi: 'संपर्क किया', en: 'Contacted' },
  interested: { hi: 'इच्छुक (Interested)', en: 'Interested' },
  'follow-up': { hi: 'फ़ॉलो-अप', en: 'Follow-up' },
  converted: { hi: 'कन्वर्टेड', en: 'Converted' },
  lost: { hi: 'लॉस्ट / बंद', en: 'Lost' },
};

export const LEAD_SOURCE_LABELS: Record<LeadSource, LocalizedLabel> = {
  whatsapp: { hi: 'WhatsApp', en: 'WhatsApp' },
  instagram: { hi: 'Instagram', en: 'Instagram' },
  facebook: { hi: 'Facebook', en: 'Facebook' },
  website: { hi: 'Website', en: 'Website' },
  referral: { hi: 'रेफ़रल (Referral)', en: 'Referral' },
  'walk-in': { hi: 'वॉक-इन (Walk-in)', en: 'Walk-in' },
  call: { hi: 'फ़ोन कॉल (Call)', en: 'Phone Call' },
  other: { hi: 'अन्य (Other)', en: 'Other' },
};

export type LeadInput = {
  name: string;
  mobile: string;
  email: string;
  city: string;
  profession: string;
  source: LeadSource;
  status: LeadStatus;
  followUpDate: string; // YYYY-MM-DD or ''
  notes: string;
};

export type LeadRecord = LeadInput & {
  id: string;
  ownerUid: string;
  createdAtMs: number;
  updatedAtMs: number;
};

export type FollowUpBucket = 'none' | 'overdue' | 'today' | 'tomorrow' | 'upcoming';

export type LeadValidationErrors = Partial<Record<keyof LeadInput, LocalizedLabel>>;

export type MobileValidationResult =
  | { valid: true; display: string; waDigits: string }
  | { valid: false; error: LocalizedLabel };

export const EMPTY_LEAD_INPUT: LeadInput = {
  name: '',
  mobile: '',
  email: '',
  city: '',
  profession: '',
  source: 'whatsapp',
  status: 'new',
  followUpDate: '',
  notes: '',
};

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const SIMPLE_EMAIL_REGEX =
  /^(?!.*\.\.)(?=[^@]{1,64}@)[A-Za-z0-9!#$%&'*+\/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+\/=?^_`{|}~-]+)*@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)+[A-Za-z0-9][A-Za-z0-9-]{0,61}[A-Za-z0-9]$/;
const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;
const FORMULA_PREFIX_REGEX = /^[=+\-@\t\r]/;

export function isValidLeadId(id: string): boolean {
  return typeof id === 'string' && VALID_ID_REGEX.test(id);
}

export function isLeadStatus(value: unknown): value is LeadStatus {
  return typeof value === 'string' && (LEAD_STATUSES as readonly string[]).includes(value);
}

export function isLeadSource(value: unknown): value is LeadSource {
  return typeof value === 'string' && (LEAD_SOURCES as readonly string[]).includes(value);
}

/**
 * Validates Indian (10-digit starting 6-9, or +91/91 prefixed) and international E.164 numbers (8-15 digits).
 * Rejects letters, scripts, short strings, and obviously fake repeated digits.
 */
export function validateMobileNumber(raw: string): MobileValidationResult {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: {
        hi: 'मोबाइल नंबर आवश्यक है।',
        en: 'Mobile number is required.',
      },
    };
  }

  // Allow only digits, optional leading +, spaces, hyphens, parentheses
  if (!/^\+?[\d\s\-()]+$/.test(trimmed)) {
    return {
      valid: false,
      error: {
        hi: 'केवल अंक, +, स्पेस या डैश (-) लिखें।',
        en: 'Use only digits, +, spaces, hyphens, or parentheses.',
      },
    };
  }

  // Reject multiple plus signs or plus not at start
  const plusIndex = trimmed.indexOf('+');
  if (plusIndex > 0 || trimmed.indexOf('+', plusIndex + 1) !== -1) {
    return {
      valid: false,
      error: {
        hi: 'अमान्य देश कोड प्रारूप। उदाहरण: +91 9876543210',
        en: 'Invalid country code format. Example: +91 9876543210',
      },
    };
  }

  const digits = trimmed.replace(/\D/g, '');

  if (digits.length < 8 || digits.length > 15) {
    return {
      valid: false,
      error: {
        hi: 'कृपया सही मोबाइल नंबर लिखें (10 अंक भारतीय या 8–15 अंक अंतरराष्ट्रीय)।',
        en: 'Enter a valid mobile number (10-digit Indian or 8–15 digit international).',
      },
    };
  }

  if (/^(\d)\1+$/.test(digits)) {
    return {
      valid: false,
      error: {
        hi: 'कृपया वास्तविक मोबाइल नंबर दर्ज करें।',
        en: 'Please enter a valid phone number.',
      },
    };
  }

  // Case 1: Standard 10-digit Indian mobile (starts with 6-9)
  if (!trimmed.startsWith('+') && digits.length === 10) {
    if (/^[6-9]\d{9}$/.test(digits)) {
      return {
        valid: true,
        display: digits,
        waDigits: `91${digits}`,
      };
    }
    return {
      valid: false,
      error: {
        hi: 'भारतीय 10-अंकीय नंबर 6, 7, 8 या 9 से शुरू होना चाहिए (अन्य देश के लिए +कोड जोड़ें)।',
        en: '10-digit Indian numbers must start with 6–9 (include +country code for international numbers).',
      },
    };
  }

  // Case 2: Leading 0 + 10-digit Indian mobile (e.g. 09876543210)
  if (!trimmed.startsWith('+') && digits.length === 11 && /^0[6-9]\d{9}$/.test(digits)) {
    const ten = digits.slice(1);
    return {
      valid: true,
      display: ten,
      waDigits: `91${ten}`,
    };
  }

  // Case 3: India 91 prefix + 10-digit mobile
  if (digits.length === 12 && digits.startsWith('91')) {
    const ten = digits.slice(2);
    if (/^[6-9]\d{9}$/.test(ten)) {
      return {
        valid: true,
        display: `+91 ${ten}`,
        waDigits: digits,
      };
    }
    return {
      valid: false,
      error: {
        hi: '+91 के बाद सही 10-अंकीय भारतीय मोबाइल नंबर लिखें।',
        en: 'Enter a valid 10-digit Indian mobile number after +91.',
      },
    };
  }

  // Case 4: International E.164 (must start with non-zero country code)
  if (trimmed.startsWith('+') && /^[1-9]\d{7,14}$/.test(digits)) {
    return {
      valid: true,
      display: `+${digits}`,
      waDigits: digits,
    };
  }

  if (!trimmed.startsWith('+') && digits.length >= 11 && /^[1-9]\d{10,14}$/.test(digits)) {
    return {
      valid: true,
      display: `+${digits}`,
      waDigits: digits,
    };
  }

  return {
    valid: false,
    error: {
      hi: 'कृपया सही मोबाइल नंबर दर्ज करें। उदाहरण: 9876543210 या +91 9876543210',
      en: 'Enter a valid mobile number. Example: 9876543210 or +91 9876543210',
    },
  };
}

export function normalizeMobileForWhatsApp(raw: string): string | null {
  const result = validateMobileNumber(raw);
  return result.valid ? result.waDigits : null;
}

export function validateEmailOptional(raw: string): boolean {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return true;
  if (trimmed.length > 160) return false;
  return SIMPLE_EMAIL_REGEX.test(trimmed);
}

export function validateFollowUpDate(raw: string): boolean {
  const trimmed = String(raw ?? '').trim();
  if (!trimmed) return true;
  const match = ISO_DATE_REGEX.exec(trimmed);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function cleanSingleLine(raw: string, maxLen: number): string {
  return String(raw ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, maxLen);
}

export function validateLeadInput(input: LeadInput): {
  valid: boolean;
  errors: LeadValidationErrors;
  normalized: LeadInput;
} {
  const errors: LeadValidationErrors = {};

  const name = cleanSingleLine(input.name, 120);
  if (!name) {
    errors.name = {
      hi: 'लीड का नाम लिखना आवश्यक है।',
      en: 'Lead name is required.',
    };
  }

  const mobileCheck = validateMobileNumber(input.mobile);
  let mobileDisplay = String(input.mobile ?? '').trim().slice(0, 20);
  if (!mobileCheck.valid) {
    errors.mobile = mobileCheck.error;
  } else {
    mobileDisplay = mobileCheck.display;
  }

  const email = cleanSingleLine(input.email, 160);
  if (!validateEmailOptional(email)) {
    errors.email = {
      hi: 'कृपया सही ईमेल पता लिखें या खाली छोड़ें।',
      en: 'Enter a valid email address or leave it empty.',
    };
  }

  const city = cleanSingleLine(input.city, 100);
  const profession = cleanSingleLine(input.profession, 120);

  const source: LeadSource = isLeadSource(input.source) ? input.source : 'other';
  const status: LeadStatus = isLeadStatus(input.status) ? input.status : 'new';

  const followUpDate = cleanSingleLine(input.followUpDate, 20);
  if (!validateFollowUpDate(followUpDate)) {
    errors.followUpDate = {
      hi: 'सही तारीख चुनें (YYYY-MM-DD)।',
      en: 'Select a valid date (YYYY-MM-DD).',
    };
  }

  const notes = String(input.notes ?? '').trim().slice(0, 2000);

  const normalized: LeadInput = {
    name,
    mobile: mobileDisplay,
    email,
    city,
    profession,
    source,
    status,
    followUpDate,
    notes,
  };

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    normalized,
  };
}

/**
 * Builds a strictly safe one-to-one WhatsApp click-to-chat URL (no bulk automation).
 */
export function buildSafeWhatsAppUrl(mobile: string, message?: string): string | null {
  const digits = normalizeMobileForWhatsApp(mobile);
  if (!digits) return null;
  const base = `https://wa.me/${digits}`;
  const trimmedMsg = String(message ?? '').trim().slice(0, 1500);
  if (!trimmedMsg) return base;
  return `${base}?text=${encodeURIComponent(trimmedMsg)}`;
}

/**
 * Escapes a CSV cell and neutralizes spreadsheet formula injection (Excel / Google Sheets / LibreOffice).
 * Values starting with =, +, -, @, tab, or CR are prefixed with a leading single quote (').
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const startsDangerous =
    FORMULA_PREFIX_REGEX.test(normalized) || FORMULA_PREFIX_REGEX.test(normalized.trimStart());
  const safeValue = startsDangerous ? `'${normalized}` : normalized;
  const escapedQuotes = safeValue.replace(/"/g, '""');
  return `"${escapedQuotes}"`;
}

export function buildLeadsCsv(leads: LeadRecord[]): string {
  const headers = [
    'Name',
    'Mobile',
    'Email',
    'City',
    'Profession',
    'Source',
    'Status',
    'Follow-up Date',
    'Notes',
    'Created At',
    'Updated At',
  ];

  const rows = leads.map((lead) => [
    lead.name,
    lead.mobile,
    lead.email,
    lead.city,
    lead.profession,
    LEAD_SOURCE_LABELS[lead.source]?.en ?? lead.source,
    LEAD_STATUS_LABELS[lead.status]?.en ?? lead.status,
    lead.followUpDate,
    lead.notes,
    lead.createdAtMs ? new Date(lead.createdAtMs).toISOString().slice(0, 19).replace('T', ' ') : '',
    lead.updatedAtMs ? new Date(lead.updatedAtMs).toISOString().slice(0, 19).replace('T', ' ') : '',
  ]);

  const lines = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(','));
  // UTF-8 BOM ensures Excel opens Hindi (Devanagari) characters cleanly
  return `\uFEFF${lines.join('\r\n')}`;
}

export function downloadLeadsCsv(leads: LeadRecord[], filename?: string): void {
  const csv = buildLeadsCsv(leads);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const safeDate = getLocalIsoDate(0);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename || `rudra-leads-${safeDate}.csv`;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getLocalIsoDate(offsetDays = 0, referenceDate?: Date): string {
  const base = referenceDate ? new Date(referenceDate.getTime()) : new Date();
  base.setHours(0, 0, 0, 0);
  base.setDate(base.getDate() + offsetDays);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function classifyFollowUp(
  followUpDate: string,
  status: LeadStatus,
  referenceDate?: Date
): FollowUpBucket {
  if (!followUpDate || !validateFollowUpDate(followUpDate)) return 'none';
  if (status === 'converted' || status === 'lost') return 'none';

  const today = getLocalIsoDate(0, referenceDate);
  const tomorrow = getLocalIsoDate(1, referenceDate);

  if (followUpDate < today) return 'overdue';
  if (followUpDate === today) return 'today';
  if (followUpDate === tomorrow) return 'tomorrow';
  return 'upcoming';
}

export type LeadStats = {
  total: number;
  newCount: number;
  contactedCount: number;
  interestedCount: number;
  followUpCount: number;
  convertedCount: number;
  lostCount: number;
  overdueFollowUps: number;
  todayFollowUps: number;
  tomorrowFollowUps: number;
  upcomingFollowUps: number;
  activeFollowUps: number;
  conversionRate: number;
  byStatus: Array<{ status: LeadStatus; count: number; pct: number }>;
  bySource: Array<{ source: LeadSource; count: number; converted: number; pct: number }>;
};

export function computeLeadStats(leads: LeadRecord[], referenceDate?: Date): LeadStats {
  const statusMap = new Map<LeadStatus, number>();
  const sourceMap = new Map<LeadSource, { count: number; converted: number }>();

  for (const s of LEAD_STATUSES) statusMap.set(s, 0);
  for (const src of LEAD_SOURCES) sourceMap.set(src, { count: 0, converted: 0 });

  let overdueFollowUps = 0;
  let todayFollowUps = 0;
  let tomorrowFollowUps = 0;
  let upcomingFollowUps = 0;

  for (const lead of leads) {
    statusMap.set(lead.status, (statusMap.get(lead.status) ?? 0) + 1);
    const srcEntry = sourceMap.get(lead.source) ?? { count: 0, converted: 0 };
    srcEntry.count += 1;
    if (lead.status === 'converted') srcEntry.converted += 1;
    sourceMap.set(lead.source, srcEntry);

    const bucket = classifyFollowUp(lead.followUpDate, lead.status, referenceDate);
    if (bucket === 'overdue') overdueFollowUps += 1;
    else if (bucket === 'today') todayFollowUps += 1;
    else if (bucket === 'tomorrow') tomorrowFollowUps += 1;
    else if (bucket === 'upcoming') upcomingFollowUps += 1;
  }

  const total = leads.length;
  const convertedCount = statusMap.get('converted') ?? 0;
  const conversionRate = total > 0 ? Math.round((convertedCount / total) * 1000) / 10 : 0;

  return {
    total,
    newCount: statusMap.get('new') ?? 0,
    contactedCount: statusMap.get('contacted') ?? 0,
    interestedCount: statusMap.get('interested') ?? 0,
    followUpCount: statusMap.get('follow-up') ?? 0,
    convertedCount,
    lostCount: statusMap.get('lost') ?? 0,
    overdueFollowUps,
    todayFollowUps,
    tomorrowFollowUps,
    upcomingFollowUps,
    activeFollowUps: overdueFollowUps + todayFollowUps + tomorrowFollowUps + upcomingFollowUps,
    conversionRate,
    byStatus: LEAD_STATUSES.map((status) => {
      const count = statusMap.get(status) ?? 0;
      return {
        status,
        count,
        pct: total > 0 ? Math.round((count / total) * 100) : 0,
      };
    }),
    bySource: LEAD_SOURCES.map((source) => {
      const entry = sourceMap.get(source) ?? { count: 0, converted: 0 };
      return {
        source,
        count: entry.count,
        converted: entry.converted,
        pct: total > 0 ? Math.round((entry.count / total) * 100) : 0,
      };
    }).sort((a, b) => b.count - a.count),
  };
}

export function filterLeads(
  leads: LeadRecord[],
  criteria: {
    query: string;
    status: 'all' | LeadStatus;
    source: 'all' | LeadSource;
  }
): LeadRecord[] {
  const q = criteria.query.trim().toLowerCase();
  const qDigits = q.replace(/\D/g, '');

  return leads.filter((lead) => {
    if (criteria.status !== 'all' && lead.status !== criteria.status) return false;
    if (criteria.source !== 'all' && lead.source !== criteria.source) return false;
    if (!q) return true;

    const mobileDigits = lead.mobile.replace(/\D/g, '');
    return (
      lead.name.toLowerCase().includes(q) ||
      lead.mobile.toLowerCase().includes(q) ||
      (qDigits.length >= 2 && mobileDigits.includes(qDigits)) ||
      lead.city.toLowerCase().includes(q) ||
      lead.profession.toLowerCase().includes(q) ||
      lead.email.toLowerCase().includes(q) ||
      lead.notes.toLowerCase().includes(q)
    );
  });
}

export function formatShortDate(isoDate: string, lang: 'hi' | 'en'): string {
  if (!isoDate || !validateFollowUpDate(isoDate)) return '—';
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  try {
    return dt.toLocaleDateString(lang === 'hi' ? 'hi-IN' : 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return isoDate;
  }
}
