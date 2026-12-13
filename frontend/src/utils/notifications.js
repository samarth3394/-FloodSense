import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

let permissionRequested = false;

/**
 * Request permission to show system notification bar alerts on Android 13+ or Web.
 */
export async function requestFloodNotificationPermission() {
  if (permissionRequested) return;
  permissionRequested = true;

  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display !== "granted") {
        await LocalNotifications.requestPermissions();
      }
    } catch {
      // ignore permission errors on older devices
    }
    return;
  }

  if (typeof Notification !== "undefined" && Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {
      // ignore browser permission errors
    }
  }
}

/**
 * Trigger an immediate system notification bar alert on Android APK (or Web if granted).
 */
export async function sendFloodLocalNotification({
  title = "FloodSense Risk Alert",
  body = "Check Maharashtra flood-proxy risk status.",
  id = Math.floor(Date.now() % 100000),
} = {}) {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await LocalNotifications.checkPermissions();
      if (status.display !== "granted") {
        const req = await LocalNotifications.requestPermissions();
        if (req.display !== "granted") return false;
      }
      await LocalNotifications.schedule({
        notifications: [
          {
            id,
            title,
            body,
            schedule: { at: new Date(Date.now() + 250) },
          },
        ],
      });
      return true;
    } catch {
      return false;
    }
  }

  if (typeof Notification !== "undefined" && Notification.permission === "granted") {
    try {
      new Notification(title, { body });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
