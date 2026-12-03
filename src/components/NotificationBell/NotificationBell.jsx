import React from "react";
import NotificationsNoneOutlinedIcon from "@mui/icons-material/NotificationsNoneOutlined";
import { StyledNotificationBell } from "./styledComponent";
import { useNotifications } from "../../contexts/NotificationsContext";

/** Bell linking to /notifications with the unread badge. `variant="light"` for white backgrounds. */
export const NotificationBell = ({ variant = "dark", onClick }) => {
  const { unreadCount } = useNotifications();
  const label = unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications";
  return (
    <StyledNotificationBell href="/notifications" $variant={variant} aria-label={label} title={label} onClick={onClick}>
      <NotificationsNoneOutlinedIcon fontSize="inherit" />
      {unreadCount > 0 ? <span className="bell-badge">{unreadCount > 99 ? "99+" : unreadCount}</span> : null}
    </StyledNotificationBell>
  );
};

export default NotificationBell;
