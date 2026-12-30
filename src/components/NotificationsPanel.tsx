import { useMemo, useState } from "react";
import {
  AlertTriangle, Bell, CalendarDays, Check, CheckCheck, CreditCard, Heart, MailCheck, MailOpen, Settings, Trash2, Wallet, X,
} from "lucide-react";
import type { FinanceNotification } from "../types";

type FilterTab = "unread" | "all" | "bill" | "budget";

export const DISMISSED_NOTIFICATION_PREFIX = "dismissed:";

export function isNotificationDismissed(id: string, storedIds: Set<string>) {
  return storedIds.has(`${DISMISSED_NOTIFICATION_PREFIX}${id}`);
}

export function NotificationsPanel({
  items, readIds, onOpen, onToggleRead, onDismiss, onClearRead, onReadAll, onSettings,
}: {
  items: FinanceNotification[];
  readIds: string[];
  onOpen: (item: FinanceNotification) => void;
  onToggleRead: (id: string) => void;
  onDismiss: (id: string) => void;
  onClearRead: () => void;
  onReadAll: () => void;
  onSettings: () => void;
}) {
  const storedSet = useMemo(() => new Set(readIds), [readIds]);
  const activeItems = useMemo(
    () => items.filter((item) => !isNotificationDismissed(item.id, storedSet)),
    [items, storedSet],
  );
  const unreadItems = useMemo(() => activeItems.filter((item) => !storedSet.has(item.id)), [activeItems, storedSet]);
  const readCount = activeItems.length - unreadItems.length;
  const billCount = useMemo(() => activeItems.filter((item) => item.category === "bill").length, [activeItems]);
  const budgetCount = useMemo(
    () => activeItems.filter((item) => item.category === "budget" || item.category === "account").length,
    [activeItems],
  );

  const [tab, setTab] = useState<FilterTab>("unread");

  const visibleItems = useMemo(() => {
    if (tab === "unread") return unreadItems;
    if (tab === "bill") return activeItems.filter((item) => item.category === "bill");
    if (tab === "budget") return activeItems.filter((item) => item.category === "budget" || item.category === "account");
    return activeItems;
  }, [activeItems, unreadItems, tab]);

  const unreadCount = unreadItems.length;
  const hasAnyAlerts = activeItems.length > 0;

  return (
    <div className="notifications-panel">
      {hasAnyAlerts && (
        <>
          <div className="notifications-toolbar">
            <span className="notifications-count">
              <Bell size={14} />
              {unreadCount ? `${unreadCount} unread` : `${readCount} read`}
            </span>
            <div className="notifications-toolbar-actions">
              {unreadCount > 0 ? (
                <button type="button" className="plain-link" onClick={onReadAll}>
                  <CheckCheck size={14} /> Mark all read
                </button>
              ) : readCount > 0 ? (
                <button type="button" className="plain-link notif-clear-link" onClick={onClearRead}>
                  <Trash2 size={13} /> Clear read ({readCount})
                </button>
              ) : null}
            </div>
          </div>

          <div className="notif-tabs" role="tablist" aria-label="Filter notifications">
            <button type="button" role="tab" aria-selected={tab === "unread"} className={tab === "unread" ? "selected" : ""} onClick={() => setTab("unread")}>
              Unread {unreadCount > 0 && <b>{unreadCount}</b>}
            </button>
            <button type="button" role="tab" aria-selected={tab === "all"} className={tab === "all" ? "selected" : ""} onClick={() => setTab("all")}>
              All <b>{activeItems.length}</b>
            </button>
            <button type="button" role="tab" aria-selected={tab === "bill"} className={tab === "bill" ? "selected" : ""} onClick={() => setTab("bill")}>
              Bills {billCount > 0 && <b>{billCount}</b>}
            </button>
            <button type="button" role="tab" aria-selected={tab === "budget"} className={tab === "budget" ? "selected" : ""} onClick={() => setTab("budget")}>
              Limits {budgetCount > 0 && <b>{budgetCount}</b>}
            </button>
          </div>
        </>
      )}

      {visibleItems.length ? (
        <div className="notification-list">
          {visibleItems.map((item) => {
            const isRead = storedSet.has(item.id);
            const severity = item.severity ?? "info";
            const isLoveLetter = item.kind === "love-letter";
            const Icon = isLoveLetter
              ? Heart
              : item.category === "account"
                ? CreditCard
                : item.category === "budget"
                  ? severity === "critical" ? AlertTriangle : Wallet
                  : severity === "critical" ? AlertTriangle : CalendarDays;

            return (
              <div className={`notification-row ${isRead ? "read" : "unread"} severity-${severity}`} key={item.id}>
                <button type="button" className="notification-item" onClick={() => onOpen(item)}>
                  <span className={`notification-icon ${isLoveLetter ? "love-letter-icon" : `sev-${severity}`}`}>
                    <Icon size={17} fill={isLoveLetter ? "currentColor" : "none"} />
                  </span>
                  <span className="notification-copy">
                    <span className="notification-title-row">
                      <strong>{item.title}</strong>
                      {severity === "critical" && <span className="notif-badge critical">Urgent</span>}
                      {severity === "warning" && <span className="notif-badge warning">Soon</span>}
                    </span>
                    <small>{item.description}</small>
                  </span>
                  {!isRead && <i className={`notif-unread-dot sev-${severity}`} aria-label="Unread" />}
                </button>
                <div className="notif-row-controls">
                  <button
                    type="button"
                    className="icon-btn small-icon-btn notif-toggle-btn"
                    title={isRead ? "Mark as unread" : "Mark as read"}
                    aria-label={isRead ? `Mark ${item.title} as unread` : `Mark ${item.title} as read`}
                    onClick={() => onToggleRead(item.id)}
                  >
                    {isRead ? <MailOpen size={14} /> : <Check size={14} />}
                  </button>
                  <button
                    type="button"
                    className="icon-btn small-icon-btn notif-dismiss-btn"
                    title="Dismiss alert"
                    aria-label={`Dismiss ${item.title}`}
                    onClick={() => onDismiss(item.id)}
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty-state notif-empty">
          <div><MailCheck size={20} /></div>
          <strong>
            {!hasAnyAlerts
              ? "You’re all caught up"
              : tab === "unread"
                ? "No unread alerts"
                : tab === "bill"
                  ? "No bill reminders"
                  : tab === "budget"
                    ? "No budget or card alerts"
                    : "No alerts right now"}
          </strong>
          <span>
            {!hasAnyAlerts
              ? "No upcoming bills, budget limits, or card alerts right now."
              : tab === "unread"
                ? `You’ve read all ${activeItems.length} alert${activeItems.length === 1 ? "" : "s"}. Switch to “All” to revisit them.`
                : tab === "bill"
                  ? "Bills due within 7 days or overdue will show up here."
                  : tab === "budget"
                    ? "Categories over 75% and credit cards over 80% will show up here."
                    : "Upcoming bills, budget limits, and card alerts will appear here."}
          </span>
          {hasAnyAlerts && tab === "unread" && (
            <button type="button" className="plain-link" onClick={() => setTab("all")}>
              View all alerts
            </button>
          )}
        </div>
      )}

      <div className="notification-settings">
        <span>Customize which alerts you receive.</span>
        <button type="button" className="plain-link" onClick={onSettings}>
          <Settings size={14} /> Alert settings
        </button>
      </div>
    </div>
  );
}
