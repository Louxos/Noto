// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import type { Update } from '@tauri-apps/plugin-updater';
import { tLang } from '../lib/i18n';
import { UPDATE_I18N_KEYS, UpdateDialog } from './UpdateDialog';

afterEach(() => cleanup());

const update = {
  currentVersion: '1.1.0',
  version: '1.2.0',
  body: 'Mises à jour intégrées et vérifiées.',
} as Update;

const base = {
  update,
  downloadedBytes: 0,
  contentLength: null,
  error: '',
  downloadCompleted: false,
  onInstall: vi.fn(),
  onDismiss: vi.fn(),
};

/** Vérifie une version SemVer au format `vX.Y.Z` (règle de versionning du projet). */
function expectSemVer(text: string): void {
  expect(text).toMatch(/^v\d+\.\d+\.\d+$/);
}

describe('Conformité i18n et versionning du popup de mise à jour (règles suivies en permanence)', () => {
  it('chaque clé utilisée existe et est traduite en français ET en anglais', () => {
    for (const key of UPDATE_I18N_KEYS) {
      const fr = tLang('fr', key);
      const en = tLang('en', key);
      // tLang retourne la clé elle-même si elle est introuvable : on exige une vraie traduction.
      expect(fr, `clé manquante en français : ${key}`).not.toBe(key);
      expect(fr, `traduction vide en français : ${key}`).not.toBe('');
      expect(en, `clé manquante en anglais : ${key}`).not.toBe(key);
      expect(en, `traduction vide en anglais : ${key}`).not.toBe('');
    }
  });

  it('affiche les libellés français en français', () => {
    render(<UpdateDialog {...base} language="fr" phase="available" />);
    expect(screen.getByRole('dialog', { name: 'Une version plus récente est prête' })).toBeTruthy();
    expect(screen.getByText('À découvrir dans cette version')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Télécharger et installer' })).toBeTruthy();
  });

  it('affiche les mêmes libellés en anglais (pas de texte en dur)', () => {
    render(<UpdateDialog {...base} language="en" phase="available" />);
    expect(screen.getByRole('dialog', { name: 'A newer version is ready' })).toBeTruthy();
    expect(screen.getByText("What’s new")).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Download and install' })).toBeTruthy();
    expect(screen.queryByText('Une version plus récente est prête')).toBeNull();
    expect(screen.queryByText('À découvrir dans cette version')).toBeNull();
  });

  it('couvre les deux langues sur le trace d’étapes', () => {
    const { unmount } = render(<UpdateDialog {...base} language="fr" phase="downloading" contentLength={4_096} downloadedBytes={4_096} />);
    // « Téléchargement » apparaît à la fois dans le titre d’étape et le libellé de barre.
    expect(screen.getAllByText('Téléchargement').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Vérification de la signature')).toBeTruthy();
    unmount();

    render(<UpdateDialog {...base} language="en" phase="downloading" contentLength={4_096} downloadedBytes={4_096} />);
    expect(screen.getAllByText('Download').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Signature verification')).toBeTruthy();
  });

  it('affiche les numéros de version au format SemVer (vX.Y.Z)', () => {
    render(<UpdateDialog {...base} language="fr" phase="available" />);
    expectSemVer(screen.getByText('v1.1.0').textContent ?? '');
    expectSemVer(screen.getByText('v1.2.0').textContent ?? '');
  });
});
