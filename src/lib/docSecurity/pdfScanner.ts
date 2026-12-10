import { loadPdfjs, openPdf, PdfPasswordRequiredError } from '../pdf/pdfEngine';
import { scanPromptInstructions } from './promptScanner';
import type { AnalyzeSecurityOptions, SecurityCoverageLevel, SecurityFinding } from './types';
import { scanUnicodeFindings } from './unicodeScanner';

export interface PdfScanOutput {
  coverage: SecurityCoverageLevel;
  coverageSummary: string;
  methodsExecuted: string[];
  zonesInspected: string[];
  knownLimits: string[];
  findings: SecurityFinding[];
}

interface GraphicsState {
  fillRgb: [number, number, number];
  fillAlpha: number;
  textRenderingMode: number;
  fontSize: number;
  ctm: [number, number, number, number, number, number];
}

function defaultGraphicsState(): GraphicsState {
  return {
    fillRgb: [0, 0, 0],
    fillAlpha: 1,
    textRenderingMode: 0,
    fontSize: 12,
    ctm: [1, 0, 0, 1, 0, 0],
  };
}

function cloneState(state: GraphicsState): GraphicsState {
  return {
    fillRgb: [...state.fillRgb] as [number, number, number],
    fillAlpha: state.fillAlpha,
    textRenderingMode: state.textRenderingMode,
    fontSize: state.fontSize,
    ctm: [...state.ctm] as [number, number, number, number, number, number],
  };
}

function multiplyMatrix(
  m1: [number, number, number, number, number, number],
  m2: [number, number, number, number, number, number],
): [number, number, number, number, number, number] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function decodeShowTextArg(arg: unknown): string {
  if (!Array.isArray(arg)) return '';
  let text = '';
  for (const glyph of arg) {
    if (typeof glyph === 'string') {
      text += glyph;
    } else if (typeof glyph === 'number') {
      if (glyph < -180) text += ' ';
    } else if (glyph && typeof glyph === 'object' && 'unicode' in glyph) {
      const u = (glyph as { unicode?: unknown }).unicode;
      if (typeof u === 'string') text += u;
    }
  }
  return text;
}

function normalizeRgbArg(args: unknown): [number, number, number] | null {
  if (!args) return null;
  if (typeof args === 'string' && /^#[0-9a-f]{6}$/i.test(args)) {
    return [
      parseInt(args.slice(1, 3), 16),
      parseInt(args.slice(3, 5), 16),
      parseInt(args.slice(5, 7), 16),
    ];
  }
  const arr = Array.isArray(args)
    ? args
    : ArrayBuffer.isView(args)
      ? Array.from(args as unknown as ArrayLike<number>)
      : typeof args === 'object' && '0' in (args as Record<string, unknown>)
        ? [
            Number((args as Record<string, unknown>)[0]),
            Number((args as Record<string, unknown>)[1]),
            Number((args as Record<string, unknown>)[2]),
          ]
        : null;
  if (!arr || arr.length < 3) return null;
  const [r, g, b] = [Number(arr[0]), Number(arr[1]), Number(arr[2])];
  if (![r, g, b].every(Number.isFinite)) return null;
  if (r <= 1 && g <= 1 && b <= 1 && (r > 0 || g > 0 || b > 0) && !Number.isInteger(r)) {
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }
  return [r, g, b];
}

function isNearWhite(rgb: [number, number, number]): boolean {
  return rgb[0] >= 246 && rgb[1] >= 246 && rgb[2] >= 246;
}

function isDarkColor(rgb: [number, number, number]): boolean {
  const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  return luminance < 160;
}

export async function analyzePdfSecurity(
  bytes: Uint8Array,
  options: AnalyzeSecurityOptions = {},
): Promise<PdfScanOutput> {
  const level = options.level ?? 'fast';
  const maxPages = level === 'deep' ? 500 : 120;
  const findings: SecurityFinding[] = [];
  const methodsExecuted: string[] = [];
  const zonesInspected: string[] = [];
  const knownLimits: string[] = [];

  let pdf;
  try {
    pdf = await openPdf(bytes, { signal: options.signal });
  } catch (error) {
    if (error instanceof PdfPasswordRequiredError) {
      return {
        coverage: 'unsupported',
        coverageSummary: 'Analyse impossible sans déverrouillage : ce PDF est chiffré par mot de passe.',
        methodsExecuted: ['Contrôle d’en-tête et de chiffrement PDF'],
        zonesInspected: [],
        knownLimits: ['Le contenu chiffré d’un PDF protégé par mot de passe ne peut pas être inspecté sans le déverrouiller.'],
        findings: [],
      };
    }
    throw error;
  }

  try {
    const pdfjs = await loadPdfjs();
    const { OPS } = pdfjs;
    const totalPages = pdf.numPages;
    const inspectedPages = Math.min(totalPages, maxPages);

    methodsExecuted.push(
      'Inspection des flux d’opérateurs graphiques PDF (couleur, opacité ca, mode de rendu Tr, taille et matrice de texte)',
      'Extraction des coordonnées de texte et comparaison avec la boîte de page (MediaBox / View)',
      'Lecture des annotations, commentaires et champs AcroForm',
      'Inspection des calques optionnels (OCG) et des métadonnées Info / XMP',
      'Recherche de caractères Unicode invisibles, contrôles bidirectionnels et instructions ciblant une IA',
    );

    // 1. Métadonnées PDF
    try {
      const meta = await pdf.getMetadata();
      zonesInspected.push('Dictionnaire Info et métadonnées XMP du PDF');
      const infoObj = (meta?.info ?? {}) as Record<string, unknown>;
      for (const [key, rawValue] of Object.entries(infoObj)) {
        if (typeof rawValue !== 'string' || !rawValue.trim()) continue;
        const val = rawValue.trim();
        if (key === 'Custom' && typeof rawValue === 'object') continue;

        const promptHits = scanPromptInstructions(val, {
          isHiddenContext: true,
          locationBase: { label: `Métadonnée PDF « ${key} »`, section: 'Métadonnées' },
        });
        findings.push(...promptHits);

        const unicodeHits = scanUnicodeFindings(val, { labelPrefix: `Métadonnée ${key}`, section: 'Métadonnées' }, 50_000);
        findings.push(...unicodeHits.findings);

        if (val.length > 350 && !promptHits.length) {
          findings.push({
            id: `pdf-meta-long-${key}`,
            category: 'metadata',
            severity: 'low',
            state: 'unusual',
            confidence: 'high',
            title: `Métadonnée PDF « ${key} » inhabituellement longue (${val.length} caractères)`,
            location: { label: `Métadonnée « ${key} »`, section: 'Métadonnées' },
            excerpt: val.slice(0, 220),
            reason: `Le champ de propriété « ${key} » contient un texte long non visible dans les pages.`,
            explanation: 'Certains outils d’archivage stockent des résumés détaillés dans les propriétés du fichier, mais cette zone peut aussi contenir du texte invisible à la lecture normale.',
          });
        }
      }
      if (infoObj.Custom && typeof infoObj.Custom === 'object') {
        for (const [customKey, customVal] of Object.entries(infoObj.Custom as Record<string, unknown>)) {
          if (typeof customVal !== 'string' || !customVal.trim()) continue;
          findings.push(...scanPromptInstructions(customVal, {
            isHiddenContext: true,
            locationBase: { label: `Propriété PDF personnalisée « ${customKey} »`, section: 'Métadonnées' },
          }));
        }
      }
    } catch {
      knownLimits.push('Les métadonnées XMP/Info n’ont pas pu être lues intégralement.');
    }

    // 2. Calques optionnels (OCG)
    try {
      const ocConfig = await pdf.getOptionalContentConfig();
      if (ocConfig) {
        zonesInspected.push('Calques optionnels (Optional Content Groups)');
        const groups = typeof ocConfig.getGroups === 'function' ? ocConfig.getGroups() : null;
        if (groups && typeof groups === 'object') {
          const hiddenLayers: string[] = [];
          for (const [id, group] of Object.entries(groups as Record<string, { name?: string }>)) {
            const visible = typeof ocConfig.isVisible === 'function' ? ocConfig.isVisible(group) : true;
            if (!visible) hiddenLayers.push(group?.name || id);
          }
          if (hiddenLayers.length > 0) {
            findings.push({
              id: 'pdf-hidden-ocg',
              category: 'hidden-layer',
              severity: 'medium',
              state: 'confirmed',
              confidence: 'high',
              title: `${hiddenLayers.length} calque(s) PDF masqué(s) par défaut`,
              location: { label: 'Structure du document (calques OCG)', section: 'Calques' },
              excerpt: hiddenLayers.slice(0, 8).join(', '),
              reason: `Le document déclare des calques désactivés à l’affichage : ${hiddenLayers.slice(0, 5).join(', ')}.`,
              explanation: 'Les plans techniques ou documents multilingues utilisent parfois des calques optionnels, mais leur texte reste extractible même lorsqu’ils sont masqués à l’écran.',
            });
          }
        }
      }
    } catch {
      // Optional content groups absent or unsupported on this PDF.
    }

    // 3. Inspection page par page
    zonesInspected.push(`Pages 1 à ${inspectedPages} sur ${totalPages}`);
    if (totalPages > inspectedPages) {
      knownLimits.push(`En mode ${level === 'fast' ? 'rapide' : 'approfondi'}, l’inspection s’est limitée aux ${inspectedPages} premières pages sur ${totalPages}. Lancez une analyse approfondie pour inspecter davantage de pages.`);
    }

    for (let pageNum = 1; pageNum <= inspectedPages; pageNum += 1) {
      if (options.signal?.aborted) throw new DOMException('Analyse annulée.', 'AbortError');
      options.onProgress?.(pageNum / inspectedPages, `Page ${pageNum}/${inspectedPages}`);

      const page = await pdf.getPage(pageNum);
      try {
        const view = page.view; // [xMin, yMin, xMax, yMax]
        const [xMin, yMin, xMax, yMax] = view.length >= 4 ? view : [0, 0, 595, 842];

        const [textContent, opList, annotations] = await Promise.all([
          page.getTextContent(),
          page.getOperatorList(),
          page.getAnnotations(),
        ]);

        // 3a. Parcours de la machine à états graphiques PDF
        const stack: GraphicsState[] = [];
        let state = defaultGraphicsState();
        let textMatrix: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0];
        let hasDarkFilledShapes = false;

        const whiteTexts: string[] = [];
        const transparentTexts: string[] = [];
        const invisibleModeTexts: string[] = [];
        const visibleOpTexts: string[] = [];
        const microTexts: Array<{ text: string; size: number }> = [];
        const offPageTexts: string[] = [];

        for (let i = 0; i < opList.fnArray.length; i += 1) {
          const fn = opList.fnArray[i];
          const args = opList.argsArray[i];

          if (fn === OPS.save) {
            stack.push(cloneState(state));
          } else if (fn === OPS.restore) {
            state = stack.pop() ?? defaultGraphicsState();
          } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
            state.ctm = multiplyMatrix(state.ctm, [
              Number(args[0]), Number(args[1]), Number(args[2]),
              Number(args[3]), Number(args[4]), Number(args[5]),
            ]);
          } else if (fn === OPS.setFillRGBColor) {
            const rgb = normalizeRgbArg(args?.[0] ?? args);
            if (rgb) state.fillRgb = rgb;
          } else if (fn === OPS.setFillGray && Array.isArray(args)) {
            const g = Math.round(Math.max(0, Math.min(1, Number(args[0]))) * 255);
            if (Number.isFinite(g)) state.fillRgb = [g, g, g];
          } else if (fn === OPS.setFillCMYKColor && Array.isArray(args) && args.length >= 4) {
            const [c, m, y, k] = args.map(Number);
            if ([c, m, y, k].every(Number.isFinite)) {
              state.fillRgb = [
                Math.round(255 * (1 - Math.min(1, c)) * (1 - Math.min(1, k))),
                Math.round(255 * (1 - Math.min(1, m)) * (1 - Math.min(1, k))),
                Math.round(255 * (1 - Math.min(1, y)) * (1 - Math.min(1, k))),
              ];
            }
          } else if (fn === OPS.setGState && Array.isArray(args) && Array.isArray(args[0])) {
            for (const pair of args[0] as Array<[string, unknown]>) {
              if (Array.isArray(pair) && pair[0] === 'ca' && typeof pair[1] === 'number') {
                state.fillAlpha = pair[1];
              }
            }
          } else if (fn === OPS.setTextRenderingMode && Array.isArray(args)) {
            state.textRenderingMode = Number(args[0]) || 0;
          } else if (fn === OPS.setFont && Array.isArray(args) && args.length >= 2) {
            const sz = Math.abs(Number(args[1]));
            if (Number.isFinite(sz) && sz > 0) state.fontSize = sz;
          } else if (fn === OPS.beginText) {
            textMatrix = [1, 0, 0, 1, 0, 0];
          } else if (fn === OPS.setTextMatrix && Array.isArray(args) && args.length >= 6) {
            textMatrix = [
              Number(args[0]), Number(args[1]), Number(args[2]),
              Number(args[3]), Number(args[4]), Number(args[5]),
            ];
          } else if ((fn === OPS.moveText || fn === OPS.setLeadingMoveText) && Array.isArray(args) && args.length >= 2) {
            textMatrix = multiplyMatrix(textMatrix, [1, 0, 0, 1, Number(args[0]), Number(args[1])]);
          } else if (fn === OPS.fill || fn === OPS.eoFill || fn === OPS.fillStroke) {
            if (isDarkColor(state.fillRgb) && state.fillAlpha > 0.25) {
              hasDarkFilledShapes = true;
            }
          } else if (
            fn === OPS.showText
            || fn === OPS.showSpacedText
            || fn === OPS.nextLineShowText
            || fn === OPS.nextLineSetSpacingShowText
          ) {
            const glyphArg = fn === OPS.nextLineSetSpacingShowText ? args?.[2] : args?.[0];
            const chunk = decodeShowTextArg(glyphArg).trim();
            if (!chunk) continue;

            const combined = multiplyMatrix(state.ctm, textMatrix);
            const scaleFactor = Math.hypot(combined[0], combined[1]) || Math.hypot(combined[2], combined[3]) || 1;
            const effectiveFontSize = state.fontSize * scaleFactor;
            const posX = combined[4];
            const posY = combined[5];

            const isOutsidePage = posX < xMin - 14 || posX > xMax + 14 || posY < yMin - 14 || posY > yMax + 14;
            if (isOutsidePage) {
              offPageTexts.push(chunk);
              continue;
            }
            if (state.textRenderingMode === 3 || state.textRenderingMode === 7) {
              invisibleModeTexts.push(chunk);
              continue;
            }
            if (state.fillAlpha <= 0.08) {
              transparentTexts.push(chunk);
              continue;
            }
            if (effectiveFontSize > 0 && effectiveFontSize < 2.5) {
              microTexts.push({ text: chunk, size: Math.round(effectiveFontSize * 100) / 100 });
              continue;
            }
            if (isNearWhite(state.fillRgb)) {
              whiteTexts.push(chunk);
              continue;
            }
            visibleOpTexts.push(chunk);
          }
        }

        // Vérification complémentaire via getTextContent() (polices composites / Type3)
        const allPageStrings: string[] = [];
        for (const rawItem of textContent.items) {
          if (!('str' in rawItem) || !rawItem.str.trim()) continue;
          const item = rawItem as { str: string; transform: number[]; width: number; height: number };
          allPageStrings.push(item.str);
          const x = item.transform[4];
          const y = item.transform[5];
          const fs = Math.hypot(item.transform[0], item.transform[1]) || Math.abs(item.transform[3]) || item.height || 10;
          if ((x < xMin - 14 || x > xMax + 14 || y < yMin - 14 || y > yMax + 14) && offPageTexts.length === 0) {
            offPageTexts.push(item.str.trim());
          } else if (fs > 0 && fs < 2.5 && microTexts.length === 0) {
            microTexts.push({ text: item.str.trim(), size: Math.round(fs * 100) / 100 });
          }
        }

        // Classification honnête des trouvailles de la page
        if (invisibleModeTexts.length > 0) {
          const joined = invisibleModeTexts.join(' ').replace(/\s+/gu, ' ').trim();
          const likelyOcrLayer = visibleOpTexts.length === 0 && joined.length > 40;
          findings.push({
            id: `pdf-tr3-p${pageNum}`,
            category: 'hidden-text',
            severity: likelyOcrLayer ? 'info' : 'high',
            state: likelyOcrLayer ? 'confirmed' : 'suspicious',
            confidence: 'high',
            title: likelyOcrLayer
              ? 'Couche de texte invisible (probable couche OCR de page numérisée)'
              : 'Texte en mode de rendu PDF invisible (Tr = 3)',
            location: { label: `Page ${pageNum}`, page: pageNum },
            excerpt: joined.slice(0, 240),
            reason: likelyOcrLayer
              ? 'Aucun texte peint n’est présent sur cette page, mais une couche de texte invisible couvre le document.'
              : 'Des chaînes de caractères utilisent le mode PDF « invisible » à côté d’un texte visible normal.',
            explanation: likelyOcrLayer
              ? 'Les scanners et outils d’OCR ajoutent légitimement une couche invisible pour permettre la recherche et la sélection. Vérifiez néanmoins que l’extrait correspond bien à l’image visible.'
              : 'Du texte invisible mêlé à une page déjà textuelle n’est pas affiché au lecteur humain, mais est intégralement extrait par le copier-coller, les moteurs d’indexation et les IA.',
          });
          findings.push(...scanPromptInstructions(joined, {
            isHiddenContext: !likelyOcrLayer,
            locationBase: { label: `Page ${pageNum} (texte invisible)`, page: pageNum },
          }));
        }

        if (transparentTexts.length > 0) {
          const joined = transparentTexts.join(' ').replace(/\s+/gu, ' ').trim();
          findings.push({
            id: `pdf-alpha-p${pageNum}`,
            category: 'color-contrast',
            severity: 'high',
            state: 'suspicious',
            confidence: 'high',
            title: 'Texte quasiment transparent (opacité ≤ 8 %)',
            location: { label: `Page ${pageNum}`, page: pageNum },
            excerpt: joined.slice(0, 240),
            reason: 'Un groupe graphique applique une opacité quasi nulle (`ca ≤ 0,08`) à ce texte.',
            explanation: 'Un texte presque totalement transparent est imperceptible à l’écran ou à l’impression, tout en restant lisible par extraction automatique.',
          });
          findings.push(...scanPromptInstructions(joined, {
            isHiddenContext: true,
            locationBase: { label: `Page ${pageNum} (texte transparent)`, page: pageNum },
          }));
        }

        if (whiteTexts.length > 0) {
          const joined = whiteTexts.join(' ').replace(/\s+/gu, ' ').trim();
          findings.push({
            id: `pdf-white-p${pageNum}`,
            category: 'color-contrast',
            severity: hasDarkFilledShapes ? 'low' : 'high',
            state: hasDarkFilledShapes ? 'unusual' : 'suspicious',
            confidence: hasDarkFilledShapes ? 'medium' : 'high',
            title: hasDarkFilledShapes
              ? 'Texte blanc détecté (formes sombres présentes sur la page)'
              : 'Texte blanc ou quasi blanc sur fond non coloré',
            location: { label: `Page ${pageNum}`, page: pageNum },
            excerpt: joined.slice(0, 240),
            reason: hasDarkFilledShapes
              ? 'Du texte de couleur blanche (RVB ≥ 246) est dessiné sur une page comportant aussi des aplats sombres.'
              : 'Du texte blanc ou quasi blanc (RVB ≥ 246) est dessiné sans aplat sombre détecté sur cette page.',
            explanation: hasDarkFilledShapes
              ? 'Les bandeaux ou encadrés foncés utilisent légitimement une police blanche. Vérifiez simplement que cet extrait correspond bien au bandeau visible.'
              : 'Écrire en blanc sur fond blanc est l’une des méthodes les plus courantes pour dissimuler des mots-clés ou des instructions aux lecteurs humains.',
          });
          findings.push(...scanPromptInstructions(joined, {
            isHiddenContext: !hasDarkFilledShapes,
            locationBase: { label: `Page ${pageNum} (texte blanc)`, page: pageNum },
          }));
        }

        if (microTexts.length > 0) {
          const joined = microTexts.map((m) => m.text).join(' ').replace(/\s+/gu, ' ').trim();
          const minSz = Math.min(...microTexts.map((m) => m.size));
          findings.push({
            id: `pdf-micro-p${pageNum}`,
            category: 'micro-text',
            severity: 'high',
            state: 'confirmed',
            confidence: 'high',
            title: `Texte de taille microscopique (${minSz} pt)`,
            location: { label: `Page ${pageNum}`, page: pageNum },
            excerpt: joined.slice(0, 240),
            reason: `Texte composé avec une taille effective inférieure à 2,5 pt (minimum relevé : ${minSz} pt).`,
            explanation: 'En dessous de 2,5 points, un texte ressemble au mieux à une poussière ou un filet à taille réelle, mais reste parfaitement lisible lors d’une extraction logicielle.',
          });
          findings.push(...scanPromptInstructions(joined, {
            isHiddenContext: true,
            locationBase: { label: `Page ${pageNum} (micro-texte)`, page: pageNum },
          }));
        }

        if (offPageTexts.length > 0) {
          const joined = offPageTexts.join(' ').replace(/\s+/gu, ' ').trim();
          findings.push({
            id: `pdf-offpage-p${pageNum}`,
            category: 'off-page',
            severity: 'medium',
            state: 'confirmed',
            confidence: 'high',
            title: 'Texte positionné en dehors du cadre visible de la page',
            location: { label: `Page ${pageNum} (hors cadre)`, page: pageNum },
            excerpt: joined.slice(0, 240),
            reason: 'Les coordonnées de dessin de ce texte se trouvent à l’extérieur de la boîte d’affichage (MediaBox / CropBox) de la page.',
            explanation: 'Un recadrage de PDF ne supprime pas les objets situés hors champ : ils demeurent extractibles dans le fichier.',
          });
          findings.push(...scanPromptInstructions(joined, {
            isHiddenContext: true,
            locationBase: { label: `Page ${pageNum} (hors page)`, page: pageNum },
          }));
        }

        // 3b. Annotations et champs de formulaire
        for (const rawAnnot of annotations as Array<Record<string, unknown>>) {
          const subtype = String(rawAnnot.subtype ?? '');
          if (subtype === 'Link') continue;
          const contents = String(rawAnnot.contents ?? rawAnnot.fieldValue ?? '').trim();
          const fieldName = typeof rawAnnot.fieldName === 'string' ? rawAnnot.fieldName : '';
          const flags = typeof rawAnnot. annotationFlags === 'number' ? rawAnnot.annotationFlags : 0;
          const isHiddenAnnot = Boolean(flags & 0x02) || Boolean(flags & 0x20);

          if (subtype === 'Widget' && (contents || fieldName)) {
            if (isHiddenAnnot && contents) {
              findings.push({
                id: `pdf-hidden-field-p${pageNum}-${fieldName}`,
                category: 'form-field',
                severity: 'medium',
                state: 'confirmed',
                confidence: 'high',
                title: `Champ de formulaire masqué « ${fieldName || 'sans nom'} »`,
                location: { label: `Page ${pageNum}`, page: pageNum },
                excerpt: contents.slice(0, 200),
                reason: 'Ce champ AcroForm possède l’attribut masqué tout en contenant une valeur.',
                explanation: 'Certains formulaires PDF stockent des identifiants techniques ou calculs intermédiaires dans des champs cachés.',
              });
            }
            if (contents) {
              findings.push(...scanPromptInstructions(contents, {
                isHiddenContext: isHiddenAnnot,
                locationBase: { label: `Page ${pageNum} · Champ « ${fieldName || 'formulaire'} »`, page: pageNum },
              }));
            }
          } else if (contents) {
            findings.push({
              id: `pdf-annot-p${pageNum}-${String(rawAnnot.id ?? findings.length)}`,
              category: 'comment-annotation',
              severity: isHiddenAnnot ? 'medium' : 'info',
              state: isHiddenAnnot ? 'suspicious' : 'confirmed',
              confidence: 'high',
              title: isHiddenAnnot ? `Annotation PDF masquée (${subtype})` : `Commentaire ou note PDF (${subtype})`,
              location: { label: `Page ${pageNum}`, page: pageNum },
              excerpt: contents.slice(0, 220),
              reason: `Annotation de type « ${subtype} » attachée à la page ${pageNum}.`,
              explanation: 'Les notes et commentaires de révision PDF ne s’affichent parfois qu’au survol d’une icône discrète.',
            });
            findings.push(...scanPromptInstructions(contents, {
              isHiddenContext: true,
              locationBase: { label: `Page ${pageNum} · Annotation`, page: pageNum },
            }));
          }
        }

        // 3c. Analyse Unicode et instructions IA dans le texte courant de la page
        const visibleJoined = visibleOpTexts.length > 0 ? visibleOpTexts.join(' ') : allPageStrings.join(' ');
        if (visibleJoined) {
          const uni = scanUnicodeFindings(visibleJoined, { page: pageNum, labelPrefix: `Page ${pageNum}` }, 200_000);
          findings.push(...uni.findings);
          for (const tagRun of uni.decodedTagTexts) {
            findings.push(...scanPromptInstructions(tagRun.decoded, {
              isHiddenContext: true,
              locationBase: { label: `Page ${pageNum} (étiquettes Unicode)`, page: pageNum },
            }));
          }
          findings.push(...scanPromptInstructions(visibleJoined, {
            isHiddenContext: false,
            locationBase: { label: `Page ${pageNum}`, page: pageNum },
          }));
        }
      } finally {
        page.cleanup();
      }

      if (pageNum % 10 === 0) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }

    knownLimits.push(
      'Le texte aplati uniquement sous forme d’image bitmap sans couche de texte ni OCR n’est pas déchiffré en mode rapide.',
      'La couleur de fond réelle issue d’une photographie complexe placée derrière un texte n’est évaluée qu’à partir des formes vectorielles de la page.',
    );

    const partial = totalPages > inspectedPages;
    return {
      coverage: partial ? 'structural' : 'detailed',
      coverageSummary: partial
        ? `Inspection PDF partielle : ${inspectedPages} pages analysées sur ${totalPages} (métadonnées, calques, opérateurs de couleur/opacité/taille, coordonnées et annotations).`
        : `Inspection PDF détaillée sur les ${totalPages} page(s) : opérateurs graphiques (couleur, opacité, mode invisible, taille), boîte de page, calques, champs, annotations et métadonnées.`,
      methodsExecuted,
      zonesInspected,
      knownLimits,
      findings,
    };
  } finally {
    void pdf.destroy();
  }
}
