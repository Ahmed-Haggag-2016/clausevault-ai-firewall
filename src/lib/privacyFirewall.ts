import { createHybridModel, InferenceMode, InferenceSource } from './firebase';
import type {
  ClauseFindingDraft,
  EntityCategory,
  EntityToken,
  InferenceSourceTag,
  LegalPlaybook,
  NanoAvailabilityState,
  RoutingPolicy,
} from '../types/contracts';

interface BrowserLanguageModelApi {
  availability?: (opts?: unknown) => Promise<string>;
  capabilities?: () => Promise<{ available?: string }>;
}

export async function probeGeminiNanoAvailability(): Promise<NanoAvailabilityState> {
  if (typeof window === 'undefined') {
    return 'unavailable';
  }
  try {
    const win = window as unknown as {
      LanguageModel?: BrowserLanguageModelApi;
      ai?: { languageModel?: BrowserLanguageModelApi };
    };
    if (win.LanguageModel?.availability) {
      const status = await win.LanguageModel.availability({
        expectedInputs: [{ type: 'text', languages: ['en'] }],
        expectedOutputs: [{ type: 'text', languages: ['en'] }],
      });
      if (status === 'available' || status === 'readily') return 'available';
      if (status === 'downloadable' || status === 'after-download') return 'downloadable';
      if (status === 'downloading') return 'downloading';
      return 'unavailable';
    }
    if (win.ai?.languageModel?.capabilities) {
      const caps = await win.ai.languageModel.capabilities();
      if (caps.available === 'readily') return 'available';
      if (caps.available === 'after-download') return 'downloadable';
      return 'unavailable';
    }
  } catch {
    return 'unavailable';
  }
  return 'unavailable';
}

export type StructuredEntityCode = 'ORG' | 'PERSON' | 'ADDRESS' | 'SECRET';

export interface StructuredEntityCandidate {
  original: string;
  category: StructuredEntityCode;
}

export interface PreFlightLeakFlag {
  snippet: string;
  reason: string;
  category: EntityCategory;
}

export const ENTITY_EXTRACTION_SYSTEM_PROMPT = `You are a deterministic Legal NER Privacy Firewall operating on a single contract clause chunk.
Extract ONLY unstructured sensitive entities still present in the chunk.

Return ONLY strict JSON (no markdown, no explanation):
{
  "entities": [
    { "original": "<exact single-line substring>", "category": "ORG" | "PERSON" | "ADDRESS" | "SECRET" }
  ]
}

EXTRACT:
- ORG: Unstructured company and organization names, including standalone ALL-CAPS organization names without corporate suffixes (e.g., "FORTE CLOUD", "NILETECH CLOUD SOLUTIONS LLC", "NileTech", "Apex Retail Group", "Apex").
- PERSON: Individual personal names and all signatory names printed above, below, or inside signature lines (e.g., "Tariq El-Mansoury", "AbdelRahman Elposhi" from "_____AbdelRahman Elposhi_____", returning only the name without underscores).
- ADDRESS: Physical street/office locations with numbers or district/city details (e.g., "88 Corniche El Nil, Maadi, Cairo, Egypt"). Preserving standalone governing-law jurisdictions ("laws of the Arab Republic of Egypt", "competent courts of Cairo, Egypt").
- SECRET: Specific quoted secret project or algorithm codenames (e.g., "Project Falcon", "QuantumRoute") and API credentials.

STRICT LEGAL ALLOWLIST (NEVER MASK):
- "Effective Date" (including "as of the Effective Date"), "Dispute Resolution", "Governing Law", "Confidential Information", "Purpose", "Exclusions", "Term", "Indemnification", "Limitation of Liability", "Force Majeure", "Party", "Parties", "Discloser", "Recipient", "Agreement", "Residuals", "Severability", "Termination", "Arbitration", "Notices".
- Job and role titles (e.g., "Cloud Engineer", "Technical Manager", "Chief Executive Officer", "VP of Sales", "CEO", "CTO", "COO", "CFO", "VP", "Chief Technology Officer", "General Counsel", "Director").
- Generic confidential asset descriptions ("API source code", "cloud architecture diagrams", "enterprise licensing pricing tiers").
- Relative terms, compensation multipliers, and durations (e.g., "1x of your annual base salary", "15 days", "45 hours", "30 days", "one (1) year", "3 years").`;

const CODE_TO_ENTITY_CATEGORY: Record<StructuredEntityCode, EntityCategory> = {
  ORG: 'Organization',
  PERSON: 'Person',
  ADDRESS: 'Address / Location',
  SECRET: 'Secret / Custom',
};

export const CATEGORY_PREFIX: Record<EntityCategory, string> = {
  Organization: 'ORG',
  Person: 'PERSON',
  'Address / Location': 'ADDRESS',
  Date: 'DATE',
  'Secret / Custom': 'SECRET',
  'Currency / Financial': 'FEE',
  'Equity / Grant': 'EQUITY',
  'URL / Domain': 'URL',
  Contact: 'CONTACT',
  Email: 'EMAIL',
  Phone: 'PHONE',
  'Tax / Gov ID': 'ID',
};

// Standard legal clause headings, boilerplate terms, and legal roles that MUST NEVER be masked.
const LEGAL_HEADING_ALLOWLIST = new Set([
  'dispute resolution',
  'governing law',
  'confidential information',
  'effective date',
  'purpose',
  'purpose & confidential scope',
  'exclusions',
  'term',
  'term and termination',
  'term and automatic renewal',
  'indemnification',
  'remedies & indemnification',
  'force majeure',
  'limitation of liability',
  'party',
  'parties',
  'discloser',
  'disclosing party',
  'recipient',
  'receiving party',
  'agreement',
  'mutual non-disclosure agreement',
  'non-disclosure agreement',
  'master subscription services agreement',
  'independent contractor agreement',
  'nda',
  'msa',
  'dpa',
  'company',
  'contractor',
  'provider',
  'customer',
  'client',
  'vendor',
  'residuals',
  'perpetual confidentiality & residuals',
  'non-solicitation',
  'non-solicitation & restricted competition',
  'non-compete',
  'intellectual property',
  'intellectual property & feedback',
  'assignment of all inventions',
  'background ip',
  'pre-existing ip',
  'deliverables',
  'scope of work',
  'fees and payment terms',
  'payment terms',
  'compensation',
  'termination',
  'remedies',
  'warranty',
  'warranties',
  'representations',
  'entire agreement',
  'severability',
  'waiver',
  'notices',
  'assignment',
  'counterparts',
  'amendments',
  'survival',
  'arbitration',
  'jurisdiction',
  'venue',
  'witness',
  'in witness whereof',
  'initial term',
  'proprietary information',
  'trade secrets',
]);

const JOB_TITLE_REGEX =
  /^(?:chief[ \t]+[a-z \t&-]+officer|ceo|cto|coo|cfo|ciso|clo|cpo|cro|cmo|cio|chro|(?:general|legal|corporate|senior)[ \t]+counsel|(?:(?:executive|senior|assistant)[ \t]+)?vice[ \t]+president(?:[ \t]+of[ \t]+[a-z \t&/-]+)?|(?:e|s)?vp(?:[ \t]+(?:of[ \t]+)?[a-z \t&/-]+)?|managing[ \t]+director|senior[ \t]+director|director(?:[ \t]+of[ \t]+[a-z \t&/-]+)?|authorized[ \t]+signatory|head[ \t]+of[ \t]+[a-z \t&/-]+|(?:team|tech|technical|engineering|design|product|project|qa)[ \t]+lead|(?:(?:senior|sr\.?|junior|jr\.?|associate|assistant|lead|principal|staff|managing|executive|technical|chief|regional|global|cloud|software|product|project|engineering|operations|sales|marketing|finance|hr|human[ \t]+resources|account|business|data|security|devops|full-?stack|front-?end|back-?end|systems|solutions|customer|people|general)[ \t]+){0,3}(?:engineer|manager|director|architect|developer|designer|analyst|specialist|coordinator|consultant|administrator|supervisor|scientist|researcher|recruiter|strategist|controller|treasurer|technician|accountant|executive|officer)|president|founder|co-founder)$/i;

const RELATIVE_DURATION_REGEX =
  /\b(?:hour|hours|hr|hrs|day|days|week|weeks|month|months|year|years|annum|business[ \t]+days|working[ \t]+days)\b/i;

const RELATIVE_TERM_REGEX =
  /^(?:(?:within|at[ \t]+least|up[ \t]+to|no[ \t]+more[ \t]+than|minimum[ \t]+of)[ \t]+)?(?:\d+(?:\.\d+)?|(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|forty-five|fifty|sixty|ninety)(?:[ \t]*\(\d+\))?)[ \t]+(?:hours?|hrs?|days?|weeks?|months?|years?|annum|business[ \t]+days|working[ \t]+days)(?:[ \t]+(?:per|a)[ \t]+(?:day|week|month|year|annum))?$|^(?:\d+(?:\.\d+)?x[ \t]+(?:of[ \t]+(?:your|the|employee's)[ \t]+)?(?:annual[ \t]+)?(?:base[ \t]+)?(?:salary|compensation|bonus|target)|(?:\d+(?:\.\d+)?%)[ \t]+(?:of[ \t]+(?:your|the|employee's)?[ \t]*)?(?:annual[ \t]+)?(?:base[ \t]+)?(?:salary|compensation|bonus)|(?:your[ \t]+)?(?:annual[ \t]+)?base[ \t]+salary)$/i;

const SPECIFIC_CALENDAR_DATE_REGEX =
  /(?:\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?[ \t]+\d{1,2}(?:st|nd|rd|th)?,?[ \t]+\d{4}\b|\b\d{1,2}(?:st|nd|rd|th)?[ \t]+(?:of[ \t]+)?(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?[ \t]*,?[ \t]*\d{4}\b|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{4}\b)/i;

const STREET_INDICATOR_REGEX =
  /\b\d{1,5}(?:st|nd|rd|th)?[ \t]+[^\r\n]*?\b(?:street|st\.?|avenue|ave\.?|road|rd\.?|boulevard|blvd\.?|terrace|lane|ln\.?|drive|dr\.?|way|square|sq\.?|plaza|corniche|parkway|pkwy\.?|district|floor|suite|building|bldg\.?|tower|maadi|helwan|nasr city|heliopolis|zamalek|p\.o\.[ \t]*box)\b/i;

const JURISDICTION_PHRASE_REGEX =
  /\b(?:laws[ \t]+of|courts[ \t]+of|competent[ \t]+courts|jurisdiction[ \t]+of|state[ \t]+of|republic[ \t]+of|kingdom[ \t]+of|commonwealth[ \t]+of|exclusive[ \t]+venue|venue[ \t]+in|county)\b/i;

const GENERIC_ASSET_DESCRIPTION_PHRASES = new Set([
  'api source code',
  'source code',
  'cloud architecture diagrams',
  'architecture diagrams',
  'enterprise licensing pricing tiers',
  'licensing pricing tiers',
  'pricing tiers',
  'business plans',
  'financial projections',
  'customer lists',
  'marketing strategies',
  'technical documentation',
  'product roadmaps',
  'security audits',
  'proprietary software',
  'machine learning models',
  'database schemas',
]);

const GENERIC_ASSET_NOUN_REGEX =
  /\b(?:source code|architecture diagrams?|pricing tiers?|licensing|business plans?|financial projections?|customer lists?|marketing strategies|technical documentation|product roadmaps?|database schemas?|workflows?|datasets?|trade secrets?|confidential materials?)\b/i;

const GENERIC_ORG_FIRST_WORDS = new Set([
  'general',
  'global',
  'national',
  'united',
  'standard',
  'mutual',
  'independent',
  'master',
  'enterprise',
  'first',
  'american',
  'arab',
  'cloud',
  'retail',
  'digital',
  'smart',
  'tech',
  'data',
  'info',
  'future',
  'modern',
  'prime',
  'alpha',
  'beta',
  'new',
  'the',
  'dispute',
  'governing',
  'confidential',
  'effective',
  'information',
  'solutions',
  'systems',
  'services',
  'group',
  'holdings',
]);

function normalizeAllowlistKey(value: string): string {
  return value
    .trim()
    .replace(/^["'“”‘’]+|["'“”‘’]+$/g, '')
    .replace(/^\d+(?:\.\d+)*\.?[ \t]+/, '')
    .replace(/[.,;:]+$/, '')
    .replace(/[ \t]+/g, ' ')
    .toLowerCase();
}

export function isLegalAllowlistedEntity(
  candidate: string,
  category: EntityCategory,
  rawText: string,
  isCustomBlocklist = false
): boolean {
  const trimmed = candidate.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '');
  if (trimmed.length < 2) return true;
  // Enforce strictly single-line entity boundaries
  if (/[\r\n]/.test(trimmed)) return true;
  if (isCustomBlocklist) return false;
  if (trimmed.length < 3) return true;

  // Reject bracketed placeholders if already tokenized
  if (/\[[A-Z_]+_\d+\]/.test(trimmed)) return true;

  const norm = normalizeAllowlistKey(trimmed);
  if (!norm || LEGAL_HEADING_ALLOWLIST.has(norm)) {
    return true;
  }

  // Explicitly protect "Effective Date" phrasing such as "as of the Effective Date."
  if (/^(?:as[ \t]+of[ \t]+(?:the[ \t]+)?)?effective[ \t]+date$/i.test(norm)) {
    return true;
  }

  // Reject numbered section headings like "5. Governing Law" or "1. Purpose"
  if (/^\d+(?:\.\d+)*\.?[ \t]+/.test(trimmed)) {
    const strippedHeading = trimmed.replace(/^\d+(?:\.\d+)*\.?[ \t]+/, '');
    if (LEGAL_HEADING_ALLOWLIST.has(strippedHeading.toLowerCase())) {
      return true;
    }
  }

  // Reject job titles (e.g., "Cloud Engineer", "Technical Manager", "Chief Executive Officer", "VP of Sales")
  if (JOB_TITLE_REGEX.test(norm)) {
    return true;
  }

  // Reject relative terms and durations (e.g., "1x of your annual base salary", "15 days", "45 hours")
  if (RELATIVE_TERM_REGEX.test(norm)) {
    return true;
  }

  // Reject person candidates that contain legal/commercial/signature-label heading words
  if (
    category === 'Person' &&
    /\b(?:agreement|renewal|termination|confidential|information|resolution|liability|indemnification|competition|inventions|feedback|services|terms|payment|governing|purpose|exclusions|warranty|arbitration|jurisdiction|severability|deliverables|automatic|perpetual|mutual|independent|subscription|dispute|force|majeure|effective|party|discloser|recipient|remedies|residuals|signature|signatory|candidate|employee|employer|applicant|representative|authorized|witness|print|date|signed|title|position|offer|letter|accepted|agreed|company|corporation|salary|compensation|equity|shares|bonus|benefits|schedule|exhibit|appendix)\b/i.test(
      trimmed
    )
  ) {
    return true;
  }

  // Verify the candidate actually exists in rawText (prevents LLM hallucinations)
  if (!rawText.toLowerCase().includes(trimmed.toLowerCase())) {
    return true;
  }

  // Enforce strict Secret rules: allow quoted codenames, Project X, or credentials; reject generic asset phrases
  if (category === 'Secret / Custom') {
    if (GENERIC_ASSET_DESCRIPTION_PHRASES.has(norm) || GENERIC_ASSET_NOUN_REGEX.test(norm)) {
      return true;
    }
    const isApiKeyOrToken =
      /^(?:sk|pk|rk|ak|ghp|gho|xoxb|xoxp|AIza)[_-]?[A-Za-z0-9_-]{8,}$/.test(trimmed) ||
      (/^(?=.*\d)[A-Za-z0-9._\-/+=]{8,}$/.test(trimmed) && !/[ \t]/.test(trimmed));
    const isProjectCodename = /^Project[ \t]+[A-Z][A-Za-z0-9_-]{2,}$/.test(trimmed);
    const isQuotedInRaw = new RegExp(`["“']${escapeRegExp(trimmed)}["”']`, 'i').test(rawText);
    const isProperCodename = /^[A-Z][A-Za-z0-9._-]+(?:[ \t]+[A-Z][A-Za-z0-9._-]+){0,2}$/.test(
      trimmed
    );
    if (!isApiKeyOrToken && !isProjectCodename && !isQuotedInRaw && !isProperCodename) {
      return true;
    }
  }

  // Enforce strict Date rules: accept specific calendar dates, reject relative legal durations
  if (category === 'Date') {
    if (RELATIVE_DURATION_REGEX.test(trimmed) || /^net[ \t]*\d+$/i.test(trimmed)) {
      return true;
    }
    if (!SPECIFIC_CALENDAR_DATE_REGEX.test(trimmed)) {
      return true;
    }
  }

  // Enforce strict Address rules: accept street-level addresses, preserve standalone jurisdiction/governing-law phrases
  if (category === 'Address / Location') {
    if (JURISDICTION_PHRASE_REGEX.test(trimmed) && !STREET_INDICATOR_REGEX.test(trimmed)) {
      return true;
    }
    if (!STREET_INDICATOR_REGEX.test(trimmed)) {
      return true;
    }
  }

  return false;
}

interface CandidateEntity {
  value: string;
  category: EntityCategory;
  detectedBy: EntityToken['detectedBy'];
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function buildEntityMatchRegex(originalValue: string): RegExp {
  const escaped = escapeRegExp(originalValue);
  // Avoid \b since JS treats '_' as \w, which breaks underscore-padded signature lines (e.g. _____Name_____)
  return new RegExp(`(?<=^|[^A-Za-z0-9])${escaped}(?=[^A-Za-z0-9]|$)`, 'gi');
}

function normalizeCandidateValue(rawValue: string, stripUnderscores = true): string {
  const withoutQuotes = rawValue.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '');
  const withoutPadding = stripUnderscores
    ? withoutQuotes.replace(/^_+|_+$/g, '').replace(/^["'“”‘’ \t]+|["'“”‘’ \t]+$/g, '')
    : withoutQuotes;
  const cleaned = withoutPadding.replace(/[,;:]+$/, '').trim();

  // Strip trailing sentence period unless it belongs to an abbreviation (e.g., Inc., Corp., Ltd., S.A.E., St.)
  if (
    cleaned.endsWith('.') &&
    !/\b(?:Inc|Corp|Ltd|Co|LLC|St|Ave|Rd|Blvd|Dr|Ln|Sq|Ste|Fl|Bldg|No|Jan|Feb|Mar|Apr|Aug|Sep|Sept|Oct|Nov|Dec|[A-Z]\.[A-Z]|[A-Z]\.[A-Z]\.[A-Z])\.$/i.test(
      cleaned
    )
  ) {
    return cleaned.slice(0, -1).trim();
  }
  return cleaned;
}

function buildSequentialTokens(candidates: CandidateEntity[]): EntityToken[] {
  const counters: Record<string, number> = {};
  return candidates.map((item, index) => {
    const prefix = CATEGORY_PREFIX[item.category];
    counters[prefix] = (counters[prefix] ?? 0) + 1;
    return {
      id: `tok_${index + 1}_${prefix.toLowerCase()}`,
      token: `[${prefix}_${counters[prefix]}]`,
      originalValue: item.value,
      category: item.category,
      masked: true,
      detectedBy: item.detectedBy,
    };
  });
}

export function createTokenForManualSnippet(
  existingTokens: EntityToken[],
  snippet: string,
  category: EntityCategory
): EntityToken {
  const prefix = CATEGORY_PREFIX[category];
  const prefixRegex = new RegExp(`^\\[${escapeRegExp(prefix)}_(\\d+)\\]$`);
  let maxNum = 0;
  for (const tok of existingTokens) {
    const m = tok.token.match(prefixRegex);
    if (m) {
      maxNum = Math.max(maxNum, Number(m[1]));
    }
  }
  return {
    id: `tok_manual_${Date.now()}_${prefix.toLowerCase()}`,
    token: `[${prefix}_${maxNum + 1}]`,
    originalValue: snippet.trim(),
    category,
    masked: true,
    detectedBy: 'custom',
  };
}

/**
 * Layers 1 & 2 (Deterministic Regex + Defined-Party Alias Pass) plus merging Layer 3 AI entities.
 */
export function extractSensitiveEntities(
  rawText: string,
  customBlocklist: string[] = [],
  aiCandidates: Array<{
    original: string;
    category: StructuredEntityCode;
    detectedBy?: 'nano' | 'hybrid_cloud';
  }> = []
): EntityToken[] {
  const candidates: CandidateEntity[] = [];
  const seenNormalized = new Set<string>();

  const pushCandidate = (
    rawValue: string,
    category: EntityCategory,
    detectedBy: EntityToken['detectedBy']
  ) => {
    const isCustom = detectedBy === 'custom';
    const cleaned = normalizeCandidateValue(rawValue, !isCustom);
    if (isLegalAllowlistedEntity(cleaned, category, rawText, isCustom)) {
      return;
    }

    const key = cleaned.toLowerCase();
    if (seenNormalized.has(key)) return;
    seenNormalized.add(key);
    candidates.push({ value: cleaned, category, detectedBy });
  };

  // Custom user blocklist terms take highest precedence
  for (const phrase of customBlocklist) {
    const trimmed = phrase.trim();
    if (trimmed.length >= 2) {
      pushCandidate(trimmed, 'Secret / Custom', 'custom');
    }
  }

  // =========================================================================
  // LAYER 1: Deterministic High-Precision Regex Pass (Runs First, 0 ms)
  // =========================================================================

  // 1a. Emails & URLs/Domains
  for (const m of rawText.matchAll(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g)) {
    pushCandidate(m[0], 'Email', 'deterministic');
  }
  for (const m of rawText.matchAll(/\bhttps?:\/\/[^\s)<>\]"']+/gi)) {
    const cleanedUrl = m[0].replace(/[.,;:]+$/, '');
    pushCandidate(cleanedUrl, 'URL / Domain', 'deterministic');
  }

  // 1b. Currency & Financial Figures -> [FEE_n]
  for (const m of rawText.matchAll(
    /[$€£¥][ \t]?\d[\d,.]*(?:[ \t]?(?:million|billion|USD|EUR|EGP|GBP|SAR|AED))?\b/gi
  )) {
    pushCandidate(m[0], 'Currency / Financial', 'deterministic');
  }
  for (const m of rawText.matchAll(
    /(?<![$€£¥\d,.])\b\d[\d,.]*[ \t]?(?:USD|EUR|GBP|EGP|SAR|AED)\b|\b(?:USD|EUR|GBP|EGP|SAR|AED)[ \t]?\d[\d,.]*\b/g
  )) {
    pushCandidate(m[0], 'Currency / Financial', 'deterministic');
  }

  // 1c. Tax, Registration & Bank IDs -> [ID_n]
  const idTokenRanges: Array<{ start: number; end: number }> = [];
  for (const m of rawText.matchAll(/\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b/g)) {
    pushCandidate(m[0], 'Tax / Gov ID', 'deterministic');
    if (m.index !== undefined) idTokenRanges.push({ start: m.index, end: m.index + m[0].length });
  }
  for (const m of rawText.matchAll(
    /\b(?:EIN|VAT(?:[ \t]*ID)?|TIN|CRN|CR[ \t]*No\.?|Tax[ \t]*ID)[ \t:#-]*[A-Z0-9-]{5,20}\b/gi
  )) {
    pushCandidate(m[0], 'Tax / Gov ID', 'deterministic');
    if (m.index !== undefined) idTokenRanges.push({ start: m.index, end: m.index + m[0].length });
  }
  for (const m of rawText.matchAll(/\b\d{3}-\d{2}-\d{4}\b/g)) {
    pushCandidate(m[0], 'Tax / Gov ID', 'deterministic');
    if (m.index !== undefined) idTokenRanges.push({ start: m.index, end: m.index + m[0].length });
  }
  for (const m of rawText.matchAll(
    /\b(?:Routing|Account)[ \t]*#?:?[ \t]*[A-Z0-9]{6,34}\b/gi
  )) {
    pushCandidate(m[0], 'Tax / Gov ID', 'deterministic');
    if (m.index !== undefined) idTokenRanges.push({ start: m.index, end: m.index + m[0].length });
  }

  // 1d. International Phone Numbers (min 8 digits, avoid section numbers like 1.1 & ISO dates) -> [PHONE_n]
  for (const m of rawText.matchAll(
    /(?:^|(?<=[^\w]))(?:\+?\d{1,3}[-. \t]?)?(?:\(\d{2,4}\)[-. \t]?|\d{2,4}[-. \t]?){2,4}\d{3,4}\b/g
  )) {
    const rawMatch = m[0].trim();
    const digitsOnly = rawMatch.replace(/\D/g, '');
    if (digitsOnly.length < 8 || digitsOnly.length > 16) continue;
    // Reject ISO dates and pure decimal section numbers
    if (/^\d{4}-\d{2}-\d{2}$/.test(rawMatch) || /^\d{1,2}[/-]\d{1,2}[/-]\d{4}$/.test(rawMatch)) {
      continue;
    }
    // Skip if inside an already captured Tax/Bank ID span (e.g., EIN 84-2938411 or Routing 121000358)
    const matchStart = m.index ?? -1;
    if (
      matchStart >= 0 &&
      idTokenRanges.some((r) => matchStart >= r.start && matchStart < r.end)
    ) {
      continue;
    }
    pushCandidate(rawMatch, 'Phone', 'deterministic');
  }

  // 1e. Specific Calendar Dates (never relative durations like "30 days" or "3 years") -> [DATE_n]
  for (const m of rawText.matchAll(
    /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?[ \t]+\d{1,2}(?:st|nd|rd|th)?,?[ \t]+\d{4}\b/gi
  )) {
    pushCandidate(m[0], 'Date', 'deterministic');
  }
  for (const m of rawText.matchAll(
    /\b\d{1,2}(?:st|nd|rd|th)?[ \t]+(?:of[ \t]+)?(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?[ \t]*,?[ \t]*\d{4}\b/gi
  )) {
    pushCandidate(m[0], 'Date', 'deterministic');
  }
  for (const m of rawText.matchAll(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}[/-]\d{4}\b/g)) {
    pushCandidate(m[0], 'Date', 'deterministic');
  }

  // 1f. Street & Physical Addresses (single-line up to line break/semicolon/parens) -> [ADDRESS_n]
  for (const m of rawText.matchAll(
    /\b\d{1,5}(?:st|nd|rd|th)?[ \t]+(?:[A-Za-z0-9.''-]+(?:,[ \t]*|[ \t]+)){0,5}(?:Street|St\.?|Road|Rd\.?|Avenue|Ave\.?|Boulevard|Blvd\.?|Terrace|Lane|Ln\.?|Drive|Dr\.?|Way|Corniche|Square|Sq\.?|Plaza|Parkway|Pkwy\.?|District|Floor|Suite|Building|Bldg\.?|Tower|Maadi|Helwan|Nasr City|Heliopolis|Zamalek)(?:[ \t]+[A-Za-z0-9.''-]+){0,3}(?:,[ \t]*(?:Suite|Ste\.?|Floor|Fl\.?|Unit|Apt\.?|Building|Bldg\.?)[ \t]*[A-Za-z0-9-]+)?(?:,[ \t]*(?:[A-Z][A-Za-z.'-]+(?:[ \t]+[A-Z][A-Za-z.'-]+){0,2}|Egypt|USA|UK|UAE|KSA)){0,3}(?:,?[ \t]+[A-Z]{2}[ \t]+\d{5}(?:-\d{4})?|[ \t]+\d{4,6})?/g
  )) {
    pushCandidate(m[0], 'Address / Location', 'deterministic');
  }

  // 1g. API Keys & Labeled Credentials -> [SECRET_n]
  for (const m of rawText.matchAll(
    /\b(?:sk|pk|rk|ak|ghp|gho|xoxb|xoxp|AIza)[_-]?[A-Za-z0-9_-]{12,}\b/g
  )) {
    pushCandidate(m[0], 'Secret / Custom', 'deterministic');
  }
  for (const m of rawText.matchAll(
    /\b(?:API[ \t]*Key|Secret[ \t]*Key|Access[ \t]*Token|Client[ \t]*Secret|Bearer[ \t]*Token|Private[ \t]*Key)[ \t]*:?[ \t]*["']?([A-Za-z0-9._\-/+=]{8,})["']?/gi
  )) {
    if (m[1]) pushCandidate(m[1], 'Secret / Custom', 'deterministic');
  }

  // 1h. Share / Equity Grant Counts -> [EQUITY_n]
  for (const m of rawText.matchAll(/\b\d+(?:,\d{3})*\s+shares?\b/gi)) {
    pushCandidate(m[0], 'Equity / Grant', 'deterministic');
  }

  // =========================================================================
  // LAYER 2: Parenthetical Alias & Defined-Party Extractor
  // =========================================================================
  const discoveredOrgNames: string[] = [];

  // 2a. Explicit Legal Entity + Defined Short Alias: Company Name LLC ("Alias") / (hereinafter "Alias")
  const definedPartyRegex =
    /\b([A-Z](?:[A-Za-z0-9&',-]|(?:\.[A-Z]))+(?:[ \t]+[A-Z](?:[A-Za-z0-9&',-]|(?:\.[A-Z]))+){0,7}[ \t]+(?:LLC|L\.L\.C\.|Inc\.?|Incorporated|Corp\.?|Corporation|Ltd\.?|Limited|LLP|L\.L\.P\.|S\.A\.E\.|SAE|GmbH|PLC|Group|Holdings|Solutions|Technologies|Systems|Partners|Ventures|Enterprises|Industries|Labs|BioLabs|Analytics|Robotics))[ \t]*\([ \t]*(?:hereinafter[ \t]+(?:referred[ \t]+to[ \t]+as[ \t]+)?)?["“]([A-Za-z0-9&\-_ \t]{2,25})["”][ \t]*\)/g;

  for (const m of rawText.matchAll(definedPartyRegex)) {
    const fullEntity = m[1]
      ?.replace(/^(?:The|This|Each|Any|Such|Between|For|Of|By|And)[ \t]+/i, '')
      .trim();
    const shortAlias = m[2]?.trim();
    if (fullEntity && !isLegalAllowlistedEntity(fullEntity, 'Organization', rawText)) {
      pushCandidate(fullEntity, 'Organization', 'deterministic');
      discoveredOrgNames.push(fullEntity);
    }
    if (shortAlias && !isLegalAllowlistedEntity(shortAlias, 'Organization', rawText)) {
      pushCandidate(shortAlias, 'Organization', 'deterministic');
    }
  }

  // 2b. Standalone Corporate / Legal Entities (without immediate parenthetical)
  for (const m of rawText.matchAll(
    /\b[A-Z](?:[A-Za-z0-9&'-]|(?:\.[A-Z]))+(?:[ \t]+[A-Z](?:[A-Za-z0-9&'-]|(?:\.[A-Z]))+){0,6}[ \t]+(?:Corp\.?|Corporation|LLC|L\.L\.C\.|Inc\.?|Incorporated|Ltd\.?|Limited|LLP|L\.L\.P\.|GmbH|S\.A\.E\.|SAE|Pvt\.?[ \t]*Ltd\.?|PLC|Group|Holdings|Partners|Ventures|Enterprises|Industries|Solutions|Systems|Technologies|Labs|BioLabs|Analytics|Robotics)\b/g
  )) {
    const cleanedOrg = m[0]
      .replace(/^(?:The|This|Each|Any|Such|Between|For|Of|By|And)[ \t]+/i, '')
      .trim();
    const alreadyCoveredByLongerOrg = candidates.some(
      (c) =>
        c.category === 'Organization' &&
        c.value.toLowerCase().startsWith(cleanedOrg.toLowerCase()) &&
        c.value.length > cleanedOrg.length
    );
    if (!alreadyCoveredByLongerOrg && !isLegalAllowlistedEntity(cleanedOrg, 'Organization', rawText)) {
      pushCandidate(cleanedOrg, 'Organization', 'deterministic');
      discoveredOrgNames.push(cleanedOrg);
    }
  }

  // 2c. Parenthetical defined-term aliases separated by jurisdiction/address text, e.g. LLC, located at ... ("NileTech")
  for (const m of rawText.matchAll(
    /\([ \t]*(?:hereinafter[ \t]+(?:referred[ \t]+to[ \t]+as[ \t]+)?)?["“']([A-Z][A-Za-z0-9&' \t-]{1,25})["”'][ \t]*\)/g
  )) {
    const alias = m[1]?.trim();
    if (alias && !isLegalAllowlistedEntity(alias, 'Organization', rawText)) {
      pushCandidate(alias, 'Organization', 'deterministic');
    }
  }

  // 2d. Synchronize short stem aliases from full company names when used standalone across body pages
  for (const fullOrg of discoveredOrgNames) {
    const firstWord = fullOrg.split(/[ \t]+/)[0]?.replace(/[^A-Za-z0-9-]/g, '') ?? '';
    if (firstWord.length >= 4 && !GENERIC_ORG_FIRST_WORDS.has(firstWord.toLowerCase())) {
      const standalonePattern = buildEntityMatchRegex(firstWord);
      const matches = rawText.match(standalonePattern) ?? [];
      const fullMatches = rawText.match(buildEntityMatchRegex(fullOrg)) ?? [];
      if (matches.length > fullMatches.length) {
        const withoutFullOrg = rawText.replace(buildEntityMatchRegex(fullOrg), ' ');
        const aliasMatch = withoutFullOrg.match(standalonePattern);
        if (aliasMatch?.[0]) {
          pushCandidate(aliasMatch[0], 'Organization', 'deterministic');
        }
      }
    }
  }

  // 2e. Deterministic Project Codenames, Quoted Codenames & Signatories (supplements Layer 3 Nano NER)
  for (const m of rawText.matchAll(/\bProject[ \t]+[A-Z][a-zA-Z0-9_-]{2,24}\b/g)) {
    pushCandidate(m[0], 'Secret / Custom', 'deterministic');
  }
  for (const m of rawText.matchAll(
    /(?:algorithm|engine|codenamed?|platform|model|protocol|architecture|product|module|framework)[ \t]+(?:known[ \t]+as[ \t]+|called[ \t]+)?["“']([A-Za-z0-9._ \t-]{2,40})["”']/gi
  )) {
    if (m[1]) pushCandidate(m[1], 'Secret / Custom', 'deterministic');
  }
  for (const m of rawText.matchAll(
    /["“']([A-Z][A-Za-z0-9._-]{2,30}(?:[ \t]+[A-Z][A-Za-z0-9._-]{1,20}){0,2})["”']/g
  )) {
    const quoted = m[1]?.trim();
    if (quoted && !isLegalAllowlistedEntity(quoted, 'Secret / Custom', rawText)) {
      if (!seenNormalized.has(quoted.toLowerCase())) {
        pushCandidate(quoted, 'Secret / Custom', 'deterministic');
      }
    }
  }

  // Require at least one lowercase letter in name words so ALL-CAPS org names (e.g. FORTE CLOUD) are not misclassified as Person
  const mixedCaseNameWord = `[A-Z][A-Za-z'’-]*[a-z][A-Za-z'’-]*`;
  const personNameChunk = `${mixedCaseNameWord}(?:[ \\t]+(?:[A-Z]\\.?|${mixedCaseNameWord})){1,3}`;
  const personCueRegex = new RegExp(
    `(?:By:|Name:|Signature:|Attention:|Attn:|Signatory:|Signed[ \\t]+by:|Authorized[ \\t]+Representative:|Point[ \\t]+of[ \\t]+Contact:|Contact:|represented[ \\t]+by|contacts[ \\t]+are)[ \\t_]+(${personNameChunk})(?=[ \\t_]*[,(\\r\\n]|$)`,
    'g'
  );
  for (const m of rawText.matchAll(personCueRegex)) {
    if (m[1]) pushCandidate(m[1], 'Person', 'deterministic');
  }

  const underscoredSignatureRegex = new RegExp(
    `_{2,}[ \\t]*(${personNameChunk})[ \\t]*_{2,}`,
    'g'
  );
  for (const m of rawText.matchAll(underscoredSignatureRegex)) {
    if (m[1]) pushCandidate(m[1], 'Person', 'deterministic');
  }

  const personAboveOrBelowSignatureLineRegex = new RegExp(
    `(?:^|\\r?\\n)[ \\t]*(?:(${personNameChunk})[ \\t]*\\r?\\n[ \\t]*_{4,}|_{4,}[ \\t]*\\r?\\n[ \\t]*(${personNameChunk}))(?=[ \\t]*(?:\\r?\\n|$))`,
    'g'
  );
  for (const m of rawText.matchAll(personAboveOrBelowSignatureLineRegex)) {
    const candidate = m[1] || m[2];
    if (candidate) pushCandidate(candidate, 'Person', 'deterministic');
  }

  const personBeforeTitleRegex = new RegExp(
    `(?:_{2,}[ \\t]*)?(${personNameChunk})(?:[ \\t]*_{2,})?(?:[ \\t]*,[ \\t]*|[ \\t]*\\r?\\n[ \\t]*)(?:Chief[ \\t]+[A-Za-z \\t]+Officer|VP\\b|Vice[ \\t]+President|General[ \\t]+Counsel|Managing[ \\t]+Director|Director|Partner|Founder|CEO|CTO|COO|CFO|Head[ \\t]+of)`,
    'g'
  );
  for (const m of rawText.matchAll(personBeforeTitleRegex)) {
    if (m[1]) pushCandidate(m[1], 'Person', 'deterministic');
  }

  const personBeforeEmailRegex = new RegExp(
    `(${personNameChunk})[ \\t]*\\([ \\t]*[a-zA-Z0-9._%+-]+@`,
    'g'
  );
  for (const m of rawText.matchAll(personBeforeEmailRegex)) {
    if (m[1]) pushCandidate(m[1], 'Person', 'deterministic');
  }

  // =========================================================================
  // LAYER 3 MERGE: Unstructured NER entities from Chunked Gemini Nano
  // =========================================================================
  for (const item of aiCandidates) {
    if (!item.original || /[\r\n]/.test(item.original)) continue;
    const mappedCategory = CODE_TO_ENTITY_CATEGORY[item.category] ?? 'Secret / Custom';
    pushCandidate(item.original, mappedCategory, item.detectedBy ?? 'nano');
  }

  return buildSequentialTokens(candidates);
}

export function applyTokenMasking(rawText: string, tokens: EntityToken[]): string {
  let result = rawText;
  // Sort by original string length descending so longer legal names match before substrings/aliases
  const activeTokens = [...tokens]
    .filter((t) => t.masked && t.originalValue.length > 0 && !/[\r\n]/.test(t.originalValue))
    .sort((a, b) => b.originalValue.length - a.originalValue.length);

  for (const entry of activeTokens) {
    const regex = buildEntityMatchRegex(entry.originalValue);
    // Split on already-inserted [TOKEN_n] markers so shorter aliases never corrupt existing tokens
    const segments = result.split(/(\[[A-Z_]+_\d+\])/g);
    result = segments
      .map((seg) => (/^\[[A-Z_]+_\d+\]$/.test(seg) ? seg : seg.replace(regex, entry.token)))
      .join('');
  }
  return result;
}

export function rehydrateRedlinedText(textWithTokens: string, tokens: EntityToken[]): string {
  let result = textWithTokens;
  for (const entry of tokens) {
    result = result.split(entry.token).join(entry.originalValue);
  }
  return result;
}

// =========================================================================
// LAYER 4: Pre-Flight Leak Verification Gate
// =========================================================================
export function detectUnmaskedSensitiveLeaks(scrubbedText: string): PreFlightLeakFlag[] {
  const flags: PreFlightLeakFlag[] = [];
  const seen = new Set<string>();

  const pushFlag = (snippet: string, reason: string, category: EntityCategory) => {
    const cleaned = normalizeCandidateValue(snippet);
    if (!cleaned || /^\[[A-Z_]+_\d+\]$/.test(cleaned)) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    flags.push({ snippet: cleaned, reason, category });
  };

  // Strip already-tokenized placeholders with neutral spaces to avoid false matches across boundaries
  const unmaskedView = scrubbedText.replace(/\[[A-Z_]+_\d+\]/g, '   ');

  // 1. Unmasked @ emails
  for (const m of unmaskedView.matchAll(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g)) {
    pushFlag(m[0], 'Unmasked email address', 'Email');
  }

  // 2. Unmasked currency symbols ($, €, £, ¥)
  for (const m of unmaskedView.matchAll(
    /[$€£¥][ \t]?\d[\d,.]*(?:[ \t]?(?:million|billion|USD|EUR|EGP|GBP|SAR|AED))?|\b[$€£¥]\b/gi
  )) {
    pushFlag(m[0], 'Unmasked currency symbol / financial value', 'Currency / Financial');
  }

  // 3. Unmasked corporate suffixes (LLC, Inc., Corp., Ltd., S.A.E.) — use (?!\w) after period-ending suffixes
  for (const m of unmaskedView.matchAll(
    /\b(?:[A-Z](?:[A-Za-z0-9&'-]|(?:\.[A-Z]))+[ \t]+){0,6}(?:LLC|L\.L\.C\.|Inc\.?|Corp\.?|Ltd\.?|S\.A\.E\.)(?!\w)/g
  )) {
    pushFlag(m[0], 'Unmasked corporate suffix / organization', 'Organization');
  }

  // 4. Unmasked street numbers + street keywords (case-sensitive city words prevent capturing lowercase "for"/"and")
  for (const m of unmaskedView.matchAll(
    /\b\d{1,5}(?:st|nd|rd|th)?[ \t]+[^\r\n;()]{1,45}?\b(?:[Ss]treet|STREET|[Ss]t\.?|ST\.?|[Rr]oad|ROAD|[Rr]d\.?|RD\.?|[Aa]venue|AVENUE|[Aa]ve\.?|AVE\.?|[Bb]oulevard|BOULEVARD|[Bb]lvd\.?|BLVD\.?|[Cc]orniche|CORNICHE|[Ss]quare|SQUARE|[Dd]istrict|DISTRICT|[Ff]loor|FLOOR|[Ss]uite|SUITE|[Bb]uilding|BUILDING|[Tt]ower|TOWER|[Mm]aadi|MAADI|[Hh]elwan|HELWAN|[Nn]asr[ \t]+[Cc]ity|[Hh]eliopolis|HELIOPOLIS|[Zz]amalek|ZAMALEK)(?:,[ \t]*[A-Z][A-Za-z.''-]+(?:[ \t]+[A-Z][A-Za-z.''-]+){0,2}){0,3}(?:,?[ \t]+[A-Z]{2}[ \t]+\d{5}(?:-\d{4})?|[ \t]+\d{4,6})?/g
  )) {
    pushFlag(m[0], 'Unmasked street address', 'Address / Location');
  }

  // 5. Unmasked SSNs, international phone numbers, or API keys
  for (const m of unmaskedView.matchAll(/\b\d{3}-\d{2}-\d{4}\b/g)) {
    pushFlag(m[0], 'Unmasked SSN / Tax identifier', 'Tax / Gov ID');
  }
  for (const m of unmaskedView.matchAll(
    /(?:^|(?<=[^\w]))\+\d{1,3}[-. \t]?\(?\d{2,4}\)?[-. \t]?\d{3,4}[-. \t]?\d{3,4}\b/g
  )) {
    pushFlag(m[0], 'Unmasked international phone number', 'Phone');
  }
  for (const m of unmaskedView.matchAll(
    /\b(?:sk|pk|rk|ak|ghp|gho|xoxb|xoxp|AIza)[_-]?[A-Za-z0-9_-]{12,}\b/g
  )) {
    pushFlag(m[0], 'Unmasked API key or secret token', 'Secret / Custom');
  }

  return flags.slice(0, 8);
}

export function verifyNoUnmaskedSensitiveLeaks(scrubbedText: string): string | null {
  const flags = detectUnmaskedSensitiveLeaks(scrubbedText);
  if (flags.length === 0) return null;

  const previewList = flags.map((f) => `"${f.snippet}" (${f.reason})`).join(', ');
  return `Cloud escalation blocked by Pre-Flight Leak Gate — unmasked identifier(s) found: ${previewList}. Click a flagged item below to mask it before escalating.`;
}

function chunkTextForNano(text: string, maxChunkChars = 1200): string[] {
  const paragraphs = text.split(/\n{2,}/);
  const chunks: string[] = [];
  let current = '';

  const flush = () => {
    const trimmed = current.trim();
    if (trimmed) chunks.push(trimmed);
    current = '';
  };

  for (const para of paragraphs) {
    const cleanPara = para.trim();
    if (!cleanPara) continue;

    if (cleanPara.length > maxChunkChars) {
      flush();
      const lines = cleanPara.split(/\n/);
      let subChunk = '';
      for (const line of lines) {
        if (subChunk && subChunk.length + line.length + 1 > maxChunkChars) {
          chunks.push(subChunk.trim());
          subChunk = line;
        } else {
          subChunk = subChunk ? `${subChunk}\n${line}` : line;
        }
      }
      if (subChunk.trim()) {
        // Hard-split single giant line if still > maxChunkChars
        for (let i = 0; i < subChunk.length; i += maxChunkChars) {
          chunks.push(subChunk.slice(i, i + maxChunkChars).trim());
        }
      }
      continue;
    }

    if (current && current.length + cleanPara.length + 2 > maxChunkChars) {
      flush();
      current = cleanPara;
    } else {
      current = current ? `${current}\n\n${cleanPara}` : cleanPara;
    }
  }
  flush();

  return chunks;
}

function buildDeterministicLocalFindings(
  scrubbedText: string,
  playbook: LegalPlaybook
): ClauseFindingDraft[] {
  const findings: ClauseFindingDraft[] = [];
  const lower = scrubbedText.toLowerCase();

  if (/in perpetuity|perpetual\s+confidential/i.test(scrubbedText)) {
    findings.push({
      id: 'loc_perpetual_nda',
      clauseTitle: 'Perpetual Confidentiality Obligation',
      severity: 'critical',
      sourceEngine: 'local_ruleset',
      excerpt: extractSurroundingSentence(scrubbedText, /in perpetuity|perpetual/i),
      riskRationale:
        'Creates indefinite compliance liability for non-trade-secret business information.',
      suggestedRedline:
        'Confidentiality obligations for general Confidential Information shall survive for three (3) years from the date of disclosure, and for Trade Secrets solely for so long as such information remains a trade secret under applicable law.',
      resolutionState: 'pending',
    });
  }

  if (/not to directly or indirectly solicit|non-solicit|non-compete|competing/i.test(scrubbedText)) {
    findings.push({
      id: 'loc_nonsolicit_trap',
      clauseTitle: 'Embedded Non-Solicitation / Non-Compete Covenant',
      severity: 'critical',
      sourceEngine: 'local_ruleset',
      excerpt: extractSurroundingSentence(scrubbedText, /solicit|competing/i),
      riskRationale:
        'Restrictive commercial covenants embedded inside an NDA or services agreement pose severe operational lock-out risk.',
      suggestedRedline:
        'Delete the non-compete restriction entirely. Any non-solicitation clause must be limited to twelve (12) months and strictly exclude general job postings or unsolicited outreach.',
      resolutionState: 'pending',
    });
  }

  if (/without cap|without limitation|shall be unlimited/i.test(scrubbedText)) {
    findings.push({
      id: 'loc_uncapped_liability',
      clauseTitle: 'Uncapped Indemnification / Liability Exposure',
      severity: 'critical',
      sourceEngine: 'local_ruleset',
      excerpt: extractSurroundingSentence(scrubbedText, /without cap|without limitation|unlimited/i),
      riskRationale: `Violates your playbook cap ("${playbook.maxLiabilityCap}") by exposing the company to unbounded damages.`,
      suggestedRedline: `Except for willful misconduct or fraud, each party's aggregate liability arising out of or related to this Agreement (including indemnification obligations) shall not exceed ${playbook.maxLiabilityCap}.`,
      resolutionState: 'pending',
    });
  }

  if (/automatically renew/i.test(scrubbedText)) {
    const noticeMatch = scrubbedText.match(/at least\s+(?:ninety\s*\()?\s*(\d+)\s*\)?\s*days/i);
    const contractDays = noticeMatch ? Number(noticeMatch[1]) : 90;
    if (contractDays > playbook.autoRenewalNoticeDays) {
      findings.push({
        id: 'loc_autorenewal_window',
        clauseTitle: `Extended Auto-Renewal Lock-In (${contractDays}-Day Notice)`,
        severity: 'moderate',
        sourceEngine: 'local_ruleset',
        excerpt: extractSurroundingSentence(scrubbedText, /automatically renew/i),
        riskRationale: `Requires ${contractDays} days prior notice, exceeding your playbook standard of ${playbook.autoRenewalNoticeDays} days.`,
        suggestedRedline: `Following the Initial Term, this Agreement shall renew solely upon mutual written agreement or unless either party gives written notice at least ${playbook.autoRenewalNoticeDays} days prior to expiration.`,
        resolutionState: 'pending',
      });
    }
  }

  if (/all inventions|background tools|irrevocably assigns/i.test(scrubbedText)) {
    findings.push({
      id: 'loc_ip_overreach',
      clauseTitle: 'Overbroad Background IP Assignment',
      severity: 'critical',
      sourceEngine: 'local_ruleset',
      excerpt: extractSurroundingSentence(
        scrubbedText,
        /all inventions|background tools|irrevocably assigns/i
      ),
      riskRationale: `Captures pre-existing tools and off-hours inventions, conflicting with your IP stance (${playbook.ipOwnershipStance.replace(/_/g, ' ')}).`,
      suggestedRedline:
        'Each party retains sole ownership of its Pre-Existing IP and general utilities. Assignment applies strictly to custom Deliverables explicitly paid for and created within the Scope of Work.',
      resolutionState: 'pending',
    });
  }

  if (/net\s*(\d+)/i.test(scrubbedText)) {
    const netMatch = scrubbedText.match(/net\s*(\d+)/i);
    const foundDays = netMatch ? Number(netMatch[1]) : playbook.paymentTermsDays;
    if (foundDays !== playbook.paymentTermsDays) {
      findings.push({
        id: 'loc_payment_terms',
        clauseTitle: `Payment Term Deviation (Net ${foundDays})`,
        severity: 'moderate',
        sourceEngine: 'local_ruleset',
        excerpt: extractSurroundingSentence(scrubbedText, /net\s*\d+/i),
        riskRationale: `Contract specifies Net ${foundDays} compared to your standard playbook setting of Net ${playbook.paymentTermsDays}.`,
        suggestedRedline: `All undisputed invoices shall be payable within ${playbook.paymentTermsDays} days (Net ${playbook.paymentTermsDays}) of receipt.`,
        resolutionState: 'pending',
      });
    }
  }

  const govMatch =
    scrubbedText.match(/laws of the State of ([A-Za-z\s]+?)(?:,|\.)/i) ??
    scrubbedText.match(/laws of (?:the )?([A-Za-z\s]+?)(?:,|\.)/i);
  if (govMatch && !playbook.governingLaw.toLowerCase().includes(govMatch[1].trim().toLowerCase())) {
    findings.push({
      id: 'loc_governing_law',
      clauseTitle: `Governing Law Mismatch (${govMatch[1].trim()})`,
      severity: 'moderate',
      sourceEngine: 'local_ruleset',
      excerpt: extractSurroundingSentence(scrubbedText, /governed by the laws|laws of/i),
      riskRationale: `Selects ${govMatch[1].trim()} law instead of your playbook preference (${playbook.governingLaw}).`,
      suggestedRedline: `This Agreement shall be governed by and construed in accordance with the laws of ${playbook.governingLaw}, without regard to conflict-of-law principles.`,
      resolutionState: 'pending',
    });
  }

  if (findings.length === 0 && lower.length > 0) {
    findings.push({
      id: 'loc_baseline_clean',
      clauseTitle: 'Baseline Local Scan Complete',
      severity: 'acceptable',
      sourceEngine: 'local_ruleset',
      excerpt: scrubbedText.slice(0, 220),
      riskRationale:
        'No deterministic red-flag patterns detected locally. Escalate the scrubbed text to Cloud Gemini for full nuanced legal reasoning.',
      suggestedRedline: 'No immediate local replacement required.',
      resolutionState: 'accepted',
    });
  }

  return findings;
}

function extractSurroundingSentence(text: string, pattern: RegExp): string {
  const match = text.match(pattern);
  if (!match || match.index === undefined) {
    return text.slice(0, 220);
  }
  const start = Math.max(0, text.lastIndexOf('\n', match.index));
  const end = text.indexOf('\n', match.index + match[0].length);
  return text
    .slice(start, end === -1 ? Math.min(text.length, start + 340) : end)
    .trim()
    .slice(0, 1200);
}

const VALID_ENTITY_CODES = new Set<StructuredEntityCode>(['ORG', 'PERSON', 'ADDRESS', 'SECRET']);

function parseStructuredEntitiesJson(rawModelText: string): StructuredEntityCandidate[] {
  const cleaned = rawModelText
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();

  let parsedUnknown: unknown = null;
  try {
    parsedUnknown = JSON.parse(cleaned);
  } catch {
    const objMatch = cleaned.match(/\{[\s\S]*\}/);
    const arrMatch = cleaned.match(/\[[\s\S]*\]/);
    const candidateJson = objMatch?.[0] ?? arrMatch?.[0];
    if (!candidateJson) return [];
    try {
      parsedUnknown = JSON.parse(candidateJson);
    } catch {
      return [];
    }
  }

  const rawList = Array.isArray(parsedUnknown)
    ? parsedUnknown
    : parsedUnknown &&
        typeof parsedUnknown === 'object' &&
        Array.isArray((parsedUnknown as { entities?: unknown[] }).entities)
      ? (parsedUnknown as { entities: unknown[] }).entities
      : [];

  const results: StructuredEntityCandidate[] = [];
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as { original?: unknown; category?: unknown };
    const original = typeof rec.original === 'string' ? rec.original.trim() : '';
    const category =
      typeof rec.category === 'string'
        ? (rec.category.trim().toUpperCase() as StructuredEntityCode)
        : null;
    if (original && !/[\r\n]/.test(original) && category && VALID_ENTITY_CODES.has(category)) {
      results.push({ original, category });
    }
  }
  return results;
}

export async function runOnDeviceFirewallAndTriage(params: {
  rawText: string;
  customBlocklist: string[];
  playbook: LegalPlaybook;
  nanoState: NanoAvailabilityState;
  isOnline: boolean;
  routingPolicy?: RoutingPolicy;
}): Promise<{
  tokens: EntityToken[];
  scrubbedText: string;
  findings: ClauseFindingDraft[];
  inferenceSource: InferenceSourceTag;
  usedOnDeviceNano: boolean;
}> {
  const {
    rawText,
    customBlocklist,
    playbook,
    nanoState,
    isOnline,
    routingPolicy = 'smart_hybrid',
  } = params;

  // Step 1: Run Layer 1 + Layer 2 deterministic pass first (0 ms)
  const deterministicTokens = extractSensitiveEntities(rawText, customBlocklist);
  const preScrubbedText = applyTokenMasking(rawText, deterministicTokens);

  let usedOnDeviceNano = false;
  const aiEntities: Array<{
    original: string;
    category: StructuredEntityCode;
    detectedBy: 'nano' | 'hybrid_cloud';
  }> = [];

  // Step 2 (LAYER 3): Chunked Gemini Nano NER on <=1,200-char clause chunks (PREFER_ON_DEVICE / ONLY_ON_DEVICE)
  const shouldInvokeEntityModel =
    (routingPolicy === 'smart_hybrid' && isOnline) || nanoState === 'available';

  if (shouldInvokeEntityModel) {
    try {
      const entityMode =
        routingPolicy === 'smart_hybrid' && isOnline
          ? InferenceMode.PREFER_ON_DEVICE
          : InferenceMode.ONLY_ON_DEVICE;

      const entityModel = createHybridModel(entityMode, {
        onDeviceParams: {
          createOptions: {
            initialPrompts: [
              {
                role: 'system',
                content: [{ type: 'text', value: ENTITY_EXTRACTION_SYSTEM_PROMPT }],
              },
            ],
          },
        },
        inCloudParams: {
          systemInstruction: ENTITY_EXTRACTION_SYSTEM_PROMPT,
          generationConfig: {
            temperature: 0,
            responseMimeType: 'application/json',
          },
        },
      });

      const chunks = chunkTextForNano(preScrubbedText, 1200);
      for (const chunk of chunks) {
        const entityPrompt = [
          'Extract remaining unstructured entities from this contract clause chunk as strict JSON: { "entities": [{ "original": "...", "category": "ORG" | "PERSON" | "ADDRESS" | "SECRET" }] }.',
          'Extract ONLY: (1) company/organization names including standalone ALL-CAPS organization names without corporate suffixes (e.g., "FORTE CLOUD"), (2) individual person names and all signatory names printed above, below, or inside signature lines (without surrounding underscores), (3) physical office/street locations, and (4) quoted secret project/algorithm codenames.',
          'NEVER mask: legal headings ("Effective Date", "Dispute Resolution", "Governing Law", "Confidential Information", "Purpose", "Exclusions", "Term", "Indemnification", "Limitation of Liability", "Force Majeure", "Party", "Parties", "Discloser", "Recipient"), job/role titles ("Cloud Engineer", "Technical Manager", "Chief Executive Officer", "VP of Sales", "CEO", "CTO", "VP"), or relative terms/durations ("1x of your annual base salary", "15 days", "45 hours", "30 days").',
          '',
          chunk,
        ].join('\n');

        const entityResult = await entityModel.generateContent(entityPrompt);
        const source = entityResult.response.inferenceSource;
        const detectedBy: 'nano' | 'hybrid_cloud' =
          source === InferenceSource.ON_DEVICE ? 'nano' : 'hybrid_cloud';

        if (source === InferenceSource.ON_DEVICE) {
          usedOnDeviceNano = true;
        }

        const parsedEntities = parseStructuredEntitiesJson(entityResult.response.text());
        for (const item of parsedEntities) {
          aiEntities.push({
            original: item.original,
            category: item.category,
            detectedBy,
          });
        }
      }
    } catch (err) {
      console.warn(
        'Layer 3 chunked NER fell back cleanly to Layer 1 & Layer 2 deterministic pipeline:',
        err
      );
    }
  }

  // Re-build unified dictionary (Layers 1 + 2 + 3) and mask longest-first case-insensitively
  const tokens = extractSensitiveEntities(rawText, customBlocklist, aiEntities);
  const scrubbedText = applyTokenMasking(rawText, tokens);

  // Local clause triage on scrubbed text
  let findings = buildDeterministicLocalFindings(scrubbedText, playbook);

  // If Chrome Gemini Nano is available on-device, run ONLY_ON_DEVICE clause triage on scrubbedText
  if (nanoState === 'available') {
    try {
      const localModel = createHybridModel(InferenceMode.ONLY_ON_DEVICE);
      const nanoPrompt = [
        'Analyze this already-redacted contract excerpt strictly on-device.',
        'Return a JSON array of up to 3 objects with keys: clauseTitle, severity ("critical"|"moderate"|"acceptable"), excerpt, riskRationale, suggestedRedline.',
        `Playbook liability cap: ${playbook.maxLiabilityCap}. Governing law: ${playbook.governingLaw}.`,
        '',
        scrubbedText.slice(0, 4500),
      ].join('\n');

      const result = await localModel.generateContent(nanoPrompt);
      const source = result.response.inferenceSource;
      if (source === InferenceSource.ON_DEVICE) {
        usedOnDeviceNano = true;
        const text = result.response.text();
        const jsonMatch = text.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]) as Array<{
            clauseTitle?: string;
            severity?: string;
            excerpt?: string;
            riskRationale?: string;
            suggestedRedline?: string;
          }>;
          if (Array.isArray(parsed) && parsed.length > 0) {
            const nanoFindings: ClauseFindingDraft[] = parsed.slice(0, 4).map((f, idx) => ({
              id: `nano_${Date.now()}_${idx}`,
              clauseTitle: String(f.clauseTitle ?? 'On-Device Nano Finding').slice(0, 120),
              severity:
                f.severity === 'critical' || f.severity === 'moderate' || f.severity === 'acceptable'
                  ? f.severity
                  : 'moderate',
              sourceEngine: 'on_device_nano',
              excerpt: String(f.excerpt ?? '').slice(0, 1200),
              riskRationale: String(f.riskRationale ?? '').slice(0, 1200),
              suggestedRedline: String(f.suggestedRedline ?? '').slice(0, 2000),
              resolutionState: 'pending',
            }));
            const existingTitles = new Set(nanoFindings.map((n) => n.clauseTitle.toLowerCase()));
            findings = [
              ...nanoFindings,
              ...findings.filter((d) => !existingTitles.has(d.clauseTitle.toLowerCase())),
            ];
          }
        }
      }
    } catch (err) {
      console.warn('On-device Gemini Nano clause triage fell back to deterministic ruleset:', err);
    }
  }

  const inferenceSource: InferenceSourceTag = usedOnDeviceNano
    ? 'on_device_nano'
    : isOnline
      ? 'local_deterministic'
      : 'offline_queued';

  return {
    tokens,
    scrubbedText,
    findings,
    inferenceSource,
    usedOnDeviceNano,
  };
}
