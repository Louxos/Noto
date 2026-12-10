export interface DocumentVersionSnapshot {
  id: string;
  docKey: string;
  docName: string;
  savedAt: number;
  label: string;
  sizeBytes: number;
  content: string;
}

const VERSION_STORAGE_KEY = 'noto.version-history.v1';
const MAX_SNAPSHOT_CHARS = 200_000;
const MAX_TOTAL_SNAPSHOTS = 80;

export function buildDocumentVersionKey(name: string, path?: string): string {
  return (path?.trim() || name.trim()).toLowerCase();
}

function readAllSnapshots(): DocumentVersionSnapshot[] {
  try {
    const raw = window.localStorage.getItem(VERSION_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DocumentVersionSnapshot =>
        Boolean(item && typeof item.id === 'string' && typeof item.docKey === 'string' && typeof item.content === 'string'),
    );
  } catch {
    return [];
  }
}

function writeAllSnapshots(entries: DocumentVersionSnapshot[]): void {
  try {
    window.localStorage.setItem(VERSION_STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_TOTAL_SNAPSHOTS)));
  } catch {
    // Quota localStorage atteint : on purge la moitié la plus ancienne
    try {
      const trimmed = entries.slice(0, Math.max(5, Math.floor(entries.length / 2)));
      window.localStorage.setItem(VERSION_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignoré
    }
  }
}

export function listVersionSnapshots(docKey: string): DocumentVersionSnapshot[] {
  return readAllSnapshots()
    .filter((entry) => entry.docKey === docKey)
    .sort((a, b) => b.savedAt - a.savedAt);
}

export function recordVersionSnapshot(options: {
  docKey: string;
  docName: string;
  content: string;
  label?: string;
  maxPerDocument?: number;
}): DocumentVersionSnapshot | null {
  if (!options.content || options.content.length > MAX_SNAPSHOT_CHARS) {
    return null;
  }
  const all = readAllSnapshots();
  const forDoc = all.filter((item) => item.docKey === options.docKey);
  if (forDoc.length > 0 && forDoc[0].content === options.content) {
    return forDoc[0];
  }

  const maxPerDoc = Math.max(1, Math.min(50, options.maxPerDocument ?? 15));
  const snapshot: DocumentVersionSnapshot = {
    id: `ver-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    docKey: options.docKey,
    docName: options.docName,
    savedAt: Date.now(),
    label: options.label ?? 'Enregistrement local',
    sizeBytes: new TextEncoder().encode(options.content).byteLength,
    content: options.content,
  };

  const keptForDoc = [snapshot, ...forDoc].slice(0, maxPerDoc);
  const others = all.filter((item) => item.docKey !== options.docKey);
  writeAllSnapshots([...keptForDoc, ...others]);
  return snapshot;
}

export function deleteVersionSnapshot(id: string): void {
  writeAllSnapshots(readAllSnapshots().filter((entry) => entry.id !== id));
}

export function clearDocumentVersions(docKey: string): void {
  writeAllSnapshots(readAllSnapshots().filter((entry) => entry.docKey !== docKey));
}

export function clearAllVersionSnapshots(): void {
  try {
    window.localStorage.removeItem(VERSION_STORAGE_KEY);
  } catch {
    // Ignoré
  }
}
