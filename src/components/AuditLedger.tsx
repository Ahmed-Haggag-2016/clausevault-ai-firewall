import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FolderClock,
  Lock,
  Search,
  Trash2,
} from 'lucide-react';
import type { ContractAuditRecord } from '../types/contracts';

interface AuditLedgerProps {
  audits: ContractAuditRecord[];
  isSignedIn: boolean;
  isLoading: boolean;
  onOpenAudit: (audit: ContractAuditRecord) => void;
  onDeleteAudit: (auditId: string) => void;
  onStartNewReview: () => void;
  onSignIn: () => void;
}

type FilterMode = 'all' | 'critical' | 'cloud' | 'finalized';

export function AuditLedger({
  audits,
  isSignedIn,
  isLoading,
  onOpenAudit,
  onDeleteAudit,
  onStartNewReview,
  onSignIn,
}: AuditLedgerProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');

  const filteredAudits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return audits.filter((audit) => {
      if (filterMode === 'critical' && audit.riskPosture !== 'critical') return false;
      if (filterMode === 'cloud' && audit.status !== 'cloud_synthesized') return false;
      if (filterMode === 'finalized' && audit.status !== 'finalized') return false;
      if (
        q &&
        !audit.title.toLowerCase().includes(q) &&
        !audit.contractType.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [audits, filterMode, searchQuery]);

  if (!isSignedIn) {
    return (
      <div className="max-w-[960px] mx-auto bg-white border border-slate-200 rounded-lg p-8 text-center space-y-4">
        <FolderClock className="w-8 h-8 text-slate-400 mx-auto" />
        <div className="space-y-1.5">
          <h1 className="text-lg font-semibold text-slate-900">
            Sign in to Access Your Sanitized Audit Ledger
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Your zero-PII contract audits, redline resolutions, and offline-cached reviews sync
            automatically to your private Firestore workspace once authenticated.
          </p>
        </div>
        <button
          type="button"
          onClick={onSignIn}
          className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
        >
          Sign in with Google
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto space-y-5">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Sanitized Audit Ledger
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Only redacted placeholder contracts and clause risk outcomes are persisted in Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by agreement title…"
              className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700 w-56"
            />
          </div>

          <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg border border-slate-200">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'critical', label: 'Critical Risk' },
                { id: 'cloud', label: 'Cloud Audited' },
                { id: 'finalized', label: 'Finalized' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  filterMode === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          {[1, 2, 3].map((row) => (
            <div key={row} className="h-12 px-4 flex items-center justify-between animate-pulse">
              <div className="h-3.5 bg-slate-200 rounded w-56" />
              <div className="h-3.5 bg-slate-100 rounded w-32" />
            </div>
          ))}
        </div>
      ) : filteredAudits.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">
            {audits.length === 0
              ? 'No contract audits recorded yet'
              : 'No audits match your current filter'}
          </p>
          <p className="text-xs text-slate-500">
            Run the On-Device Privacy Firewall in Review Studio to record your first zero-leak audit.
          </p>
          <button
            type="button"
            onClick={onStartNewReview}
            className="px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors"
          >
            Start New Review
          </button>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-500">
                  <th className="py-2.5 px-4 font-medium">Agreement</th>
                  <th className="py-2.5 px-4 font-medium">Type</th>
                  <th className="py-2.5 px-4 font-medium text-right">Masked PII</th>
                  <th className="py-2.5 px-4 font-medium text-right">Findings</th>
                  <th className="py-2.5 px-4 font-medium">Risk Posture</th>
                  <th className="py-2.5 px-4 font-medium">Sync & Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredAudits.map((audit) => (
                  <tr key={audit.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-medium text-slate-900 max-w-[260px] truncate">
                      <button
                        type="button"
                        onClick={() => onOpenAudit(audit)}
                        className="text-left hover:text-blue-700 hover:underline truncate block w-full"
                      >
                        {audit.title}
                      </button>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                      {audit.contractType}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {audit.entitiesMaskedCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-800">
                      {audit.findingsCount}
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          audit.riskPosture === 'critical'
                            ? 'text-red-700'
                            : audit.riskPosture === 'moderate'
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {audit.riskPosture === 'critical' ? (
                          <AlertTriangle className="w-3.5 h-3.5" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span className="capitalize">{audit.riskPosture}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5">
                        {audit.status === 'finalized' && (
                          <Lock className="w-3.5 h-3.5 text-emerald-700" />
                        )}
                        <span>
                          {audit.hasPendingWrites
                            ? 'Queued Offline'
                            : audit.status.replace(/_/g, ' ')}
                        </span>
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenAudit(audit)}
                          className="text-blue-700 hover:underline font-medium"
                        >
                          Open
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteAudit(audit.id)}
                          aria-label={`Delete ${audit.title}`}
                          className="text-slate-400 hover:text-red-700 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
