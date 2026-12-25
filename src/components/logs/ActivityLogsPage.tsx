'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useAppSelector } from '@/store/hooks';
import { LightboxModal } from '@/components/showroom/LightboxModal';
import {
  History,
  RefreshCw,
  Search,
  Phone,
  User,
  ArrowRight,
  ExternalLink,
  ShoppingBag,
  CreditCard,
  Shirt,
  ClipboardList,
} from 'lucide-react';

interface ActivityLogItem {
  _id: string;
  actionType: string;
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
  performedBy: string;
  createdAt: string;
}

interface ActivityLogsPageProps {
  onOpenInBookings?: (bookingNumberOrSku: string) => void;
}

type LogCategoryFilter = 'ALL' | 'BOOKINGS' | 'PAYMENTS' | 'CHOLI';

export function ActivityLogsPage({ onOpenInBookings }: ActivityLogsPageProps = {}) {
  const cholis = useAppSelector((state) => state.cholis.items);
  const [logs, setLogs] = useState<ActivityLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<LogCategoryFilter>('ALL');
  const [lightboxData, setLightboxData] = useState<{ images: string[]; title: string; sku: string } | null>(null);

  const fetchLogs = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/logs?limit=250');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setLogs(data.data);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, []);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((log) => {
      if (categoryFilter === 'BOOKINGS' && !log.actionType.startsWith('BOOKING_')) return false;
      if (categoryFilter === 'PAYMENTS' && log.actionType !== 'PAYMENT_CLEARED' && log.actionType !== 'DEPOSIT_UPDATED') return false;
      if (categoryFilter === 'CHOLI' && !log.actionType.startsWith('CHOLI_')) return false;

      if (!q) return true;
      return (
        (log.choliSku || '').toLowerCase().includes(q) ||
        (log.choliName || '').toLowerCase().includes(q) ||
        (log.bookingNumber || '').toLowerCase().includes(q) ||
        (log.customerName || '').toLowerCase().includes(q) ||
        (log.title || '').toLowerCase().includes(q) ||
        (log.description || '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, categoryFilter]);

  const getBadgeStyle = (actionType: string) => {
    if (actionType === 'PAYMENT_CLEARED') {
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    }
    if (actionType === 'BOOKING_DELETED' || actionType === 'BOOKING_STATUS_CHANGED') {
      return 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border-amber-200 dark:border-amber-800';
    }
    if (actionType.startsWith('CHOLI_')) {
      return 'bg-sky-100 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300 border-sky-200 dark:border-sky-800';
    }
    return 'bg-[#084C42]/10 text-[#084C42] dark:bg-[#DFBD76]/15 dark:text-[#DFBD76] border-[#DFBD76]/40';
  };

  const getActionIcon = (actionType: string) => {
    if (actionType === 'PAYMENT_CLEARED' || actionType === 'DEPOSIT_UPDATED') return <CreditCard className="w-4 h-4" />;
    if (actionType.startsWith('CHOLI_')) return <Shirt className="w-4 h-4" />;
    return <ShoppingBag className="w-4 h-4" />;
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-white dark:bg-[#072622] p-5 sm:p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#084C42] border border-[#DFBD76]/50 flex items-center justify-center text-[#DFBD76] shadow-sm flex-shrink-0">
            <History className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
              Choli &amp; Booking Activity Logs
            </h2>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
              Complete audit history of bookings, status updates, payments, and choli changes
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchLogs}
          disabled={loading}
          className="py-2 px-4 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] text-xs font-bold text-[#084C42] dark:text-[#DFBD76] flex items-center gap-2 self-start sm:self-auto cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh Logs</span>
        </button>
      </div>

      {/* Filters & Search */}
      <div className="bg-white dark:bg-[#072622] p-4 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'ALL', label: 'All Logs' },
              { id: 'BOOKINGS', label: 'Bookings' },
              { id: 'PAYMENTS', label: 'Payments' },
              { id: 'CHOLI', label: 'Choli Status' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategoryFilter(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                categoryFilter === tab.id
                  ? 'bg-[#084C42] text-[#FAF6EC] border-[#DFBD76]/60 shadow-sm'
                  : 'bg-[#FAF8F5] dark:bg-[#041A17] text-[#78716C] dark:text-[#9BB5AF] border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search SKU, choli, customer, #BK..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs text-[#1C1917] dark:text-[#FAF6EC] focus:outline-none focus:border-[#DFBD76]"
          />
        </div>
      </div>

      {/* Logs List */}
      {loading ? (
        <div className="bg-white dark:bg-[#072622] p-10 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] text-center text-xs text-[#78716C]">
          Loading activity logs...
        </div>
      ) : filteredLogs.length === 0 ? (
        <div className="bg-white dark:bg-[#072622] p-10 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] text-center space-y-2">
          <ClipboardList className="w-8 h-8 mx-auto text-[#DFBD76]" />
          <p className="font-serif font-bold text-base text-[#1C1917] dark:text-[#FAF6EC]">
            No Activity Logs Yet
          </p>
          <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
            New bookings, status updates, payments, and choli changes will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredLogs.map((log) => {
            const matchedCholi = cholis.find(
              (c) => (log.choliId && c._id === log.choliId) || (log.choliSku && c.sku === log.choliSku)
            );
            const photo = log.choliImage || matchedCholi?.images?.[0] || '/logo-cropped.png';
            const choliLinkId = log.choliId || matchedCholi?._id;
            const formattedTime = new Date(log.createdAt).toLocaleString('en-IN', {
              day: '2-digit',
              month: 'short',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <div
                key={log._id}
                className="bg-white dark:bg-[#072622] p-4 sm:p-5 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <img
                    src={photo}
                    alt={log.choliName || 'Choli'}
                    onClick={() => {
                      const imgs = matchedCholi?.images?.length ? matchedCholi.images : [photo];
                      setLightboxData({
                        images: imgs,
                        title: log.choliName || 'Outfit Photo',
                        sku: log.choliSku || '',
                      });
                    }}
                    className="w-14 h-18 sm:w-16 sm:h-20 rounded-xl object-cover border border-[#EADFC9] dark:border-[#1A3E38] flex-shrink-0 cursor-pointer hover:ring-2 hover:ring-[#DFBD76] transition-all"
                    title="Click to zoom photo"
                  />

                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getBadgeStyle(log.actionType)}`}>
                        {getActionIcon(log.actionType)}
                        <span>{log.title}</span>
                      </span>
                      {log.choliSku && (
                        <span className="px-2 py-0.5 rounded-md font-mono text-[10px] font-bold bg-[#084C42] text-[#FAF6EC]">
                          {log.choliSku}
                        </span>
                      )}
                      {log.choliCategory && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76]">
                          {log.choliCategory}
                        </span>
                      )}
                      {log.bookingNumber && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-stone-100 dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38]">
                          {log.bookingNumber}
                        </span>
                      )}
                    </div>

                    {log.choliName && (
                      <div>
                        {choliLinkId ? (
                          <Link
                            href={`/choli/${choliLinkId}`}
                            className="font-serif font-bold text-sm sm:text-base text-[#1C1917] dark:text-[#FAF6EC] hover:text-[#084C42] dark:hover:text-[#DFBD76] hover:underline"
                          >
                            {log.choliName}
                          </Link>
                        ) : (
                          <span className="font-serif font-bold text-sm sm:text-base text-[#1C1917] dark:text-[#FAF6EC]">
                            {log.choliName}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
                      {log.description}
                    </p>

                    {(log.previousValue || log.newValue) && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-[11px] font-semibold">
                        {log.previousValue && <span className="text-stone-500">{log.previousValue}</span>}
                        {log.previousValue && log.newValue && <ArrowRight className="w-3 h-3 text-[#DFBD76]" />}
                        {log.newValue && <span className="text-[#084C42] dark:text-[#DFBD76]">{log.newValue}</span>}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#78716C] dark:text-[#9CA3AF]">
                      {log.customerName && (
                        <span className="flex items-center gap-1">
                          <User className="w-3 h-3 text-[#DFBD76]" />
                          {log.customerName}
                        </span>
                      )}
                      {log.customerPhone && (
                        <span className="flex items-center gap-1">
                          <Phone className="w-3 h-3 text-[#DFBD76]" />
                          {log.customerPhone}
                        </span>
                      )}
                      <span>By: <strong>{log.performedBy}</strong></span>
                      <span>• {formattedTime}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  {log.bookingNumber && onOpenInBookings && (
                    <button
                      type="button"
                      onClick={() => onOpenInBookings(log.bookingNumber!)}
                      className="py-1.5 px-3 rounded-xl bg-[#084C42] hover:bg-[#0D6357] text-[#FAF6EC] text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-[#DFBD76]" />
                      <span>Open Booking</span>
                    </button>
                  )}
                  {choliLinkId && (
                    <Link
                      href={`/choli/${choliLinkId}`}
                      className="py-1.5 px-3 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5] dark:bg-[#041A17] hover:border-[#DFBD76] text-xs font-bold text-[#084C42] dark:text-[#DFBD76] flex items-center gap-1.5 transition-all"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Choli</span>
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <LightboxModal
        isOpen={Boolean(lightboxData)}
        onClose={() => setLightboxData(null)}
        images={lightboxData?.images || []}
        title={lightboxData?.title || ''}
        sku={lightboxData?.sku || ''}
      />
    </div>
  );
}
