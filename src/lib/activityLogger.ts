import { showNativeNotification } from './mobileNotifications';
import type { ActivityActionType } from '@/models/ActivityLog';

export interface ActivityLogPayload {
  actionType: ActivityActionType;
  title: string;
  description: string;
  choliId?: string;
  choliSku?: string;
  choliName?: string;
  choliImage?: string;
  choliCategory?: string;
  bookingId?: string;
  bookingNumber?: string;
  customerName?: string;
  customerPhone?: string;
  previousValue?: string;
  newValue?: string;
  performedBy?: string;
  notifyDevice?: boolean;
}

/**
 * Records an activity log entry in MongoDB and optionally pushes a standard
 * native mobile/desktop notification that deep-links directly to the booking or choli.
 */
export async function logActivityAndNotify(payload: ActivityLogPayload): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    await fetch('/api/logs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    // non-blocking
  }

  if (payload.notifyDevice !== false) {
    const targetUrl = payload.bookingNumber
      ? `/?tab=bookings&booking=${encodeURIComponent(payload.bookingNumber)}`
      : payload.choliId
      ? `/choli/${encodeURIComponent(payload.choliId)}`
      : '/?tab=logs';

    const bodyParts = [
      payload.choliSku && payload.choliName
        ? `${payload.choliSku} • ${payload.choliName}`
        : payload.choliName || payload.choliSku,
      payload.customerName ? `Customer: ${payload.customerName}` : undefined,
      payload.description,
    ].filter(Boolean);

    await showNativeNotification(
      payload.title,
      bodyParts.join('\n'),
      `activity-${payload.actionType}-${payload.bookingNumber || payload.choliSku || Date.now()}`,
      targetUrl
    );
  }
}
