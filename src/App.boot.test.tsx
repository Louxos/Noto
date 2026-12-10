// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import App from './App';

afterEach(() => cleanup());

describe('démarrage de l’interface (sans mock Tauri)', () => {
  it('monte l’application et émet l’événement de fin d’écran de démarrage', async () => {
    const ready = vi.fn();
    window.addEventListener('noto:boot-ready', ready);
    const errors: unknown[] = [];
    const originalError = console.error;
    console.error = (...args: unknown[]) => { errors.push(args); originalError(...args); };

    render(<App />);

    await waitFor(() => expect(ready).toHaveBeenCalled(), { timeout: 3_000 });
    console.error = originalError;
    if (errors.length) {
      throw new Error(`Console errors pendant le rendu:\n${errors.map(String).join('\n')}`);
    }
  });
});
