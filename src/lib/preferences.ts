export type Theme = 'light' | 'dark' | 'system';
export type EffectiveTheme = 'light' | 'dark';
export type Language = 'fr' | 'en';
export type AccentColor = 'violet' | 'blue' | 'mint' | 'rose';
export type UiDensity = 'comfortable' | 'compact';
export type DefaultStartPage = 'home' | 'recents' | 'explorer' | 'studio';
export type ToolbarAction = 'search' | 'edit' | 'save' | 'print' | 'info' | 'group' | 'close';
export type RecentLimit = 4 | 8 | 12 | 20;
export type DraftRetentionDays = 1 | 7 | 30;
export type AutoSaveDelaySec = 5 | 15 | 30 | 60;

export type PdfFitMode = 'width' | 'page' | 'actual';
export type PdfScrollMode = 'single' | 'continuous';
export type PdfSpreadMode = 'single' | 'double';
export type PdfDefaultSidebar = 'none' | 'pages' | 'outline' | 'bookmarks' | 'annotations';
export type PdfStageTheme = 'neutral' | 'light' | 'sepia' | 'dark';

export type SecurityScanLevel = 'fast' | 'deep';
export type SecurityScanCategory =
  | 'hidden-text'
  | 'micro-text'
  | 'off-page'
  | 'color-contrast'
  | 'invisible-unicode'
  | 'bidi-control'
  | 'comment-annotation'
  | 'metadata'
  | 'speaker-notes'
  | 'hidden-layer'
  | 'form-field'
  | 'ai-instruction'
  | 'active-or-formula';

export const ALL_SECURITY_CATEGORIES: SecurityScanCategory[] = [
  'hidden-text',
  'micro-text',
  'off-page',
  'color-contrast',
  'invisible-unicode',
  'bidi-control',
  'comment-annotation',
  'metadata',
  'speaker-notes',
  'hidden-layer',
  'form-field',
  'ai-instruction',
  'active-or-formula',
];

export const ALL_SECURITY_FORMATS: string[] = [
  'pdf',
  'document',
  'presentation',
  'ebook',
  'markdown',
  'text',
  'code',
  'html',
  'csv',
  'image',
];

export interface Preferences {
  theme: Theme;
  language: Language;
  accent: AccentColor;
  uiDensity: UiDensity;
  defaultStartPage: DefaultStartPage;
  textSize: number;
  editorSize: number;
  lineNumbers: boolean;
  wordWrap: boolean;
  showInvisibleChars: boolean;
  markdownToolbar: boolean;
  markdownDefaultMode: 'source' | 'split' | 'preview';
  markdownShowToc: boolean;
  autoSaveEnabled: boolean;
  autoSaveDelaySec: AutoSaveDelaySec;
  versionHistoryEnabled: boolean;
  versionHistoryMaxEntries: number;
  compactToolbar: boolean;
  sidebarCollapsed: boolean;
  restoreSession: boolean;
  recentLimit: RecentLimit;
  hidePaths: boolean;
  draftRecoveryEnabled: boolean;
  draftRetentionDays: DraftRetentionDays;
  /** Ouvrir en mode immersion un fichier transmis par Windows (double-clic). */
  immersiveOnFileOpen: boolean;
  /** Préférences du lecteur PDF */
  pdfDefaultFit: PdfFitMode;
  pdfDefaultZoom: number;
  pdfScrollMode: PdfScrollMode;
  pdfSpreadMode: PdfSpreadMode;
  pdfDefaultSidebar: PdfDefaultSidebar;
  pdfStageTheme: PdfStageTheme;
  /** Préférences images et conversion */
  imageDefaultExportFormat: 'png' | 'jpeg' | 'webp';
  preserveImageAspectRatio: boolean;
  defaultImageQuality: number;
  conversionKeepMetadata: boolean;
  warnAnimatedOrMultipage: boolean;
  /** Analyse automatique et transparence documentaire */
  securityAutoAnalyze: boolean;
  securityDefaultLevel: SecurityScanLevel;
  securityEnabledCategories: SecurityScanCategory[];
  securityEnabledFormats: string[];
  securityExcludedFolders: string[];
  /** Notifications en bas à droite */
  notificationsEnabled: boolean;
  securityNotificationsEnabled: boolean;
  notificationsAutoCollapse: boolean;
  /** Raccourcis clavier personnalisés (id d'action -> combinaison) */
  customShortcuts: Record<string, string>;
  toolbarOrder: ToolbarAction[];
  hiddenToolbarActions: ToolbarAction[];
}

export interface RecentFile {
  id: string;
  name: string;
  path: string;
  kind: string;
  lastOpened: number;
  pinned?: boolean;
  favorite?: boolean;
  source?: 'browser' | 'desktop';
}

export const TOOLBAR_ACTIONS: ToolbarAction[] = ['search', 'edit', 'save', 'print', 'info', 'group', 'close'];
const PREFERENCES_KEY = 'noto.preferences.v1';
const RECENTS_KEY = 'noto.recents.v1';

export const defaultPreferences: Preferences = {
  theme: 'light',
  language: 'fr',
  accent: 'violet',
  uiDensity: 'comfortable',
  defaultStartPage: 'home',
  textSize: 16,
  editorSize: 14,
  lineNumbers: true,
  wordWrap: false,
  showInvisibleChars: false,
  markdownToolbar: true,
  markdownDefaultMode: 'split',
  markdownShowToc: true,
  autoSaveEnabled: false,
  autoSaveDelaySec: 15,
  versionHistoryEnabled: true,
  versionHistoryMaxEntries: 15,
  compactToolbar: false,
  sidebarCollapsed: false,
  restoreSession: false,
  recentLimit: 8,
  hidePaths: false,
  draftRecoveryEnabled: false,
  draftRetentionDays: 7,
  immersiveOnFileOpen: true,
  pdfDefaultFit: 'width',
  pdfDefaultZoom: 1,
  pdfScrollMode: 'continuous',
  pdfSpreadMode: 'single',
  pdfDefaultSidebar: 'none',
  pdfStageTheme: 'neutral',
  imageDefaultExportFormat: 'png',
  preserveImageAspectRatio: true,
  defaultImageQuality: 0.9,
  conversionKeepMetadata: true,
  warnAnimatedOrMultipage: true,
  securityAutoAnalyze: true,
  securityDefaultLevel: 'fast',
  securityEnabledCategories: [...ALL_SECURITY_CATEGORIES],
  securityEnabledFormats: [...ALL_SECURITY_FORMATS],
  securityExcludedFolders: [],
  notificationsEnabled: true,
  securityNotificationsEnabled: true,
  notificationsAutoCollapse: true,
  customShortcuts: {},
  toolbarOrder: [...TOOLBAR_ACTIONS],
  hiddenToolbarActions: [],
};

export function resolveEffectiveTheme(theme: Theme): EffectiveTheme {
  if (theme === 'dark' || theme === 'light') return theme;
  try {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
  } catch {
    // Fallback to light theme when matchMedia is unavailable.
  }
  return 'light';
}

export function loadPreferences(): Preferences {
  try {
    return normalizePreferences(JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? '{}'));
  } catch {
    return cloneDefaultPreferences();
  }
}

export function cloneDefaultPreferences(): Preferences {
  return {
    ...defaultPreferences,
    securityEnabledCategories: [...ALL_SECURITY_CATEGORIES],
    securityEnabledFormats: [...ALL_SECURITY_FORMATS],
    securityExcludedFolders: [],
    customShortcuts: {},
    toolbarOrder: [...TOOLBAR_ACTIONS],
    hiddenToolbarActions: [],
  };
}

export function normalizePreferences(value: unknown): Preferences {
  const parsed = value && typeof value === 'object' ? value as Partial<Preferences> : {};
  const order = normalizeToolbarList(parsed.toolbarOrder);
  const hidden = normalizeToolbarList(parsed.hiddenToolbarActions);
  const theme: Theme = parsed.theme === 'dark' || parsed.theme === 'system' ? parsed.theme : 'light';
  const uiDensity: UiDensity = parsed.uiDensity === 'compact' ? 'compact' : 'comfortable';
  const defaultStartPage: DefaultStartPage = parsed.defaultStartPage === 'recents'
    || parsed.defaultStartPage === 'explorer'
    || parsed.defaultStartPage === 'studio'
    ? parsed.defaultStartPage
    : 'home';
  const markdownDefaultMode = parsed.markdownDefaultMode === 'source' || parsed.markdownDefaultMode === 'preview'
    ? parsed.markdownDefaultMode
    : 'split';
  const autoSaveDelaySec: AutoSaveDelaySec = parsed.autoSaveDelaySec === 5 || parsed.autoSaveDelaySec === 30 || parsed.autoSaveDelaySec === 60
    ? parsed.autoSaveDelaySec
    : 15;
  const pdfDefaultFit: PdfFitMode = parsed.pdfDefaultFit === 'page' || parsed.pdfDefaultFit === 'actual'
    ? parsed.pdfDefaultFit
    : 'width';
  const pdfScrollMode: PdfScrollMode = parsed.pdfScrollMode === 'single' ? 'single' : 'continuous';
  const pdfSpreadMode: PdfSpreadMode = parsed.pdfSpreadMode === 'double' ? 'double' : 'single';
  const pdfDefaultSidebar: PdfDefaultSidebar = parsed.pdfDefaultSidebar === 'pages'
    || parsed.pdfDefaultSidebar === 'outline'
    || parsed.pdfDefaultSidebar === 'bookmarks'
    || parsed.pdfDefaultSidebar === 'annotations'
    ? parsed.pdfDefaultSidebar
    : 'none';
  const pdfStageTheme: PdfStageTheme = parsed.pdfStageTheme === 'light'
    || parsed.pdfStageTheme === 'sepia'
    || parsed.pdfStageTheme === 'dark'
    ? parsed.pdfStageTheme
    : 'neutral';
  const securityDefaultLevel: SecurityScanLevel = parsed.securityDefaultLevel === 'deep' ? 'deep' : 'fast';
  const securityEnabledCategories = Array.isArray(parsed.securityEnabledCategories)
    ? [...new Set(parsed.securityEnabledCategories.filter((item): item is SecurityScanCategory => ALL_SECURITY_CATEGORIES.includes(item as SecurityScanCategory)))]
    : [...ALL_SECURITY_CATEGORIES];
  const securityEnabledFormats = Array.isArray(parsed.securityEnabledFormats)
    ? [...new Set(parsed.securityEnabledFormats.filter((item): item is string => typeof item === 'string' && ALL_SECURITY_FORMATS.includes(item)))]
    : [...ALL_SECURITY_FORMATS];
  const securityExcludedFolders = Array.isArray(parsed.securityExcludedFolders)
    ? [...new Set(parsed.securityExcludedFolders.filter((item): item is string => typeof item === 'string' && item.trim().length > 0))].slice(0, 30)
    : [];
  const customShortcuts = normalizeCustomShortcuts(parsed.customShortcuts);

  return {
    theme,
    language: parsed.language === 'en' ? 'en' : 'fr',
    accent: parsed.accent === 'blue' || parsed.accent === 'mint' || parsed.accent === 'rose' ? parsed.accent : 'violet',
    uiDensity,
    defaultStartPage,
    textSize: clampNumber(parsed.textSize, 14, 20, defaultPreferences.textSize),
    editorSize: clampNumber(parsed.editorSize, 12, 20, defaultPreferences.editorSize),
    lineNumbers: typeof parsed.lineNumbers === 'boolean' ? parsed.lineNumbers : defaultPreferences.lineNumbers,
    wordWrap: typeof parsed.wordWrap === 'boolean' ? parsed.wordWrap : defaultPreferences.wordWrap,
    showInvisibleChars: parsed.showInvisibleChars === true,
    markdownToolbar: parsed.markdownToolbar !== false,
    markdownDefaultMode,
    markdownShowToc: parsed.markdownShowToc !== false,
    autoSaveEnabled: parsed.autoSaveEnabled === true,
    autoSaveDelaySec,
    versionHistoryEnabled: parsed.versionHistoryEnabled !== false,
    versionHistoryMaxEntries: clampNumber(parsed.versionHistoryMaxEntries, 5, 50, defaultPreferences.versionHistoryMaxEntries),
    compactToolbar: parsed.compactToolbar === true,
    sidebarCollapsed: parsed.sidebarCollapsed === true,
    restoreSession: parsed.restoreSession === true,
    recentLimit: parsed.recentLimit === 4 || parsed.recentLimit === 12 || parsed.recentLimit === 20 ? parsed.recentLimit : 8,
    hidePaths: parsed.hidePaths === true,
    draftRecoveryEnabled: parsed.draftRecoveryEnabled === true,
    draftRetentionDays: parsed.draftRetentionDays === 1 || parsed.draftRetentionDays === 30 ? parsed.draftRetentionDays : 7,
    immersiveOnFileOpen: parsed.immersiveOnFileOpen !== false,
    pdfDefaultFit,
    pdfDefaultZoom: clampNumber(parsed.pdfDefaultZoom, 0.4, 3, defaultPreferences.pdfDefaultZoom),
    pdfScrollMode,
    pdfSpreadMode,
    pdfDefaultSidebar,
    pdfStageTheme,
    imageDefaultExportFormat: parsed.imageDefaultExportFormat === 'jpeg' || parsed.imageDefaultExportFormat === 'webp' ? parsed.imageDefaultExportFormat : 'png',
    preserveImageAspectRatio: parsed.preserveImageAspectRatio !== false,
    defaultImageQuality: clampNumber(parsed.defaultImageQuality, 0.1, 1, defaultPreferences.defaultImageQuality),
    conversionKeepMetadata: parsed.conversionKeepMetadata !== false,
    warnAnimatedOrMultipage: parsed.warnAnimatedOrMultipage !== false,
    securityAutoAnalyze: parsed.securityAutoAnalyze !== false,
    securityDefaultLevel,
    securityEnabledCategories,
    securityEnabledFormats,
    securityExcludedFolders,
    notificationsEnabled: parsed.notificationsEnabled !== false,
    securityNotificationsEnabled: parsed.securityNotificationsEnabled !== false,
    notificationsAutoCollapse: parsed.notificationsAutoCollapse !== false,
    customShortcuts,
    toolbarOrder: [...order, ...TOOLBAR_ACTIONS.filter((action) => !order.includes(action))],
    hiddenToolbarActions: hidden,
  };
}

export function savePreferences(preferences: Preferences): void {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  } catch {
    // Preferences are best-effort; private browsing or full storage must not block the app.
  }
}

export function loadRecentFiles(limit: RecentLimit = 8): RecentFile[] {
  try {
    const value = JSON.parse(localStorage.getItem(RECENTS_KEY) ?? '[]') as RecentFile[];
    return Array.isArray(value) ? value.filter((item) => item && item.id && item.name).slice(0, limit) : [];
  } catch {
    return [];
  }
}

export function saveRecentFiles(files: RecentFile[], limit: RecentLimit = 8): void {
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(files.slice(0, limit)));
  } catch {
    // Recents do not contain file contents and are only a convenience.
  }
}

export function upsertRecent(files: RecentFile[], next: RecentFile, limit: RecentLimit = 8): RecentFile[] {
  const existing = files.find((item) => item.id === next.id);
  return [{
    ...next,
    pinned: next.pinned ?? existing?.pinned ?? false,
    ...(next.favorite !== undefined || existing?.favorite !== undefined
      ? { favorite: next.favorite ?? existing?.favorite ?? false }
      : {}),
  }, ...files.filter((item) => item.id !== next.id)].slice(0, limit);
}

function normalizeToolbarList(value: unknown): ToolbarAction[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((action): action is ToolbarAction => TOOLBAR_ACTIONS.includes(action as ToolbarAction)))];
}

function normalizeCustomShortcuts(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object') return {};
  const result: Record<string, string> = {};
  for (const [key, binding] of Object.entries(value as Record<string, unknown>)) {
    if (typeof binding === 'string' && binding.trim().length > 0 && binding.length <= 40 && key.length <= 40) {
      result[key] = binding.trim();
    }
  }
  return result;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}
