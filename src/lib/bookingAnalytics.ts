import { Booking, Choli } from '@/types';

export interface MonthCodeCount {
  sku: string;
  choliId: string;
  choliName: string;
  choliImage: string;
  count: number;
  rentRevenue: number;
}

export interface MonthBookingSummary {
  monthKey: string; // YYYY-MM
  label: string; // e.g. "December 2026"
  shortLabel: string; // e.g. "Dec '26"
  orders: Booking[];
  activeOrdersCount: number;
  cancelledCount: number;
  totalOrdersIncludingCancelled: number;
  uniqueCodesCount: number;
  totalOrderValue: number;
  totalRentRevenue: number;
  codeCounts: MonthCodeCount[];
}

/**
 * Extracts a timezone-safe YYYY-MM month key from a booking's pickupDate or createdAt.
 */
export function getBookingMonthKey(booking: Pick<Booking, 'pickupDate' | 'createdAt'>): string | null {
  const raw = booking.pickupDate || booking.createdAt;
  if (!raw) return null;

  const trimmed = String(raw).trim();
  const isoMatch = /^(\d{4})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}`;
  }

  const parsed = new Date(trimmed);
  if (isNaN(parsed.getTime())) return null;

  return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthKeyLabel(monthKey: string, style: 'long' | 'short' = 'long'): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;

  const d = new Date(y, m - 1, 1);
  if (style === 'short') {
    const monthShort = d.toLocaleDateString('en-US', { month: 'short' });
    const yearShort = String(y).slice(-2);
    return `${monthShort} '${yearShort}`;
  }
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

function getCollectedRentForBooking(b: Booking): number {
  if (b.status === 'CANCELLED') return 0;
  const rent = Number(b.rentAmount || 0);
  if (b.paymentStatus === 'CLEARED') return rent;
  if (b.paymentStatus === 'PARTIAL') return Math.min(rent, Number(b.advanceAmount || 0));
  return 0;
}

/**
 * Groups bookings by month (newest first) and computes per-month order & SKU code counts.
 */
export function summarizeBookingsByMonth(bookings: Booking[], cholis: Choli[]): MonthBookingSummary[] {
  const choliById = new Map<string, Choli>();
  const choliBySku = new Map<string, Choli>();
  cholis.forEach((c) => {
    choliById.set(c._id, c);
    if (c.sku) choliBySku.set(c.sku.trim().toUpperCase(), c);
  });

  const monthMap = new Map<
    string,
    {
      orders: Booking[];
      activeOrdersCount: number;
      cancelledCount: number;
      totalOrderValue: number;
      totalRentRevenue: number;
      codesMap: Map<string, MonthCodeCount>;
    }
  >();

  bookings.forEach((b) => {
    const key = getBookingMonthKey(b);
    if (!key) return;

    if (!monthMap.has(key)) {
      monthMap.set(key, {
        orders: [],
        activeOrdersCount: 0,
        cancelledCount: 0,
        totalOrderValue: 0,
        totalRentRevenue: 0,
        codesMap: new Map(),
      });
    }

    const bucket = monthMap.get(key)!;
    bucket.orders.push(b);

    if (b.status === 'CANCELLED') {
      bucket.cancelledCount += 1;
      return;
    }

    bucket.activeOrdersCount += 1;
    bucket.totalOrderValue += Number(b.finalTotal || 0);
    const collectedRent = getCollectedRentForBooking(b);
    bucket.totalRentRevenue += collectedRent;

    const rawSku = (b.choliSku || b.choliId || 'UNKNOWN').trim();
    const normSku = rawSku.toUpperCase();
    const matchedCholi = choliById.get(b.choliId) || choliBySku.get(normSku);

    if (!bucket.codesMap.has(normSku)) {
      bucket.codesMap.set(normSku, {
        sku: matchedCholi?.sku || rawSku,
        choliId: matchedCholi?._id || b.choliId,
        choliName: matchedCholi?.name || b.choliName || rawSku,
        choliImage: matchedCholi?.images?.[0] || b.choliImage || '',
        count: 0,
        rentRevenue: 0,
      });
    }

    const codeEntry = bucket.codesMap.get(normSku)!;
    codeEntry.count += 1;
    codeEntry.rentRevenue += collectedRent;
  });

  const sortedMonthKeys = Array.from(monthMap.keys()).sort((a, b) => b.localeCompare(a));

  return sortedMonthKeys.map((monthKey) => {
    const bucket = monthMap.get(monthKey)!;
    const sortedOrders = [...bucket.orders].sort((a, b) =>
      (b.pickupDate || b.createdAt || '').localeCompare(a.pickupDate || a.createdAt || '')
    );
    const codeCounts = Array.from(bucket.codesMap.values()).sort(
      (a, b) => b.count - a.count || a.sku.localeCompare(b.sku)
    );

    return {
      monthKey,
      label: formatMonthKeyLabel(monthKey, 'long'),
      shortLabel: formatMonthKeyLabel(monthKey, 'short'),
      orders: sortedOrders,
      activeOrdersCount: bucket.activeOrdersCount,
      cancelledCount: bucket.cancelledCount,
      totalOrdersIncludingCancelled: bucket.orders.length,
      uniqueCodesCount: codeCounts.length,
      totalOrderValue: bucket.totalOrderValue,
      totalRentRevenue: bucket.totalRentRevenue,
      codeCounts,
    };
  });
}
