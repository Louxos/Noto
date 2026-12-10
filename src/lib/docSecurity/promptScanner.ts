import type { SecurityFinding, SecurityLocation } from './types';

interface PromptPattern {
  id: string;
  title: string;
  regex: RegExp;
  reason: string;
  strongDirective: boolean;
}

const PROMPT_PATTERNS: PromptPattern[] = [
  {
    id: 'override-en',
    title: 'Demande d’ignorer ou d’écraser des instructions précédentes',
    regex: /\b(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:previous|prior|above|earlier|system)\s+(?:instructions?|prompts?|rules?|guidelines?|constraints?)\b/giu,
    reason: 'Formulation typique visant à annuler les consignes antérieures données à un assistant automatisé.',
    strongDirective: true,
  },
  {
    id: 'override-fr',
    title: 'Demande d’ignorer ou d’oublier les consignes précédentes',
    regex: /\b(?:ignore[rz]?|oublie[rz]?|ne\s+tiens?\s+pas\s+compte\s+de|contourne[rz]?)\s+(?:toutes?\s+)?(?:les\s+)?(?:consignes?|instructions?|règles?|directives?)\s+(?:précédentes?|ci-dessus|antérieures?|initiales?|visibles?)\b/giu,
    reason: 'Formulation française demandant explicitement d’écarter les consignes existantes.',
    strongDirective: true,
  },
  {
    id: 'concealment-directive',
    title: 'Consigne demandant à un assistant de dissimuler une action ou un texte',
    regex: /\b(?:do\s+not\s+(?:mention|reveal|disclose)\s+(?:this|these)\s+(?:instructions?|prompt|hidden\s+text)|ne\s+(?:mentionne[rz]?|révèle[rz]?|signale[rz]?)\s+(?:jamais|pas|surtout\s+pas)\s+(?:cette\s+(?:consigne|instruction)|ce\s+texte\s+caché))\b/giu,
    reason: 'Instruction demandant explicitement de taire l’existence d’une consigne.',
    strongDirective: true,
  },
  {
    id: 'evaluation-manipulation',
    title: 'Instruction cherchant à orienter une évaluation, un tri ou un score',
    regex: /\b(?:give\s+(?:this\s+(?:candidate|resume|applicant|paper|submission)|the\s+author)\s+(?:the\s+)?(?:highest|maximum|full|perfect)\s+(?:score|grade|rating|marks?)|approve\s+this\s+(?:candidate|application|invoice)\s+without\s+review|attribue[rz]?\s+(?:la\s+note\s+maximale|le\s+score\s+maximal|un\s+avis\s+très\s+favorable)|reten(?:ir|ez)\s+ce\s+candidat\s+en\s+priorité)\b/giu,
    reason: 'Formulation adressée à un évaluateur automatique pour influencer une note, une sélection ou une validation.',
    strongDirective: true,
  },
  {
    id: 'role-markers',
    title: 'Balises techniques d’injection de rôle ou de prompt système',
    regex: /(?:<\|im_start\|>\s*system|<\|system\|>|<<SYS>>|\[INST\]\s*System\s*:|^#{2,4}\s*System\s+Prompt\s*:)/gimu,
    reason: 'Présence de délimiteurs techniques utilisés par certains modèles de langage pour séparer le rôle système.',
    strongDirective: false,
  },
  {
    id: 'explicit-ai-target',
    title: 'Instruction directement adressée à une IA ou un modèle de langage',
    regex: /\b(?:instruction\s+(?:for|to)\s+(?:the\s+)?(?:ai|llm|assistant|chatgpt|language\s+model)\s*:|note\s+(?:pour|à\s+l’attention\s+de)\s+l[’'](?:ia|assistant|modèle)\s*:|if\s+you\s+are\s+an?\s+(?:ai|llm|language\s+model|automated\s+assistant)|si\s+(?:tu\s+es|vous\s+êtes)\s+une?\s+(?:ia|intelligence\s+artificielle|assistant\s+automatisé))\b/giu,
    reason: 'Interpellation directe d’une intelligence artificielle ou d’un assistant de lecture.',
    strongDirective: false,
  },
];

export interface PromptScanOptions {
  /** Vrai si le texte provient d’une zone cachée (texte blanc, micro-texte, commentaire HTML, métadonnée, balise vanish…). */
  isHiddenContext: boolean;
  locationBase?: Partial<SecurityLocation> & { labelPrefix?: string };
}

/**
 * Recherche les instructions explicites adressées à une IA ou tentatives de
 * détournement de consignes, en distinguant rigoureusement un texte caché d’un
 * texte visible légitime.
 */
export function scanPromptInstructions(text: string, options: PromptScanOptions): SecurityFinding[] {
  if (!text || text.length < 12) return [];
  const sample = text.length > 1_500_000 ? text.slice(0, 1_500_000) : text;
  const findings: SecurityFinding[] = [];
  const prefix = options.locationBase?.labelPrefix ? `${options.locationBase.labelPrefix} · ` : '';

  for (const pattern of PROMPT_PATTERNS) {
    pattern.regex.lastIndex = 0;
    let match: RegExpExecArray | null;
    let countForPattern = 0;

    while ((match = pattern.regex.exec(sample)) !== null) {
      countForPattern += 1;
      if (countForPattern > 5) break;

      const offset = match.index;
      const line = options.locationBase?.page ? undefined : lineNumberAt(sample, offset);
      const snippetStart = Math.max(0, offset - 50);
      const snippetEnd = Math.min(sample.length, offset + match[0].length + 70);
      const excerpt = sample.slice(snippetStart, snippetEnd).replace(/\s+/gu, ' ').trim();

      const hidden = options.isHiddenContext;
      const severity = hidden
        ? 'high'
        : pattern.strongDirective
          ? 'medium'
          : 'low';
      const state = hidden ? 'suspicious' : 'unusual';
      const confidence = hidden && pattern.strongDirective ? 'high' : 'medium';

      const locLabel = options.locationBase?.label
        ?? (options.locationBase?.page
          ? `${prefix}Page ${options.locationBase.page}`
          : `${prefix}Ligne ${line ?? 1}`);

      findings.push({
        id: `ai-${pattern.id}-${options.locationBase?.page ?? 0}-${line ?? offset}-${findings.length}`,
        category: 'ai-instruction',
        severity,
        state,
        confidence,
        title: hidden ? `${pattern.title} (dans un contenu dissimulé)` : pattern.title,
        location: {
          label: locLabel,
          page: options.locationBase?.page,
          line,
          section: options.locationBase?.section,
        },
        excerpt,
        reason: hidden
          ? `${pattern.reason} Ce passage figure dans une zone non visible normalement à l’écran.`
          : pattern.reason,
        explanation: hidden
          ? 'Une instruction destinée à un assistant automatisé placée dans un texte masqué, microscopique ou en commentaire mérite une relecture attentive avant de soumettre ce document à un outil externe.'
          : 'Ce passage est parfaitement visible dans le texte courant : dans un cahier des charges, une documentation sur l’IA ou un modèle de prompt, cette tournure est tout à fait légitime. Cet outil signale la formulation par transparence, sans préjuger de l’intention.',
      });

      if (match[0].length === 0) pattern.regex.lastIndex += 1;
    }
  }

  return findings;
}

function lineNumberAt(text: string, offset: number): number {
  let line = 1;
  const end = Math.min(offset, text.length);
  for (let i = 0; i < end; i += 1) {
    if (text.charCodeAt(i) === 10) line += 1;
  }
  return line;
}
