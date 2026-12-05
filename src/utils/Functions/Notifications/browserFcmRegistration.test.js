jest.mock("firebase/messaging", () => ({ deleteToken: jest.fn(), getMessaging: jest.fn(() => "messaging"), getToken: jest.fn(), isSupported: jest.fn(), onMessage: jest.fn() }));
jest.mock("../../../firebase", () => ({ __esModule: true, default: "app" }));
jest.mock("./updateDeviceDetails", () => ({ updateDeviceDetails: jest.fn() }));
jest.mock("./notificationsApi", () => ({ unregisterNotificationDevice: jest.fn() }));

// The module keeps the foreground subscription per page load, so each test loads a fresh copy.
let fcm;
let messaging;
let updateDeviceDetails;
let unregisterNotificationDevice;

beforeEach(() => {
  jest.resetModules();
  localStorage.clear();
  fcm = require("./browserFcmRegistration");
  messaging = require("firebase/messaging");
  updateDeviceDetails = require("./updateDeviceDetails").updateDeviceDetails;
  unregisterNotificationDevice = require("./notificationsApi").unregisterNotificationDevice;
  messaging.isSupported.mockResolvedValue(true);
  messaging.getToken.mockResolvedValue("fcm-token");
  window.Notification = { requestPermission: jest.fn().mockResolvedValue("granted") };
  Object.defineProperty(navigator, "serviceWorker", { value: { register: jest.fn().mockResolvedValue("sw") }, configurable: true });
  process.env.REACT_APP_FIREBASE_VAPID_KEY = "vapid";
});

afterEach(() => {
  delete window.Notification;
  delete process.env.REACT_APP_FIREBASE_VAPID_KEY;
});

it("device id is created once and reused", () => {
  const id = fcm.getOrCreateDeviceId();
  expect(id).toMatch(/[0-9a-f-]{36}/);
  expect(fcm.getOrCreateDeviceId()).toBe(id);
});

describe("register", () => {
  it("each precondition short-circuits with a reason", async () => {
    messaging.isSupported.mockRejectedValueOnce(new Error("x"));
    await expect(fcm.registerBrowserFcmToken()).resolves.toEqual({ ok: false, reason: "messaging_not_supported" });
    window.Notification.requestPermission.mockResolvedValueOnce("denied");
    await expect(fcm.registerBrowserFcmToken()).resolves.toEqual({ ok: false, reason: "permission_denied" });
    delete process.env.REACT_APP_FIREBASE_VAPID_KEY;
    await expect(fcm.registerBrowserFcmToken()).resolves.toEqual({ ok: false, reason: "missing_vapid_key" });
    process.env.REACT_APP_FIREBASE_VAPID_KEY = "vapid";
    messaging.getToken.mockResolvedValueOnce("");
    await expect(fcm.registerBrowserFcmToken()).resolves.toEqual({ ok: false, reason: "missing_token" });
    delete window.Notification;
    await expect(fcm.registerBrowserFcmToken()).resolves.toEqual({ ok: false, reason: "notifications_not_supported" });
    expect(updateDeviceDetails).not.toHaveBeenCalled();
  });

  it("registers the token with device details and re-emits foreground pushes once", async () => {
    let onPush;
    messaging.onMessage.mockImplementation((_m, cb) => {
      onPush = cb;
      return jest.fn();
    });
    await expect(fcm.registerBrowserFcmToken("asha")).resolves.toEqual({ ok: true, token: "fcm-token" });
    expect(navigator.serviceWorker.register).toHaveBeenCalledWith("/firebase-messaging-sw.js");
    expect(messaging.getToken).toHaveBeenCalledWith("messaging", { vapidKey: "vapid", serviceWorkerRegistration: "sw" });
    expect(updateDeviceDetails).toHaveBeenCalledWith(expect.objectContaining({ tokenId: "fcm-token", deviceId: fcm.getOrCreateDeviceId(), type: "BROWSER", userName: "asha" }));
    expect(localStorage.getItem("milo_fcm_token")).toBe("fcm-token");

    const heard = jest.fn();
    window.addEventListener(fcm.FOREGROUND_NOTIFICATION_EVENT, heard);
    onPush({ notification: { title: "Hi" } });
    expect(heard.mock.calls[0][0].detail).toEqual({ notification: { title: "Hi" } });
    window.removeEventListener(fcm.FOREGROUND_NOTIFICATION_EVENT, heard);

    await fcm.registerBrowserFcmToken();
    expect(messaging.onMessage).toHaveBeenCalledTimes(1);
    expect(updateDeviceDetails.mock.calls[1][0]).not.toHaveProperty("userName");
  });

  it("a failing foreground subscription doesn't fail registration", async () => {
    messaging.onMessage.mockImplementation(() => {
      throw new Error("x");
    });
    await expect(fcm.registerBrowserFcmToken()).resolves.toMatchObject({ ok: true });
  });
});

describe("unregister (sign-out)", () => {
  it("nothing registered → no call", async () => {
    await expect(fcm.unregisterBrowserFcmToken()).resolves.toEqual({ ok: false, reason: "not_registered" });
    expect(unregisterNotificationDevice).not.toHaveBeenCalled();
  });

  it("tells the backend, drops the local token, unsubscribes and deletes the FCM token", async () => {
    const unsubscribe = jest.fn();
    messaging.onMessage.mockReturnValue(unsubscribe);
    await fcm.registerBrowserFcmToken();
    const deviceId = fcm.getOrCreateDeviceId();
    unregisterNotificationDevice.mockResolvedValue({});
    await expect(fcm.unregisterBrowserFcmToken()).resolves.toEqual({ ok: true });
    expect(unregisterNotificationDevice).toHaveBeenCalledWith({ deviceId, tokenId: "fcm-token" });
    expect(localStorage.getItem("milo_fcm_token")).toBeNull();
    expect(unsubscribe).toHaveBeenCalled();
    expect(messaging.deleteToken).toHaveBeenCalledWith("messaging");
  });

  it("cleans up locally even when the backend call fails; deleteToken errors are swallowed", async () => {
    localStorage.setItem("milo_fcm_token", "t");
    unregisterNotificationDevice.mockRejectedValue(new Error("offline"));
    messaging.deleteToken.mockRejectedValue(new Error("gone"));
    await expect(fcm.unregisterBrowserFcmToken()).rejects.toThrow("offline");
    expect(unregisterNotificationDevice).toHaveBeenCalledWith({ deviceId: undefined, tokenId: "t" });
    expect(localStorage.getItem("milo_fcm_token")).toBeNull();
  });
});
