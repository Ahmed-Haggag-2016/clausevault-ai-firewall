import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Cpu,
  FileDown,
  Lock,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { WorkspaceTab } from './TopBar';

interface GuideViewProps {
  onNavigateTab: (tab: WorkspaceTab) => void;
  onTrySampleContract: (templateId: string) => void;
}

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Ingest Contract & Choose Routing Policy',
    description:
      'Paste a confidential NDA, MSA, or contractor agreement, import a local .txt or .md file, or load a sample trap contract. Select Smart Hybrid, Air-Gapped Local, or Manual Gate from the policy control.',
  },
  {
    number: '02',
    title: 'Run the On-Device Privacy Firewall',
    description:
      'A 4-layer pipeline combines deterministic regex, signature/alias extraction, and Firebase AI Logic (InferenceMode.PREFER_ON_DEVICE & ONLY_ON_DEVICE with Chrome Gemini Nano) to mask organizations, people, emails, tax IDs, equity grants, and financials into reversible tokens.',
  },
  {
    number: '03',
    title: 'Verify the Side-by-Side Diff & Toggle Masks',
    description:
      'Inspect Original Local Vault against Sanitized Cloud Payload. Toggle individual entity masks or add custom blocklist phrases before authorizing any outbound network call.',
  },
  {
    number: '04',
    title: 'Escalate Scrubbed Payload to Cloud Gemini',
    description:
      'When online and not air-gapped, escalate strictly the tokenized text and your Company Legal Playbook to Cloud Gemini for clause-by-clause deviation scoring and counter-proposals.',
  },
  {
    number: '05',
    title: 'Export Re-Hydrated Redlines or Read-Only PDF',
    description:
      'Accept or dismiss findings, lock the sanitized record in Firestore, download a zero-PII PDF report for safe offline sharing, or export re-hydrated Markdown with original entity names restored locally.',
  },
];

const DIFFERENTIATORS = [
  {
    dimension: 'PII & Deal Secret Boundary',
    pureCloud: 'Transmits raw names, emails, SSNs, and pricing straight to external cloud APIs.',
    clauseVault: 'Masks all sensitive entities locally before any network request; raw text never leaves browser memory or IndexedDB.',
  },
  {
    dimension: 'Offline & Air-Gap Continuity',
    pureCloud: 'Fails completely without an internet connection.',
    clauseVault: 'Runs PII scrubbing, deterministic + Nano triage, Firestore offline queuing, and PDF generation with zero network access.',
  },
  {
    dimension: 'Cloud Token Cost & Latency',
    pureCloud: 'Pays full cloud inference latency and token cost on every draft check.',
    clauseVault: 'Handles high-frequency redaction and first-pass triage on-device; escalates to Cloud Gemini only when deep synthesis is requested.',
  },
  {
    dimension: 'Counterparty Export Workflow',
    pureCloud: 'Requires manual find-and-replace if you redact before prompting.',
    clauseVault: 'Restores original entity names from the local-only dictionary client-side when exporting accepted redlines.',
  },
  {
    dimension: 'Enterprise Governance',
    pureCloud: 'Ad-hoc chat logs without enforceable compliance locking.',
    clauseVault: 'Backed by Google Auth, App Check attestation, owner-scoped Firestore rules, and terminal record finalization.',
  },
];

const DATA_RESIDENCY = [
  {
    asset: 'Unredacted raw contract text',
    local: 'Stored in memory & IndexedDB',
    firestore: 'Never stored',
    cloudAi: 'Never transmitted',
  },
  {
    asset: 'Reversible entity token dictionary',
    local: 'Stored in memory & IndexedDB',
    firestore: 'Never stored',
    cloudAi: 'Never transmitted',
  },
  {
    asset: 'Sanitized placeholder contract ([ORG_1])',
    local: 'Generated locally',
    firestore: 'Persisted (owner-only)',
    cloudAi: 'Sent only on escalation',
  },
  {
    asset: 'Clause findings & playbook rules',
    local: 'Cached for offline reads',
    firestore: 'Persisted (owner-only)',
    cloudAi: 'Used for redline synthesis',
  },
];

export function GuideView({ onNavigateTab, onTrySampleContract }: GuideViewProps) {
  return (
    <div className="max-w-[1120px] mx-auto space-y-8 pb-12">
      {/* Header & Quick Launch Actions */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            How ClauseVault Works & Why Hybrid AI Matters
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            A practical guide for legal reviewers and technical evaluators detailing the zero-leak
            firewall workflow, offline continuity, and what differentiates ClauseVault from pure-cloud
            AI contract wrappers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onTrySampleContract('nda-project-helios')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <span>Try Mutual NDA Sample</span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => onTrySampleContract('offer-forte-cloud')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <span>Try Offer Letter Sample</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('playbook')}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            Configure Playbook
          </button>
        </div>
      </section>

      {/* Section 1: 5-Step Operational Walkthrough */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Step-by-Step Usage Workflow
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Every step preserves strict isolation between sensitive client identifiers and cloud synthesis.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step.number}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-5"
            >
              <span className="font-mono tabular-nums text-xs font-semibold text-blue-700 pt-0.5 shrink-0">
                {step.number}.
              </span>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900">{step.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                  {step.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Section 2: What Makes ClauseVault Stand Out */}
      <section className="space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            What Makes ClauseVault Stand Out
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Architectural comparison against conventional cloud-only contract review tools.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600">
                  <th className="py-2.5 px-4 font-semibold w-52">Capability</th>
                  <th className="py-2.5 px-4 font-semibold">Pure-Cloud AI Wrappers</th>
                  <th className="py-2.5 px-4 font-semibold text-blue-900">
                    ClauseVault (Hybrid AI)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {DIFFERENTIATORS.map((row) => (
                  <tr key={row.dimension} className="align-top hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">{row.dimension}</td>
                    <td className="py-3 px-4 text-slate-600 leading-relaxed">{row.pureCloud}</td>
                    <td className="py-3 px-4 text-slate-900 leading-relaxed font-medium">
                      {row.clauseVault}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Section 3: Routing Policies & Data Residency */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Routing Policies Explained</h2>
          <div className="space-y-3.5 text-xs">
            <div className="space-y-1">
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
                Smart Hybrid (Default)
              </p>
              <p className="text-slate-600 leading-relaxed">
                Runs on-device PII masking and instant local risk triage first, then enables
                one-click Cloud Gemini escalation on the tokenized payload when online.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-1">
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <WifiOff className="w-4 h-4 text-emerald-700 shrink-0" />
                Air-Gapped Local
              </p>
              <p className="text-slate-600 leading-relaxed">
                Disables cloud escalation completely. Ideal for ultra-sensitive M&amp;A or defense
                agreements where zero external inference is permitted.
              </p>
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-1">
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Lock className="w-4 h-4 text-slate-700 shrink-0" />
                Manual Gate
              </p>
              <p className="text-slate-600 leading-relaxed">
                Locks cloud escalation until counsel explicitly inspects the Diff Inspector and
                verifies every masked token.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Data Residency & Security Boundary
            </h2>
            <span className="text-xs text-slate-500">Enforced client-side &amp; server-side</span>
          </div>
          <div className="overflow-x-auto flex-1">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Data Asset</th>
                  <th className="py-2.5 px-4 font-medium">Browser Vault</th>
                  <th className="py-2.5 px-4 font-medium">Firestore</th>
                  <th className="py-2.5 px-4 font-medium">Cloud Gemini</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {DATA_RESIDENCY.map((row) => (
                  <tr key={row.asset} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900">{row.asset}</td>
                    <td className="py-2.5 px-4 text-slate-700">{row.local}</td>
                    <td className="py-2.5 px-4 text-slate-700">{row.firestore}</td>
                    <td className="py-2.5 px-4 text-slate-700">{row.cloudAi}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Section 4: Runtime Notes & Offline Sharing */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
            <Cpu className="w-4 h-4 text-blue-700 shrink-0" />
            Chrome Gemini Nano Readiness
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            When Chrome&apos;s built-in LanguageModel is available, Firebase AI Logic executes local
            triage directly on Gemini Nano. On other browsers, deterministic local scrubbing and
            clause rulesets preserve the exact same zero-leak guarantee.
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            Offline Firestore Sync
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Sanitized audits created while offline queue into Firestore&apos;s IndexedDB cache and
            display as Queued Offline in the Audit Ledger until connectivity returns.
          </p>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
            <FileDown className="w-4 h-4 text-slate-700 shrink-0" />
            Offline-Safe PDF Sharing
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Download as PDF builds a paginated, read-only report directly in the browser using
            tokenized zero-PII findings—safe to distribute offline without exposing raw deal terms.
          </p>
        </div>
      </section>
    </div>
  );
}
