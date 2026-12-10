import { useSyncExternalStore } from 'react';

export type TaskNotificationState =
  | 'pending'
  | 'running'
  | 'completed'
  | 'attention'
  | 'impossible'
  | 'error'
  | 'cancelled';

export type TaskNotificationKind = 'security' | 'job' | 'system';

export interface TaskNotificationItem {
  id: string;
  kind: TaskNotificationKind;
  title: string;
  subtitle: string;
  state: TaskNotificationState;
  /** Progression réelle entre 0 et 1 uniquement lorsqu’elle est mesurable. */
  progress?: number;
  /** Nombre d’éléments signalés (ex. résultats d’analyse). */
  badgeCount?: number;
  /** Identifiant de document associé (permet le repli automatique à la fermeture de l’onglet). */
  documentId?: string;
  /** Identifiant du rapport associé pour réouverture. */
  reportId?: string;
  createdAt: number;
  updatedAt: number;
  /** Masqué de la pile flottante (reste consultable dans le centre de notifications). */
  collapsed?: boolean;
  onCancel?: () => void;
}

const MAX_NOTIFICATIONS = 40;

let items: TaskNotificationItem[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function getTaskNotifications(): TaskNotificationItem[] {
  return items;
}

export function subscribeTaskNotifications(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTaskNotifications(): TaskNotificationItem[] {
  return useSyncExternalStore(subscribeTaskNotifications, getTaskNotifications, getTaskNotifications);
}

export function upsertTaskNotification(
  input: Omit<TaskNotificationItem, 'createdAt' | 'updatedAt'> & { createdAt?: number },
): TaskNotificationItem {
  const now = Date.now();
  const existingIndex = items.findIndex((entry) => entry.id === input.id);
  const previous = existingIndex >= 0 ? items[existingIndex] : undefined;
  const nextItem: TaskNotificationItem = {
    ...previous,
    ...input,
    createdAt: previous?.createdAt ?? input.createdAt ?? now,
    updatedAt: now,
  };
  if (existingIndex >= 0) {
    const copy = [...items];
    copy[existingIndex] = nextItem;
    items = copy;
  } else {
    items = [nextItem, ...items].slice(0, MAX_NOTIFICATIONS);
  }
  emit();
  return nextItem;
}

export function collapseTaskNotification(id: string): void {
  const target = items.find((entry) => entry.id === id);
  if (!target || target.collapsed) return;
  items = items.map((entry) => (entry.id === id ? { ...entry, collapsed: true, updatedAt: Date.now() } : entry));
  emit();
}

export function collapseNotificationsForDocument(documentId: string): void {
  let changed = false;
  items = items.map((entry) => {
    if (entry.documentId === documentId && !entry.collapsed) {
      changed = true;
      return { ...entry, collapsed: true, onCancel: undefined, updatedAt: Date.now() };
    }
    return entry;
  });
  if (changed) emit();
}

export function removeTaskNotification(id: string): void {
  const next = items.filter((entry) => entry.id !== id);
  if (next.length === items.length) return;
  items = next;
  emit();
}

export function clearTaskNotifications(): void {
  if (!items.length) return;
  items = [];
  emit();
}

export function stateLabelFr(state: TaskNotificationState, kind: TaskNotificationKind = 'security'): string {
  const prefix = kind === 'security' ? 'Analyse ' : '';
  switch (state) {
    case 'pending': return kind === 'security' ? 'Analyse en attente' : 'En attente';
    case 'running': return kind === 'security' ? 'Analyse en cours' : 'Traitement en cours';
    case 'completed': return kind === 'security' ? 'Analyse terminée' : 'Terminé';
    case 'attention': return 'Éléments à examiner';
    case 'impossible': return `${prefix}impossible`.replace(/^analyse/, 'Analyse');
    case 'error': return 'Erreur';
    case 'cancelled': return kind === 'security' ? 'Analyse annulée' : 'Annulé';
  }
}
