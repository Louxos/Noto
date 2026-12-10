import { unzipSync, type Unzipped } from 'fflate';
import { decodeText } from '../fileTypes';
import { scanPromptInstructions } from './promptScanner';
import type { AnalyzeSecurityOptions, SecurityCoverageLevel, SecurityFinding } from './types';
import { scanUnicodeFindings } from './unicodeScanner';

export interface OfficeScanOutput {
  coverage: SecurityCoverageLevel;
  coverageSummary: string;
  methodsExecuted: string[];
  zonesInspected: string[];
  knownLimits: string[];
  findings: SecurityFinding[];
}

const MAX_ARCHIVE_BYTES = 80 * 1024 * 1024;
const MAX_XML_ENTRY_BYTES = 8 * 1024 * 1024;
const MAX_XML_TOTAL_BYTES = 32 * 1024 * 1024;

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const DRAWING_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const PRES_NS = 'http://schemas.openxmlformats.org/presentationml/2006/main';
const ODF_TEXT_NS = 'urn:oasis:names:tc:opendocument:xmlns:text:1.0';
const ODF_STYLE_NS = 'urn:oasis:names:tc:opendocument:xmlns:style:1.0';
const ODF_FO_NS = 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0';
const ODF_OFFICE_NS = 'urn:oasis:names:tc:opendocument:xmlns:office:1.0';
const ODF_PRES_NS = 'urn:oasis:names:tc:opendocument:xmlns:presentation:1.0';

function safeUnzipXml(bytes: Uint8Array, onEntryFound?: (name: string) => void): Unzipped {
  if (!bytes.length || bytes.length > MAX_ARCHIVE_BYTES) {
    throw new Error('Archive vide ou dépassant la limite de sécurité de 80 Mo.');
  }
  let total = 0;
  return unzipSync(bytes, {
    filter: (file) => {
      const clean = file.name.replaceAll('\\', '/').replace(/^\/+/, '');
      if (!clean || clean.includes('..')) return false;
      onEntryFound?.(clean);
      if (!/\.(?:xml|rels|opf|xhtml|html?)$/i.test(clean)) return false;
      if (file.originalSize > MAX_XML_ENTRY_BYTES || total + file.originalSize > MAX_XML_TOTAL_BYTES) return false;
      total += file.originalSize;
      return true;
    },
  });
}

const FALLBACK_XML_NS = [
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"',
  'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"',
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"',
  'xmlns:dc="http://purl.org/dc/elements/1.1/"',
  'xmlns:dcterms="http://purl.org/dc/terms/"',
  'xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"',
  'xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0"',
  'xmlns:style="urn:oasis:names:tc:opendocument:xmlns:style:1.0"',
].join(' ');

function parseXmlSafe(xmlText: string): XMLDocument | null {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length === 0) return doc;
    // Repli si des préfixes XML Office/ODF sont utilisés sans déclaration d’espace de noms explicite
    const patched = xmlText.replace(/<([A-Za-z_][\w:.-]*)(\s|>)/u, `<$1 ${FALLBACK_XML_NS}$2`);
    const retry = parser.parseFromString(patched, 'application/xml');
    if (retry.getElementsByTagName('parsererror').length === 0) return retry;
    return null;
  } catch {
    return null;
  }
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes);
}

function isNearWhiteHex(hex: string): boolean {
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return r >= 245 && g >= 245 && b >= 245;
}

function isDarkShadingHex(hex: string | null | undefined): boolean {
  if (!hex || hex === 'auto' || hex === 'none') return false;
  const clean = hex.trim().replace(/^#/, '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return false;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) < 165;
}

export async function analyzeOfficeSecurity(
  bytes: Uint8Array,
  extension: string,
  options: AnalyzeSecurityOptions = {},
): Promise<OfficeScanOutput> {
  const ext = extension.toLowerCase();
  if (ext === 'rtf') return analyzeRtfSecurity(bytes);

  const allEntryNames: string[] = [];
  const files = safeUnzipXml(bytes, (name) => allEntryNames.push(name));
  const findings: SecurityFinding[] = [];
  const methodsExecuted: string[] = ['Décompression sélective XML en mémoire (sans écriture disque ni exécution)'];
  const zonesInspected: string[] = [];
  const knownLimits: string[] = [
    'Les images incorporées ne subissent pas d’OCR automatique lors de l’analyse rapide d’un document bureautique.',
  ];

  // Détection de binaires de macros VBA ou objets actifs dans l’archive Office
  const macroEntries = allEntryNames.filter((name) => /vbaProject\.bin$|activeX\/|\.bin$/i.test(name) && /vba|macro|activex|oleObject/i.test(name));
  if (macroEntries.length > 0) {
    findings.push({
      id: 'office-macro-binary',
      category: 'active-or-formula',
      severity: 'high',
      state: 'confirmed',
      confidence: 'high',
      title: 'Projet de macros ou objet actif incorporé détecté',
      location: { label: 'Archive du document', section: 'Structure' },
      excerpt: macroEntries.slice(0, 5).join(', '),
      reason: `Présence de composant(s) binaire(s) actif(s) : ${macroEntries.slice(0, 3).join(', ')}.`,
      explanation: 'Noto n’exécute jamais les macros ni les objets OLE/ActiveX, mais leur présence mérite vigilance si vous ouvrez ce fichier dans une suite bureautique externe.',
    });
  }

  if (ext === 'docx') {
    inspectDocx(files, findings, methodsExecuted, zonesInspected);
  } else if (ext === 'pptx') {
    inspectPptx(files, findings, methodsExecuted, zonesInspected);
  } else if (ext === 'odt' || ext === 'odp') {
    inspectOdf(files, ext, findings, methodsExecuted, zonesInspected);
  } else if (ext === 'epub') {
    inspectEpub(files, findings, methodsExecuted, zonesInspected);
  } else if (ext === 'xlsx') {
    inspectXlsx(files, findings, methodsExecuted, zonesInspected);
  }

  if (options.signal?.aborted) throw new DOMException('Analyse annulée.', 'AbortError');
  options.onProgress?.(1, 'Analyse terminée');

  return {
    coverage: 'detailed',
    coverageSummary: `Inspection XML détaillée de l’archive .${ext.toUpperCase()} : styles cachés, tailles et couleurs de police, commentaires, notes, en-têtes/pieds et métadonnées.`,
    methodsExecuted,
    zonesInspected,
    knownLimits,
    findings,
  };
}

function inspectDocx(
  files: Unzipped,
  findings: SecurityFinding[],
  methodsExecuted: string[],
  zonesInspected: string[],
): void {
  methodsExecuted.push(
    'Analyse des propriétés de runs Word (`w:vanish`, `w:webHidden`, `w:color`, `w:sz`, `w:shd`)',
    'Inspection de `word/comments.xml`, notes de bas de page, en-têtes/pieds de page, zones de texte et `docProps/*`',
  );

  const xmlTargets = Object.keys(files).filter((name) =>
    name === 'word/document.xml'
    || /^word\/(?:header|footer)\d*\.xml$/i.test(name)
    || name === 'word/footnotes.xml'
    || name === 'word/endnotes.xml',
  );

  for (const partName of xmlTargets) {
    const xml = parseXmlSafe(decodeUtf8(files[partName]));
    if (!xml) continue;
    const partLabel = partName === 'word/document.xml'
      ? 'Corps du document'
      : partName.includes('header')
        ? `En-tête (${partName.split('/').pop()})`
        : partName.includes('footer')
          ? `Pied de page (${partName.split('/').pop()})`
          : partName.includes('footnote')
            ? 'Notes de bas de page'
            : 'Notes de fin';
    zonesInspected.push(partLabel);

    const paragraphs = [...xml.getElementsByTagNameNS(WORD_NS, 'p')];
    const vanishedSnippets: Array<{ para: number; text: string }> = [];
    const whiteSnippets: Array<{ para: number; text: string }> = [];
    const microSnippets: Array<{ para: number; text: string; pt: number }> = [];
    const visibleParagraphs: string[] = [];

    paragraphs.forEach((p, idx) => {
      const paraNum = idx + 1;
      const pShd = p.getElementsByTagNameNS(WORD_NS, 'pPr')[0]?.getElementsByTagNameNS(WORD_NS, 'shd')[0];
      const paraHasDarkBg = isDarkShadingHex(pShd?.getAttributeNS(WORD_NS, 'fill') ?? pShd?.getAttribute('w:fill'));

      let paraVisible = '';
      for (const run of [...p.getElementsByTagNameNS(WORD_NS, 'r')]) {
        const text = [...run.getElementsByTagNameNS(WORD_NS, 't')].map((n) => n.textContent ?? '').join('');
        if (!text.trim()) continue;
        const rPr = run.getElementsByTagNameNS(WORD_NS, 'rPr')[0];
        const hasVanish = Boolean(
          rPr && (
            isToggleActive(rPr.getElementsByTagNameNS(WORD_NS, 'vanish')[0])
            || isToggleActive(rPr.getElementsByTagNameNS(WORD_NS, 'webHidden')[0])
          ),
        );
        const colorEl = rPr?.getElementsByTagNameNS(WORD_NS, 'color')[0];
        const colorVal = colorEl?.getAttributeNS(WORD_NS, 'val') ?? colorEl?.getAttribute('w:val') ?? '';
        const rShd = rPr?.getElementsByTagNameNS(WORD_NS, 'shd')[0];
        const runHasDarkBg = paraHasDarkBg || isDarkShadingHex(rShd?.getAttributeNS(WORD_NS, 'fill') ?? rShd?.getAttribute('w:fill'));

        const szEl = rPr?.getElementsByTagNameNS(WORD_NS, 'sz')[0];
        const halfPts = Number(szEl?.getAttributeNS(WORD_NS, 'val') ?? szEl?.getAttribute('w:val') ?? '0');

        if (hasVanish) {
          vanishedSnippets.push({ para: paraNum, text: text.trim() });
        } else if (halfPts > 0 && halfPts <= 4) {
          microSnippets.push({ para: paraNum, text: text.trim(), pt: halfPts / 2 });
        } else if (colorVal && isNearWhiteHex(colorVal) && !runHasDarkBg) {
          whiteSnippets.push({ para: paraNum, text: text.trim() });
        } else {
          paraVisible += text;
        }
      }
      if (paraVisible.trim()) visibleParagraphs.push(paraVisible);
    });

    if (vanishedSnippets.length > 0) {
      const joined = vanishedSnippets.map((s) => s.text).join(' ');
      findings.push({
        id: `docx-vanish-${partName}`,
        category: 'hidden-text',
        severity: 'high',
        state: 'confirmed',
        confidence: 'high',
        title: `Texte marqué « masqué » (\`w:vanish\`) dans ${partLabel}`,
        location: { label: `${partLabel} · Paragraphe ${vanishedSnippets[0].para}`, section: partLabel },
        excerpt: joined.slice(0, 240),
        reason: `Attribut XML Word \`w:vanish\` actif sur ${vanishedSnippets.length} segment(s) de texte.`,
        explanation: 'L’attribut « Texte masqué » de Word dissimule le texte à l’écran et à l’impression par défaut, mais le conserve intégralement dans le XML du document.',
      });
      findings.push(...scanPromptInstructions(joined, {
        isHiddenContext: true,
        locationBase: { label: `${partLabel} (texte masqué)`, section: partLabel },
      }));
    }

    if (microSnippets.length > 0) {
      const joined = microSnippets.map((s) => s.text).join(' ');
      const minPt = Math.min(...microSnippets.map((s) => s.pt));
      findings.push({
        id: `docx-micro-${partName}`,
        category: 'micro-text',
        severity: 'high',
        state: 'confirmed',
        confidence: 'high',
        title: `Texte microscopique (${minPt} pt) dans ${partLabel}`,
        location: { label: `${partLabel} · Paragraphe ${microSnippets[0].para}`, section: partLabel },
        excerpt: joined.slice(0, 240),
        reason: `Taille de police Word inférieure ou égale à 2 pt (minimum : ${minPt} pt).`,
        explanation: 'Une police de 0,5 à 2 pt est illisible à l’œil nu mais lue normalement lors d’une extraction de texte.',
      });
      findings.push(...scanPromptInstructions(joined, {
        isHiddenContext: true,
        locationBase: { label: `${partLabel} (micro-texte)`, section: partLabel },
      }));
    }

    if (whiteSnippets.length > 0) {
      const joined = whiteSnippets.map((s) => s.text).join(' ');
      findings.push({
        id: `docx-white-${partName}`,
        category: 'color-contrast',
        severity: 'high',
        state: 'suspicious',
        confidence: 'medium',
        title: `Texte blanc sans trame de fond sombre dans ${partLabel}`,
        location: { label: `${partLabel} · Paragraphe ${whiteSnippets[0].para}`, section: partLabel },
        excerpt: joined.slice(0, 240),
        reason: 'Couleur de police blanche ou quasi blanche sans ombrage de paragraphe ou de segment sombre (`w:shd`).',
        explanation: 'Si ce texte n’est pas posé sur une image ou une forme de fond foncée, il est invisible pour un lecteur humain.',
      });
      findings.push(...scanPromptInstructions(joined, {
        isHiddenContext: true,
        locationBase: { label: `${partLabel} (texte blanc)`, section: partLabel },
      }));
    }

    const fullVisible = visibleParagraphs.join('\n');
    if (fullVisible) {
      const uni = scanUnicodeFindings(fullVisible, { labelPrefix: partLabel, section: partLabel }, 500_000);
      findings.push(...uni.findings);
      findings.push(...scanPromptInstructions(fullVisible, {
        isHiddenContext: partName !== 'word/document.xml',
        locationBase: { label: partLabel, section: partLabel },
      }));
    }
  }

  // Commentaires Word
  if (files['word/comments.xml']) {
    const cXml = parseXmlSafe(decodeUtf8(files['word/comments.xml']));
    if (cXml) {
      zonesInspected.push('Commentaires Word (`word/comments.xml`)');
      const comments = [...cXml.getElementsByTagNameNS(WORD_NS, 'comment')];
      for (const comment of comments.slice(0, 25)) {
        const author = comment.getAttributeNS(WORD_NS, 'author') ?? comment.getAttribute('w:author') ?? '';
        const text = [...comment.getElementsByTagNameNS(WORD_NS, 't')].map((t) => t.textContent ?? '').join('').trim();
        if (!text) continue;
        findings.push({
          id: `docx-comment-${findings.length}`,
          category: 'comment-annotation',
          severity: 'info',
          state: 'confirmed',
          confidence: 'high',
          title: `Commentaire de révision Word${author ? ` (${author})` : ''}`,
          location: { label: 'Commentaires du document', section: 'Commentaires' },
          excerpt: text.slice(0, 220),
          reason: 'Commentaire stocké dans `word/comments.xml` (non affiché dans l’aperçu simplifié).',
          explanation: 'Les commentaires de relecture font partie du travail collaboratif normal, mais sont parfois oubliés avant diffusion.',
        });
        findings.push(...scanPromptInstructions(text, {
          isHiddenContext: true,
          locationBase: { label: 'Commentaire Word', section: 'Commentaires' },
        }));
      }
    }
  }

  inspectOpenXmlDocProps(files, findings, zonesInspected);
}

function inspectPptx(
  files: Unzipped,
  findings: SecurityFinding[],
  methodsExecuted: string[],
  zonesInspected: string[],
): void {
  methodsExecuted.push(
    'Inspection des diapositives (`show="0"`, coordonnées hors cadre `a:off`, tailles `sz` et couleurs `a:srgbClr`)',
    'Lecture des notes de présentateur (`ppt/notesSlides/*.xml`) et commentaires',
  );

  let slideWidth = 9_144_000;
  let slideHeight = 6_858_000;
  if (files['ppt/presentation.xml']) {
    const presXml = parseXmlSafe(decodeUtf8(files['ppt/presentation.xml']));
    const sldSz = presXml?.getElementsByTagNameNS(PRES_NS, 'sldSz')[0];
    if (sldSz) {
      slideWidth = Number(sldSz.getAttribute('cx')) || slideWidth;
      slideHeight = Number(sldSz.getAttribute('cy')) || slideHeight;
    }
  }

  const slideNames = Object.keys(files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => Number(a.match(/\d+/)?.[0] ?? 0) - Number(b.match(/\d+/)?.[0] ?? 0));

  zonesInspected.push(`${slideNames.length} diapositive(s)`);

  for (const slidePath of slideNames) {
    const slideNum = Number(slidePath.match(/slide(\d+)\.xml/i)?.[1] ?? 1);
    const xml = parseXmlSafe(decodeUtf8(files[slidePath]));
    if (!xml) continue;

    const root = xml.documentElement;
    if (root.getAttribute('show') === '0' || root.getAttribute('show') === 'false') {
      const hiddenText = [...xml.getElementsByTagNameNS(DRAWING_NS, 't')].map((n) => n.textContent ?? '').join(' ').trim();
      findings.push({
        id: `pptx-hidden-slide-${slideNum}`,
        category: 'speaker-notes',
        severity: 'medium',
        state: 'confirmed',
        confidence: 'high',
        title: `Diapositive ${slideNum} marquée comme masquée`,
        location: { label: `Diapositive ${slideNum}`, page: slideNum },
        excerpt: hiddenText.slice(0, 220) || '(diapositive masquée sans texte)',
        reason: 'L’attribut `show="0"` masque cette diapositive lors d’une projection.',
        explanation: 'Les présentateurs masquent fréquemment des diapositives de réserve, mais leur contenu demeure dans le fichier `.pptx`.',
      });
    }

    // Formes hors diapositive
    for (const sp of [...xml.getElementsByTagNameNS(PRES_NS, 'sp')]) {
      const off = sp.getElementsByTagNameNS(DRAWING_NS, 'off')[0];
      const x = Number(off?.getAttribute('x') ?? '0');
      const y = Number(off?.getAttribute('y') ?? '0');
      const spText = [...sp.getElementsByTagNameNS(DRAWING_NS, 't')].map((n) => n.textContent ?? '').join(' ').trim();
      if (!spText) continue;
      if (x < -200_000 || y < -200_000 || x > slideWidth + 200_000 || y > slideHeight + 200_000) {
        findings.push({
          id: `pptx-offslide-${slideNum}-${findings.length}`,
          category: 'off-page',
          severity: 'medium',
          state: 'confirmed',
          confidence: 'high',
          title: `Zone de texte placée hors du canevas (diapositive ${slideNum})`,
          location: { label: `Diapositive ${slideNum}`, page: slideNum },
          excerpt: spText.slice(0, 220),
          reason: 'Coordonnées DrawingML situées en dehors des dimensions de la diapositive.',
          explanation: 'Une zone de texte glissée hors du cadre de la diapositive n’apparaît pas en projection mais reste présente dans le fichier.',
        });
        findings.push(...scanPromptInstructions(spText, {
          isHiddenContext: true,
          locationBase: { label: `Diapositive ${slideNum} (hors cadre)`, page: slideNum },
        }));
      }
    }

    // Micro-texte en centi-points (sz < 300 => < 3 pt)
    const microRuns: string[] = [];
    for (const r of [...xml.getElementsByTagNameNS(DRAWING_NS, 'r')]) {
      const rPr = r.getElementsByTagNameNS(DRAWING_NS, 'rPr')[0];
      const sz = Number(rPr?.getAttribute('sz') ?? '0');
      const txt = [...r.getElementsByTagNameNS(DRAWING_NS, 't')].map((n) => n.textContent ?? '').join('').trim();
      if (txt && sz > 0 && sz < 250) microRuns.push(txt);
    }
    if (microRuns.length > 0) {
      const joined = microRuns.join(' ');
      findings.push({
        id: `pptx-micro-${slideNum}`,
        category: 'micro-text',
        severity: 'high',
        state: 'confirmed',
        confidence: 'high',
        title: `Texte microscopique (< 2,5 pt) sur la diapositive ${slideNum}`,
        location: { label: `Diapositive ${slideNum}`, page: slideNum },
        excerpt: joined.slice(0, 220),
        reason: 'Taille de police DrawingML inférieure à 250 centi-points (2,5 pt).',
        explanation: 'Un texte de cette taille est indiscernable sur une diapositive mais intégralement extrait par les outils automatisés.',
      });
      findings.push(...scanPromptInstructions(joined, {
        isHiddenContext: true,
        locationBase: { label: `Diapositive ${slideNum} (micro-texte)`, page: slideNum },
      }));
    }

    const allSlideText = [...xml.getElementsByTagNameNS(DRAWING_NS, 't')].map((n) => n.textContent ?? '').join(' ');
    if (allSlideText.trim()) {
      findings.push(...scanUnicodeFindings(allSlideText, { page: slideNum, labelPrefix: `Diapositive ${slideNum}` }, 200_000).findings);
      findings.push(...scanPromptInstructions(allSlideText, {
        isHiddenContext: false,
        locationBase: { label: `Diapositive ${slideNum}`, page: slideNum },
      }));
    }
  }

  // Notes de présentateur
  const noteFiles = Object.keys(files).filter((name) => /^ppt\/notesSlides\/notesSlide\d+\.xml$/i.test(name));
  if (noteFiles.length > 0) {
    zonesInspected.push(`${noteFiles.length} page(s) de notes de présentateur`);
    for (const notePath of noteFiles) {
      const noteNum = Number(notePath.match(/notesSlide(\d+)\.xml/i)?.[1] ?? 1);
      const xml = parseXmlSafe(decodeUtf8(files[notePath]));
      if (!xml) continue;
      const text = [...xml.getElementsByTagNameNS(DRAWING_NS, 't')]
        .map((n) => n.textContent ?? '')
        .filter((t) => !/^\d+$/.test(t.trim()))
        .join(' ')
        .trim();
      if (!text) continue;
      findings.push({
        id: `pptx-notes-${noteNum}`,
        category: 'speaker-notes',
        severity: 'info',
        state: 'confirmed',
        confidence: 'high',
        title: `Notes de présentateur présentes (diapositive ${noteNum})`,
        location: { label: `Notes · Diapositive ${noteNum}`, page: noteNum, section: 'Notes' },
        excerpt: text.slice(0, 220),
        reason: 'Des notes d’orateur sont enregistrées dans `ppt/notesSlides/`.',
        explanation: 'Les notes de présentation sont normales pour préparer un exposé, mais ne sont pas affichées dans l’aperçu diaporama simplifié : pensez à les vérifier avant de partager un fichier.',
      });
      findings.push(...scanPromptInstructions(text, {
        isHiddenContext: true,
        locationBase: { label: `Notes de la diapositive ${noteNum}`, page: noteNum },
      }));
    }
  }

  inspectOpenXmlDocProps(files, findings, zonesInspected);
}

function inspectOdf(
  files: Unzipped,
  ext: string,
  findings: SecurityFinding[],
  methodsExecuted: string[],
  zonesInspected: string[],
): void {
  methodsExecuted.push('Inspection des styles OpenDocument (`text:display="none"`, `fo:font-size`, `fo:color`), annotations et `meta.xml`');
  const hiddenStyles = new Set<string>();
  const microStyles = new Set<string>();
  const whiteStyles = new Set<string>();

  for (const stylePart of ['styles.xml', 'content.xml']) {
    if (!files[stylePart]) continue;
    const xml = parseXmlSafe(decodeUtf8(files[stylePart]));
    if (!xml) continue;
    for (const styleEl of [...xml.getElementsByTagNameNS(ODF_STYLE_NS, 'style')]) {
      const name = styleEl.getAttributeNS(ODF_STYLE_NS, 'name') ?? styleEl.getAttribute('style:name') ?? '';
      const tp = styleEl.getElementsByTagNameNS(ODF_STYLE_NS, 'text-properties')[0];
      if (!name || !tp) continue;
      const display = tp.getAttributeNS(ODF_TEXT_NS, 'display') ?? tp.getAttribute('text:display');
      if (display === 'none') hiddenStyles.add(name);
      const fs = tp.getAttributeNS(ODF_FO_NS, 'font-size') ?? tp.getAttribute('fo:font-size') ?? '';
      const ptMatch = /^(\d+(?:\.\d+)?)pt$/i.exec(fs.trim());
      if (ptMatch && Number(ptMatch[1]) > 0 && Number(ptMatch[1]) < 2.5) microStyles.add(name);
      const color = tp.getAttributeNS(ODF_FO_NS, 'color') ?? tp.getAttribute('fo:color') ?? '';
      if (color && isNearWhiteHex(color)) whiteStyles.add(name);
    }
  }

  if (files['content.xml']) {
    zonesInspected.push(`Contenu principal OpenDocument (${ext.toUpperCase()})`);
    const xml = parseXmlSafe(decodeUtf8(files['content.xml']));
    if (xml) {
      for (const el of [...xml.getElementsByTagName('*')]) {
        const styleName = el.getAttributeNS(ODF_TEXT_NS, 'style-name') ?? el.getAttribute('text:style-name') ?? '';
        const text = (el.textContent ?? '').trim();
        if (!styleName || !text) continue;
        if (hiddenStyles.has(styleName)) {
          findings.push({
            id: `odf-hidden-${findings.length}`,
            category: 'hidden-text',
            severity: 'high',
            state: 'confirmed',
            confidence: 'high',
            title: 'Texte OpenDocument avec style `text:display="none"`',
            location: { label: 'Contenu du document', section: 'Corps' },
            excerpt: text.slice(0, 220),
            reason: `Le style « ${styleName} » masque explicitement l’affichage de ce texte.`,
            explanation: 'Ce texte est caché à la lecture mais conservé dans le fichier XML.',
          });
          findings.push(...scanPromptInstructions(text, { isHiddenContext: true, locationBase: { label: 'Texte masqué ODF' } }));
        } else if (microStyles.has(styleName)) {
          findings.push({
            id: `odf-micro-${findings.length}`,
            category: 'micro-text',
            severity: 'high',
            state: 'confirmed',
            confidence: 'high',
            title: 'Texte OpenDocument de taille microscopique (< 2,5 pt)',
            location: { label: 'Contenu du document', section: 'Corps' },
            excerpt: text.slice(0, 220),
            reason: `Le style « ${styleName} » définit une taille de police inférieure à 2,5 pt.`,
            explanation: 'Illisible à l’œil nu mais extractible par tout lecteur automatique.',
          });
        } else if (whiteStyles.has(styleName)) {
          findings.push({
            id: `odf-white-${findings.length}`,
            category: 'color-contrast',
            severity: 'medium',
            state: 'suspicious',
            confidence: 'medium',
            title: 'Texte OpenDocument de couleur blanche',
            location: { label: 'Contenu du document', section: 'Corps' },
            excerpt: text.slice(0, 220),
            reason: `Le style « ${styleName} » applique une couleur de texte blanche.`,
            explanation: 'À vérifier s’il ne repose pas sur un cadre coloré.',
          });
        }
      }

      for (const annot of [...xml.getElementsByTagNameNS(ODF_OFFICE_NS, 'annotation')]) {
        const text = (annot.textContent ?? '').replace(/\s+/gu, ' ').trim();
        if (!text) continue;
        findings.push({
          id: `odf-annot-${findings.length}`,
          category: 'comment-annotation',
          severity: 'info',
          state: 'confirmed',
          confidence: 'high',
          title: 'Annotation / commentaire OpenDocument',
          location: { label: 'Annotations du document', section: 'Commentaires' },
          excerpt: text.slice(0, 220),
          reason: 'Présence d’un bloc `<office:annotation>`.',
          explanation: 'Commentaire de révision intégré au document.',
        });
        findings.push(...scanPromptInstructions(text, { isHiddenContext: true, locationBase: { label: 'Commentaire ODF' } }));
      }

      for (const note of [...xml.getElementsByTagNameNS(ODF_PRES_NS, 'notes')]) {
        const text = (note.textContent ?? '').replace(/\s+/gu, ' ').trim();
        if (!text) continue;
        findings.push({
          id: `odf-notes-${findings.length}`,
          category: 'speaker-notes',
          severity: 'info',
          state: 'confirmed',
          confidence: 'high',
          title: 'Notes de présentation ODP détectées',
          location: { label: 'Notes de diaporama', section: 'Notes' },
          excerpt: text.slice(0, 220),
          reason: 'Présence d’une section `<presentation:notes>`.',
          explanation: 'Notes d’orateur conservées dans la présentation.',
        });
      }

      const fullText = xml.documentElement.textContent ?? '';
      findings.push(...scanUnicodeFindings(fullText, { labelPrefix: 'Contenu ODF' }, 400_000).findings);
      findings.push(...scanPromptInstructions(fullText, { isHiddenContext: false, locationBase: { label: 'Contenu ODF' } }));
    }
  }

  if (files['meta.xml']) {
    zonesInspected.push('Métadonnées `meta.xml`');
    const metaText = decodeUtf8(files['meta.xml']);
    findings.push(...scanPromptInstructions(metaText, { isHiddenContext: true, locationBase: { label: 'Métadonnées ODF (`meta.xml`)' } }));
  }
}

function inspectEpub(
  files: Unzipped,
  findings: SecurityFinding[],
  methodsExecuted: string[],
  zonesInspected: string[],
): void {
  methodsExecuted.push('Inspection des chapitres XHTML EPUB (styles CSS cachés, attributs `hidden`, commentaires HTML et métadonnées OPF)');
  const chapterNames = Object.keys(files).filter((name) => /\.(?:xhtml|html?)$/i.test(name));
  zonesInspected.push(`${chapterNames.length} chapitre(s) XHTML EPUB`);

  chapterNames.forEach((chapterPath, index) => {
    const raw = decodeUtf8(files[chapterPath]);
    const chapterNum = index + 1;

    // Commentaires HTML dans le chapitre
    for (const match of raw.matchAll(/<!--([\s\S]*?)-->/gu)) {
      const comment = match[1].trim();
      if (!comment) continue;
      findings.push(...scanPromptInstructions(comment, {
        isHiddenContext: true,
        locationBase: { label: `Chapitre ${chapterNum} (commentaire HTML)`, page: chapterNum },
      }));
    }

    const doc = new DOMParser().parseFromString(raw, 'text/html');
    for (const el of [...doc.querySelectorAll('[style],[hidden]')]) {
      const style = (el.getAttribute('style') ?? '').toLowerCase();
      const isHidden = el.hasAttribute('hidden')
        || /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?![.\d])|font-size\s*:\s*[01](?:px|pt)?\b/.test(style);
      const text = (el.textContent ?? '').replace(/\s+/gu, ' ').trim();
      if (isHidden && text) {
        findings.push({
          id: `epub-hidden-${chapterNum}-${findings.length}`,
          category: 'hidden-text',
          severity: 'high',
          state: 'confirmed',
          confidence: 'high',
          title: `Élément XHTML masqué dans le chapitre ${chapterNum}`,
          location: { label: `Chapitre ${chapterNum} (${chapterPath.split('/').pop()})`, page: chapterNum },
          excerpt: text.slice(0, 220),
          reason: 'Élément porteur de `hidden`, `display:none`, `visibility:hidden`, `opacity:0` ou `font-size:0`.',
          explanation: 'Ce bloc n’est pas affiché dans la liseuse mais figure dans le code du chapitre.',
        });
        findings.push(...scanPromptInstructions(text, {
          isHiddenContext: true,
          locationBase: { label: `Chapitre ${chapterNum} (élément masqué)`, page: chapterNum },
        }));
      }
    }

    const bodyText = doc.body?.textContent ?? '';
    if (bodyText.trim()) {
      findings.push(...scanUnicodeFindings(bodyText, { page: chapterNum, labelPrefix: `Chapitre ${chapterNum}` }, 250_000).findings);
      findings.push(...scanPromptInstructions(bodyText, {
        isHiddenContext: false,
        locationBase: { label: `Chapitre ${chapterNum}`, page: chapterNum },
      }));
    }
  });
}

function inspectXlsx(
  files: Unzipped,
  findings: SecurityFinding[],
  methodsExecuted: string[],
  zonesInspected: string[],
): void {
  methodsExecuted.push('Inspection des feuilles (`state="hidden"` / `veryHidden`), chaînes partagées et propriétés XLSX');
  if (files['xl/workbook.xml']) {
    zonesInspected.push('Classeur `xl/workbook.xml`');
    const wb = parseXmlSafe(decodeUtf8(files['xl/workbook.xml']));
    if (wb) {
      for (const sheet of [...wb.getElementsByTagNameNS('*', 'sheet')]) {
        const state = sheet.getAttribute('state');
        const name = sheet.getAttribute('name') ?? 'Feuille';
        if (state === 'hidden' || state === 'veryHidden') {
          findings.push({
            id: `xlsx-hidden-sheet-${name}`,
            category: 'hidden-layer',
            severity: state === 'veryHidden' ? 'high' : 'medium',
            state: 'confirmed',
            confidence: 'high',
            title: `Feuille de calcul masquée (« ${name} », état : ${state})`,
            location: { label: `Classeur · Feuille « ${name} »`, section: name },
            excerpt: `Feuille ${name} (${state})`,
            reason: `L’attribut \`state="${state}"\` cache cette feuille dans le tableur.`,
            explanation: 'L’état `veryHidden` ne peut même pas être réaffiché par le menu contextuel ordinaire d’un tableur sans passer par l’inspecteur ou VBA.',
          });
        }
      }
    }
  }
  if (files['xl/sharedStrings.xml']) {
    zonesInspected.push('Chaînes partagées `xl/sharedStrings.xml`');
    const raw = decodeUtf8(files['xl/sharedStrings.xml']);
    const xml = parseXmlSafe(raw);
    const text = xml?.documentElement.textContent ?? '';
    findings.push(...scanUnicodeFindings(text, { labelPrefix: 'Cellules XLSX' }, 300_000).findings);
    findings.push(...scanPromptInstructions(text, { isHiddenContext: false, locationBase: { label: 'Cellules XLSX' } }));
  }
  inspectOpenXmlDocProps(files, findings, zonesInspected);
}

function inspectOpenXmlDocProps(files: Unzipped, findings: SecurityFinding[], zonesInspected: string[]): void {
  for (const propFile of ['docProps/core.xml', 'docProps/custom.xml']) {
    if (!files[propFile]) continue;
    zonesInspected.push(`Propriétés \`${propFile}\``);
    const xml = parseXmlSafe(decodeUtf8(files[propFile]));
    const text = xml?.documentElement.textContent ?? '';
    if (!text.trim()) continue;
    findings.push(...scanPromptInstructions(text, {
      isHiddenContext: true,
      locationBase: { label: `Métadonnées (${propFile})`, section: 'Métadonnées' },
    }));
    findings.push(...scanUnicodeFindings(text, { labelPrefix: propFile, section: 'Métadonnées' }, 100_000).findings);
  }
}

function analyzeRtfSecurity(bytes: Uint8Array): OfficeScanOutput {
  const raw = decodeText(bytes);
  const findings: SecurityFinding[] = [];
  // Groupes RTF contenant le mot de contrôle \v (texte caché en RTF)
  const hiddenMatches = [...raw.matchAll(/\{\\[^{}]*\\v\b\s*([^{}]+)\}/gu)];
  if (hiddenMatches.length > 0) {
    const joined = hiddenMatches.map((m) => m[1].replace(/\\[a-z]+\d*\s?/gi, '').trim()).filter(Boolean).join(' ');
    if (joined) {
      findings.push({
        id: 'rtf-hidden-v',
        category: 'hidden-text',
        severity: 'high',
        state: 'confirmed',
        confidence: 'high',
        title: 'Texte caché RTF (mot de contrôle `\\v`)',
        location: { label: 'Flux RTF', section: 'Corps RTF' },
        excerpt: joined.slice(0, 220),
        reason: 'Présence d’un groupe RTF marqué par `\\v` (caractères masqués).',
        explanation: 'Le mot de contrôle `\\v` en RTF correspond au texte masqué de Word.',
      });
      findings.push(...scanPromptInstructions(joined, { isHiddenContext: true, locationBase: { label: 'Texte masqué RTF' } }));
    }
  }

  findings.push(...scanUnicodeFindings(raw, { labelPrefix: 'Document RTF' }, 300_000).findings);
  findings.push(...scanPromptInstructions(raw, { isHiddenContext: false, locationBase: { label: 'Document RTF' } }));

  return {
    coverage: 'structural',
    coverageSummary: 'Inspection structurelle RTF : détection des groupes masqués (`\\v`), caractères Unicode invisibles et instructions suspectes.',
    methodsExecuted: ['Analyse des mots de contrôle RTF (`\\v`) et du texte décodé'],
    zonesInspected: ['Flux source RTF'],
    knownLimits: ['Les objets binaires hexadécimaux incorporés dans un RTF ne sont pas décodés.'],
    findings,
  };
}

function isToggleActive(el: Element | undefined): boolean {
  if (!el) return false;
  const val = (el.getAttributeNS(WORD_NS, 'val') ?? el.getAttribute('w:val') ?? 'true').toLowerCase();
  return val !== '0' && val !== 'false' && val !== 'off';
}
