'use client';

import React, { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { updateBookingStatusApi, updateBookingPaymentApi } from '@/store/bookingSlice';
import { recordRentalEarnings } from '@/store/choliSlice';
import { Booking, BookingStatus, PaymentMode } from '@/types';
import { PaymentClearModal } from '@/components/booking/PaymentClearModal';
import { LightboxModal } from '@/components/showroom/LightboxModal';
import { getBookingEffectiveRent, getBookingCollectedRent } from '@/lib/bookingAnalytics';
import { InvoiceModal } from '@/components/invoice/InvoiceModal';
import {
  buildScheduleNotifications,
  BookingScheduleNotification,
  formatReadableDate,
  getLocalTodayStr,
} from '@/lib/bookingNotifications';
import {
  detectNotificationDevice,
  getSystemNotificationPermission,
  pushDueAlertsToDevice,
  registerNotificationServiceWorker,
  requestMobileNotificationPermission,
  showNativeNotification,
} from '@/lib/mobileNotifications';
import { sendWhatsAppInvoice } from '@/lib/whatsapp';
import {
  Bell,
  BellRing,
  ShoppingBag,
  RotateCcw,
  AlertTriangle,
  Calendar as CalendarIcon,
  Phone,
  MessageCircle,
  CheckCircle2,
  Clock,
  Smartphone,
  Monitor,
  Sparkles,
  Send,
  X,
  User,
  MapPin,
  Receipt,
  CreditCard,
  Scissors,
  ShieldCheck,
  ClipboardList,
  ArrowUpRight,
} from 'lucide-react';
import { BoutiqueDatePicker } from '@/components/common/BoutiqueDatePicker';
import dayjs, { Dayjs } from 'dayjs';
import { toast } from 'sonner';

type FilterTab = 'TODAY' | 'PICKUP' | 'RETURN' | 'OVERDUE';

interface NotificationsPageProps {
  onOpenInBookings?: (bookingNumberOrSku: string) => void;
}

export function NotificationsPage({ onOpenInBookings }: NotificationsPageProps = {}) {
  const dispatch = useAppDispatch();
  const bookings = useAppSelector((state) => state.bookings.items);
  const cholis = useAppSelector((state) => state.cholis.items);

  const [filterTab, setFilterTab] = useState<FilterTab>('TODAY');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>('default');
  const deviceInfo = useMemo(() => detectNotificationDevice(), []);
  const [isSendingMobile, setIsSendingMobile] = useState(false);
  const [selectedNotification, setSelectedNotification] = useState<BookingScheduleNotification | null>(null);
  const [selectedInvoiceBooking, setSelectedInvoiceBooking] = useState<Booking | null>(null);
  const [bookingForPaymentClear, setBookingForPaymentClear] = useState<Booking | null>(null);
  const [lightboxData, setLightboxData] = useState<{ images: string[]; title: string; sku: string } | null>(null);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && selectedNotification) {
        setSelectedNotification(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedNotification]);

  const todayStr = getLocalTodayStr();
  const tomorrowDate = new Date();
  tomorrowDate.setDate(tomorrowDate.getDate() + 1);
  const tomorrowStr = getLocalTodayStr(tomorrowDate);

  useEffect(() => {
    setPermission(getSystemNotificationPermission());
    registerNotificationServiceWorker();
  }, []);

  const allNotifications = useMemo(
    () => buildScheduleNotifications(bookings, cholis, todayStr),
    [bookings, cholis, todayStr]
  );

  // KPI Counters
  const counts = useMemo(() => {
    let pickupToday = 0;
    let returnToday = 0;
    let overdue = 0;
    let tomorrow = 0;

    allNotifications.forEach((n) => {
      if (n.urgency === 'today' && n.kind === 'PICKUP') pickupToday += 1;
      if (n.urgency === 'today' && n.kind === 'RETURN') returnToday += 1;
      if (n.urgency === 'overdue') overdue += 1;
      if (n.urgency === 'tomorrow') tomorrow += 1;
    });

    return {
      total: allNotifications.length,
      pickupToday,
      returnToday,
      todayTotal: pickupToday + returnToday,
      overdue,
      tomorrow,
    };
  }, [allNotifications]);

  // Filtered list
  const filteredNotifications = useMemo(() => {
    return allNotifications.filter((n) => {
      if (selectedDate) {
        if (n.targetDate !== selectedDate) return false;
        if (filterTab === 'PICKUP' && n.kind !== 'PICKUP') return false;
        if (filterTab === 'RETURN' && n.kind !== 'RETURN') return false;
        if (filterTab === 'OVERDUE' && n.urgency !== 'overdue') return false;
      } else {
        if (filterTab === 'TODAY' && n.urgency !== 'today') return false;
        if (filterTab === 'PICKUP' && n.kind !== 'PICKUP') return false;
        if (filterTab === 'RETURN' && n.kind !== 'RETURN') return false;
        if (filterTab === 'OVERDUE' && n.urgency !== 'overdue') return false;
      }

      return true;
    });
  }, [allNotifications, filterTab, selectedDate]);

  const handleEnableMobileNotifications = async () => {
    const result = await requestMobileNotificationPermission();
    setPermission(result);

    if (result === 'granted') {
      toast.success(`${deviceInfo.label} notifications enabled! Alerts will now appear in your ${deviceInfo.trayName}.`);
      const sent = await pushDueAlertsToDevice(allNotifications, { force: true });
      if (sent === 0) {
        await showNativeNotification(
          'ShreeSakhi Alerts Active',
          `You will now receive daily choli pickup and return notifications on this ${deviceInfo.label}.`,
          `shreesakhi-welcome-${Date.now()}`
        );
      }
    } else if (result === 'denied') {
      toast.error(`Notifications blocked in browser settings. Please allow notifications for this site to receive ${deviceInfo.label} alerts.`);
    } else if (result === 'unsupported') {
      toast.warning(
        deviceInfo.type === 'phone'
          ? 'System notifications are not supported in this browser. On iPhone/iPad, tap Share -> Add to Home Screen first.'
          : 'System notifications require HTTPS or localhost and browser notification support.'
      );
    }
  };

  const handleSendNowToMobileTray = async () => {
    setIsSendingMobile(true);
    try {
      if (permission !== 'granted') {
        await handleEnableMobileNotifications();
        return;
      }

      const targets = filteredNotifications.length > 0 ? filteredNotifications.slice(0, 5) : allNotifications.slice(0, 5);
      if (targets.length === 0) {
        await showNativeNotification(
          'ShreeSakhi Daily Schedule',
          'No pending pickups or returns scheduled right now.',
          `shreesakhi-empty-${Date.now()}`
        );
        toast.info(`Sent status notification to ${deviceInfo.trayName}.`);
        return;
      }

      let count = 0;
      for (const item of targets) {
        const ok = await showNativeNotification(
          item.title,
          item.message,
          `manual-${item.id}-${Date.now()}`
        );
        if (ok) count += 1;
      }

      if (count > 0) {
        toast.success(`Sent ${count} pickup/return notification${count > 1 ? 's' : ''} to your ${deviceInfo.trayName}!`);
      } else {
        toast.warning(`Could not send ${deviceInfo.label} notification. Please check browser & system notification permissions.`);
      }
    } finally {
      setIsSendingMobile(false);
    }
  };

  const handleQuickStatusUpdate = async (item: BookingScheduleNotification, status: BookingStatus) => {
    const returnDate = status === 'RETURNED' ? todayStr : undefined;
    try {
      await dispatch(updateBookingStatusApi({ id: item.booking._id, status, returnDate })).unwrap();
      toast.success(
        status === 'PICKED_UP'
          ? `${item.booking.choliSku} marked as PICKED UP for ${item.booking.customer.name}.`
          : `${item.booking.choliSku} marked as RETURNED to boutique!`
      );
      if (status === 'RETURNED' && selectedNotification?.booking._id === item.booking._id) {
        setSelectedNotification(null);
      }
    } catch (err: any) {
      toast.error(err || 'Failed to update booking status');
    }
  };

  const handleMarkFullPaymentDone = (b: Booking) => {
    setBookingForPaymentClear(b);
  };

  const handleConfirmClearPayment = (b: Booking, selectedMode: PaymentMode) => {
    const effectiveRent = getBookingEffectiveRent(b);
    const previousRentEarned = getBookingCollectedRent(b);
    const remainingRentToAdd = Math.max(0, effectiveRent - previousRentEarned);
    const hasAdvance = (b.advanceAmount ?? 0) > 0 && b.paymentStatus === 'PARTIAL';
    const nextPaymentMode = hasAdvance ? b.paymentMode : selectedMode;
    const nextRemainingMode = hasAdvance ? selectedMode : undefined;

    dispatch(
      updateBookingPaymentApi({
        id: b._id,
        paymentStatus: 'CLEARED',
        advanceAmount: hasAdvance ? b.advanceAmount : 0,
        paymentMode: nextPaymentMode,
        remainingPaymentMode: nextRemainingMode,
      })
    );
    if (remainingRentToAdd > 0) {
      dispatch(recordRentalEarnings({ choliId: b.choliId, amount: remainingRentToAdd }));
    }
    setSelectedInvoiceBooking((prev) =>
      prev && prev._id === b._id
        ? {
            ...prev,
            paymentStatus: 'CLEARED',
            advanceAmount: hasAdvance ? b.advanceAmount : 0,
            paymentMode: nextPaymentMode,
            remainingPaymentMode: nextRemainingMode,
          }
        : prev
    );
    setBookingForPaymentClear(null);
    toast.success(`Full payment (${selectedMode}) marked as done for order #${b.bookingNumber}!`);
  };

  const urgencyStyles: Record<
    BookingScheduleNotification['urgency'],
    { card: string; badge: string; iconBg: string }
  > = {
    overdue: {
      card: 'border-red-300 dark:border-red-800/80 bg-red-50/50 dark:bg-red-950/20',
      badge: 'bg-red-600 text-white',
      iconBg: 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300',
    },
    today: {
      card: 'border-[#DFBD76] dark:border-[#DFBD76]/70 bg-amber-50/40 dark:bg-[#0A2E28]',
      badge: 'bg-[#084C42] text-[#DFBD76] border border-[#DFBD76]/50',
      iconBg: 'bg-[#084C42] text-[#DFBD76]',
    },
    tomorrow: {
      card: 'border-[#EADFC9] dark:border-[#1A3E38] bg-white dark:bg-[#072622]',
      badge: 'bg-[#DFBD76]/25 text-[#084C42] dark:text-[#DFBD76] border border-[#DFBD76]/40',
      iconBg: 'bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76]',
    },
    upcoming: {
      card: 'border-[#EADFC9] dark:border-[#1A3E38] bg-white dark:bg-[#072622]',
      badge: 'bg-stone-100 text-stone-700 dark:bg-[#041A17] dark:text-[#9BB5AF] border border-[#EADFC9] dark:border-[#1A3E38]',
      iconBg: 'bg-[#084C42]/10 text-[#084C42] dark:bg-[#041A17] dark:text-[#DFBD76]',
    },
  };

  return (
    <div className="space-y-5">
      {/* Header & Mobile Native Notification Control */}
      <div className="bg-white dark:bg-[#072622] p-5 sm:p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#084C42] border border-[#DFBD76]/50 flex items-center justify-center text-[#DFBD76] shadow-sm flex-shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                Pickup &amp; Return Notifications
              </h2>
              {(counts.todayTotal + counts.overdue) > 0 && (
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold bg-[#084C42] text-[#DFBD76] border border-[#DFBD76]/50">
                  {counts.todayTotal + counts.overdue} Urgent Alerts
                </span>
              )}
            </div>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
              Day-by-day choli pickup readiness and return schedule alerts based on booking dates
            </p>
          </div>
        </div>

        {/* Device-Specific Native Notification Controls (Mac / Phone / Desktop) */}
        <div className="flex flex-wrap items-center gap-2.5">
          {permission === 'granted' ? (
            <button
              type="button"
              onClick={handleSendNowToMobileTray}
              disabled={isSendingMobile}
              className="py-2.5 px-4 rounded-2xl text-xs font-bold bg-gradient-to-r from-[#084C42] to-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/50 shadow-md flex items-center gap-2 hover:opacity-95 active:scale-95 transition-all cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5 text-[#DFBD76]" />
              <span>{isSendingMobile ? 'Sending...' : deviceInfo.pushLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleEnableMobileNotifications}
              className="py-2.5 px-4 rounded-2xl text-xs font-bold bg-gradient-to-r from-[#084C42] to-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/50 shadow-md flex items-center gap-2 hover:opacity-95 active:scale-95 transition-all cursor-pointer"
            >
              {deviceInfo.type === 'phone' ? (
                <Smartphone className="w-4 h-4 text-[#DFBD76]" />
              ) : (
                <Monitor className="w-4 h-4 text-[#DFBD76]" />
              )}
              <span>{deviceInfo.enableLabel}</span>
            </button>
          )}

          {permission === 'granted' && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{deviceInfo.activeBadge}</span>
            </span>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => setFilterTab('PICKUP')}
          className="text-left bg-white dark:bg-[#072622] p-4 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] shadow-sm transition-all space-y-1 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C] dark:text-[#9CA3AF]">
            <span>Pickups Today</span>
            <ShoppingBag className="w-4 h-4 text-[#084C42] dark:text-[#DFBD76]" />
          </div>
          <p className="font-serif text-2xl font-bold text-[#084C42] dark:text-[#DFBD76]">
            {counts.pickupToday}
          </p>
          <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
            Ready for handover on {formatReadableDate(todayStr)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilterTab('RETURN')}
          className="text-left bg-white dark:bg-[#072622] p-4 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] shadow-sm transition-all space-y-1 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C] dark:text-[#9CA3AF]">
            <span>Returns Today</span>
            <RotateCcw className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-serif text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {counts.returnToday}
          </p>
          <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
            Scheduled back at boutique today
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilterTab('OVERDUE')}
          className="text-left bg-white dark:bg-[#072622] p-4 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-red-400 shadow-sm transition-all space-y-1 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C] dark:text-[#9CA3AF]">
            <span>Overdue / Missed</span>
            <AlertTriangle className="w-4 h-4 text-red-500" />
          </div>
          <p className="font-serif text-2xl font-bold text-red-600 dark:text-red-400">
            {counts.overdue}
          </p>
          <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
            Past pickup or overdue return
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSelectedDate(tomorrowStr);
            setFilterTab('TODAY');
          }}
          className="text-left bg-white dark:bg-[#072622] p-4 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] shadow-sm transition-all space-y-1 cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-[#78716C] dark:text-[#9CA3AF]">
            <span>Tomorrow</span>
            <Clock className="w-4 h-4 text-[#DFBD76]" />
          </div>
          <p className="font-serif text-2xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
            {counts.tomorrow}
          </p>
          <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
            Pickups &amp; returns scheduled tomorrow
          </p>
        </button>
      </div>

      {/* Filter Tabs, Search & Date Selector */}
      <div className="bg-white dark:bg-[#072622] p-4 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          {(
            [
              { id: 'TODAY', label: `Today (${counts.todayTotal})` },
              { id: 'PICKUP', label: 'Ready for Pickup' },
              { id: 'RETURN', label: 'Expected Return' },
              { id: 'OVERDUE', label: `Overdue (${counts.overdue})` },
            ] as { id: FilterTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.id === 'TODAY') setSelectedDate('');
                setFilterTab(tab.id);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all border cursor-pointer ${
                filterTab === tab.id && !(tab.id === 'TODAY' && selectedDate)
                  ? 'bg-[#084C42] text-[#FAF6EC] border-[#DFBD76]/60 shadow-sm'
                  : 'bg-[#FAF8F5] dark:bg-[#041A17] text-[#78716C] dark:text-[#9BB5AF] border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Specific Day Filter */}
        <div className="flex items-center gap-2.5">
          <div className="w-full sm:w-48 flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38]">
            <CalendarIcon className="w-3.5 h-3.5 text-[#DFBD76] flex-shrink-0" />
            <BoutiqueDatePicker
              value={selectedDate ? dayjs(selectedDate) : null}
              onChange={(newValue: Dayjs | null) => {
                setSelectedDate(newValue && newValue.isValid() ? newValue.format('YYYY-MM-DD') : '');
              }}
              placeholder="Filter by Date"
              clearableAction
              inputSx={{
                fontSize: '0.75rem',
                py: 0.4,
                fontWeight: 600,
                color: 'inherit',
              }}
            />
            {selectedDate && (
              <button
                type="button"
                onClick={() => setSelectedDate('')}
                className="p-0.5 rounded-full hover:bg-stone-200 dark:hover:bg-[#0A2E28] text-[#78716C]"
                title="Clear date filter"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Notification Cards Feed */}
      {filteredNotifications.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#072622] rounded-3xl border border-dashed border-[#EADFC9] dark:border-[#1A3E38] space-y-2">
          <Bell className="w-8 h-8 mx-auto text-[#DFBD76]/60" />
          <p className="font-serif text-base font-bold text-[#1C1917] dark:text-[#FAF6EC]">
            No pickup or return notifications match this view
          </p>
          <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
            Schedule bookings in the Calendar or Showroom to see daily pickup and return alerts here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredNotifications.map((item) => {
            const style = urgencyStyles[item.urgency];
            const b = item.booking;
            const balanceDue = Math.max(0, Number(b.finalTotal || 0) - Number(b.advanceAmount || 0));

            return (
              <div
                key={item.id}
                onClick={() => setSelectedNotification(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedNotification(item);
                  }
                }}
                className={`p-4 sm:p-5 rounded-2xl border shadow-sm transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4 cursor-pointer hover:shadow-md hover:border-[#DFBD76] ${style.card}`}
              >
                {/* Left: Type Icon + Outfit Image + Notification Wording & Details */}
                <div className="flex items-start gap-3.5 min-w-0 flex-1">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${style.iconBg}`}>
                    {item.kind === 'PICKUP' ? (
                      <ShoppingBag className="w-5 h-5" />
                    ) : (
                      <RotateCcw className="w-5 h-5" />
                    )}
                  </div>

                  <img
                    src={b.choliImage || '/logo-cropped.png'}
                    alt={b.choliName}
                    onClick={(e) => {
                      e.stopPropagation();
                      const matched = cholis.find((c) => c._id === b.choliId || c.sku === b.choliSku);
                      const imgs = matched?.images?.length ? matched.images : [b.choliImage || '/logo-cropped.png'];
                      setLightboxData({ images: imgs, title: b.choliName, sku: b.choliSku });
                    }}
                    title="Click to zoom outfit photo"
                    className="w-14 h-18 sm:w-16 sm:h-20 rounded-xl object-cover border border-[#EADFC9] dark:border-[#1A3E38] flex-shrink-0 cursor-pointer hover:opacity-90 hover:ring-2 hover:ring-[#DFBD76] transition-all"
                  />

                  <div className="space-y-1.5 min-w-0 flex-1">
                    {/* Top Badges Row */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${style.badge}`}>
                        {item.kind === 'PICKUP' ? 'Pickup Alert' : 'Return Alert'} • {item.dateBadge}
                      </span>
                      <span className="text-[10px] font-mono text-[#78716C] dark:text-[#9CA3AF]">
                        #{b.bookingNumber}
                      </span>
                    </div>

                    {/* Clear Notification Headline */}
                    <h4 className="font-serif font-bold text-sm sm:text-base text-[#1C1917] dark:text-[#FAF6EC]">
                      {item.title}
                    </h4>

                    {/* Detailed Specs Strip */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#78716C] dark:text-[#9BB5AF] pt-0.5">
                      <span>
                        Customer: <strong className="text-[#1C1917] dark:text-[#FAF6EC]">{b.customer.name}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Pickup: <strong className="text-[#084C42] dark:text-[#DFBD76]">{b.pickupDate}</strong>
                      </span>
                      <span>•</span>
                      <span>
                        Return: <strong className="text-[#084C42] dark:text-[#DFBD76]">{b.returnExpectedDate}</strong>
                      </span>
                      {b.paymentStatus !== 'CLEARED' && balanceDue > 0 && (
                        <>
                          <span>•</span>
                          <span className="font-bold text-rose-600 dark:text-rose-400">
                            Balance Due: ₹{balanceDue.toLocaleString('en-IN')}
                          </span>
                        </>
                      )}
                    </div>

                    {b.alterationNotes && (
                      <p className="text-[11px] italic text-[#084C42] dark:text-[#DFBD76] bg-[#FAF8F5] dark:bg-[#041A17] px-2.5 py-1 rounded-lg border border-[#EADFC9]/70 dark:border-[#1A3E38] w-fit">
                        Alterations: {b.alterationNotes}
                      </p>
                    )}

                    {item.prepWarning && (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-100/80 dark:bg-amber-950/40 px-2.5 py-1 rounded-lg border border-amber-300/70 dark:border-amber-800 w-fit">
                        <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                        <span>{item.prepWarning}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Right: Quick Actions */}
                <div
                  className="flex flex-wrap items-center gap-2 lg:justify-end border-t lg:border-t-0 pt-3 lg:pt-0 border-[#EADFC9]/60 dark:border-[#1A3E38] flex-shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <a
                    href={`tel:${b.customer.phone}`}
                    className="py-1.5 px-3 rounded-xl text-xs font-bold bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-[#1C1917] dark:text-[#FAF6EC] hover:border-[#DFBD76] flex items-center gap-1.5 transition-all"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#DFBD76]" />
                    <span>{b.customer.phone}</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => sendWhatsAppInvoice(b)}
                    className="p-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 transition-all cursor-pointer"
                    title="Send WhatsApp Reminder / Invoice"
                  >
                    <MessageCircle className="w-4 h-4" />
                  </button>

                  {onOpenInBookings && (
                    <button
                      type="button"
                      onClick={() => onOpenInBookings(b.bookingNumber)}
                      className="py-1.5 px-3 rounded-xl text-xs font-bold bg-[#FAF8F5] dark:bg-[#041A17] border border-[#084C42]/40 dark:border-[#DFBD76]/50 text-[#084C42] dark:text-[#DFBD76] hover:bg-[#084C42]/10 dark:hover:bg-[#DFBD76]/15 flex items-center gap-1 transition-all cursor-pointer"
                      title="Open this choli booking in Bookings Register"
                    >
                      <ClipboardList className="w-3.5 h-3.5" />
                      <span>Show in Bookings</span>
                    </button>
                  )}

                  {item.kind === 'PICKUP' && b.status === 'CONFIRMED' && (
                    <button
                      type="button"
                      onClick={() => handleQuickStatusUpdate(item, 'PICKED_UP')}
                      className="py-1.5 px-3 rounded-xl text-xs font-bold bg-[#084C42] hover:bg-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/50 shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#DFBD76]" />
                      <span>Mark Picked Up</span>
                    </button>
                  )}

                  {item.kind === 'RETURN' && b.status === 'PICKED_UP' && (
                    <button
                      type="button"
                      onClick={() => handleQuickStatusUpdate(item, 'RETURNED')}
                      className="py-1.5 px-3 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark Returned</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Booking Details Popup Modal when clicking a notification */}
      {selectedNotification && (() => {
        const liveBooking =
          bookings.find((item) => item._id === selectedNotification.booking._id) ||
          selectedNotification.booking;
        const matchedCholi =
          cholis.find((c) => c._id === liveBooking.choliId || c.sku === liveBooking.choliSku) ||
          selectedNotification.choli;
        const originalPrice = Number(liveBooking.rentAmount ?? 0);
        const discountPrice = Number(liveBooking.discount ?? 0);
        const effectivePrice = Math.max(0, originalPrice - discountPrice);
        const depositPrice = Number(liveBooking.securityDeposit ?? 0);
        const advancePaid = Number(liveBooking.advanceAmount ?? 0);
        const balanceDue =
          liveBooking.paymentStatus === 'CLEARED'
            ? 0
            : Math.max(0, Number(liveBooking.finalTotal ?? 0) - advancePaid);
        const modalStyle = urgencyStyles[selectedNotification.urgency];

        return (
          <div
            className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
            onClick={() => setSelectedNotification(null)}
          >
            <div
              className="relative w-full max-w-2xl bg-white dark:bg-[#072622] rounded-3xl border border-[#DFBD76]/50 shadow-2xl overflow-hidden my-auto max-h-[calc(100dvh-1.5rem)] flex flex-col animate-in fade-in zoom-in-95 duration-200"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Popup Header */}
              <div className="bg-gradient-to-r from-[#032620] via-[#084C42] to-[#0D5C51] p-4 sm:p-5 text-white flex items-center justify-between flex-shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#DFBD76]/20 border border-[#DFBD76]/40 flex items-center justify-center text-[#DFBD76] flex-shrink-0">
                    {selectedNotification.kind === 'PICKUP' ? (
                      <ShoppingBag className="w-5 h-5" />
                    ) : (
                      <RotateCcw className="w-5 h-5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${modalStyle.badge}`}>
                        {selectedNotification.kind === 'PICKUP' ? 'Pickup Alert' : 'Return Alert'} • {selectedNotification.dateBadge}
                      </span>
                      <span className="font-mono text-xs text-[#DFBD76] font-bold">
                        #{liveBooking.bookingNumber}
                      </span>
                    </div>
                    <h3 className="font-serif text-base sm:text-lg font-bold truncate mt-0.5">
                      {selectedNotification.title}
                    </h3>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedNotification(null)}
                  className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all flex-shrink-0"
                  title="Close (Esc)"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Popup Body */}
              <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 text-xs sm:text-sm custom-scrollbar">
                {/* Alert Summary */}
                <div className={`p-3.5 rounded-2xl border ${modalStyle.card} space-y-1.5`}>
                  <p className="font-semibold text-xs sm:text-sm text-[#1C1917] dark:text-[#FAF6EC]">
                    {selectedNotification.message}
                  </p>
                  {selectedNotification.prepWarning && (
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                      <span>{selectedNotification.prepWarning}</span>
                    </div>
                  )}
                </div>

                {/* Outfit Card */}
                <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38]">
                  <img
                    src={liveBooking.choliImage || matchedCholi?.images?.[0] || '/logo-cropped.png'}
                    alt={liveBooking.choliName}
                    onClick={() => {
                      const imgs = matchedCholi?.images?.length
                        ? matchedCholi.images
                        : [liveBooking.choliImage || '/logo-cropped.png'];
                      setLightboxData({ images: imgs, title: liveBooking.choliName, sku: liveBooking.choliSku });
                    }}
                    title="Click to zoom outfit photo"
                    className="w-16 h-20 sm:w-20 sm:h-24 rounded-xl object-cover border border-[#EADFC9] dark:border-[#1A3E38] flex-shrink-0 cursor-pointer hover:opacity-90 hover:ring-2 hover:ring-[#DFBD76] transition-all"
                  />
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="px-2 py-0.5 rounded-md font-mono text-[11px] font-bold bg-[#084C42] text-[#FAF6EC]">
                          {liveBooking.choliSku}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76]">
                          Order Status: {liveBooking.status}
                        </span>
                      </div>
                      <a
                        href={`/choli/${liveBooking.choliId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#084C42] dark:text-[#DFBD76] hover:underline"
                      >
                        <span>View Outfit</span>
                        <ArrowUpRight className="w-3 h-3" />
                      </a>
                    </div>
                    <Link
                      href={`/choli/${liveBooking.choliId}`}
                      className="block font-serif font-bold text-base text-[#1C1917] dark:text-[#FAF6EC] hover:text-[#084C42] dark:hover:text-[#DFBD76] hover:underline truncate transition-colors"
                    >
                      {liveBooking.choliName}
                    </Link>
                    {matchedCholi && (
                      <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
                        {matchedCholi.category} • {matchedCholi.color} • Size: {matchedCholi.blouseSize}
                      </p>
                    )}
                  </div>
                </div>

                {/* Customer & Schedule Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] space-y-1.5 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#084C42] dark:text-[#DFBD76] flex items-center gap-1">
                      <User className="w-3.5 h-3.5" /> Customer Details
                    </span>
                    <p className="font-bold text-sm text-[#1C1917] dark:text-[#FAF6EC]">
                      {liveBooking.customer.name}
                    </p>
                    <p className="text-[#78716C] dark:text-[#9BB5AF] flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-[#DFBD76]" />
                      <a href={`tel:${liveBooking.customer.phone}`} className="font-semibold hover:underline">
                        {liveBooking.customer.phone}
                      </a>
                    </p>
                    {liveBooking.customer.address && (
                      <p className="text-[#78716C] dark:text-[#9BB5AF] flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#DFBD76] flex-shrink-0 mt-0.5" />
                        <span>{liveBooking.customer.address}</span>
                      </p>
                    )}
                    {liveBooking.customer.idProofNumber && (
                      <p className="text-[11px] text-[#78716C] dark:text-[#9BB5AF]">
                        ID Proof: <strong>{liveBooking.customer.idProofNumber}</strong>
                      </p>
                    )}
                    <p className="text-[11px] text-[#78716C] dark:text-[#9BB5AF]">
                      Handled by: <strong>{liveBooking.bookedBy || 'Boutique Staff'}</strong>
                    </p>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] space-y-2 text-xs">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#084C42] dark:text-[#DFBD76] flex items-center gap-1">
                      <CalendarIcon className="w-3.5 h-3.5" /> Rental Schedule &amp; Notes
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] block">Pickup Date</span>
                        <strong className="text-[#084C42] dark:text-[#DFBD76]">{liveBooking.pickupDate}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] block">Return Expected</span>
                        <strong className="text-[#084C42] dark:text-[#DFBD76]">{liveBooking.returnExpectedDate}</strong>
                      </div>
                    </div>
                    {liveBooking.alterationNotes ? (
                      <div className="pt-1 border-t border-[#EADFC9]/60 dark:border-[#1A3E38]">
                        <span className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] flex items-center gap-1">
                          <Scissors className="w-3 h-3 text-[#DFBD76]" /> Alteration Notes
                        </span>
                        <p className="text-xs italic text-[#1C1917] dark:text-[#FAF6EC] mt-0.5">
                          {liveBooking.alterationNotes}
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] italic">
                        No special alteration notes recorded.
                      </p>
                    )}
                  </div>
                </div>

                {/* Pricing & Payment Settlement Breakdown */}
                <div className="p-4 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] space-y-2.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#084C42] dark:text-[#DFBD76] flex items-center gap-1">
                      <CreditCard className="w-3.5 h-3.5" /> Pricing &amp; Payment Summary
                    </span>
                    <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      liveBooking.paymentStatus === 'CLEARED'
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                        : liveBooking.paymentStatus === 'PARTIAL'
                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                    }`}>
                      {liveBooking.paymentStatus === 'CLEARED' ? 'Full Payment Done' : liveBooking.paymentStatus} • {liveBooking.paymentMode}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
                    <div>
                      <span className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] block">Effective Price</span>
                      <strong className="font-serif text-lg font-extrabold text-[#084C42] dark:text-[#DFBD76]">
                        ₹{effectivePrice.toLocaleString('en-IN')}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] block">Original / Discount</span>
                      <span className="font-semibold text-[#1C1917] dark:text-[#FAF6EC]">
                        ₹{originalPrice.toLocaleString('en-IN')}
                      </span>
                      <span className="text-emerald-700 dark:text-emerald-400 font-semibold ml-1">
                        (-₹{discountPrice.toLocaleString('en-IN')})
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] block">Deposit</span>
                      <strong className="text-[#1C1917] dark:text-[#FAF6EC]">
                        ₹{depositPrice.toLocaleString('en-IN')}
                      </strong>
                      <span className="text-[10px] text-[#78716C] ml-1">({liveBooking.depositRefundStatus})</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] block">Balance Due</span>
                      <strong className={balanceDue > 0 ? 'text-rose-600 dark:text-rose-400 text-sm font-bold' : 'text-emerald-700 dark:text-emerald-400 font-bold'}>
                        ₹{balanceDue.toLocaleString('en-IN')}
                      </strong>
                    </div>
                  </div>
                </div>
              </div>

              {/* Sticky Popup Action Footer */}
              <div className="p-3.5 sm:p-4 bg-[#FAF8F5] dark:bg-[#041A17] border-t border-[#EADFC9] dark:border-[#1A3E38] flex flex-wrap items-center justify-between gap-2 flex-shrink-0">
                <div className="flex flex-wrap items-center gap-2">
                  {onOpenInBookings && (
                    <button
                      type="button"
                      onClick={() => {
                        const target = liveBooking.bookingNumber;
                        setSelectedNotification(null);
                        onOpenInBookings(target);
                      }}
                      className="py-2 px-3 rounded-xl bg-[#084C42] hover:bg-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/50 text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <ClipboardList className="w-3.5 h-3.5 text-[#DFBD76]" />
                      <span>Show in Bookings</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => sendWhatsAppInvoice(liveBooking)}
                    className="py-2 px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSelectedInvoiceBooking(liveBooking)}
                    className="py-2 px-3 rounded-xl bg-gradient-to-r from-[#C5A059] to-[#DFBD76] text-stone-950 text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>Invoice</span>
                  </button>

                  {liveBooking.paymentStatus !== 'CLEARED' && (
                    <button
                      type="button"
                      onClick={() => handleMarkFullPaymentDone(liveBooking)}
                      className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Mark as Full Payment Done</span>
                    </button>
                  )}

                  {selectedNotification.kind === 'PICKUP' && liveBooking.status === 'CONFIRMED' && (
                    <button
                      type="button"
                      onClick={() => handleQuickStatusUpdate({ ...selectedNotification, booking: liveBooking }, 'PICKED_UP')}
                      className="py-2 px-3 rounded-xl bg-[#084C42] hover:bg-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/50 text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#DFBD76]" />
                      <span>Mark Picked Up</span>
                    </button>
                  )}

                  {selectedNotification.kind === 'RETURN' && liveBooking.status === 'PICKED_UP' && (
                    <button
                      type="button"
                      onClick={() => handleQuickStatusUpdate({ ...selectedNotification, booking: liveBooking }, 'RETURNED')}
                      className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>Mark Returned</span>
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedNotification(null)}
                  className="py-2 px-4 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] text-xs font-bold text-[#78716C] dark:text-[#9BB5AF] hover:bg-stone-200 dark:hover:bg-[#0A2E28] cursor-pointer ml-auto"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <PaymentClearModal
        booking={bookingForPaymentClear}
        isOpen={Boolean(bookingForPaymentClear)}
        onClose={() => setBookingForPaymentClear(null)}
        onConfirm={handleConfirmClearPayment}
      />

      {/* Invoice Modal */}
      <InvoiceModal
        booking={selectedInvoiceBooking}
        choli={cholis.find((c) => c._id === selectedInvoiceBooking?.choliId || c.sku === selectedInvoiceBooking?.choliSku)}
        isOpen={Boolean(selectedInvoiceBooking)}
        onClose={() => setSelectedInvoiceBooking(null)}
        onMarkPaymentCleared={handleMarkFullPaymentDone}
      />

      {/* Photo Lightbox Modal */}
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
