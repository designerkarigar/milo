import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import { StyledNotifications } from "./styledComponent";
import { useRequireLogin } from "../../utils/hooks/useRequireLogin";
import { useNotifications } from "../../contexts/NotificationsContext";
import {
  NOTIFICATION_CATEGORIES,
  deleteNotification,
  fetchNotificationInbox,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../utils/Functions/Notifications/notificationsApi";
import { notificationTarget } from "../../utils/Functions/Notifications/notificationRoutes";

const PAGE_SIZE = 20;
const TABS = [{ key: "", label: "All" }, ...NOTIFICATION_CATEGORIES.map((c) => ({ key: c, label: c.charAt(0).toUpperCase() + c.slice(1) }))];

/** "just now", "5 min ago", "3 h ago", "2 days ago", else a date. Accepts ISO strings or epoch millis. */
export const formatRelativeTime = (value, now = Date.now()) => {
  if (value === undefined || value === null || value === "") return "";
  const numeric = Number(value);
  const time = new Date(Number.isFinite(numeric) ? numeric : value).getTime();
  if (Number.isNaN(time)) return "";
  const minutes = Math.floor((now - time) / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return new Date(time).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

const idOf = (item) => item.notificationId || item.id;

export const Notifications = () => {
  const navigate = useNavigate();
  const currentUser = useRequireLogin();
  const { unreadCount, setUnreadCount } = useNotifications();

  const [category, setCategory] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState([]);
  const [pageNo, setPageNo] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const requestSeq = useRef(0);

  const loadPage = useCallback(
    async (page) => {
      const seq = ++requestSeq.current;
      const result = await fetchNotificationInbox({ pageNo: page, pageSize: PAGE_SIZE, category: category || undefined, unreadOnly });
      if (seq !== requestSeq.current) return; // a newer filter change superseded this request
      setItems((prev) => {
        if (page === 0) return result.items;
        const seen = new Set(prev.map(idOf));
        return [...prev, ...result.items.filter((item) => !seen.has(idOf(item)))];
      });
      setPageNo(page);
      setHasMore(result.hasMore);
      setUnreadCount(result.unreadCount);
    },
    [category, unreadOnly, setUnreadCount]
  );

  useEffect(() => {
    if (!currentUser) return;
    setLoading(true);
    loadPage(0)
      .catch((error) => toast.error(error.message))
      .finally(() => setLoading(false));
  }, [currentUser, loadPage]);

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      await loadPage(pageNo + 1);
    } catch (error) {
      toast.error(error.message);
    } finally {
      setLoadingMore(false);
    }
  };

  const openItem = async (item) => {
    if (!item.isRead) {
      setItems((prev) => prev.map((i) => (idOf(i) === idOf(item) ? { ...i, isRead: true } : i)));
      try {
        setUnreadCount(await markNotificationRead({ notificationId: idOf(item) }));
      } catch {
        // opening still works; the badge catches up on the next refresh
      }
    }
    const target = notificationTarget(item);
    if (target) navigate(target.path, { state: target.state });
  };

  const removeItem = async (event, item) => {
    event.stopPropagation();
    const before = items;
    setItems((prev) => prev.filter((i) => idOf(i) !== idOf(item)));
    try {
      setUnreadCount(await deleteNotification(idOf(item)));
    } catch (error) {
      setItems(before);
      toast.error(error.message);
    }
  };

  const markAllRead = async () => {
    try {
      setUnreadCount(await markAllNotificationsRead(category || undefined));
      setItems((prev) => (unreadOnly ? [] : prev.map((i) => ({ ...i, isRead: true }))));
    } catch (error) {
      toast.error(error.message);
    }
  };

  const hasUnreadInView = items.some((i) => !i.isRead);

  return (
    <>
      <StyledNotifications>
        <div className="nt-top">
          <Navbar />
          <div className="nt-banner">
            <h1>Notifications</h1>
            <p>{unreadCount > 0 ? `${unreadCount} unread` : "You're all caught up."}</p>
          </div>
        </div>

        <div className="nt-content">
          <div className="nt-toolbar">
            <div className="nt-tabs" role="tablist">
              {TABS.map((t) => (
                <button
                  key={t.key || "all"}
                  type="button"
                  role="tab"
                  aria-selected={category === t.key}
                  className={`nt-tab ${category === t.key ? "active" : ""}`}
                  onClick={() => setCategory(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="nt-actions">
              <label>
                <input type="checkbox" checked={unreadOnly} onChange={(e) => setUnreadOnly(e.target.checked)} />
                Unread only
              </label>
              <button type="button" className="nt-link-btn" onClick={markAllRead} disabled={!hasUnreadInView}>
                Mark all read
              </button>
            </div>
          </div>

          {loading ? (
            <div className="nt-loading">Loading…</div>
          ) : items.length === 0 ? (
            <div className="nt-empty">{unreadOnly ? "No unread notifications." : "No notifications yet."}</div>
          ) : (
            <>
              {items.map((item) => (
                <div
                  key={idOf(item)}
                  className={`nt-item ${item.isRead ? "" : "unread"}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => openItem(item)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") openItem(item);
                  }}
                >
                  <span className="nt-dot" aria-hidden="true" />
                  <div className="nt-body">
                    <h3 className="nt-title">{item.title || "Milo"}</h3>
                    {item.body ? <p className="nt-text">{item.body}</p> : null}
                    <div className="nt-meta">
                      {[item.category, formatRelativeTime(item.createdAt || item.receivedAt)].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <button type="button" className="nt-delete" aria-label="Delete notification" title="Delete" onClick={(e) => removeItem(e, item)}>
                    ×
                  </button>
                </div>
              ))}
              {hasMore ? (
                <button type="button" className="nt-more" onClick={loadMore} disabled={loadingMore}>
                  {loadingMore ? "Loading…" : "Load more"}
                </button>
              ) : null}
            </>
          )}
        </div>
      </StyledNotifications>
      <Footer />
    </>
  );
};

export default Notifications;
