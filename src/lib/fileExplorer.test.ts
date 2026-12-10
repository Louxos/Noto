// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildBreadcrumbs,
  buildVirtualTreeFromFileList,
  classifyExplorerEntry,
  forgetFolder,
  joinExplorerPath,
  listVirtualTreeFolder,
  loadSavedFolders,
  parentExplorerPath,
  rememberFolder,
  toggleFolderPinned,
} from './fileExplorer';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  localStorage.clear();
});

describe('fileExplorer — classification, chemins et arborescence locale', () => {
  it('classe correctement les dossiers et familles de fichiers', () => {
    expect(classifyExplorerEntry('Rapports', true)).toMatchObject({ kindGroup: 'folder', kindLabel: 'Dossier' });
    expect(classifyExplorerEntry('facture.pdf', false).kindGroup).toBe('pdf');
    expect(classifyExplorerEntry('notes.md', false).kindGroup).toBe('text');
    expect(classifyExplorerEntry('photo.tiff', false).kindGroup).toBe('image');
    expect(classifyExplorerEntry('donnees.csv', false).kindGroup).toBe('table');
    expect(classifyExplorerEntry('archive.zip', false).kindGroup).toBe('archive');
  });

  it('construit un fil d’Ariane confiné à la racine ouverte (POSIX et Windows)', () => {
    const posix = buildBreadcrumbs('/home/user/Documents/Projets/2026', '/home/user/Documents');
    expect(posix).toEqual([
      { label: 'Documents', path: '/home/user/Documents' },
      { label: 'Projets', path: '/home/user/Documents/Projets' },
      { label: '2026', path: '/home/user/Documents/Projets/2026' },
    ]);
    expect(parentExplorerPath('/home/user/Documents', '/home/user/Documents')).toBeNull();
    expect(parentExplorerPath('/home/user/Documents/Projets', '/home/user/Documents')).toBe('/home/user/Documents');

    const win = buildBreadcrumbs('C:\\Users\\Alice\\Dossier\\SousDossier', 'C:\\Users\\Alice\\Dossier');
    expect(win).toEqual([
      { label: 'Dossier', path: 'C:\\Users\\Alice\\Dossier' },
      { label: 'SousDossier', path: 'C:\\Users\\Alice\\Dossier\\SousDossier' },
    ]);
    expect(joinExplorerPath('C:\\Users\\Alice\\Dossier', 'notes.txt')).toBe('C:\\Users\\Alice\\Dossier\\notes.txt');
  });

  it('reconstruit une arborescence virtuelle fidèle à partir d’une sélection navigateur webkitRelativePath', () => {
    const makeRelFile = (relPath: string, content: string) => {
      const name = relPath.split('/').pop() ?? relPath;
      const f = new File([content], name, { type: 'text/plain' });
      Object.defineProperty(f, 'webkitRelativePath', { value: relPath });
      return f;
    };

    const tree = buildVirtualTreeFromFileList([
      makeRelFile('MonProjet/README.md', '# Projet'),
      makeRelFile('MonProjet/docs/guide.pdf', '%PDF-1.4'),
      makeRelFile('MonProjet/docs/annexe.txt', 'Annexe'),
    ]);

    expect(tree.name).toBe('MonProjet');
    const rootItems = listVirtualTreeFolder(tree);
    expect(rootItems.map((e) => e.name)).toEqual(['docs', 'README.md']);
    const docsFolder = tree.subfolders.get('docs');
    expect(docsFolder).toBeDefined();
    expect(listVirtualTreeFolder(docsFolder!).map((e) => e.name)).toEqual(['guide.pdf', 'annexe.txt']);
  });

  it('mémorise, épingle et oublie les dossiers récents localement', () => {
    rememberFolder('/workspace/alpha');
    rememberFolder('/workspace/beta', true);
    expect(loadSavedFolders()).toHaveLength(2);
    expect(loadSavedFolders()[0]).toMatchObject({ path: '/workspace/beta', pinned: true });

    toggleFolderPinned('/workspace/alpha');
    expect(loadSavedFolders().find((f) => f.path === '/workspace/alpha')?.pinned).toBe(true);

    forgetFolder('/workspace/beta');
    expect(loadSavedFolders().map((f) => f.path)).toEqual(['/workspace/alpha']);
  });
});
