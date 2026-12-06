'use client';

import React, { useState, useMemo } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { openAuthModal } from '@/store/authSlice';
import { exportBoutiqueDataToExcel } from '@/lib/excelExport';
import { BarChart, PieChart } from '@mui/x-charts';
import { 
  TrendingUp, 
  DollarSign, 
  Calendar, 
  Award, 
  FileSpreadsheet, 
  ShieldCheck, 
  Sparkles,
  Lock,
  PackageCheck,
  CheckCircle2,
  Clock,
  BarChart3,
  PieChart as PieChartIcon,
  QrCode,
  Banknote,
  RotateCcw,
  Info,
  Layers
} from 'lucide-react';
import { toast } from 'sonner';
import { AnalyticsSkeleton } from '@/components/common/BoutiqueLoader';
import {
  summarizeBookingsByMonth,
  getBookingCollectedRent,
  getBookingPendingRent,
  buildCholiRentStatsLookup,
  getBookingMonthKey,
  formatMonthKeyLabel,
} from '@/lib/bookingAnalytics';
import { Tag, ClipboardList, X } from 'lucide-react';

export function AnalyticsDashboard() {
  const dispatch = useAppDispatch();
  const { items: cholis, loading: cholisLoading } = useAppSelector((state) => state.cholis);
  const { items: bookings, loading: bookingsLoading } = useAppSelector((state) => state.bookings);
  const { currentUser, theme } = useAppSelector((state) => state.auth);
  const isDark = theme === 'dark';

  // Chart view state toggles
  const [monthlyMetric, setMonthlyMetric] = useState<'revenue' | 'rentals' | 'both'>('revenue');
  const [categoryMetric, setCategoryMetric] = useState<'revenue' | 'count'>('count');
  const [selectedMonthKey, setSelectedMonthKey] = useState<string>('');
  const [selectedCodeSku, setSelectedCodeSku] = useState<string>('ALL');

  // STRICT ACCESS CHECK: Only Admin can access financial analytics
  if (currentUser?.role !== 'ADMIN') {
    return (
      <div className="text-center py-20 bg-white dark:bg-[#072622] rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] p-8 space-y-4 max-w-lg mx-auto shadow-xl">
        <div className="w-16 h-16 rounded-full bg-[#084C42]/10 dark:bg-[#DFBD76]/15 flex items-center justify-center mx-auto text-[#084C42] dark:text-[#DFBD76]">
          <Lock className="w-8 h-8" />
        </div>
        <h3 className="font-serif text-2xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
          Confidential Boutique Analytics
        </h3>
        <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] leading-relaxed">
          Total capital investment, choli acquisition costs, pure rental profits, and break-even ROI metrics are strictly private. Access is restricted to the Boutique Owner (Admin).
        </p>
        <div className="pt-2">
          <button
            onClick={() => dispatch(openAuthModal())}
            className="px-6 py-2.5 rounded-full bg-gradient-to-r from-[#084C42] to-[#0D6357] text-white font-bold text-xs shadow-md hover:opacity-95 transition-all"
          >
            Sign In as Boutique Owner
          </button>
        </div>
      </div>
    );
  }

  // Show luxury analytics skeleton during initial database load
  if ((cholisLoading || bookingsLoading) && cholis.length === 0 && bookings.length === 0) {
    return <AnalyticsSkeleton />;
  }

  // Calculate rent received & pending rent directly from active bookings (net of discount)
  const { bookingRentCollected, totalPendingRent, pendingRentOrdersCount } = useMemo(() => {
    let collected = 0;
    let pending = 0;
    let pendingCount = 0;

    bookings.forEach((b) => {
      if (b.status === 'CANCELLED') return;
      collected += getBookingCollectedRent(b);
      const p = getBookingPendingRent(b);
      if (p > 0) {
        pending += p;
        pendingCount += 1;
      }
    });

    return {
      bookingRentCollected: collected,
      totalPendingRent: pending,
      pendingRentOrdersCount: pendingCount,
    };
  }, [bookings]);

  // Live collected & pending rent per choli computed directly from active bookings
  const getCholiRentStats = useMemo(
    () => buildCholiRentStatsLookup(bookings, cholis),
    [bookings, cholis]
  );

  const getCholiLiveEarned = useMemo(
    () => (c: { _id: string; sku: string }) => getCholiRentStats(c).collected,
    [getCholiRentStats]
  );

  // Overall Financial Calculations (100% dynamic from actual database records)
  const totalCapitalInvested = useMemo(() => {
    return cholis.reduce((acc, c) => acc + Number(c.totalCosting || 0), 0);
  }, [cholis]);

  // Total rent actually received & total booking rent (received + pending)
  const totalRentEarned = bookingRentCollected;
  const totalBookingRent = bookingRentCollected + totalPendingRent;

  const totalPureProfit = useMemo(() => {
    return cholis.reduce((acc, c) => {
      const earned = getCholiLiveEarned(c);
      const cost = Number(c.totalCosting || 0);
      return cost > 0 ? acc + Math.max(0, earned - cost) : acc + earned;
    }, 0);
  }, [cholis, getCholiLiveEarned]);

  const totalRemainingCapital = Math.max(0, totalCapitalInvested - totalRentEarned);
  const rawBreakEvenPercent = totalCapitalInvested > 0
    ? Math.min(100, (totalRentEarned / totalCapitalInvested) * 100)
    : 0;
  const overallBreakEvenPercent = rawBreakEvenPercent > 0 && rawBreakEvenPercent < 1
    ? Number(rawBreakEvenPercent.toFixed(1))
    : Math.round(rawBreakEvenPercent);
  const progressBarWidth = totalRentEarned > 0 && totalCapitalInvested > 0
    ? Math.max(1.5, overallBreakEvenPercent)
    : 0;

  // Active bookings and returns
  const activeRentals = bookings.filter((b) => b.status === 'PICKED_UP').length;
  const pendingReservations = bookings.filter((b) => b.status === 'CONFIRMED').length;
  const returnedRentals = bookings.filter((b) => b.status === 'RETURNED').length;
  const cancelledRentals = bookings.filter((b) => b.status === 'CANCELLED').length;
  const activeSecurityDeposits = bookings
    .filter((b) => b.status === 'PICKED_UP')
    .reduce((acc, b) => acc + Number(b.securityDeposit || 0), 0);

  // Top Performing Cholis based on live collected rent
  const topCholis = useMemo(() => {
    return [...cholis]
      .map((c) => {
        const stats = getCholiRentStats(c);
        return { ...c, liveEarned: stats.collected, livePending: stats.pending };
      })
      .sort((a, b) => b.liveEarned - a.liveEarned || b.livePending - a.livePending)
      .slice(0, 5);
  }, [cholis, getCholiRentStats]);

  // Inventory Breakeven Statistics
  const breakEvenOutfitsCount = cholis.filter(
    (c) => Number(c.totalCosting || 0) > 0 && getCholiLiveEarned(c) >= Number(c.totalCosting || 0)
  ).length;
  const inRecoveryOutfitsCount = cholis.length - breakEvenOutfitsCount;
  const availableOutfitsCount = cholis.filter((c) => c.status === 'AVAILABLE').length;
  const maintenanceOutfitsCount = cholis.filter(
    (c) => c.status === 'AT_DRY_CLEANER' || c.status === 'IN_ALTERATION'
  ).length;

  // DYNAMIC MONTHLY STATS COMPUTATION: Group actual bookings by month (Received + Pending Rent)
  const monthlyStats = useMemo(() => {
    const monthMap = new Map<
      string,
      { label: string; rentals: number; revenue: number; pendingRevenue: number }
    >();

    // Seed the last 6 calendar months in chronological order
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthMap.set(key, {
        label: formatMonthKeyLabel(key, 'short'),
        rentals: 0,
        revenue: 0,
        pendingRevenue: 0,
      });
    }

    // Populate with actual active bookings from the database
    bookings.forEach((b) => {
      if (b.status === 'CANCELLED') return;
      const key = getBookingMonthKey(b);
      if (!key) return;

      if (!monthMap.has(key)) {
        monthMap.set(key, {
          label: formatMonthKeyLabel(key, 'short'),
          rentals: 0,
          revenue: 0,
          pendingRevenue: 0,
        });
      }

      const item = monthMap.get(key)!;
      item.rentals += 1;
      item.revenue += getBookingCollectedRent(b);
      item.pendingRevenue += getBookingPendingRent(b);
    });

    const sortedKeys = Array.from(monthMap.keys()).sort();
    return sortedKeys.map((key) => ({
      month: monthMap.get(key)!.label,
      rentals: monthMap.get(key)!.rentals,
      revenue: monthMap.get(key)!.revenue,
      pendingRevenue: monthMap.get(key)!.pendingRevenue,
      label: monthMap.get(key)!.label,
    }));
  }, [bookings]);

  // CATEGORY DISTRIBUTION COMPUTATION (Based strictly on actual cataloged cholis)
  const categoryStats = useMemo(() => {
    const cats: Record<string, { count: number; revenue: number }> = {
      Bridal: { count: 0, revenue: 0 },
      Sangeet: { count: 0, revenue: 0 },
      Navratri: { count: 0, revenue: 0 },
      Reception: { count: 0, revenue: 0 },
      Partywear: { count: 0, revenue: 0 },
      Sider: { count: 0, revenue: 0 },
      Saree: { count: 0, revenue: 0 },
    };

    cholis.forEach((c) => {
      const cat = c.category || 'Bridal';
      if (!cats[cat]) cats[cat] = { count: 0, revenue: 0 };
      cats[cat].count += 1;
      cats[cat].revenue += getCholiLiveEarned(c);
    });

    const colors: Record<string, string> = {
      Bridal: '#084C42',
      Sangeet: '#DFBD76',
      Navratri: '#15803D',
      Reception: '#7C3AED',
      Partywear: '#E11D48',
      Sider: '#0284C7',
      Saree: '#D97706',
    };

    // Only include categories that actually have inventory or revenue
    const activeEntries = Object.entries(cats).filter(([_, val]) => val.count > 0 || val.revenue > 0);
    const displayEntries = activeEntries.length > 0 ? activeEntries : Object.entries(cats);

    const totalCategoryRevenue = displayEntries.reduce((acc, [_, v]) => acc + v.revenue, 0);

    const pieByRevenue = displayEntries
      .filter(([_, val]) => totalCategoryRevenue > 0 ? val.revenue > 0 : true)
      .map(([name, val], id) => ({
        id,
        value: val.revenue,
        label: name,
        color: colors[name] || '#084C42',
        actualRevenue: val.revenue,
      }));

    const pieByCount = displayEntries
      .filter(([_, val]) => val.count > 0)
      .map(([name, val], id) => ({
        id,
        value: val.count,
        label: name,
        color: colors[name] || '#DFBD76',
        actualCount: val.count,
      }));

    return { pieByRevenue, pieByCount, cats, totalCategoryRevenue };
  }, [cholis]);

  // Payment Mode Breakdown from actual bookings
  const paymentModeBreakdown = useMemo(() => {
    const modes: Record<string, { count: number; total: number }> = {
      UPI: { count: 0, total: 0 },
      CASH: { count: 0, total: 0 },
    };

    bookings.forEach((b) => {
      if (b.status === 'CANCELLED') return;
      const mode = b.paymentMode === 'CASH' ? 'CASH' : 'UPI';
      modes[mode].count += 1;
      modes[mode].total += Number(b.finalTotal || b.rentAmount || 0);
    });

    return modes;
  }, [bookings]);

  // Outfit Capital Recovery Comparison Data (top 8 cholis)
  const outfitRecoveryData = useMemo(() => {
    const list = cholis.length > 0 ? cholis.slice(0, 8) : [];
    return list.map((c) => ({
      sku: c.sku || 'SKU',
      name: c.name,
      invested: Number(c.totalCosting || 0),
      recovered: getCholiLiveEarned(c),
    }));
  }, [cholis, getCholiLiveEarned]);

  const handleExport = () => {
    exportBoutiqueDataToExcel(bookings, cholis, currentUser?.role);
    toast.success('Excel financial workbook downloaded!');
  };

  const chartThemeSx = {
    '& .MuiChartsAxis-tickLabel': {
      fill: isDark ? '#FAF6EC !important' : '#1C1917 !important',
      fontSize: '0.75rem',
      fontWeight: 600,
    },
    '& .MuiChartsAxis-line, & .MuiChartsAxis-tick': {
      stroke: isDark ? '#1A3E38 !important' : '#EADFC9 !important',
    },
    '& .MuiChartsGrid-line': {
      stroke: isDark ? 'rgba(26, 62, 56, 0.4) !important' : 'rgba(234, 223, 201, 0.6) !important',
      strokeDasharray: '4 4',
    },
    '& .MuiChartsLegend-series text': {
      fill: isDark ? '#FAF6EC !important' : '#1C1917 !important',
      fontSize: '0.75rem',
      fontWeight: 600,
    },
  };

  const monthlyBreakdown = useMemo(
    () => summarizeBookingsByMonth(bookings, cholis),
    [bookings, cholis]
  );

  const activeMonthReport = useMemo(() => {
    if (monthlyBreakdown.length === 0) return null;
    if (selectedMonthKey) {
      return monthlyBreakdown.find((m) => m.monthKey === selectedMonthKey) || monthlyBreakdown[0];
    }
    const now = new Date();
    const currentKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return monthlyBreakdown.find((m) => m.monthKey === currentKey) || monthlyBreakdown[0];
  }, [monthlyBreakdown, selectedMonthKey]);

  const activeMonthFilteredOrders = useMemo(() => {
    if (!activeMonthReport) return [];
    if (selectedCodeSku === 'ALL') return activeMonthReport.orders;
    return activeMonthReport.orders.filter(
      (b) => (b.choliSku || '').trim().toUpperCase() === selectedCodeSku.trim().toUpperCase()
    );
  }, [activeMonthReport, selectedCodeSku]);

  const totalCompletedBookings = bookings.filter((b) => b.status !== 'CANCELLED').length;

  return (
    <div className="space-y-6 sm:space-y-8">
      
      {/* Header & Excel Download */}
      <div className="bg-white dark:bg-[#072622] p-5 sm:p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-[#084C42]/10 dark:bg-[#084C42]/30 flex items-center justify-center text-[#084C42] dark:text-[#DFBD76]">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-serif text-xl sm:text-2xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                Financial ROI & Inventory Analytics
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#15803D]/10 text-[#15803D] dark:bg-[#22C55E]/20 dark:text-[#22C55E] border border-[#15803D]/30">
                100% Live Atelier Data
              </span>
            </div>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
              Real-time capital recovery, rent revenue collected from customer bookings, and individual outfit performance
            </p>
          </div>
        </div>

        <button
          onClick={handleExport}
          className="py-2.5 px-4 rounded-xl text-xs font-bold bg-[#15803D] hover:bg-[#166534] text-white shadow-md flex items-center gap-2 transition-all"
        >
          <FileSpreadsheet className="w-4 h-4" />
          <span>Export Complete Financial Register</span>
        </button>
      </div>

      {/* Row 1: 4 Live KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        
        {/* Total Capital Invested */}
        <div className="bg-white dark:bg-[#072622] p-5 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-2">
          <div className="flex items-center justify-between text-[#78716C] dark:text-[#9CA3AF]">
            <span className="text-xs font-semibold uppercase tracking-wider">Cholis Capital Invested</span>
            <DollarSign className="w-4 h-4 text-[#DFBD76]" />
          </div>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
            ₹{(totalCapitalInvested ?? 0).toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF]">
            Across {cholis.length} cataloged designer outfits
          </p>
        </div>

        {/* Total Rent Collected, Total Booking Rent & Pending Rent */}
        <div className="bg-white dark:bg-[#072622] p-5 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-2">
          <div className="flex items-center justify-between text-[#78716C] dark:text-[#9CA3AF]">
            <span className="text-xs font-semibold uppercase tracking-wider">Rent Collected</span>
            <TrendingUp className="w-4 h-4 text-[#15803D]" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <p className="font-serif text-2xl sm:text-3xl font-bold text-[#15803D] dark:text-[#22C55E]">
              ₹{(totalRentEarned ?? 0).toLocaleString('en-IN')}
            </p>
            <span className="text-[10px] font-semibold text-[#78716C] dark:text-[#9CA3AF]">
              Received
            </span>
          </div>

          <div className="space-y-1 p-2.5 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/80 dark:border-[#1A3E38] text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#78716C] dark:text-[#9BB5AF]">
                Total Rent (Bookings)
              </span>
              <span className="font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                ₹{(totalBookingRent ?? 0).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                Rent Received
              </span>
              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                ₹{(totalRentEarned ?? 0).toLocaleString('en-IN')}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5 border-t border-[#EADFC9]/60 dark:border-[#1A3E38]">
              <span className="font-semibold text-amber-800 dark:text-amber-300">
                Pending Rent ({pendingRentOrdersCount})
              </span>
              <span className="font-bold text-amber-700 dark:text-amber-400">
                ₹{(totalPendingRent ?? 0).toLocaleString('en-IN')}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
            {overallBreakEvenPercent}% of total capital recovered
          </p>
        </div>

        {/* Pure Profit Generated */}
        <div className="bg-white dark:bg-[#072622] p-5 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-2">
          <div className="flex items-center justify-between text-[#78716C] dark:text-[#9CA3AF]">
            <span className="text-xs font-semibold uppercase tracking-wider">Pure Profit Realized</span>
            <Sparkles className="w-4 h-4 text-[#DFBD76]" />
          </div>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-[#084C42] dark:text-[#DFBD76]">
            ₹{(totalPureProfit ?? 0).toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF]">
            From {breakEvenOutfitsCount} outfits past 100% breakeven
          </p>
        </div>

        {/* Active Outfits on Rent */}
        <div className="bg-white dark:bg-[#072622] p-5 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-2">
          <div className="flex items-center justify-between text-[#78716C] dark:text-[#9CA3AF]">
            <span className="text-xs font-semibold uppercase tracking-wider">Active with Customers</span>
            <Calendar className="w-4 h-4 text-[#DFBD76]" />
          </div>
          <p className="font-serif text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
            {activeRentals} Outfits
          </p>
          <p className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
            {pendingReservations} upcoming booked reservations
          </p>
        </div>

      </div>

      {/* Row 2: Break-Even Progress Big Bar */}
      <div className="bg-white dark:bg-[#072622] p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
              Total Atelier Capital Cost Recovery Progress
            </h3>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
              Live calculation comparing received rent payments against total choli purchase costing.
            </p>
          </div>
          <div className="text-right">
            <span className="font-serif text-xl font-bold text-[#084C42] dark:text-[#DFBD76]">
              {overallBreakEvenPercent}% Recovered
            </span>
          </div>
        </div>

        <div className="w-full bg-[#EADFC9]/60 dark:bg-[#041A17] h-4 rounded-full overflow-hidden border border-transparent dark:border-[#1A3E38]">
          <div
            className="h-full bg-gradient-to-r from-[#084C42] via-[#DFBD76] to-[#15803D] rounded-full transition-all duration-1000"
            style={{ width: `${progressBarWidth}%` }}
          />
        </div>

        <div className="flex flex-wrap justify-between items-center gap-2 text-xs text-[#78716C] dark:text-[#9CA3AF] pt-1">
          <span>
            Recovered: <strong className="text-[#15803D] dark:text-[#22C55E]">₹{(totalRentEarned ?? 0).toLocaleString('en-IN')}</strong>
          </span>
          <span>
            Pending Recovery: <strong className="text-[#1C1917] dark:text-[#FAF6EC]">₹{(totalRemainingCapital ?? 0).toLocaleString('en-IN')}</strong>
          </span>
          <span>
            Target: <strong className="text-[#084C42] dark:text-[#DFBD76]">₹{(totalCapitalInvested ?? 0).toLocaleString('en-IN')}</strong>
          </span>
        </div>

        {totalCapitalInvested === 0 && cholis.length > 0 && (
          <p className="text-[11px] text-amber-700 dark:text-amber-400 italic">
            Note: Purchase/stitching cost is ₹0 across cataloged outfits. Edit cholis in Inventory to set Purchase Cost for ROI tracking.
          </p>
        )}
      </div>

      {/* Row 3: INTERACTIVE CHARTS COMPUTED 100% FROM ACTUAL ATELIER DATA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* Chart 1: Monthly Rental Revenue & Booking Volume (7 cols) */}
        <div className="lg:col-span-7 bg-white dark:bg-[#072622] p-5 sm:p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EADFC9]/60 dark:border-[#1A3E38] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <BarChart3 className="w-5 h-5 text-[#DFBD76]" />
                <h3 className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                  Monthly Rental Revenue & Orders
                </h3>
              </div>
              <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
                Grouped directly from customer bookings & payment records
              </p>
            </div>

            {/* Chart Mode Toggle */}
            <div className="flex items-center p-1 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] self-start sm:self-auto">
              <button
                onClick={() => setMonthlyMetric('revenue')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  monthlyMetric === 'revenue'
                    ? 'bg-[#084C42] text-[#FAF6EC] shadow-sm'
                    : 'text-[#78716C] dark:text-[#9CA3AF]'
                }`}
              >
                Revenue (₹)
              </button>
              <button
                onClick={() => setMonthlyMetric('rentals')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  monthlyMetric === 'rentals'
                    ? 'bg-[#084C42] text-[#FAF6EC] shadow-sm'
                    : 'text-[#78716C] dark:text-[#9CA3AF]'
                }`}
              >
                Orders
              </button>
              <button
                onClick={() => setMonthlyMetric('both')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  monthlyMetric === 'both'
                    ? 'bg-[#084C42] text-[#FAF6EC] shadow-sm'
                    : 'text-[#78716C] dark:text-[#9CA3AF]'
                }`}
              >
                Combined
              </button>
            </div>
          </div>

          {/* Bar Chart Container */}
          <div className="w-full overflow-x-auto">
            {monthlyStats.length > 0 ? (
              <BarChart
                xAxis={[{
                  scaleType: 'band',
                  data: monthlyStats.map((d) => d.month),
                  tickLabelStyle: {
                    fill: isDark ? '#FAF6EC' : '#1C1917',
                    fontSize: 11,
                    fontWeight: 600,
                  },
                }]}
                yAxis={[{
                  tickLabelStyle: {
                    fill: isDark ? '#9BB5AF' : '#78716C',
                    fontSize: 11,
                  },
                  valueFormatter: (v: number | null) => {
                    if (v === null || v === undefined) return '';
                    if (monthlyMetric === 'rentals') return `${v} orders`;
                    return v >= 1000 ? `₹${(v / 1000).toFixed(0)}k` : `₹${v}`;
                  },
                }]}
                series={
                  monthlyMetric === 'revenue' ? [
                    {
                      data: monthlyStats.map((d) => d.revenue),
                      label: 'Received Rent (₹)',
                      color: '#15803D',
                      stack: 'rent',
                      valueFormatter: (v: number | null) => v ? `₹${v.toLocaleString('en-IN')}` : '₹0',
                    },
                    {
                      data: monthlyStats.map((d) => d.pendingRevenue),
                      label: 'Pending Rent (₹)',
                      color: '#F59E0B',
                      stack: 'rent',
                      valueFormatter: (v: number | null) => v ? `₹${v.toLocaleString('en-IN')}` : '₹0',
                    },
                  ] : monthlyMetric === 'rentals' ? [
                    {
                      data: monthlyStats.map((d) => d.rentals),
                      label: 'Cholis Booked / Reserved',
                      color: '#DFBD76',
                      valueFormatter: (v: number | null) => v ? `${v} bookings` : '0 bookings',
                    },
                  ] : [
                    {
                      data: monthlyStats.map((d) => Number((d.revenue / 1000).toFixed(1))),
                      label: 'Received (₹k)',
                      color: '#15803D',
                      stack: 'rent',
                      valueFormatter: (v: number | null) => v ? `₹${v}k` : '₹0',
                    },
                    {
                      data: monthlyStats.map((d) => Number((d.pendingRevenue / 1000).toFixed(1))),
                      label: 'Pending (₹k)',
                      color: '#F59E0B',
                      stack: 'rent',
                      valueFormatter: (v: number | null) => v ? `₹${v}k` : '₹0',
                    },
                    {
                      data: monthlyStats.map((d) => d.rentals),
                      label: 'Orders Count',
                      color: '#084C42',
                      valueFormatter: (v: number | null) => v ? `${v} orders` : '0 orders',
                    },
                  ]
                }
                height={300}
                margin={{ top: 20, bottom: 35, left: 65, right: 20 }}
                borderRadius={6}
                grid={{ horizontal: true }}
                sx={chartThemeSx}
              />
            ) : (
              <div className="py-16 text-center text-xs text-[#78716C] dark:text-[#9CA3AF] space-y-1">
                <Info className="w-6 h-6 mx-auto text-[#DFBD76]" />
                <p>No monthly booking records found yet.</p>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#78716C] dark:text-[#9CA3AF] pt-1 border-t border-[#EADFC9]/40 dark:border-[#1A3E38]/60">
            <span>Total Logged Bookings: <strong className="text-[#084C42] dark:text-[#DFBD76]">{totalCompletedBookings}</strong></span>
            <div className="flex flex-wrap items-center gap-3">
              <span>Received: <strong className="text-[#15803D] dark:text-[#22C55E]">₹{totalRentEarned.toLocaleString('en-IN')}</strong></span>
              <span>Pending: <strong className="text-amber-600 dark:text-amber-400">₹{totalPendingRent.toLocaleString('en-IN')}</strong></span>
              <span>Total: <strong className="text-[#084C42] dark:text-[#DFBD76]">₹{totalBookingRent.toLocaleString('en-IN')}</strong></span>
            </div>
          </div>
        </div>

        {/* Chart 2: Category Revenue & Inventory Share Donut (5 cols) */}
        <div className="lg:col-span-5 bg-white dark:bg-[#072622] p-5 sm:p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EADFC9]/60 dark:border-[#1A3E38] pb-4">
            <div>
              <div className="flex items-center gap-2">
                <PieChartIcon className="w-5 h-5 text-[#084C42] dark:text-[#DFBD76]" />
                <h3 className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                  Category Breakdown
                </h3>
              </div>
              <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
                Inventory units & revenue by collection
              </p>
            </div>

            {/* Category Metric Toggle */}
            <div className="flex items-center p-1 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] self-start sm:self-auto">
              <button
                onClick={() => setCategoryMetric('count')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  categoryMetric === 'count'
                    ? 'bg-[#084C42] text-[#FAF6EC] shadow-sm'
                    : 'text-[#78716C] dark:text-[#9CA3AF]'
                }`}
              >
                Units
              </button>
              <button
                onClick={() => setCategoryMetric('revenue')}
                className={`px-3 py-1 rounded-lg text-xs font-bold transition-all ${
                  categoryMetric === 'revenue'
                    ? 'bg-[#084C42] text-[#FAF6EC] shadow-sm'
                    : 'text-[#78716C] dark:text-[#9CA3AF]'
                }`}
              >
                Revenue
              </button>
            </div>
          </div>

          {/* Donut Chart Container */}
          <div className="w-full flex items-center justify-center min-h-[280px]">
            {cholis.length === 0 ? (
              <div className="text-center py-12 text-xs text-[#78716C] dark:text-[#9CA3AF] space-y-2">
                <Layers className="w-8 h-8 mx-auto text-[#DFBD76]/60" />
                <p className="font-bold text-[#1C1917] dark:text-[#FAF6EC]">No cholis in inventory yet</p>
                <p className="text-[11px] max-w-xs mx-auto">Catalog cholis to see live distribution across Bridal, Sangeet, Navratri, etc.</p>
              </div>
            ) : categoryMetric === 'revenue' && categoryStats.totalCategoryRevenue === 0 ? (
              <div className="text-center py-12 text-xs text-[#78716C] dark:text-[#9CA3AF] space-y-2">
                <Info className="w-8 h-8 mx-auto text-[#DFBD76]" />
                <p className="font-bold text-[#1C1917] dark:text-[#FAF6EC]">No rental revenue collected yet</p>
                <p className="text-[11px] max-w-xs mx-auto">As bookings are marked CLEARED or PARTIAL, category revenue will appear here. Switch to &ldquo;Units&rdquo; to view current inventory volume.</p>
              </div>
            ) : (
              <PieChart
                series={[
                  {
                    data: categoryMetric === 'revenue' ? categoryStats.pieByRevenue : categoryStats.pieByCount,
                    innerRadius: 55,
                    outerRadius: 95,
                    paddingAngle: 3,
                    cornerRadius: 6,
                    highlightScope: { fade: 'global', highlight: 'item' },
                    valueFormatter: (item: { value: number }) => {
                      return categoryMetric === 'revenue' 
                        ? `₹${item.value.toLocaleString('en-IN')}` 
                        : `${item.value} cholis`;
                    },
                  },
                ]}
                height={280}
                margin={{ top: 10, bottom: 10, left: 10, right: 130 }}
                slotProps={{
                  legend: {
                    direction: 'vertical',
                    position: { vertical: 'middle', horizontal: 'end' },
                    sx: {
                      '& .MuiChartsLegend-series text': {
                        fontSize: '0.75rem',
                        fill: isDark ? '#FAF6EC !important' : '#1C1917 !important',
                        fontWeight: 600,
                      },
                    },
                  },
                }}
              />
            )}
          </div>

          {/* Category Chips Bar */}
          <div className="grid grid-cols-3 gap-2 pt-1 border-t border-[#EADFC9]/40 dark:border-[#1A3E38]/60 text-center">
            {['Bridal', 'Sangeet', 'Navratri'].map((cat) => (
              <div key={cat} className="p-2 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/50 dark:border-[#1A3E38]">
                <span className="text-[10px] text-[#78716C] dark:text-[#9CA3AF] block">{cat}</span>
                <span className="font-bold text-xs text-[#084C42] dark:text-[#DFBD76]">
                  {cholis.filter(c => c.category === cat).length} Designs
                </span>
              </div>
            ))}
          </div>
        </div>

      </div>

      {/* Row 3B: Month-Wise All Orders & Choli Code (SKU) Count Breakdown */}
      <div className="bg-white dark:bg-[#072622] p-5 sm:p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EADFC9]/60 dark:border-[#1A3E38] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#DFBD76]" />
              <h3 className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                Month-Wise All Orders &amp; Code Count Report
              </h3>
            </div>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
              Inspect every order placed in a particular month along with how many times each Choli code (SKU) was booked
            </p>
          </div>

          {monthlyBreakdown.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
              {monthlyBreakdown.map((m) => {
                const isActive = activeMonthReport?.monthKey === m.monthKey;
                return (
                  <button
                    key={m.monthKey}
                    type="button"
                    onClick={() => {
                      setSelectedMonthKey(m.monthKey);
                      setSelectedCodeSku('ALL');
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#084C42] text-[#FAF6EC] border-[#DFBD76]/60 shadow-sm'
                        : 'bg-[#FAF8F5] dark:bg-[#041A17] text-[#1C1917] dark:text-[#FAF6EC] border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76]'
                    }`}
                  >
                    {m.shortLabel} ({m.activeOrdersCount})
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {activeMonthReport ? (
          <div className="space-y-5">
            {/* Month Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/70 dark:border-[#1A3E38]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C] dark:text-[#9CA3AF] block">
                  Selected Month
                </span>
                <p className="font-serif text-base sm:text-lg font-bold text-[#084C42] dark:text-[#DFBD76] mt-0.5">
                  {activeMonthReport.label}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/70 dark:border-[#1A3E38]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C] dark:text-[#9CA3AF] block">
                  Total Active Orders
                </span>
                <p className="font-serif text-base sm:text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC] mt-0.5">
                  {activeMonthReport.activeOrdersCount} Orders
                  {activeMonthReport.cancelledCount > 0 && (
                    <span className="text-[11px] font-normal text-red-500 ml-1">
                      (+{activeMonthReport.cancelledCount} cancelled)
                    </span>
                  )}
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/70 dark:border-[#1A3E38]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C] dark:text-[#9CA3AF] block">
                  Unique Codes Booked
                </span>
                <p className="font-serif text-base sm:text-lg font-bold text-[#084C42] dark:text-[#DFBD76] mt-0.5">
                  {activeMonthReport.uniqueCodesCount} Choli Codes
                </p>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/70 dark:border-[#1A3E38]">
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#78716C] dark:text-[#9CA3AF] block">
                  Month Rent Collected
                </span>
                <p className="font-serif text-base sm:text-lg font-bold text-[#15803D] dark:text-[#22C55E] mt-0.5">
                  ₹{activeMonthReport.totalRentRevenue.toLocaleString('en-IN')}
                </p>
              </div>
            </div>

            {/* Split View: Per-Code Count (Left) + All Orders in Month (Right) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left 5 cols: Code Count Table */}
              <div className="lg:col-span-5 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5]/60 dark:bg-[#041A17]/60 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#084C42] dark:text-[#DFBD76] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" />
                    <span>Code-Wise Count ({activeMonthReport.uniqueCodesCount} Codes)</span>
                  </h4>
                  {selectedCodeSku !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => setSelectedCodeSku('ALL')}
                      className="text-[10px] font-bold text-amber-700 dark:text-amber-400 flex items-center gap-0.5 hover:underline"
                    >
                      <span>Show All</span>
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                {activeMonthReport.codeCounts.length > 0 ? (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
                    {activeMonthReport.codeCounts.map((code) => {
                      const isSelected = selectedCodeSku.toUpperCase() === code.sku.toUpperCase();
                      return (
                        <button
                          key={code.sku}
                          type="button"
                          onClick={() => setSelectedCodeSku(isSelected ? 'ALL' : code.sku)}
                          className={`w-full text-left p-2.5 rounded-xl border transition-all flex items-center justify-between gap-3 cursor-pointer ${
                            isSelected
                              ? 'bg-[#084C42] text-[#FAF6EC] border-[#DFBD76] shadow-sm'
                              : 'bg-white dark:bg-[#072622] border-[#EADFC9]/80 dark:border-[#1A3E38] hover:border-[#DFBD76]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={code.choliImage || '/logo-cropped.png'}
                              alt={code.choliName}
                              className="w-9 h-10 rounded-lg object-cover border border-[#EADFC9]/50 flex-shrink-0"
                            />
                            <div className="min-w-0">
                              <span className={`font-mono font-extrabold text-xs block ${
                                isSelected ? 'text-[#DFBD76]' : 'text-[#084C42] dark:text-[#DFBD76]'
                              }`}>
                                {code.sku}
                              </span>
                              <span className={`text-[11px] truncate block ${
                                isSelected ? 'text-[#E0E7E5]' : 'text-[#78716C] dark:text-[#9CA3AF]'
                              }`}>
                                {code.choliName}
                              </span>
                            </div>
                          </div>

                          <div className="text-right flex-shrink-0">
                            <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-extrabold ${
                              isSelected
                                ? 'bg-[#DFBD76] text-[#041A17]'
                                : 'bg-[#084C42]/10 text-[#084C42] dark:bg-[#DFBD76]/20 dark:text-[#DFBD76]'
                            }`}>
                              {code.count} {code.count === 1 ? 'Order' : 'Orders'}
                            </span>
                            <span className={`block text-[10px] font-bold mt-0.5 ${
                              isSelected ? 'text-emerald-300' : 'text-emerald-700 dark:text-emerald-400'
                            }`}>
                              ₹{code.rentRevenue.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] py-6 text-center">
                    No active codes booked in this month.
                  </p>
                )}
              </div>

              {/* Right 7 cols: All Orders in Selected Month */}
              <div className="lg:col-span-7 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5]/60 dark:bg-[#041A17]/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#084C42] dark:text-[#DFBD76] flex items-center gap-1.5">
                    <ClipboardList className="w-3.5 h-3.5" />
                    <span>
                      All Orders in {activeMonthReport.shortLabel}
                      {selectedCodeSku !== 'ALL' ? ` • Code ${selectedCodeSku}` : ''} ({activeMonthFilteredOrders.length})
                    </span>
                  </h4>
                </div>

                {activeMonthFilteredOrders.length > 0 ? (
                  <div className="space-y-2 max-h-80 overflow-y-auto pr-1 custom-scrollbar">
                    {activeMonthFilteredOrders.map((b) => (
                      <div
                        key={b._id}
                        className="p-3 rounded-xl bg-white dark:bg-[#072622] border border-[#EADFC9]/80 dark:border-[#1A3E38] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono font-bold text-[11px] px-2 py-0.5 rounded-md bg-[#084C42] text-[#FAF6EC]">
                              {b.choliSku}
                            </span>
                            <span className="font-bold text-[#1C1917] dark:text-[#FAF6EC] truncate">
                              {b.customer.name}
                            </span>
                            <span className="text-[10px] font-mono text-[#78716C] dark:text-[#9CA3AF]">
                              ({b.bookingNumber})
                            </span>
                          </div>
                          <div className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] truncate">
                            {b.choliName} • {b.pickupDate} to {b.returnExpectedDate}
                          </div>
                        </div>

                        <div className="flex items-center sm:flex-col sm:items-end justify-between gap-1 flex-shrink-0">
                          <span className="font-serif font-bold text-sm text-[#084C42] dark:text-[#DFBD76]">
                            ₹{(b.rentAmount ?? 0).toLocaleString('en-IN')}
                          </span>
                          <div className="flex items-center gap-1.5">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              b.paymentStatus === 'CLEARED'
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                : b.paymentStatus === 'PARTIAL'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                : 'bg-rose-100 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                            }`}>
                              {b.paymentStatus === 'CLEARED' ? 'Paid' : b.paymentStatus}
                            </span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              b.status === 'CANCELLED'
                                ? 'bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300'
                                : 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300'
                            }`}>
                              {b.status}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] py-6 text-center">
                    No orders found for this filter.
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-12 text-center text-xs text-[#78716C] dark:text-[#9CA3AF] space-y-1">
            <Info className="w-6 h-6 mx-auto text-[#DFBD76]" />
            <p>No booking orders recorded yet to build month-wise code statistics.</p>
          </div>
        )}
      </div>

      {/* Row 4: Top Outfits Capital Recovery vs Revenue Chart (Full Width) */}
      <div className="bg-white dark:bg-[#072622] p-5 sm:p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#EADFC9]/60 dark:border-[#1A3E38] pb-4">
          <div>
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#DFBD76]" />
              <h3 className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                Choli Capital Recovery vs Earnings (Break-Even Progress)
              </h3>
            </div>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
              Direct comparison of wholesale purchase cost against total rental revenue earned per outfit
            </p>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#15803D] dark:text-[#22C55E]">
            <CheckCircle2 className="w-4 h-4" />
            <span>{breakEvenOutfitsCount} of {cholis.length} Outfits Fully Recovered</span>
          </span>
        </div>

        {/* Grouped Bar Chart */}
        <div className="w-full overflow-x-auto">
          {outfitRecoveryData.length > 0 ? (
            <BarChart
              xAxis={[{
                scaleType: 'band',
                data: outfitRecoveryData.map((d) => d.sku),
                tickLabelStyle: {
                  fill: isDark ? '#FAF6EC' : '#1C1917',
                  fontSize: 11,
                  fontWeight: 700,
                },
              }]}
              yAxis={[{
                tickLabelStyle: {
                  fill: isDark ? '#9BB5AF' : '#78716C',
                  fontSize: 11,
                },
                valueFormatter: (v: number | null) => v ? `₹${(v / 1000).toFixed(0)}k` : '₹0',
              }]}
              series={[
                {
                  data: outfitRecoveryData.map((d) => d.invested),
                  label: 'Purchase Cost (Invested)',
                  color: isDark ? '#14463E' : '#94A3B8',
                  valueFormatter: (v: number | null) => v ? `₹${v.toLocaleString('en-IN')}` : '₹0',
                },
                {
                  data: outfitRecoveryData.map((d) => d.recovered),
                  label: 'Rental Revenue Recovered',
                  color: '#DFBD76',
                  valueFormatter: (v: number | null) => v ? `₹${v.toLocaleString('en-IN')}` : '₹0',
                },
              ]}
              height={300}
              margin={{ top: 20, bottom: 35, left: 65, right: 20 }}
              borderRadius={8}
              grid={{ horizontal: true }}
              sx={chartThemeSx}
            />
          ) : (
            <div className="py-16 text-center text-xs text-[#78716C] dark:text-[#9CA3AF] space-y-2">
              <Layers className="w-8 h-8 mx-auto text-[#DFBD76]/60" />
              <p className="font-bold text-[#1C1917] dark:text-[#FAF6EC]">No cholis cataloged yet</p>
              <p className="text-[11px] max-w-sm mx-auto">Add cholis in the Inventory module to track individual capital recovery, wholesale costing, and rental break-even.</p>
            </div>
          )}
        </div>
      </div>

      {/* Row 5: Payment Modes & Order Status Health (NEW) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Payment Modes Collected */}
        <div className="bg-white dark:bg-[#072622] p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <QrCode className="w-5 h-5 text-[#DFBD76]" />
              <h3 className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                Payment Modes Breakdown
              </h3>
            </div>
            <span className="text-[11px] text-[#78716C] dark:text-[#9CA3AF]">
              Customer payment distribution
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {/* UPI */}
            <div className="p-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <div className="flex items-center gap-1 text-xs font-bold text-[#084C42] dark:text-[#DFBD76]">
                <QrCode className="w-3.5 h-3.5" />
                <span>UPI / GPay</span>
              </div>
              <p className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                ₹{(paymentModeBreakdown.UPI?.total || 0).toLocaleString('en-IN')}
              </p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                {paymentModeBreakdown.UPI?.count || 0} transactions
              </p>
            </div>

            {/* CASH */}
            <div className="p-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <div className="flex items-center gap-1 text-xs font-bold text-[#15803D] dark:text-[#22C55E]">
                <Banknote className="w-3.5 h-3.5" />
                <span>Cash</span>
              </div>
              <p className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                ₹{(paymentModeBreakdown.CASH?.total || 0).toLocaleString('en-IN')}
              </p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                {paymentModeBreakdown.CASH?.count || 0} transactions
              </p>
            </div>
          </div>
        </div>

        {/* Order Lifecycle Statuses */}
        <div className="bg-white dark:bg-[#072622] p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-5 h-5 text-[#084C42] dark:text-[#DFBD76]" />
              <h3 className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                Order Lifecycle Distribution
              </h3>
            </div>
            <span className="text-[11px] text-[#78716C] dark:text-[#9CA3AF]">
              All bookings status
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            <div className="p-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <span className="text-[10px] uppercase font-bold text-[#DFBD76] block">Confirmed</span>
              <p className="font-serif text-xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">{pendingReservations}</p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">Awaiting pickup</p>
            </div>
            <div className="p-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <span className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400 block">Picked Up</span>
              <p className="font-serif text-xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">{activeRentals}</p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">With customers</p>
            </div>
            <div className="p-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <span className="text-[10px] uppercase font-bold text-[#15803D] dark:text-[#22C55E] block">Returned</span>
              <p className="font-serif text-xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">{returnedRentals}</p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">Completed</p>
            </div>
            <div className="p-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <span className="text-[10px] uppercase font-bold text-red-500 block">Cancelled</span>
              <p className="font-serif text-xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">{cancelledRentals}</p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">Voided orders</p>
            </div>
          </div>
        </div>

      </div>

      {/* Row 6: Inventory Asset Health & Top Outfits Split Screen */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Boutique Asset Health & Recovery Breakdown */}
        <div className="bg-white dark:bg-[#072622] p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <PackageCheck className="w-5 h-5 text-[#084C42] dark:text-[#DFBD76]" />
            <h3 className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
              Boutique Inventory & Asset Health
            </h3>
          </div>
          <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
            Overview of total choli capital status, breakeven milestones, and customer security holdings.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {/* 100% Breakeven Achieved */}
            <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-[#15803D] dark:text-[#22C55E] font-semibold">
                <CheckCircle2 className="w-4 h-4" />
                <span>100% Recovered</span>
              </div>
              <p className="font-serif text-xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                {breakEvenOutfitsCount} Outfits
              </p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                Generating pure rental profit
              </p>
            </div>

            {/* In Recovery Cycle */}
            <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-[#DFBD76] font-semibold">
                <Clock className="w-4 h-4" />
                <span>In Cost Recovery</span>
              </div>
              <p className="font-serif text-xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                {inRecoveryOutfitsCount} Outfits
              </p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                Working toward break-even
              </p>
            </div>

            {/* Ready on Rack & Maintenance Breakdown */}
            <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-[#084C42] dark:text-[#DFBD76] font-semibold">
                <Sparkles className="w-4 h-4" />
                <span>Ready on Rack</span>
              </div>
              <p className="font-serif text-xl font-bold text-[#084C42] dark:text-[#DFBD76]">
                {availableOutfitsCount} / {cholis.length}
              </p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                {maintenanceOutfitsCount > 0
                  ? `${maintenanceOutfitsCount} in dry clean / alteration`
                  : 'All outfits ready for booking'}
              </p>
            </div>

            {/* Security Deposits in Escrow */}
            <div className="p-3.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38] space-y-1">
              <div className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 font-semibold">
                <ShieldCheck className="w-4 h-4" />
                <span>Deposits Held</span>
              </div>
              <p className="font-serif text-xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
                ₹{(activeSecurityDeposits ?? 0).toLocaleString('en-IN')}
              </p>
              <p className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">
                Held in escrow from customers
              </p>
            </div>
          </div>
        </div>

        {/* Top Earning Outfits */}
        <div className="bg-white dark:bg-[#072622] p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-4">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#DFBD76]" />
            <h3 className="font-serif text-lg font-bold text-[#1C1917] dark:text-[#FAF6EC]">
              Top Earning Outfits
            </h3>
          </div>
          <p className="text-xs text-[#78716C] dark:text-[#9CA3AF]">
            Outfits that generated the highest rental revenue towards capital recovery.
          </p>

          <div className="space-y-3 pt-2">
            {topCholis.length > 0 ? (
              topCholis.map((c, idx) => (
                <div
                  key={c._id}
                  className="flex items-center gap-3 p-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/60 dark:border-[#1A3E38]"
                >
                  <span className="w-7 h-7 rounded-full bg-[#DFBD76]/20 border border-[#DFBD76] text-[#084C42] dark:text-[#DFBD76] flex items-center justify-center text-xs font-bold font-serif flex-shrink-0">
                    #{idx + 1}
                  </span>
                  <img
                    src={c.images[0] || '/logo.jpg'}
                    alt={c.name}
                    className="w-10 h-12 rounded-xl object-cover flex-shrink-0 border border-[#EADFC9] dark:border-[#1A3E38]"
                  />
                  <div className="flex-1 min-w-0 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#084C42]/10 dark:bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76]">
                        {c.sku}
                      </span>
                      <p className="font-bold text-[#1C1917] dark:text-[#FAF6EC] truncate">
                        {c.name}
                      </p>
                    </div>
                    <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
                      Rent Collected: <strong className="text-[#15803D] dark:text-[#22C55E]">₹{(c.liveEarned ?? 0).toLocaleString('en-IN')}</strong>
                      {c.livePending > 0 && (
                        <span className="text-amber-600 dark:text-amber-400 font-semibold ml-2">
                          • Pending: ₹{c.livePending.toLocaleString('en-IN')}
                        </span>
                      )}
                    </p>
                    <p className="text-[10px] text-[#084C42] dark:text-[#DFBD76] font-medium">
                      {Number(c.totalCosting || 0) > 0 && c.liveEarned >= Number(c.totalCosting || 0) ? '★ 100% Breakeven Passed' : 'In Cost Recovery'}
                    </p>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-8 text-center text-xs text-[#78716C] dark:text-[#9CA3AF] space-y-1">
                <Award className="w-6 h-6 mx-auto text-[#DFBD76]/60" />
                <p>No outfits cataloged yet in your atelier.</p>
              </div>
            )}
          </div>
        </div>

      </div>

    </div>
  );
}
