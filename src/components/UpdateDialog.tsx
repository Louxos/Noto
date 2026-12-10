import { ArrowDownToLine, BadgeCheck, CircleAlert, Circle, Download, LoaderCircle, PackageCheck, ShieldCheck, Sparkles, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { tLang, type Language } from '../lib/i18n';
import type { Update } from '@tauri-apps/plugin-updater';

export type UpdatePhase = 'available' | 'downloading' | 'installing' | 'done' | 'error';

export function formatUpdateBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes < 1_024) return `${Math.floor(bytes)} B`;
  const units = ['KB', 'MB', 'GB'];
  let value = bytes / 1_024;
  let unit = units[0];
  for (let index = 1; value >= 1_024 && index < units.length; index += 1) {
    value /= 1_024;
    unit = units[index];
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${unit}`;
}

type StepStatus = 'done' | 'active' | 'pending';

/** Étapes du flux de mise à jour, toujours affichées dans l’ordre. */
const UPDATE_STEPS = [
  { id: 'download', titleKey: 'update.steps.titles.download', icon: Download },
  { id: 'verify', titleKey: 'update.steps.titles.verify', icon: ShieldCheck },
  { id: 'install', titleKey: 'update.steps.titles.install', icon: PackageCheck },
  { id: 'finished', titleKey: 'update.steps.titles.finished', icon: BadgeCheck },
] as const;

/**
 * État de chaque étape selon la phase du flux. Les étapes déjà réalisées
 * s’affichent cochées, l’étape courante s’affiche active, le reste en attente —
 * le popup indique toujours à quelle étape on en est, sans inventer un
 * état terminé qui n’a pas été atteint.
 */
export function stepStatus(
  phase: UpdatePhase,
  downloadCompleted: boolean,
  index: number,
): StepStatus {
  if (phase === 'done') return 'done';
  if (phase === 'error') return index === 0 && downloadCompleted ? 'done' : 'pending';
  if (phase === 'downloading') return index === 0 ? 'active' : 'pending';
  if (phase === 'installing') return index === 0 ? 'done' : index === 1 ? 'active' : 'pending';
  return 'pending';
}

/**
 * Toutes les clés d’interface du popup. Le test de conformité vérifie en
 * permanence que chacune existe dans `src/i18n/fr.json` et `src/i18n/en.json`
 * et que les deux langues sont couvertes — toute chaîne ajoutée en dur ou
 * une clé manquante fait échouer la vérification.
 */
export const UPDATE_I18N_KEYS = [
  'update.eyebrow',
  'update.close',
  'update.title.available',
  'update.title.downloading',
  'update.title.installing',
  'update.title.done',
  'update.title.error',
  'update.version.installed',
  'update.version.new',
  'update.version.stable',
  'update.steps.ariaLabel',
  'update.steps.titles.download',
  'update.steps.titles.verify',
  'update.steps.titles.install',
  'update.steps.titles.finished',
  'update.steps.states.done',
  'update.steps.states.active',
  'update.steps.states.pending',
  'update.description.available',
  'update.description.downloading',
  'update.description.installing',
  'update.description.done',
  'update.description.error',
  'update.releaseNotes.title',
  'update.releaseNotes.empty',
  'update.progress.download',
  'update.progress.installing',
  'update.progress.inProgress',
  'update.progress.of',
  'update.progress.receivedUnknown',
  'update.progress.installingNote',
  'update.progress.ariaLabel',
  'update.done.state',
  'update.done.restart',
  'update.error.state',
  'update.trustNote',
  'update.footer.later',
  'update.footer.install',
  'update.footer.downloading',
  'update.footer.installing',
  'update.footer.close',
  'update.footer.retry',
] as const;

/**
 * Coche animée : un cercle qui se trace, puis le trait de la coche qui se
 * dessine. S’utilise pour les étapes qui passent à « Fait » et pour l’état
 * de mise à jour terminée — un petit « truc qui se coche » au lieu d’un
 * icône plaquée.
 */
function CheckMark({ size = 16 }: { size?: number }) {
  return (
    <svg
      className="check-mark check-mark-animated"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" pathLength={1} />
      <path d="M7.6 12.6l3 3 6.2-6.8" pathLength={1} />
    </svg>
  );
}

/** Notes de version rendues en Markdown (GFM), pas en texte brut. */
function ReleaseNotes({ source }: { source: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ href, children, ...props }) => (
          <a href={href} target="_blank" rel="noreferrer noopener" {...props}>{children}</a>
        ),
      }}
    >
      {source}
    </ReactMarkdown>
  );
}

export function UpdateDialog({
  update,
  language,
  phase,
  downloadedBytes,
  contentLength,
  error,
  downloadCompleted,
  onInstall,
  onDismiss,
}: {
  update: Update;
  language: Language;
  phase: UpdatePhase;
  downloadedBytes: number;
  contentLength: number | null;
  error: string;
  downloadCompleted: boolean;
  onInstall: () => void;
  onDismiss: () => void;
}) {
  // Toutes les chaînes du popup passent par le catalogue i18n (règle du projet).
  const tr = (key: string): string => tLang(language, key);
  const busy = phase === 'downloading' || phase === 'installing';
  const progress = contentLength && contentLength > 0
    ? Math.min(100, Math.floor((downloadedBytes / contentLength) * 100))
    : null;
  const notes = update.body?.trim();

  return (
    <div
      className="modal-backdrop update-backdrop"
      onMouseDown={(event) => {
        if (!busy && event.target === event.currentTarget) onDismiss();
      }}
    >
      <section className="update-dialog" role="dialog" aria-modal="true" aria-labelledby="update-dialog-title" aria-describedby="update-dialog-description">
        <header className="update-dialog-header">
          <span className="update-dialog-mark" aria-hidden="true"><Sparkles size={19} /></span>
          <div className="update-dialog-heading">
            <span className="update-dialog-eyebrow">{tr('update.eyebrow')}</span>
            <h2 id="update-dialog-title">{tr(`update.title.${phase}`)}</h2>
          </div>
          <button
            className="icon-action update-dialog-close"
            type="button"
            aria-label={tr('update.close')}
            title={tr('update.close')}
            disabled={busy}
            onClick={onDismiss}
          >
            <X size={17} />
          </button>
        </header>

        <div className="update-dialog-body">
          <div className="update-version-card">
            <div>
              <span>{tr('update.version.installed')}</span>
              <strong>v{update.currentVersion}</strong>
            </div>
            <span className="update-version-arrow" aria-hidden="true">→</span>
            <div className="update-version-new">
              <span>{tr('update.version.new')}</span>
              <strong>v{update.version}</strong>
            </div>
            <span className="update-version-badge"><BadgeCheck size={13} />{tr('update.version.stable')}</span>
          </div>

          {/* Trace d'étapes : on voit toujours ce qui est déjà fait et l'étape courante. */}
          {phase !== 'available' && (
            <ol className="update-steps" aria-label={tr('update.steps.ariaLabel')}>
              {UPDATE_STEPS.map((step, index) => {
                const status = stepStatus(phase, downloadCompleted, index);
                const StepIcon = step.icon;
                return (
                  <li
                    key={step.id}
                    className={`update-step update-step-${status}`}
                    aria-current={status === 'active' ? 'step' : undefined}
                    style={{ animationDelay: `${index * 70}ms` }}
                  >
                    <span className="update-step-marker" aria-hidden="true">
                      {status === 'done'
                        ? <CheckMark size={13} />
                        : status === 'active'
                          ? <LoaderCircle size={13} className="spin" />
                          : <Circle size={13} />}
                    </span>
                    <span className="update-step-label">
                      <span className="update-step-title">{tr(step.titleKey)}</span>
                      {status === 'done' && <span className="update-step-state">{tr('update.steps.states.done')}</span>}
                      {status === 'active' && <span className="update-step-state">{tr('update.steps.states.active')}</span>}
                      {status === 'pending' && <span className="update-step-state">{tr('update.steps.states.pending')}</span>}
                    </span>
                    {status === 'done' && <StepIcon size={13} className="update-step-icon" />}
                  </li>
                );
              })}
            </ol>
          )}

          <p className="update-dialog-description" id="update-dialog-description">
            {tr(`update.description.${phase}`)}
          </p>

          {phase === 'available' && <div className="update-release-notes" aria-label={tr('update.releaseNotes.title')}>
            <div className="update-release-notes-title">{tr('update.releaseNotes.title')}</div>
            <div className="update-release-notes-content">
              <ReleaseNotes source={notes || tr('update.releaseNotes.empty')} />
            </div>
          </div>}

          {/* Barre de progression globale : une seule barre pour le flux complet
              (téléchargement → vérification → installation), pas une barre par étape. */}
          {(phase === 'downloading' || phase === 'installing') && (
            <div className="update-global-progress" role="status" aria-live="polite">
              <div className="update-progress-heading">
                <span>{phase === 'downloading' ? tr('update.progress.download') : tr('update.progress.installing')}</span>
                <strong>{phase === 'downloading' && progress !== null ? `${progress}%` : (phase === 'downloading' ? formatUpdateBytes(downloadedBytes) : tr('update.progress.inProgress'))}</strong>
              </div>
              {phase === 'downloading' && progress !== null
                ? <div
                    className="update-progress-track"
                    role="progressbar"
                    aria-label={tr('update.progress.ariaLabel')}
                    aria-valuemin={0}
                    aria-valuemax={contentLength!}
                    aria-valuenow={Math.min(downloadedBytes, contentLength!)}
                    aria-valuetext={`${formatUpdateBytes(downloadedBytes)} / ${formatUpdateBytes(contentLength!)}`}
                  >
                    <span style={{ width: `${progress}%` }} />
                  </div>
                : <div className="update-progress-track is-indeterminate" aria-hidden="true"><span /></div>}
              <small>{phase === 'downloading'
                ? (progress !== null
                  ? `${formatUpdateBytes(downloadedBytes)} ${tr('update.progress.of')} ${formatUpdateBytes(contentLength!)}`
                  : `${formatUpdateBytes(downloadedBytes)} ${tr('update.progress.receivedUnknown')}`)
                : tr('update.progress.installingNote')}</small>
            </div>
          )}

          {phase === 'done' && <div className="update-done-state" role="status" aria-live="polite">
            <CheckMark size={20} />
            <div>
              <strong>{tr('update.done.state')}</strong>
              <small>{`${tr('update.done.restart')} v${update.version}.`}</small>
            </div>
          </div>}

          {phase === 'error' && <div className="update-error-state" role="alert">
            <CircleAlert size={17} />
            <div>
              <strong>{tr('update.error.state')}</strong>
              {error && <small>{error}</small>}
            </div>
          </div>}

          <div className="update-trust-note">
            <ShieldCheck size={16} />
            <span>{tr('update.trustNote')}</span>
          </div>
        </div>

        <footer className="update-dialog-footer">
          {phase === 'available' && <>
            <button className="secondary-button" type="button" onClick={onDismiss}>{tr('update.footer.later')}</button>
            <button className="primary-button update-install-button" type="button" onClick={onInstall}>
              <ArrowDownToLine size={15} />{tr('update.footer.install')}
            </button>
          </>}
          {phase === 'downloading' && <div className="update-busy-caption"><LoaderCircle size={14} className="spin" />{tr('update.footer.downloading')}</div>}
          {phase === 'installing' && <div className="update-busy-caption"><LoaderCircle size={14} className="spin" />{tr('update.footer.installing')}</div>}
          {phase === 'done' && <button className="primary-button update-install-button" type="button" onClick={onDismiss}>{tr('update.footer.close')}</button>}
          {phase === 'error' && <>
            <button className="secondary-button" type="button" onClick={onDismiss}>{tr('update.footer.close')}</button>
            <button className="primary-button update-install-button" type="button" onClick={onInstall}>
              <ArrowDownToLine size={15} />{tr('update.footer.retry')}
            </button>
          </>}
        </footer>
      </section>
    </div>
  );
}
