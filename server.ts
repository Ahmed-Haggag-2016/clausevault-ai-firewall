import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let firebaseApiKey = '';
if (fs.existsSync(firebaseConfigPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as { apiKey?: string };
    firebaseApiKey = parsed.apiKey ?? '';
  } catch {
    firebaseApiKey = '';
  }
}

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

interface PlaybookInput {
  name: string;
  governingLaw: string;
  maxLiabilityCap: string;
  paymentTermsDays: number;
  ipOwnershipStance: string;
  autoRenewalNoticeDays: number;
  customDirectives: string;
}

interface SynthesizeBody {
  title?: string;
  contractType?: string;
  scrubbedText?: string;
  entitiesMaskedCount?: number;
  playbook?: PlaybookInput;
}

interface VerifiedUser {
  localId: string;
  email?: string;
  emailVerified?: boolean;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedUser | null> {
  if (!firebaseApiKey || !idToken) {
    return null;
  }
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!response.ok) {
    return null;
  }
  const data = (await response.json()) as { users?: VerifiedUser[] };
  return data.users?.[0] ?? null;
}

function containsUnredactedSensitivePattern(text: string): string | null {
  const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  if (emailMatch) {
    return 'Unmasked email address detected in payload. Run the local Privacy Firewall before cloud escalation.';
  }
  const ssnMatch = text.match(/\b\d{3}-\d{2}-\d{4}\b/);
  if (ssnMatch) {
    return 'Unmasked tax or SSN identifier detected in payload. Run the local Privacy Firewall first.';
  }
  return null;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      cloudModelReady: Boolean(ai),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/audit/synthesize', async (req: Request, res: Response) => {
    try {
      if (!ai) {
        res.status(503).json({
          error: 'Cloud Gemini synthesis requires GEMINI_API_KEY in server secrets.',
        });
        return;
      }

      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice('Bearer '.length).trim();
        const verified = await verifyFirebaseIdToken(token);
        if (!verified || verified.emailVerified === false) {
          res.status(401).json({ error: 'Invalid or unverified Firebase authentication token.' });
          return;
        }
      }

      const body = (req.body ?? {}) as SynthesizeBody;
      const scrubbedText = typeof body.scrubbedText === 'string' ? body.scrubbedText.trim() : '';
      const title = typeof body.title === 'string' ? body.title.slice(0, 120) : 'Contract Review';
      const contractType = typeof body.contractType === 'string' ? body.contractType.slice(0, 60) : 'Custom Agreement';
      const entitiesMaskedCount = Number.isFinite(body.entitiesMaskedCount) ? Number(body.entitiesMaskedCount) : 0;

      if (!scrubbedText || scrubbedText.length > 30000) {
        res.status(400).json({
          error: 'Scrubbed contract text must be between 1 and 30,000 characters.',
        });
        return;
      }

      const leakReason = containsUnredactedSensitivePattern(scrubbedText);
      if (leakReason) {
        res.status(422).json({ error: leakReason });
        return;
      }

      const playbook = body.playbook ?? {
        name: 'Standard Commercial Playbook',
        governingLaw: 'Delaware, USA',
        maxLiabilityCap: '12 months of fees paid',
        paymentTermsDays: 30,
        ipOwnershipStance: 'vendor_retains_background',
        autoRenewalNoticeDays: 30,
        customDirectives: 'Reject perpetual confidentiality for non-trade-secrets and reject uncapped consequential damages.',
      };

      const prompt = [
        `You are a senior corporate legal counsel auditing a sanitized (placeholder-tokenized) ${contractType} titled "${title}".`,
        `Important: All sensitive names, emails, URLs, addresses, dates, financial values, and identifiers have already been replaced locally on-device with bracketed tokens such as [ORG_1], [PERSON_1], [ADDRESS_1], [DATE_1], [FEE_1], [ID_1], [URL_1], [SECRET_1]. Preserve those exact bracketed tokens verbatim in excerpts, rationales, and suggested redlines so the client browser can re-hydrate them locally.`,
        '',
        'Active Company Legal Playbook:',
        `- Playbook Name: ${playbook.name}`,
        `- Preferred Governing Law: ${playbook.governingLaw}`,
        `- Maximum Acceptable Liability Cap: ${playbook.maxLiabilityCap}`,
        `- Standard Payment Terms: Net ${playbook.paymentTermsDays} days`,
        `- IP Ownership Stance: ${playbook.ipOwnershipStance}`,
        `- Minimum Auto-Renewal Notice Window: ${playbook.autoRenewalNoticeDays} days`,
        `- Custom Directives: ${playbook.customDirectives || 'None'}`,
        '',
        `Entities masked on-device prior to cloud transmission: ${entitiesMaskedCount}.`,
        '',
        'Sanitized Contract Text:',
        scrubbedText,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'Return strict structured JSON evaluating the sanitized contract against the provided company legal playbook. Never invent real entity names; preserve bracketed placeholders like [ORG_1], [PERSON_1], [DATE_1] verbatim. Provide concise, practical legal rationales and copy-ready redline replacement language.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              overallRiskPosture: {
                type: Type.STRING,
                description: 'Must be one of: low, moderate, critical',
              },
              executiveSummary: {
                type: Type.STRING,
                description: '2-3 sentence executive summary referencing only bracketed tokens and playbook deviations.',
              },
              findings: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    clauseTitle: { type: Type.STRING },
                    severity: {
                      type: Type.STRING,
                      description: 'Must be one of: critical, moderate, acceptable',
                    },
                    excerpt: {
                      type: Type.STRING,
                      description: 'Verbatim short excerpt from the scrubbed text.',
                    },
                    riskRationale: {
                      type: Type.STRING,
                      description: 'Clear explanation of deviation from the company playbook.',
                    },
                    suggestedRedline: {
                      type: Type.STRING,
                      description: 'Replacement clause language preserving bracketed placeholders.',
                    },
                  },
                  required: ['clauseTitle', 'severity', 'excerpt', 'riskRationale', 'suggestedRedline'],
                },
              },
            },
            required: ['overallRiskPosture', 'executiveSummary', 'findings'],
          },
        },
      });

      const rawJson = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawJson) as {
        overallRiskPosture?: string;
        executiveSummary?: string;
        findings?: Array<{
          clauseTitle?: string;
          severity?: string;
          excerpt?: string;
          riskRationale?: string;
          suggestedRedline?: string;
        }>;
      };

      const safePosture =
        parsed.overallRiskPosture === 'low' ||
        parsed.overallRiskPosture === 'moderate' ||
        parsed.overallRiskPosture === 'critical'
          ? parsed.overallRiskPosture
          : 'moderate';

      const findings = (parsed.findings ?? []).slice(0, 12).map((item) => ({
        clauseTitle: String(item.clauseTitle ?? 'Reviewed Clause').slice(0, 120),
        severity:
          item.severity === 'critical' || item.severity === 'moderate' || item.severity === 'acceptable'
            ? item.severity
            : 'moderate',
        excerpt: String(item.excerpt ?? '').slice(0, 1200),
        riskRationale: String(item.riskRationale ?? '').slice(0, 1200),
        suggestedRedline: String(item.suggestedRedline ?? '').slice(0, 2000),
      }));

      res.json({
        overallRiskPosture: safePosture,
        executiveSummary: String(parsed.executiveSummary ?? '').slice(0, 4000),
        findings,
        modelUsed: 'gemini-4-hydrogen',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Cloud Gemini synthesis failed.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT ?? 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`ClauseVault server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
