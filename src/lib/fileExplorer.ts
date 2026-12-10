import { isTauri } from '@tauri-apps/api/core';
import { getExtension, getFileKind, getFormatLabel } from './fileTypes';
import { formatBytes, loadBrowserFile, readDesktopPath } from './files';
import type { OpenDocument } from '../types';

export function isTauriRuntime(): boolean {
  return isTauri();
}

export interface ExplorerEntry {
  id: string;
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modifiedMs: number;
  extension: string;
  kindLabel: string;
  kindGroup: 'folder' | 'pdf' | 'text' | 'office' | 'image' | 'table' | 'code' | 'archive' | 'other';
  /** Présent en mode navigateur File System Access API */
  fsHandle?: FileSystemHandle;
  /** Présent en mode import de dossier navigateur (`webkitdirectory`) */
  browserFile?: File;
}

export interface PinnedFolder {
  path: string;
  name: string;
  pinned: boolean;
  lastOpenedAt: number;
}

const PINNED_FOLDERS_KEY = 'noto.explorer-folders.v1';

export function classifyExplorerEntry(name: string, isDirectory: boolean): Pick<ExplorerEntry, 'extension' | 'kindLabel' | 'kindGroup'> {
  if (isDirectory) {
    return { extension: '', kindLabel: 'Dossier', kindGroup: 'folder' };
  }
  const ext = getExtension(name);
  const kind = getFileKind(name);
  const label = getFormatLabel(kind);
  if (kind === 'pdf') return { extension: ext, kindLabel: label, kindGroup: 'pdf' };
  if (kind === 'markdown' || kind === 'text' || kind === 'html') {
    return { extension: ext, kindLabel: label, kindGroup: 'text' };
  }
  if (kind === 'document' || kind === 'presentation' || kind === 'ebook') {
    return { extension: ext, kindLabel: label, kindGroup: 'office' };
  }
  if (kind === 'image') return { extension: ext, kindLabel: label, kindGroup: 'image' };
  if (kind === 'csv' || ext === 'xlsx' || ext === 'ods') {
    return { extension: ext, kindLabel: ext === 'xlsx' ? 'Classeur Excel' : label, kindGroup: 'table' };
  }
  if (kind === 'code') return { extension: ext, kindLabel: label, kindGroup: 'code' };
  if (['zip', 'tar', 'gz', '7z', 'rar'].includes(ext)) {
    return { extension: ext, kindLabel: `Archive .${ext.toUpperCase()}`, kindGroup: 'archive' };
  }
  return { extension: ext, kindLabel: ext ? `Fichier .${ext.toUpperCase()}` : 'Fichier', kindGroup: 'other' };
}

export function loadSavedFolders(): PinnedFolder[] {
  try {
    const raw = window.localStorage.getItem(PINNED_FOLDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is PinnedFolder => Boolean(item && typeof item.path === 'string' && typeof item.name === 'string'))
      .slice(0, 24);
  } catch {
    return [];
  }
}

export function saveFoldersList(folders: PinnedFolder[]): void {
  try {
    window.localStorage.setItem(PINNED_FOLDERS_KEY, JSON.stringify(folders.slice(0, 24)));
  } catch {
    // Stockage indisponible
  }
}

export function rememberFolder(path: string, pinned = false): PinnedFolder[] {
  const clean = path.replace(/[\\/]+$/, '') || path;
  const name = clean.split(/[\\/]/).filter(Boolean).pop() || clean;
  const current = loadSavedFolders();
  const existing = current.find((f) => f.path === clean);
  const updated: PinnedFolder = {
    path: clean,
    name,
    pinned: pinned || Boolean(existing?.pinned),
    lastOpenedAt: Date.now(),
  };
  const next = [updated, ...current.filter((f) => f.path !== clean)];
  saveFoldersList(next);
  return next;
}

export function toggleFolderPinned(path: string): PinnedFolder[] {
  const next = loadSavedFolders().map((f) => (f.path === path ? { ...f, pinned: !f.pinned } : f));
  saveFoldersList(next);
  return next;
}

export function forgetFolder(path: string): PinnedFolder[] {
  const next = loadSavedFolders().filter((f) => f.path !== path);
  saveFoldersList(next);
  return next;
}

/* ---------- Opérations Tauri (mode bureau) ---------- */

export async function pickTauriDirectory(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    directory: true,
    multiple: false,
    title: 'Choisir un dossier local à ouvrir dans Noto',
  });
  return typeof selected === 'string' ? selected : null;
}

export async function authorizeAndListTauriDir(dirPath: string, authorizeRoot = false): Promise<ExplorerEntry[]> {
  const { invoke } = await import('@tauri-apps/api/core');
  if (authorizeRoot) {
    await invoke('allow_directory_access', { path: dirPath, recursive: true });
  }
  const raw = await invoke<Array<{
    name: string;
    path: string;
    isDirectory: boolean;
    size: number;
    modifiedMs: number;
  }>>('explorer_list_dir', { path: dirPath });

  return (raw ?? []).map((item) => ({
    id: item.path,
    name: item.name,
    path: item.path,
    isDirectory: item.isDirectory,
    size: item.size,
    modifiedMs: item.modifiedMs,
    ...classifyExplorerEntry(item.name, item.isDirectory),
  }));
}

export async function tauriCreateSubfolder(parentPath: string, folderName: string): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('explorer_create_dir', { parentPath, folderName });
}

export async function tauriRenameOrMove(sourcePath: string, targetPath: string): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('explorer_rename_or_move', { sourcePath, targetPath });
}

export async function tauriCopyFile(sourcePath: string, targetPath: string): Promise<string> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string>('explorer_copy_file', { sourcePath, targetPath });
}

export async function tauriDeleteItem(targetPath: string): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('explorer_delete_item', { targetPath });
}

/* ---------- Mode navigateur (File System Access API + repli webkitdirectory) ---------- */

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function listBrowserDirectoryHandle(
  dirHandle: FileSystemDirectoryHandle,
  virtualPrefix: string,
): Promise<ExplorerEntry[]> {
  const entries: ExplorerEntry[] = [];
  const asyncIterable = dirHandle as unknown as {
    values: () => AsyncIterable<FileSystemHandle>;
  };
  for await (const handle of asyncIterable.values()) {
    const itemPath = `${virtualPrefix}/${handle.name}`;
    if (handle.kind === 'directory') {
      entries.push({
        id: itemPath,
        name: handle.name,
        path: itemPath,
        isDirectory: true,
        size: 0,
        modifiedMs: 0,
        fsHandle: handle,
        ...classifyExplorerEntry(handle.name, true),
      });
    } else {
      const fileHandle = handle as FileSystemFileHandle;
      let size = 0;
      let modifiedMs = 0;
      try {
        const file = await fileHandle.getFile();
        size = file.size;
        modifiedMs = file.lastModified;
      } catch {
        // Métadonnées inaccessibles
      }
      entries.push({
        id: itemPath,
        name: handle.name,
        path: itemPath,
        isDirectory: false,
        size,
        modifiedMs,
        fsHandle: handle,
        ...classifyExplorerEntry(handle.name, false),
      });
    }
    if (entries.length >= 3_000) break;
  }
  return entries;
}

export interface VirtualTreeFolder {
  name: string;
  path: string;
  subfolders: Map<string, VirtualTreeFolder>;
  files: ExplorerEntry[];
}

export function buildVirtualTreeFromFileList(files: File[]): VirtualTreeFolder {
  const firstRel = (files[0] as File & { webkitRelativePath?: string } | undefined)?.webkitRelativePath ?? '';
  const rootName = firstRel.split('/')[0] || 'Dossier importé';
  const root: VirtualTreeFolder = {
    name: rootName,
    path: rootName,
    subfolders: new Map(),
    files: [],
  };

  for (const file of files) {
    const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath || `${rootName}/${file.name}`;
    const segments = rel.split('/').filter(Boolean);
    const startIdx = segments[0] === rootName ? 1 : 0;
    let current = root;
    for (let i = startIdx; i < segments.length - 1; i += 1) {
      const seg = segments[i];
      let sub = current.subfolders.get(seg);
      if (!sub) {
        sub = {
          name: seg,
          path: `${current.path}/${seg}`,
          subfolders: new Map(),
          files: [],
        };
        current.subfolders.set(seg, sub);
      }
      current = sub;
    }
    const fileName = segments[segments.length - 1] || file.name;
    const fullPath = `${current.path}/${fileName}`;
    current.files.push({
      id: fullPath,
      name: fileName,
      path: fullPath,
      isDirectory: false,
      size: file.size,
      modifiedMs: file.lastModified,
      browserFile: file,
      ...classifyExplorerEntry(fileName, false),
    });
  }

  return root;
}

export function listVirtualTreeFolder(folder: VirtualTreeFolder): ExplorerEntry[] {
  const dirs: ExplorerEntry[] = [...folder.subfolders.values()].map((sub) => ({
    id: sub.path,
    name: sub.name,
    path: sub.path,
    isDirectory: true,
    size: 0,
    modifiedMs: 0,
    ...classifyExplorerEntry(sub.name, true),
  }));
  return [...dirs, ...folder.files];
}

export async function openExplorerEntryAsDocument(entry: ExplorerEntry): Promise<OpenDocument> {
  if (entry.isDirectory) {
    throw new Error('Impossible d’ouvrir un dossier comme document.');
  }
  if (entry.browserFile) {
    const doc = await loadBrowserFile(entry.browserFile);
    if (!doc) throw new Error('Ouverture annulée.');
    return doc;
  }
  if (entry.fsHandle && entry.fsHandle.kind === 'file') {
    const file = await (entry.fsHandle as FileSystemFileHandle).getFile();
    const doc = await loadBrowserFile(file);
    if (!doc) throw new Error('Ouverture annulée.');
    return doc;
  }
  if (isTauriRuntime()) {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('allow_file_access', { path: entry.path });
    return readDesktopPath(entry.path);
  }
  throw new Error('Ce fichier n’est plus accessible dans la session courante.');
}

export async function readExplorerEntryBytes(entry: ExplorerEntry): Promise<File> {
  if (entry.browserFile) return entry.browserFile;
  if (entry.fsHandle && entry.fsHandle.kind === 'file') {
    return (entry.fsHandle as FileSystemFileHandle).getFile();
  }
  const doc = await openExplorerEntryAsDocument(entry);
  const bytes = doc.bytes ?? new TextEncoder().encode(doc.content);
  return new File([bytes.slice().buffer], entry.name, { lastModified: entry.modifiedMs || Date.now() });
}

export function joinExplorerPath(parentPath: string, childName: string): string {
  const sep = parentPath.includes('\\') ? '\\' : '/';
  return `${parentPath.replace(/[\\/]+$/, '')}${sep}${childName}`;
}

export function parentExplorerPath(currentPath: string, rootPath: string): string | null {
  const normCur = currentPath.replace(/[\\/]+$/, '');
  const normRoot = rootPath.replace(/[\\/]+$/, '');
  if (normCur === normRoot || normCur.length <= normRoot.length) return null;
  const lastSep = Math.max(normCur.lastIndexOf('/'), normCur.lastIndexOf('\\'));
  if (lastSep < normRoot.length) return normRoot;
  return normCur.slice(0, lastSep);
}

export function buildBreadcrumbs(currentPath: string, rootPath: string): Array<{ label: string; path: string }> {
  const sep = rootPath.includes('\\') ? '\\' : '/';
  const normRoot = rootPath.replace(/[\\/]+$/, '');
  const rootLabel = normRoot.split(/[\\/]/).filter(Boolean).pop() || normRoot;
  const crumbs: Array<{ label: string; path: string }> = [{ label: rootLabel, path: normRoot }];
  const normCur = currentPath.replace(/[\\/]+$/, '');
  if (normCur.length <= normRoot.length) return crumbs;
  const relative = normCur.slice(normRoot.length).replace(/^[\\/]+/, '');
  if (!relative) return crumbs;
  let acc = normRoot;
  for (const part of relative.split(/[\\/]/).filter(Boolean)) {
    acc = `${acc}${sep}${part}`;
    crumbs.push({ label: part, path: acc });
  }
  return crumbs;
}

export { formatBytes as formatFileSize };
