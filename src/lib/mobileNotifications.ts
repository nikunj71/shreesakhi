import { BookingScheduleNotification, getLocalTodayStr } from './bookingNotifications';

const SENT_STORAGE_KEY = 'shreesakhi_sent_notifications_v1';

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

export async function requestMobileNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!isSystemNotificationSupported()) return 'unsupported';
  await registerNotificationServiceWorker();
  const permission = await Notification.requestPermission();
  return permission;
}

/**
 * Displays a native OS / Mobile tray notification (via ServiceWorker on Android/PWA, with Notification API fallback).
 */
export async function showNativeNotification(
  title: string,
  body: string,
  tag: string
): Promise<boolean> {
  if (!isSystemNotificationSupported() || Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body,
    icon: '/logo-crest.png',
    badge: '/logo-crest.png',
    tag,
    data: { url: '/?tab=notifications' },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = (await navigator.serviceWorker.getRegistration('/sw.js')) || (await registerNotificationServiceWorker());
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, options);
        return true;
      }
    }
    new Notification(title, options);
    return true;
  } catch (err) {
    console.warn('Native notification failed:', err);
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
 * Sends today's & overdue pickup/return notifications to the device notification bar.
 * When `force` is false, avoids duplicate notifications for the same alert on the same day.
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

  // Send Today & Overdue alerts (and Tomorrow if none today when forced)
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
