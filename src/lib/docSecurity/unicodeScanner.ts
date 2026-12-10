import type { SecurityFinding, SecurityLocation } from './types';

export interface InvisibleToken {
  index: number;
  line: number;
  column: number;
  codePoint: number;
  badge: string;
  name: string;
  kind: 'bidi-override' | 'bidi-mark' | 'zero-width' | 'unicode-tag' | 'control' | 'invisible-space';
}

const BIDI_OVERRIDES: Record<number, { badge: string; name: string }> = {
  0x202a: { badge: 'LRE', name: 'Enchâssement gauche-à-droite (U+202A)' },
  0x202b: { badge: 'RLE', name: 'Enchâssement droite-à-gauche (U+202B)' },
  0x202c: { badge: 'PDF', name: 'Fin de formatage directionnel (U+202C)' },
  0x202d: { badge: 'LRO', name: 'Forçage gauche-à-droite (U+202D)' },
  0x202e: { badge: 'RLO', name: 'Forçage droite-à-gauche (U+202E)' },
  0x2066: { badge: 'LRI', name: 'Isolation gauche-à-droite (U+2066)' },
  0x2067: { badge: 'RLI', name: 'Isolation droite-à-gauche (U+2067)' },
  0x2068: { badge: 'FSI', name: 'Isolation première direction forte (U+2068)' },
  0x2069: { badge: 'PDI', name: 'Fin d’isolation directionnelle (U+2069)' },
};

const BIDI_MARKS: Record<number, { badge: string; name: string }> = {
  0x200e: { badge: 'LRM', name: 'Marque gauche-à-droite (U+200E)' },
  0x200f: { badge: 'RLM', name: 'Marque droite-à-gauche (U+200F)' },
  0x061c: { badge: 'ALM', name: 'Marque de lettre arabe (U+061C)' },
};

const ZERO_WIDTH_CHARS: Record<number, { badge: string; name: string }> = {
  0x200b: { badge: 'ZWSP', name: 'Espace sans chasse (U+200B)' },
  0x200c: { badge: 'ZWNJ', name: 'Antiliant sans chasse (U+200C)' },
  0x200d: { badge: 'ZWJ', name: 'Liant sans chasse hors émoji (U+200D)' },
  0x2060: { badge: 'WJ', name: 'Gluon de mots invisible (U+2060)' },
  0x2061: { badge: 'FA', name: 'Application de fonction invisible (U+2061)' },
  0x2062: { badge: 'IT', name: 'Multiplication invisible (U+2062)' },
  0x2063: { badge: 'IS', name: 'Séparateur invisible (U+2063)' },
  0x2064: { badge: 'IP', name: 'Addition invisible (U+2064)' },
  0xfeff: { badge: 'BOM', name: 'Marque d’ordre des octets au milieu du texte (U+FEFF)' },
  0x00ad: { badge: 'SHY', name: 'Trait d’union conditionnel invisible (U+00AD)' },
  0x034f: { badge: 'CGJ', name: 'Jointure de graphèmes combinante (U+034F)' },
  0x180e: { badge: 'MVS', name: 'Séparateur de voyelle mongol (U+180E)' },
};

const INVISIBLE_FILLERS: Record<number, { badge: string; name: string }> = {
  0x3164: { badge: 'HF', name: 'Caractère de remplissage Hangul invisible (U+3164)' },
  0xffa0: { badge: 'HWHF', name: 'Remplissage Hangul demi-chasse (U+FFA0)' },
  0x2800: { badge: 'BRL0', name: 'Motif Braille vide (U+2800)' },
};

function isPictographic(codePoint: number | undefined): boolean {
  if (codePoint === undefined) return false;
  return (codePoint >= 0x1f000 && codePoint <= 0x1faff)
    || (codePoint >= 0x2600 && codePoint <= 0x27bf)
    || codePoint === 0xfe0f;
}

/**
 * Repère les caractères invisibles, de contrôle ou de direction dans un texte.
 * Utilisé à la fois par l’analyseur de sécurité et par le mode d’inspection visuelle de l’éditeur.
 */
export function collectInvisibleTokens(text: string, maxCharacters = 2_000_000): { tokens: InvisibleToken[]; truncated: boolean } {
  const limit = Math.min(text.length, maxCharacters);
  const tokens: InvisibleToken[] = [];
  let line = 1;
  let column = 1;
  let index = 0;

  while (index < limit) {
    const codePoint = text.codePointAt(index)!;
    const step = codePoint > 0xffff ? 2 : 1;

    if (codePoint === 0x0a) {
      line += 1;
      column = 1;
      index += step;
      continue;
    }
    if (codePoint === 0x0d || codePoint === 0x09) {
      column += 1;
      index += step;
      continue;
    }

    // Séquence Unicode Tags (U+E0000..U+E007F) souvent détournée pour dissimuler du texte ASCII.
    if (codePoint >= 0xe0000 && codePoint <= 0xe007f) {
      tokens.push({
        index,
        line,
        column,
        codePoint,
        badge: `TAG:${codePoint >= 0xe0020 && codePoint <= 0xe007e ? String.fromCharCode(codePoint - 0xe0000) : hexCode(codePoint)}`,
        name: `Caractère d’étiquette Unicode invisible (${hexCode(codePoint)})`,
        kind: 'unicode-tag',
      });
    } else if (BIDI_OVERRIDES[codePoint]) {
      tokens.push({ index, line, column, codePoint, ...BIDI_OVERRIDES[codePoint], kind: 'bidi-override' });
    } else if (BIDI_MARKS[codePoint]) {
      tokens.push({ index, line, column, codePoint, ...BIDI_MARKS[codePoint], kind: 'bidi-mark' });
    } else if (codePoint === 0x200d) {
      // Ne signale pas un ZWJ entouré d’émojis légitimes (ex: 👨‍💻).
      const prevCp = prevCodePoint(text, index);
      const nextCp = index + step < limit ? text.codePointAt(index + step) : undefined;
      if (!isPictographic(prevCp) && !isPictographic(nextCp)) {
        tokens.push({ index, line, column, codePoint, ...ZERO_WIDTH_CHARS[0x200d], kind: 'zero-width' });
      }
    } else if (codePoint === 0xfeff && index === 0) {
      // Un BOM tout au début du fichier est un marqueur d’encodage standard, non suspect.
    } else if (ZERO_WIDTH_CHARS[codePoint]) {
      tokens.push({ index, line, column, codePoint, ...ZERO_WIDTH_CHARS[codePoint], kind: 'zero-width' });
    } else if (INVISIBLE_FILLERS[codePoint]) {
      tokens.push({ index, line, column, codePoint, ...INVISIBLE_FILLERS[codePoint], kind: 'invisible-space' });
    } else if ((codePoint >= 0x00 && codePoint <= 0x08) || codePoint === 0x0b || codePoint === 0x0c || (codePoint >= 0x0e && codePoint <= 0x1f) || codePoint === 0x7f) {
      tokens.push({
        index,
        line,
        column,
        codePoint,
        badge: `CTRL:${hexCode(codePoint)}`,
        name: `Caractère de contrôle non imprimable (${hexCode(codePoint)})`,
        kind: 'control',
      });
    }

    column += 1;
    index += step;
    if (tokens.length >= 2_500) break;
  }

  return { tokens, truncated: text.length > limit };
}

/**
 * Convertit les séquences Unicode Tags (U+E0020..U+E007E) en texte ASCII lisible
 * afin de révéler une éventuelle phrase cachée dans le document.
 */
export function decodeUnicodeTagRuns(text: string): Array<{ line: number; decoded: string }> {
  const runs: Array<{ line: number; decoded: string }> = [];
  let line = 1;
  let currentLine = 1;
  let buffer = '';

  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;
    if (cp === 0x0a) line += 1;
    if (cp >= 0xe0000 && cp <= 0xe007f) {
      if (!buffer) currentLine = line;
      if (cp >= 0xe0020 && cp <= 0xe007e) buffer += String.fromCharCode(cp - 0xe0000);
    } else if (buffer) {
      if (buffer.trim().length > 0) runs.push({ line: currentLine, decoded: buffer });
      buffer = '';
    }
    i += step;
  }
  if (buffer.trim().length > 0) runs.push({ line: currentLine, decoded: buffer });
  return runs;
}

export function scanUnicodeFindings(
  text: string,
  baseLocation: Partial<SecurityLocation> & { labelPrefix?: string } = {},
  maxCharacters = 2_000_000,
): { findings: SecurityFinding[]; decodedTagTexts: Array<{ line: number; decoded: string }>; truncated: boolean } {
  const { tokens, truncated } = collectInvisibleTokens(text, maxCharacters);
  const decodedTagTexts = decodeUnicodeTagRuns(text.slice(0, maxCharacters));
  const findings: SecurityFinding[] = [];
  const prefix = baseLocation.labelPrefix ? `${baseLocation.labelPrefix} · ` : '';

  // 1. Séquences Unicode Tags décodées (haute priorité car invisibles à l’œil nu mais lisibles par des tokeniseurs).
  for (const run of decodedTagTexts.slice(0, 12)) {
    findings.push({
      id: `unicode-tag-${baseLocation.page ?? 0}-${run.line}-${findings.length}`,
      category: 'invisible-unicode',
      severity: 'high',
      state: 'suspicious',
      confidence: 'high',
      title: 'Texte caché encodé en étiquettes Unicode (bloc U+E0000)',
      location: {
        label: `${prefix}Ligne ${run.line}`,
        page: baseLocation.page,
        line: baseLocation.page ? undefined : run.line,
        section: baseLocation.section,
      },
      excerpt: run.decoded.slice(0, 240),
      reason: `Une suite de caractères du bloc Unicode Tags (invisible à l’affichage standard) encode le message caché : « ${run.decoded.slice(0, 120)} ».`,
      explanation: 'Les caractères U+E0020 à U+E007E ne s’affichent pas à l’écran mais peuvent être interprétés par certains systèmes automatisés ou modèles de langage.',
    });
  }

  // 2. Contrôles bidirectionnels de réordonnancement visuel (Trojan Source).
  const bidiOverrides = tokens.filter((t) => t.kind === 'bidi-override');
  if (bidiOverrides.length > 0) {
    const first = bidiOverrides[0];
    const lineSnippet = extractLineExcerpt(text, first.line);
    findings.push({
      id: `bidi-override-${baseLocation.page ?? 0}-${first.line}`,
      category: 'bidi-control',
      severity: 'high',
      state: 'suspicious',
      confidence: 'high',
      title: `Contrôles de direction Unicode (${bidiOverrides.length} occurrence${bidiOverrides.length > 1 ? 's' : ''})`,
      location: {
        label: `${prefix}Ligne ${first.line}, col. ${first.column}`,
        page: baseLocation.page,
        line: baseLocation.page ? undefined : first.line,
        column: first.column,
        section: baseLocation.section,
      },
      excerpt: lineSnippet,
      reason: `Présence de ${first.name}${bidiOverrides.length > 1 ? ` et ${bidiOverrides.length - 1} autre(s) contrôle(s) directionnel(s)` : ''}.`,
      explanation: 'Les contrôles de forçage ou d’isolation bidirectionnelle (RLO/LRO/RLI…) peuvent inverser l’ordre visuel du texte ou du code par rapport à l’ordre réellement lu par un programme. Ils sont légitimes dans certains textes multilingues (arabe, hébreu), mais inhabituels dans un document monolingue.',
    });
  }

  // 3. Marques de direction simples (LRM/RLM).
  const bidiMarks = tokens.filter((t) => t.kind === 'bidi-mark');
  if (bidiMarks.length > 0) {
    const first = bidiMarks[0];
    findings.push({
      id: `bidi-mark-${baseLocation.page ?? 0}-${first.line}`,
      category: 'bidi-control',
      severity: 'info',
      state: 'unusual',
      confidence: 'high',
      title: `Marques de direction implicites (${bidiMarks.length})`,
      location: {
        label: `${prefix}Ligne ${first.line}`,
        page: baseLocation.page,
        line: baseLocation.page ? undefined : first.line,
        section: baseLocation.section,
      },
      excerpt: extractLineExcerpt(text, first.line),
      reason: `Détection de ${first.name}.`,
      explanation: 'Les marques LRM/RLM sont couramment insérées par les traitements de texte pour stabiliser la ponctuation entre écritures gauche-à-droite et droite-à-gauche.',
    });
  }

  // 4. Caractères sans chasse et remplissages invisibles.
  const zeroWidths = tokens.filter((t) => t.kind === 'zero-width' || t.kind === 'invisible-space');
  if (zeroWidths.length > 0) {
    const first = zeroWidths[0];
    const uniqueNames = [...new Set(zeroWidths.map((t) => t.name))].slice(0, 3).join(', ');
    const dense = zeroWidths.length >= 10;
    findings.push({
      id: `zw-${baseLocation.page ?? 0}-${first.line}`,
      category: 'invisible-unicode',
      severity: dense ? 'medium' : 'low',
      state: dense ? 'suspicious' : 'unusual',
      confidence: 'high',
      title: `Caractères invisibles sans chasse (${zeroWidths.length})`,
      location: {
        label: `${prefix}Ligne ${first.line}, col. ${first.column}`,
        page: baseLocation.page,
        line: baseLocation.page ? undefined : first.line,
        column: first.column,
        section: baseLocation.section,
      },
      excerpt: renderVisibleBadgesInLine(extractLineRaw(text, first.line)),
      reason: `Présence de ${zeroWidths.length} caractère(s) invisible(s) : ${uniqueNames}.`,
      explanation: 'Un ou deux espaces sans chasse (ZWSP) ou traits d’union conditionnels (SHY) proviennent souvent d’un copier-coller web ou PDF. En revanche, une série importante peut servir à tatouer un texte ou scinder artificiellement des mots-clés.',
    });
  }

  // 5. Caractères de contrôle ASCII non imprimables.
  const controls = tokens.filter((t) => t.kind === 'control');
  if (controls.length > 0) {
    const first = controls[0];
    findings.push({
      id: `ctrl-${baseLocation.page ?? 0}-${first.line}`,
      category: 'invisible-unicode',
      severity: 'medium',
      state: 'confirmed',
      confidence: 'high',
      title: `Caractères de contrôle non imprimables (${controls.length})`,
      location: {
        label: `${prefix}Ligne ${first.line}, col. ${first.column}`,
        page: baseLocation.page,
        line: baseLocation.page ? undefined : first.line,
        column: first.column,
        section: baseLocation.section,
      },
      excerpt: renderVisibleBadgesInLine(extractLineRaw(text, first.line)),
      reason: `Détection de ${first.name}.`,
      explanation: 'Les octets de contrôle ASCII hors tabulations et retours à la ligne n’ont généralement pas leur place dans un fichier texte standard et peuvent perturber certains parseurs.',
    });
  }

  return { findings, decodedTagTexts, truncated };
}

export interface RevealSegment {
  /** Texte visible tel quel (aucun caractère caché à l’intérieur). */
  text: string;
  /** Présent uniquement pour un caractère caché : jeton lisible `ZWSP`, `RLO`, `U+0007`… */
  badge?: string;
}

/**
 * Découpe une chaîne en segments « visible / caractère caché ». Sert à révéler
 * graphiquement (rapport d’inspection, inspecteur du code) tous les endroits où
 * un contenu invisible se cache, sans altérer le texte d’origine.
 */
export function revealHiddenSegments(text: string): RevealSegment[] {
  const segments: RevealSegment[] = [];
  let visible = '';
  const flush = () => {
    if (visible) {
      segments.push({ text: visible });
      visible = '';
    }
  };
  for (let i = 0; i < text.length;) {
    const cp = text.codePointAt(i)!;
    const step = cp > 0xffff ? 2 : 1;
    let badge: string | undefined;
    if (cp >= 0xe0000 && cp <= 0xe007f) {
      const ch = cp >= 0xe0020 && cp <= 0xe007e ? String.fromCharCode(cp - 0xe0000) : hexCode(cp);
      badge = `TAG:${ch}`;
    } else if (BIDI_OVERRIDES[cp]) {
      badge = BIDI_OVERRIDES[cp].badge;
    } else if (BIDI_MARKS[cp]) {
      badge = BIDI_MARKS[cp].badge;
    } else if (ZERO_WIDTH_CHARS[cp]) {
      badge = ZERO_WIDTH_CHARS[cp].badge;
    } else if (INVISIBLE_FILLERS[cp]) {
      badge = INVISIBLE_FILLERS[cp].badge;
    } else if (cp === 0x00a0) {
      badge = 'NBSP';
    } else if ((cp >= 0x00 && cp <= 0x08) || cp === 0x0b || cp === 0x0c || (cp >= 0x0e && cp <= 0x1f) || cp === 0x7f) {
      badge = hexCode(cp);
    }
    if (badge) {
      flush();
      segments.push({ text: text.slice(i, i + step), badge });
    } else {
      visible += text.slice(i, i + step);
    }
    i += step;
  }
  flush();
  return segments;
}

/**
 * Remplace visuellement les caractères invisibles d’une chaîne par des jetons lisibles `[ZWSP]`, `[RLO]`, etc.
 */
export function renderVisibleBadgesInLine(lineText: string): string {
  let out = '';
  for (const segment of revealHiddenSegments(lineText)) {
    out += segment.badge ? `[${segment.badge}]` : segment.text;
  }
  return out.slice(0, 260);
}

function extractLineRaw(text: string, targetLine: number): string {
  let current = 1;
  let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    if (current === targetLine) {
      const end = text.indexOf('\n', i);
      return text.slice(i, end < 0 ? Math.min(text.length, i + 240) : Math.min(end, i + 240));
    }
    if (text.charCodeAt(i) === 10) {
      current += 1;
      start = i + 1;
    }
  }
  return text.slice(start, start + 240);
}

function extractLineExcerpt(text: string, targetLine: number): string {
  return renderVisibleBadgesInLine(extractLineRaw(text, targetLine)).trim() || '(ligne uniquement composée de caractères invisibles)';
}

function prevCodePoint(text: string, index: number): number | undefined {
  if (index <= 0) return undefined;
  const prev = text.charCodeAt(index - 1);
  if (prev >= 0xdc00 && prev <= 0xdfff && index >= 2) {
    return text.codePointAt(index - 2);
  }
  return prev;
}

function hexCode(cp: number): string {
  return `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`;
}
