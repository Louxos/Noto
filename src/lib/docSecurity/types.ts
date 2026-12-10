import type { SecurityScanCategory, SecurityScanLevel } from '../preferences';

export type SecurityCategory = SecurityScanCategory;
export type SecuritySeverity = 'info' | 'low' | 'medium' | 'high';
export type SecurityFindingState = 'confirmed' | 'suspicious' | 'unusual';
export type SecurityConfidence = 'high' | 'medium' | 'low';
export type SecurityCoverageLevel = 'detailed' | 'structural' | 'metadata-only' | 'unsupported';

export interface SecurityLocation {
  label: string;
  page?: number;
  line?: number;
  column?: number;
  section?: string;
}

export interface SecurityFinding {
  id: string;
  category: SecurityCategory;
  severity: SecuritySeverity;
  state: SecurityFindingState;
  confidence: SecurityConfidence;
  title: string;
  location: SecurityLocation;
  excerpt: string;
  reason: string;
  explanation: string;
}

export interface SecurityAnalysisReport {
  id: string;
  documentId?: string;
  fileName: string;
  filePath?: string;
  fileSize: number;
  extension: string;
  kind: string;
  analyzedAt: number;
  durationMs: number;
  level: SecurityScanLevel;
  coverage: SecurityCoverageLevel;
  coverageSummary: string;
  methodsExecuted: string[];
  zonesInspected: string[];
  knownLimits: string[];
  findings: SecurityFinding[];
  prudentConclusion: string;
}

export interface SecurityHistoryEntry {
  id: string;
  fileName: string;
  filePath?: string;
  extension: string;
  kind: string;
  analyzedAt: number;
  durationMs: number;
  level: SecurityScanLevel;
  coverage: SecurityCoverageLevel;
  findingCount: number;
  suspiciousCount: number;
  highestSeverity: SecuritySeverity | 'none';
}

export interface AnalyzeSecurityOptions {
  level?: SecurityScanLevel;
  enabledCategories?: SecurityCategory[];
  signal?: AbortSignal;
  onProgress?: (progress: number, stepLabel?: string) => void;
}

export const SECURITY_CATEGORY_LABELS: Record<SecurityCategory, string> = {
  'hidden-text': 'Texte masqué ou invisible',
  'micro-text': 'Taille de texte anormalement petite',
  'off-page': 'Contenu hors page ou hors zone visible',
  'color-contrast': 'Couleur proche du fond ou faible opacité',
  'invisible-unicode': 'Caractères Unicode invisibles ou de contrôle',
  'bidi-control': 'Contrôles Unicode de direction (bidi)',
  'comment-annotation': 'Commentaires et annotations non rendus',
  'metadata': 'Métadonnées et propriétés cachées',
  'speaker-notes': 'Notes de présentation ou diapositives masquées',
  'hidden-layer': 'Calques ou objets masqués',
  'form-field': 'Champs de formulaire',
  'ai-instruction': 'Instructions adressées à une IA ou un assistant',
  'active-or-formula': 'Contenus actifs, macros ou formules',
};

export const SEVERITY_LABELS: Record<SecuritySeverity, string> = {
  high: 'Priorité haute',
  medium: 'À vérifier',
  low: 'Faible',
  info: 'Informatif',
};

export const FINDING_STATE_LABELS: Record<SecurityFindingState, string> = {
  confirmed: 'Confirmé techniquement',
  suspicious: 'Suspect',
  unusual: 'Inhabituel',
};

export const CONFIDENCE_LABELS: Record<SecurityConfidence, string> = {
  high: 'Élevée',
  medium: 'Moyenne',
  low: 'Modérée',
};
