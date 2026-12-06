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

export function getBookingEffectiveRent(
  b: Pick<Booking, 'rentAmount' | 'discount'>
): number {
  return Math.max(0, Number(b.rentAmount || 0) - Number(b.discount || 0));
}

export function getBookingCollectedRent(
  b: Pick<Booking, 'status' | 'paymentStatus' | 'rentAmount' | 'discount' | 'advanceAmount'>
): number {
  if (b.status === 'CANCELLED') return 0;
  const effectiveRent = getBookingEffectiveRent(b);
  if (b.paymentStatus === 'CLEARED') return effectiveRent;
  if (b.paymentStatus === 'PARTIAL') {
    return Math.min(effectiveRent, Math.max(0, Number(b.advanceAmount || 0)));
  }
  return 0;
}

export function getBookingPendingRent(
  b: Pick<Booking, 'status' | 'paymentStatus' | 'rentAmount' | 'discount' | 'advanceAmount'>
): number {
  if (b.status === 'CANCELLED') return 0;
  const effectiveRent = getBookingEffectiveRent(b);
  const collected = getBookingCollectedRent(b);
  return Math.max(0, effectiveRent - collected);
}

/**
 * Builds a lookup returning live collected and pending rent per choli from active bookings.
 */
export function buildCholiRentStatsLookup(bookings: Booking[], cholis: Pick<Choli, '_id' | 'sku'>[]) {
  const choliIds = new Set(cholis.map((c) => c._id));
  const byId = new Map<string, { collected: number; pending: number }>();
  const bySku = new Map<string, { collected: number; pending: number }>();

  bookings.forEach((b) => {
    if (b.status === 'CANCELLED') return;
    const collected = getBookingCollectedRent(b);
    const pending = getBookingPendingRent(b);
    if (collected <= 0 && pending <= 0) return;

    if (b.choliId && choliIds.has(b.choliId)) {
      const prev = byId.get(b.choliId) || { collected: 0, pending: 0 };
      byId.set(b.choliId, {
        collected: prev.collected + collected,
        pending: prev.pending + pending,
      });
    } else {
      const skuKey = (b.choliSku || b.choliId || '').trim().toUpperCase();
      if (skuKey) {
        const prev = bySku.get(skuKey) || { collected: 0, pending: 0 };
        bySku.set(skuKey, {
          collected: prev.collected + collected,
          pending: prev.pending + pending,
        });
      }
    }
  });

  return (c: Pick<Choli, '_id' | 'sku'>): { collected: number; pending: number } => {
    const idStats = byId.get(c._id);
    const skuKey = c.sku ? c.sku.trim().toUpperCase() : '';
    const skuStats = skuKey ? bySku.get(skuKey) : undefined;
    return {
      collected: (idStats?.collected || 0) + (skuStats?.collected || 0),
      pending: (idStats?.pending || 0) + (skuStats?.pending || 0),
    };
  };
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
    const collectedRent = getBookingCollectedRent(b);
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
