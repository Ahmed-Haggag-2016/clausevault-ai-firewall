import React, { useEffect, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import { DEFAULT_PLAYBOOK_VALUES } from '../data/sampleContracts';
import {
  VALIDATION_LIMITS,
  type IpOwnershipStance,
  type LegalPlaybook,
} from '../types/contracts';

interface PlaybookEditorProps {
  playbooks: LegalPlaybook[];
  activePlaybook: LegalPlaybook;
  isSignedIn: boolean;
  onSelectPlaybook: (playbookId: string) => void;
  onSavePlaybook: (
    draft: Omit<LegalPlaybook, 'id' | 'ownerId'> & { id?: string }
  ) => Promise<void>;
  onDeletePlaybook: (playbookId: string) => Promise<void>;
}

export function PlaybookEditor({
  playbooks,
  activePlaybook,
  isSignedIn,
  onSelectPlaybook,
  onSavePlaybook,
  onDeletePlaybook,
}: PlaybookEditorProps) {
  const [editingId, setEditingId] = useState<string | undefined>(activePlaybook.id);
  const [name, setName] = useState(activePlaybook.name);
  const [governingLaw, setGoverningLaw] = useState(activePlaybook.governingLaw);
  const [maxLiabilityCap, setMaxLiabilityCap] = useState(activePlaybook.maxLiabilityCap);
  const [paymentTermsDays, setPaymentTermsDays] = useState(activePlaybook.paymentTermsDays);
  const [ipOwnershipStance, setIpOwnershipStance] = useState<IpOwnershipStance>(
    activePlaybook.ipOwnershipStance
  );
  const [autoRenewalNoticeDays, setAutoRenewalNoticeDays] = useState(
    activePlaybook.autoRenewalNoticeDays
  );
  const [customDirectives, setCustomDirectives] = useState(activePlaybook.customDirectives);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setEditingId(activePlaybook.id);
    setName(activePlaybook.name);
    setGoverningLaw(activePlaybook.governingLaw);
    setMaxLiabilityCap(activePlaybook.maxLiabilityCap);
    setPaymentTermsDays(activePlaybook.paymentTermsDays);
    setIpOwnershipStance(activePlaybook.ipOwnershipStance);
    setAutoRenewalNoticeDays(activePlaybook.autoRenewalNoticeDays);
    setCustomDirectives(activePlaybook.customDirectives);
  }, [activePlaybook]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await onSavePlaybook({
        id: editingId,
        name,
        governingLaw,
        maxLiabilityCap,
        paymentTermsDays,
        ipOwnershipStance,
        autoRenewalNoticeDays,
        customDirectives,
      });
      setSavedNotice(
        isSignedIn
          ? 'Playbook saved to Firestore and active for Cloud Gemini reviews.'
          : 'Playbook updated for this browser session. Sign in to persist in Firestore.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCreateNew = () => {
    setEditingId(undefined);
    setName('Strict Enterprise Procurement');
    setGoverningLaw(DEFAULT_PLAYBOOK_VALUES.governingLaw);
    setMaxLiabilityCap('2x annual contract value');
    setPaymentTermsDays(45);
    setIpOwnershipStance('client_owns_deliverables');
    setAutoRenewalNoticeDays(30);
    setCustomDirectives(DEFAULT_PLAYBOOK_VALUES.customDirectives);
    setSavedNotice(null);
  };

  return (
    <div className="max-w-[1040px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Company Legal Playbook
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Define non-negotiable standards enforced during both on-device triage and Cloud Gemini
            redline synthesis.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCreateNew}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          New Playbook Preset
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Saved Playbooks List */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg divide-y divide-slate-100">
          <div className="px-4 py-3 bg-slate-50 text-xs font-semibold text-slate-700">
            Available Playbooks
          </div>
          {playbooks.map((pb) => (
            <div
              key={pb.id}
              className={`px-4 py-3 flex items-center justify-between gap-2 ${
                pb.id === activePlaybook.id ? 'bg-blue-50/50' : 'hover:bg-slate-50'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPlaybook(pb.id)}
                className="text-left flex-1 min-w-0"
              >
                <p className="text-sm font-medium text-slate-900 truncate">{pb.name}</p>
                <p className="text-xs text-slate-500 truncate">
                  {pb.governingLaw} · Net {pb.paymentTermsDays}
                </p>
              </button>
              {isSignedIn && playbooks.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeletePlaybook(pb.id)}
                  aria-label={`Delete ${pb.name}`}
                  className="text-slate-400 hover:text-red-700 p-1 shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        {/* Playbook Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-slate-200 rounded-lg p-5 space-y-4"
        >
          {savedNotice && (
            <div className="bg-emerald-50 border border-emerald-200 rounded px-3.5 py-2 text-xs text-emerald-900 flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{savedNotice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="pb-name" className="block text-xs font-medium text-slate-700 mb-1">
                Playbook Name
              </label>
              <input
                id="pb-name"
                type="text"
                required
                minLength={2}
                maxLength={VALIDATION_LIMITS.playbookNameMaxLength}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label htmlFor="pb-law" className="block text-xs font-medium text-slate-700 mb-1">
                Preferred Governing Law
              </label>
              <input
                id="pb-law"
                type="text"
                required
                minLength={2}
                maxLength={VALIDATION_LIMITS.governingLawMaxLength}
                value={governingLaw}
                onChange={(e) => setGoverningLaw(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label htmlFor="pb-cap" className="block text-xs font-medium text-slate-700 mb-1">
                Maximum Liability Cap
              </label>
              <input
                id="pb-cap"
                type="text"
                required
                minLength={2}
                maxLength={VALIDATION_LIMITS.maxLiabilityCapMaxLength}
                value={maxLiabilityCap}
                onChange={(e) => setMaxLiabilityCap(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label htmlFor="pb-ip" className="block text-xs font-medium text-slate-700 mb-1">
                IP Ownership Stance
              </label>
              <select
                id="pb-ip"
                value={ipOwnershipStance}
                onChange={(e) => setIpOwnershipStance(e.target.value as IpOwnershipStance)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              >
                <option value="vendor_retains_background">Vendor Retains Background IP</option>
                <option value="mutual_work_product">Mutual Work Product Ownership</option>
                <option value="client_owns_deliverables">Client Owns Custom Deliverables</option>
              </select>
            </div>

            <div>
              <label htmlFor="pb-net" className="block text-xs font-medium text-slate-700 mb-1">
                Standard Payment Terms (Net Days)
              </label>
              <input
                id="pb-net"
                type="number"
                min={1}
                max={180}
                value={paymentTermsDays}
                onChange={(e) => setPaymentTermsDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>

            <div>
              <label htmlFor="pb-renew" className="block text-xs font-medium text-slate-700 mb-1">
                Max Auto-Renewal Notice Window (Days)
              </label>
              <input
                id="pb-renew"
                type="number"
                min={0}
                max={180}
                value={autoRenewalNoticeDays}
                onChange={(e) => setAutoRenewalNoticeDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label htmlFor="pb-directives" className="text-xs font-medium text-slate-700">
                Custom Negotiation Directives
              </label>
              <span className="text-xs font-mono tabular-nums text-slate-400">
                {customDirectives.length} / {VALIDATION_LIMITS.customDirectivesMaxLength}
              </span>
            </div>
            <textarea
              id="pb-directives"
              rows={4}
              maxLength={VALIDATION_LIMITS.customDirectivesMaxLength}
              value={customDirectives}
              onChange={(e) => setCustomDirectives(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-700"
            />
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors disabled:opacity-50"
            >
              {saving ? 'Saving Playbook…' : editingId ? 'Save Playbook' : 'Create Playbook'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
