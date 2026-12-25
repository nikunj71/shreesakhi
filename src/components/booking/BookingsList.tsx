'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { 
  updateBookingPayment, 
  updateBookingStatus, 
  updateDepositRefund,
  updateBookingPaymentApi,
  updateBookingStatusApi,
  updateDepositRefundApi,
  deleteBookingApi
} from '@/store/bookingSlice';
import { recordRentalEarnings, reverseRentalEarnings, fetchCholis, updateCholiApi } from '@/store/choliSlice';
import { Booking, BookingStatus, DepositRefundStatus, Choli, PaymentMode } from '@/types';
import { PaymentClearModal, formatBookingPaymentModes } from '@/components/booking/PaymentClearModal';
import { EditBookingModal } from '@/components/booking/EditBookingModal';
import { LightboxModal } from '@/components/showroom/LightboxModal';
import { logActivityAndNotify } from '@/lib/activityLogger';
import { getBookingMonthKey, summarizeBookingsByMonth, getBookingEffectiveRent, getBookingCollectedRent } from '@/lib/bookingAnalytics';
import { 
  ClipboardList, 
  Search, 
  Phone, 
  MessageCircle, 
  CheckCircle2, 
  Clock, 
  RotateCcw, 
  CreditCard,
  Receipt,
  Trash2,
  Shirt,
  Waves,
  Scissors,
  Calendar,
  Layers,
  Tag,
  ChevronDown,
  ChevronUp,
  X,
  Edit3
} from 'lucide-react';
import { toast } from 'sonner';
import { InvoiceModal } from '@/components/invoice/InvoiceModal';
import { ConfirmationModal } from '@/components/common/ConfirmationModal';
import { UpdateStatusModal } from '@/components/choli/UpdateStatusModal';
import { BookingsListSkeleton } from '@/components/common/BoutiqueLoader';
import { BoutiqueAutocomplete } from '@/components/common/BoutiqueAutocomplete';
import { sendWhatsAppInvoice } from '@/lib/whatsapp';

interface BookingsListProps {
  initialSearch?: string | null;
  onClearInitialSearch?: () => void;
}

export function BookingsList({ initialSearch, onClearInitialSearch }: BookingsListProps = {}) {
  const dispatch = useAppDispatch();
  const { items: bookings, loading: bookingsLoading } = useAppSelector((state) => state.bookings);
  const { items: cholis } = useAppSelector((state) => state.cholis);
  const { currentUser } = useAppSelector((state) => state.auth);

  const [search, setSearch] = useState(initialSearch || '');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [filterPayment, setFilterPayment] = useState<string>('ALL');
  const [filterMonth, setFilterMonth] = useState<string>('ALL');
  const [filterSku, setFilterSku] = useState<string>('ALL');
  const [showMonthSummary, setShowMonthSummary] = useState<boolean>(true);
  const [selectedInvoiceBooking, setSelectedInvoiceBooking] = useState<any>(null);
  const [statusCholi, setStatusCholi] = useState<Choli | null>(null);
  const [bookingToCancel, setBookingToCancel] = useState<{ bookingId: string; booking: any } | null>(null);
  const [bookingToDelete, setBookingToDelete] = useState<any>(null);
  const [bookingForPaymentClear, setBookingForPaymentClear] = useState<Booking | null>(null);
  const [bookingToEdit, setBookingToEdit] = useState<Booking | null>(null);
  const [lightboxData, setLightboxData] = useState<{ images: string[]; title: string; sku: string } | null>(null);

  useEffect(() => {
    if (initialSearch) {
      setSearch(initialSearch);
      setFilterStatus('ALL');
      setFilterPayment('ALL');
      setFilterMonth('ALL');
      setFilterSku('ALL');
      onClearInitialSearch?.();
    }
  }, [initialSearch, onClearInitialSearch]);

  const allMonthlySummaries = useMemo(
    () => summarizeBookingsByMonth(bookings, cholis),
    [bookings, cholis]
  );

  const bookingsForMonthSummary = useMemo(() => {
    return bookings.filter((b) => {
      const matchesStatus = filterStatus === 'ALL' || b.status === filterStatus;
      const matchesPayment = filterPayment === 'ALL' || b.paymentStatus === filterPayment;
      return matchesStatus && matchesPayment;
    });
  }, [bookings, filterStatus, filterPayment]);

  const monthlySummaries = useMemo(
    () => summarizeBookingsByMonth(bookingsForMonthSummary, cholis),
    [bookingsForMonthSummary, cholis]
  );

  const selectedMonthSummary = useMemo(
    () => monthlySummaries.find((m) => m.monthKey === filterMonth) || null,
    [monthlySummaries, filterMonth]
  );

  // Filter bookings
  const filtered = bookings.filter((b) => {
    const matchesSearch = 
      b.customer.name.toLowerCase().includes(search.toLowerCase()) ||
      b.customer.phone.includes(search) ||
      b.bookingNumber.toLowerCase().includes(search.toLowerCase()) ||
      b.choliSku.toLowerCase().includes(search.toLowerCase()) ||
      b.choliName.toLowerCase().includes(search.toLowerCase());

    const matchesStatus = filterStatus === 'ALL' || b.status === filterStatus;
    const matchesPayment = filterPayment === 'ALL' || b.paymentStatus === filterPayment;
    const matchesMonth = filterMonth === 'ALL' || getBookingMonthKey(b) === filterMonth;
    const matchesSku =
      filterSku === 'ALL' ||
      (b.choliSku || '').trim().toUpperCase() === filterSku.trim().toUpperCase();

    return matchesSearch && matchesStatus && matchesPayment && matchesMonth && matchesSku;
  });

  const handleClearPayment = (b: Booking) => {
    setBookingForPaymentClear(b);
  };

  const handleConfirmClearPayment = (b: Booking, selectedMode: PaymentMode) => {
    const effectiveRent = getBookingEffectiveRent(b);
    const previousRentEarned = getBookingCollectedRent(b);
    const remainingRentToAdd = Math.max(0, effectiveRent - previousRentEarned);
    const hasAdvance = (b.advanceAmount ?? 0) > 0 && b.paymentStatus === 'PARTIAL';
    const nextPaymentMode = hasAdvance ? b.paymentMode : selectedMode;
    const nextRemainingMode = hasAdvance ? selectedMode : undefined;

    dispatch(updateBookingPaymentApi({
      id: b._id,
      paymentStatus: 'CLEARED',
      advanceAmount: hasAdvance ? b.advanceAmount : 0,
      paymentMode: nextPaymentMode,
      remainingPaymentMode: nextRemainingMode,
    }));
    if (remainingRentToAdd > 0) {
      dispatch(recordRentalEarnings({ choliId: b.choliId, amount: remainingRentToAdd }));
    }
    setSelectedInvoiceBooking((prev: Booking | null) =>
      prev && (prev._id === b._id || prev.bookingNumber === b.bookingNumber)
        ? {
            ...prev,
            paymentStatus: 'CLEARED' as const,
            advanceAmount: hasAdvance ? b.advanceAmount : 0,
            paymentMode: nextPaymentMode,
            remainingPaymentMode: nextRemainingMode,
          }
        : prev
    );
    setBookingForPaymentClear(null);
    void logActivityAndNotify({
      actionType: 'PAYMENT_CLEARED',
      title: `Payment Cleared • ${b.bookingNumber}`,
      description: `Full payment marked via ${selectedMode}`,
      choliId: b.choliId,
      choliSku: b.choliSku,
      choliName: b.choliName,
      choliImage: b.choliImage,
      bookingId: b._id,
      bookingNumber: b.bookingNumber,
      customerName: b.customer?.name,
      customerPhone: b.customer?.phone,
      previousValue: b.paymentStatus,
      newValue: `CLEARED (${selectedMode})`,
      performedBy: currentUser?.name || 'Staff',
    });
    toast.success(`Full payment (${selectedMode}) marked as done for order #${b.bookingNumber}!`, {
      description: remainingRentToAdd > 0
        ? `₹${remainingRentToAdd.toLocaleString('en-IN')} remaining rental fee was deducted from the outfit's capital costing.`
        : 'Order marked as fully paid and cleared.'
    });
  };

  const handleStatusChange = (bookingId: string, status: BookingStatus) => {
    const target = bookings.find((b) => b._id === bookingId || b.bookingNumber === bookingId);
    if (status === 'CANCELLED') {
      if (target) {
        setBookingToCancel({ bookingId, booking: target });
        return;
      }
    }
    const returnDate = status === 'RETURNED' ? new Date().toISOString().split('T')[0] : undefined;
    dispatch(updateBookingStatusApi({ id: bookingId, status, returnDate }));
    toast.success(`Booking status updated to ${status}`);

    if (target) {
      void logActivityAndNotify({
        actionType: 'BOOKING_STATUS_CHANGED',
        title: `Order ${status.replace('_', ' ')} • ${target.bookingNumber}`,
        description: `Booking status changed from ${target.status} to ${status}`,
        choliId: target.choliId,
        choliSku: target.choliSku,
        choliName: target.choliName,
        choliImage: target.choliImage,
        bookingId: target._id,
        bookingNumber: target.bookingNumber,
        customerName: target.customer?.name,
        customerPhone: target.customer?.phone,
        previousValue: target.status,
        newValue: status,
        performedBy: currentUser?.name || 'Staff',
      });
    }

    if (status === 'CONFIRMED' && target) {
      toast.success(`Booking ${target.bookingNumber} confirmed for ${target.customer.name}.`);
    }

    if (status === 'RETURNED' && target) {
      const targetCholi = cholis.find((c) => c._id === target.choliId || c.sku === target.choliSku);
      if (targetCholi) {
        toast.info(`Outfit returned! Update ${targetCholi.sku} status?`, {
          action: {
            label: 'Laundry / Alteration',
            onClick: () => setStatusCholi(targetCholi),
          },
        });
      }
    }
  };

  const handleDepositChange = (bookingId: string, status: DepositRefundStatus) => {
    dispatch(updateDepositRefundApi({ id: bookingId, status }));
    toast.info(`Deposit refund status set to ${status}`);
  };

  const handleWhatsApp = (booking: Booking) => {
    sendWhatsAppInvoice(booking);
  };

  return (
    <div className="space-y-6">
      
      {/* Header & Search */}
      <div className="bg-white dark:bg-[#072622] p-5 sm:p-6 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#084C42]/10 dark:bg-[#084C42]/30 flex items-center justify-center text-[#084C42] dark:text-[#DFBD76]">
            <ClipboardList className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
              Boutique Bookings Register
            </h2>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
              {bookings.length} total orders recorded • Track pickup, returns, and deposit settlement
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto flex-wrap">
          {/* Search Input */}
          <div className="relative w-full sm:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#78716C] dark:text-[#9BB5AF]" />
            <input
              type="text"
              placeholder="Search booking, phone, name..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-xs text-[#1C1917] dark:text-[#FAF6EC] focus:border-[#084C42] dark:focus:border-[#DFBD76] outline-none"
            />
          </div>

          {/* Month Filter Autocomplete */}
          <div className="w-full sm:w-48">
            <BoutiqueAutocomplete
              options={[
                { value: 'ALL', label: 'All Months', badge: `${bookings.length} total` },
                ...allMonthlySummaries.map((m) => ({
                  value: m.monthKey,
                  label: m.label,
                  badge: `${m.activeOrdersCount} ord • ${m.uniqueCodesCount} codes`,
                })),
              ]}
              value={filterMonth}
              onChange={(val) => {
                setFilterMonth(val);
                setFilterSku('ALL');
              }}
              placeholder="Filter Month..."
            />
          </div>

          {/* Status Filter Autocomplete */}
          <div className="w-full sm:w-44">
            <BoutiqueAutocomplete
              options={[
                { value: 'ALL', label: 'All Statuses' },
                { value: 'CONFIRMED', label: 'Confirmed', badge: 'Active' },
                { value: 'PICKED_UP', label: 'Picked Up', badge: 'Out' },
                { value: 'RETURNED', label: 'Returned', badge: 'Done' },
                { value: 'CANCELLED', label: 'Cancelled', badge: 'Void' },
              ]}
              value={filterStatus}
              onChange={(val) => setFilterStatus(val)}
              placeholder="Filter Status..."
            />
          </div>

          {(search || filterStatus !== 'ALL' || filterMonth !== 'ALL' || filterSku !== 'ALL') && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setFilterStatus('ALL');
                setFilterPayment('ALL');
                setFilterMonth('ALL');
                setFilterSku('ALL');
              }}
              className="px-3 py-2 rounded-xl text-xs font-bold border border-[#EADFC9] dark:border-[#1A3E38] text-[#78716C] dark:text-[#9BB5AF] hover:text-[#084C42] dark:hover:text-[#DFBD76] hover:bg-[#FAF8F5] dark:hover:bg-[#041A17] flex items-center gap-1 transition-all"
              title="Reset all filters"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Month-Wise Orders & Per-Code (SKU) Count Panel */}
      {monthlySummaries.length > 0 && (
        <div className="bg-white dark:bg-[#072622] p-4 sm:p-5 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#DFBD76]/15 border border-[#DFBD76]/40 flex items-center justify-center text-[#084C42] dark:text-[#DFBD76]">
                <Calendar className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-serif text-base sm:text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                  Month-Wise Orders &amp; Code Count
                </h3>
                <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF]">
                  Select any month to view all orders and how many times each Choli SKU code was booked
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowMonthSummary((prev) => !prev)}
              className="px-3 py-1.5 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] text-xs font-bold text-[#084C42] dark:text-[#DFBD76] hover:bg-[#FAF8F5] dark:hover:bg-[#041A17] flex items-center gap-1.5 transition-all"
            >
              <span>{showMonthSummary ? 'Hide Summary' : 'Show Summary'}</span>
              {showMonthSummary ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {/* Month Quick-Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1 custom-scrollbar">
            <button
              type="button"
              onClick={() => {
                setFilterMonth('ALL');
                setFilterSku('ALL');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border ${
                filterMonth === 'ALL'
                  ? 'bg-[#084C42] text-[#FAF6EC] border-[#DFBD76]/60 shadow-sm'
                  : 'bg-[#FAF8F5] dark:bg-[#041A17] text-[#78716C] dark:text-[#9BB5AF] border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76]'
              }`}
            >
              All Months ({bookings.length})
            </button>
            {monthlySummaries.map((m) => (
              <button
                key={m.monthKey}
                type="button"
                onClick={() => {
                  setFilterMonth(m.monthKey);
                  setFilterSku('ALL');
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border flex items-center gap-1.5 ${
                  filterMonth === m.monthKey
                    ? 'bg-[#084C42] text-[#FAF6EC] border-[#DFBD76]/60 shadow-sm'
                    : 'bg-[#FAF8F5] dark:bg-[#041A17] text-[#1C1917] dark:text-[#FAF6EC] border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76]'
                }`}
              >
                <span>{m.shortLabel}</span>
                <span className={`px-1.5 py-0.2 rounded-full text-[10px] ${
                  filterMonth === m.monthKey
                    ? 'bg-[#DFBD76] text-[#041A17]'
                    : 'bg-[#084C42]/10 dark:bg-[#DFBD76]/15 text-[#084C42] dark:text-[#DFBD76]'
                }`}>
                  {m.activeOrdersCount} ord • {m.uniqueCodesCount} codes
                </span>
              </button>
            ))}
          </div>

          {showMonthSummary && (
            selectedMonthSummary ? (
              <div className="space-y-3 pt-2 border-t border-[#EADFC9]/60 dark:border-[#1A3E38]">
                {/* Selected Month Totals */}
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF8F5] dark:bg-[#041A17] p-3.5 rounded-2xl border border-[#EADFC9]/70 dark:border-[#1A3E38]">
                  <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                    <span className="font-serif text-base font-bold text-[#084C42] dark:text-[#DFBD76]">
                      {selectedMonthSummary.label}
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#084C42] text-[#FAF6EC]">
                      {selectedMonthSummary.activeOrdersCount} Orders
                    </span>
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-[#DFBD76]/25 text-[#084C42] dark:text-[#DFBD76] border border-[#DFBD76]/40">
                      {selectedMonthSummary.uniqueCodesCount} Unique Codes
                    </span>
                    {selectedMonthSummary.cancelledCount > 0 && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300">
                        {selectedMonthSummary.cancelledCount} Cancelled
                      </span>
                    )}
                    {currentUser?.role === 'ADMIN' && (
                      <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                        Rent Collected: ₹{selectedMonthSummary.totalRentRevenue.toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>

                  {filterSku !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setFilterSku('ALL')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 hover:opacity-90"
                    >
                      <span>Filtered Code: {filterSku}</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {/* Per-Code (SKU) Breakdown for Selected Month */}
                {selectedMonthSummary.codeCounts.length > 0 ? (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#78716C] dark:text-[#9BB5AF]">
                      <span className="flex items-center gap-1.5">
                        <Tag className="w-3.5 h-3.5 text-[#DFBD76]" />
                        <span>Code-Wise Order Count in {selectedMonthSummary.shortLabel} (Click a code to filter orders)</span>
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                      {selectedMonthSummary.codeCounts.map((item) => {
                        const isSelected = filterSku.toUpperCase() === item.sku.toUpperCase();
                        return (
                          <button
                            key={item.sku}
                            type="button"
                            onClick={() => setFilterSku(isSelected ? 'ALL' : item.sku)}
                            className={`text-left p-2.5 rounded-xl border transition-all flex items-center gap-2.5 cursor-pointer ${
                              isSelected
                                ? 'bg-[#084C42] text-[#FAF6EC] border-[#DFBD76] ring-2 ring-[#DFBD76]/40 shadow-md'
                                : 'bg-[#FAF8F5] dark:bg-[#041A17] border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76]'
                            }`}
                          >
                            <img
                              src={item.choliImage || '/logo-cropped.png'}
                              alt={item.choliName}
                              className="w-9 h-11 rounded-lg object-cover border border-[#EADFC9]/60 flex-shrink-0"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className={`font-mono font-extrabold text-xs truncate ${
                                  isSelected ? 'text-[#DFBD76]' : 'text-[#084C42] dark:text-[#DFBD76]'
                                }`}>
                                  {item.sku}
                                </span>
                                <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold flex-shrink-0 ${
                                  isSelected
                                    ? 'bg-[#DFBD76] text-[#041A17]'
                                    : 'bg-[#084C42] text-[#FAF6EC] dark:bg-[#DFBD76]/20 dark:text-[#DFBD76]'
                                }`}>
                                  {item.count} {item.count === 1 ? 'ord' : 'ords'}
                                </span>
                              </div>
                              <p className={`text-[10px] truncate mt-0.5 ${
                                isSelected ? 'text-[#E0E7E5]' : 'text-[#78716C] dark:text-[#9CA3AF]'
                              }`}>
                                {item.choliName}
                              </p>
                              {currentUser?.role === 'ADMIN' && (
                                <p className={`text-[10px] font-bold mt-0.5 ${
                                  isSelected ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'
                                }`}>
                                  ₹{item.rentRevenue.toLocaleString('en-IN')}
                                </p>
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] italic">
                    No active outfit codes booked in {selectedMonthSummary.label}.
                  </p>
                )}
              </div>
            ) : (
              /* Overview Grid Across All Months */
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2 border-t border-[#EADFC9]/60 dark:border-[#1A3E38]">
                {monthlySummaries.map((m) => (
                  <button
                    key={m.monthKey}
                    type="button"
                    onClick={() => {
                      setFilterMonth(m.monthKey);
                      setFilterSku('ALL');
                    }}
                    className="text-left p-4 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] hover:shadow-md transition-all space-y-2.5 cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-serif text-base font-bold text-[#084C42] dark:text-[#DFBD76]">
                        {m.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#084C42] text-[#FAF6EC]">
                        {m.activeOrdersCount} Orders
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76] font-bold">
                        <Layers className="w-3 h-3" />
                        {m.uniqueCodesCount} Unique Codes
                      </span>
                      {m.cancelledCount > 0 && (
                        <span className="text-red-600 dark:text-red-400 font-semibold">
                          • {m.cancelledCount} Cancelled
                        </span>
                      )}
                      {currentUser?.role === 'ADMIN' && (
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold ml-auto">
                          ₹{m.totalRentRevenue.toLocaleString('en-IN')}
                        </span>
                      )}
                    </div>

                    {m.codeCounts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {m.codeCounts.slice(0, 5).map((c) => (
                          <span
                            key={c.sku}
                            className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-white dark:bg-[#072622] border border-[#EADFC9] dark:border-[#1A3E38] text-[#1C1917] dark:text-[#FAF6EC]"
                          >
                            {c.sku} <span className="text-[#084C42] dark:text-[#DFBD76]">×{c.count}</span>
                          </span>
                        ))}
                        {m.codeCounts.length > 5 && (
                          <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold text-[#78716C] dark:text-[#9BB5AF]">
                            +{m.codeCounts.length - 5} more
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      )}

      {/* Bookings Table / Card List */}
      {bookingsLoading && bookings.length === 0 ? (
        <BookingsListSkeleton count={5} />
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#072622] rounded-2xl border border-dashed border-[#EADFC9] dark:border-[#1A3E38] text-[#78716C]">
          <p className="font-serif text-base text-[#1C1917] dark:text-[#FAF6EC]">No bookings match your search query.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b) => (
            <div
              key={b._id}
              className="bg-white dark:bg-[#072622] p-5 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm hover:shadow-md transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-5"
            >
              {/* Customer & Choli Details */}
              <div className="flex items-start gap-4">
                <img
                  src={b.choliImage || 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?q=80&w=1000'}
                  alt={b.choliName}
                  onClick={() => {
                    const matchedCholi = cholis.find((c) => c._id === b.choliId || c.sku === b.choliSku);
                    const imgs = matchedCholi?.images?.length ? matchedCholi.images : [b.choliImage || 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?q=80&w=1000'];
                    setLightboxData({ images: imgs, title: b.choliName, sku: b.choliSku });
                  }}
                  title="Click to zoom outfit photo"
                  className="w-16 h-20 rounded-xl object-cover border border-[#EADFC9] dark:border-[#1A3E38] flex-shrink-0 cursor-pointer hover:opacity-90 hover:ring-2 hover:ring-[#DFBD76] transition-all"
                />
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-serif font-bold text-base text-[#1C1917] dark:text-[#FAF6EC]">
                      {b.customer.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#084C42]/10 text-[#084C42] dark:bg-[#084C42]/30 dark:text-[#DFBD76]">
                      {b.bookingNumber}
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-[#DFBD76] flex items-center gap-1.5">
                    <span>{b.choliSku}</span>
                    <span>•</span>
                    <Link
                      href={`/choli/${b.choliId}`}
                      className="text-[#1C1917] dark:text-[#FAF6EC] font-normal hover:text-[#084C42] dark:hover:text-[#DFBD76] hover:underline transition-colors"
                    >
                      {b.choliName}
                    </Link>
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-[#78716C] dark:text-[#9CA3AF]">
                    <span className="flex items-center gap-1">
                      <Phone className="w-3 h-3 text-[#DFBD76]" />
                      {b.customer.phone}
                    </span>
                    <span>•</span>
                    <span>Rental: <strong>{b.pickupDate}</strong> to <strong>{b.returnExpectedDate}</strong></span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76] font-semibold text-[10px]">
                      Staff: {b.bookedBy || 'Floor Staff'}
                    </span>
                  </div>

                  {b.alterationNotes && (
                    <p className="text-[11px] text-[#084C42] dark:text-[#DFBD76] italic bg-[#FAF8F5] dark:bg-[#041A17] px-2.5 py-1 rounded-md border border-[#EADFC9]/50 dark:border-[#1A3E38] w-fit">
                      Alterations: {b.alterationNotes}
                    </p>
                  )}
                </div>
              </div>

              {/* Financials & Status Controls */}
              <div className="flex flex-wrap items-center gap-4 lg:justify-end border-t lg:border-t-0 pt-4 lg:pt-0 border-[#EADFC9]/60 dark:border-[#1A3E38]">
                
                {/* Effective Price (Big Font), Original Price, Discount Price & Deposit Price */}
                {(() => {
                  const originalPrice = Number(b.rentAmount ?? 0);
                  const discountPrice = Number(b.discount ?? 0);
                  const effectivePrice = Math.max(0, originalPrice - discountPrice);
                  const depositPrice = Number(b.securityDeposit ?? 0);

                  return (
                    <div className="text-left sm:text-right space-y-1">
                      {/* Only Effective Price in Big Font */}
                      <div className="flex items-baseline sm:justify-end gap-1.5">
                        <span className="font-serif text-xl sm:text-2xl font-extrabold text-[#084C42] dark:text-[#DFBD76] leading-none">
                          ₹{effectivePrice.toLocaleString('en-IN')}
                        </span>
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#78716C] dark:text-[#9BB5AF]">
                          Effective Price
                        </span>
                      </div>

                      {/* Original Price, Discount Price & Deposit Price */}
                      <div className="flex flex-wrap items-center sm:justify-end gap-x-2 gap-y-0.5 text-[11px] text-[#78716C] dark:text-[#9CA3AF]">
                        <span>
                          Original:{' '}
                          <strong className={discountPrice > 0 ? 'line-through text-stone-400 dark:text-stone-500 font-medium' : 'text-[#1C1917] dark:text-[#FAF6EC] font-semibold'}>
                            ₹{originalPrice.toLocaleString('en-IN')}
                          </strong>
                        </span>
                        <span>•</span>
                        <span className={discountPrice > 0 ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''}>
                          Discount:{' '}
                          <strong>
                            {discountPrice > 0 ? `-₹${discountPrice.toLocaleString('en-IN')}` : '₹0'}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>
                          Deposit:{' '}
                          <strong className="text-[#1C1917] dark:text-[#FAF6EC] font-semibold">
                            ₹{depositPrice.toLocaleString('en-IN')}
                          </strong>{' '}
                          <span className="text-[10px]">({b.depositRefundStatus})</span>
                        </span>
                      </div>

                      {b.paymentStatus === 'PARTIAL' && b.status !== 'CANCELLED' && (
                        <div className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                          Adv: ₹{(b.advanceAmount ?? 0).toLocaleString('en-IN')} • Due: ₹{Math.max(0, b.finalTotal - (b.advanceAmount ?? 0)).toLocaleString('en-IN')}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Payment Status Pill / Action (Hidden for Cancelled orders) */}
                {b.status !== 'CANCELLED' && (
                <div>
                  {b.paymentStatus === 'CLEARED' ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Full Payment Done
                    </span>
                  ) : b.paymentStatus === 'PARTIAL' ? (
                    <div className="flex flex-col items-start sm:items-end gap-1.5">
                      <div className="flex items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-200 dark:border-amber-800">
                          Adv Paid: ₹{(b.advanceAmount || 0).toLocaleString('en-IN')}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                          Due: ₹{Math.max(0, b.finalTotal - (b.advanceAmount || 0)).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleClearPayment(b)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all active:scale-95 cursor-pointer"
                        title="Customer paid remaining balance — click to mark as full payment done"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark as Full Payment Done</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col items-start sm:items-end gap-1.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900">
                        Due: ₹{b.finalTotal.toLocaleString('en-IN')}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleClearPayment(b)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition-all active:scale-95 cursor-pointer"
                        title="Customer paid total amount — click to mark as full payment done"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Mark as Full Payment Done</span>
                      </button>
                    </div>
                  )}
                </div>
                )}

                {/* Order Status Autocomplete (Hidden for Cancelled orders) */}
                {b.status === 'CANCELLED' ? (
                  <span className="inline-flex items-center px-3 py-1.5 rounded-full text-xs font-bold bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300 border border-red-200 dark:border-red-900">
                    CANCELLED
                  </span>
                ) : (
                  <div className="w-full sm:w-56">
                    <BoutiqueAutocomplete
                      value={b.status}
                      onChange={(val) => handleStatusChange(b._id, val as BookingStatus)}
                      options={[
                        { value: 'CONFIRMED', label: 'CONFIRMED (Scheduled)', badge: 'Confirmed' },
                        { value: 'PICKED_UP', label: 'PICKED UP (Customer)', badge: 'Active' },
                        { value: 'RETURNED', label: 'RETURNED (Boutique)', badge: 'Returned' },
                        { value: 'CANCELLED', label: 'CANCELLED', badge: 'Cancelled' },
                      ]}
                      placeholder="Order Status..."
                    />
                  </div>
                )}

                {/* Deposit Refund Action Autocomplete */}
                {b.status === 'RETURNED' && (
                  <div className="w-full sm:w-48">
                    <BoutiqueAutocomplete
                      value={b.depositRefundStatus}
                      onChange={(val) => handleDepositChange(b._id, val as DepositRefundStatus)}
                      options={[
                        { value: 'HOLD', label: 'Deposit: HOLD', badge: 'Hold' },
                        { value: 'REFUNDED_FULL', label: 'Refunded Full (100%)', badge: 'Full Refund' },
                        { value: 'DEDUCTED', label: 'Deducted (Damage Fee)', badge: 'Deducted' },
                      ]}
                      placeholder="Deposit Action..."
                    />
                  </div>
                )}

                {/* Edit Booking */}
                <button
                  type="button"
                  onClick={() => setBookingToEdit(b)}
                  className="py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] text-[#084C42] dark:text-[#DFBD76] shadow-sm transition-all flex items-center gap-1.5 active:scale-95"
                  title="Edit Booking Details"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </button>

                {/* Choli Status (Cleaning / Alteration / Available) */}
                {b.status !== 'CANCELLED' && (
                  <button
                    type="button"
                    onClick={() => {
                      const foundCholi = cholis.find((c) => c._id === b.choliId || c.sku === b.choliSku);
                      if (foundCholi) {
                        setStatusCholi(foundCholi);
                      } else {
                        toast.error(`Outfit ${b.choliSku} not found in inventory.`);
                      }
                    }}
                    className="py-1.5 px-2.5 rounded-xl text-xs font-semibold bg-[#FAF8F5] dark:bg-[#041A17] border border-[#DFBD76]/60 hover:bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76] shadow-sm transition-all flex items-center gap-1.5 active:scale-95"
                    title="Update Choli Status (Laundry, Alteration, Available, etc.)"
                  >
                    <Shirt className="w-3.5 h-3.5 text-[#DFBD76]" />
                    <span className="hidden sm:inline">Choli Status</span>
                  </button>
                )}

                {/* WhatsApp Tax Invoice */}
                {b.status !== 'CANCELLED' && (
                  <button
                    onClick={() => handleWhatsApp(b)}
                    className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 transition-all flex items-center gap-1 active:scale-95"
                    title="Send Official WhatsApp Tax Invoice to Customer"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>
                )}

                {/* View / Print Tax Invoice */}
                <button
                  onClick={() => setSelectedInvoiceBooking(b)}
                  className="py-1.5 px-3 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#DFBD76] text-stone-950 font-bold text-xs flex items-center gap-1.5 shadow-sm hover:opacity-95 transition-all"
                  title="View and Print Official Tax Invoice"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>Invoice</span>
                </button>

                {/* Delete Booking Button */}
                <button
                  onClick={() => setBookingToDelete(b)}
                  className="py-1.5 px-2.5 rounded-xl border border-red-200 dark:border-red-900/40 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 font-bold text-xs flex items-center gap-1 shadow-sm transition-all"
                  title="Delete Booking (Amount will be calculated into choli recovery)"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Delete</span>
                </button>

              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit Booking Modal */}
      <EditBookingModal
        key={bookingToEdit?._id || 'edit-booking'}
        booking={bookingToEdit}
        isOpen={Boolean(bookingToEdit)}
        onClose={() => setBookingToEdit(null)}
      />

      {/* Payment Mode Prompt for Full Payment */}
      <PaymentClearModal
        booking={bookingForPaymentClear}
        isOpen={Boolean(bookingForPaymentClear)}
        onClose={() => setBookingForPaymentClear(null)}
        onConfirm={handleConfirmClearPayment}
      />

      {/* Invoice Modal */}
      <InvoiceModal
        booking={selectedInvoiceBooking}
        isOpen={!!selectedInvoiceBooking}
        onClose={() => setSelectedInvoiceBooking(null)}
        onMarkPaymentCleared={handleClearPayment}
      />

      {/* Photo Lightbox Modal */}
      <LightboxModal
        isOpen={Boolean(lightboxData)}
        onClose={() => setLightboxData(null)}
        images={lightboxData?.images || []}
        title={lightboxData?.title || ''}
        sku={lightboxData?.sku || ''}
      />

      {/* Staff / Admin Update Choli Status Modal */}
      <UpdateStatusModal
        choli={statusCholi}
        isOpen={Boolean(statusCholi)}
        onClose={() => setStatusCholi(null)}
      />

      {/* Custom Confirmation Popup for Cancelling Booking */}
      <ConfirmationModal
        isOpen={Boolean(bookingToCancel)}
        onClose={() => setBookingToCancel(null)}
        onConfirm={async () => {
          if (bookingToCancel) {
            const previouslyCredited = getBookingCollectedRent(bookingToCancel.booking);

            await dispatch(updateBookingStatusApi({ id: bookingToCancel.bookingId, status: 'CANCELLED' }));
            if (previouslyCredited > 0) {
              dispatch(reverseRentalEarnings({ choliId: bookingToCancel.booking.choliId, amount: previouslyCredited }));
            }
            dispatch(fetchCholis(currentUser?.role || 'ADMIN'));
            toast.success(`Booking ${bookingToCancel.booking.bookingNumber} marked as CANCELLED; ₹${previouslyCredited.toLocaleString('en-IN')} rent calculation reversed.`);
            setBookingToCancel(null);
          }
        }}
        title="Cancel Customer Booking & Reverse Rent?"
        description={`Are you sure you want to cancel booking order ${bookingToCancel?.booking.bookingNumber} for ${bookingToCancel?.booking.customer.name}? Any rent calculation from this order will be reversed and the reserved dates will be freed on the calendar.`}
        confirmText="Yes, Cancel Booking & Reverse Rent"
        cancelText="No, Keep Active"
        type="warning"
        itemPreview={bookingToCancel ? {
          title: bookingToCancel.booking.customer.name,
          badge: bookingToCancel.booking.bookingNumber,
          subtitle: bookingToCancel.booking.choliName,
          image: bookingToCancel.booking.choliImage,
          details: [
            { label: 'Rental Dates', value: `${bookingToCancel.booking.pickupDate} to ${bookingToCancel.booking.returnExpectedDate}` },
            { label: 'Total Payable', value: `₹${(bookingToCancel.booking.finalTotal ?? 0).toLocaleString('en-IN')}` },
            ...(bookingToCancel.booking.advanceAmount ? [{ label: 'Advance Paid', value: `₹${Number(bookingToCancel.booking.advanceAmount).toLocaleString('en-IN')}` }] : []),
          ]
        } : undefined}
      />

      {/* Custom Confirmation Popup for Deleting Booking & Reversing Rent */}
      <ConfirmationModal
        isOpen={Boolean(bookingToDelete)}
        onClose={() => setBookingToDelete(null)}
        onConfirm={async () => {
          if (bookingToDelete) {
            const previouslyCredited = getBookingCollectedRent(bookingToDelete);

            const rentToReverse = bookingToDelete.status === 'CANCELLED' ? 0 : previouslyCredited;

            await dispatch(deleteBookingApi(bookingToDelete._id));
            if (rentToReverse > 0) {
              dispatch(reverseRentalEarnings({ choliId: bookingToDelete.choliId, amount: rentToReverse }));
            }
            dispatch(fetchCholis(currentUser?.role || 'ADMIN'));
            toast.success(
              `Booking ${bookingToDelete.bookingNumber} deleted! Rent calculation of ₹${rentToReverse.toLocaleString('en-IN')} reversed from ${bookingToDelete.choliSku}.`
            );
            setBookingToDelete(null);
          }
        }}
        title="Delete Booking & Reverse Rent?"
        description={`Are you sure you want to delete booking ${bookingToDelete?.bookingNumber} for ${bookingToDelete?.customer?.name}? All rent calculation (₹${Number(bookingToDelete?.rentAmount || 0).toLocaleString('en-IN')}) will be reversed and deducted from the choli's total earned revenue.`}
        confirmText="Yes, Delete & Reverse Rent"
        cancelText="No, Keep Booking"
        type="danger"
        itemPreview={bookingToDelete ? {
          title: bookingToDelete.customer.name,
          badge: bookingToDelete.bookingNumber,
          subtitle: bookingToDelete.choliName,
          image: bookingToDelete.choliImage,
          details: [
            { label: 'Choli SKU', value: bookingToDelete.choliSku },
            { label: 'Rental Dates', value: `${bookingToDelete.pickupDate} to ${bookingToDelete.returnExpectedDate}` },
            { label: 'Rent to Reverse', value: `₹${Number(bookingToDelete.rentAmount || 0).toLocaleString('en-IN')}` },
            { label: 'Payment Status', value: bookingToDelete.paymentStatus },
          ]
        } : undefined}
      />

    </div>
  );
}
