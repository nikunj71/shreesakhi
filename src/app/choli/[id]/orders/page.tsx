'use client';

import React, { useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import { useAppSelector } from '@/store/hooks';
import { Booking, BookingStatus } from '@/types';
import { InvoiceModal } from '@/components/invoice/InvoiceModal';
import { formatBookingPaymentModes } from '@/components/booking/PaymentClearModal';
import { sendWhatsAppInvoice } from '@/lib/whatsapp';
import {
  ArrowLeft,
  ClipboardList,
  Phone,
  Calendar,
  Receipt,
  MessageCircle,
  Sparkles,
} from 'lucide-react';

export default function CholiOrdersPage() {
  const params = useParams();
  const id = typeof params?.id === 'string' ? params.id : '';

  const cholis = useAppSelector((state) => state.cholis.items);
  const bookings = useAppSelector((state) => state.bookings.items);
  const [statusFilter, setStatusFilter] = useState<'ALL' | BookingStatus>('ALL');
  const [selectedInvoiceBooking, setSelectedInvoiceBooking] = useState<Booking | null>(null);

  const choli = useMemo(
    () => cholis.find((c) => c._id === id || c.sku.toLowerCase() === id.toLowerCase()),
    [cholis, id]
  );

  const choliOrders = useMemo(() => {
    if (!choli && !id) return [];
    return bookings
      .filter((b) => {
        if (choli) {
          return b.choliId === choli._id || b.choliSku.toLowerCase() === choli.sku.toLowerCase();
        }
        return b.choliId === id || b.choliSku.toLowerCase() === id.toLowerCase();
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  }, [bookings, choli, id]);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'ALL') return choliOrders;
    return choliOrders.filter((b) => b.status === statusFilter);
  }, [choliOrders, statusFilter]);

  const counts = useMemo(() => {
    return {
      total: choliOrders.length,
      confirmed: choliOrders.filter((b) => b.status === 'CONFIRMED').length,
      pickedUp: choliOrders.filter((b) => b.status === 'PICKED_UP').length,
      returned: choliOrders.filter((b) => b.status === 'RETURNED').length,
      cancelled: choliOrders.filter((b) => b.status === 'CANCELLED').length,
    };
  }, [choliOrders]);

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#041A17] text-[#1C1917] dark:text-[#FAF6EC] py-5 sm:py-8 px-3 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href={`/choli/${choli?._id || id}`}
            className="inline-flex items-center gap-2 py-2 px-4 rounded-xl bg-white dark:bg-[#072622] border border-[#EADFC9] dark:border-[#1A3E38] text-xs font-bold text-[#084C42] dark:text-[#DFBD76] hover:border-[#DFBD76] shadow-sm transition-all"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Choli Details</span>
          </Link>

          <Link
            href="/"
            className="inline-flex items-center gap-1.5 py-2 px-4 rounded-xl bg-[#084C42] text-[#FAF6EC] border border-[#DFBD76]/40 text-xs font-bold shadow-sm hover:opacity-95 transition-all"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#DFBD76]" />
            <span>Boutique Home</span>
          </Link>
        </div>

        {/* Choli Summary Header */}
        <div className="bg-white dark:bg-[#072622] p-5 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={choli?.images?.[0] || '/logo-cropped.png'}
              alt={choli?.name || 'Choli'}
              className="w-16 h-20 rounded-2xl object-cover border border-[#EADFC9] dark:border-[#1A3E38] flex-shrink-0"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-[#084C42] text-[#FAF6EC]">
                  {choli?.sku || id}
                </span>
                {choli?.category && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-[#DFBD76]/25 text-[#084C42] dark:text-[#DFBD76]">
                    {choli.category}
                  </span>
                )}
              </div>
              <h1 className="font-serif text-xl sm:text-2xl font-bold truncate">
                {choli?.name || 'Choli Orders'}
              </h1>
              <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
                Showing all {choliOrders.length} order(s) for this outfit
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            <span className="px-3 py-1.5 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] font-bold">
              Total: {counts.total}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 font-bold">
              Confirmed: {counts.confirmed}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300 font-bold">
              Picked Up: {counts.pickedUp}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 font-bold">
              Returned: {counts.returned}
            </span>
          </div>
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'CONFIRMED', 'PICKED_UP', 'RETURNED', 'CANCELLED'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#084C42] text-[#FAF6EC] border-[#DFBD76]/60 shadow-sm'
                  : 'bg-white dark:bg-[#072622] text-[#78716C] dark:text-[#9BB5AF] border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76]'
              }`}
            >
              {st === 'ALL' ? `All (${counts.total})` : st.replace('_', ' ')}
            </button>
          ))}
        </div>

        {/* Orders List */}
        {filteredOrders.length === 0 ? (
          <div className="bg-white dark:bg-[#072622] p-10 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] text-center space-y-2">
            <ClipboardList className="w-8 h-8 mx-auto text-[#DFBD76]" />
            <p className="font-serif font-bold text-base">No Orders Found</p>
            <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
              No bookings match the selected filter for this choli.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredOrders.map((b) => (
              <div
                key={b._id}
                className="bg-white dark:bg-[#072622] p-4 sm:p-5 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-serif font-bold text-base">{b.customer.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#084C42]/10 text-[#084C42] dark:bg-[#084C42]/30 dark:text-[#DFBD76]">
                      {b.bookingNumber}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38]">
                      {b.status}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        b.paymentStatus === 'CLEARED'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                          : b.paymentStatus === 'PARTIAL'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                          : 'bg-red-100 text-red-800 dark:bg-red-950/40 dark:text-red-300'
                      }`}
                    >
                      {b.paymentStatus} • {formatBookingPaymentModes(b)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#78716C] dark:text-[#9BB5AF]">
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-[#DFBD76]" />
                      {b.customer.phone}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-[#DFBD76]" />
                      {b.pickupDate} → {b.returnExpectedDate}
                    </span>
                    <span>
                      Total: <strong className="text-[#084C42] dark:text-[#DFBD76]">₹{(b.finalTotal || 0).toLocaleString('en-IN')}</strong>
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => sendWhatsAppInvoice(b)}
                    className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 transition-all"
                    title="Send WhatsApp Invoice"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedInvoiceBooking(b)}
                    className="py-1.5 px-3 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#DFBD76] text-stone-950 font-bold text-xs flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-all"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Invoice</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <InvoiceModal
        booking={selectedInvoiceBooking}
        isOpen={Boolean(selectedInvoiceBooking)}
        onClose={() => setSelectedInvoiceBooking(null)}
      />
    </div>
  );
}
