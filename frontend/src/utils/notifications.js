import { Capacitor } from "@capacitor/core";
import { LocalNotifications } from "@capacitor/local-notifications";

let permissionRequested = false;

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

    }
    return;
  }

  if (typeof Notification !== "undefined" && Notification.permission === "default") {
    try {
      await Notification.requestPermission();
    } catch {

    }
  }
}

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
