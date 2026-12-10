import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Update } from '@tauri-apps/plugin-updater';
import { UpdateDialog, type UpdatePhase } from '../src/components/UpdateDialog';
import '../src/styles.css';

/** Simule une mise à jour officielle : le popup est rejoué sans contacter GitHub. */
const simulatedUpdate = {
  currentVersion: '1.2.2',
  version: '1.3.0',
  body: [
    '### Nouveau lecteur PDF complet',
    '',
    '- Recherche surlignée dans le document',
    '- Détecteur universel de contenus cachés et instructions suspectes',
    '- Explorateur de fichiers local',
    '',
    '**Popup de mise à jour refondu**, avec barre de progression globale et vérification signée.',
  ].join('\n'),
} as unknown as Update;

const TOTAL_BYTES = 3_482_176;

function Preview() {
  // Le popup s'affiche immédiatement à l'ouverture de la page (état « Dispo »).
  const [open, setOpen] = useState(true);
  const [phase, setPhase] = useState<UpdatePhase>('available');
  const [downloadedBytes, setDownloadedBytes] = useState(0);
  const [contentLength, setContentLength] = useState<number | null>(null);
  const [downloadCompleted, setDownloadCompleted] = useState(false);
  const [error, setError] = useState('');

  const reset = useCallback(() => {
    setOpen(false);
    setPhase('available');
    setDownloadedBytes(0);
    setContentLength(null);
    setDownloadCompleted(false);
    setError('');
  }, []);

  const startDownload = useCallback(() => {
    setOpen(true);
    setPhase('downloading');
    setDownloadedBytes(0);
    setContentLength(TOTAL_BYTES);
    setDownloadCompleted(false);
    setError('');
  }, []);

  // Simulateur de progression : le téléchargement avance réellement en octets reçus,
  // et se termine rapidement (environ 3 secondes) pour le test.
  useEffect(() => {
    if (phase !== 'downloading') return;
    const timer = window.setInterval(() => {
      setDownloadedBytes((current) => {
        const next = current + Math.max(16_384, Math.round(TOTAL_BYTES / 40));
        if (next >= TOTAL_BYTES) {
          window.clearInterval(timer);
          setDownloadCompleted(true);
          setPhase('installing');
          return TOTAL_BYTES;
        }
        return next;
      });
    }, 70);
    return () => window.clearInterval(timer);
  }, [phase]);

  // La phase « Vérification de la signature / installation » ne tourne pas à l’infini :
  // elle se termine automatiquement après un court délai, comme une vraie installation.
  useEffect(() => {
    if (phase !== 'installing') return;
    const timer = window.setTimeout(() => setPhase('done'), 2_500);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const goAvailable = () => { reset(); setOpen(true); };
  const goInstalling = () => { setDownloadCompleted(true); setPhase('installing'); };
  const goDone = () => { setDownloadCompleted(true); setPhase('done'); };
  const goError = () => { setError('Invalid symbol 32, offset 9 (simulé)'); setPhase('error'); };

  return (
    <div>
      <h1 style={{ margin: '0 0 6px', fontSize: 22 }}>Test — Popups de mise à jour</h1>
      <p style={{ margin: '0 0 18px', color: '#9aa0b5', fontSize: 13, lineHeight: 1.6 }}>
        Rejoue le popup Noto dans toutes ses phases, sans mise à jour réelle. Choisissez une action :
        le trace d’étapes indique à chaque instant ce qui est déjà fait et l’étape en cours.
        À partir de la vérification, l’étape se termine automatiquement après quelques secondes.
      </p>

      <div className="preview-controls">
        <button className="primary-button" type="button" onClick={goAvailable}>Ouvrir le popup — Dispo</button>
        <button className="secondary-button" type="button" onClick={startDownload}>Lancer le téléchargement</button>
        <button className="secondary-button" type="button" onClick={goInstalling}>Passer à la vérification</button>
        <button className="secondary-button" type="button" onClick={goDone}>Terminer — état Fait</button>
        <button className="secondary-button" type="button" onClick={goError}>Simuler une erreur</button>
        <button className="secondary-button" type="button" onClick={reset}>Réinitialiser</button>
      </div>

      <p style={{ marginTop: 14, color: '#6f768d', fontSize: 12 }}>
        Phase actuelle : <strong>{phase}</strong> · {downloadedBytes} octets reçus
        {contentLength ? ` sur ${contentLength}` : ''} · téléchargement terminé : {String(downloadCompleted)}
      </p>

      {open && (
        <UpdateDialog
          update={simulatedUpdate}
          language="fr"
          phase={phase}
          downloadedBytes={downloadedBytes}
          contentLength={contentLength}
          error={error}
          downloadCompleted={downloadCompleted}
          onInstall={startDownload}
          onDismiss={reset}
        />
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Preview />);
