// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  buildDocumentVersionKey,
  clearAllVersionSnapshots,
  clearDocumentVersions,
  listVersionSnapshots,
  recordVersionSnapshot,
} from './versionHistory';
import {
  clearTaskNotifications,
  collapseNotificationsForDocument,
  collapseTaskNotification,
  getTaskNotifications,
  stateLabelFr,
  upsertTaskNotification,
} from './taskNotifications';

beforeEach(() => {
  localStorage.clear();
  clearTaskNotifications();
});

afterEach(() => {
  localStorage.clear();
  clearTaskNotifications();
});

describe('versionHistory — instantanés locaux bornés', () => {
  it('enregistre, déduplique et plafonne les versions par document', () => {
    const docKey = buildDocumentVersionKey('notes.md', '/docs/notes.md');

    const first = recordVersionSnapshot({ docKey, docName: 'notes.md', content: 'Version 1', maxPerDocument: 3 });
    expect(first).not.toBeNull();

    // Contenu identique consécutif dédupliqué (retourne l’instantané existant sans dupliquer)
    const duplicate = recordVersionSnapshot({ docKey, docName: 'notes.md', content: 'Version 1', maxPerDocument: 3 });
    expect(duplicate?.id).toBe(first?.id);
    expect(listVersionSnapshots(docKey)).toHaveLength(1);

    recordVersionSnapshot({ docKey, docName: 'notes.md', content: 'Version 2', maxPerDocument: 3 });
    recordVersionSnapshot({ docKey, docName: 'notes.md', content: 'Version 3', maxPerDocument: 3 });
    recordVersionSnapshot({ docKey, docName: 'notes.md', content: 'Version 4', maxPerDocument: 3 });

    const snapshots = listVersionSnapshots(docKey);
    expect(snapshots).toHaveLength(3);
    expect(snapshots.map((s) => s.content)).toEqual(['Version 4', 'Version 3', 'Version 2']);

    clearDocumentVersions(docKey);
    expect(listVersionSnapshots(docKey)).toHaveLength(0);

    recordVersionSnapshot({ docKey, docName: 'notes.md', content: 'Nouvelle version' });
    clearAllVersionSnapshots();
    expect(listVersionSnapshots(docKey)).toHaveLength(0);
  });
});

describe('taskNotifications — gestionnaire de tâches et alertes discrètes', () => {
  it('met à jour, replie à la fermeture du document et nettoie les notifications', () => {
    upsertTaskNotification({
      id: 'sec-1',
      kind: 'security',
      title: 'Inspection de contrat.pdf',
      subtitle: 'En cours…',
      state: 'running',
      documentId: 'doc-42',
    });
    expect(getTaskNotifications()).toHaveLength(1);
    expect(stateLabelFr('running')).toBe('Analyse en cours');

    upsertTaskNotification({
      id: 'sec-1',
      kind: 'security',
      title: 'Éléments cachés détectés',
      subtitle: '2 signalements',
      state: 'attention',
      badgeCount: 2,
      documentId: 'doc-42',
    });
    expect(getTaskNotifications()[0].state).toBe('attention');
    expect(getTaskNotifications()[0].collapsed).toBeFalsy();

    collapseTaskNotification('sec-1');
    expect(getTaskNotifications()[0].collapsed).toBe(true);

    upsertTaskNotification({
      id: 'sec-2',
      kind: 'security',
      title: 'Autre tâche',
      subtitle: 'Terminée',
      state: 'completed',
      documentId: 'doc-99',
    });
    collapseNotificationsForDocument('doc-99');
    expect(getTaskNotifications().find((n) => n.id === 'sec-2')?.collapsed).toBe(true);
  });
});
