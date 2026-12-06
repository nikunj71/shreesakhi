import { Booking, Choli } from '@/types';

export type NotificationKind = 'PICKUP' | 'RETURN';
export type NotificationUrgency = 'overdue' | 'today' | 'tomorrow' | 'upcoming';

export interface BookingScheduleNotification {
  id: string;
  kind: NotificationKind;
  urgency: NotificationUrgency;
  targetDate: string; // YYYY-MM-DD
  dayDiff: number; // <0 overdue, 0 today, 1 tomorrow, >1 upcoming
  title: string;
  message: string;
  dateBadge: string;
  booking: Booking;
  choli?: Choli;
  prepWarning?: string;
}

/**
 * Returns local YYYY-MM-DD string without UTC timezone drift.
 */
export function getLocalTodayStr(baseDate: Date = new Date()): string {
  const y = baseDate.getFullYear();
  const m = String(baseDate.getMonth() + 1).padStart(2, '0');
  const d = String(baseDate.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffCalendarDays(fromYmd: string, toYmd: string): number {
  const [fy, fm, fd] = fromYmd.split('-').map(Number);
  const [ty, tm, td] = toYmd.split('-').map(Number);
  if (!fy || !fm || !fd || !ty || !tm || !td) return 0;
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / (1000 * 60 * 60 * 24));
}

export function formatReadableDate(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  if (!y || !m || !d) return ymd;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getUrgencyFromDiff(dayDiff: number): NotificationUrgency {
  if (dayDiff < 0) return 'overdue';
  if (dayDiff === 0) return 'today';
  if (dayDiff === 1) return 'tomorrow';
  return 'upcoming';
}

function getDateBadgeText(kind: NotificationKind, dayDiff: number, dateStr: string): string {
  if (dayDiff < 0) {
    const daysLate = Math.abs(dayDiff);
    return kind === 'PICKUP'
      ? `${daysLate}d Missed Pickup`
      : `${daysLate}d Overdue Return`;
  }
  if (dayDiff === 0) return 'Today';
  if (dayDiff === 1) return 'Tomorrow';
  if (dayDiff <= 7) return `In ${dayDiff} Days`;
  return formatReadableDate(dateStr);
}

/**
 * Builds date-aware pickup and return notifications from all active bookings.
 */
export function buildScheduleNotifications(
  bookings: Booking[],
  cholis: Choli[],
  referenceDateStr: string = getLocalTodayStr()
): BookingScheduleNotification[] {
  const choliById = new Map<string, Choli>();
  const choliBySku = new Map<string, Choli>();
  cholis.forEach((c) => {
    choliById.set(c._id, c);
    if (c.sku) choliBySku.set(c.sku.trim().toUpperCase(), c);
  });

  const notifications: BookingScheduleNotification[] = [];

  bookings.forEach((b) => {
    if (b.status === 'CANCELLED' || b.status === 'RETURNED') return;

    const matchedCholi =
      choliById.get(b.choliId) ||
      (b.choliSku ? choliBySku.get(b.choliSku.trim().toUpperCase()) : undefined);

    // 1. Pickup Notifications (when booking is still CONFIRMED / awaiting pickup)
    if (b.status === 'CONFIRMED' && b.pickupDate) {
      const dayDiff = diffCalendarDays(referenceDateStr, b.pickupDate);
      const urgency = getUrgencyFromDiff(dayDiff);
      const readablePickup = formatReadableDate(b.pickupDate);
      const readableReturn = b.returnExpectedDate ? formatReadableDate(b.returnExpectedDate) : 'Scheduled';

      let prepWarning: string | undefined;
      if (matchedCholi?.status === 'AT_DRY_CLEANER') {
        prepWarning = 'Currently at Dry Cleaner — ensure cleaning is completed before pickup!';
      } else if (matchedCholi?.status === 'IN_ALTERATION') {
        prepWarning = 'Currently in Alteration — verify tailor fitting before customer arrives!';
      }

      let title = '';
      let message = '';

      if (dayDiff < 0) {
        const lateDays = Math.abs(dayDiff);
        title = `Pickup Pending (${lateDays}d ago)`;
        message = `Scheduled for pickup on ${readablePickup} by ${b.customer.name}. Please confirm handover or contact customer.`;
      } else if (dayDiff === 0) {
        title = 'Ready for Pickup Today';
        message = `Ready for pickup today (${readablePickup}) for ${b.customer.name}. Return expected on ${readableReturn}.`;
      } else if (dayDiff === 1) {
        title = 'Pickup Tomorrow';
        message = `Keep outfit ready for pickup tomorrow (${readablePickup}) by ${b.customer.name}. Scheduled return: ${readableReturn}.`;
      } else {
        title = `Pickup (${readablePickup})`;
        message = `Reserved for pickup on ${readablePickup} by ${b.customer.name} (Return due ${readableReturn}).`;
      }

      notifications.push({
        id: `pickup-${b._id}`,
        kind: 'PICKUP',
        urgency,
        targetDate: b.pickupDate,
        dayDiff,
        title,
        message,
        dateBadge: getDateBadgeText('PICKUP', dayDiff, b.pickupDate),
        booking: b,
        choli: matchedCholi,
        prepWarning,
      });
    }

    // 2. Return Notifications (for PICKED_UP outfits, or CONFIRMED outfits with upcoming return date)
    if (b.returnExpectedDate && (b.status === 'PICKED_UP' || b.status === 'CONFIRMED')) {
      const dayDiff = diffCalendarDays(referenceDateStr, b.returnExpectedDate);
      // Only treat as overdue return if the outfit was actually picked up
      if (b.status === 'CONFIRMED' && dayDiff < 0) return;

      const urgency = getUrgencyFromDiff(dayDiff);
      const readableReturn = formatReadableDate(b.returnExpectedDate);
      const depositNote =
        b.securityDeposit > 0 && b.depositRefundStatus === 'HOLD'
          ? ` Security deposit ₹${Number(b.securityDeposit).toLocaleString('en-IN')} is on hold for refund inspection.`
          : '';

      let title = '';
      let message = '';

      if (dayDiff < 0) {
        const lateDays = Math.abs(dayDiff);
        title = `Overdue Return (${lateDays}d late)`;
        message = `Due to return on ${readableReturn} from ${b.customer.name}.${depositNote}`;
      } else if (dayDiff === 0) {
        title = 'Returning Today';
        message = `Scheduled to return today (${readableReturn}) from ${b.customer.name}.${depositNote}`;
      } else if (dayDiff === 1) {
        title = 'Returning Tomorrow';
        message = `Scheduled to return tomorrow (${readableReturn}) from ${b.customer.name}.${depositNote}`;
      } else {
        title = `Return Due (${readableReturn})`;
        message = `Scheduled for return on ${readableReturn} from ${b.customer.name}.`;
      }

      notifications.push({
        id: `return-${b._id}`,
        kind: 'RETURN',
        urgency,
        targetDate: b.returnExpectedDate,
        dayDiff,
        title,
        message,
        dateBadge: getDateBadgeText('RETURN', dayDiff, b.returnExpectedDate),
        booking: b,
        choli: matchedCholi,
      });
    }
  });

  const urgencyRank: Record<NotificationUrgency, number> = {
    overdue: 0,
    today: 1,
    tomorrow: 2,
    upcoming: 3,
  };

  return notifications.sort((a, b) => {
    const rankDiff = urgencyRank[a.urgency] - urgencyRank[b.urgency];
    if (rankDiff !== 0) return rankDiff;
    if (a.dayDiff !== b.dayDiff) return a.dayDiff - b.dayDiff;
    if (a.kind !== b.kind) return a.kind === 'PICKUP' ? -1 : 1;
    return a.booking.choliSku.localeCompare(b.booking.choliSku);
  });
}
