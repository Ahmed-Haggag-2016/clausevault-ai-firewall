import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Cpu,
  Download,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  Lock,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { SAMPLE_CONTRACTS } from '../data/sampleContracts';
import { FinalizedOutcomeChart } from './FinalizedOutcomeChart';
import { generateAuditPdfReport } from '../lib/pdfReport';
import {
  applyTokenMasking,
  buildEntityMatchRegex,
  detectUnmaskedSensitiveLeaks,
  rehydrateRedlinedText,
  verifyNoUnmaskedSensitiveLeaks,
} from '../lib/privacyFirewall';
import {
  VALIDATION_LIMITS,
  type AuditStatus,
  type ClauseFindingDraft,
  type ContractType,
  type EntityCategory,
  type EntityToken,
  type InferenceSourceTag,
  type LegalPlaybook,
  type NanoAvailabilityState,
  type ResolutionState,
  type RiskPosture,
  type RoutingPolicy,
} from '../types/contracts';

interface ReviewStudioProps {
  activeAuditId: string | null;
  title: string;
  onChangeTitle: (val: string) => void;
  contractType: ContractType;
  onChangeContractType: (val: ContractType) => void;
  routingPolicy: RoutingPolicy;
  onChangeRoutingPolicy: (val: RoutingPolicy) => void;
  rawText: string;
  onChangeRawText: (val: string) => void;
  tokens: EntityToken[];
  onToggleTokenMask: (tokenId: string) => void;
  onMaskFlaggedSnippet: (snippet: string, category: EntityCategory) => void;
  customBlocklist: string[];
  onAddBlocklistTerm: (term: string) => void;
  onRemoveBlocklistTerm: (term: string) => void;
  findings: ClauseFindingDraft[];
  onUpdateResolution: (findingId: string, state: ResolutionState) => void;
  auditStatus: AuditStatus | null;
  riskPosture: RiskPosture;
  inferenceSource: InferenceSourceTag | null;
  cloudEngineLabel?: string | null;
  executiveSummary: string;
  activePlaybook: LegalPlaybook;
  isOnline: boolean;
  nanoState: NanoAvailabilityState;
  isRunningLocal: boolean;
  isRunningCloud: boolean;
  isSignedIn: boolean;
  localVaultMissing: boolean;
  savedEntitiesMaskedCount?: number;
  errorBanner: string | null;
  statusBanner: string | null;
  onDismissError: () => void;
  onLoadTemplate: (templateId: string) => void;
  onRunLocalFirewall: () => void;
  onEscalateToCloud: () => void;
  onFinalizeAudit: () => void;
  onSignIn: () => void;
}

function renderHighlightedRaw(rawText: string, tokens: EntityToken[]) {
  const activeTokens = [...tokens]
    .filter((t) => t.masked && t.originalValue.length > 0)
    .sort((a, b) => b.originalValue.length - a.originalValue.length);
  if (activeTokens.length === 0) {
    return <span>{rawText}</span>;
  }

  const partsPattern = activeTokens
    .map((t) => buildEntityMatchRegex(t.originalValue).source)
    .join('|');
  const combinedRegex = new RegExp(`(${partsPattern})`, 'gi');

  const segments: Array<{ text: string; highlighted: boolean }> = [];
  let lastIndex = 0;
  for (const match of rawText.matchAll(combinedRegex)) {
    const start = match.index ?? 0;
    if (start > lastIndex) {
      segments.push({ text: rawText.slice(lastIndex, start), highlighted: false });
    }
    segments.push({ text: match[0], highlighted: true });
    lastIndex = start + match[0].length;
  }
  if (lastIndex < rawText.length) {
    segments.push({ text: rawText.slice(lastIndex), highlighted: false });
  }

  return segments.map((seg, idx) =>
    seg.highlighted ? (
      <mark
        key={idx}
        className="bg-amber-100 text-slate-900 px-0.5 rounded-xs border-b border-amber-400"
      >
        {seg.text}
      </mark>
    ) : (
      <React.Fragment key={idx}>{seg.text}</React.Fragment>
    )
  );
}

function renderHighlightedScrubbed(scrubbedText: string, tokens: EntityToken[]) {
  const activeTokens = tokens.filter((t) => t.masked);
  if (activeTokens.length === 0) {
    return <span>{scrubbedText}</span>;
  }
  const escaped = activeTokens.map((t) => t.token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'g');
  const parts = scrubbedText.split(regex);
  const lookup = new Set(activeTokens.map((t) => t.token));

  return parts.map((part, idx) =>
    lookup.has(part) ? (
      <span
        key={idx}
        className="font-mono text-xs font-medium bg-blue-50 text-blue-800 px-1 py-0.5 rounded-xs border border-blue-200"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

function formatEngineName(engine: ClauseFindingDraft['sourceEngine']) {
  if (engine === 'on_device_nano') return 'On-Device Gemini Nano';
  if (engine === 'cloud_gemini') return 'Cloud Gemini Synthesis';
  return 'Local Privacy Ruleset';
}

function formatSeverityLabel(severity: ClauseFindingDraft['severity']) {
  if (severity === 'critical') return 'Critical Risk';
  if (severity === 'moderate') return 'Moderate Deviation';
  return 'Playbook Aligned';
}

function formatDetectedByLabel(source: EntityToken['detectedBy']): {
  label: string;
  classes: string;
} {
  if (source === 'nano') {
    return {
      label: 'Gemini Nano',
      classes: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    };
  }
  if (source === 'hybrid_cloud') {
    return {
      label: 'Hybrid AI',
      classes: 'bg-blue-50 text-blue-800 border-blue-200',
    };
  }
  if (source === 'custom') {
    return {
      label: 'Custom Blocklist',
      classes: 'bg-purple-50 text-purple-800 border-purple-200',
    };
  }
  return {
    label: 'Deterministic',
    classes: 'bg-slate-100 text-slate-700 border-slate-200',
  };
}

export function ReviewStudio({
  activeAuditId,
  title,
  onChangeTitle,
  contractType,
  onChangeContractType,
  routingPolicy,
  onChangeRoutingPolicy,
  rawText,
  onChangeRawText,
  tokens,
  onToggleTokenMask,
  onMaskFlaggedSnippet,
  customBlocklist,
  onAddBlocklistTerm,
  onRemoveBlocklistTerm,
  findings,
  onUpdateResolution,
  auditStatus,
  riskPosture,
  inferenceSource,
  cloudEngineLabel,
  executiveSummary,
  activePlaybook,
  isOnline,
  nanoState,
  isRunningLocal,
  isRunningCloud,
  isSignedIn,
  localVaultMissing,
  savedEntitiesMaskedCount,
  errorBanner,
  statusBanner,
  onDismissError,
  onLoadTemplate,
  onRunLocalFirewall,
  onEscalateToCloud,
  onFinalizeAudit,
  onSignIn,
}: ReviewStudioProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [customTermInput, setCustomTermInput] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedScrubbed, setCopiedScrubbed] = useState(false);
  const [showTokenTable, setShowTokenTable] = useState(true);
  const [dismissedNanoNotice, setDismissedNanoNotice] = useState(false);
  const [manualGateApproved, setManualGateApproved] = useState(false);

  const isFinalized = auditStatus === 'finalized';

  useEffect(() => {
    setManualGateApproved(false);
  }, [rawText, tokens, routingPolicy]);

  const scrubbedPreview = useMemo(() => {
    if (localVaultMissing) return rawText;
    return applyTokenMasking(rawText, tokens);
  }, [localVaultMissing, rawText, tokens]);

  const maskedCount =
    localVaultMissing && typeof savedEntitiesMaskedCount === 'number'
      ? savedEntitiesMaskedCount
      : tokens.filter((t) => t.masked).length;
  const wordCount = rawText.trim() ? rawText.trim().split(/\s+/).length : 0;
  const leakFlags = useMemo(
    () => (scrubbedPreview ? detectUnmaskedSensitiveLeaks(scrubbedPreview) : []),
    [scrubbedPreview]
  );
  const leakIssue = useMemo(
    () => (scrubbedPreview ? verifyNoUnmaskedSensitiveLeaks(scrubbedPreview) : null),
    [scrubbedPreview]
  );

  const gateSatisfied = routingPolicy !== 'manual_gate' || manualGateApproved;

  const canEscalateToCloud =
    Boolean(scrubbedPreview.trim()) &&
    tokens.length >= 0 &&
    auditStatus !== null &&
    !isFinalized &&
    routingPolicy !== 'air_gapped_local' &&
    isOnline &&
    !leakIssue &&
    gateSatisfied &&
    !isRunningCloud;

  const handleCopyScrubbed = async () => {
    if (!scrubbedPreview) return;
    try {
      await navigator.clipboard.writeText(scrubbedPreview);
      setCopiedScrubbed(true);
      setTimeout(() => setCopiedScrubbed(false), 1800);
    } catch {
      // Clipboard blocked in sandbox fallback
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      onChangeRawText(content.slice(0, VALIDATION_LIMITS.scrubbedTextMaxLength));
      if (!title || title === 'Untitled Agreement') {
        onChangeTitle(file.name.replace(/\.[^.]+$/, '').slice(0, VALIDATION_LIMITS.titleMaxLength));
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleAddTerm = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = customTermInput.trim();
    if (!cleaned) return;
    onAddBlocklistTerm(cleaned);
    setCustomTermInput('');
  };

  const handleCopyClause = async (id: string, text: string) => {
    const rehydrated = tokens.length > 0 ? rehydrateRedlinedText(text, tokens) : text;
    try {
      await navigator.clipboard.writeText(rehydrated);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard blocked in sandbox fallback
    }
  };

  const handleExportRedlined = () => {
    const acceptedFindings = findings.filter((f) => f.resolutionState === 'accepted');
    const rehydratedBase =
      tokens.length > 0 ? rehydrateRedlinedText(scrubbedPreview, tokens) : scrubbedPreview;

    const lines = [
      `# ${title || 'Contract Review'} — ClauseVault Redlined Export`,
      `Contract Type: ${contractType}`,
      `Playbook Applied: ${activePlaybook.name} (${activePlaybook.governingLaw})`,
      `Accepted Redlines: ${acceptedFindings.length} of ${findings.length}`,
      '',
      '## Accepted Redline Counter-Proposals',
      ...(acceptedFindings.length > 0
        ? acceptedFindings.flatMap((f, i) => [
            `### ${i + 1}. ${f.clauseTitle}`,
            `**Replace Excerpt:** ${rehydrateRedlinedText(f.excerpt, tokens)}`,
            `**Proposed Language:** ${rehydrateRedlinedText(f.suggestedRedline, tokens)}`,
            '',
          ])
        : ['No redlines accepted yet.', '']),
      '## Full Re-Hydrated Agreement Text',
      rehydratedBase,
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(title || 'contract-review').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-redlined.md`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleDownloadPdf = () => {
    generateAuditPdfReport({
      title: title || 'Untitled Agreement',
      contractType,
      auditStatus,
      riskPosture,
      inferenceSource,
      entitiesMaskedCount: maskedCount,
      wordCount,
      playbook: activePlaybook,
      executiveSummary,
      findings,
    });
  };

  return (
    <div className="max-w-[1200px] mx-auto space-y-6 pb-12">
      {/* Page Title & Policy Control Header */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Zero-Leak Contract Review Studio
          </h1>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border font-medium ${
                nanoState === 'available'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : nanoState === 'downloadable' || nanoState === 'downloading'
                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                    : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}
            >
              <Cpu className="w-3 h-3 shrink-0" />
              {nanoState === 'available'
                ? 'On-Device Gemini Nano: Available ✓'
                : nanoState === 'downloadable'
                  ? 'Gemini Nano: Downloadable'
                  : nanoState === 'downloading'
                    ? 'Gemini Nano: Downloading…'
                    : 'Local Deterministic + Hybrid AI Fallback'}
            </span>
            <span aria-hidden="true">·</span>
            <span>Playbook: {activePlaybook.name}</span>
          </div>
        </div>

        {/* Interactive Hybrid Routing Policy Segmented Control */}
        <div
          role="group"
          aria-label="Hybrid AI routing policy"
          className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200 self-start lg:self-auto"
        >
          {(
            [
              { id: 'smart_hybrid', label: 'Smart Hybrid' },
              { id: 'air_gapped_local', label: 'Air-Gapped Local' },
              { id: 'manual_gate', label: 'Manual Gate' },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              disabled={isFinalized}
              onClick={() => onChangeRoutingPolicy(mode.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                routingPolicy === mode.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              } ${isFinalized ? 'opacity-60 cursor-not-allowed' : ''}`}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </section>

      {nanoState !== 'available' && nanoState !== 'checking' && !dismissedNanoNotice && (
        <div className="bg-blue-50/70 border border-blue-200 rounded-lg px-4 py-2.5 flex items-start justify-between gap-3 text-xs text-blue-950">
          <div className="flex items-start gap-2.5">
            <Cpu className="w-4 h-4 text-blue-700 shrink-0 mt-0.5" />
            <span>
              <strong>Chrome Built-in AI Notice:</strong>{' '}
              {nanoState === 'downloadable' || nanoState === 'downloading'
                ? 'Gemini Nano is ready to download in Chrome. While provisioning, ClauseVault runs deterministic local PII scrubbing + Firebase AI Logic hybrid fallback with zero raw PII leakage.'
                : 'Open in Chrome 128+ with Built-in AI enabled for on-device Gemini Nano PII scrubbing & clause triage. All other browsers run ClauseVault’s deterministic local firewall + Firebase AI Logic (PREFER_ON_DEVICE) hybrid fallback.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setDismissedNanoNotice(true)}
            aria-label="Dismiss Chrome Built-in AI notice"
            className="text-blue-700 hover:text-blue-900 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Contextual Error / Status Alerts (Icon + Text, never hue-only) */}
      {errorBanner && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg px-4 py-3 flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-sm text-red-900">
            <AlertCircle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={onDismissError}
            aria-label="Dismiss error"
            className="text-red-700 hover:text-red-900"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusBanner && (
        <div className="bg-slate-100 border border-slate-200 rounded-lg px-4 py-2.5 flex items-center justify-between gap-3 text-xs text-slate-700">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{statusBanner}</span>
          </div>
          {!isSignedIn && (
            <button
              type="button"
              onClick={onSignIn}
              className="font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Sign in to sync to Firestore
            </button>
          )}
        </div>
      )}

      {localVaultMissing && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg px-4 py-3 flex items-start gap-2.5 text-xs text-amber-900">
          <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            This audit was loaded from Firestore. Because raw PII and reversible entity dictionaries
            never leave the originating browser, you are inspecting the zero-PII scrubbed text and
            saved redline findings.
          </span>
        </div>
      )}

      {/* Step 1: Ingestion Bar & Raw Contract Editor */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1">
            <div>
              <label htmlFor="contract-title" className="block text-xs font-medium text-slate-600 mb-1">
                Agreement Title
              </label>
              <input
                id="contract-title"
                type="text"
                maxLength={VALIDATION_LIMITS.titleMaxLength}
                disabled={isFinalized}
                value={title}
                onChange={(e) => onChangeTitle(e.target.value)}
                placeholder="e.g., Mutual NDA — Vendor Evaluation"
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700 disabled:bg-slate-50"
              />
            </div>

            <div>
              <label htmlFor="contract-type" className="block text-xs font-medium text-slate-600 mb-1">
                Agreement Category
              </label>
              <select
                id="contract-type"
                disabled={isFinalized}
                value={contractType}
                onChange={(e) => onChangeContractType(e.target.value as ContractType)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700 disabled:bg-slate-50"
              >
                <option value="Mutual NDA">Mutual NDA</option>
                <option value="Enterprise MSA">Enterprise MSA</option>
                <option value="Contractor IP Agreement">Contractor IP Agreement</option>
                <option value="Employment Offer Letter">Employment Offer Letter</option>
                <option value="Vendor DPA">Vendor DPA</option>
                <option value="Custom Agreement">Custom Agreement</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 md:self-end">
            <select
              aria-label="Load sample legal trap contract"
              defaultValue=""
              disabled={isFinalized}
              onChange={(e) => {
                if (e.target.value) {
                  onLoadTemplate(e.target.value);
                  e.target.value = '';
                }
              }}
              className="px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-700"
            >
              <option value="" disabled>
                Load Sample Trap Contract…
              </option>
              {SAMPLE_CONTRACTS.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.title}
                </option>
              ))}
            </select>

            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.csv"
              onChange={handleFileUpload}
              className="hidden"
            />
            <button
              type="button"
              disabled={isFinalized}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              Import .txt / .md
            </button>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="raw-contract-input" className="text-xs font-medium text-slate-600">
              Local Contract Input (Stays on Device)
            </label>
            <span className="text-xs font-mono tabular-nums text-slate-500">
              {wordCount.toLocaleString()} words · {rawText.length.toLocaleString()} /{' '}
              {VALIDATION_LIMITS.scrubbedTextMaxLength.toLocaleString()} chars
            </span>
          </div>
          <textarea
            id="raw-contract-input"
            rows={7}
            disabled={isFinalized || localVaultMissing}
            maxLength={VALIDATION_LIMITS.scrubbedTextMaxLength}
            value={rawText}
            onChange={(e) => onChangeRawText(e.target.value)}
            placeholder="Paste a confidential NDA, SaaS MSA, or contractor agreement here to scrub PII on-device before any cloud analysis…"
            className="w-full px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 bg-slate-50 border border-slate-300 rounded-md focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-700 disabled:opacity-75"
          />
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <form onSubmit={handleAddTerm} className="flex items-center gap-2 flex-1 max-w-md">
            <input
              type="text"
              disabled={isFinalized || localVaultMissing}
              value={customTermInput}
              onChange={(e) => setCustomTermInput(e.target.value)}
              placeholder="Add custom phrase to blocklist (e.g., Project Orion)"
              className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
            <button
              type="submit"
              disabled={isFinalized || localVaultMissing || !customTermInput.trim()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" />
              Block Phrase
            </button>
          </form>

          <button
            type="button"
            disabled={isRunningLocal || isFinalized || !rawText.trim() || localVaultMissing}
            onClick={onRunLocalFirewall}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-50"
          >
            <Shield className="w-4 h-4 shrink-0" />
            {isRunningLocal
              ? 'Scanning Locally…'
              : 'Run On-Device Firewall & Triage'}
          </button>
        </div>

        {customBlocklist.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 pt-1">
            <span className="font-medium text-slate-700">Custom local blocklist:</span>
            {customBlocklist.map((term) => (
              <span key={term} className="inline-flex items-center gap-1 font-mono text-slate-800">
                <span>{term}</span>
                {!isFinalized && (
                  <button
                    type="button"
                    onClick={() => onRemoveBlocklistTerm(term)}
                    aria-label={`Remove ${term} from blocklist`}
                    className="text-slate-400 hover:text-red-700"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* Step 2: Side-by-Side Privacy Firewall Diff Inspector */}
      {auditStatus !== null && (
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Privacy Firewall Diff Inspector
              </h2>
              <p className="text-xs text-slate-500">
                Verify masked entities on the right before authorizing any scrubbed cloud escalation.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-600">
              <span className="font-mono tabular-nums font-medium text-slate-900">
                {maskedCount} entities masked
              </span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setShowTokenTable((prev) => !prev)}
                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap"
              >
                {showTokenTable ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showTokenTable ? 'Hide token map' : 'Inspect token map'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch">
            {/* Left: Original Local Vault */}
            <div className="bg-white border border-slate-200 rounded-lg flex flex-col">
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-emerald-700" />
                  Original Local Vault (Never Transmitted)
                </span>
                <span className="text-slate-500">Device Memory / IndexedDB</span>
              </div>
              <div className="p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap max-h-72 overflow-y-auto">
                {localVaultMissing
                  ? 'Raw unredacted text was kept on the originating device and is not stored in Firestore.'
                  : renderHighlightedRaw(rawText, tokens)}
              </div>
            </div>

            {/* Right: Sanitized Cloud Payload */}
            <div className="bg-white border border-slate-200 rounded-lg flex flex-col">
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                  Sanitized Cloud Payload (Placeholder Tokens Only)
                </span>
                <div className="flex items-center gap-2.5">
                  <span className={leakIssue ? 'text-red-700 font-medium' : 'text-emerald-700 font-medium'}>
                    {leakIssue ? 'Blocked by guardrail' : 'Zero-PII Verified'}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyScrubbed}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded transition-colors"
                  >
                    <Copy className="w-3 h-3" />
                    {copiedScrubbed ? 'Copied' : 'Copy Scrubbed'}
                  </button>
                </div>
              </div>
              <div className="p-4 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap max-h-72 overflow-y-auto">
                {renderHighlightedScrubbed(scrubbedPreview, tokens)}
              </div>
            </div>
          </div>

          {/* Interactive Entity Tokenization Table */}
          {showTokenTable && tokens.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-800">
                  Reversible Local Token Dictionary
                </span>
                <span className="text-xs text-slate-500">
                  Toggle masking per entity prior to cloud escalation
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs text-slate-500">
                      <th className="py-2 px-4 font-medium">Token</th>
                      <th className="py-2 px-4 font-medium">Category</th>
                      <th className="py-2 px-4 font-medium">Detected By</th>
                      <th className="py-2 px-4 font-medium">Original Local Value</th>
                      <th className="py-2 px-4 font-medium text-right">Masking</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {tokens.map((tok) => {
                      const detector = formatDetectedByLabel(tok.detectedBy);
                      return (
                        <tr key={tok.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-2 px-4 font-mono font-medium text-blue-800">
                            {tok.token}
                          </td>
                          <td className="py-2 px-4 text-slate-600">{tok.category}</td>
                          <td className="py-2 px-4">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-medium ${detector.classes}`}
                            >
                              {detector.label}
                            </span>
                          </td>
                          <td className="py-2 px-4 font-mono text-slate-900 max-w-xs truncate">
                            {tok.originalValue}
                          </td>
                          <td className="py-2 px-4 text-right">
                            <button
                              type="button"
                              disabled={isFinalized}
                              onClick={() => onToggleTokenMask(tok.id)}
                              className={`px-2.5 py-1 rounded text-xs font-medium transition-all active:scale-95 ${
                                tok.masked
                                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
                              }`}
                            >
                              {tok.masked ? 'Masked ✓' : 'Unmasked'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Step 3: Firewall Gate & Cloud Escalation Action Bar */}
          <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                {leakIssue ? (
                  <>
                    <ShieldAlert className="w-4 h-4 text-red-700 shrink-0" />
                    <span>Cloud Escalation Blocked — Unmasked Identifier Detected</span>
                  </>
                ) : routingPolicy === 'air_gapped_local' ? (
                  <>
                    <Lock className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Air-Gapped Local Mode Active — Zero Network Egress</span>
                  </>
                ) : !isOnline ? (
                  <>
                    <ShieldCheck className="w-4 h-4 text-amber-700 shrink-0" />
                    <span>Offline Mode — Local Triage Complete & Queued in IndexedDB</span>
                  </>
                ) : (
                  <>
                    <Cloud className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>Firewall Gate Ready for Cloud Playbook Synthesis</span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-600">
                {leakIssue
                  ? leakIssue
                  : routingPolicy === 'air_gapped_local'
                    ? 'Switch routing policy to Smart Hybrid or Manual Gate to permit sanitized cloud analysis.'
                    : !isOnline
                      ? 'Reconnect to the internet to escalate the scrubbed payload to Cloud Gemini.'
                      : `Only the ${maskedCount}-token scrubbed text and your "${activePlaybook.name}" rules will be sent via Firebase AI Logic (ONLY_IN_CLOUD).`}
              </p>
              {routingPolicy === 'manual_gate' && !leakIssue && !isFinalized && isOnline && (
                <label className="inline-flex items-center gap-2 pt-1 text-xs font-medium text-slate-800 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={manualGateApproved}
                    onChange={(e) => setManualGateApproved(e.target.checked)}
                    className="rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  <span>
                    Manual Gate: I have inspected the Diff Inspector and verified all masked tokens
                  </span>
                </label>
              )}
              {leakFlags.length > 0 && !localVaultMissing && !isFinalized && (
                <div className="flex flex-wrap items-center gap-2 pt-1.5">
                  {leakFlags.map((flag) => (
                    <button
                      key={flag.snippet}
                      type="button"
                      onClick={() => onMaskFlaggedSnippet(flag.snippet, flag.category)}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-red-800 bg-red-50 border border-red-200 hover:bg-red-100 rounded transition-colors"
                    >
                      <Plus className="w-3 h-3 shrink-0" />
                      <span>Mask &ldquo;{flag.snippet}&rdquo;</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!canEscalateToCloud}
              onClick={onEscalateToCloud}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span>
                {isRunningCloud
                  ? 'Synthesizing Redlines…'
                  : 'Escalate Scrubbed Payload to Cloud'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </section>
      )}

      {/* Step 4: Clause Redline Workbench */}
      {findings.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-semibold text-slate-900">
                  Clause Risk & Redline Workbench
                </h2>
                <span aria-hidden="true" className="text-slate-300">
                  ·
                </span>
                <span
                  className={`text-xs font-semibold ${
                    riskPosture === 'critical'
                      ? 'text-red-700'
                      : riskPosture === 'moderate'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {riskPosture === 'critical'
                    ? 'Critical Risk Posture'
                    : riskPosture === 'moderate'
                      ? 'Moderate Deviation Posture'
                      : 'Low Risk Posture'}
                </span>
                {inferenceSource && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="text-xs text-slate-500">
                      Source: {inferenceSource.replace(/_/g, ' ')}
                    </span>
                  </>
                )}
                {cloudEngineLabel && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-blue-50 text-blue-800 border border-blue-200">
                    {cloudEngineLabel}
                  </span>
                )}
              </div>
              {executiveSummary && (
                <p className="text-xs text-slate-600 max-w-3xl leading-relaxed">
                  {executiveSummary}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap"
              >
                <FileDown className="w-3.5 h-3.5" />
                Download as PDF
              </button>

              <button
                type="button"
                onClick={handleExportRedlined}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export Re-Hydrated Redlines
              </button>

              {activeAuditId && !isFinalized && (
                <button
                  type="button"
                  onClick={onFinalizeAudit}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white bg-emerald-700 hover:bg-emerald-800 rounded-md transition-colors whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  Finalize Compliance Record
                </button>
              )}

              {isFinalized && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md whitespace-nowrap">
                  <Lock className="w-3.5 h-3.5" />
                  Finalized & Locked
                </span>
              )}
            </div>
          </div>

          {isFinalized && (
            <FinalizedOutcomeChart
              findings={findings}
              entitiesMaskedCount={maskedCount}
            />
          )}

          <div className="divide-y divide-slate-200">
            {findings.map((finding) => (
              <article key={finding.id} className="p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={`font-semibold inline-flex items-center gap-1 ${
                          finding.severity === 'critical'
                            ? 'text-red-700'
                            : finding.severity === 'moderate'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5" />
                        {formatSeverityLabel(finding.severity)}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-slate-500">{formatEngineName(finding.sourceEngine)}</span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span className="text-slate-600 capitalize">
                        Status: {finding.resolutionState}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900">{finding.clauseTitle}</h3>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isFinalized}
                      onClick={() =>
                        onUpdateResolution(
                          finding.id,
                          finding.resolutionState === 'accepted' ? 'pending' : 'accepted'
                        )
                      }
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                        finding.resolutionState === 'accepted'
                          ? 'bg-emerald-700 text-white border-emerald-700'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      } disabled:opacity-50`}
                    >
                      <Check className="w-3.5 h-3.5" />
                      {finding.resolutionState === 'accepted' ? 'Accepted' : 'Accept Redline'}
                    </button>

                    <button
                      type="button"
                      disabled={isFinalized}
                      onClick={() =>
                        onUpdateResolution(
                          finding.id,
                          finding.resolutionState === 'dismissed' ? 'pending' : 'dismissed'
                        )
                      }
                      className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors ${
                        finding.resolutionState === 'dismissed'
                          ? 'bg-slate-800 text-white border-slate-800'
                          : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                      } disabled:opacity-50`}
                    >
                      Dismiss
                    </button>

                    <button
                      type="button"
                      onClick={() => handleCopyClause(finding.id, finding.suggestedRedline)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {copiedId === finding.id ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                {finding.excerpt && (
                  <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2 text-xs font-mono text-slate-700 leading-relaxed">
                    “{finding.excerpt}”
                  </div>
                )}

                <p className="text-xs text-slate-700 leading-relaxed">{finding.riskRationale}</p>

                <div className="bg-blue-50/60 border border-blue-200 rounded px-3.5 py-2.5 space-y-1">
                  <p className="text-xs font-semibold text-blue-900">
                    Suggested Counter-Proposal (Playbook Aligned)
                  </p>
                  <p className="text-xs text-slate-800 leading-relaxed">
                    {finding.suggestedRedline}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
