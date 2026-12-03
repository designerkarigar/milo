/* eslint-disable no-undef */
// Firebase Messaging Service Worker for web push notifications.
// Note: Firebase config is not secret; it's required for FCM on web.

// Registered BEFORE the Firebase scripts so this handler runs first and the SDK's own click handler
// (which would try to open click_action — the app's Flutter intent name — as a URL) never runs.
// Every click lands on /notifications/open, where the React app maps the deep-link to a web route.
self.addEventListener("notificationclick", (event) => {
  event.stopImmediatePropagation();
  event.notification.close();
  const raw = event.notification.data || {};
  // Notifications auto-displayed by the Firebase SDK keep the original message under FCM_MSG.
  const data = (raw.FCM_MSG && raw.FCM_MSG.data) || raw;
  const payload = {
    initialPageName: data.initialPageName || "",
    parameterData: data.parameterData || "",
    notificationId: data.notificationId || "",
  };
  const url = "/notifications/open?d=" + encodeURIComponent(JSON.stringify(payload));
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const existing = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (existing) {
        // navigate() only works on tabs this worker controls; otherwise open a new one.
        return existing
          .navigate(url)
          .then((w) => (w || existing).focus())
          .catch(() => clients.openWindow(url));
      }
      return clients.openWindow(url);
    })
  );
});

importScripts("https://www.gstatic.com/firebasejs/9.23.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/9.23.0/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCYlmxnQzbhZ9hFArTifCIUr4-vLEjqXx8",
  authDomain: "miloapp-d189a.firebaseapp.com",
  projectId: "miloapp-d189a",
  storageBucket: "miloapp-d189a.appspot.com",
  messagingSenderId: "618712475427",
  appId: "1:618712475427:web:f1bc181eee2483ac744e96",
  measurementId: "G-S199WPTLLQ",
});

const messaging = firebase.messaging();

// Messages with a `notification` block are displayed by the SDK itself; showing them here too
// produced a duplicate. Only data-only messages need to be displayed manually.
messaging.onBackgroundMessage((payload) => {
  if (payload && payload.notification) return;
  const data = (payload && payload.data) || {};
  self.registration.showNotification(data.title || "Milo", {
    body: data.body || "",
    icon: "/favicon.ico",
    data,
  });
});
