import { useEffect, useState } from 'react';
import {
  Ban,
  Bell,
  CheckCircle2,
  CircleAlert,
  Clock3,
  Eye,
  EyeOff,
  LoaderCircle,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearTaskNotifications,
  collapseTaskNotification,
  stateLabelFr,
  useTaskNotifications,
  type TaskNotificationItem,
} from '../lib/taskNotifications';

interface NotificationTrayProps {
  enabled: boolean;
  autoCollapse: boolean;
  onOpenSecurityReport: (reportId: string, documentId?: string) => void;
  onOpenSecuritySettings?: () => void;
}

function StateIcon({ item }: { item: TaskNotificationItem }) {
  switch (item.state) {
    case 'pending':
      return <Clock3 size={15} className="notif-icon is-pending" />;
    case 'running':
      return <LoaderCircle size={15} className="notif-icon is-running spin" />;
    case 'completed':
      return item.kind === 'security'
        ? <ShieldCheck size={15} className="notif-icon is-completed" />
        : <CheckCircle2 size={15} className="notif-icon is-completed" />;
    case 'attention':
      return <ShieldAlert size={16} className="notif-icon is-attention" />;
    case 'impossible':
    case 'cancelled':
      return <Ban size={15} className="notif-icon is-muted" />;
    case 'error':
      return <CircleAlert size={15} className="notif-icon is-error" />;
  }
}

export function NotificationTray({
  enabled,
  autoCollapse,
  onOpenSecurityReport,
  onOpenSecuritySettings,
}: NotificationTrayProps) {
  const items = useTaskNotifications();
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!autoCollapse) return;
    const timers: number[] = [];
    for (const item of items) {
      if (item.collapsed) continue;
      if (item.state === 'completed' || item.state === 'cancelled' || item.state === 'impossible') {
        const delay = item.state === 'completed' ? 4_000 : 5_200;
        const elapsed = Date.now() - item.updatedAt;
        const remaining = Math.max(250, delay - elapsed);
        timers.push(window.setTimeout(() => collapseTaskNotification(item.id), remaining));
      }
    }
    return () => {
      for (const timer of timers) window.clearTimeout(timer);
    };
  }, [autoCollapse, items]);

  if (!enabled && !drawerOpen) return null;

  const visibleFloating = enabled ? items.filter((item) => !item.collapsed).slice(0, 3) : [];
  const attentionCount = items.filter((item) => item.state === 'attention').length;
  const runningCount = items.filter((item) => item.state === 'running' || item.state === 'pending').length;

  if (items.length === 0 && !drawerOpen) return null;

  return (
    <aside className="notification-tray" aria-label="Notifications et analyses en arrière-plan" aria-live="polite">
      {drawerOpen && (
        <section className="notification-drawer" aria-label="Centre de notifications">
          <header className="notification-drawer-head">
            <div className="notification-drawer-title">
              <strong>Centre de notifications</strong>
              <small>{items.length} entrée{items.length > 1 ? 's' : ''} locale{items.length > 1 ? 's' : ''}</small>
            </div>
            <div className="notification-drawer-actions">
              {items.length > 0 && (
                <button
                  type="button"
                  className="subtle-button"
                  title="Effacer les notifications"
                  onClick={() => { clearTaskNotifications(); setDrawerOpen(false); }}
                >
                  <Trash2 size={12} /> <span>Effacer</span>
                </button>
              )}
              <button
                type="button"
                className="icon-action"
                aria-label="Fermer le centre de notifications"
                onClick={() => setDrawerOpen(false)}
              >
                <X size={15} />
              </button>
            </div>
          </header>
          <div className="notification-drawer-list">
            {items.length === 0 ? (
              <p className="notification-drawer-empty">Aucune analyse ni tâche récente.</p>
            ) : (
              items.map((item) => (
                <div key={item.id} className={`notification-row state-${item.state}`}>
                  <span className={`notification-icon-tile state-${item.state}`}>
                    <StateIcon item={item} />
                  </span>
                  <div className="notification-row-body">
                    <div className="notification-row-top">
                      <strong>{item.title}</strong>
                      <span className={`notification-state-pill state-${item.state}`}>
                        {stateLabelFr(item.state, item.kind)}
                      </span>
                    </div>
                    <p>{item.subtitle}</p>
                    <div className="notification-row-meta">
                      <small>{new Date(item.updatedAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</small>
                      {item.reportId && (
                        <button
                          type="button"
                          className="text-link"
                          onClick={() => {
                            onOpenSecurityReport(item.reportId!, item.documentId);
                            setDrawerOpen(false);
                          }}
                        >
                          <Eye size={12} /> Ouvrir le rapport
                        </button>
                      )}
                      {(item.state === 'running' || item.state === 'pending') && item.onCancel && (
                        <button type="button" className="text-link" onClick={() => item.onCancel?.()}>
                          Annuler
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {visibleFloating.map((item) => {
        const hasProgress = typeof item.progress === 'number' && Number.isFinite(item.progress) && item.state === 'running';
        const percent = hasProgress ? Math.round(Math.max(0, Math.min(1, item.progress!)) * 100) : null;
        return (
          <div key={item.id} className={`notification-card state-${item.state}`}>
            <div className="notification-card-main">
              <span className={`notification-icon-tile state-${item.state}`}>
                <StateIcon item={item} />
              </span>
              <div className="notification-card-copy">
                <div className="notification-card-head">
                  <strong>{stateLabelFr(item.state, item.kind)}</strong>
                  {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                    <span className="notification-badge">{item.badgeCount}</span>
                  )}
                </div>
                <span className="notification-card-title" title={item.title}>{item.title}</span>
                <small className="notification-card-sub">{item.subtitle}</small>
                {percent !== null && (
                  <div className="notification-progress" aria-label={`Progression ${percent} %`}>
                    <div className="notification-progress-bar" style={{ width: `${percent}%` }} />
                  </div>
                )}
              </div>
              <button
                type="button"
                className="notification-dismiss"
                title="Réduire cette notification"
                aria-label={`Réduire la notification ${item.title}`}
                onClick={() => collapseTaskNotification(item.id)}
              >
                <X size={13} />
              </button>
            </div>
            {(item.reportId || ((item.state === 'running' || item.state === 'pending') && item.onCancel)) && (
              <div className="notification-card-actions">
                {item.reportId && (
                  <button
                    type="button"
                    className={`notification-action-btn ${item.state === 'attention' ? 'is-alert' : 'is-primary'}`}
                    onClick={() => onOpenSecurityReport(item.reportId!, item.documentId)}
                  >
                    <Eye size={12} /> <span>Voir le rapport</span>
                  </button>
                )}
                {item.reportId && (
                  <button
                    type="button"
                    className="notification-action-btn"
                    onClick={() => collapseTaskNotification(item.id)}
                  >
                    <EyeOff size={12} /> <span>Ignorer</span>
                  </button>
                )}
                {item.kind === 'security' && onOpenSecuritySettings && (
                  <button
                    type="button"
                    className="notification-action-btn"
                    title="Configurer l’analyse automatique"
                    onClick={() => onOpenSecuritySettings()}
                  >
                    <SlidersHorizontal size={12} /> <span>Paramètres</span>
                  </button>
                )}
                {(item.state === 'running' || item.state === 'pending') && item.onCancel && (
                  <button type="button" className="notification-action-btn" onClick={() => item.onCancel?.()}>
                    <span>Annuler</span>
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}

      <button
        type="button"
        className={`notification-pill-trigger ${attentionCount > 0 ? 'has-attention' : ''} ${runningCount > 0 ? 'is-busy' : ''}`}
        aria-expanded={drawerOpen}
        aria-label="Ouvrir le centre de notifications et d’analyses"
        title="Centre de notifications et historique des analyses"
        onClick={() => setDrawerOpen((open) => !open)}
      >
        {runningCount > 0 ? <LoaderCircle size={13} className="spin" /> : attentionCount > 0 ? <ShieldAlert size={13} /> : <Bell size={13} />}
        <span>
          {runningCount > 0
            ? `${runningCount} analyse${runningCount > 1 ? 's' : ''} en cours`
            : attentionCount > 0
              ? `${attentionCount} à examiner`
              : `${items.length}`}
        </span>
      </button>
    </aside>
  );
}
