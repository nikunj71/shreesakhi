import { BookingScheduleNotification, getLocalTodayStr } from './bookingNotifications';

const SENT_STORAGE_KEY = 'shreesakhi_sent_notifications_v1';
export const OPEN_NOTIFICATIONS_EVENT = 'shreesakhi:open-notifications';

export type NotificationDeviceType = 'mac' | 'phone' | 'desktop';

export interface NotificationDeviceInfo {
  type: NotificationDeviceType;
  label: string;
  enableLabel: string;
  pushLabel: string;
  activeBadge: string;
  trayName: string;
}

const DEVICE_INFO_MAP: Record<NotificationDeviceType, NotificationDeviceInfo> = {
  mac: {
    type: 'mac',
    label: 'Mac',
    enableLabel: 'Enable Mac Notifications',
    pushLabel: 'Push Alerts to Mac',
    activeBadge: 'Mac Alerts On',
    trayName: 'Mac Notification Center',
  },
  phone: {
    type: 'phone',
    label: 'Phone',
    enableLabel: 'Enable Phone Notifications',
    pushLabel: 'Push Alerts to Phone Notification Bar',
    activeBadge: 'Phone Alerts On',
    trayName: 'phone notification bar',
  },
  desktop: {
    type: 'desktop',
    label: 'Desktop',
    enableLabel: 'Enable Desktop Notifications',
    pushLabel: 'Push Alerts to Desktop',
    activeBadge: 'Desktop Alerts On',
    trayName: 'desktop notification tray',
  },
};

export function detectNotificationDevice(): NotificationDeviceInfo {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return DEVICE_INFO_MAP.desktop;
  }

  const ua = navigator.userAgent || '';
  const platform = navigator.platform || '';
  const isTouchMac = platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1;
  const isMobile =
    isTouchMac ||
    /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);

  if (isMobile) {
    return DEVICE_INFO_MAP.phone;
  }

  const isMac = /Mac|Macintosh/i.test(ua) || /Mac/i.test(platform);
  if (isMac) {
    return DEVICE_INFO_MAP.mac;
  }

  return DEVICE_INFO_MAP.desktop;
}

export function isSystemNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getSystemNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!isSystemNotificationSupported()) return 'unsupported';
  return Notification.permission;
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const registration = await navigator.serviceWorker.register('/sw.js');
    return registration;
  } catch (err) {
    console.warn('Service worker registration failed:', err);
    return null;
  }
}

async function getActiveServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = (await navigator.serviceWorker.getRegistration('/sw.js')) || (await registerNotificationServiceWorker());
    if (existing?.active) {
      return existing;
    }

    const readyReg = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise((resolve) => setTimeout(() => resolve(null), 2000)),
    ]);
    return readyReg?.active ? readyReg : null;
  } catch {
    return null;
  }
}

export async function requestMobileNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isSystemNotificationSupported()) return 'unsupported';
  const device = detectNotificationDevice();
  if (device.type === 'phone') {
    await registerNotificationServiceWorker();
  }
  const permission = await Notification.requestPermission();
  return permission;
}

function showViaWindowNotification(
  title: string,
  options: NotificationOptions,
  targetUrl: string
): boolean {
  const notification = new Notification(title, options);
  notification.onclick = () => {
    if (typeof window !== 'undefined') {
      window.focus();
      if (targetUrl.startsWith('/choli/')) {
        window.location.href = targetUrl;
      } else {
        window.dispatchEvent(new CustomEvent(OPEN_NOTIFICATIONS_EVENT, { detail: { url: targetUrl } }));
      }
    }
    notification.close();
  };
  return true;
}

async function showViaServiceWorker(
  title: string,
  options: NotificationOptions
): Promise<boolean> {
  const reg = await getActiveServiceWorkerRegistration();
  if (reg && 'showNotification' in reg) {
    await reg.showNotification(title, options);
    return true;
  }
  return false;
}

/**
 * Displays a native notification tailored to the current device:
 * - On Mac / Desktop: uses the native Window Notification API first (macOS Notification Center), falling back to ServiceWorker.
 * - On Phone (Android / iOS PWA): uses an active ServiceWorker registration first so alerts appear in the mobile tray, falling back to Window Notification.
 */
export async function showNativeNotification(
  title: string,
  body: string,
  tag: string,
  targetUrl: string = '/?tab=notifications'
): Promise<boolean> {
  if (!isSystemNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const device = detectNotificationDevice();
  const options: NotificationOptions = {
    body,
    icon: '/logo-crest.png',
    badge: '/logo-crest.png',
    tag,
    data: { url: targetUrl },
  };

  try {
    if (device.type === 'phone') {
      if (await showViaServiceWorker(title, options)) {
        return true;
      }
      return showViaWindowNotification(title, options, targetUrl);
    }

    try {
      return showViaWindowNotification(title, options, targetUrl);
    } catch {
      return await showViaServiceWorker(title, options);
    }
  } catch (err) {
    console.warn(`Native notification failed on ${device.label}:`, err);
    return false;
  }
}

function getSentTagsForToday(todayKey: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(SENT_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (parsed?.date !== todayKey || !Array.isArray(parsed.tags)) return new Set();
    return new Set(parsed.tags);
  } catch {
    return new Set();
  }
}

function saveSentTagsForToday(todayKey: string, tags: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      SENT_STORAGE_KEY,
      JSON.stringify({ date: todayKey, tags: Array.from(tags) })
    );
  } catch {
    // ignore quota errors
  }
}

/**
 * Sends today's & overdue pickup/return notifications to the current device (Mac or Phone).
 * When `force` is false, avoids duplicate notifications for the same alert on the same day per device.
 */
export async function pushDueAlertsToDevice(
  notifications: BookingScheduleNotification[],
  options: { force?: boolean } = {}
): Promise<number> {
  if (!isSystemNotificationSupported() || Notification.permission !== 'granted') {
    return 0;
  }

  const todayKey = getLocalTodayStr();
  const sentTags = options.force ? new Set<string>() : getSentTagsForToday(todayKey);

  // Send Today & Overdue alerts (and upcoming when forced if none today)
  const urgentAlerts = notifications.filter(
    (n) => n.urgency === 'overdue' || n.urgency === 'today'
  );
  const targets =
    urgentAlerts.length > 0
      ? urgentAlerts
      : options.force
      ? notifications.slice(0, 3)
      : [];

  let sentCount = 0;

  for (const item of targets) {
    const dailyTag = `${todayKey}-${item.id}`;
    if (!options.force && sentTags.has(dailyTag)) {
      continue;
    }

    const ok = await showNativeNotification(
      item.title,
      item.message,
      options.force ? `${dailyTag}-${Date.now()}` : dailyTag
    );
    if (ok) {
      sentTags.add(dailyTag);
      sentCount += 1;
    }
  }

  if (sentCount > 0 && !options.force) {
    saveSentTagsForToday(todayKey, sentTags);
  }

  return sentCount;
}
