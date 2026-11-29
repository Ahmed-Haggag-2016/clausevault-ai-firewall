# ClauseVault — Zero-Leak Contract & NDA Firewall

**ClauseVault** is a privacy-first contract review and redlining workspace built for the **Firebase Hybrid AI Hackathon (#BuildHybridAI 2026)**. It solves the #1 blocker preventing legal teams, founders, and procurement leads from using generative AI on confidential agreements: **raw names, salaries, equity grants, tax IDs, and trade secrets never leave the user's browser.**

> **Why Hybrid AI is Architecturally Required:** We *cannot* use pure-cloud NER to redact contracts—sending unredacted agreements to a cloud API would expose the exact PII we are trying to protect. ClauseVault uses **on-device Chrome Gemini Nano via Firebase AI Logic** (`InferenceMode.PREFER_ON_DEVICE` & `ONLY_ON_DEVICE`) to scrub unstructured entities locally, and escalates *strictly tokenized payloads* to **Cloud Gemini** (`InferenceMode.ONLY_IN_CLOUD`) for deep playbook-grounded redlining.

---

## What Makes ClauseVault Stand Out

| Capability | Typical Pure-Cloud AI Wrappers | ClauseVault (Hybrid AI Privacy Architecture) |
| :--- | :--- | :--- |
| **Data Privacy Boundary** | Raw contracts, executive names, SSNs, and dollar amounts hit external cloud servers on every prompt. | **Zero-Leak Local Vault:** Sensitive entities are scrubbed on-device into reversible tokens (`[ORG_1]`, `[PERSON_1]`, `[FEE_1]`, `[EQUITY_1]`) before any network request can occur. |
| **Intentional `InferenceMode` Routing** | Single cloud API call with no local boundary. | **All 3 Hybrid Modes:** `PREFER_ON_DEVICE` for chunked NER, `ONLY_ON_DEVICE` for air-gapped & local clause triage, and `ONLY_IN_CLOUD` for deep redline synthesis. |
| **Offline & Air-Gap Continuity** | Completely unusable offline or behind corporate air-gaps. | **True Offline Execution:** Local PII scrubbing, deterministic + Gemini Nano triage, Firestore `persistentLocalCache` queuing, and client-side PDF export work with zero network access. |
| **Reversible Re-Hydration** | Redacted outputs force manual find-and-replace before sending to counterparties. | **In-Browser Re-Hydration:** Accepted cloud counter-proposals are merged back with the local-only entity dictionary inside browser memory to export a ready-to-send `.md` agreement. |
| **Pre-Flight Leak Gate** | No programmatic check before outbound LLM calls. | **Deterministic Leak Gate:** Inspects outbound text and blocks cloud escalation if any unmasked email, phone, SSN, currency figure, corporate suffix, or API key remains. |

---

## 4-Layer Privacy & Hybrid Inference Architecture

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│                        BROWSER WORKSPACE (ZERO-LEAK BOUNDARY)               │
│                                                                             │
│  Raw Contract ──▶ Layer 1: Deterministic Regex Scrubber (0 ms)              │
│                   • Emails, URLs, Currency ([FEE_n]), Equity ([EQUITY_n]),  │
│                     Tax/Bank IDs ([ID_n]), Phones, Dates, Addresses, Keys   │
│                          │                                                  │
│                          ▼                                                  │
│                   Layer 2: Defined-Party & Signature Line Extractor         │
│                   • Parenthetical aliases, corporate suffixes,              │
│                     underscore-padded signatures (_____Name_____)           │
│                          │                                                  │
│                          ▼                                                  │
│                   Layer 3: Chunked On-Device NER (Firebase AI Logic)        │
│                   • InferenceMode.PREFER_ON_DEVICE / ONLY_ON_DEVICE         │
│                   • Chrome Gemini Nano extracts ALL-CAPS orgs, signatories, │
│                     and secret codenames while allowlisting job titles      │
│                          │                                                  │
│                          ▼                                                  │
│                   Local Reversible Token Vault (IndexedDB)                  │
│                   • Raw text & token map NEVER leave the browser            │
│                          │                                                  │
│         ┌────────────────┴──────────────────┐                               │
│         ▼                                   ▼                               │
│  On-Device Triage                    Layer 4: Pre-Flight Leak Gate          │
│  • InferenceMode.ONLY_ON_DEVICE      • Side-by-side Diff Inspector          │
│  • Local Legal Ruleset               • Manual Gate Verification             │
│  • Offline PDF Export (jsPDF)        • Blocks unmasked leaks                │
└─────────┬───────────────────────────────────┬───────────────────────────────┘
          │                                   │
          ▼                                   ▼
   Cloud Firestore                   Firebase AI Logic Cloud Synthesis
   • persistentLocalCache            • InferenceMode.ONLY_IN_CLOUD
   • Google Auth + App Check         • Tokenized payload + Legal Playbook ONLY
   • Owner-scoped /users/{uid}       • Returns playbook redlines with [TOKENS]
```

---

## Firebase & Web Stack

- **Firebase AI Logic (`firebase@^13.4.0`, `firebase/ai`)**: `GoogleAIBackend` configured with `InferenceMode.PREFER_ON_DEVICE`, `InferenceMode.ONLY_ON_DEVICE`, and `InferenceMode.ONLY_IN_CLOUD`, plus runtime `InferenceSource` inspection (`ON_DEVICE` vs `IN_CLOUD`).
- **Chrome Built-in AI (`LanguageModel` / Gemini Nano)**: Hardware availability probe (`available`, `downloadable`, `downloading`, `unavailable`) with live sidebar indicator and graceful deterministic fallback on non-Chrome browsers.
- **Firebase Authentication (`firebase/auth`)**: Google Sign-In (`signInWithPopup`) scoping playbooks and sanitized audits per user.
- **Cloud Firestore (`firebase/firestore`)**: Configured with `persistentLocalCache({ tabManager: persistentMultipleTabManager() })` for offline-first audit queuing (`hasPendingWrites` → *Queued Offline* badge) and owner-scoped `firestore.rules`.
- **Firebase App Check (`firebase/app-check`)**: `ReCaptchaEnterpriseProvider` in production and debug attestation (`FIREBASE_APPCHECK_DEBUG_TOKEN`) for local/preview evaluation.
- **Frontend & Tooling**: React 19 (`react@^19.0.1`), Vite 8, Tailwind CSS v4, Recharts (`recharts@^3.11.1`), jsPDF (`jspdf@^4.2.1`), and optional Express cloud proxy (`server.ts` with `@google/genai@^3.6.1`).

---

## 60-Second Judge Quickstart

1. **Choose Routing Policy:** Select **Smart Hybrid**, **Air-Gapped Local** (blocks all outbound calls), or **Manual Gate** (requires explicit diff approval checkbox).
2. **Load a Sample Trap Contract:** Pick one of four built-in contracts in **Review Studio**:
   - *Mutual NDA — Project Helios* (hidden 36-month non-solicit, perpetual NDA, named executives)
   - *Enterprise SaaS MSA — Nimbus Infrastructure* (uncapped liability, 90-day auto-renewal, bank routing numbers)
   - *Contractor IP & Advisory Agreement — Kestrel AI* (SSN exposure, broad prior-invention capture)
   - *Employment Offer Letter — Forte Cloud* (ALL-CAPS org `FORTE CLOUD`, `10,000 shares` equity `[EQUITY_1]`, underscore signature `_____AbdelRahman Elposhi_____`, preserved job titles & relative terms)
3. **Run On-Device Privacy Firewall & Triage:** Inspect the **Original Local Vault** vs. **Sanitized Cloud Payload**, check the **Detected By** badges (`Deterministic` vs `Gemini Nano`) in the Token Dictionary, and toggle a token mask to see the Pre-Flight Leak Gate respond live.
4. **Escalate Scrubbed Payload to Cloud:** Click **Escalate Scrubbed Payload to Cloud** to run `InferenceMode.ONLY_IN_CLOUD` synthesis against your active **Legal Playbook**.
5. **Export:** Download a zero-PII **PDF Audit Report** or export **Re-Hydrated Markdown** with original names restored locally.

---

## Local Development & Firebase Deployment

### Prerequisites
- Node.js 20+
- Chrome 128+ (optional, for hardware Gemini Nano testing via `chrome://flags/#optimization-guide-on-device-model` and `chrome://flags/#prompt-api-for-gemini-nano`)

### Run Locally
```bash
npm install
npm run dev       # Starts full-stack dev server on http://localhost:3000
```

### Verify & Build
```bash
npm run lint      # TypeScript check (tsc --noEmit)
npm run build     # Production bundle to dist/
```

### Deploy to Firebase Hosting & Firestore
```bash
npm run build
firebase deploy --only hosting,firestore:rules
```
