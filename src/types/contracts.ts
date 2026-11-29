export type RoutingPolicy = 'smart_hybrid' | 'air_gapped_local' | 'manual_gate';

export type ContractType =
  | 'Mutual NDA'
  | 'Enterprise MSA'
  | 'Contractor IP Agreement'
  | 'Employment Offer Letter'
  | 'Vendor DPA'
  | 'Custom Agreement';

export type AuditStatus = 'scrubbed_local' | 'cloud_synthesized' | 'finalized';

export type RiskPosture = 'low' | 'moderate' | 'critical';

export type FindingSeverity = 'critical' | 'moderate' | 'acceptable';

export type InferenceSourceTag =
  | 'on_device_nano'
  | 'local_deterministic'
  | 'hybrid_cloud_gemini'
  | 'offline_queued';

export type FindingEngine = 'on_device_nano' | 'local_ruleset' | 'cloud_gemini';

export type ResolutionState = 'pending' | 'accepted' | 'dismissed';

export type IpOwnershipStance =
  | 'vendor_retains_background'
  | 'mutual_work_product'
  | 'client_owns_deliverables';

export type EntityCategory =
  | 'Organization'
  | 'Person'
  | 'Address / Location'
  | 'Date'
  | 'Secret / Custom'
  | 'Currency / Financial'
  | 'Equity / Grant'
  | 'URL / Domain'
  | 'Contact'
  | 'Email'
  | 'Phone'
  | 'Tax / Gov ID';

export interface EntityToken {
  id: string;
  token: string;
  originalValue: string;
  category: EntityCategory;
  masked: boolean;
  detectedBy: 'nano' | 'hybrid_cloud' | 'deterministic' | 'custom';
}

export interface ClauseFindingDraft {
  id: string;
  clauseTitle: string;
  severity: FindingSeverity;
  sourceEngine: FindingEngine;
  excerpt: string;
  riskRationale: string;
  suggestedRedline: string;
  resolutionState: ResolutionState;
}

export interface LegalPlaybook {
  id: string;
  ownerId: string;
  name: string;
  governingLaw: string;
  maxLiabilityCap: string;
  paymentTermsDays: number;
  ipOwnershipStance: IpOwnershipStance;
  autoRenewalNoticeDays: number;
  customDirectives: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ContractAuditRecord {
  id: string;
  ownerId: string;
  title: string;
  contractType: ContractType;
  routingPolicy: RoutingPolicy;
  inferenceSource: InferenceSourceTag;
  status: AuditStatus;
  riskPosture: RiskPosture;
  wordCount: number;
  entitiesMaskedCount: number;
  redactionCategories: string[];
  redactedSummary: string;
  scrubbedText: string;
  findingsCount: number;
  criticalCount: number;
  hasPendingWrites?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RawContractVaultEntry {
  auditId: string;
  rawText: string;
  entityTokens: EntityToken[];
  customBlocklist: string[];
  updatedAtIso: string;
}

export type NanoAvailabilityState =
  | 'checking'
  | 'available'
  | 'downloadable'
  | 'downloading'
  | 'unavailable';

// Synchronized verbatim with firebase-blueprint.json and firestore.rules
export const VALIDATION_LIMITS = {
  idRegex: /^[a-zA-Z0-9_-]+$/,
  idMaxLength: 128,
  titleMinLength: 2,
  titleMaxLength: 120,
  playbookNameMaxLength: 80,
  governingLawMaxLength: 80,
  maxLiabilityCapMaxLength: 120,
  customDirectivesMaxLength: 1000,
  redactedSummaryMaxLength: 4000,
  scrubbedTextMaxLength: 30000,
  excerptMaxLength: 1200,
  rationaleMaxLength: 1200,
  redlineMaxLength: 2000,
  maxRedactionCategories: 10,
  maxFindings: 50,
} as const;
