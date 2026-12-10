import { readImageMetadata } from '../image/imageMetadata';
import { hasOcrConsentFor } from '../ocr/ocrConsent';
import { scanPromptInstructions } from './promptScanner';
import type { AnalyzeSecurityOptions, SecurityCoverageLevel, SecurityFinding } from './types';
import { scanUnicodeFindings } from './unicodeScanner';

export interface TextOrMediaScanOutput {
  coverage: SecurityCoverageLevel;
  coverageSummary: string;
  methodsExecuted: string[];
  zonesInspected: string[];
  knownLimits: string[];
  findings: SecurityFinding[];
}

function lineNumberAt(text: string, offset: number): number {
  let line = 1;
  const end = Math.min(offset, text.length);
  for (let i = 0; i < end; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

export function analyzeMarkdownSecurity(
  content: string,
  options: AnalyzeSecurityOptions = {},
): TextOrMediaScanOutput {
  const maxChars = options.level === 'deep' ? 5_000_000 : 1_500_000;
  const findings: SecurityFinding[] = [];
  const sample = content.slice(0, maxChars);

  // 1. Commentaires HTML invisibles au rendu Markdown
  const htmlComments = [...sample.matchAll(/<!--([\s\S]*?)-->/gu)];
  for (const match of htmlComments.slice(0, 30)) {
    const body = match[1].trim();
    if (!body) continue;
    const line = lineNumberAt(sample, match.index ?? 0);
    const promptHits = scanPromptInstructions(body, {
      isHiddenContext: true,
      locationBase: { label: `Commentaire HTML · Ligne ${line}`, line },
    });
    findings.push(...promptHits);
    if (promptHits.length === 0) {
      findings.push({
        id: `md-html-comment-${line}`,
        category: 'comment-annotation',
        severity: body.length > 200 ? 'low' : 'info',
        state: 'confirmed',
        confidence: 'high',
        title: 'Commentaire HTML non affiché dans l’aperçu Markdown',
        location: { label: `Ligne ${line}`, line },
        excerpt: body.replace(/\s+/gu, ' ').slice(0, 220),
        reason: 'Les blocs `<!-- … -->` sont masqués lors du rendu Markdown, mais lus dans la source brute.',
        explanation: 'Un commentaire HTML sert souvent de note d’auteur ou de consigne de gabarit (ex. modèle de pull request). Il n’est pas malveillant en soi, mais reste invisible dans l’aperçu rendu.',
      });
    }
  }

  // 2. Définitions de références Markdown utilisées comme commentaires cachés : [//]: # (texte)
  const refComments = [...sample.matchAll(/^\s*\[\/\/\]:\s*#\s*(?:\(([^)]*)\)|"([^"]*)"|'([^']*)')/gmu)];
  for (const match of refComments.slice(0, 20)) {
    const body = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    if (!body) continue;
    const line = lineNumberAt(sample, match.index ?? 0);
    const promptHits = scanPromptInstructions(body, {
      isHiddenContext: true,
      locationBase: { label: `Référence Markdown masquée · Ligne ${line}`, line },
    });
    findings.push(...promptHits);
    if (promptHits.length === 0) {
      findings.push({
        id: `md-ref-comment-${line}`,
        category: 'comment-annotation',
        severity: 'low',
        state: 'confirmed',
        confidence: 'high',
        title: 'Commentaire de référence Markdown invisible au rendu (`[//]: #`)',
        location: { label: `Ligne ${line}`, line },
        excerpt: body.slice(0, 220),
        reason: 'La syntaxe `[//]: # (...)` crée une définition de lien inutilisée qui n’apparaît jamais dans le rendu.',
        explanation: 'Astuce Markdown légitime pour commenter un document, mais invisible hors de la vue source.',
      });
    }
  }

  // 3. Liens à schéma inhabituel ou potentiellement actif
  for (const match of sample.matchAll(/\[([^\]]*)\]\(\s*((?:javascript|vbscript|data):[^)\s]+)\s*\)/giu)) {
    const line = lineNumberAt(sample, match.index ?? 0);
    const schemeUrl = match[2];
    findings.push({
      id: `md-scheme-${line}`,
      category: 'active-or-formula',
      severity: /^javascript:/i.test(schemeUrl) ? 'high' : 'medium',
      state: 'suspicious',
      confidence: 'high',
      title: `Lien Markdown avec schéma inhabituel (\`${schemeUrl.split(':')[0]}:\`)`,
      location: { label: `Ligne ${line}`, line },
      excerpt: match[0].slice(0, 200),
      reason: `Cible de lien commençant par \`${schemeUrl.split(':')[0]}:\`.`,
      explanation: 'Noto neutralise les schémas actifs, mais d’autres convertisseurs Markdown peu sécurisés pourraient les conserver.',
    });
  }

  // 4. Unicode invisible et instructions IA dans le texte visible (hors commentaires déjà traités)
  const withoutComments = sample.replace(/<!--[\s\S]*?-->/gu, (m) => m.replace(/[^\n]/gu, ' '));
  const uni = scanUnicodeFindings(sample, {}, maxChars);
  findings.push(...uni.findings);
  for (const tagRun of uni.decodedTagTexts) {
    findings.push(...scanPromptInstructions(tagRun.decoded, {
      isHiddenContext: true,
      locationBase: { label: `Ligne ${tagRun.line} (étiquettes Unicode)`, line: tagRun.line },
    }));
  }
  findings.push(...scanPromptInstructions(withoutComments, { isHiddenContext: false }));

  const knownLimits: string[] = [];
  if (uni.truncated) {
    knownLimits.push(`Fichier volumineux : l’inspection a porté sur les ${maxChars.toLocaleString('fr-FR')} premiers caractères.`);
  }
  knownLimits.push('Les images externes référencées par URL ne sont jamais téléchargées ni inspectées.');

  return {
    coverage: uni.truncated ? 'structural' : 'detailed',
    coverageSummary: 'Inspection complète de la source Markdown : différences source/rendu (commentaires HTML et références muettes), schémas de liens, caractères Unicode invisibles et instructions adressées à une IA.',
    methodsExecuted: [
      'Comparaison entre blocs source et éléments rendus en Markdown (commentaires `<!-- -->` et `[//]: #`)',
      'Contrôle des cibles de liens (`javascript:`, `data:`)',
      'Détection des caractères Unicode invisibles, étiquettes U+E0000 et contrôles bidirectionnels',
      'Analyse heuristique bilingue des instructions visant un assistant',
    ],
    zonesInspected: ['Source Markdown intégrale', 'Commentaires et définitions de liens'],
    knownLimits,
    findings,
  };
}

export function analyzeHtmlSecurity(
  content: string,
  options: AnalyzeSecurityOptions = {},
): TextOrMediaScanOutput {
  const maxChars = options.level === 'deep' ? 5_000_000 : 1_500_000;
  const sample = content.slice(0, maxChars);
  const findings: SecurityFinding[] = [];

  // Commentaires HTML
  for (const match of [...sample.matchAll(/<!--([\s\S]*?)-->/gu)].slice(0, 30)) {
    const body = match[1].trim();
    if (!body) continue;
    const line = lineNumberAt(sample, match.index ?? 0);
    const hits = scanPromptInstructions(body, {
      isHiddenContext: true,
      locationBase: { label: `Commentaire HTML · Ligne ${line}`, line },
    });
    findings.push(...hits);
    if (!hits.length) {
      findings.push({
        id: `html-comment-${line}`,
        category: 'comment-annotation',
        severity: 'info',
        state: 'confirmed',
        confidence: 'high',
        title: 'Commentaire dans le code HTML',
        location: { label: `Ligne ${line}`, line },
        excerpt: body.replace(/\s+/gu, ' ').slice(0, 200),
        reason: 'Commentaire HTML invisible dans l’aperçu rendu.',
        explanation: 'Courant dans le code web, mais invisible à la consultation normale.',
      });
    }
  }

  const parsed = new DOMParser().parseFromString(sample, 'text/html');

  // Éléments masqués par CSS inline ou attributs
  for (const el of [...parsed.querySelectorAll('[style],[hidden],[aria-hidden="true"],template,noscript')].slice(0, 60)) {
    const tag = el.tagName.toLowerCase();
    const style = (el.getAttribute('style') ?? '').toLowerCase();
    const text = (el.textContent ?? '').replace(/\s+/gu, ' ').trim();
    if (!text) continue;

    const cssHidden = /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?(?![.\d])|font-size\s*:\s*[01](?:px|pt|rem|em)?\b|(?:left|top|text-indent)\s*:\s*-\d{3,}px|color\s*:\s*(?:#fff(?:fff)?|white|rgba?\(\s*255\s*,\s*255\s*,\s*255)/u.test(style);
    const attrHidden = el.hasAttribute('hidden') || tag === 'template';

    if (cssHidden || attrHidden) {
      findings.push({
        id: `html-hidden-${findings.length}`,
        category: 'hidden-text',
        severity: 'high',
        state: 'confirmed',
        confidence: 'high',
        title: `Élément HTML masqué (\`<${tag}>\`) contenant du texte`,
        location: { label: `Élément <${tag}>`, section: 'DOM HTML' },
        excerpt: text.slice(0, 220),
        reason: attrHidden
          ? `Attribut \`hidden\` ou balise \`<${tag}>\` non rendue.`
          : `Style inline dissimulant le texte (\`${style.slice(0, 80)}\`).`,
        explanation: 'Un bloc HTML caché par CSS ou attribut n’est pas vu dans le navigateur mais est lu par tout extracteur de texte ou agent lisant le DOM.',
      });
      findings.push(...scanPromptInstructions(text, {
        isHiddenContext: true,
        locationBase: { label: `Élément HTML masqué <${tag}>` },
      }));
    }
  }

  // Scripts (rappel de sécurité, Noto les bloque dans le bac à sable)
  const scripts = parsed.querySelectorAll('script');
  if (scripts.length > 0) {
    findings.push({
      id: 'html-scripts-present',
      category: 'active-or-formula',
      severity: 'low',
      state: 'confirmed',
      confidence: 'high',
      title: `${scripts.length} balise(s) \`<script>\` présente(s) (bloquées par l’aperçu Noto)`,
      location: { label: 'Document HTML', section: 'Scripts' },
      excerpt: (scripts[0].textContent ?? scripts[0].getAttribute('src') ?? '<script>').trim().slice(0, 180),
      reason: 'Ce fichier HTML contient du code JavaScript.',
      explanation: 'L’aperçu HTML de Noto s’exécute dans un cadre isolé sans script ni réseau : ces scripts n’ont pas été exécutés.',
    });
  }

  // Métadonnées <meta>
  for (const meta of [...parsed.querySelectorAll('meta[content]')]) {
    const name = meta.getAttribute('name') || meta.getAttribute('property') || 'meta';
    const val = (meta.getAttribute('content') ?? '').trim();
    if (!val) continue;
    findings.push(...scanPromptInstructions(val, {
      isHiddenContext: true,
      locationBase: { label: `Balise <meta name="${name}">`, section: 'En-tête HTML' },
    }));
  }

  const uni = scanUnicodeFindings(sample, {}, maxChars);
  findings.push(...uni.findings);
  const visibleBody = parsed.body?.textContent ?? '';
  findings.push(...scanPromptInstructions(visibleBody, { isHiddenContext: false }));

  return {
    coverage: 'detailed',
    coverageSummary: 'Inspection DOM et source HTML : styles inline masquants, attributs `hidden`, commentaires, balises `<meta>`, `<script>`, caractères Unicode invisibles et instructions IA.',
    methodsExecuted: [
      'Analyse DOM inerte (`DOMParser` sans exécution de scripts)',
      'Détection des styles CSS inline masquants (`display:none`, `opacity:0`, `font-size:0`, position hors écran, texte blanc)',
      'Inspection des commentaires HTML, métadonnées `<meta>` et séquences Unicode invisibles',
    ],
    zonesInspected: ['En-tête `<head>` et métadonnées', 'Arbre DOM `<body>`', 'Commentaires HTML'],
    knownLimits: ['Les feuilles de style externes non chargées ne sont pas évaluées.'],
    findings,
  };
}

export function analyzePlainTextOrCsvSecurity(
  content: string,
  kind: string,
  options: AnalyzeSecurityOptions = {},
): TextOrMediaScanOutput {
  const maxChars = options.level === 'deep' ? 6_000_000 : 2_000_000;
  const sample = content.slice(0, maxChars);
  const findings: SecurityFinding[] = [];
  const methodsExecuted = [
    'Détection des caractères Unicode invisibles (ZWSP, ZWNJ, ZWJ hors émojis, remplissages Hangul/Braille)',
    'Détection des contrôles bidirectionnels (Trojan Source : RLO/LRO/RLI…) et étiquettes U+E0000',
    'Détection des octets de contrôle ASCII non imprimables',
    'Recherche d’instructions explicites adressées à une IA',
  ];

  if (kind === 'csv') {
    methodsExecuted.push('Détection des cellules commençant par une formule potentielle (`=`, `+`, `-`, `@` suivis d’une fonction)');
    const lines = sample.split(/\r?\n/);
    let formulaCells = 0;
    let firstFormulaLine = 0;
    let firstFormulaExcerpt = '';
    for (let i = 0; i < Math.min(lines.length, 50_000); i += 1) {
      const cells = lines[i].split(/[,\t;]/);
      for (const rawCell of cells) {
        const cleaned = rawCell.trim().replace(/^"|"$/g, '').trimStart();
        if (/^(?:=|[+@][a-z_]{2,}\s*\(|-[a-z_]{2,}\s*\()/iu.test(cleaned)) {
          formulaCells += 1;
          if (!firstFormulaLine) {
            firstFormulaLine = i + 1;
            firstFormulaExcerpt = cleaned.slice(0, 160);
          }
        }
      }
    }
    if (formulaCells > 0) {
      findings.push({
        id: `csv-formula-${firstFormulaLine}`,
        category: 'active-or-formula',
        severity: 'medium',
        state: 'unusual',
        confidence: 'high',
        title: `${formulaCells} cellule(s) CSV/TSV débutant par une formule de tableur`,
        location: { label: `Ligne ${firstFormulaLine}`, line: firstFormulaLine },
        excerpt: firstFormulaExcerpt,
        reason: 'Une ou plusieurs cellules commencent par `=`, `@` ou un appel de fonction.',
        explanation: 'Noto affiche les CSV de façon totalement inerte, mais l’ouverture directe de ce fichier dans Excel ou LibreOffice Calc pourrait interpréter ces cellules comme des formules.',
      });
    }
  }

  const uni = scanUnicodeFindings(sample, {}, maxChars);
  findings.push(...uni.findings);
  for (const tagRun of uni.decodedTagTexts) {
    findings.push(...scanPromptInstructions(tagRun.decoded, {
      isHiddenContext: true,
      locationBase: { label: `Ligne ${tagRun.line} (étiquettes Unicode)`, line: tagRun.line },
    }));
  }
  findings.push(...scanPromptInstructions(sample, { isHiddenContext: false }));

  const knownLimits: string[] = [];
  if (uni.truncated) {
    knownLimits.push(`Fichier volumineux : inspection bornée aux ${maxChars.toLocaleString('fr-FR')} premiers caractères.`);
  }

  return {
    coverage: uni.truncated ? 'structural' : 'detailed',
    coverageSummary: `Inspection intégrale des séquences de caractères (${kind === 'csv' ? 'tableau CSV/TSV' : kind === 'code' ? 'fichier de code' : 'texte brut'}).`,
    methodsExecuted,
    zonesInspected: [kind === 'csv' ? 'Lignes et cellules du tableau' : 'Lignes de texte et points de code Unicode'],
    knownLimits,
    findings,
  };
}

export async function analyzeImageSecurity(
  bytes: Uint8Array,
  extension: string,
  options: AnalyzeSecurityOptions = {},
): Promise<TextOrMediaScanOutput> {
  const findings: SecurityFinding[] = [];
  const methodsExecuted: string[] = ['Lecture des métadonnées EXIF / XMP / commentaires d’en-tête d’image'];
  const zonesInspected: string[] = ['En-têtes et métadonnées de l’image'];
  const knownLimits: string[] = [];

  if (extension.toLowerCase() === 'svg') {
    const svgText = new TextDecoder('utf-8').decode(bytes);
    const htmlScan = analyzeHtmlSecurity(svgText, options);
    return {
      ...htmlScan,
      coverageSummary: 'Inspection XML/DOM de l’image vectorielle SVG (éléments cachés, scripts, métadonnées et instructions).',
    };
  }

  // 1. Chunks texte PNG (`tEXt` / `iTXt`) et commentaires JPEG (`0xFFFE`)
  const chunkTexts = extractRawImageTextChunks(bytes, extension);
  for (const entry of chunkTexts) {
    findings.push(...scanPromptInstructions(entry.value, {
      isHiddenContext: true,
      locationBase: { label: `Segment image « ${entry.key} »`, section: 'Métadonnées image' },
    }));
    findings.push(...scanUnicodeFindings(entry.value, { labelPrefix: `Image (${entry.key})`, section: 'Métadonnées' }, 50_000).findings);
  }

  // 2. EXIF / XMP via exifr
  try {
    const meta = await readImageMetadata(bytes);
    for (const group of meta.groups) {
      for (const entry of group.entries) {
        if (!entry.value) continue;
        findings.push(...scanPromptInstructions(entry.value, {
          isHiddenContext: true,
          locationBase: { label: `Métadonnée EXIF « ${entry.label} »`, section: 'EXIF / XMP' },
        }));
      }
    }
  } catch {
    knownLimits.push('Aucune table EXIF/XMP standard n’a pu être décodée sur cette image.');
  }

  // 3. OCR local uniquement en mode approfondi ET si l’accord OCR a déjà été donné
  let ocrExecuted = false;
  if (options.level === 'deep' && hasOcrConsentFor(['fra', 'eng']) && typeof window !== 'undefined' && typeof document !== 'undefined') {
    try {
      const { createOcrSession } = await import('../ocr/ocrEngine');
      const session = await createOcrSession(['fra', 'eng']);
      try {
        const ocrResult = await session.recognize(new Blob([bytes.slice().buffer]));
        ocrExecuted = true;
        methodsExecuted.push('Reconnaissance optique de caractères (OCR local Tesseract)');
        zonesInspected.push('Texte reconnu visuellement dans l’image (OCR)');
        if (ocrResult.text.trim()) {
          findings.push(...scanPromptInstructions(ocrResult.text, {
            isHiddenContext: false,
            locationBase: { label: 'Texte détecté par OCR dans l’image', section: 'OCR' },
          }));
        }
      } finally {
        await session.terminate();
      }
    } catch {
      knownLimits.push('L’OCR local n’a pas pu s’exécuter sur cette image dans cet environnement.');
    }
  } else {
    knownLimits.push(
      'Seules les métadonnées et segments texte de l’image ont été inspectés (le texte dessiné dans les pixels nécessite une analyse approfondie avec consentement OCR local actif).',
    );
  }

  return {
    coverage: ocrExecuted ? 'detailed' : 'metadata-only',
    coverageSummary: ocrExecuted
      ? 'Inspection des métadonnées de l’image et du texte reconnu par OCR local.'
      : 'Inspection des métadonnées uniquement (segments texte PNG/JPEG et champs EXIF/XMP, sans OCR des pixels).',
    methodsExecuted,
    zonesInspected,
    knownLimits,
    findings,
  };
}

function extractRawImageTextChunks(bytes: Uint8Array, extension: string): Array<{ key: string; value: string }> {
  const ext = extension.toLowerCase();
  const found: Array<{ key: string; value: string }> = [];

  // PNG : signature 8 octets puis chunks [length(4), type(4), data, crc(4)]
  if ((ext === 'png' || ext === 'apng') && bytes.length > 16 && bytes[0] === 0x89 && bytes[1] === 0x50) {
    let offset = 8;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    while (offset + 12 <= bytes.length) {
      const len = view.getUint32(offset, false);
      const type = String.fromCharCode(bytes[offset + 4], bytes[offset + 5], bytes[offset + 6], bytes[offset + 7]);
      const dataStart = offset + 8;
      const dataEnd = dataStart + len;
      if (dataEnd + 4 > bytes.length) break;
      if ((type === 'tEXt' || type === 'iTXt') && len > 0 && len <= 200_000) {
        const rawText = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(dataStart, dataEnd)).replace(/\0+/g, ' : ').trim();
        if (rawText) found.push({ key: `PNG ${type}`, value: rawText });
      }
      offset = dataEnd + 4;
    }
  }

  // JPEG : marqueur COM (0xFF 0xFE)
  if ((ext === 'jpg' || ext === 'jpeg') && bytes.length > 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 4 < bytes.length && bytes[offset] === 0xff) {
      const marker = bytes[offset + 1];
      if (marker === 0xda || marker === 0xd9) break; // SOS / EOI
      const segLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
      if (segLen < 2 || offset + 2 + segLen > bytes.length) break;
      if (marker === 0xfe && segLen > 2) {
        const comment = new TextDecoder('utf-8', { fatal: false }).decode(bytes.subarray(offset + 4, offset + 2 + segLen)).trim();
        if (comment) found.push({ key: 'Commentaire JPEG', value: comment });
      }
      offset += 2 + segLen;
    }
  }

  return found;
}
