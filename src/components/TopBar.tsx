import type { User } from 'firebase/auth';
import { LogIn, LogOut } from 'lucide-react';

export type WorkspaceTab = 'review' | 'ledger' | 'playbook' | 'guide';

interface TopBarProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  user: User | null;
  authReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function TopBar({
  activeTab,
  onSelectTab,
  user,
  authReady,
  onSignIn,
  onSignOut,
}: TopBarProps) {
  return (
    <header className="h-14 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-8 shrink-0">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={() => onSelectTab('review')}
        className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-blue-700 rounded"
      >
        ClauseVault
      </button>

      {/* Zone 2: Clean single-line navigation links */}
      <nav aria-label="Primary workspace navigation" className="hidden md:flex items-center gap-6">
        <button
          type="button"
          onClick={() => onSelectTab('review')}
          className={`py-1 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
            activeTab === 'review'
              ? 'border-blue-700 text-slate-900'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Review Studio
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('ledger')}
          className={`py-1 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
            activeTab === 'ledger'
              ? 'border-blue-700 text-slate-900'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Audit Ledger
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('playbook')}
          className={`py-1 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
            activeTab === 'playbook'
              ? 'border-blue-700 text-slate-900'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Legal Playbook
        </button>
        <button
          type="button"
          onClick={() => onSelectTab('guide')}
          className={`py-1 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
            activeTab === 'guide'
              ? 'border-blue-700 text-slate-900'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          Guide
        </button>
      </nav>

      {/* Zone 3: Single primary account action */}
      <div className="flex items-center gap-3 shrink-0">
        {!authReady ? (
          <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">Checking session</span>
        ) : user ? (
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <span className="max-w-[140px] truncate">{user.displayName || user.email}</span>
            <LogOut className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          </button>
        ) : (
          <button
            type="button"
            onClick={onSignIn}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-3.5 h-3.5 shrink-0" />
            Sign in with Google
          </button>
        )}
      </div>
    </header>
  );
}
