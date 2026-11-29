import { jsPDF } from 'jspdf';
import type {
  AuditStatus,
  ClauseFindingDraft,
  ContractType,
  InferenceSourceTag,
  LegalPlaybook,
  RiskPosture,
} from '../types/contracts';

export interface AuditPdfReportInput {
  title: string;
  contractType: ContractType;
  auditStatus: AuditStatus | null;
  riskPosture: RiskPosture;
  inferenceSource: InferenceSourceTag | null;
  entitiesMaskedCount: number;
  wordCount: number;
  playbook: LegalPlaybook;
  executiveSummary: string;
  findings: ClauseFindingDraft[];
}

function formatRiskLabel(posture: RiskPosture): string {
  if (posture === 'critical') return 'CRITICAL RISK POSTURE';
  if (posture === 'moderate') return 'MODERATE DEVIATION POSTURE';
  return 'LOW RISK POSTURE';
}

function formatSeverity(severity: ClauseFindingDraft['severity']): string {
  if (severity === 'critical') return 'Critical Risk';
  if (severity === 'moderate') return 'Moderate Deviation';
  return 'Playbook Aligned';
}

function formatEngine(engine: ClauseFindingDraft['sourceEngine']): string {
  if (engine === 'on_device_nano') return 'On-Device Gemini Nano';
  if (engine === 'cloud_gemini') return 'Cloud Gemini Synthesis';
  return 'Local Privacy Ruleset';
}

function formatInferenceSource(source: InferenceSourceTag | null): string {
  if (!source) return 'Local Review';
  return source.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function generateAuditPdfReport(input: AuditPdfReportInput): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 48;
  const topMargin = 52;
  const bottomMargin = 54;
  const contentWidth = pageWidth - marginX * 2;
  let y = topMargin;

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - bottomMargin) {
      doc.addPage();
      y = topMargin;
    }
  };

  // Header brand + report classification
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(29, 78, 216); // #1D4ED8
  doc.text('CLAUSEVAULT', marginX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text('READ-ONLY AUDIT REPORT · ZERO-PII SANITIZED FOR OFFLINE SHARING', pageWidth - marginX, y, {
    align: 'right',
  });

  y += 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(input.title || 'Untitled Agreement', contentWidth) as string[];
  doc.text(titleLines, marginX, y);
  y += titleLines.length * 22 + 4;

  // Unboxed metadata line
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  const metaLine = [
    input.contractType,
    `${input.wordCount.toLocaleString()} words`,
    `${input.entitiesMaskedCount} PII tokens masked`,
    `Status: ${(input.auditStatus ?? 'scrubbed_local').replace(/_/g, ' ')}`,
  ].join('  ·  ');
  const metaLines = doc.splitTextToSize(metaLine, contentWidth) as string[];
  doc.text(metaLines, marginX, y);
  y += metaLines.length * 14 + 6;

  // Hairline divider
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(1);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 18;

  // Posture & Playbook summary row
  const riskColor: [number, number, number] =
    input.riskPosture === 'critical'
      ? [185, 28, 28]
      : input.riskPosture === 'moderate'
        ? [180, 83, 9]
        : [21, 128, 61];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(riskColor[0], riskColor[1], riskColor[2]);
  doc.text(formatRiskLabel(input.riskPosture), marginX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Engine: ${formatInferenceSource(input.inferenceSource)}  ·  Playbook: ${input.playbook.name} (${input.playbook.governingLaw})`,
    marginX,
    y + 15
  );
  y += 32;

  // Executive Summary Card
  const summaryBody =
    input.executiveSummary.trim() ||
    `${input.entitiesMaskedCount} sensitive entities were scrubbed locally on-device. ${input.findings.length} clause finding(s) were evaluated against ${input.playbook.name}.`;
  const summaryLines = doc.splitTextToSize(summaryBody, contentWidth - 24) as string[];
  const summaryBoxHeight = 28 + summaryLines.length * 13.5 + 10;

  ensureSpace(summaryBoxHeight + 12);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y, contentWidth, summaryBoxHeight, 4, 4, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text('Executive Summary', marginX + 12, y + 18);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(summaryLines, marginX + 12, y + 34);
  y += summaryBoxHeight + 20;

  // Findings Breakdown Header
  const criticalCount = input.findings.filter((f) => f.severity === 'critical').length;
  const moderateCount = input.findings.filter((f) => f.severity === 'moderate').length;
  const acceptedCount = input.findings.filter((f) => f.resolutionState === 'accepted').length;

  ensureSpace(32);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Clause Findings & Redline Proposals (${input.findings.length})`, marginX, y);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `${criticalCount} Critical  ·  ${moderateCount} Moderate  ·  ${acceptedCount} Accepted Redlines`,
    marginX,
    y + 14
  );
  y += 28;

  // Render each clause finding
  input.findings.forEach((finding, index) => {
    const titleStr = `${index + 1}. ${finding.clauseTitle}`;
    const findingTitleLines = doc.splitTextToSize(titleStr, contentWidth) as string[];
    const excerptLines = finding.excerpt
      ? (doc.splitTextToSize(`"${finding.excerpt}"`, contentWidth - 20) as string[])
      : [];
    const rationaleLines = doc.splitTextToSize(finding.riskRationale || '', contentWidth) as string[];
    const redlineLines = doc.splitTextToSize(
      finding.suggestedRedline || 'No replacement language suggested.',
      contentWidth - 20
    ) as string[];

    const excerptHeight = excerptLines.length > 0 ? excerptLines.length * 12 + 16 : 0;
    const redlineHeight = 20 + redlineLines.length * 12.5 + 10;
    const totalEstimate =
      findingTitleLines.length * 15 +
      16 +
      excerptHeight +
      rationaleLines.length * 13 +
      12 +
      redlineHeight +
      22;

    ensureSpace(Math.min(totalEstimate, 260));

    // Hairline separator between findings
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 14;

    // Severity + Engine + Status line
    const sevColor: [number, number, number] =
      finding.severity === 'critical'
        ? [185, 28, 28]
        : finding.severity === 'moderate'
          ? [180, 83, 9]
          : [21, 128, 61];
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(sevColor[0], sevColor[1], sevColor[2]);
    doc.text(
      `${formatSeverity(finding.severity)}  ·  ${formatEngine(finding.sourceEngine)}  ·  Status: ${finding.resolutionState.toUpperCase()}`,
      marginX,
      y
    );
    y += 14;

    // Clause Title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(15, 23, 42);
    doc.text(findingTitleLines, marginX, y);
    y += findingTitleLines.length * 15 + 4;

    // Excerpt block
    if (excerptLines.length > 0) {
      ensureSpace(excerptHeight + 12);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(marginX, y, contentWidth, excerptHeight, 3, 3, 'FD');
      doc.setFont('courier', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text(excerptLines, marginX + 10, y + 14);
      y += excerptHeight + 10;
    }

    // Rationale
    if (rationaleLines.length > 0) {
      ensureSpace(rationaleLines.length * 13 + 10);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      doc.text(rationaleLines, marginX, y);
      y += rationaleLines.length * 13 + 8;
    }

    // Suggested Redline box
    ensureSpace(redlineHeight + 12);
    doc.setFillColor(239, 246, 255);
    doc.setDrawColor(191, 219, 254);
    doc.roundedRect(marginX, y, contentWidth, redlineHeight, 3, 3, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 58, 138);
    doc.text('Suggested Counter-Proposal (Playbook Aligned)', marginX + 10, y + 14);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    doc.text(redlineLines, marginX + 10, y + 28);
    y += redlineHeight + 16;
  });

  // Add consistent page numbers and offline-safe footer across all pages
  const totalPages = doc.getNumberOfPages();
  const timestamp = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });

  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.line(marginX, pageHeight - 36, pageWidth - marginX, pageHeight - 36);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Generated locally by ClauseVault on ${timestamp} · Tokenized zero-PII report for offline sharing`,
      marginX,
      pageHeight - 22
    );
    doc.text(`Page ${page} of ${totalPages}`, pageWidth - marginX, pageHeight - 22, {
      align: 'right',
    });
  }

  const safeSlug = (input.title || 'contract-audit')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  doc.save(`${safeSlug || 'contract-audit'}-report.pdf`);
}
