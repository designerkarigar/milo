import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useAuth } from "./AuthContext";
import { fetchUnreadNotificationCount } from "../utils/Functions/Notifications/notificationsApi";
import { FOREGROUND_NOTIFICATION_EVENT } from "../utils/Functions/Notifications/browserFcmRegistration";
import { notificationTarget } from "../utils/Functions/Notifications/notificationRoutes";

const POLL_INTERVAL_MS = 120000;

const NotificationsContext = createContext({
  unreadCount: 0,
  setUnreadCount: () => {},
  refreshUnreadCount: () => {},
});

export const useNotifications = () => useContext(NotificationsContext);

/**
 * Unread badge state for the signed-in (Firebase) user. Refreshes on sign-in, when the tab becomes
 * visible again, every 2 minutes while visible, and on every foreground push (which is also toasted,
 * click → deep-link). Pages that change read state push the server's new count via `setUnreadCount`.
 * Must be rendered inside the Router (uses navigate for toast clicks).
 */
export const NotificationsProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  const refreshUnreadCount = useCallback(async () => {
    if (!currentUser) {
      setUnreadCount(0);
      return;
    }
    try {
      setUnreadCount(await fetchUnreadNotificationCount());
    } catch {
      // badge is best-effort; keep the last known count
    }
  }, [currentUser]);

  useEffect(() => {
    refreshUnreadCount();
  }, [refreshUnreadCount]);

  useEffect(() => {
    if (!currentUser) return undefined;
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshUnreadCount();
    };
    const timer = window.setInterval(onVisible, POLL_INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [currentUser, refreshUnreadCount]);

  useEffect(() => {
    if (!currentUser) return undefined;
    const onForegroundPush = (event) => {
      const message = event.detail || {};
      const data = message.data || {};
      const title = message.notification?.title || data.title || "Milo";
      const body = message.notification?.body || data.body || "";
      const target = notificationTarget(data);
      toast.info(
        <div>
          <strong>{title}</strong>
          {body ? <div>{body}</div> : null}
        </div>,
        {
          onClick: () => (target ? navigate(target.path, { state: target.state }) : navigate("/notifications")),
        }
      );
      refreshUnreadCount();
    };
    window.addEventListener(FOREGROUND_NOTIFICATION_EVENT, onForegroundPush);
    return () => window.removeEventListener(FOREGROUND_NOTIFICATION_EVENT, onForegroundPush);
  }, [currentUser, navigate, refreshUnreadCount]);

  const value = useMemo(() => ({ unreadCount, setUnreadCount, refreshUnreadCount }), [unreadCount, refreshUnreadCount]);

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
};
