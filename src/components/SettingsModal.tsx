import { useMemo, useRef, useState, type ReactNode } from 'react';
import { isTauri } from '@tauri-apps/api/core';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Bell,
  Check,
  ChevronDown,
  Download,
  FileCode2,
  FileSearch,
  FileText,
  FolderPlus,
  Gauge,
  Globe2,
  HardDrive,
  Heart,
  Image as ImageIcon,
  Info,
  Keyboard,
  LayoutGrid,
  Lock,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Printer,
  RotateCcw,
  Save,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { LocalSearchPanel } from './LocalSearchPanel';
import { clearSecurityHistory } from '../lib/docSecurity';
import { SECURITY_CATEGORY_LABELS } from '../lib/docSecurity/types';
import { tLang } from '../lib/i18n';
import {
  ALL_SECURITY_CATEGORIES,
  ALL_SECURITY_FORMATS,
  TOOLBAR_ACTIONS,
  type AutoSaveDelaySec,
  type Preferences,
  type SecurityScanCategory,
  type ToolbarAction,
} from '../lib/preferences';
import { checkForUpdate, getUpdateErrorDetail, type UpdateInfo } from '../lib/updater';
import { APP_VERSION } from '../lib/version';
import { clearAllVersionSnapshots } from '../lib/versionHistory';

export type SettingsSectionId =
  | 'all'
  | 'general'
  | 'appearance'
  | 'editor'
  | 'pdf'
  | 'images'
  | 'security'
  | 'notifications'
  | 'files'
  | 'shortcuts'
  | 'privacy'
  | 'performance'
  | 'about';

export interface SettingsNavItem {
  id: SettingsSectionId;
  group: 'overview' | 'interface' | 'security';
  labelFr: string;
  labelEn: string;
  descFr: string;
  descEn: string;
  keywords: string;
  tone: 'violet' | 'blue' | 'mint' | 'amber' | 'rose' | 'slate';
  icon: ReactNode;
}

export const SETTINGS_NAV_ITEMS: SettingsNavItem[] = [
  {
    id: 'all',
    group: 'overview',
    labelFr: 'Tous les paramètres',
    labelEn: 'All settings',
    descFr: 'Vue complète de tous les réglages de Noto.',
    descEn: 'Complete view of every Noto setting.',
    keywords: 'tout all général complet vue ensemble',
    tone: 'violet',
    icon: <LayoutGrid size={15} />,
  },
  {
    id: 'general',
    group: 'interface',
    labelFr: 'Général',
    labelEn: 'General',
    descFr: 'Langue, écran de démarrage et intégration Windows.',
    descEn: 'Language, startup screen and Windows integration.',
    keywords: 'langue français english démarrage accueil explorateur atelier windows immersion associations',
    tone: 'blue',
    icon: <SlidersHorizontal size={15} />,
  },
  {
    id: 'appearance',
    group: 'interface',
    labelFr: 'Apparence & barre',
    labelEn: 'Appearance & toolbar',
    descFr: 'Thème clair/sombre, couleur d’accent, densité et barre d’actions.',
    descEn: 'Light/dark theme, accent color, density and toolbar actions.',
    keywords: 'apparence thème clair sombre système couleur accent violet bleu menthe rose densité taille texte barre outils',
    tone: 'violet',
    icon: <Palette size={15} />,
  },
  {
    id: 'editor',
    group: 'interface',
    labelFr: 'Éditeur & Markdown',
    labelEn: 'Editor & Markdown',
    descFr: 'Police, numéros de lignes, caractères invisibles et sommaire Markdown.',
    descEn: 'Font size, line numbers, invisible Unicode characters and Markdown outline.',
    keywords: 'éditeur police monospace lignes retour ligne invisibles unicode zwsp markdown barre sommaire toc',
    tone: 'blue',
    icon: <FileCode2 size={15} />,
  },
  {
    id: 'pdf',
    group: 'interface',
    labelFr: 'Lecteur PDF',
    labelEn: 'PDF Viewer',
    descFr: 'Défilement continu, double page, zoom par défaut et fond sépia/sombre.',
    descEn: 'Continuous scroll, two-page spread, default zoom and reading theme.',
    keywords: 'pdf défilement continu double page zoom largeur sépia sombre miniatures sommaire annotations',
    tone: 'rose',
    icon: <FileText size={15} />,
  },
  {
    id: 'images',
    group: 'interface',
    labelFr: 'Images & conversions',
    labelEn: 'Images & conversions',
    descFr: 'Format d’export, qualité de compression et métadonnées.',
    descEn: 'Default export format, compression quality and metadata.',
    keywords: 'images png jpeg webp qualité compression conversion métadonnées exif',
    tone: 'mint',
    icon: <ImageIcon size={15} />,
  },
  {
    id: 'security',
    group: 'security',
    labelFr: 'Sécurité & contenus cachés',
    labelEn: 'Security & hidden content',
    descFr: 'Surveillance locale dès l’ouverture, formats inspectés et détection IA.',
    descEn: 'Local scan on open, inspected formats and prompt-injection checks.',
    keywords: 'sécurité contenus cachés texte blanc invisible unicode injection prompt ia analyse ouverture pdf docx html csv journal',
    tone: 'amber',
    icon: <ShieldAlert size={15} />,
  },
  {
    id: 'notifications',
    group: 'security',
    labelFr: 'Notifications',
    labelEn: 'Notifications',
    descFr: 'Indicateur discret en bas à droite et alertes d’analyse.',
    descEn: 'Bottom-right non-blocking activity indicator and scan alerts.',
    keywords: 'notifications alertes tâches arrière-plan repli automatique discret',
    tone: 'violet',
    icon: <Bell size={15} />,
  },
  {
    id: 'files',
    group: 'security',
    labelFr: 'Fichiers & versions',
    labelEn: 'Files & versions',
    descFr: 'Sauvegarde automatique opt-in, historique de versions, brouillons et export JSON.',
    descEn: 'Opt-in autosave, local version snapshots, draft recovery and JSON backup.',
    keywords: 'fichiers sauvegarde automatique autosave versions historique brouillons session export import json',
    tone: 'mint',
    icon: <HardDrive size={15} />,
  },
  {
    id: 'shortcuts',
    group: 'security',
    labelFr: 'Raccourcis clavier',
    labelEn: 'Keyboard shortcuts',
    descFr: 'Liste complète et raccourcis personnalisables sans conflit.',
    descEn: 'Full shortcut reference and customizable bindings.',
    keywords: 'raccourcis clavier ctrl palette explorateur sécurité convertir comparer',
    tone: 'slate',
    icon: <Keyboard size={15} />,
  },
  {
    id: 'privacy',
    group: 'security',
    labelFr: 'Confidentialité',
    labelEn: 'Privacy',
    descFr: 'Masquage des chemins, plafond des récents et remise à zéro.',
    descEn: 'Hide file paths, recent files limit and reset.',
    keywords: 'confidentialité chemins récents historique effacer réinitialiser local sans cloud',
    tone: 'mint',
    icon: <Lock size={15} />,
  },
  {
    id: 'performance',
    group: 'security',
    labelFr: 'Performances & index',
    labelEn: 'Performance & index',
    descFr: 'Virtualisation PDF, mémoire et index de recherche local à la demande.',
    descEn: 'PDF virtualization, memory bounds and opt-in local search index.',
    keywords: 'performances mémoire virtualisation indexation recherche locale dossier',
    tone: 'blue',
    icon: <Gauge size={15} />,
  },
  {
    id: 'about',
    group: 'security',
    labelFr: 'À propos & mises à jour',
    labelEn: 'About & updates',
    descFr: 'Vérification des mises à jour signées, version et crédits.',
    descEn: 'Signed update check, version info and credits.',
    keywords: 'à propos version mise à jour update louxos licence',
    tone: 'rose',
    icon: <Info size={15} />,
  },
];

export interface SettingsSidebarNavProps {
  activeSection: SettingsSectionId;
  language: Preferences['language'];
  securityEnabled: boolean;
  onSelectSection: (section: SettingsSectionId) => void;
  onBack: () => void;
}

export function SettingsSidebarNav({
  activeSection,
  language,
  securityEnabled,
  onSelectSection,
  onBack,
}: SettingsSidebarNavProps) {
  const isFr = language === 'fr';
  const overview = SETTINGS_NAV_ITEMS.filter((i) => i.group === 'overview');
  const iface = SETTINGS_NAV_ITEMS.filter((i) => i.group === 'interface');
  const sec = SETTINGS_NAV_ITEMS.filter((i) => i.group === 'security');

  const renderItem = (item: SettingsNavItem) => {
    const active = activeSection === item.id;
    return (
      <button
        key={item.id}
        type="button"
        className={`settings-rail-item ${active ? 'active' : ''}`}
        onClick={() => onSelectSection(item.id)}
      >
        <span className={`settings-rail-icon tone-${item.tone}`}>{item.icon}</span>
        <span className="settings-rail-label">{isFr ? item.labelFr : item.labelEn}</span>
        {item.id === 'security' && (
          <span className={`settings-rail-pill ${securityEnabled ? 'is-on' : ''}`}>
            {securityEnabled ? (isFr ? 'Actif' : 'On') : (isFr ? 'Off' : 'Off')}
          </span>
        )}
      </button>
    );
  };

  return (
    <div className="settings-sidebar-transform">
      <button
        type="button"
        className="settings-back-button"
        onClick={onBack}
        title={isFr ? 'Quitter les paramètres et revenir à l’espace (Échap)' : 'Back to workspace (Esc)'}
      >
        <ArrowLeft size={15} />
        <span>{isFr ? 'Retour à l’espace' : 'Back to workspace'}</span>
      </button>

      <div className="settings-sidebar-scroll" role="navigation" aria-label={isFr ? 'Rubriques des paramètres' : 'Settings sections'}>
        <div className="settings-rail-group">
          {overview.map(renderItem)}
        </div>

        <div className="settings-rail-group">
          <div className="settings-rail-heading">{isFr ? 'INTERFACE & LECTURE' : 'INTERFACE & READING'}</div>
          {iface.map(renderItem)}
        </div>

        <div className="settings-rail-group">
          <div className="settings-rail-heading">{isFr ? 'SÉCURITÉ & SYSTÈME' : 'SECURITY & SYSTEM'}</div>
          {sec.map(renderItem)}
        </div>
      </div>
    </div>
  );
}

export interface SettingsModalProps {
  preferences: Preferences;
  initialSection?: SettingsSectionId;
  activeSection?: SettingsSectionId;
  onSelectSection?: (section: SettingsSectionId) => void;
  onChange: <K extends keyof Preferences>(key: K, value: Preferences[K]) => void;
  onClose: () => void;
  onClearRecents: () => void;
  onResetDefaults: () => void;
  onClearDrafts: () => void;
  onMoveToolbar: (action: ToolbarAction, direction: -1 | 1) => void;
  onToggleToolbar: (action: ToolbarAction) => void;
  onOpenShortcuts: () => void;
  onOpenWindowsDefaults: () => void;
  onOpenReleasePage: () => void;
  onCheckForUpdates: () => Promise<boolean>;
  onOpenIndexedResult: (path: string) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

const SHORTCUT_DEFINITIONS: Array<{ id: string; labelFr: string; labelEn: string; defaultCombo: string }> = [
  { id: 'commandPalette', labelFr: 'Palette de commandes', labelEn: 'Command palette', defaultCombo: 'Ctrl+K' },
  { id: 'openExplorer', labelFr: 'Explorateur de fichiers intégré', labelEn: 'Integrated file explorer', defaultCombo: 'Ctrl+Shift+E' },
  { id: 'inspectSecurity', labelFr: 'Inspecter les contenus cachés', labelEn: 'Inspect hidden content', defaultCombo: 'Ctrl+Shift+Y' },
  { id: 'quickConvert', labelFr: 'Convertir le fichier actif', labelEn: 'Convert active file', defaultCombo: 'Ctrl+Shift+C' },
  { id: 'compareFiles', labelFr: 'Comparer des fichiers', labelEn: 'Compare files', defaultCombo: 'Ctrl+Shift+D' },
];

function SettingsPanels({
  preferences,
  currentSection,
  searchQuery,
  onSelectSection,
  onChange,
  onClose,
  onClearRecents,
  onResetDefaults,
  onClearDrafts,
  onMoveToolbar,
  onToggleToolbar,
  onOpenShortcuts,
  onOpenWindowsDefaults,
  onOpenReleasePage,
  onCheckForUpdates,
  onOpenIndexedResult,
  onExportBackup,
  onImportBackup,
}: SettingsModalProps & { currentSection: SettingsSectionId; searchQuery: string }) {
  const backupInputRef = useRef<HTMLInputElement>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [updateCheckStatus, setUpdateCheckStatus] = useState<'current' | null>(null);
  const [updateError, setUpdateError] = useState('');
  const [checkingUpdates, setCheckingUpdates] = useState(false);
  const [shortcutFeedback, setShortcutFeedback] = useState('');

  const isFr = preferences.language === 'fr';
  const tx = (key: string, fallback?: string) => {
    const value = tLang(preferences.language, key);
    return value === key ? fallback ?? key : value;
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const matchingSections = useMemo(() => {
    if (!normalizedQuery) return null;
    const set = new Set<Exclude<SettingsSectionId, 'all'>>();
    for (const item of SETTINGS_NAV_ITEMS) {
      if (item.id === 'all') continue;
      const haystack = `${item.labelFr} ${item.labelEn} ${item.descFr} ${item.descEn} ${item.keywords}`.toLowerCase();
      if (haystack.includes(normalizedQuery)) set.add(item.id);
    }
    return set;
  }, [normalizedQuery]);

  const showSec = (id: Exclude<SettingsSectionId, 'all'>) => {
    if (matchingSections) return matchingSections.has(id);
    return currentSection === 'all' || currentSection === id;
  };

  const checkUpdates = async () => {
    setCheckingUpdates(true);
    setUpdateError('');
    setUpdateInfo(null);
    setUpdateCheckStatus(null);
    let foundIntegratedUpdate = false;
    try {
      if (isTauri()) {
        foundIntegratedUpdate = await onCheckForUpdates();
        if (!foundIntegratedUpdate) setUpdateCheckStatus('current');
      } else {
        setUpdateInfo(await checkForUpdate(APP_VERSION));
      }
    } catch (error) {
      const fallback = tx('settings.updateError', 'Update check failed.');
      const detail = getUpdateErrorDetail(error);
      setUpdateError(detail ? `${fallback} ${isFr ? 'Détail :' : 'Details:'} ${detail}` : fallback);
      setUpdateInfo(null);
    } finally {
      setCheckingUpdates(false);
    }
    if (foundIntegratedUpdate) onClose();
  };

  const toolbarLabels: Record<ToolbarAction, string> = {
    search: tx('settings.toolbarSearch', 'Search'),
    edit: tx('settings.toolbarEdit', 'Edit'),
    save: tx('settings.toolbarSave', 'Save'),
    print: tx('settings.toolbarPrint', 'Print'),
    info: tx('settings.toolbarInfo', 'File information'),
    group: tx('settings.toolbarGroup', 'Add to group'),
    close: tx('settings.toolbarClose', 'Close file'),
  };

  const toolbarIcons: Record<ToolbarAction, ReactNode> = {
    search: <Search size={14} />,
    edit: <Pencil size={14} />,
    save: <Save size={14} />,
    print: <Printer size={14} />,
    info: <FileSearch size={14} />,
    group: <FolderPlus size={14} />,
    close: <X size={14} />,
  };

  const orderedActions = [
    ...preferences.toolbarOrder,
    ...TOOLBAR_ACTIONS.filter((action) => !preferences.toolbarOrder.includes(action)),
  ];

  const accents: { value: Preferences['accent']; label: string }[] = [
    { value: 'violet', label: 'Violet' },
    { value: 'blue', label: isFr ? 'Bleu' : 'Blue' },
    { value: 'mint', label: isFr ? 'Menthe' : 'Mint' },
    { value: 'rose', label: 'Rose' },
  ];

  const toggleScanCategory = (cat: SecurityScanCategory) => {
    const current = preferences.securityEnabledCategories;
    const next = current.includes(cat) ? current.filter((c) => c !== cat) : [...current, cat];
    onChange('securityEnabledCategories', next);
  };

  const toggleScanFormat = (fmt: string) => {
    const current = preferences.securityEnabledFormats;
    const next = current.includes(fmt) ? current.filter((f) => f !== fmt) : [...current, fmt];
    onChange('securityEnabledFormats', next);
  };

  const updateCustomShortcut = (id: string, combo: string) => {
    const clean = combo.trim();
    const reserved = new Set(['Ctrl+O', 'Ctrl+S', 'Ctrl+P', 'Ctrl+I', 'Ctrl+F', 'Ctrl+W']);
    if (clean && reserved.has(clean)) {
      setShortcutFeedback(isFr ? `Conflit : ${clean} est déjà réservé par une action essentielle.` : `Conflict: ${clean} is reserved.`);
      return;
    }
    const existingOther = Object.entries(preferences.customShortcuts).find(([k, v]) => k !== id && v === clean);
    if (clean && existingOther) {
      setShortcutFeedback(isFr ? `Conflit : ${clean} est déjà attribué à une autre commande.` : `Conflict: ${clean} is already assigned.`);
      return;
    }
    setShortcutFeedback('');
    const next = { ...preferences.customShortcuts };
    if (!clean) delete next[id];
    else next[id] = clean;
    onChange('customShortcuts', next);
  };

  const renderCardHeader = (id: Exclude<SettingsSectionId, 'all'>) => {
    const meta = SETTINGS_NAV_ITEMS.find((item) => item.id === id)!;
    return (
      <div className="chrome-card-heading">
        <span className={`settings-rail-icon tone-${meta.tone}`}>{meta.icon}</span>
        <div className="chrome-card-heading-copy">
          <h3>{isFr ? meta.labelFr : meta.labelEn}</h3>
          {currentSection === 'all' && <p>{isFr ? meta.descFr : meta.descEn}</p>}
        </div>
        {currentSection === 'all' && onSelectSection && (
          <button
            type="button"
            className="chrome-focus-section-btn"
            onClick={() => onSelectSection(id)}
          >
            {isFr ? 'Isoler' : 'Focus'}
          </button>
        )}
      </div>
    );
  };

  const noSearchMatch = matchingSections !== null && matchingSections.size === 0;

  return (
    <div className="chrome-settings-stack">
      {noSearchMatch && (
        <div className="chrome-settings-empty">
          <Search size={20} />
          <strong>{isFr ? `Aucun réglage ne correspond à « ${searchQuery} »` : `No setting matches "${searchQuery}"`}</strong>
          <small>{isFr ? 'Essayez un autre mot-clé comme « thème », « PDF », « sécurité », « raccourcis » ou « sauvegarde ».' : 'Try keywords like "theme", "PDF", "security" or "shortcuts".'}</small>
        </div>
      )}

      {/* Apparence & barre d’outils */}
      {showSec('appearance') && (
        <section className="chrome-settings-block">
          {renderCardHeader('appearance')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.theme', 'Theme')}</strong>
                <small>{tx('settings.themeDesc', 'Choose how Noto looks.')}</small>
              </div>
              <div className="theme-picker">
                <button className={preferences.theme === 'light' ? 'selected' : ''} type="button" onClick={() => onChange('theme', 'light')}>
                  <Sun size={14} />{tx('settings.themeLight', 'Light')}
                </button>
                <button className={preferences.theme === 'dark' ? 'selected' : ''} type="button" onClick={() => onChange('theme', 'dark')}>
                  <Moon size={14} />{tx('settings.themeDark', 'Dark')}
                </button>
                <button className={preferences.theme === 'system' ? 'selected' : ''} type="button" onClick={() => onChange('theme', 'system')}>
                  <Monitor size={14} />{isFr ? 'Système' : 'System'}
                </button>
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.accent', 'Accent color')}</strong>
                <small>{tx('settings.accentDesc', 'Color highlights across the interface.')}</small>
              </div>
              <div className="accent-picker" role="radiogroup" aria-label={tx('settings.accent', 'Accent color')}>
                {accents.map((accent) => (
                  <button
                    className={`accent-swatch accent-${accent.value} ${preferences.accent === accent.value ? 'selected' : ''}`}
                    key={accent.value}
                    type="button"
                    role="radio"
                    aria-checked={preferences.accent === accent.value}
                    title={accent.label}
                    aria-label={accent.label}
                    onClick={() => onChange('accent', accent.value)}
                  />
                ))}
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Densité d’interface' : 'UI density'}</strong>
                <small>{isFr ? 'Espacement des barres, menus et listes.' : 'Spacing across toolbars and lists.'}</small>
              </div>
              <div className="select-wrap">
                <select
                  value={preferences.uiDensity}
                  onChange={(e) => onChange('uiDensity', e.target.value as Preferences['uiDensity'])}
                >
                  <option value="comfortable">{isFr ? 'Confortable' : 'Comfortable'}</option>
                  <option value="compact">{isFr ? 'Compacte' : 'Compact'}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.textSize', 'Text size')}</strong>
                <small>{tx('settings.textSizeDesc', 'Reading comfort.')}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.textSize} aria-label={tx('settings.textSize', 'Text size')} onChange={(event) => onChange('textSize', Number(event.target.value))}>
                  <option value={14}>{isFr ? 'Compacte (14 px)' : 'Compact (14 px)'}</option>
                  <option value={16}>Standard (16 px)</option>
                  <option value={18}>{isFr ? 'Confortable (18 px)' : 'Comfortable (18 px)'}</option>
                  <option value={20}>{isFr ? 'Grande (20 px)' : 'Large (20 px)'}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.compactToolbar', 'Compact toolbar')}</strong>
                <small>{tx('settings.compactToolbarDesc', 'Hide labels to save space.')}</small>
              </div>
              <button className={`toggle ${preferences.compactToolbar ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.compactToolbar} onClick={() => onChange('compactToolbar', !preferences.compactToolbar)}><i /></button>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.sidebarCollapsed', 'Compact sidebar')}</strong>
                <small>{tx('settings.sidebarCollapsedDesc', 'Collapse navigation panel.')}</small>
              </div>
              <button className={`toggle ${preferences.sidebarCollapsed ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.sidebarCollapsed} onClick={() => onChange('sidebarCollapsed', !preferences.sidebarCollapsed)}><i /></button>
            </div>

            <div className="toolbar-customization">
              <div className="toolbar-customization-heading">
                <div>
                  <strong>{tx('settings.toolbarCommands', 'Toolbar commands')}</strong>
                  <small>{tx('settings.toolbarCommandsDesc', 'Hide or reorder them.')}</small>
                </div>
                <span>{isFr ? 'ORDRE & VISIBILITÉ' : 'ORDER & VISIBILITY'}</span>
              </div>
              {orderedActions.map((action, index) => {
                const visible = !preferences.hiddenToolbarActions.includes(action);
                return (
                  <div className={`toolbar-preference-row ${visible ? '' : 'muted'}`} key={action}>
                    <div className="toolbar-order-controls">
                      <button type="button" title={isFr ? 'Monter' : 'Move up'} aria-label={`${isFr ? 'Monter' : 'Move up'} ${toolbarLabels[action]}`} disabled={index === 0} onClick={() => onMoveToolbar(action, -1)}><ArrowUp size={13} /></button>
                      <button type="button" title={isFr ? 'Descendre' : 'Move down'} aria-label={`${isFr ? 'Descendre' : 'Move down'} ${toolbarLabels[action]}`} disabled={index === orderedActions.length - 1} onClick={() => onMoveToolbar(action, 1)}><ArrowDown size={13} /></button>
                    </div>
                    <span className="toolbar-preference-icon">{toolbarIcons[action]}</span>
                    <span className="toolbar-preference-name">{toolbarLabels[action]}</span>
                    <button
                      className={`toggle ${visible ? 'on' : ''}`}
                      type="button"
                      role="switch"
                      aria-checked={visible}
                      aria-label={`${isFr ? (visible ? 'Masquer' : 'Afficher') : (visible ? 'Hide' : 'Show')} ${toolbarLabels[action]}`}
                      onClick={() => onToggleToolbar(action)}
                    >
                      <i />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Général */}
      {showSec('general') && (
        <section className="chrome-settings-block">
          {renderCardHeader('general')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.language', 'Language')}</strong>
                <small>{tx('settings.languageDesc', 'Choose the interface language.')}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.language} aria-label={tx('settings.language', 'Language')} onChange={(event) => onChange('language', event.target.value as Preferences['language'])}>
                  <option value="fr">{tx('settings.languageFr', 'Français')}</option>
                  <option value="en">{tx('settings.languageEn', 'English')}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Vue au démarrage' : 'Startup view'}</strong>
                <small>{isFr ? 'Écran affiché lorsqu’aucun fichier n’est ouvert.' : 'Screen shown when starting without a file.'}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.defaultStartPage} onChange={(e) => onChange('defaultStartPage', e.target.value as Preferences['defaultStartPage'])}>
                  <option value="home">{isFr ? 'Accueil Noto' : 'Home'}</option>
                  <option value="explorer">{isFr ? 'Explorateur de fichiers' : 'File explorer'}</option>
                  <option value="studio">{isFr ? 'Atelier documentaire' : 'Studio'}</option>
                  <option value="last-session">{isFr ? 'Dernière session' : 'Last session'}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>

            <div className="setting-row windows-defaults-row">
              <div className="setting-label">
                <strong>{tx('settings.defaultApps', 'Default apps')}</strong>
                <small>{tx('settings.defaultAppsDesc', 'Windows lets you choose without silent replacement.')}</small>
              </div>
              <button className="secondary-button" type="button" disabled={!isTauri()} onClick={onOpenWindowsDefaults}>
                <Globe2 size={14} /><span>{tx('settings.openWindowsSettings', 'Open Windows Settings')}</span>
              </button>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.immersive', 'Open in immersive from Windows')}</strong>
                <small>{tx('settings.immersiveDesc', 'Open an associated file without navigation.')}</small>
              </div>
              <button className={`toggle ${preferences.immersiveOnFileOpen ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.immersiveOnFileOpen} onClick={() => onChange('immersiveOnFileOpen', !preferences.immersiveOnFileOpen)}><i /></button>
            </div>
          </div>
        </section>
      )}

      {/* Éditeur & Markdown */}
      {showSec('editor') && (
        <section className="chrome-settings-block">
          {renderCardHeader('editor')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.editorFont', 'Editor font')}</strong>
                <small>{tx('settings.editorFontDesc', 'Monospace font size.')}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.editorSize} onChange={(event) => onChange('editorSize', Number(event.target.value))}>
                  <option value={12}>12 px</option>
                  <option value={14}>14 px</option>
                  <option value={16}>16 px</option>
                  <option value={18}>18 px</option>
                  <option value={20}>20 px</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.lineNumbers', 'Line numbers')}</strong>
                <small>{tx('settings.lineNumbersDesc', 'Find your way in the file.')}</small>
              </div>
              <button className={`toggle ${preferences.lineNumbers ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.lineNumbers} onClick={() => onChange('lineNumbers', !preferences.lineNumbers)}><i /></button>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.wordWrap', 'Word wrap')}</strong>
                <small>{tx('settings.wordWrapDesc', 'Wrap long lines.')}</small>
              </div>
              <button className={`toggle ${preferences.wordWrap ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.wordWrap} onClick={() => onChange('wordWrap', !preferences.wordWrap)}><i /></button>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Révéler les caractères Unicode invisibles' : 'Reveal invisible Unicode characters'}</strong>
                <small>{isFr ? 'Signale les espaces sans chasse (ZWSP), contrôles bidirectionnels et étiquettes U+E0000.' : 'Show zero-width and bidirectional control characters.'}</small>
              </div>
              <button className={`toggle ${preferences.showInvisibleChars ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.showInvisibleChars} onClick={() => onChange('showInvisibleChars', !preferences.showInvisibleChars)}><i /></button>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Barre de mise en forme Markdown' : 'Markdown formatting toolbar'}</strong>
                <small>{isFr ? 'Accès rapide aux titres, listes, tableaux et blocs de code en édition.' : 'Quick formatting buttons while editing Markdown.'}</small>
              </div>
              <button className={`toggle ${preferences.markdownToolbar ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.markdownToolbar} onClick={() => onChange('markdownToolbar', !preferences.markdownToolbar)}><i /></button>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Sommaire latéral Markdown' : 'Markdown table of contents'}</strong>
                <small>{isFr ? 'Affiche un sommaire repliable dès que le document comporte plusieurs titres.' : 'Show a collapsible outline for multi-heading Markdown documents.'}</small>
              </div>
              <button className={`toggle ${preferences.markdownShowToc ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.markdownShowToc} onClick={() => onChange('markdownShowToc', !preferences.markdownShowToc)}><i /></button>
            </div>
          </div>
        </section>
      )}

      {/* Lecteur PDF */}
      {showSec('pdf') && (
        <section className="chrome-settings-block">
          {renderCardHeader('pdf')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Défilement par défaut' : 'Default scroll mode'}</strong>
                <small>{isFr ? 'Défilement vertical continu (façon Chrome) ou page par page.' : 'Continuous vertical scrolling or single page.'}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.pdfScrollMode} onChange={(e) => onChange('pdfScrollMode', e.target.value as Preferences['pdfScrollMode'])}>
                  <option value="continuous">{isFr ? 'Continu fluide' : 'Continuous'}</option>
                  <option value="single">{isFr ? 'Page unique' : 'Single page'}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Disposition des pages' : 'Page spread'}</strong>
                <small>{isFr ? 'Une page centrée ou deux pages côte à côte.' : 'Single page or two-page spread.'}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.pdfSpreadMode} onChange={(e) => onChange('pdfSpreadMode', e.target.value as Preferences['pdfSpreadMode'])}>
                  <option value="single">{isFr ? 'Une page' : 'Single page'}</option>
                  <option value="double">{isFr ? 'Deux pages côte à côte' : 'Two-page spread'}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Ajustement du zoom initial' : 'Default zoom fit'}</strong>
                <small>{isFr ? 'Échelle appliquée lors de la première ouverture d’un PDF.' : 'Initial zoom mode for newly opened PDFs.'}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.pdfDefaultFit} onChange={(e) => onChange('pdfDefaultFit', e.target.value as Preferences['pdfDefaultFit'])}>
                  <option value="width">{isFr ? 'Ajuster à la largeur' : 'Fit width'}</option>
                  <option value="page">{isFr ? 'Ajuster à la page entière' : 'Fit page'}</option>
                  <option value="actual">{isFr ? 'Taille réelle (100 %)' : 'Actual size (100%)'}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Fond de lecture PDF' : 'PDF reading background'}</strong>
                <small>{isFr ? 'Ambiance visuelle autour des pages.' : 'Stage theme around pages.'}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.pdfStageTheme} onChange={(e) => onChange('pdfStageTheme', e.target.value as Preferences['pdfStageTheme'])}>
                  <option value="neutral">{isFr ? 'Gris neutre' : 'Neutral gray'}</option>
                  <option value="light">{isFr ? 'Clair' : 'Light'}</option>
                  <option value="sepia">{isFr ? 'Sépia doux' : 'Warm sepia'}</option>
                  <option value="dark">{isFr ? 'Sombre' : 'Dark'}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Volet latéral ouvert par défaut' : 'Default sidebar panel'}</strong>
                <small>{isFr ? 'Choisissez le panneau affiché à l’ouverture d’un PDF.' : 'Choose which panel opens with a PDF.'}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.pdfDefaultSidebar} onChange={(e) => onChange('pdfDefaultSidebar', e.target.value as Preferences['pdfDefaultSidebar'])}>
                  <option value="none">{isFr ? 'Fermé' : 'Closed'}</option>
                  <option value="pages">{isFr ? 'Miniatures de pages' : 'Page thumbnails'}</option>
                  <option value="outline">{isFr ? 'Sommaire' : 'Outline'}</option>
                  <option value="bookmarks">{isFr ? 'Repères' : 'Bookmarks'}</option>
                  <option value="annotations">{isFr ? 'Annotations' : 'Annotations'}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Images & conversions */}
      {showSec('images') && (
        <section className="chrome-settings-block">
          {renderCardHeader('images')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Format d’export image par défaut' : 'Default image export format'}</strong>
                <small>{isFr ? 'Format présélectionné dans le convertisseur et l’Atelier.' : 'Preselected format in Quick Converter and Studio.'}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.imageDefaultExportFormat} onChange={(e) => onChange('imageDefaultExportFormat', e.target.value as Preferences['imageDefaultExportFormat'])}>
                  <option value="png">PNG (sans perte)</option>
                  <option value="jpeg">JPEG</option>
                  <option value="webp">WebP</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Qualité de compression' : 'Compression quality'}</strong>
                <small>{isFr ? 'Utilisée pour les exports JPEG et WebP.' : 'Used for JPEG and WebP exports.'}</small>
              </div>
              <div className="chrome-range-control">
                <input
                  type="range"
                  className="noto-range"
                  min={10}
                  max={100}
                  value={Math.round(preferences.defaultImageQuality * 100)}
                  onChange={(e) => onChange('defaultImageQuality', Number(e.target.value) / 100)}
                />
                <span className="chrome-range-badge">{Math.round(preferences.defaultImageQuality * 100)} %</span>
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Conserver les métadonnées lors des conversions' : 'Keep metadata when converting'}</strong>
                <small>{isFr ? 'Désactivez pour produire des copies épurées lorsque le format le permet.' : 'Disable to strip metadata where supported.'}</small>
              </div>
              <button className={`toggle ${preferences.conversionKeepMetadata ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.conversionKeepMetadata} onClick={() => onChange('conversionKeepMetadata', !preferences.conversionKeepMetadata)}><i /></button>
            </div>
          </div>
        </section>
      )}

      {/* Détection de contenus cachés & sécurité */}
      {showSec('security') && (
        <section className="chrome-settings-block">
          {renderCardHeader('security')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Analyse automatique à l’ouverture' : 'Automatic scan on file open'}</strong>
                <small>{isFr ? 'Exécutée en tâche de fond annulable sans jamais modifier le fichier.' : 'Runs non-blocking in the background without altering files.'}</small>
              </div>
              <button className={`toggle ${preferences.securityAutoAnalyze ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.securityAutoAnalyze} onClick={() => onChange('securityAutoAnalyze', !preferences.securityAutoAnalyze)}><i /></button>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Niveau d’analyse automatique' : 'Default scan depth'}</strong>
                <small>{isFr ? 'Le mode approfondi inspecte davantage de pages et utilise l’OCR local si déjà autorisé.' : 'Deep mode inspects more pages and runs local OCR if consented.'}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.securityDefaultLevel} onChange={(e) => onChange('securityDefaultLevel', e.target.value as Preferences['securityDefaultLevel'])}>
                  <option value="fast">{isFr ? 'Rapide (recommandé à l’ouverture)' : 'Fast (recommended)'}</option>
                  <option value="deep">{isFr ? 'Approfondi' : 'Deep'}</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>

            <div className="settings-chip-section">
              <div className="setting-label">
                <strong>{isFr ? 'Familles de formats analysées automatiquement' : 'Automatically scanned format families'}</strong>
                <small>{isFr ? 'Cliquez pour activer ou exclure une famille de fichiers.' : 'Click to toggle format families.'}</small>
              </div>
              <div className="settings-chip-grid">
                {ALL_SECURITY_FORMATS.map((fmt) => {
                  const active = preferences.securityEnabledFormats.includes(fmt);
                  return (
                    <button
                      key={fmt}
                      type="button"
                      aria-pressed={active}
                      className={`settings-pill-toggle ${active ? 'active' : ''}`}
                      onClick={() => toggleScanFormat(fmt)}
                    >
                      {active && <Check size={12} />}
                      <span>{fmt.toUpperCase()}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="settings-chip-section">
              <div className="setting-label">
                <strong>{isFr ? 'Catégories de détection actives' : 'Active detection categories'}</strong>
                <small>{isFr ? 'Types de dissimulations et d’instructions recherchés localement.' : 'Hidden content and prompt-injection checks.'}</small>
              </div>
              <div className="settings-chip-grid">
                {ALL_SECURITY_CATEGORIES.map((cat) => {
                  const active = preferences.securityEnabledCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      className={`settings-pill-toggle ${active ? 'active' : ''}`}
                      onClick={() => toggleScanCategory(cat)}
                    >
                      {active && <Check size={12} />}
                      <span>{SECURITY_CATEGORY_LABELS[cat]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Journal local des inspections' : 'Local security scan log'}</strong>
                <small>{isFr ? 'Ne stocke que les compteurs et noms de fichiers, jamais leur texte.' : 'Stores only counts and filenames, never document contents.'}</small>
              </div>
              <button className="subtle-button" type="button" onClick={() => clearSecurityHistory()}>
                <Trash2 size={13} /><span>{isFr ? 'Purger le journal' : 'Clear log'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Notifications */}
      {showSec('notifications') && (
        <section className="chrome-settings-block">
          {renderCardHeader('notifications')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Afficher l’indicateur de tâches en arrière-plan' : 'Show background task indicator'}</strong>
                <small>{isFr ? 'Pastille discrète en bas à droite permettant de suivre ou d’annuler une analyse.' : 'Discreet bottom-right pill to track or cancel background tasks.'}</small>
              </div>
              <button className={`toggle ${preferences.notificationsEnabled ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.notificationsEnabled} onClick={() => onChange('notificationsEnabled', !preferences.notificationsEnabled)}><i /></button>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Alerte lorsqu’un contenu caché ou suspect est détecté' : 'Alert when hidden or suspicious content is found'}</strong>
                <small>{isFr ? 'Propose un accès direct au rapport détaillé sans bloquer votre lecture.' : 'Offers direct report access without interrupting reading.'}</small>
              </div>
              <button className={`toggle ${preferences.securityNotificationsEnabled ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.securityNotificationsEnabled} onClick={() => onChange('securityNotificationsEnabled', !preferences.securityNotificationsEnabled)}><i /></button>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Repli automatique des tâches sans alerte' : 'Auto-collapse clean notifications'}</strong>
                <small>{isFr ? 'Masque automatiquement les analyses terminées lorsqu’aucun élément suspect n’est relevé.' : 'Automatically collapses finished scans with no findings.'}</small>
              </div>
              <button className={`toggle ${preferences.notificationsAutoCollapse ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.notificationsAutoCollapse} onClick={() => onChange('notificationsAutoCollapse', !preferences.notificationsAutoCollapse)}><i /></button>
            </div>
          </div>
        </section>
      )}

      {/* Fichiers, sauvegarde automatique & versions */}
      {showSec('files') && (
        <section className="chrome-settings-block">
          {renderCardHeader('files')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Sauvegarde automatique sur disque (opt-in)' : 'Automatic disk save (opt-in)'}</strong>
                <small>{isFr ? 'Désactivée par défaut pour ne jamais modifier un fichier sans action volontaire.' : 'Off by default so originals are never modified silently.'}</small>
              </div>
              <button className={`toggle ${preferences.autoSaveEnabled ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.autoSaveEnabled} onClick={() => onChange('autoSaveEnabled', !preferences.autoSaveEnabled)}><i /></button>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Intervalle de sauvegarde automatique' : 'Autosave interval'}</strong>
                <small>{isFr ? 'Délai après la dernière frappe lorsque l’option est active.' : 'Idle delay before saving when autosave is enabled.'}</small>
              </div>
              <div className="select-wrap">
                <select disabled={!preferences.autoSaveEnabled} value={preferences.autoSaveDelaySec} onChange={(e) => onChange('autoSaveDelaySec', Number(e.target.value) as AutoSaveDelaySec)}>
                  <option value={5}>5 s</option>
                  <option value={15}>15 s</option>
                  <option value={30}>30 s</option>
                  <option value={60}>60 s</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? 'Historique local de versions (fichiers texte)' : 'Local version history (text files)'}</strong>
                <small>{isFr ? 'Conserve des instantanés locaux restaurables lors de vos enregistrements.' : 'Keep bounded local snapshots when saving text files.'}</small>
              </div>
              <button className={`toggle ${preferences.versionHistoryEnabled ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.versionHistoryEnabled} onClick={() => onChange('versionHistoryEnabled', !preferences.versionHistoryEnabled)}><i /></button>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{isFr ? `Nombre maximal de versions (${preferences.versionHistoryMaxEntries})` : `Max snapshots per file (${preferences.versionHistoryMaxEntries})`}</strong>
                <small>{isFr ? 'Les plus anciennes versions sont purgées automatiquement au-delà de ce seuil.' : 'Oldest snapshots are pruned automatically.'}</small>
              </div>
              <div className="draft-retention-actions">
                <div className="select-wrap">
                  <select disabled={!preferences.versionHistoryEnabled} value={preferences.versionHistoryMaxEntries} onChange={(e) => onChange('versionHistoryMaxEntries', Number(e.target.value))}>
                    <option value={5}>5</option>
                    <option value={15}>15</option>
                    <option value={30}>30</option>
                  </select>
                  <ChevronDown size={14} />
                </div>
                <button className="subtle-button" type="button" onClick={() => clearAllVersionSnapshots()}>
                  <Trash2 size={13} /><span>{tx('settings.clear', 'Clear')}</span>
                </button>
              </div>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.restoreSession', 'Restore desktop session')}</strong>
                <small>{tx('settings.restoreSessionDesc', 'Keep open tab paths on this device without storing content.')}</small>
              </div>
              <button className={`toggle ${preferences.restoreSession ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.restoreSession} onClick={() => onChange('restoreSession', !preferences.restoreSession)}><i /></button>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.draftRecovery', 'Local draft recovery')}</strong>
                <small>{tx('settings.draftRecoveryDesc', 'Save unsaved text edits locally. Off by default; turning it off clears drafts after confirmation.')}</small>
              </div>
              <button className={`toggle ${preferences.draftRecoveryEnabled ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.draftRecoveryEnabled} onClick={() => onChange('draftRecoveryEnabled', !preferences.draftRecoveryEnabled)}><i /></button>
            </div>

            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.draftRetention', 'Draft retention')}</strong>
                <small>{tx('settings.draftRetentionDesc', 'Older drafts are removed on next access.')}</small>
              </div>
              <div className="draft-retention-actions">
                <div className="select-wrap">
                  <select disabled={!preferences.draftRecoveryEnabled} value={preferences.draftRetentionDays} onChange={(event) => onChange('draftRetentionDays', Number(event.target.value) as Preferences['draftRetentionDays'])}>
                    <option value={1}>{isFr ? '1 jour' : '1 day'}</option>
                    <option value={7}>{isFr ? '7 jours' : '7 days'}</option>
                    <option value={30}>{isFr ? '30 jours' : '30 days'}</option>
                  </select>
                  <ChevronDown size={14} />
                </div>
                <button className="subtle-button" type="button" onClick={onClearDrafts}>
                  <Trash2 size={13} /><span>{tx('settings.clear', 'Clear')}</span>
                </button>
              </div>
            </div>

            <div className="setting-row backup-setting-row">
              <div className="setting-label">
                <strong>{tx('settings.backup', 'Local backup')}</strong>
                <small>{tx('settings.backupDesc', 'Export or import groups and settings; paths included, never file contents.')}</small>
              </div>
              <div className="backup-buttons">
                <button className="secondary-button" type="button" onClick={onExportBackup}>
                  <Download size={13} /><span>{tx('settings.export', 'Export')}</span>
                </button>
                <button className="secondary-button" type="button" onClick={() => backupInputRef.current?.click()}>
                  <Upload size={13} /><span>{tx('settings.import', 'Import')}</span>
                </button>
                <input
                  ref={backupInputRef}
                  className="visually-hidden"
                  type="file"
                  accept="application/json,.json"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) onImportBackup(file);
                  }}
                  aria-label={isFr ? 'Choisir une sauvegarde Noto à importer' : 'Choose a Noto backup to import'}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Raccourcis clavier */}
      {showSec('shortcuts') && (
        <section className="chrome-settings-block">
          {renderCardHeader('shortcuts')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.shortcuts', 'Keyboard shortcuts')}</strong>
                <small>{tx('settings.shortcutsDesc', 'Show the quick commands list.')}</small>
              </div>
              <button className="secondary-button" type="button" onClick={onOpenShortcuts}>
                <Keyboard size={14} /><span>{tx('settings.view', 'View')}</span>
              </button>
            </div>
            {shortcutFeedback && <p className="noto-inline-alert" role="alert">{shortcutFeedback}</p>}
            {SHORTCUT_DEFINITIONS.map((sc) => (
              <div key={sc.id} className="setting-row">
                <div className="setting-label">
                  <strong>{isFr ? sc.labelFr : sc.labelEn}</strong>
                  <small>{isFr ? `Par défaut : ${sc.defaultCombo}` : `Default: ${sc.defaultCombo}`}</small>
                </div>
                <input
                  type="text"
                  className="shortcut-custom-input"
                  value={preferences.customShortcuts[sc.id] ?? sc.defaultCombo}
                  onChange={(e) => updateCustomShortcut(sc.id, e.target.value)}
                  aria-label={isFr ? sc.labelFr : sc.labelEn}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Confidentialité & données locales */}
      {showSec('privacy') && (
        <section className="chrome-settings-block">
          {renderCardHeader('privacy')}
          <div className="chrome-settings-card">
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.recentLimit', 'Recent files limit')}</strong>
                <small>{tx('settings.recentLimitDesc', 'Local limit for the recents list.')}</small>
              </div>
              <div className="select-wrap">
                <select value={preferences.recentLimit} onChange={(event) => onChange('recentLimit', Number(event.target.value) as Preferences['recentLimit'])}>
                  <option value={4}>4</option>
                  <option value={8}>8</option>
                  <option value={12}>12</option>
                  <option value={20}>20</option>
                </select>
                <ChevronDown size={14} />
              </div>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.hidePaths', 'Hide paths')}</strong>
                <small>{tx('settings.hidePathsDesc', 'Replace visible paths with a discreet label.')}</small>
              </div>
              <button className={`toggle ${preferences.hidePaths ? 'on' : ''}`} type="button" role="switch" aria-checked={preferences.hidePaths} onClick={() => onChange('hidePaths', !preferences.hidePaths)}><i /></button>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.localHistory', 'Local history')}</strong>
                <small>{tx('settings.localHistoryDesc', 'Clear the recent files list.')}</small>
              </div>
              <button className="subtle-button" type="button" onClick={onClearRecents}>
                <RotateCcw size={14} /><span>{tx('settings.clear', 'Clear')}</span>
              </button>
            </div>
            <div className="setting-row">
              <div className="setting-label">
                <strong>{tx('settings.reset', 'Settings')}</strong>
                <small>{tx('settings.resetDesc', 'Restore the default visual and editor settings.')}</small>
              </div>
              <button className="subtle-button" type="button" onClick={onResetDefaults}>
                <RotateCcw size={14} /><span>{tx('settings.resetAll', 'Restore all')}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Performances & indexation */}
      {showSec('performance') && (
        <section className="chrome-settings-block">
          {renderCardHeader('performance')}
          <div className="chrome-settings-card chrome-settings-card-padded">
            <div className="settings-inline-note">
              <Sparkles size={15} />
              <span>
                {isFr
                  ? 'Les fichiers texte volumineux basculent en lecture progressive par blocs de 1 Mo et le lecteur PDF virtualise automatiquement les pages hors écran.'
                  : 'Large text files stream in 1 MB chunks and the PDF viewer virtualizes off-screen pages.'}
              </span>
            </div>
            <LocalSearchPanel language={preferences.language} hidePaths={preferences.hidePaths} onOpenFile={onOpenIndexedResult} />
          </div>
        </section>
      )}

      {/* À propos & mises à jour */}
      {showSec('about') && (
        <section className="chrome-settings-block">
          {renderCardHeader('about')}
          <div className="chrome-settings-card">
            <div className="setting-row update-setting-row">
              <div className="setting-label">
                <strong>{tx('settings.updates', 'Updates')}</strong>
                <small>
                  {isTauri()
                    ? (isFr
                        ? 'Noto vérifie discrètement les versions stables au démarrage. Le téléchargement ne commence qu’avec votre accord et la signature est contrôlée avant installation ; aucun document ni chemin n’est transmis.'
                        : 'Noto quietly checks for stable releases at startup. Downloads begin only with your approval, and the signature is checked before installation; no document or file path is sent.')
                    : (isFr
                        ? 'Cette version web ne peut pas installer l’application Windows. Elle peut vérifier la version stable et ouvrir les téléchargements officiels, sans rien installer.'
                        : 'This web version cannot install the Windows app. It can check the stable version and open official downloads, but cannot install anything.')}
                </small>
              </div>
              <button className="secondary-button update-check-button" type="button" disabled={checkingUpdates} onClick={() => void checkUpdates()}>
                <RotateCcw size={13} className={checkingUpdates ? 'spin' : ''} />
                <span className="update-check-button-label">
                  {checkingUpdates ? (isFr ? 'Vérification…' : 'Checking…') : tx('settings.checkUpdates', 'Check for updates')}
                </span>
              </button>
            </div>
            {isTauri() && updateCheckStatus === 'current' && (
              <div className="update-check-result" role="status">
                <span>{isFr ? `Noto est à jour · v${APP_VERSION}` : `Noto is up to date · v${APP_VERSION}`}</span>
              </div>
            )}
            {!isTauri() && updateInfo && (
              <div className={`update-check-result ${updateInfo.isNewer ? 'available' : ''}`} role="status">
                <span>
                  {updateInfo.isNewer
                    ? `${tx('settings.updateAvailable', 'An update is available')} · v${updateInfo.latestVersion}`
                    : `${tx('settings.upToDate', 'Noto is up to date')} · v${updateInfo.currentVersion}`}
                </span>
                {updateInfo.isNewer && (
                  <button className="text-link" type="button" onClick={onOpenReleasePage}>
                    {isFr ? 'Page des téléchargements' : 'Open downloads'} <span>→</span>
                  </button>
                )}
              </div>
            )}
            {updateError && <div className="update-check-error" role="status">{updateError}</div>}

            <div className="chrome-about-thanks">
              <div className="thanks-card">
                <span className="thanks-icon" aria-hidden="true"><Heart size={16} /></span>
                <div className="thanks-copy">
                  <strong>{tx('settings.thanksTitle', 'Noto by Louxos')} · v{APP_VERSION}</strong>
                  <p>{tx('settings.thanksText', 'Noto is imagined and developed by Louis — Louxos, founder of Louxos Corporation, with the Louxos Corporation collective.')}</p>
                  <div className="thanks-links">
                    <a href="https://louxos-corporation.netlify.app" target="_blank" rel="noreferrer">{tx('settings.thanksLink', 'louxos-corporation.netlify.app')}</a>
                    <span aria-hidden="true">·</span>
                    <a href="https://louxos-corporation.netlify.app/#equipe" target="_blank" rel="noreferrer">{tx('settings.thanksTeam', 'Meet the team')}</a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="settings-privacy">
        <ShieldCheck size={15} />
        <span>{tx('settings.privacy', 'Your documents stay on this device.')} · Noto v{APP_VERSION}</span>
      </div>
    </div>
  );
}

/**
 * Vue pleine page des Paramètres (inspirée de Google Chrome / Linear),
 * intégrée directement dans l’espace de travail pendant que la barre latérale
 * principale affiche les rubriques de navigation.
 */
export function SettingsWorkspace(props: SettingsModalProps) {
  const { preferences, activeSection = 'all', onSelectSection, onClose } = props;
  const [searchQuery, setSearchQuery] = useState('');
  const isFr = preferences.language === 'fr';
  const activeMeta = SETTINGS_NAV_ITEMS.find((i) => i.id === activeSection) ?? SETTINGS_NAV_ITEMS[0];

  return (
    <div className="chrome-settings-page">
      <div className="chrome-settings-sticky-bar">
        <div className="chrome-settings-search">
          <Search size={16} className="chrome-search-icon" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              isFr
                ? 'Rechercher un paramètre (thème, PDF, contenus cachés, raccourcis, sauvegarde…)'
                : 'Search settings (theme, PDF, hidden content, shortcuts, backup…)'
            }
            aria-label={isFr ? 'Rechercher un paramètre' : 'Search settings'}
          />
          {searchQuery && (
            <button
              type="button"
              className="chrome-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label={isFr ? 'Effacer la recherche' : 'Clear search'}
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      <div className="chrome-settings-container">
        <header className="chrome-settings-hero">
          <div className="chrome-settings-hero-title">
            <span className={`settings-rail-icon is-large tone-${activeMeta.tone}`}>{activeMeta.icon}</span>
            <div>
              <h2>{searchQuery.trim() ? (isFr ? `Résultats pour « ${searchQuery.trim()} »` : `Results for "${searchQuery.trim()}"`) : (isFr ? activeMeta.labelFr : activeMeta.labelEn)}</h2>
              <p>{searchQuery.trim() ? (isFr ? 'Filtrage instantané dans toutes les rubriques' : 'Instant filtering across all sections') : (isFr ? activeMeta.descFr : activeMeta.descEn)}</p>
            </div>
          </div>
          <div className="chrome-settings-hero-actions">
            {activeSection !== 'all' && !searchQuery.trim() && onSelectSection && (
              <button type="button" className="secondary-button" onClick={() => onSelectSection('all')}>
                <LayoutGrid size={14} />
                <span>{isFr ? 'Tout afficher' : 'Show all'}</span>
              </button>
            )}
            <button type="button" className="secondary-button" onClick={onClose}>
              <ArrowLeft size={14} />
              <span>{isFr ? 'Fermer les paramètres' : 'Close settings'}</span>
            </button>
          </div>
        </header>

        <SettingsPanels
          {...props}
          currentSection={activeSection}
          searchQuery={searchQuery}
          onSelectSection={onSelectSection}
        />
      </div>
    </div>
  );
}

/**
 * Conteneur autonome préservé pour les tests unitaires isolés (`WorkspaceTools.test.tsx`, `EvolutionFeatures.test.tsx`).
 */
export function SettingsModal(props: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSectionId>(props.initialSection ?? 'all');
  const [searchQuery, setSearchQuery] = useState('');
  const isFr = props.preferences.language === 'fr';

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) props.onClose(); }}>
      <section className="settings-modal settings-modal-wide" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <header className="settings-header">
          <div>
            <span className="settings-icon"><Settings2 size={17} /></span>
            <div>
              <h2 id="settings-title">{isFr ? 'Paramètres' : 'Settings'}</h2>
              <p>{isFr ? 'Personnalisez votre espace local.' : 'Make Noto yours.'}</p>
            </div>
          </div>
          <div className="settings-header-actions">
            <div className="settings-search-box">
              <Search size={14} />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={isFr ? 'Rechercher…' : 'Search…'}
                aria-label={isFr ? 'Rechercher un paramètre' : 'Search settings'}
              />
            </div>
            <button className="icon-action" type="button" title={isFr ? 'Fermer' : 'Close'} aria-label={isFr ? 'Paramètres' : 'Settings'} onClick={props.onClose}>
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="settings-layout-grid">
          <nav className="settings-sidebar-nav" aria-label={isFr ? 'Catégories de paramètres' : 'Settings categories'}>
            {SETTINGS_NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`settings-nav-btn ${section === item.id ? 'active' : ''}`}
                onClick={() => setSection(item.id)}
              >
                <span className={`settings-rail-icon tone-${item.tone}`}>{item.icon}</span>
                <span>{isFr ? item.labelFr : item.labelEn}</span>
              </button>
            ))}
          </nav>

          <div className="settings-body chrome-modal-body">
            <SettingsPanels
              {...props}
              currentSection={section}
              searchQuery={searchQuery}
              onSelectSection={setSection}
            />
          </div>
        </div>
      </section>
    </div>
  );
}
