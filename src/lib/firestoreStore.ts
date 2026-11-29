import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { DEFAULT_PLAYBOOK_VALUES } from '../data/sampleContracts';
import {
  VALIDATION_LIMITS,
  type ClauseFindingDraft,
  type ContractAuditRecord,
  type LegalPlaybook,
  type ResolutionState,
  type RoutingPolicy,
} from '../types/contracts';

export function makeSafeId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now()}_${randomPart}`;
}

export async function ensureUserProfileAndDefaultPlaybook(user: User): Promise<void> {
  const userPath = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        uid: user.uid,
        displayName: (user.displayName || user.email || 'Legal Counsel').slice(0, 120),
        email: (user.email || 'counsel@example.com').slice(0, 254),
        defaultRoutingPolicy: 'smart_hybrid',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const defaultPlaybookId = 'default_commercial';
    const playbookPath = `users/${user.uid}/playbooks/${defaultPlaybookId}`;
    const pbRef = doc(db, 'users', user.uid, 'playbooks', defaultPlaybookId);
    const pbSnap = await getDoc(pbRef);
    if (!pbSnap.exists()) {
      await setDoc(pbRef, {
        ownerId: user.uid,
        name: DEFAULT_PLAYBOOK_VALUES.name.slice(0, VALIDATION_LIMITS.playbookNameMaxLength),
        governingLaw: DEFAULT_PLAYBOOK_VALUES.governingLaw.slice(0, VALIDATION_LIMITS.governingLawMaxLength),
        maxLiabilityCap: DEFAULT_PLAYBOOK_VALUES.maxLiabilityCap.slice(
          0,
          VALIDATION_LIMITS.maxLiabilityCapMaxLength
        ),
        paymentTermsDays: DEFAULT_PLAYBOOK_VALUES.paymentTermsDays,
        ipOwnershipStance: DEFAULT_PLAYBOOK_VALUES.ipOwnershipStance,
        autoRenewalNoticeDays: DEFAULT_PLAYBOOK_VALUES.autoRenewalNoticeDays,
        customDirectives: DEFAULT_PLAYBOOK_VALUES.customDirectives.slice(
          0,
          VALIDATION_LIMITS.customDirectivesMaxLength
        ),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    void playbookPath;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export function subscribeUserPlaybooks(
  userId: string,
  onData: (playbooks: LegalPlaybook[]) => void
) {
  const path = `users/${userId}/playbooks`;
  const q = query(
    collection(db, 'users', userId, 'playbooks'),
    where('ownerId', '==', userId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: LegalPlaybook[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LegalPlaybook, 'id'>),
        }))
        .sort((a, b) => {
          const ta = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const tb = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return tb - ta;
        });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function savePlaybook(
  userId: string,
  playbook: Omit<LegalPlaybook, 'id' | 'ownerId'> & { id?: string }
): Promise<string> {
  const playbookId = playbook.id || makeSafeId('pb');
  const path = `users/${userId}/playbooks/${playbookId}`;
  try {
    const ref = doc(db, 'users', userId, 'playbooks', playbookId);
    const existingSnap = await getDoc(ref);
    const safePayload = {
      name: playbook.name.trim().slice(0, VALIDATION_LIMITS.playbookNameMaxLength) || 'Playbook',
      governingLaw:
        playbook.governingLaw.trim().slice(0, VALIDATION_LIMITS.governingLawMaxLength) || 'Delaware, USA',
      maxLiabilityCap:
        playbook.maxLiabilityCap.trim().slice(0, VALIDATION_LIMITS.maxLiabilityCapMaxLength) ||
        '12 months of fees paid',
      paymentTermsDays: Math.min(180, Math.max(1, Math.round(playbook.paymentTermsDays || 30))),
      ipOwnershipStance: playbook.ipOwnershipStance,
      autoRenewalNoticeDays: Math.min(
        180,
        Math.max(0, Math.round(playbook.autoRenewalNoticeDays || 30))
      ),
      customDirectives: playbook.customDirectives
        .trim()
        .slice(0, VALIDATION_LIMITS.customDirectivesMaxLength),
      updatedAt: serverTimestamp(),
    };

    if (existingSnap.exists()) {
      await updateDoc(ref, safePayload);
    } else {
      await setDoc(ref, {
        ownerId: userId,
        ...safePayload,
        createdAt: serverTimestamp(),
      });
    }
    return playbookId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deletePlaybook(userId: string, playbookId: string): Promise<void> {
  const path = `users/${userId}/playbooks/${playbookId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'playbooks', playbookId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeUserAudits(
  userId: string,
  onData: (audits: ContractAuditRecord[]) => void
) {
  const path = `users/${userId}/audits`;
  const q = query(
    collection(db, 'users', userId, 'audits'),
    where('ownerId', '==', userId)
  );
  return onSnapshot(
    q,
    { includeMetadataChanges: true },
    (snapshot) => {
      const items: ContractAuditRecord[] = snapshot.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ContractAuditRecord, 'id'>),
          hasPendingWrites: d.metadata.hasPendingWrites,
        }))
        .sort((a, b) => {
          const ta = (a.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          const tb = (b.updatedAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
          return tb - ta;
        });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export function subscribeAuditFindings(
  userId: string,
  auditId: string,
  onData: (findings: ClauseFindingDraft[]) => void
) {
  const path = `users/${userId}/audits/${auditId}/findings`;
  const q = query(
    collection(db, 'users', userId, 'audits', auditId, 'findings'),
    where('ownerId', '==', userId),
    where('auditId', '==', auditId)
  );
  return onSnapshot(
    q,
    (snapshot) => {
      const items: ClauseFindingDraft[] = snapshot.docs.map((d) => {
        const data = d.data() as Omit<ClauseFindingDraft, 'id'>;
        return {
          id: d.id,
          clauseTitle: data.clauseTitle,
          severity: data.severity,
          sourceEngine: data.sourceEngine,
          excerpt: data.excerpt,
          riskRationale: data.riskRationale,
          suggestedRedline: data.suggestedRedline,
          resolutionState: data.resolutionState,
        };
      });
      onData(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function createSanitizedAuditWithFindings(params: {
  userId: string;
  auditId: string;
  audit: Omit<ContractAuditRecord, 'id' | 'ownerId' | 'createdAt' | 'updatedAt' | 'hasPendingWrites'>;
  findings: ClauseFindingDraft[];
}): Promise<void> {
  const { userId, auditId, audit, findings } = params;
  const auditPath = `users/${userId}/audits/${auditId}`;

  try {
    const batch = writeBatch(db);
    const auditRef = doc(db, 'users', userId, 'audits', auditId);

    const boundedCategories = audit.redactionCategories
      .map((c) => c.trim().slice(0, 40))
      .filter((c) => c.length > 0)
      .slice(0, VALIDATION_LIMITS.maxRedactionCategories);

    const boundedFindings = findings.slice(0, 20);
    const criticalCount = boundedFindings.filter((f) => f.severity === 'critical').length;

    batch.set(auditRef, {
      ownerId: userId,
      title: audit.title.trim().slice(0, VALIDATION_LIMITS.titleMaxLength) || 'Untitled Agreement',
      contractType: audit.contractType,
      routingPolicy: audit.routingPolicy,
      inferenceSource: audit.inferenceSource,
      status: audit.status,
      riskPosture: audit.riskPosture,
      wordCount: Math.min(50000, Math.max(1, audit.wordCount)),
      entitiesMaskedCount: Math.min(500, Math.max(0, audit.entitiesMaskedCount)),
      redactionCategories: boundedCategories,
      redactedSummary: audit.redactedSummary.slice(0, VALIDATION_LIMITS.redactedSummaryMaxLength),
      scrubbedText: audit.scrubbedText.slice(0, VALIDATION_LIMITS.scrubbedTextMaxLength),
      findingsCount: boundedFindings.length,
      criticalCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    for (let i = 0; i < boundedFindings.length; i += 1) {
      const f = boundedFindings[i];
      const findingId = makeSafeId(`f_${i}`);
      const fRef = doc(db, 'users', userId, 'audits', auditId, 'findings', findingId);
      batch.set(fRef, {
        ownerId: userId,
        auditId,
        clauseTitle: f.clauseTitle.trim().slice(0, VALIDATION_LIMITS.titleMaxLength) || 'Clause Finding',
        severity: f.severity,
        sourceEngine: f.sourceEngine,
        excerpt: f.excerpt.slice(0, VALIDATION_LIMITS.excerptMaxLength),
        riskRationale: f.riskRationale.slice(0, VALIDATION_LIMITS.rationaleMaxLength),
        suggestedRedline: f.suggestedRedline.slice(0, VALIDATION_LIMITS.redlineMaxLength),
        resolutionState: f.resolutionState,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, auditPath);
  }
}

export async function updateAuditAfterCloudSynthesis(params: {
  userId: string;
  auditId: string;
  riskPosture: ContractAuditRecord['riskPosture'];
  redactedSummary: string;
  newFindings: ClauseFindingDraft[];
}): Promise<void> {
  const { userId, auditId, riskPosture, redactedSummary, newFindings } = params;
  const auditPath = `users/${userId}/audits/${auditId}`;
  try {
    const existingFindingsSnap = await getDocs(
      query(
        collection(db, 'users', userId, 'audits', auditId, 'findings'),
        where('ownerId', '==', userId),
        where('auditId', '==', auditId)
      )
    );

    const batch = writeBatch(db);
    const auditRef = doc(db, 'users', userId, 'audits', auditId);
    const boundedFindings = newFindings.slice(0, 20);
    const criticalCount = boundedFindings.filter((f) => f.severity === 'critical').length;

    for (const oldDoc of existingFindingsSnap.docs) {
      batch.delete(oldDoc.ref);
    }

    batch.update(auditRef, {
      inferenceSource: 'hybrid_cloud_gemini',
      status: 'cloud_synthesized',
      riskPosture,
      redactedSummary: redactedSummary.slice(0, VALIDATION_LIMITS.redactedSummaryMaxLength),
      findingsCount: boundedFindings.length,
      criticalCount,
      updatedAt: serverTimestamp(),
    });

    for (let i = 0; i < boundedFindings.length; i += 1) {
      const f = boundedFindings[i];
      const findingId = makeSafeId(`fc_${i}`);
      const fRef = doc(db, 'users', userId, 'audits', auditId, 'findings', findingId);
      batch.set(fRef, {
        ownerId: userId,
        auditId,
        clauseTitle: f.clauseTitle.trim().slice(0, VALIDATION_LIMITS.titleMaxLength) || 'Cloud Finding',
        severity: f.severity,
        sourceEngine: f.sourceEngine,
        excerpt: f.excerpt.slice(0, VALIDATION_LIMITS.excerptMaxLength),
        riskRationale: f.riskRationale.slice(0, VALIDATION_LIMITS.rationaleMaxLength),
        suggestedRedline: f.suggestedRedline.slice(0, VALIDATION_LIMITS.redlineMaxLength),
        resolutionState: f.resolutionState,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, auditPath);
  }
}

export async function updateFindingResolution(
  userId: string,
  auditId: string,
  findingId: string,
  resolutionState: ResolutionState
): Promise<void> {
  const path = `users/${userId}/audits/${auditId}/findings/${findingId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'audits', auditId, 'findings', findingId), {
      resolutionState,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function finalizeAuditRecord(userId: string, auditId: string): Promise<void> {
  const path = `users/${userId}/audits/${auditId}`;
  try {
    await updateDoc(doc(db, 'users', userId, 'audits', auditId), {
      status: 'finalized',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAuditRecord(userId: string, auditId: string): Promise<void> {
  const path = `users/${userId}/audits/${auditId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'audits', auditId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateDefaultRoutingPreference(
  userId: string,
  defaultRoutingPolicy: RoutingPolicy
): Promise<void> {
  const path = `users/${userId}`;
  try {
    await updateDoc(doc(db, 'users', userId), {
      defaultRoutingPolicy,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
