import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  ChevronDown,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Info,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  CONFIDENCE_LABELS,
  FINDING_STATE_LABELS,
  formatSecurityReportHtml,
  formatSecurityReportMarkdown,
  formatSecurityReportPdf,
  formatSecurityReportPlainText,
  revealHiddenSegments,
  SECURITY_CATEGORY_LABELS,
  SEVERITY_LABELS,
  type SecurityAnalysisReport,
  type SecurityCategory,
  type SecurityLocation,
} from '../lib/docSecurity';
import { saveBinaryCopy } from '../lib/fileOperations';

export interface SecurityReportDialogProps {
  report: SecurityAnalysisReport;
  busy?: boolean;
  onClose: () => void;
  onRerunDeep?: () => void;
  onIgnoreSession?: () => void;
  onOpenSettings?: () => void;
  onJumpToLocation?: (location: SecurityLocation) => void;
  onNotify?: (message: string) => void;
  /** Préférence « caractères invisibles » du document (thème révélé dans l’éditeur). */
  revealInDocument?: boolean;
  /** Bascule la préférence d’affichage des caractères invisibles dans l’éditeur. */
  onToggleReveal?: () => void;
}

const COVERAGE_LABELS: Record<SecurityAnalysisReport['coverage'], string> = {
  detailed: 'Inspection détaillée',
  structural: 'Inspection partielle',
  'metadata-only': 'Métadonnées seules',
  unsupported: 'Format non inspecté',
};

function stripExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

/** Extrait du rapport : jetons `[ZWSP]` surlignés quand la révélation est active. */
function ExcerptView({ text, revealed }: { text: string; revealed: boolean }) {
  if (!revealed) {
    return <pre className="security-finding-excerpt">{text || '(extrait vide)'}</pre>;
  }
  return (
    <pre className="security-finding-excerpt is-revealed">
      {revealHiddenSegments(text).map((segment, index) => (
        segment.badge
          ? <mark key={index} className="hidden-char-token">{segment.badge}</mark>
          : <span key={index}>{segment.text}</span>
      ))}
      {!text && '(extrait vide)'}
    </pre>
  );
}

export function SecurityReportDialog({
  report,
  busy = false,
  onClose,
  onRerunDeep,
  onIgnoreSession,
  onOpenSettings,
  onJumpToLocation,
  onNotify,
  revealInDocument,
  onToggleReveal,
}: SecurityReportDialogProps) {
  const [stateFilter, setStateFilter] = useState<'all' | 'notable' | 'confirmed'>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | SecurityCategory>('all');
  const [showMethodology, setShowMethodology] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [localReveal, setLocalReveal] = useState(false);
  const [exporting, setExporting] = useState(false);

  const revealActive = revealInDocument ?? localReveal;
  const toggleReveal = () => {
    if (onToggleReveal) onToggleReveal();
    else setLocalReveal((value) => !value);
  };

  const presentCategories = useMemo(() => {
    const set = new Set<SecurityCategory>();
    for (const f of report.findings) set.add(f.category);
    return [...set];
  }, [report.findings]);

  const filteredFindings = useMemo(() => {
    return report.findings.filter((f) => {
      if (stateFilter === 'notable' && f.severity === 'info' && f.state !== 'suspicious') return false;
      if (stateFilter === 'confirmed' && f.state !== 'confirmed') return false;
      if (categoryFilter !== 'all' && f.category !== categoryFilter) return false;
      return true;
    });
  }, [categoryFilter, report.findings, stateFilter]);

  const hiddenTokenCount = useMemo(() => {
    let count = 0;
    for (const finding of filteredFindings) {
      for (const segment of revealHiddenSegments(finding.excerpt)) {
        if (segment.badge) count += 1;
      }
    }
    return count;
  }, [filteredFindings]);

  const hasAlerts = report.findings.some((f) => f.severity !== 'info' || f.state === 'suspicious');
  const notableCount = report.findings.filter((f) => f.severity !== 'info' || f.state === 'suspicious').length;
  const confirmedCount = report.findings.filter((f) => f.state === 'confirmed').length;

  const toggleExpanded = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const copySummary = async () => {
    const lines = [
      `Inspection des contenus cachés — ${report.fileName}`,
      report.prudentConclusion,
      report.findings.length === 0
        ? 'Aucun signalement.'
        : report.findings.map((f) => `• [${SEVERITY_LABELS[f.severity]}] ${f.title} — ${f.location.label}`).join('\n'),
    ].join('\n');
    try {
      if (!navigator.clipboard?.writeText) throw new Error('clipboard indisponible');
      await navigator.clipboard.writeText(lines);
      onNotify?.('Résumé de l’inspection copié.');
    } catch {
      onNotify?.('Impossible de copier le résumé.');
    }
  };

  const exportReport = async (format: 'md' | 'txt' | 'html' | 'pdf') => {
    setExporting(true);
    try {
      const base = `${stripExt(report.fileName)}-inspection`;
      let bytes: Uint8Array;
      if (format === 'md') {
        bytes = new TextEncoder().encode(formatSecurityReportMarkdown(report));
      } else if (format === 'txt') {
        bytes = new TextEncoder().encode(formatSecurityReportPlainText(report));
      } else if (format === 'html') {
        bytes = new TextEncoder().encode(formatSecurityReportHtml(report));
      } else {
        bytes = await formatSecurityReportPdf(report);
      }
      const saved = await saveBinaryCopy(bytes, `${base}.${format}`, format);
      if (saved) onNotify?.(`Rapport enregistré : ${saved}`);
    } catch (error) {
      onNotify?.(error instanceof Error ? error.message : 'Export du rapport impossible.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="security-report-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card security-report-modal">
        <header className="modal-header security-report-header">
          <div className="modal-header-main">
            <span className={`modal-header-mark ${hasAlerts ? 'is-warning' : 'is-clean'}`}>
              {hasAlerts ? <ShieldAlert size={18} /> : <ShieldCheck size={18} />}
            </span>
            <div className="modal-header-copy">
              <h2 id="security-report-title">Inspection — {report.fileName}</h2>
              <span className="security-meta-caption">
                {COVERAGE_LABELS[report.coverage]} · Mode {report.level === 'deep' ? 'approfondi' : 'rapide'} · {report.durationMs} ms
              </span>
            </div>
          </div>
          <div className="security-report-head-actions">
            <button
              type="button"
              className={`security-reveal-button ${revealActive ? 'is-on' : ''}`}
              aria-pressed={revealActive}
              title="Rendre visibles tous les contenus cachés : détails complets, caractères invisibles surlignés et, dans l’éditeur, chaque emplacement concerné"
              onClick={toggleReveal}
            >
              <Eye size={14} />
              <span>{revealActive ? 'Masquer' : 'Tout révéler'}</span>
              {!revealActive && hiddenTokenCount > 0 && <span className="security-reveal-count">{hiddenTokenCount}</span>}
            </button>
            <button
              type="button"
              className={`icon-action ${showMethodology ? 'is-active' : ''}`}
              aria-pressed={showMethodology}
              aria-label="Méthodes et limites de l’analyse"
              title="Méthodes exécutées & limites"
              onClick={() => setShowMethodology((v) => !v)}
            >
              <Info size={17} />
            </button>
            {onOpenSettings && (
              <button
                type="button"
                className="icon-action"
                aria-label="Paramètres d’analyse"
                title="Paramètres d’analyse"
                onClick={onOpenSettings}
              >
                <SlidersHorizontal size={17} />
              </button>
            )}
            <button type="button" className="icon-action" onClick={onClose} title="Fermer (Échap)" aria-label="Fermer le rapport">
              <X size={18} />
            </button>
          </div>
        </header>

        <div className="modal-body security-report-body">
          <section className={`security-summary-box ${hasAlerts ? 'has-alerts' : 'is-clean'}`}>
            <div className="security-summary-copy">
              <p className="security-conclusion-line">{report.prudentConclusion}</p>
              <p className="security-coverage-line">Portée : {report.coverageSummary}</p>
            </div>
            {report.level === 'fast' && onRerunDeep && (
              <div className="security-summary-actions">
                <button type="button" className="secondary-button" disabled={busy} onClick={onRerunDeep}>
                  <RefreshCw size={13} className={busy ? 'spin' : ''} />
                  <span>{busy ? 'Analyse en cours…' : 'Mode approfondi'}</span>
                </button>
              </div>
            )}
          </section>

          {showMethodology && (
            <div className="security-methodology-panel">
              <div>
                <h3>Contrôles exécutés</h3>
                <ul>
                  {report.methodsExecuted.map((m) => <li key={m}>{m}</li>)}
                </ul>
                {report.zonesInspected.length > 0 && (
                  <>
                    <h3>Zones inspectées</h3>
                    <ul>
                      {report.zonesInspected.map((z) => <li key={z}>{z}</li>)}
                    </ul>
                  </>
                )}
              </div>
              <div>
                <h3>Limites connues</h3>
                <ul>
                  {report.knownLimits.length > 0
                    ? report.knownLimits.map((l) => <li key={l}>{l}</li>)
                    : <li>Aucune limite technique particulière relevée sur cet échantillon.</li>}
                </ul>
              </div>
            </div>
          )}

          {report.findings.length > 0 && (
            <div className="security-filter-bar">
              <div className="segmented" role="group" aria-label="Filtrer par qualification">
                <button
                  type="button"
                  className={stateFilter === 'all' ? 'is-active' : ''}
                  onClick={() => setStateFilter('all')}
                >
                  Tous ({report.findings.length})
                </button>
                <button
                  type="button"
                  className={stateFilter === 'notable' ? 'is-active' : ''}
                  onClick={() => setStateFilter('notable')}
                >
                  À vérifier ({notableCount})
                </button>
                <button
                  type="button"
                  className={stateFilter === 'confirmed' ? 'is-active' : ''}
                  onClick={() => setStateFilter('confirmed')}
                >
                  Confirmés ({confirmedCount})
                </button>
              </div>

              <div className="security-category-select">
                <span>Catégorie</span>
                <div className="select-wrap">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as 'all' | SecurityCategory)}
                  >
                    <option value="all">Toutes</option>
                    {presentCategories.map((cat) => (
                      <option key={cat} value={cat}>{SECURITY_CATEGORY_LABELS[cat]}</option>
                    ))}
                  </select>
                  <ChevronDown size={13} />
                </div>
              </div>
            </div>
          )}

          <div className={`security-findings-list ${revealActive ? 'is-revealed' : ''}`}>
            {filteredFindings.length === 0 ? (
              <div className="security-empty-state">
                <ShieldCheck size={22} />
                <p>
                  {report.findings.length === 0
                    ? 'Aucun contenu caché, caractère invisible suspect ou instruction détournée n’a été relevé dans les zones inspectées.'
                    : 'Aucun signalement ne correspond aux filtres sélectionnés.'}
                </p>
              </div>
            ) : (
              filteredFindings.map((finding) => {
                const canJump = Boolean(onJumpToLocation && (finding.location.page || finding.location.line));
                const expanded = revealActive || expandedIds.has(finding.id);
                return (
                  <article key={finding.id} className={`security-finding-card sev-${finding.severity} ${expanded ? 'is-expanded' : ''}`}>
                    <header className="security-finding-header">
                      <div className="security-finding-title-col">
                        <div className="security-finding-badges">
                          <span className={`security-badge sev-badge-${finding.severity}`}>
                            {SEVERITY_LABELS[finding.severity]}
                          </span>
                          <span className={`security-badge state-badge-${finding.state}`}>
                            {FINDING_STATE_LABELS[finding.state]}
                          </span>
                        </div>
                        <h3>{finding.title}</h3>
                      </div>
                      <div className="security-finding-loc">
                        <span className="security-loc-pill">{finding.location.label}</span>
                        {canJump && (
                          <button
                            type="button"
                            className="icon-action"
                            title="Aller à l’emplacement"
                            aria-label={`Aller à l’emplacement : ${finding.location.label}`}
                            onClick={() => onJumpToLocation?.(finding.location)}
                          >
                            <ArrowUpRight size={15} />
                          </button>
                        )}
                        {!revealActive && (
                          <button
                            type="button"
                            className="icon-action security-finding-expand"
                            aria-expanded={expanded}
                            aria-label={expanded ? 'Masquer le détail' : 'Afficher le détail'}
                            title={expanded ? 'Masquer le détail' : 'Afficher le détail'}
                            onClick={() => toggleExpanded(finding.id)}
                          >
                            <ChevronDown size={16} />
                          </button>
                        )}
                      </div>
                    </header>

                    {expanded && (
                      <div className="security-finding-detail">
                        <div className="security-finding-badges is-detail">
                          <span className="security-badge is-category">{SECURITY_CATEGORY_LABELS[finding.category]}</span>
                          <span className="security-badge">Confiance : {CONFIDENCE_LABELS[finding.confidence]}</span>
                        </div>
                        <ExcerptView text={finding.excerpt} revealed={revealActive} />
                        <p className="security-finding-reason"><strong>Constat :</strong> {finding.reason}</p>
                        <p className="security-finding-explanation">{finding.explanation}</p>
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>

        <footer className="modal-footer security-report-footer">
          <div className="security-export-group">
            <span className="security-export-label"><Download size={13} /> Export :</span>
            <button type="button" className="ghost-button small-button" title="Copier le résumé de l’inspection" onClick={() => void copySummary()}>
              <Copy size={12} /> <span>Copier</span>
            </button>
            <button type="button" className="ghost-button small-button" disabled={exporting} title="Exporter en Markdown" onClick={() => void exportReport('md')}>
              <FileText size={12} /> <span>.md</span>
            </button>
            <button type="button" className="ghost-button small-button" disabled={exporting} title="Exporter en texte" onClick={() => void exportReport('txt')}>
              <FileSpreadsheet size={12} /> <span>.txt</span>
            </button>
            <button type="button" className="ghost-button small-button" disabled={exporting} title="Exporter en HTML" onClick={() => void exportReport('html')}>
              <FileCode2 size={12} /> <span>.html</span>
            </button>
            <button type="button" className="ghost-button small-button" disabled={exporting} title="Exporter en PDF" onClick={() => void exportReport('pdf')}>
              <FileText size={12} /> <span>.pdf</span>
            </button>
          </div>
          <div className="security-footer-actions">
            {onIgnoreSession && report.findings.length > 0 && (
              <button type="button" className="ghost-button small-button" onClick={onIgnoreSession}>
                <EyeOff size={12} />
                <span>Ignorer</span>
              </button>
            )}
            <button type="button" className="primary-button" onClick={onClose}>
              Fermer
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
