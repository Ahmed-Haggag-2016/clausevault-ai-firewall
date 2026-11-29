import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { AuditLedger } from './components/AuditLedger';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GuideView } from './components/GuideView';
import { PlaybookEditor } from './components/PlaybookEditor';
import { ReviewStudio } from './components/ReviewStudio';
import { Sidebar } from './components/Sidebar';
import { TopBar, type WorkspaceTab } from './components/TopBar';
import { DEFAULT_PLAYBOOK_VALUES, SAMPLE_CONTRACTS } from './data/sampleContracts';
import {
  appCheckPosture,
  auth,
  signInWithGoogle,
  signOutUser,
  testConnection,
} from './lib/firebase';
import {
  createSanitizedAuditWithFindings,
  deleteAuditRecord,
  deletePlaybook,
  ensureUserProfileAndDefaultPlaybook,
  finalizeAuditRecord,
  makeSafeId,
  savePlaybook,
  subscribeAuditFindings,
  subscribeUserAudits,
  subscribeUserPlaybooks,
  updateAuditAfterCloudSynthesis,
  updateDefaultRoutingPreference,
  updateFindingResolution,
} from './lib/firestoreStore';
import { escalateToCloudSynthesis } from './lib/hybridRouter';
import { deleteRawVaultEntry, loadRawVaultEntry, saveRawVaultEntry } from './lib/localVaultDb';
import {
  applyTokenMasking,
  createTokenForManualSnippet,
  probeGeminiNanoAvailability,
  runOnDeviceFirewallAndTriage,
} from './lib/privacyFirewall';
import type {
  AuditStatus,
  ClauseFindingDraft,
  ContractAuditRecord,
  ContractType,
  EntityCategory,
  EntityToken,
  InferenceSourceTag,
  LegalPlaybook,
  NanoAvailabilityState,
  ResolutionState,
  RiskPosture,
  RoutingPolicy,
} from './types/contracts';

const LOCAL_FALLBACK_PLAYBOOK: LegalPlaybook = {
  id: 'local_default',
  ownerId: 'local',
  ...DEFAULT_PLAYBOOK_VALUES,
};

function WorkspaceApp() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('review');

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [nanoState, setNanoState] = useState<NanoAvailabilityState>('checking');

  // Firestore synced collections
  const [playbooks, setPlaybooks] = useState<LegalPlaybook[]>([LOCAL_FALLBACK_PLAYBOOK]);
  const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>(LOCAL_FALLBACK_PLAYBOOK.id);
  const [audits, setAudits] = useState<ContractAuditRecord[]>([]);
  const [auditsLoading, setAuditsLoading] = useState(false);

  // Active Review Studio state
  const [activeAuditId, setActiveAuditId] = useState<string | null>(null);
  const [title, setTitle] = useState(SAMPLE_CONTRACTS[0].title);
  const [contractType, setContractType] = useState<ContractType>(SAMPLE_CONTRACTS[0].contractType);
  const [routingPolicy, setRoutingPolicy] = useState<RoutingPolicy>('smart_hybrid');
  const [rawText, setRawText] = useState(SAMPLE_CONTRACTS[0].rawText);
  const [tokens, setTokens] = useState<EntityToken[]>([]);
  const [customBlocklist, setCustomBlocklist] = useState<string[]>([]);
  const [findings, setFindings] = useState<ClauseFindingDraft[]>([]);
  const [auditStatus, setAuditStatus] = useState<AuditStatus | null>(null);
  const [riskPosture, setRiskPosture] = useState<RiskPosture>('moderate');
  const [inferenceSource, setInferenceSource] = useState<InferenceSourceTag | null>(null);
  const [cloudEngineLabel, setCloudEngineLabel] = useState<string | null>(null);
  const [executiveSummary, setExecutiveSummary] = useState('');
  const [localVaultMissing, setLocalVaultMissing] = useState(false);

  const [isRunningLocal, setIsRunningLocal] = useState(false);
  const [isRunningCloud, setIsRunningCloud] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  const activePlaybook = useMemo(
    () => playbooks.find((pb) => pb.id === selectedPlaybookId) ?? playbooks[0] ?? LOCAL_FALLBACK_PLAYBOOK,
    [playbooks, selectedPlaybookId]
  );

  const pendingSyncCount = useMemo(
    () => audits.filter((a) => a.hasPendingWrites).length,
    [audits]
  );

  // Boot probes: Firestore connectivity, network status, Chrome Gemini Nano availability
  useEffect(() => {
    void testConnection();
    void probeGeminiNanoAvailability().then(setNanoState);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        void ensureUserProfileAndDefaultPlaybook(nextUser);
      } else {
        setPlaybooks([LOCAL_FALLBACK_PLAYBOOK]);
        setSelectedPlaybookId(LOCAL_FALLBACK_PLAYBOOK.id);
        setAudits([]);
      }
    });
    return () => unsub();
  }, []);

  // Firestore subscriptions gated on authenticated user
  useEffect(() => {
    if (!user) return;
    setAuditsLoading(true);
    const unsubPlaybooks = subscribeUserPlaybooks(user.uid, (items) => {
      if (items.length > 0) {
        setPlaybooks(items);
        setSelectedPlaybookId((prev) =>
          items.some((p) => p.id === prev) ? prev : items[0].id
        );
      }
    });

    const unsubAudits = subscribeUserAudits(user.uid, (items) => {
      setAudits(items);
      setAuditsLoading(false);
    });

    return () => {
      unsubPlaybooks();
      unsubAudits();
    };
  }, [user]);

  // Subscribe to active audit's findings subcollection when viewing an existing Firestore audit
  useEffect(() => {
    if (!user || !activeAuditId) return;
    const existsInFirestore = audits.some((a) => a.id === activeAuditId);
    if (!existsInFirestore) return;

    const unsubFindings = subscribeAuditFindings(user.uid, activeAuditId, (cloudFindings) => {
      if (cloudFindings.length > 0) {
        setFindings(cloudFindings);
      }
    });
    return () => unsubFindings();
  }, [user, activeAuditId, audits]);

  const handleSignIn = async () => {
    setErrorBanner(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in could not be completed.';
      setErrorBanner(msg);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    setActiveAuditId(null);
  };

  const handleStartNewReview = () => {
    setActiveAuditId(null);
    setTitle('Untitled Agreement');
    setContractType('Custom Agreement');
    setRawText('');
    setTokens([]);
    setCustomBlocklist([]);
    setFindings([]);
    setAuditStatus(null);
    setInferenceSource(null);
    setCloudEngineLabel(null);
    setExecutiveSummary('');
    setLocalVaultMissing(false);
    setErrorBanner(null);
    setStatusBanner(null);
    setActiveTab('review');
  };

  const handleLoadTemplate = (templateId: string) => {
    const found = SAMPLE_CONTRACTS.find((t) => t.id === templateId);
    if (!found) return;
    setActiveAuditId(null);
    setTitle(found.title);
    setContractType(found.contractType);
    setRawText(found.rawText);
    setTokens([]);
    setCustomBlocklist([]);
    setFindings([]);
    setAuditStatus(null);
    setInferenceSource(null);
    setCloudEngineLabel(null);
    setExecutiveSummary('');
    setLocalVaultMissing(false);
    setErrorBanner(null);
    setStatusBanner(`Loaded "${found.title}". Run the On-Device Firewall to scrub PII.`);
    setActiveTab('review');
  };

  const handleRoutingChange = (nextPolicy: RoutingPolicy) => {
    setRoutingPolicy(nextPolicy);
    if (user) {
      void updateDefaultRoutingPreference(user.uid, nextPolicy);
    }
  };

  const handleRunLocalFirewall = async () => {
    if (!rawText.trim()) return;
    setIsRunningLocal(true);
    setErrorBanner(null);
    setStatusBanner(null);

    try {
      const result = await runOnDeviceFirewallAndTriage({
        rawText,
        customBlocklist,
        playbook: activePlaybook,
        nanoState,
        isOnline,
        routingPolicy,
      });

      const auditId = activeAuditId || makeSafeId('audit');
      const criticalCount = result.findings.filter((f) => f.severity === 'critical').length;
      const moderateCount = result.findings.filter((f) => f.severity === 'moderate').length;
      const nextPosture: RiskPosture =
        criticalCount > 0 ? 'critical' : moderateCount > 0 ? 'moderate' : 'low';
      const summary = `${result.tokens.filter((t) => t.masked).length} sensitive entities masked locally. On-device triage surfaced ${result.findings.length} clause finding(s) against "${activePlaybook.name}".`;

      setActiveAuditId(auditId);
      setTokens(result.tokens);
      setFindings(result.findings);
      setAuditStatus('scrubbed_local');
      setRiskPosture(nextPosture);
      setInferenceSource(result.inferenceSource);
      setCloudEngineLabel(null);
      setExecutiveSummary(summary);
      setLocalVaultMissing(false);

      // Persist raw text + reversible token map ONLY in local browser IndexedDB
      await saveRawVaultEntry({
        auditId,
        rawText,
        entityTokens: result.tokens,
        customBlocklist,
        updatedAtIso: new Date().toISOString(),
      });

      // Persist ONLY sanitized payload & findings to Firestore (works offline via persistentLocalCache!)
      if (user) {
        const categories = Array.from(
          new Set(result.tokens.filter((t) => t.masked).map((t) => t.category))
        );
        const wordCount = rawText.trim().split(/\s+/).length;

        await createSanitizedAuditWithFindings({
          userId: user.uid,
          auditId,
          audit: {
            title: title.trim() || 'Untitled Agreement',
            contractType,
            routingPolicy,
            inferenceSource: result.inferenceSource,
            status: 'scrubbed_local',
            riskPosture: nextPosture,
            wordCount,
            entitiesMaskedCount: result.tokens.filter((t) => t.masked).length,
            redactionCategories: categories,
            redactedSummary: summary,
            scrubbedText: result.scrubbedText,
            findingsCount: result.findings.length,
            criticalCount,
          },
          findings: result.findings,
        });
      }

      setStatusBanner(
        result.usedOnDeviceNano
          ? 'On-device Gemini Nano scrubbed PII and triaged clauses with zero network egress.'
          : isOnline
            ? 'On-device Privacy Firewall masked all sensitive entities locally. Ready for optional Cloud synthesis.'
            : 'Offline mode: Privacy Firewall & local triage completed and queued safely in IndexedDB.'
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Local Privacy Firewall encountered an error.'
      );
    } finally {
      setIsRunningLocal(false);
    }
  };

  const handleToggleTokenMask = (tokenId: string) => {
    const nextTokens = tokens.map((t) => (t.id === tokenId ? { ...t, masked: !t.masked } : t));
    setTokens(nextTokens);
    if (activeAuditId) {
      void saveRawVaultEntry({
        auditId: activeAuditId,
        rawText,
        entityTokens: nextTokens,
        customBlocklist,
        updatedAtIso: new Date().toISOString(),
      });
    }
  };

  const handleAddBlocklistTerm = (term: string) => {
    if (customBlocklist.some((t) => t.toLowerCase() === term.toLowerCase())) return;
    const nextList = [...customBlocklist, term];
    setCustomBlocklist(nextList);
  };

  const handleRemoveBlocklistTerm = (term: string) => {
    setCustomBlocklist((prev) => prev.filter((item) => item !== term));
  };

  const handleMaskFlaggedSnippet = (snippet: string, category: EntityCategory) => {
    const normalized = snippet.trim().toLowerCase();
    if (!normalized) return;

    const existingMatch = tokens.find(
      (t) => t.originalValue.trim().toLowerCase() === normalized
    );
    const nextTokens = existingMatch
      ? tokens.map((t) => (t.id === existingMatch.id ? { ...t, masked: true } : t))
      : [...tokens, createTokenForManualSnippet(tokens, snippet, category)];

    setTokens(nextTokens);
    setErrorBanner(null);
    if (activeAuditId) {
      void saveRawVaultEntry({
        auditId: activeAuditId,
        rawText,
        entityTokens: nextTokens,
        customBlocklist,
        updatedAtIso: new Date().toISOString(),
      });
    }
  };

  const handleEscalateToCloud = async () => {
    const scrubbedText = localVaultMissing ? rawText : applyTokenMasking(rawText, tokens);
    if (!scrubbedText.trim()) return;

    setIsRunningCloud(true);
    setErrorBanner(null);
    setStatusBanner(null);

    try {
      const cloudResult = await escalateToCloudSynthesis({
        title: title.trim() || 'Untitled Agreement',
        contractType,
        scrubbedText,
        entitiesMaskedCount: tokens.filter((t) => t.masked).length,
        playbook: activePlaybook,
      });

      setFindings(cloudResult.findings);
      setRiskPosture(cloudResult.overallRiskPosture);
      setExecutiveSummary(cloudResult.executiveSummary);
      setAuditStatus('cloud_synthesized');
      setInferenceSource('hybrid_cloud_gemini');
      setCloudEngineLabel(cloudResult.engineLabel);

      if (user && activeAuditId) {
        await updateAuditAfterCloudSynthesis({
          userId: user.uid,
          auditId: activeAuditId,
          riskPosture: cloudResult.overallRiskPosture,
          redactedSummary: cloudResult.executiveSummary,
          newFindings: cloudResult.findings,
        });
      }

      setStatusBanner(
        `Cloud Gemini (${cloudResult.engineLabel}) synthesized ${cloudResult.findings.length} playbook-aligned redlines using strictly tokenized text.`
      );
    } catch (err) {
      setErrorBanner(
        err instanceof Error ? err.message : 'Cloud Gemini synthesis could not be completed.'
      );
    } finally {
      setIsRunningCloud(false);
    }
  };

  const handleUpdateResolution = (findingId: string, resolutionState: ResolutionState) => {
    setFindings((prev) =>
      prev.map((f) => (f.id === findingId ? { ...f, resolutionState } : f))
    );
    if (user && activeAuditId) {
      void updateFindingResolution(user.uid, activeAuditId, findingId, resolutionState);
    }
  };

  const handleFinalizeAudit = async () => {
    if (!activeAuditId) return;
    if (user) {
      await finalizeAuditRecord(user.uid, activeAuditId);
      setAuditStatus('finalized');
      setStatusBanner('Compliance audit record finalized and locked in Firestore.');
    } else {
      setAuditStatus('finalized');
      setStatusBanner(
        'Compliance audit record finalized locally. Sign in with Google to lock in Firestore.'
      );
    }
  };

  const handleOpenAudit = async (audit: ContractAuditRecord) => {
    setErrorBanner(null);
    setStatusBanner(null);
    setActiveAuditId(audit.id);
    setTitle(audit.title);
    setContractType(audit.contractType);
    setRoutingPolicy(audit.routingPolicy);
    setAuditStatus(audit.status);
    setRiskPosture(audit.riskPosture);
    setInferenceSource(audit.inferenceSource);
    setCloudEngineLabel(
      audit.inferenceSource === 'hybrid_cloud_gemini' ? 'Firebase AI Logic · ONLY_IN_CLOUD' : null
    );
    setExecutiveSummary(audit.redactedSummary);
    setFindings([]);

    const localEntry = await loadRawVaultEntry(audit.id).catch(() => null);
    if (localEntry) {
      setRawText(localEntry.rawText);
      setTokens(localEntry.entityTokens);
      setCustomBlocklist(localEntry.customBlocklist);
      setLocalVaultMissing(false);
    } else {
      setRawText(audit.scrubbedText);
      setTokens([]);
      setCustomBlocklist([]);
      setLocalVaultMissing(true);
    }
    setActiveTab('review');
  };

  const handleDeleteAudit = async (auditId: string) => {
    if (user) {
      await deleteAuditRecord(user.uid, auditId);
    }
    await deleteRawVaultEntry(auditId).catch(() => undefined);
    if (activeAuditId === auditId) {
      handleStartNewReview();
    }
  };

  const handleSavePlaybook = async (
    draft: Omit<LegalPlaybook, 'id' | 'ownerId'> & { id?: string }
  ) => {
    if (user) {
      const savedId = await savePlaybook(user.uid, draft);
      setSelectedPlaybookId(savedId);
    } else {
      const localId = draft.id || `local_${Date.now()}`;
      const nextPb: LegalPlaybook = {
        id: localId,
        ownerId: 'local',
        ...draft,
      };
      setPlaybooks((prev) =>
        prev.some((p) => p.id === localId)
          ? prev.map((p) => (p.id === localId ? nextPb : p))
          : [nextPb, ...prev]
      );
      setSelectedPlaybookId(localId);
    }
  };

  const handleDeletePlaybook = async (playbookId: string) => {
    if (user) {
      await deletePlaybook(user.uid, playbookId);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        authReady={authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <Sidebar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          onStartNewReview={handleStartNewReview}
          auditCount={audits.length}
          isOnline={isOnline}
          nanoState={nanoState}
          appCheckPosture={appCheckPosture}
          pendingSyncCount={pendingSyncCount}
        />

        <main className="flex-1 p-6 lg:p-8 overflow-y-auto">
          {activeTab === 'review' && (
            <ReviewStudio
              activeAuditId={activeAuditId}
              title={title}
              onChangeTitle={setTitle}
              contractType={contractType}
              onChangeContractType={setContractType}
              routingPolicy={routingPolicy}
              onChangeRoutingPolicy={handleRoutingChange}
              rawText={rawText}
              onChangeRawText={setRawText}
              tokens={tokens}
              onToggleTokenMask={handleToggleTokenMask}
              onMaskFlaggedSnippet={handleMaskFlaggedSnippet}
              customBlocklist={customBlocklist}
              onAddBlocklistTerm={handleAddBlocklistTerm}
              onRemoveBlocklistTerm={handleRemoveBlocklistTerm}
              findings={findings}
              onUpdateResolution={handleUpdateResolution}
              auditStatus={auditStatus}
              riskPosture={riskPosture}
              inferenceSource={inferenceSource}
              cloudEngineLabel={cloudEngineLabel}
              executiveSummary={executiveSummary}
              activePlaybook={activePlaybook}
              isOnline={isOnline}
              nanoState={nanoState}
              isRunningLocal={isRunningLocal}
              isRunningCloud={isRunningCloud}
              isSignedIn={Boolean(user)}
              localVaultMissing={localVaultMissing}
              savedEntitiesMaskedCount={
                audits.find((a) => a.id === activeAuditId)?.entitiesMaskedCount
              }
              errorBanner={errorBanner}
              statusBanner={statusBanner}
              onDismissError={() => setErrorBanner(null)}
              onLoadTemplate={handleLoadTemplate}
              onRunLocalFirewall={handleRunLocalFirewall}
              onEscalateToCloud={handleEscalateToCloud}
              onFinalizeAudit={handleFinalizeAudit}
              onSignIn={handleSignIn}
            />
          )}

          {activeTab === 'ledger' && (
            <AuditLedger
              audits={audits}
              isSignedIn={Boolean(user)}
              isLoading={auditsLoading}
              onOpenAudit={handleOpenAudit}
              onDeleteAudit={handleDeleteAudit}
              onStartNewReview={handleStartNewReview}
              onSignIn={handleSignIn}
            />
          )}

          {activeTab === 'playbook' && (
            <PlaybookEditor
              playbooks={playbooks}
              activePlaybook={activePlaybook}
              isSignedIn={Boolean(user)}
              onSelectPlaybook={setSelectedPlaybookId}
              onSavePlaybook={handleSavePlaybook}
              onDeletePlaybook={handleDeletePlaybook}
            />
          )}

          {activeTab === 'guide' && (
            <GuideView
              onNavigateTab={setActiveTab}
              onTrySampleContract={handleLoadTemplate}
            />
          )}
        </main>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceApp />
    </ErrorBoundary>
  );
}
