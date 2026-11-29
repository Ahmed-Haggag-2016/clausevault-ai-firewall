import { BookOpen, Compass, Cpu, FilePlus2, FolderClock, ShieldCheck, Wifi, WifiOff } from 'lucide-react';
import type { AppCheckPosture } from '../lib/firebase';
import type { NanoAvailabilityState } from '../types/contracts';
import type { WorkspaceTab } from './TopBar';

interface SidebarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onStartNewReview: () => void;
  auditCount: number;
  isOnline: boolean;
  nanoState: NanoAvailabilityState;
  appCheckPosture: AppCheckPosture;
  pendingSyncCount: number;
}

function formatNanoLabel(state: NanoAvailabilityState): { label: string; detail: string } {
  switch (state) {
    case 'available':
      return { label: 'Ready on-device', detail: 'Chrome Gemini Nano active' };
    case 'downloadable':
      return { label: 'Downloadable', detail: 'Chrome prompt model ready to fetch' };
    case 'downloading':
      return { label: 'Downloading', detail: 'Gemini Nano provisioning' };
    case 'checking':
      return { label: 'Probing hardware', detail: 'Inspecting browser AI runtime' };
    default:
      return { label: 'Local deterministic', detail: 'Browser firewall fallback active' };
  }
}

export function Sidebar({
  activeTab,
  onSelectTab,
  onStartNewReview,
  auditCount,
  isOnline,
  nanoState,
  appCheckPosture,
  pendingSyncCount,
}: SidebarProps) {
  const nanoInfo = formatNanoLabel(nanoState);

  return (
    <aside className="w-full lg:w-[260px] shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between">
      <div className="p-4 space-y-6">
        <button
          type="button"
          onClick={onStartNewReview}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap"
        >
          <FilePlus2 className="w-4 h-4 shrink-0" />
          New Contract Review
        </button>

        <nav aria-label="Workspace sections" className="space-y-1">
          <button
            type="button"
            onClick={() => onSelectTab('review')}
            className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-md transition-colors ${
              activeTab === 'review'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
              Review Studio
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('ledger')}
            className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-md transition-colors ${
              activeTab === 'ledger'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <FolderClock className="w-4 h-4 text-slate-500 shrink-0" />
              Audit Ledger
            </span>
            <span className="text-xs font-mono tabular-nums text-slate-500">{auditCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('playbook')}
            className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-md transition-colors ${
              activeTab === 'playbook'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <BookOpen className="w-4 h-4 text-slate-500 shrink-0" />
              Legal Playbook
            </span>
          </button>

          <button
            type="button"
            onClick={() => onSelectTab('guide')}
            className={`w-full flex items-center justify-between px-3 py-2 text-sm font-medium rounded-md transition-colors ${
              activeTab === 'guide'
                ? 'bg-slate-100 text-slate-900'
                : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <span className="flex items-center gap-2.5 whitespace-nowrap">
              <Compass className="w-4 h-4 text-slate-500 shrink-0" />
              Guide &amp; Architecture
            </span>
          </button>
        </nav>

        <div className="pt-4 border-t border-slate-200 space-y-3">
          <p className="text-xs font-semibold text-slate-500">Runtime Environment</p>

          <div className="space-y-2.5 text-xs">
            <div className="flex items-start gap-2.5">
              <Cpu className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-800 flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      nanoState === 'available'
                        ? 'bg-emerald-500 animate-pulse'
                        : nanoState === 'downloadable' || nanoState === 'downloading'
                          ? 'bg-blue-500 animate-pulse'
                          : 'bg-slate-400'
                    }`}
                  />
                  <span>{nanoInfo.label}</span>
                </p>
                <p className="text-slate-500">{nanoInfo.detail}</p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              {isOnline ? (
                <Wifi className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              ) : (
                <WifiOff className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              )}
              <div>
                <p className="font-medium text-slate-800">
                  {isOnline ? 'Online · Hybrid Ready' : 'Offline · Local Only'}
                </p>
                <p className="text-slate-500">
                  {pendingSyncCount > 0
                    ? `${pendingSyncCount} audit(s) queued in IndexedDB`
                    : 'Firestore local cache active'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
              <div>
                <p className="font-medium text-slate-800">Firebase App Check</p>
                <p className="text-slate-500">
                  {appCheckPosture === 'enterprise_recaptcha'
                    ? 'reCAPTCHA Enterprise active'
                    : 'Debug attestation active'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 border-t border-slate-200 bg-slate-50 text-xs text-slate-600 leading-relaxed">
        Raw contract text and reversible PII dictionaries remain solely in local browser memory and IndexedDB.
      </div>
    </aside>
  );
}
