import { decodeText, getExtension, getFileKind } from '../fileTypes';
import type { OpenDocument } from '../../types';
import { analyzeOfficeSecurity } from './officeScanner';
import {
  analyzeHtmlSecurity,
  analyzeImageSecurity,
  analyzeMarkdownSecurity,
  analyzePlainTextOrCsvSecurity,
} from './textScanner';
import {
  CONFIDENCE_LABELS,
  FINDING_STATE_LABELS,
  SECURITY_CATEGORY_LABELS,
  SEVERITY_LABELS,
  type AnalyzeSecurityOptions,
  type SecurityAnalysisReport,
  type SecurityFinding,
  type SecurityHistoryEntry,
  type SecuritySeverity,
} from './types';

const SECURITY_HISTORY_KEY = 'noto.security-history.v1';
const MAX_SECURITY_HISTORY = 60;

export interface SecurityInputFile {
  id?: string;
  name: string;
  path?: string;
  size?: number;
  kind?: string;
  extension?: string;
  content?: string;
  binaryData?: Uint8Array;
  bytes?: Uint8Array;
}

export function openDocumentToSecurityInput(doc: OpenDocument): SecurityInputFile {
  return {
    id: doc.id,
    name: doc.name,
    path: doc.path,
    size: doc.size,
    kind: doc.kind,
    extension: doc.extension,
    content: doc.content,
    binaryData: doc.bytes,
    bytes: doc.bytes,
  };
}

const SEVERITY_ORDER: Record<SecuritySeverity, number> = {
  high: 4,
  medium: 3,
  low: 2,
  info: 1,
};

export async function analyzeDocumentSecurity(
  file: SecurityInputFile,
  options: AnalyzeSecurityOptions = {},
): Promise<SecurityAnalysisReport> {
  const startedAt = performance.now();
  const ext = (file.extension ?? getExtension(file.name)).toLowerCase();
  const kind = file.kind ?? getFileKind(file.name);
  const level = options.level ?? 'fast';
  const rawBinary = file.binaryData ?? file.bytes;
  const computedSize = file.size ?? rawBinary?.byteLength ?? new TextEncoder().encode(file.content ?? '').byteLength;

  let rawResult: {
    coverage: SecurityAnalysisReport['coverage'];
    coverageSummary: string;
    methodsExecuted: string[];
    zonesInspected: string[];
    knownLimits: string[];
    findings: SecurityFinding[];
  };

  if (kind === 'pdf' || ext === 'pdf') {
    const { analyzePdfSecurity } = await import('./pdfScanner');
    const bytes = rawBinary ?? new TextEncoder().encode(file.content ?? '');
    rawResult = await analyzePdfSecurity(bytes, options);
  } else if (['docx', 'pptx', 'odt', 'odp', 'epub', 'xlsx', 'rtf'].includes(ext)) {
    const bytes = rawBinary ?? new TextEncoder().encode(file.content ?? '');
    rawResult = await analyzeOfficeSecurity(bytes, ext, options);
  } else if (kind === 'markdown' || ext === 'md' || ext === 'markdown') {
    const text = file.content ?? (rawBinary ? decodeText(rawBinary) : '');
    rawResult = analyzeMarkdownSecurity(text, options);
  } else if (kind === 'html' || ext === 'html' || ext === 'htm') {
    const text = file.content ?? (rawBinary ? decodeText(rawBinary) : '');
    rawResult = analyzeHtmlSecurity(text, options);
  } else if (kind === 'text' || kind === 'code' || kind === 'csv') {
    const text = file.content ?? (rawBinary ? decodeText(rawBinary) : '');
    rawResult = analyzePlainTextOrCsvSecurity(text, kind, options);
  } else if (kind === 'image') {
    const bytes = rawBinary ?? new TextEncoder().encode(file.content ?? '');
    rawResult = await analyzeImageSecurity(bytes, ext, options);
  } else {
    rawResult = {
      coverage: 'unsupported',
      coverageSummary: `Ce format (.${ext || 'inconnu'}) ne dispose pas d’inspecteur de contenus cachés dédié.`,
      methodsExecuted: ['Identification du type de fichier uniquement'],
      zonesInspected: [],
      knownLimits: ['Aucune inspection interne n’a été exécutée sur ce format binaire ou d’archive générique.'],
      findings: [],
    };
  }

  // Filtrage selon les catégories activées dans les paramètres
  const allowedCategories = options.enabledCategories ? new Set(options.enabledCategories) : null;
  const deduplicated = deduplicateAndSortFindings(
    allowedCategories
      ? rawResult.findings.filter((f) => allowedCategories.has(f.category))
      : rawResult.findings,
  );

  const durationMs = Math.max(1, Math.round(performance.now() - startedAt));
  const prudentConclusion = buildPrudentConclusion(rawResult.coverage, deduplicated);

  return {
    id: `sec-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    documentId: file.id,
    fileName: file.name,
    filePath: file.path,
    fileSize: computedSize,
    extension: ext,
    kind,
    analyzedAt: Date.now(),
    durationMs,
    level,
    coverage: rawResult.coverage,
    coverageSummary: rawResult.coverageSummary,
    methodsExecuted: rawResult.methodsExecuted,
    zonesInspected: rawResult.zonesInspected,
    knownLimits: rawResult.knownLimits,
    findings: deduplicated,
    prudentConclusion,
  };
}

function deduplicateAndSortFindings(findings: SecurityFinding[]): SecurityFinding[] {
  const seen = new Set<string>();
  const unique: SecurityFinding[] = [];
  for (const item of findings) {
    const sig = `${item.category}|${item.location.label}|${item.title}|${item.excerpt.slice(0, 80)}`;
    if (seen.has(sig)) continue;
    seen.add(sig);
    unique.push(item);
  }
  return unique.sort((a, b) => SEVERITY_ORDER[b.severity] - SEVERITY_ORDER[a.severity]);
}

function buildPrudentConclusion(
  coverage: SecurityAnalysisReport['coverage'],
  findings: SecurityFinding[],
): string {
  if (coverage === 'unsupported') {
    return 'Ce fichier n’a pas pu faire l’objet d’une analyse interne de contenus cachés. Aucune conclusion ne peut être tirée sur son contenu.';
  }
  if (findings.length === 0) {
    if (coverage === 'metadata-only') {
      return 'Aucun élément caché ou suspect n’a été relevé dans les métadonnées inspectées. Attention : le contenu visuel (pixels) n’a pas été analysé.';
    }
    return 'Aucun élément caché, inhabituel ou suspect n’a été détecté dans les zones inspectées. Ce constat reflète les contrôles exécutés ci-dessus et ne constitue pas une garantie absolue.';
  }
  const suspiciousCount = findings.filter((f) => f.state === 'suspicious' || f.severity === 'high').length;
  if (suspiciousCount > 0) {
    return `${suspiciousCount} élément(s) méritant une vérification attentive ont été repérés (sur ${findings.length} signalement(s) au total). Examinez chaque extrait dans son contexte : certains procédés techniques ont aussi des usages légitimes (OCR, accessibilité, gabarits, documentation).`;
  }
  return `${findings.length} élément(s) technique(s) ou inhabituel(s) ont été relevés à titre informatif, sans indice fort de dissimulation malveillante.`;
}

/**
 * Indique si un rapport justifie une notification discrète à l’ouverture d’un fichier.
 * On évite de déranger l’utilisateur pour une simple couche OCR légitime ou un commentaire HTML bénin.
 */
export function hasNotableSecurityFindings(report: SecurityAnalysisReport): boolean {
  return report.findings.some(
    (f) => f.severity === 'high' || f.severity === 'medium' || f.state === 'suspicious',
  );
}

/* ---------- Historique local sobre (sans stocker le texte du document) ---------- */

export function loadSecurityHistory(): SecurityHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(SECURITY_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.slice(0, MAX_SECURITY_HISTORY);
  } catch {
    return [];
  }
}

export function recordSecurityHistory(report: SecurityAnalysisReport): SecurityHistoryEntry[] {
  const highestSeverity = report.findings.length > 0 ? report.findings[0].severity : 'none';
  const entry: SecurityHistoryEntry = {
    id: report.id,
    fileName: report.fileName,
    filePath: report.filePath,
    extension: report.extension,
    kind: report.kind,
    analyzedAt: report.analyzedAt,
    durationMs: report.durationMs,
    level: report.level,
    coverage: report.coverage,
    findingCount: report.findings.length,
    suspiciousCount: report.findings.filter((f) => f.state === 'suspicious' || f.severity === 'high').length,
    highestSeverity,
  };
  const next = [entry, ...loadSecurityHistory().filter((item) => item.id !== entry.id)].slice(0, MAX_SECURITY_HISTORY);
  try {
    window.localStorage.setItem(SECURITY_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Stockage plein ou indisponible
  }
  return next;
}

export function clearSecurityHistory(): void {
  try {
    window.localStorage.removeItem(SECURITY_HISTORY_KEY);
  } catch {
    // Ignoré
  }
}

/* ---------- Export local du rapport (Markdown, Texte brut, HTML autonome, PDF) ---------- */

export function formatSecurityReportMarkdown(report: SecurityAnalysisReport): string {
  const dateStr = new Date(report.analyzedAt).toLocaleString('fr-FR');
  const lines: string[] = [
    `# Rapport d’inspection des contenus cachés — ${report.fileName}`,
    '',
    `- **Fichier analysé** : \`${report.fileName}\``,
    report.filePath ? `- **Emplacement** : \`${report.filePath}\`` : '',
    `- **Format** : ${report.extension.toUpperCase() || report.kind} (${report.fileSize.toLocaleString('fr-FR')} octets)`,
    `- **Date de l’analyse** : ${dateStr}`,
    `- **Niveau d’analyse** : ${report.level === 'deep' ? 'Approfondi' : 'Rapide'} (${report.durationMs} ms)`,
    `- **Portée réelle** : ${report.coverageSummary}`,
    '',
    '## Synthèse prudente',
    '',
    report.prudentConclusion,
    '',
    '## Méthodes et zones inspectées',
    '',
    ...report.methodsExecuted.map((m) => `- ${m}`),
    '',
    ...(report.zonesInspected.length > 0
      ? ['### Zones couvertes', '', ...report.zonesInspected.map((z) => `- ${z}`), '']
      : []),
    ...(report.knownLimits.length > 0
      ? ['### Limites connues de cette inspection', '', ...report.knownLimits.map((l) => `- ${l}`), '']
      : []),
    `## Éléments relevés (${report.findings.length})`,
    '',
  ].filter((line) => line !== undefined);

  if (report.findings.length === 0) {
    lines.push('Aucun élément caché ou suspect n’a été détecté dans les zones inspectées.');
  } else {
    report.findings.forEach((f, idx) => {
      lines.push(
        `### ${idx + 1}. ${f.title}`,
        '',
        `- **Catégorie** : ${SECURITY_CATEGORY_LABELS[f.category]}`,
        `- **Qualification** : ${FINDING_STATE_LABELS[f.state]} · Priorité : ${SEVERITY_LABELS[f.severity]} · Confiance : ${CONFIDENCE_LABELS[f.confidence]}`,
        `- **Emplacement** : ${f.location.label}`,
        `- **Constat technique** : ${f.reason}`,
        `- **Éclairage et usages légitimes possibles** : ${f.explanation}`,
        '',
        '```text',
        f.excerpt || '(extrait vide)',
        '```',
        '',
      );
    });
  }

  return lines.join('\n');
}

export function formatSecurityReportPlainText(report: SecurityAnalysisReport): string {
  const dateStr = new Date(report.analyzedAt).toLocaleString('fr-FR');
  const out: string[] = [
    `RAPPORT D'INSPECTION DES CONTENUS CACHES — ${report.fileName}`,
    '='.repeat(72),
    `Fichier       : ${report.fileName}`,
    ...(report.filePath ? [`Chemin        : ${report.filePath}`] : []),
    `Date          : ${dateStr}`,
    `Mode          : ${report.level === 'deep' ? 'Approfondi' : 'Rapide'} (${report.durationMs} ms)`,
    `Portee reelle : ${report.coverageSummary}`,
    '',
    'SYNTHESE :',
    report.prudentConclusion,
    '',
    'METHODES EXECUTEES :',
    ...report.methodsExecuted.map((m) => `  * ${m}`),
    '',
    'LIMITES CONNUES :',
    ...(report.knownLimits.length ? report.knownLimits.map((l) => `  * ${l}`) : ['  * Aucune limite particuliere signalee.']),
    '',
    `ELEMENTS RELEVES (${report.findings.length}) :`,
    '-'.repeat(72),
  ];

  if (report.findings.length === 0) {
    out.push('Aucun element cache ou suspect releve dans les zones inspectees.');
  } else {
    report.findings.forEach((f, i) => {
      out.push(
        `[${i + 1}] ${f.title}`,
        `    Categorie   : ${SECURITY_CATEGORY_LABELS[f.category]}`,
        `    Statut      : ${FINDING_STATE_LABELS[f.state]} | Priorite : ${SEVERITY_LABELS[f.severity]} | Confiance : ${CONFIDENCE_LABELS[f.confidence]}`,
        `    Emplacement : ${f.location.label}`,
        `    Motif       : ${f.reason}`,
        `    Contexte    : ${f.explanation}`,
        `    Extrait     : ${f.excerpt}`,
        '',
      );
    });
  }
  return out.join('\n');
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatSecurityReportHtml(report: SecurityAnalysisReport): string {
  const dateStr = new Date(report.analyzedAt).toLocaleString('fr-FR');
  const findingsHtml = report.findings.length === 0
    ? '<p class="empty">Aucun élément caché ou suspect n’a été détecté dans les zones inspectées.</p>'
    : report.findings.map((f, idx) => `
      <article class="finding sev-${escapeHtml(f.severity)}">
        <h3>${idx + 1}. ${escapeHtml(f.title)}</h3>
        <p class="badges">
          <span>${escapeHtml(SECURITY_CATEGORY_LABELS[f.category])}</span>
          <span>${escapeHtml(FINDING_STATE_LABELS[f.state])}</span>
          <span>Priorité : ${escapeHtml(SEVERITY_LABELS[f.severity])}</span>
          <span>Confiance : ${escapeHtml(CONFIDENCE_LABELS[f.confidence])}</span>
        </p>
        <p><strong>Emplacement :</strong> ${escapeHtml(f.location.label)}</p>
        <p><strong>Constat technique :</strong> ${escapeHtml(f.reason)}</p>
        <p><strong>Contexte :</strong> ${escapeHtml(f.explanation)}</p>
        <pre>${escapeHtml(f.excerpt || '(extrait vide)')}</pre>
      </article>
    `).join('\n');

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';" />
  <title>Rapport d’inspection — ${escapeHtml(report.fileName)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 880px; margin: 2rem auto; padding: 0 1.25rem; color: #1b222c; line-height: 1.55; }
    h1 { font-size: 1.5rem; border-bottom: 2px solid #e2e8f0; padding-bottom: .5rem; }
    h2 { font-size: 1.15rem; margin-top: 1.75rem; }
    .summary { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 1rem; }
    .finding { border: 1px solid #cbd5e1; border-left-width: 5px; border-radius: 8px; padding: 1rem; margin-bottom: 1rem; }
    .sev-high { border-left-color: #dc2626; }
    .sev-medium { border-left-color: #d97706; }
    .sev-low { border-left-color: #2563eb; }
    .sev-info { border-left-color: #64748b; }
    .badges span { display: inline-block; background: #f1f5f9; border-radius: 4px; padding: 2px 8px; font-size: .82rem; margin-right: 6px; }
    pre { background: #0f172a; color: #f8fafc; padding: .75rem; border-radius: 6px; overflow-x: auto; white-space: pre-wrap; word-break: break-word; }
  </style>
</head>
<body>
  <h1>Rapport d’inspection des contenus cachés — ${escapeHtml(report.fileName)}</h1>
  <div class="summary">
    <p><strong>Date :</strong> ${escapeHtml(dateStr)} · <strong>Mode :</strong> ${report.level === 'deep' ? 'Approfondi' : 'Rapide'} (${report.durationMs} ms)</p>
    <p><strong>Portée réelle :</strong> ${escapeHtml(report.coverageSummary)}</p>
    <p><strong>Synthèse :</strong> ${escapeHtml(report.prudentConclusion)}</p>
  </div>
  <h2>Méthodes exécutées</h2>
  <ul>${report.methodsExecuted.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}</ul>
  <h2>Limites connues</h2>
  <ul>${report.knownLimits.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>
  <h2>Éléments relevés (${report.findings.length})</h2>
  ${findingsHtml}
</body>
</html>`;
}

export async function formatSecurityReportPdf(report: SecurityAnalysisReport): Promise<Uint8Array> {
  const { markdownToBlocks, renderBlocksToPdf } = await import('../documents/pdfRender');
  const md = formatSecurityReportMarkdown(report);
  const blocks = markdownToBlocks(md);
  const { bytes } = await renderBlocksToPdf(blocks, {
    title: `Rapport d'inspection - ${report.fileName}`,
    author: 'Noto (analyse locale)',
  });
  return bytes;
}
