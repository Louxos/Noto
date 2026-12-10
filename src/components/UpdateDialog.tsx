import { ArrowDownToLine, BadgeCheck, CircleAlert, Circle, Download, LoaderCircle, PackageCheck, ShieldCheck, Sparkles, X } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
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
  { id: 'download', title: { fr: 'Téléchargement', en: 'Download' }, icon: Download },
  { id: 'verify', title: { fr: 'Vérification de la signature', en: 'Signature verification' }, icon: ShieldCheck },
  { id: 'install', title: { fr: 'Installation', en: 'Installation' }, icon: PackageCheck },
  { id: 'finished', title: { fr: 'Terminé', en: 'Completed' }, icon: BadgeCheck },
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
  language: 'fr' | 'en';
  phase: UpdatePhase;
  downloadedBytes: number;
  contentLength: number | null;
  error: string;
  downloadCompleted: boolean;
  onInstall: () => void;
  onDismiss: () => void;
}) {
  const french = language === 'fr';
  const busy = phase === 'downloading' || phase === 'installing';
  const progress = contentLength && contentLength > 0
    ? Math.min(100, Math.floor((downloadedBytes / contentLength) * 100))
    : null;
  const titles: Record<UpdatePhase, string> = {
    available: french ? 'Une version plus récente est prête' : 'A newer version is ready',
    downloading: french ? 'Téléchargement en cours' : 'Downloading the update',
    installing: french ? 'Vérification et installation' : 'Verifying and installing',
    done: french ? 'Mise à jour installée' : 'Update installed',
    error: french ? 'La mise à jour a échoué' : 'The update could not be installed',
  };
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
            <span className="update-dialog-eyebrow">{french ? 'MISE À JOUR STABLE' : 'STABLE UPDATE'}</span>
            <h2 id="update-dialog-title">{titles[phase]}</h2>
          </div>
          <button
            className="icon-action update-dialog-close"
            type="button"
            aria-label={french ? 'Fermer' : 'Close'}
            title={french ? 'Fermer' : 'Close'}
            disabled={busy}
            onClick={onDismiss}
          >
            <X size={17} />
          </button>
        </header>

        <div className="update-dialog-body">
          <div className="update-version-card">
            <div>
              <span>{french ? 'VERSION INSTALLÉE' : 'INSTALLED VERSION'}</span>
              <strong>v{update.currentVersion}</strong>
            </div>
            <span className="update-version-arrow" aria-hidden="true">→</span>
            <div className="update-version-new">
              <span>{french ? 'NOUVELLE VERSION' : 'NEW VERSION'}</span>
              <strong>v{update.version}</strong>
            </div>
            <span className="update-version-badge"><BadgeCheck size={13} />{french ? 'Stable' : 'Stable'}</span>
          </div>

          {/* Trace d'étapes : on voit toujours ce qui est déjà fait et l'étape courante. */}
          {phase !== 'available' && (
            <ol className="update-steps" aria-label={french ? 'Étapes de la mise à jour' : 'Update steps'}>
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
                      <span className="update-step-title">{step.title[language]}</span>
                      {status === 'done' && <span className="update-step-state">{french ? 'Fait' : 'Done'}</span>}
                      {status === 'active' && <span className="update-step-state">{french ? 'En cours' : 'In progress'}</span>}
                      {status === 'pending' && <span className="update-step-state">{french ? 'En attente' : 'Pending'}</span>}
                    </span>
                    {status === 'done' && <StepIcon size={13} className="update-step-icon" />}
                  </li>
                );
              })}
            </ol>
          )}

          <p className="update-dialog-description" id="update-dialog-description">
            {phase === 'available' && (french
              ? 'Noto a trouvé une version officielle. Lancez l’installation quand vous êtes prêt ; elle ne démarre pas sans votre accord.'
              : 'Noto found an official release. Start the installation when you are ready; it will not begin without your approval.')}
            {phase === 'downloading' && (french
              ? 'Téléchargement de l’installateur officiel. Vous pouvez suivre les données réellement reçues ci-dessous.'
              : 'Downloading the official installer. The bytes actually received are shown below.')}
            {phase === 'installing' && (french
              ? 'Le téléchargement est terminé. Noto vérifie la signature cryptographique puis lance l’installation.'
              : 'The download is complete. Noto is verifying the cryptographic signature, then starts the installer.')}
            {phase === 'done' && (french
              ? 'La nouvelle version est installée. Noto redémarre avec cette version.'
              : 'The new version is installed. Noto restarts with this version.')}
            {phase === 'error' && (french
              ? 'Noto n’a pas installé cette version. Votre installation actuelle reste en place.'
              : 'Noto did not install this version. Your current installation remains in place.')}
          </p>

          {phase === 'available' && <div className="update-release-notes" aria-label={french ? 'Notes de version' : 'Release notes'}>
            <div className="update-release-notes-title">{french ? 'À découvrir dans cette version' : 'What’s new'}</div>
            <div className="update-release-notes-content">
              <ReleaseNotes source={notes || (french ? 'Une nouvelle version stable de Noto est disponible.' : 'A new stable version of Noto is available.')} />
            </div>
          </div>}

          {/* Barre de progression globale : une seule barre pour le flux complet
              (téléchargement → vérification → installation), pas une barre par étape. */}
          {(phase === 'downloading' || phase === 'installing') && (
            <div className="update-global-progress" role="status" aria-live="polite">
              <div className="update-progress-heading">
                <span>{phase === 'downloading' ? (french ? 'Téléchargement' : 'Download') : (french ? 'Vérification et installation' : 'Verifying and installing')}</span>
                <strong>{phase === 'downloading' && progress !== null ? `${progress}%` : (phase === 'downloading' ? formatUpdateBytes(downloadedBytes) : (french ? 'En cours…' : 'In progress…'))}</strong>
              </div>
              {phase === 'downloading' && progress !== null
                ? <div
                    className="update-progress-track"
                    role="progressbar"
                    aria-label={french ? 'Progression globale de la mise à jour' : 'Overall update progress'}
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
                  ? `${formatUpdateBytes(downloadedBytes)} ${french ? 'sur' : 'of'} ${formatUpdateBytes(contentLength!)}`
                  : `${formatUpdateBytes(downloadedBytes)} ${french ? 'reçus · taille totale inconnue' : 'received · total size unknown'}`)
                : (french
                  ? 'Vérification cryptographique puis installation de l’installeur.'
                  : 'Cryptographic verification, then the installer runs.')}</small>
            </div>
          )}

          {phase === 'done' && <div className="update-done-state" role="status" aria-live="polite">
            <CheckMark size={20} />
            <div>
              <strong>{french ? 'Mise à jour terminée' : 'Update complete'}</strong>
              <small>{french
                ? `Noto redémarre avec la version v${update.version}.`
                : `Noto is restarting with version v${update.version}.`}</small>
            </div>
          </div>}

          {phase === 'error' && <div className="update-error-state" role="alert">
            <CircleAlert size={17} />
            <div>
              <strong>{french ? 'Aucune modification n’a été appliquée' : 'No changes were made'}</strong>
              {error && <small>{error}</small>}
            </div>
          </div>}

          <div className="update-trust-note">
            <ShieldCheck size={16} />
            <span>{french
              ? 'Le paquet est téléchargé depuis les releases officielles de Noto et sa signature cryptographique est vérifiée avant l’installation. Aucun document ni chemin n’est transmis.'
              : 'The package is downloaded from Noto’s official releases and its cryptographic signature is checked before installation. No document or file path is sent.'}</span>
          </div>
        </div>

        <footer className="update-dialog-footer">
          {phase === 'available' && <>
            <button className="secondary-button" type="button" onClick={onDismiss}>{french ? 'Plus tard' : 'Later'}</button>
            <button className="primary-button update-install-button" type="button" onClick={onInstall}>
              <ArrowDownToLine size={15} />{french ? 'Télécharger et installer' : 'Download and install'}
            </button>
          </>}
          {phase === 'downloading' && <div className="update-busy-caption"><LoaderCircle size={14} className="spin" />{french ? 'Téléchargement vérifié en cours…' : 'Secure download in progress…'}</div>}
          {phase === 'installing' && <div className="update-busy-caption"><LoaderCircle size={14} className="spin" />{french ? 'Ne fermez pas la fenêtre de l’installeur.' : 'Keep the installer window open.'}</div>}
          {phase === 'done' && <button className="primary-button update-install-button" type="button" onClick={onDismiss}>{french ? 'Fermer' : 'Close'}</button>}
          {phase === 'error' && <>
            <button className="secondary-button" type="button" onClick={onDismiss}>{french ? 'Fermer' : 'Close'}</button>
            <button className="primary-button update-install-button" type="button" onClick={onInstall}>
              <ArrowDownToLine size={15} />{french ? 'Réessayer' : 'Try again'}
            </button>
          </>}
        </footer>
      </section>
    </div>
  );
}
