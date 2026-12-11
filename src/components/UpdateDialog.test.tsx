// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Update } from '@tauri-apps/plugin-updater';
import { UpdateDialog, formatUpdateBytes, stepStatus } from './UpdateDialog';

const update = {
  currentVersion: '1.1.0',
  version: '1.2.0',
  body: 'Mises à jour intégrées et vérifiées.\n\n• Téléchargement après accord.',
} as Update;

afterEach(() => cleanup());

const defaults = {
  update,
  language: 'fr' as const,
  phase: 'available' as const,
  downloadedBytes: 0,
  contentLength: null,
  error: '',
  downloadCompleted: false,
  onInstall: vi.fn(),
  onDismiss: vi.fn(),
};

describe('UpdateDialog', () => {
  it('présente la nouvelle version et demande un accord explicite avant le téléchargement', () => {
    const onInstall = vi.fn();
    render(<UpdateDialog {...defaults} onInstall={onInstall} />);

    expect(screen.getByRole('dialog', { name: 'Une version plus récente est prête' })).toBeTruthy();
    expect(screen.getByText('v1.1.0')).toBeTruthy();
    expect(screen.getByText('v1.2.0')).toBeTruthy();
    expect(screen.getByText('Mises à jour intégrées et vérifiées.')).toBeTruthy();
    expect(screen.queryByRole('progressbar')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Télécharger et installer' }));
    expect(onInstall).toHaveBeenCalledOnce();
  });

  it('rend les notes de version en Markdown (titre, liste et texte accentué)', () => {
    const markdownUpdate = {
      currentVersion: '1.1.0',
      version: '1.2.0',
      body: '## Nouvelle interface\n\n- **Vitesse** améliorée\n- Barre de progression globale\n\nLien : [documentation](https://example.com/doc).',
    } as Update;
    render(<UpdateDialog {...defaults} update={markdownUpdate} />);

    expect(screen.getByText('Nouvelle interface')).toBeTruthy();
    expect(screen.getByText((_, node) => node?.tagName === 'LI' && node?.textContent === 'Vitesse améliorée')).toBeTruthy();
    expect(screen.getByText('Barre de progression globale')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'documentation' });
    expect(link.getAttribute('href')).toBe('https://example.com/doc');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('n’affiche une barre globale déterminée qu’avec la taille réelle et les octets reçus', () => {
    const { rerender } = render(<UpdateDialog {...defaults} phase="downloading" downloadedBytes={1_024} contentLength={4_096} />);
    const progress = screen.getByRole('progressbar', { name: 'Progression globale de la mise à jour' });
    expect(progress.getAttribute('aria-valuenow')).toBe('1024');
    expect(progress.getAttribute('aria-valuemax')).toBe('4096');
    expect(screen.getByText('25%')).toBeTruthy();
    expect(screen.getByText('1.0 KB sur 4.0 KB')).toBeTruthy();

    rerender(<UpdateDialog {...defaults} phase="downloading" downloadedBytes={2_048} contentLength={null} />);
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByText('2.0 KB reçus · taille totale inconnue')).toBeTruthy();
  });

  it('montre un trace d’étapes : téléchargement en cours, les autres en attente', () => {
    render(<UpdateDialog {...defaults} phase="downloading" downloadedBytes={2_048} contentLength={4_096} />);
    const steps = screen.getByRole('list', { name: 'Étapes de la mise à jour' });
    expect(steps.textContent).toContain('Téléchargement');
    expect(steps.textContent).toContain('En cours');
    expect(steps.textContent).toContain('En attente');
    expect(steps.textContent).not.toContain('Fait');
  });

  it('coche le téléchargement et montre la barre globale en cours pendant l’installation', () => {
    render(<UpdateDialog {...defaults} phase="installing" downloadedBytes={4_096} contentLength={4_096} downloadCompleted={true} />);
    const status = screen.getByRole('status');
    expect(status.textContent).toContain('Vérification et installation');
    expect(status.textContent).toContain('En cours…');
    const steps = screen.getByRole('list', { name: 'Étapes de la mise à jour' });
    expect(steps.textContent).toContain('Fait');
    expect(steps.textContent).toContain('En cours');
    expect(steps.textContent).toContain('En attente');
  });

  it('confirme la fin avec l’état fait et la nouvelle version', () => {
    render(<UpdateDialog {...defaults} phase="done" downloadCompleted={true} />);
    expect(screen.getByRole('dialog', { name: 'Mise à jour installée' })).toBeTruthy();
    expect(screen.getByText(/Mise à jour terminée/)).toBeTruthy();
    expect(screen.getByText(/redémarre avec la version v1.2.0/)).toBeTruthy();
    const steps = screen.getByRole('list', { name: 'Étapes de la mise à jour' });
    expect(steps.textContent).not.toContain('En cours');
    expect(steps.textContent).not.toContain('En attente');
  });

  it('préserve l’installation actuelle et permet une nouvelle tentative après un échec', () => {
    const onInstall = vi.fn();
    const onDismiss = vi.fn();
    render(<UpdateDialog {...defaults} phase="error" error="Signature invalide" onInstall={onInstall} onDismiss={onDismiss} />);
    expect(screen.getByRole('alert').textContent).toContain('Signature invalide');
    fireEvent.click(screen.getByRole('button', { name: 'Réessayer' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Fermer' })[1]);
    expect(onInstall).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it('affiche une barre globale unique pour le flux complet, pas une barre par étape', () => {
    const { rerender } = render(<UpdateDialog {...defaults} phase="downloading" downloadedBytes={1_024} contentLength={4_096} />);
    expect(screen.getAllByRole('progressbar')).toHaveLength(1);

    rerender(<UpdateDialog {...defaults} phase="installing" downloadedBytes={4_096} contentLength={4_096} downloadCompleted={true} />);
    // La barre reste globale : elle est indéterminée (non mesurable) pendant la vérification/installation.
    expect(screen.queryByRole('progressbar')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain('Vérification et installation');
  });

  it('calcule l’état des étapes sans inventer un état terminé non atteint', () => {
    expect(stepStatus('available', false, 0)).toBe('pending');
    expect(stepStatus('downloading', false, 0)).toBe('active');
    expect(stepStatus('downloading', false, 1)).toBe('pending');
    expect(stepStatus('installing', true, 0)).toBe('done');
    expect(stepStatus('installing', true, 1)).toBe('active');
    expect(stepStatus('installing', true, 3)).toBe('pending');
    expect(stepStatus('done', true, 3)).toBe('done');
    expect(stepStatus('error', false, 0)).toBe('pending');
    expect(stepStatus('error', true, 0)).toBe('done');
  });

  it('formate les octets reçus de façon stable', () => {
    expect(formatUpdateBytes(0)).toBe('0 B');
    expect(formatUpdateBytes(1_024)).toBe('1.0 KB');
    expect(formatUpdateBytes(1_048_576)).toBe('1.0 MB');
  });
});
