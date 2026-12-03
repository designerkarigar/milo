import { useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../../contexts/AuthContext";
import { useNotifications } from "../../contexts/NotificationsContext";
import { markNotificationRead } from "../../utils/Functions/Notifications/notificationsApi";
import { notificationTarget } from "../../utils/Functions/Notifications/notificationRoutes";

/** Decodes the `d` query param the service worker builds: JSON { initialPageName, parameterData, notificationId }. */
export const decodeOpenPayload = (raw) => {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

/**
 * /notifications/open?d=… — landing route for clicks on a browser push (the service worker can't use
 * the React route map). Marks the notification read, then replaces itself with the deep-link target
 * (or the inbox when the page isn't on web). Signed-out users go home.
 */
export const NotificationOpen = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { currentUser } = useAuth();
  const { setUnreadCount } = useNotifications();
  const raw = params.get("d");
  const handled = useRef(false);

  useEffect(() => {
    // Handle the click once: no second mark-read on re-render (or StrictMode's double effect).
    if (handled.current) return;
    handled.current = true;
    if (!currentUser) {
      navigate("/home", { replace: true });
      return;
    }
    const payload = decodeOpenPayload(raw);
    if (payload.notificationId) {
      markNotificationRead({ notificationId: payload.notificationId })
        .then(setUnreadCount)
        .catch(() => null);
    }
    const target = notificationTarget(payload);
    if (target) navigate(target.path, { replace: true, state: target.state });
    else navigate("/notifications", { replace: true });
  }, [currentUser, navigate, raw, setUnreadCount]);

  return null;
};

export default NotificationOpen;
