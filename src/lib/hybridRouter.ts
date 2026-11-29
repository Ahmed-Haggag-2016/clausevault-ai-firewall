import { auth, createHybridModel, InferenceMode } from './firebase';
import { verifyNoUnmaskedSensitiveLeaks } from './privacyFirewall';
import type { ClauseFindingDraft, LegalPlaybook, RiskPosture } from '../types/contracts';

export interface CloudSynthesisResult {
  overallRiskPosture: RiskPosture;
  executiveSummary: string;
  findings: ClauseFindingDraft[];
  engineLabel: string;
}

interface RawCloudPayload {
  overallRiskPosture?: RiskPosture;
  executiveSummary?: string;
  findings?: Array<{
    clauseTitle: string;
    severity: 'critical' | 'moderate' | 'acceptable';
    excerpt: string;
    riskRationale: string;
    suggestedRedline: string;
  }>;
}

function buildSynthesisResult(parsed: RawCloudPayload, engineLabel: string): CloudSynthesisResult {
  return {
    overallRiskPosture: parsed.overallRiskPosture ?? 'moderate',
    executiveSummary:
      parsed.executiveSummary ??
      'Cloud playbook synthesis completed via Firebase AI Logic (ONLY_IN_CLOUD).',
    findings: (parsed.findings ?? []).map((item, idx) => ({
      id: `fbcloud_${Date.now()}_${idx}`,
      clauseTitle: item.clauseTitle || `Clause ${idx + 1}`,
      severity: item.severity || 'moderate',
      sourceEngine: 'cloud_gemini',
      excerpt: item.excerpt || '',
      riskRationale: item.riskRationale || '',
      suggestedRedline: item.suggestedRedline || '',
      resolutionState: 'pending',
    })),
    engineLabel,
  };
}

export async function escalateToCloudSynthesis(params: {
  title: string;
  contractType: string;
  scrubbedText: string;
  entitiesMaskedCount: number;
  playbook: LegalPlaybook;
}): Promise<CloudSynthesisResult> {
  const { title, contractType, scrubbedText, entitiesMaskedCount, playbook } = params;

  const leakWarning = verifyNoUnmaskedSensitiveLeaks(scrubbedText);
  if (leakWarning) {
    throw new Error(leakWarning);
  }

  const cloudModel = createHybridModel(InferenceMode.ONLY_IN_CLOUD);

  const fbPrompt = [
    `You are an expert commercial contracts counsel auditing a sanitized ${contractType} titled "${title}" (${entitiesMaskedCount} sensitive entities scrubbed locally).`,
    `Evaluate every material clause against this Company Legal Playbook:`,
    `- Playbook Name: ${playbook.name}`,
    `- Preferred Governing Law: ${playbook.governingLaw}`,
    `- Maximum Liability Cap: ${playbook.maxLiabilityCap}`,
    `- Standard Payment Terms: Net ${playbook.paymentTermsDays} days`,
    `- IP Ownership Stance: ${playbook.ipOwnershipStance}`,
    `- Auto-Renewal Notice Window: ${playbook.autoRenewalNoticeDays} days`,
    playbook.customDirectives ? `- Custom Directives: ${playbook.customDirectives}` : '',
    '',
    'Respond strictly in valid JSON (no markdown fences) matching this exact structure:',
    '{',
    '  "overallRiskPosture": "low" | "moderate" | "critical",',
    '  "executiveSummary": "2-3 sentence executive risk summary referencing masked tokens like [ORG_1] where appropriate",',
    '  "findings": [',
    '    {',
    '      "clauseTitle": "Exact clause heading",',
    '      "severity": "critical" | "moderate" | "acceptable",',
    '      "excerpt": "Verbatim quote from the sanitized contract",',
    '      "riskRationale": "Why this deviates from or aligns with the playbook",',
    '      "suggestedRedline": "Ready-to-paste replacement contract clause using the same [TOKEN] placeholders"',
    '    }',
    '  ]',
    '}',
    '',
    'Sanitized Contract Text:',
    scrubbedText.slice(0, 24000),
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const fbResult = await cloudModel.generateContent(fbPrompt);
    const raw = fbResult.response.text();
    const jsonStr = raw.replace(/```json/gi, '').replace(/```/g, '').trim();
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);

    if (!jsonMatch) {
      throw new Error('Cloud Gemini returned an unparseable response. Please retry escalation.');
    }

    const parsed = JSON.parse(jsonMatch[0]) as RawCloudPayload;
    return buildSynthesisResult(parsed, 'Firebase AI Logic · ONLY_IN_CLOUD');
  } catch (firebaseAiErr) {
    // Graceful fallback to Express Cloud Proxy if running on full-stack host with GEMINI_API_KEY
    try {
      const idToken = await auth.currentUser?.getIdToken().catch(() => undefined);
      const res = await fetch('/api/audit/synthesize', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          title,
          contractType,
          scrubbedText,
          entitiesMaskedCount,
          playbook,
        }),
      });
      if (res.ok) {
        const parsed = (await res.json()) as RawCloudPayload & { modelUsed?: string };
        return buildSynthesisResult(
          parsed,
          `Cloud Gemini Proxy (${parsed.modelUsed ?? 'gemini-4-hydrogen'})`
        );
      }
    } catch {
      // Static Firebase Hosting has no /api route; surface the Firebase AI Logic error below
    }
    throw firebaseAiErr;
  }
}
