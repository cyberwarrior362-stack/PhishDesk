import type {
  AnalysisResult,
  ReportCategory,
  SignalLevel,
  WarningSign,
} from '../types/phishdesk';

const TRACKING_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'fbclid',
  'gclid',
  'ref',
  'source',
  'mc_cid',
  'mc_eid',
]);

const SHORTENER_DOMAINS = new Set([
  'bit.ly',
  'tinyurl.com',
  't.co',
  'goo.gl',
  'ow.ly',
  'is.gd',
  'buff.ly',
  'rb.gy',
  'cutt.ly',
  'shorturl.at',
  'tiny.cc',
  'linktr.ee',
]);

const SUSPICIOUS_TLDS = [
  '.xyz',
  '.top',
  '.zip',
  '.click',
  '.icu',
  '.shop',
  '.club',
  '.buzz',
  '.rest',
  '.work',
  '.support',
  '.tk',
  '.ml',
  '.ga',
  '.cf',
  '.gq',
  '.vip',
  '.info',
];

const FREE_FORM_HOSTS = [
  'forms.gle',
  'docs.google.com/forms',
  'bit.ly',
  'notion.site',
  'airtable.com',
  'tally.so',
  'typeform.com',
];

const DANGEROUS_SCHEME_REGEX = /^(?:javascript|data|vbscript|file|mailto|tel|blob):/i;

export function extractUrls(text: string): string[] {
  const fullRegex = /(?:https?:\/\/|www\.)[^\s<>"')\]}]+/gi;
  const bareRegex =
    /(?<![\w@./:-])(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:com|org|net|edu|gov|in|xyz|top|zip|click|icu|shop|club|buzz|rest|work|support|tk|ml|ga|cf|gq|vip|info|ly|me|gle|io|co|ai|app|site|online)(?:\/[^\s<>"')\]}]*)?/gi;

  const results: string[] = [];
  const seenNormalized = new Set<string>();

  const addCandidate = (raw: string) => {
    const cleaned = raw.replace(/[.,;:!?]+$/, '').trim();
    if (!cleaned || DANGEROUS_SCHEME_REGEX.test(cleaned)) return;
    // Skip obvious email domains like student@gmail.com
    if (cleaned.includes('@') && !/^https?:\/\//i.test(cleaned)) return;
    const { normalizedUrl } = normalizeUrl(cleaned);
    if (!normalizedUrl || seenNormalized.has(normalizedUrl)) return;
    seenNormalized.add(normalizedUrl);
    results.push(cleaned);
  };

  for (const m of text.match(fullRegex) ?? []) addCandidate(m);
  for (const m of text.match(bareRegex) ?? []) addCandidate(m);

  return results;
}

export function normalizeUrl(rawInput: string): {
  normalizedUrl: string;
  displayDomain: string;
} {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { normalizedUrl: '', displayDomain: '' };
  }
  if (DANGEROUS_SCHEME_REGEX.test(trimmed)) {
    return { normalizedUrl: '', displayDomain: '' };
  }
  // Reject values containing whitespace or schemes other than http/https
  if (/\s/.test(trimmed)) {
    return { normalizedUrl: '', displayDomain: '' };
  }
  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//);
  if (
    schemeMatch &&
    schemeMatch[1].toLowerCase() !== 'http' &&
    schemeMatch[1].toLowerCase() !== 'https'
  ) {
    return { normalizedUrl: '', displayDomain: '' };
  }

  const withScheme = schemeMatch ? trimmed : `https://${trimmed}`;

  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return { normalizedUrl: '', displayDomain: '' };
    }

    let hostname = parsed.hostname.toLowerCase();
    if (hostname.startsWith('www.')) {
      hostname = hostname.slice(4);
    }

    // Must be a real dot-containing hostname or valid IPv4 address
    const isIpv4 = /^(?:\d{1,3}\.){3}\d{1,3}$/.test(hostname);
    if (!hostname || (!hostname.includes('.') && !isIpv4)) {
      return { normalizedUrl: '', displayDomain: '' };
    }
    if (hostname.startsWith('.') || hostname.endsWith('.') || hostname.includes('..')) {
      return { normalizedUrl: '', displayDomain: '' };
    }

    const cleanParams = new URLSearchParams();
    const sortedKeys = Array.from(parsed.searchParams.keys()).sort();
    for (const key of sortedKeys) {
      if (!TRACKING_PARAMS.has(key.toLowerCase())) {
        const val = parsed.searchParams.get(key);
        if (val !== null) {
          cleanParams.append(key.toLowerCase(), val);
        }
      }
    }

    const portPart =
      parsed.port && parsed.port !== '80' && parsed.port !== '443'
        ? `:${parsed.port}`
        : '';
    const pathname =
      parsed.pathname === '/'
        ? ''
        : parsed.pathname.replace(/\/+$/, '').toLowerCase();
    const queryStr = cleanParams.toString();
    const normalizedUrl = `https://${hostname}${portPart}${pathname}${queryStr ? `?${queryStr}` : ''}`;

    return {
      normalizedUrl: normalizedUrl.slice(0, 1000),
      displayDomain: `${hostname}${portPart}`.slice(0, 200),
    };
  } catch {
    return { normalizedUrl: '', displayDomain: '' };
  }
}

export async function hashNormalizedUrl(normalizedUrl: string): Promise<string> {
  if (!normalizedUrl) return '';
  const data = new TextEncoder().encode(normalizedUrl);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', data);
    const bytes = Array.from(new Uint8Array(digest));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Deterministic fallback hash if SubtleCrypto is unavailable
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < normalizedUrl.length; i++) {
    const ch = normalizedUrl.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ (ch + i), 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`.repeat(4).slice(0, 64);
}

export function generateReportId(): string {
  const year = new Date().getFullYear();
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const suffix = Array.from(bytes)
    .map((b) => alphabet[b % alphabet.length])
    .join('');
  return `PD-${year}-${suffix}`;
}

export function redactPrivateDetails(text: string): string {
  return text
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted-email]')
    .replace(/(?:\+?\d[\d\s\-()]{7,}\d)/g, '[redacted-phone]')
    .replace(/\b\d{4}\s?\d{4}\s?\d{4}\b/g, '[redacted-id]')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 560);
}

export function categoryToStatKey(
  category: ReportCategory
):
  | 'catInternship'
  | 'catScholarship'
  | 'catFeePayment'
  | 'catCredentials'
  | 'catGeneral' {
  switch (category) {
    case 'Internship Offer':
      return 'catInternship';
    case 'Scholarship Offer':
      return 'catScholarship';
    case 'Fee / Payment Request':
      return 'catFeePayment';
    case 'Account / OTP Request':
      return 'catCredentials';
    default:
      return 'catGeneral';
  }
}

export function isValidHttpUrl(url: string): boolean {
  if (!url.trim()) return true;
  const { normalizedUrl } = normalizeUrl(url);
  return Boolean(normalizedUrl);
}

export async function analyzeMessage(
  messageText: string,
  explicitUrl = ''
): Promise<AnalysisResult> {
  const detectedUrls = extractUrls(messageText);
  const primaryRawUrl = explicitUrl.trim() || detectedUrls[0] || '';
  const { normalizedUrl, displayDomain } = normalizeUrl(primaryRawUrl);
  const urlHash = normalizedUrl ? await hashNormalizedUrl(normalizedUrl) : '';

  const text = messageText.toLowerCase();
  const warnings: WarningSign[] = [];

  const pushWarning = (w: WarningSign) => {
    if (!warnings.some((existing) => existing.code === w.code)) {
      warnings.push(w);
    }
  };

  // 1. Urgent payment requests
  const paymentPattern =
    /\b(registration fee|processing fee|security deposit|refundable deposit|pay now|send money|upi|gpay|phonepe|paytm|wire transfer|crypto|bitcoin|usdt|gift card|tuition fee due|late penalty|fine immediately|seat booking fee|training fee|kit fee)\b|(?:(?:^|[\s(:])(?:rs\.?|inr|₹|\$)\s?\d[\d,]{1,8}(?:\.\d{1,2})?)/i;
  const paymentMatch = messageText.match(paymentPattern);
  if (paymentMatch) {
    pushWarning({
      code: 'URGENT_PAYMENT',
      title: 'Payment or fee request detected',
      explanation:
        'Legitimate internships, scholarships, and university notices rarely ask students to transfer fees through UPI, gift cards, crypto, or unverified links.',
      severity: 'HIGH',
      matchedExcerpt: paymentMatch[0].trim(),
    });
  }

  // 2. OTP, password, or credential requests
  const credentialPattern =
    /\b(otp|one[- ]time password|password|passcode|pin number|verification code|cvv|netbanking|login credentials|reset your password|confirm your account|verify your mail|mailbox suspended|account will be deactivated)\b/i;
  const credMatch = messageText.match(credentialPattern);
  if (credMatch) {
    pushWarning({
      code: 'CREDENTIAL_REQUEST',
      title: 'OTP, password, or login request',
      explanation:
        'Campus IT, banks, and scholarship portals never ask you to share an OTP, password, CVV, or verification code by message or third-party form.',
      severity: 'HIGH',
      matchedExcerpt: credMatch[0],
    });
  }

  // 3. Unrealistic internship or scholarship promises
  const promisePattern =
    /\b(no interview|without interview|direct selection|100% guaranteed|guaranteed placement|guaranteed scholarship|congratulations you (?:have been|are) selected|earn (?:rs\.?|₹|\$)?\s?\d{4,6}\s?(?:per|\/)\s?(?:day|week|month)|work from home.*\d{4,}|stipend.*(?:50000|75000|100000|1,00,000|50,000)|free laptop|instant offer letter|limited seats? left)\b/i;
  const promiseMatch = messageText.match(promisePattern);
  if (promiseMatch) {
    pushWarning({
      code: 'UNREALISTIC_OFFER',
      title: 'Unrealistic internship or scholarship claim',
      explanation:
        'Offers promising guaranteed selection, no interview, free hardware, or unusually high stipends for minimal work are frequent campus lure patterns.',
      severity: 'MODERATE',
      matchedExcerpt: promiseMatch[0],
    });
  }

  // 4. Suspicious URL inspection
  const urlsToCheck = Array.from(
    new Set([primaryRawUrl, ...detectedUrls].filter(Boolean))
  );
  if (urlsToCheck.length > 0) {
    const reasons: string[] = [];
    for (const u of urlsToCheck) {
      const { normalizedUrl: norm, displayDomain: dom } = normalizeUrl(u);
      if (!dom) continue;

      if (/^http:\/\//i.test(u.trim())) {
        reasons.push(`Uses unencrypted HTTP (${dom})`);
      }
      if (/^\d{1,3}(\.\d{1,3}){3}$/.test(dom)) {
        reasons.push(`Uses a raw IP address instead of an official domain (${dom})`);
      }
      if (SHORTENER_DOMAINS.has(dom)) {
        reasons.push(`Uses a URL shortener that hides the true destination (${dom})`);
      }
      if (SUSPICIOUS_TLDS.some((tld) => dom.endsWith(tld))) {
        reasons.push(`Uses a high-risk domain extension (${dom})`);
      }
      if (
        /(verify|login|secure|portal|claim|scholarship|intern|campus|edu|refund|fee|hr-offer)/i.test(
          dom
        ) &&
        !dom.endsWith('.edu') &&
        !dom.endsWith('.edu.in') &&
        !dom.endsWith('.ac.in') &&
        !dom.endsWith('.gov') &&
        !dom.endsWith('.gov.in')
      ) {
        if (dom.includes('-') || dom.split('.').length >= 3) {
          reasons.push(`Looks like an unofficial lookalike portal (${dom})`);
        }
      }
      if (dom.includes('xn--')) {
        reasons.push(`Contains punycode characters that can imitate trusted domains (${dom})`);
      }
      if (
        FREE_FORM_HOSTS.some((host) => norm.includes(host)) &&
        /(fee|payment|otp|password|bank|aadhaar|ssn|stipend|scholarship)/i.test(text)
      ) {
        reasons.push(`Uses a generic form or short link for sensitive/financial details (${dom})`);
      }
      if (dom.length > 40) {
        reasons.push(`Contains an unusually long hostname (${dom.slice(0, 36)}...)`);
      }
    }

    if (reasons.length > 0) {
      pushWarning({
        code: 'SUSPICIOUS_URL',
        title: 'Suspicious or unverified link structure',
        explanation: `${reasons.slice(0, 2).join('. ')}. Always navigate directly to your university or employer website rather than clicking message links.`,
        severity: 'HIGH',
        matchedExcerpt: displayDomain || urlsToCheck[0],
      });
    }
  }

  // 5. Sensitive personal information requests
  const piiPattern =
    /\b(aadhaar|aadhar|pan card|passport number|ssn|social security|bank account|account number|ifsc|routing number|debit card|credit card|id card photo|selfie with id|dob and address|date of birth|mother'?s maiden|kyc update)\b/i;
  const piiMatch = messageText.match(piiPattern);
  if (piiMatch) {
    pushWarning({
      code: 'SENSITIVE_INFO',
      title: 'Request for sensitive personal information',
      explanation:
        'Messages requesting government IDs, bank account numbers, card details, or KYC photos expose students to identity theft and financial fraud.',
      severity: 'HIGH',
      matchedExcerpt: piiMatch[0],
    });
  }

  // 6. Pressure / urgency tactics
  const urgencyPattern =
    /\b(urgent|immediately|act now|within \d+ (?:min|mins|minute|minutes|hour|hours|hr|hrs)|last chance|expires? today|final warning|final notice|deadline tonight|do not ignore|respond within|limited time|before midnight|strictly today|suspended within|disqualified)\b/i;
  const urgencyMatch = messageText.match(urgencyPattern);
  if (urgencyMatch) {
    pushWarning({
      code: 'PRESSURE_URGENCY',
      title: 'Pressure to act immediately',
      explanation:
        'Artificial deadlines and threats of losing a scholarship, seat, or campus account are designed to stop you from double-checking with official staff.',
      severity: 'MODERATE',
      matchedExcerpt: urgencyMatch[0],
    });
  }

  // 7. Off-platform chat redirection
  const offPlatformPattern =
    /\b(whatsapp only|dm on telegram|t\.me\/|contact hr on telegram|chat on whatsapp|personal gmail)\b|[a-z0-9._%+-]+@(?:gmail|yahoo|hotmail|outlook)\.com\b/i;
  const offMatch = messageText.match(offPlatformPattern);
  if (offMatch) {
    pushWarning({
      code: 'OFF_PLATFORM_CHANNEL',
      title: 'Unofficial contact channel',
      explanation:
        'Campus offices and established recruiters rarely run selections or fee notices exclusively through Telegram, WhatsApp numbers, or personal email addresses.',
      severity: 'MODERATE',
      matchedExcerpt: offMatch[0],
    });
  }

  const highCount = warnings.filter((w) => w.severity === 'HIGH').length;
  const total = warnings.length;
  let signalLevel: SignalLevel = 'LOW';
  if (highCount >= 2 || total >= 4 || (highCount >= 1 && total >= 3)) {
    signalLevel = 'HIGH';
  } else if (total >= 1) {
    signalLevel = 'MODERATE';
  }

  let summary = '';
  if (total === 0) {
    summary =
      'No common automated warning signs were found in this text. Still verify the sender through your official university directory before sharing data or paying any fee.';
  } else {
    summary = `Detected ${total} potential warning ${total === 1 ? 'indicator' : 'indicators'} (${signalLevel.toLowerCase()} signal level). This is an automated risk cue only — not a confirmed scam verdict. Submit a report for human reviewer verification.`;
  }

  return {
    warnings,
    signalLevel,
    summary,
    normalizedUrl,
    displayDomain,
    urlHash,
    detectedUrls,
  };
}

export const WARNING_CODE_LABELS: Record<string, string> = {
  URGENT_PAYMENT: 'Payment or fee request',
  CREDENTIAL_REQUEST: 'OTP or password request',
  UNREALISTIC_OFFER: 'Unrealistic offer claim',
  SUSPICIOUS_URL: 'Suspicious URL pattern',
  SENSITIVE_INFO: 'Sensitive personal data request',
  PRESSURE_URGENCY: 'Urgency or pressure tactic',
  OFF_PLATFORM_CHANNEL: 'Unofficial contact channel',
};

export function formatTimestamp(
  value: { toDate?: () => Date } | Date | string | null | undefined
): string {
  if (!value) return '—';
  let date: Date;
  if (typeof value === 'string') {
    date = new Date(value);
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value.toDate === 'function') {
    date = value.toDate();
  } else {
    return '—';
  }
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}
