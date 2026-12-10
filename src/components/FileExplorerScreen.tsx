import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { revealInFileManager } from '../lib/fileOperations';
import {
  authorizeAndListTauriDir,
  buildBreadcrumbs,
  buildVirtualTreeFromFileList,
  forgetFolder,
  formatFileSize,
  isTauriRuntime,
  joinExplorerPath,
  listBrowserDirectoryHandle,
  listVirtualTreeFolder,
  loadSavedFolders,
  openExplorerEntryAsDocument,
  parentExplorerPath,
  pickTauriDirectory,
  readExplorerEntryBytes,
  rememberFolder,
  supportsDirectoryPicker,
  tauriCopyFile,
  tauriCreateSubfolder,
  tauriDeleteItem,
  tauriRenameOrMove,
  toggleFolderPinned,
  type ExplorerEntry,
  type PinnedFolder,
  type VirtualTreeFolder,
} from '../lib/fileExplorer';
import { formatForDocument } from '../lib/documents/formats';
import { operationsForFormat } from '../lib/operations';
import type { RecentFile } from '../lib/preferences';
import type { OpenDocument } from '../types';

export interface FileExplorerScreenProps {
  recentFiles: RecentFile[];
  onOpenDocuments: (documents: OpenDocument[]) => void;
  onOpenRecentPath?: (path: string) => void;
  onToggleFavoriteRecent?: (path: string) => void;
  onInspectDocumentSecurity: (document: OpenDocument) => void;
  onSendFilesToStudio: (files: File[]) => void;
  onClose: () => void;
  onNotify: (message: string) => void;
}

type SortField = 'name' | 'modified' | 'size' | 'kind';
type KindFilter = 'all' | ExplorerEntry['kindGroup'];

export function FileExplorerScreen({
  recentFiles,
  onOpenDocuments,
  onOpenRecentPath,
  onToggleFavoriteRecent,
  onInspectDocumentSecurity,
  onSendFilesToStudio,
  onClose,
  onNotify,
}: FileExplorerScreenProps) {
  const desktopMode = isTauriRuntime();
  const [savedFolders, setSavedFolders] = useState<PinnedFolder[]>(() => loadSavedFolders());
  const [backendMode, setBackendMode] = useState<'none' | 'tauri' | 'fs-access' | 'virtual'>('none');

  const [rootPath, setRootPath] = useState('');
  const [currentPath, setCurrentPath] = useState('');
  const [entries, setEntries] = useState<ExplorerEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Pile de handles pour File System Access API
  const [fsHandleStack, setFsHandleStack] = useState<Array<{ label: string; path: string; handle: FileSystemDirectoryHandle }>>([]);
  // Arbre virtuel pour le repli navigateur webkitdirectory
  const [virtualRoot, setVirtualRoot] = useState<VirtualTreeFolder | null>(null);
  const [virtualStack, setVirtualStack] = useState<VirtualTreeFolder[]>([]);

  // Affichage, tri et filtrage
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortAsc, setSortAsc] = useState(true);
  const [showHidden, setShowHidden] = useState(false);

  // Sélection et aperçu rapide
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Dialogues d’actions locales sur fichiers (création dossier / renommage / déplacement / confirmation suppression)
  const [dialogState, setDialogState] = useState<
    | null
    | { kind: 'mkdir'; value: string }
    | { kind: 'rename'; entry: ExplorerEntry; value: string }
    | { kind: 'move'; entry: ExplorerEntry; targetDir: string }
    | { kind: 'delete'; entry: ExplorerEntry }
  >(null);

  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const refreshCurrentDir = useCallback(async () => {
    if (backendMode === 'tauri' && currentPath) {
      setLoading(true);
      setErrorMsg(null);
      try {
        const list = await authorizeAndListTauriDir(currentPath, false);
        setEntries(list);
      } catch (error) {
        setErrorMsg(error instanceof Error ? error.message : 'Lecture du dossier impossible.');
      } finally {
        setLoading(false);
      }
    } else if (backendMode === 'fs-access' && fsHandleStack.length > 0) {
      const top = fsHandleStack[fsHandleStack.length - 1];
      setLoading(true);
      try {
        setEntries(await listBrowserDirectoryHandle(top.handle, top.path));
      } catch (error) {
        setErrorMsg(error instanceof Error ? error.message : 'Lecture du dossier impossible.');
      } finally {
        setLoading(false);
      }
    } else if (backendMode === 'virtual' && virtualStack.length > 0) {
      setEntries(listVirtualTreeFolder(virtualStack[virtualStack.length - 1]));
    }
  }, [backendMode, currentPath, fsHandleStack, virtualStack]);

  const openTauriFolderByPath = useCallback(async (dirPath: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await authorizeAndListTauriDir(dirPath, true);
      setBackendMode('tauri');
      setRootPath(dirPath);
      setCurrentPath(dirPath);
      setEntries(list);
      setSelectedIds(new Set());
      setSavedFolders(rememberFolder(dirPath));
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Ouverture du dossier impossible.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleChooseFolder = async () => {
    if (desktopMode) {
      const chosen = await pickTauriDirectory();
      if (chosen) await openTauriFolderByPath(chosen);
      return;
    }
    if (supportsDirectoryPicker()) {
      try {
        const picker = (window as unknown as { showDirectoryPicker: () => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
        const dirHandle = await picker();
        setLoading(true);
        const list = await listBrowserDirectoryHandle(dirHandle, dirHandle.name);
        setBackendMode('fs-access');
        setRootPath(dirHandle.name);
        setCurrentPath(dirHandle.name);
        setFsHandleStack([{ label: dirHandle.name, path: dirHandle.name, handle: dirHandle }]);
        setEntries(list);
        setSelectedIds(new Set());
      } catch (error) {
        if ((error as { name?: string })?.name !== 'AbortError') {
          onNotify('Ouverture du dossier annulée ou refusée par le navigateur.');
        }
      } finally {
        setLoading(false);
      }
      return;
    }
    folderInputRef.current?.click();
  };

  const handleVirtualFolderInput = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const tree = buildVirtualTreeFromFileList(Array.from(fileList));
    setBackendMode('virtual');
    setVirtualRoot(tree);
    setVirtualStack([tree]);
    setRootPath(tree.path);
    setCurrentPath(tree.path);
    setEntries(listVirtualTreeFolder(tree));
    setSelectedIds(new Set());
  };

  const enterSubfolder = async (entry: ExplorerEntry) => {
    if (!entry.isDirectory) return;
    setSelectedIds(new Set());
    if (backendMode === 'tauri') {
      setLoading(true);
      setErrorMsg(null);
      try {
        const list = await authorizeAndListTauriDir(entry.path, false);
        setCurrentPath(entry.path);
        setEntries(list);
      } catch (error) {
        setErrorMsg(error instanceof Error ? error.message : 'Accès au sous-dossier refusé.');
      } finally {
        setLoading(false);
      }
    } else if (backendMode === 'fs-access' && entry.fsHandle?.kind === 'directory') {
      const dirHandle = entry.fsHandle as FileSystemDirectoryHandle;
      setLoading(true);
      try {
        const list = await listBrowserDirectoryHandle(dirHandle, entry.path);
        setFsHandleStack((prev) => [...prev, { label: entry.name, path: entry.path, handle: dirHandle }]);
        setCurrentPath(entry.path);
        setEntries(list);
      } finally {
        setLoading(false);
      }
    } else if (backendMode === 'virtual' && virtualStack.length > 0) {
      const cur = virtualStack[virtualStack.length - 1];
      const sub = cur.subfolders.get(entry.name);
      if (sub) {
        setVirtualStack((prev) => [...prev, sub]);
        setCurrentPath(sub.path);
        setEntries(listVirtualTreeFolder(sub));
      }
    }
  };

  const navigateToBreadcrumb = async (targetPath: string, index: number) => {
    setSelectedIds(new Set());
    if (backendMode === 'tauri') {
      setLoading(true);
      try {
        const list = await authorizeAndListTauriDir(targetPath, false);
        setCurrentPath(targetPath);
        setEntries(list);
      } finally {
        setLoading(false);
      }
    } else if (backendMode === 'fs-access') {
      const nextStack = fsHandleStack.slice(0, index + 1);
      if (nextStack.length > 0) {
        const top = nextStack[nextStack.length - 1];
        setFsHandleStack(nextStack);
        setCurrentPath(top.path);
        setEntries(await listBrowserDirectoryHandle(top.handle, top.path));
      }
    } else if (backendMode === 'virtual' && virtualRoot) {
      const nextStack = virtualStack.slice(0, index + 1);
      if (nextStack.length > 0) {
        const top = nextStack[nextStack.length - 1];
        setVirtualStack(nextStack);
        setCurrentPath(top.path);
        setEntries(listVirtualTreeFolder(top));
      }
    }
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = entries.filter((entry) => {
      if (!showHidden && entry.name.startsWith('.')) return false;
      if (kindFilter !== 'all' && entry.kindGroup !== kindFilter) return false;
      if (q && !entry.name.toLowerCase().includes(q) && !entry.kindLabel.toLowerCase().includes(q)) return false;
      return true;
    });

    list.sort((a, b) => {
      // Toujours garder les dossiers en tête
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      let cmp = 0;
      if (sortField === 'name') {
        cmp = a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' });
      } else if (sortField === 'modified') {
        cmp = a.modifiedMs - b.modifiedMs;
      } else if (sortField === 'size') {
        cmp = a.size - b.size;
      } else {
        cmp = a.kindLabel.localeCompare(b.kindLabel, 'fr');
      }
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [entries, kindFilter, searchQuery, showHidden, sortAsc, sortField]);

  const selectedEntries = useMemo(
    () => filteredEntries.filter((entry) => selectedIds.has(entry.id)),
    [filteredEntries, selectedIds],
  );

  const primarySelected = selectedEntries.length === 1 ? selectedEntries[0] : null;

  // Chargement paresseux d’un aperçu léger pour le fichier sélectionné
  useEffect(() => {
    setPreviewText(null);
    setPreviewImageUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return null;
    });
    if (!primarySelected || primarySelected.isDirectory) return;

    let cancelled = false;
    if (
      (primarySelected.kindGroup === 'text' || primarySelected.kindGroup === 'code' || primarySelected.kindGroup === 'table')
      && primarySelected.size <= 512 * 1024
    ) {
      void readExplorerEntryBytes(primarySelected)
        .then((file) => file.text())
        .then((txt) => {
          if (!cancelled) setPreviewText(txt.slice(0, 1_200));
        })
        .catch(() => {});
    } else if (primarySelected.kindGroup === 'image' && primarySelected.size <= 15 * 1024 * 1024) {
      void readExplorerEntryBytes(primarySelected)
        .then((file) => {
          if (cancelled) return;
          const url = URL.createObjectURL(file);
          setPreviewImageUrl(url);
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
    };
  }, [primarySelected]);

  const handleOpenSelected = async (targets: ExplorerEntry[] = selectedEntries) => {
    const fileEntries = targets.filter((e) => !e.isDirectory);
    if (fileEntries.length === 0) {
      if (targets.length === 1 && targets[0].isDirectory) {
        await enterSubfolder(targets[0]);
      }
      return;
    }
    try {
      const opened: OpenDocument[] = [];
      for (const item of fileEntries.slice(0, 15)) {
        opened.push(await openExplorerEntryAsDocument(item));
      }
      onOpenDocuments(opened);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Ouverture impossible.');
    }
  };

  const handleSendSelectedToStudio = async () => {
    const fileEntries = selectedEntries.filter((e) => !e.isDirectory);
    if (!fileEntries.length) return;
    try {
      const files: File[] = [];
      for (const entry of fileEntries) {
        files.push(await readExplorerEntryBytes(entry));
      }
      onSendFilesToStudio(files);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Préparation pour l’atelier impossible.');
    }
  };

  const handleInspectSelectedSecurity = async () => {
    if (!primarySelected || primarySelected.isDirectory) return;
    try {
      const doc = await openExplorerEntryAsDocument(primarySelected);
      onInspectDocumentSecurity(doc);
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Inspection impossible.');
    }
  };

  const canMutateDisk = backendMode === 'tauri' || backendMode === 'fs-access';

  const executeCreateFolder = async (folderName: string) => {
    const clean = folderName.trim();
    if (!clean) return;
    try {
      if (backendMode === 'tauri') {
        await tauriCreateSubfolder(currentPath, clean);
      } else if (backendMode === 'fs-access' && fsHandleStack.length > 0) {
        const dir = fsHandleStack[fsHandleStack.length - 1].handle;
        await dir.getDirectoryHandle(clean, { create: true });
      }
      setDialogState(null);
      onNotify(`Dossier « ${clean} » créé.`);
      await refreshCurrentDir();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Création du dossier refusée.');
    }
  };

  const executeDuplicateFile = async (entry: ExplorerEntry) => {
    if (entry.isDirectory) return;
    const dot = entry.name.lastIndexOf('.');
    const copyName = dot > 0
      ? `${entry.name.slice(0, dot)} - copie${entry.name.slice(dot)}`
      : `${entry.name} - copie`;
    try {
      if (backendMode === 'tauri') {
        await tauriCopyFile(entry.path, joinExplorerPath(currentPath, copyName));
      } else if (backendMode === 'fs-access' && fsHandleStack.length > 0) {
        const dir = fsHandleStack[fsHandleStack.length - 1].handle;
        const srcFile = await readExplorerEntryBytes(entry);
        const newHandle = await dir.getFileHandle(copyName, { create: true });
        const writable = await newHandle.createWritable();
        await writable.write(await srcFile.arrayBuffer());
        await writable.close();
      }
      onNotify(`Copie créée : « ${copyName} ».`);
      await refreshCurrentDir();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Duplication impossible.');
    }
  };

  const executeRename = async (entry: ExplorerEntry, newName: string) => {
    const clean = newName.trim();
    if (!clean || clean === entry.name) {
      setDialogState(null);
      return;
    }
    try {
      if (backendMode === 'tauri') {
        await tauriRenameOrMove(entry.path, joinExplorerPath(currentPath, clean));
        setDialogState(null);
        onNotify(`Renommé en « ${clean} ».`);
        await refreshCurrentDir();
      } else {
        onNotify('Le renommage direct sur disque requiert l’application de bureau Noto.');
        setDialogState(null);
      }
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Renommage impossible.');
    }
  };

  const executeMove = async (entry: ExplorerEntry, targetDir: string) => {
    const cleanDir = targetDir.trim();
    if (!cleanDir) return;
    try {
      if (backendMode === 'tauri') {
        await tauriRenameOrMove(entry.path, joinExplorerPath(cleanDir, entry.name));
        setDialogState(null);
        setSelectedIds(new Set());
        onNotify(`Déplacé vers « ${cleanDir} ».`);
        await refreshCurrentDir();
      }
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Déplacement impossible.');
    }
  };

  const executeDelete = async (entry: ExplorerEntry) => {
    try {
      if (backendMode === 'tauri') {
        await tauriDeleteItem(entry.path);
      } else if (backendMode === 'fs-access' && fsHandleStack.length > 0) {
        const dir = fsHandleStack[fsHandleStack.length - 1].handle;
        await dir.removeEntry(entry.name, { recursive: false });
      }
      setDialogState(null);
      setSelectedIds(new Set());
      onNotify(`« ${entry.name} » supprimé.`);
      await refreshCurrentDir();
    } catch (error) {
      onNotify(error instanceof Error ? error.message : 'Suppression impossible.');
    }
  };

  const breadcrumbs = useMemo(
    () => (rootPath && currentPath ? buildBreadcrumbs(currentPath, rootPath) : []),
    [currentPath, rootPath],
  );

  const upPath = rootPath && currentPath ? parentExplorerPath(currentPath, rootPath) : null;

  const compatibleOpsCount = useMemo(() => {
    if (!primarySelected || primarySelected.isDirectory) return 0;
    const fmt = formatForDocument(primarySelected.name);
    return fmt ? operationsForFormat(fmt).length : 0;
  }, [primarySelected]);

  return (
    <section className="explorer-screen" aria-label="Explorateur de fichiers Noto">
      <input
        ref={folderInputRef}
        type="file"
        // @ts-expect-error Attribut standard de sélection de dossier en navigateur
        webkitdirectory=""
        multiple
        hidden
        onChange={(e) => {
          handleVirtualFolderInput(e.target.files);
          e.target.value = '';
        }}
      />

      <header className="explorer-topbar">
        <div className="explorer-topbar-title">
          <h2>Explorateur de fichiers</h2>
          <span className="explorer-mode-badge">
            {backendMode === 'tauri'
              ? 'Accès disque local encadré'
              : backendMode === 'fs-access'
                ? 'Dossier navigateur autorisé'
                : backendMode === 'virtual'
                  ? 'Aperçu de dossier importé (lecture seule)'
                  : 'Sélectionnez un dossier'}
          </span>
        </div>
        <div className="explorer-topbar-actions">
          <button type="button" className="primary-button" onClick={() => void handleChooseFolder()}>
            Ouvrir un dossier…
          </button>
          {!desktopMode && supportsDirectoryPicker() && (
            <button type="button" className="ghost-button" onClick={() => folderInputRef.current?.click()}>
              Importer en lecture seule
            </button>
          )}
          <button type="button" className="ghost-button" onClick={onClose}>
            Retour au document
          </button>
        </div>
      </header>

      <div className="explorer-layout">
        {/* Colonne gauche : Dossiers épinglés / récents et fichiers favoris */}
        <aside className="explorer-sidebar" aria-label="Accès rapides">
          {desktopMode && (
            <div className="explorer-sidebar-group">
              <h3>Dossiers épinglés & récents</h3>
              {savedFolders.length === 0 ? (
                <p className="explorer-muted">Ouvrez un dossier local pour le retrouver ici.</p>
              ) : (
                <ul className="explorer-folder-list">
                  {savedFolders.map((folder) => (
                    <li key={folder.path} className={rootPath === folder.path ? 'is-active' : ''}>
                      <button
                        type="button"
                        className="explorer-folder-btn"
                        onClick={() => void openTauriFolderByPath(folder.path)}
                        title={folder.path}
                      >
                        <span>📁 {folder.name}</span>
                      </button>
                      <button
                        type="button"
                        className="explorer-pin-btn"
                        title={folder.pinned ? 'Désépingler' : 'Épingler ce dossier'}
                        onClick={() => setSavedFolders(toggleFolderPinned(folder.path))}
                      >
                        {folder.pinned ? '★' : '☆'}
                      </button>
                      <button
                        type="button"
                        className="explorer-pin-btn"
                        title="Retirer de la liste"
                        onClick={() => setSavedFolders(forgetFolder(folder.path))}
                      >
                        ×
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="explorer-sidebar-group">
            <h3>Fichiers favoris & récents</h3>
            {recentFiles.length === 0 ? (
              <p className="explorer-muted">Aucun fichier récent mémorisé.</p>
            ) : (
              <ul className="explorer-folder-list">
                {[...recentFiles]
                  .sort((a, b) => Number(Boolean(b.favorite)) - Number(Boolean(a.favorite)))
                  .slice(0, 12)
                  .map((rf) => (
                    <li key={rf.path}>
                      <button
                        type="button"
                        className="explorer-folder-btn"
                        onClick={() => onOpenRecentPath?.(rf.path)}
                        title={rf.path}
                      >
                        <span>{rf.name}</span>
                      </button>
                      {onToggleFavoriteRecent && (
                        <button
                          type="button"
                          className="explorer-pin-btn"
                          title={rf.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                          onClick={() => onToggleFavoriteRecent(rf.path)}
                        >
                          {rf.favorite ? '★' : '☆'}
                        </button>
                      )}
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </aside>

        {/* Zone centrale : Barre d’adresse, filtres, actions et liste/grille */}
        <div className="explorer-main">
          {backendMode === 'none' ? (
            <div className="explorer-welcome">
              <h3>Parcourez vos dossiers directement dans Noto</h3>
              <p>
                Naviguez dans l’arborescence de vos dossiers, filtrez par format, prévisualisez vos documents,
                lancez une inspection de sécurité ou envoyez plusieurs fichiers vers l’Atelier en un clic.
              </p>
              {!desktopMode && (
                <p className="explorer-muted">
                  Mode navigateur : l’accès se limite strictement au dossier que vous sélectionnez explicitement.
                </p>
              )}
              <button type="button" className="primary-button" onClick={() => void handleChooseFolder()}>
                Choisir un dossier local…
              </button>
            </div>
          ) : (
            <>
              <div className="explorer-nav-row">
                <button
                  type="button"
                  className="ghost-button small-button"
                  disabled={!upPath}
                  onClick={() => {
                    if (upPath && breadcrumbs.length >= 2) {
                      void navigateToBreadcrumb(upPath, breadcrumbs.length - 2);
                    }
                  }}
                  title="Dossier parent"
                >
                  ↑ Parent
                </button>

                <nav className="explorer-breadcrumbs" aria-label="Fil d’Ariane">
                  {breadcrumbs.map((crumb, idx) => (
                    <span key={crumb.path} className="explorer-crumb-item">
                      {idx > 0 && <span className="explorer-crumb-sep">/</span>}
                      <button
                        type="button"
                        className={idx === breadcrumbs.length - 1 ? 'is-current' : ''}
                        onClick={() => void navigateToBreadcrumb(crumb.path, idx)}
                      >
                        {crumb.label}
                      </button>
                    </span>
                  ))}
                </nav>

                <button
                  type="button"
                  className="ghost-button small-button"
                  onClick={() => void refreshCurrentDir()}
                  title="Actualiser ce dossier"
                >
                  Actualiser
                </button>
              </div>

              <div className="explorer-controls-row">
                <input
                  type="search"
                  className="explorer-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrer dans ce dossier…"
                  aria-label="Filtrer les éléments du dossier"
                />

                <select
                  value={kindFilter}
                  onChange={(e) => setKindFilter(e.target.value as KindFilter)}
                  aria-label="Filtrer par famille de format"
                >
                  <option value="all">Tous les types</option>
                  <option value="folder">Dossiers</option>
                  <option value="pdf">PDF</option>
                  <option value="text">Texte & Markdown</option>
                  <option value="office">Bureautique & ePub</option>
                  <option value="image">Images</option>
                  <option value="table">Tableaux (CSV / XLSX)</option>
                  <option value="code">Code & Config</option>
                  <option value="archive">Archives</option>
                </select>

                <select
                  value={sortField}
                  onChange={(e) => setSortField(e.target.value as SortField)}
                  aria-label="Trier par"
                >
                  <option value="name">Trier : Nom</option>
                  <option value="modified">Trier : Date</option>
                  <option value="size">Trier : Taille</option>
                  <option value="kind">Trier : Type</option>
                </select>

                <button
                  type="button"
                  className="ghost-button small-button"
                  onClick={() => setSortAsc((v) => !v)}
                  title="Inverser l’ordre de tri"
                >
                  {sortAsc ? '↑ Croissant' : '↓ Décroissant'}
                </button>

                <label className="explorer-checkbox">
                  <input
                    type="checkbox"
                    checked={showHidden}
                    onChange={(e) => setShowHidden(e.target.checked)}
                  />
                  <span>Fichiers cachés</span>
                </label>

                <div className="segmented" role="group" aria-label="Mode d’affichage">
                  <button
                    type="button"
                    className={viewMode === 'list' ? 'is-active' : ''}
                    onClick={() => setViewMode('list')}
                  >
                    Liste
                  </button>
                  <button
                    type="button"
                    className={viewMode === 'grid' ? 'is-active' : ''}
                    onClick={() => setViewMode('grid')}
                  >
                    Grille
                  </button>
                </div>
              </div>

              {/* Barre d’actions contextuelles */}
              <div className="explorer-action-bar">
                {canMutateDisk && (
                  <button
                    type="button"
                    className="ghost-button small-button"
                    onClick={() => setDialogState({ kind: 'mkdir', value: '' })}
                  >
                    + Nouveau dossier
                  </button>
                )}

                {selectedEntries.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="primary-button small-button"
                      onClick={() => void handleOpenSelected()}
                    >
                      Ouvrir ({selectedEntries.length})
                    </button>
                    {selectedEntries.some((e) => !e.isDirectory) && (
                      <button
                        type="button"
                        className="secondary-button small-button"
                        onClick={() => void handleSendSelectedToStudio()}
                      >
                        Envoyer vers l’Atelier
                      </button>
                    )}
                    {primarySelected && !primarySelected.isDirectory && (
                      <button
                        type="button"
                        className="ghost-button small-button"
                        onClick={() => void handleInspectSelectedSecurity()}
                      >
                        Inspecter les contenus cachés
                      </button>
                    )}
                    {primarySelected && !primarySelected.isDirectory && canMutateDisk && (
                      <button
                        type="button"
                        className="ghost-button small-button"
                        onClick={() => void executeDuplicateFile(primarySelected)}
                      >
                        Dupliquer
                      </button>
                    )}
                    {primarySelected && backendMode === 'tauri' && (
                      <>
                        <button
                          type="button"
                          className="ghost-button small-button"
                          onClick={() => setDialogState({ kind: 'rename', entry: primarySelected, value: primarySelected.name })}
                        >
                          Renommer
                        </button>
                        <button
                          type="button"
                          className="ghost-button small-button"
                          onClick={() => setDialogState({ kind: 'move', entry: primarySelected, targetDir: upPath || rootPath })}
                        >
                          Déplacer…
                        </button>
                        <button
                          type="button"
                          className="ghost-button small-button"
                          onClick={() => void revealInFileManager(primarySelected.path)}
                        >
                          Afficher dans le système
                        </button>
                      </>
                    )}
                    {primarySelected && canMutateDisk && (
                      <button
                        type="button"
                        className="ghost-button small-button danger-text"
                        onClick={() => setDialogState({ kind: 'delete', entry: primarySelected })}
                      >
                        Supprimer…
                      </button>
                    )}
                  </>
                )}
              </div>

              {errorMsg && <p className="explorer-error" role="alert">{errorMsg}</p>}

              {loading ? (
                <p className="explorer-muted">Lecture du dossier en cours…</p>
              ) : filteredEntries.length === 0 ? (
                <p className="explorer-muted">Aucun élément à afficher dans ce dossier avec les filtres actifs.</p>
              ) : viewMode === 'list' ? (
                <div className="explorer-table-wrap">
                  <table className="explorer-table">
                    <thead>
                      <tr>
                        <th>Nom</th>
                        <th>Type</th>
                        <th>Taille</th>
                        <th>Modifié le</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredEntries.map((entry) => {
                        const isSelected = selectedIds.has(entry.id);
                        return (
                          <tr
                            key={entry.id}
                            className={isSelected ? 'is-selected' : ''}
                            onClick={(e) => {
                              if (e.ctrlKey || e.metaKey) {
                                setSelectedIds((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(entry.id)) next.delete(entry.id);
                                  else next.add(entry.id);
                                  return next;
                                });
                              } else {
                                setSelectedIds(new Set([entry.id]));
                              }
                            }}
                            onDoubleClick={() => {
                              if (entry.isDirectory) void enterSubfolder(entry);
                              else void handleOpenSelected([entry]);
                            }}
                          >
                            <td className="explorer-cell-name">
                              <span className="explorer-entry-icon" aria-hidden="true">
                                {entry.isDirectory ? '📁' : entry.kindGroup === 'pdf' ? '📕' : entry.kindGroup === 'image' ? '🖼️' : '📄'}
                              </span>
                              <span>{entry.name}</span>
                            </td>
                            <td>{entry.kindLabel}</td>
                            <td>{entry.isDirectory ? '—' : formatFileSize(entry.size)}</td>
                            <td>{entry.modifiedMs ? new Date(entry.modifiedMs).toLocaleString('fr-FR') : '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="explorer-grid">
                  {filteredEntries.map((entry) => {
                    const isSelected = selectedIds.has(entry.id);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        className={`explorer-grid-card ${isSelected ? 'is-selected' : ''}`}
                        onClick={(e) => {
                          if (e.ctrlKey || e.metaKey) {
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(entry.id)) next.delete(entry.id);
                              else next.add(entry.id);
                              return next;
                            });
                          } else {
                            setSelectedIds(new Set([entry.id]));
                          }
                        }}
                        onDoubleClick={() => {
                          if (entry.isDirectory) void enterSubfolder(entry);
                          else void handleOpenSelected([entry]);
                        }}
                      >
                        <span className="explorer-grid-icon" aria-hidden="true">
                          {entry.isDirectory ? '📁' : entry.kindGroup === 'pdf' ? '📕' : entry.kindGroup === 'image' ? '🖼️' : '📄'}
                        </span>
                        <strong className="explorer-grid-name">{entry.name}</strong>
                        <span className="explorer-grid-meta">
                          {entry.isDirectory ? 'Dossier' : `${entry.extension.toUpperCase() || 'Fichier'} · ${formatFileSize(entry.size)}`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>

        {/* Colonne droite : Panneau d’aperçu rapide et métadonnées */}
        <aside className="explorer-preview-pane" aria-label="Aperçu et propriétés">
          {primarySelected ? (
            <div className="explorer-preview-content">
              <h3>{primarySelected.name}</h3>
              <dl className="explorer-meta-dl">
                <dt>Type</dt>
                <dd>{primarySelected.kindLabel}</dd>
                {!primarySelected.isDirectory && (
                  <>
                    <dt>Taille</dt>
                    <dd>{formatFileSize(primarySelected.size)} ({primarySelected.size.toLocaleString('fr-FR')} o)</dd>
                  </>
                )}
                {primarySelected.modifiedMs > 0 && (
                  <>
                    <dt>Modification</dt>
                    <dd>{new Date(primarySelected.modifiedMs).toLocaleString('fr-FR')}</dd>
                  </>
                )}
                <dt>Chemin</dt>
                <dd className="explorer-path-break">{primarySelected.path}</dd>
                {!primarySelected.isDirectory && (
                  <>
                    <dt>Outils d’Atelier compatibles</dt>
                    <dd>{compatibleOpsCount} opération(s)</dd>
                  </>
                )}
              </dl>

              {previewImageUrl && (
                <div className="explorer-thumb-box">
                  <img src={previewImageUrl} alt={`Aperçu de ${primarySelected.name}`} />
                </div>
              )}

              {previewText !== null && (
                <pre className="explorer-text-snippet">{previewText || '(fichier vide)'}</pre>
              )}

              <div className="explorer-preview-buttons">
                <button type="button" className="primary-button" onClick={() => void handleOpenSelected([primarySelected])}>
                  {primarySelected.isDirectory ? 'Ouvrir ce dossier' : 'Ouvrir dans Noto'}
                </button>
                {!primarySelected.isDirectory && (
                  <>
                    <button type="button" className="secondary-button" onClick={() => void handleInspectSelectedSecurity()}>
                      Analyser les contenus cachés
                    </button>
                    <button type="button" className="ghost-button" onClick={() => void handleSendSelectedToStudio()}>
                      Ouvrir dans l’Atelier
                    </button>
                  </>
                )}
              </div>
            </div>
          ) : selectedEntries.length > 1 ? (
            <div className="explorer-preview-content">
              <h3>{selectedEntries.length} éléments sélectionnés</h3>
              <p className="explorer-muted">
                Taille cumulée : {formatFileSize(selectedEntries.reduce((acc, e) => acc + e.size, 0))}
              </p>
              <div className="explorer-preview-buttons">
                <button type="button" className="primary-button" onClick={() => void handleOpenSelected()}>
                  Ouvrir la sélection
                </button>
                <button type="button" className="secondary-button" onClick={() => void handleSendSelectedToStudio()}>
                  Traiter en lot dans l’Atelier
                </button>
              </div>
            </div>
          ) : (
            <p className="explorer-muted">
              Sélectionnez un fichier ou un dossier pour afficher ses propriétés et un aperçu rapide.
            </p>
          )}
        </aside>
      </div>

      {/* Dialogues modaux de confirmation d’écriture disque */}
      {dialogState && (
        <div className="modal-backdrop" role="dialog" aria-modal="true">
          <div className="modal-card small-modal">
            {dialogState.kind === 'mkdir' && (
              <>
                <header className="modal-header"><h3>Nouveau dossier</h3></header>
                <div className="modal-body">
                  <label className="field-label">
                    <span>Nom du dossier</span>
                    <input
                      type="text"
                      value={dialogState.value}
                      autoFocus
                      onChange={(e) => setDialogState({ kind: 'mkdir', value: e.target.value })}
                    />
                  </label>
                </div>
                <footer className="modal-footer">
                  <button type="button" className="ghost-button" onClick={() => setDialogState(null)}>Annuler</button>
                  <button type="button" className="primary-button" onClick={() => void executeCreateFolder(dialogState.value)}>
                    Créer
                  </button>
                </footer>
              </>
            )}

            {dialogState.kind === 'rename' && (
              <>
                <header className="modal-header"><h3>Renommer « {dialogState.entry.name} »</h3></header>
                <div className="modal-body">
                  <label className="field-label">
                    <span>Nouveau nom</span>
                    <input
                      type="text"
                      value={dialogState.value}
                      autoFocus
                      onChange={(e) => setDialogState({ ...dialogState, value: e.target.value })}
                    />
                  </label>
                </div>
                <footer className="modal-footer">
                  <button type="button" className="ghost-button" onClick={() => setDialogState(null)}>Annuler</button>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => void executeRename(dialogState.entry, dialogState.value)}
                  >
                    Renommer
                  </button>
                </footer>
              </>
            )}

            {dialogState.kind === 'move' && (
              <>
                <header className="modal-header"><h3>Déplacer « {dialogState.entry.name} »</h3></header>
                <div className="modal-body">
                  <label className="field-label">
                    <span>Dossier de destination (dans un dossier autorisé)</span>
                    <input
                      type="text"
                      value={dialogState.targetDir}
                      autoFocus
                      onChange={(e) => setDialogState({ ...dialogState, targetDir: e.target.value })}
                    />
                  </label>
                </div>
                <footer className="modal-footer">
                  <button type="button" className="ghost-button" onClick={() => setDialogState(null)}>Annuler</button>
                  <button
                    type="button"
                    className="primary-button"
                    onClick={() => void executeMove(dialogState.entry, dialogState.targetDir)}
                  >
                    Déplacer
                  </button>
                </footer>
              </>
            )}

            {dialogState.kind === 'delete' && (
              <>
                <header className="modal-header"><h3>Confirmer la suppression</h3></header>
                <div className="modal-body">
                  <p>
                    Voulez-vous vraiment supprimer définitivement{' '}
                    <strong>« {dialogState.entry.name} »</strong> ?
                  </p>
                  <p className="explorer-muted">
                    {dialogState.entry.isDirectory
                      ? 'Seuls les dossiers vides peuvent être supprimés par sécurité.'
                      : 'Cette suppression agit directement sur le fichier sélectionné.'}
                  </p>
                </div>
                <footer className="modal-footer">
                  <button type="button" className="ghost-button" onClick={() => setDialogState(null)}>Annuler</button>
                  <button
                    type="button"
                    className="primary-button danger-button"
                    onClick={() => void executeDelete(dialogState.entry)}
                  >
                    Supprimer définitivement
                  </button>
                </footer>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
