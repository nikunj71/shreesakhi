'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { 
  setSelectedCategory, 
  setSearchQuery, 
  deleteCholi,
  deleteCholiApi 
} from '@/store/choliSlice';
import { openBookingModal } from '@/store/bookingSlice';
import { openAuthModal } from '@/store/authSlice';
import { BreakEvenTracker } from '@/components/choli/BreakEvenTracker';
import { OutfitPhotoCarousel } from '@/components/showroom/OutfitPhotoCarousel';
import { LightboxModal } from '@/components/showroom/LightboxModal';
import { DateCheckModal } from '@/components/showroom/DateCheckModal';
import { CholiQrModal } from '@/components/choli/CholiQrModal';
import { ConfirmationModal } from '@/components/common/ConfirmationModal';
import { UpdateStatusModal } from '@/components/choli/UpdateStatusModal';
import { CholiGridSkeleton } from '@/components/common/BoutiqueLoader';
import { shareCholiLink } from '@/lib/share';
import { CholiCategory, Choli } from '@/types';
import { 
  Search, 
  Calendar as CalendarIcon, 
  Sparkles, 
  Ruler, 
  Trash2, 
  Tag, 
  Share2, 
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Layers,
  QrCode,
  Images,
  Shirt,
  Scissors,
  Waves,
  Archive,
  ShoppingBag,
  PlusCircle
} from 'lucide-react';
import { DatePicker } from '@mui/x-date-pickers/DatePicker';
import dayjs, { Dayjs } from 'dayjs';
import InstagramIcon from '@mui/icons-material/Instagram';
import { APP_CONFIG } from '@/constants';
import { toast } from 'sonner';
import { openInstagram } from '@/lib/instagram';

interface ShowroomGalleryProps {
  onCheckCalendar: (choliId: string) => void;
  onSwitchToTable?: () => void;
  onOpenAddModal?: () => void;
}

const CATEGORIES: (CholiCategory | 'All')[] = [
  'All',
  'Bridal',
  'Sangeet',
  'Navratri',
  'Reception',
  'Partywear',
  'Sider',
  'Saree'
];

export function ShowroomGallery({ onCheckCalendar, onSwitchToTable, onOpenAddModal }: ShowroomGalleryProps) {
  const dispatch = useAppDispatch();
  const { items, loading, searchQuery, selectedCategory } = useAppSelector(
    (state) => state.cholis
  );
  const bookings = useAppSelector((state) => state.bookings.items);
  const { currentUser } = useAppSelector((state) => state.auth);

  const [activeLightbox, setActiveLightbox] = useState<{
    images: string[];
    title: string;
    sku: string;
    initialIndex: number;
  } | null>(null);
  const [selectedCholiForDateCheck, setSelectedCholiForDateCheck] = useState<Choli | null>(null);
  const [selectedCholiForQr, setSelectedCholiForQr] = useState<Choli | null>(null);
  const [choliToDelete, setCholiToDelete] = useState<Choli | null>(null);
  const [selectedCholiForStatus, setSelectedCholiForStatus] = useState<Choli | null>(null);

  const isAdmin = currentUser?.role === 'ADMIN';
  const isStaffOrAdmin = currentUser?.role === 'STAFF' || currentUser?.role === 'ADMIN';

  // Date availability filter state
  const [filterEventDate, setFilterEventDate] = useState<string>('');
  const [onlyAvailableOnDate, setOnlyAvailableOnDate] = useState<boolean>(false);

  // Responsive Pagination & Infinite Scroll: 4 items for Mobile (<768px), 12 items on Laptop
  const [currentPage, setCurrentPage] = useState(1);
  const [isMobileScreen, setIsMobileScreen] = useState(false);
  const [visibleCount, setVisibleCount] = useState(4);
  const loadMoreRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleResize = () => {
      setIsMobileScreen(window.innerWidth < 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Sync visibleCount on screen change or filter change: 4 items on mobile, 12 items on laptop
  useEffect(() => {
    setVisibleCount(isMobileScreen ? 4 : 12);
  }, [isMobileScreen, searchQuery, selectedCategory, filterEventDate]);

  // Helper to check if a choli is available on a specific date
  const isCholiAvailableOnDate = (choliId: string, date: string) => {
    const choli = items.find((c) => c._id === choliId);
    if (choli?.status === 'AT_DRY_CLEANER' || choli?.status === 'IN_ALTERATION' || choli?.status === 'RETIRED') return false;
    if (!date) return true;
    const overlap = bookings.find((b) => {
      if (b.status === 'CANCELLED' || b.choliId !== choliId) return false;
      return date >= b.pickupDate && date <= b.returnExpectedDate;
    });
    return !overlap;
  };

  // Filter items (No choli status filter)
  const filteredItems = items.filter((choli) => {
    const matchesSearch =
      choli.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      choli.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
      choli.color.toLowerCase().includes(searchQuery.toLowerCase()) ||
      choli.fabric.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory =
      selectedCategory === 'All' || choli.category === selectedCategory;

    // Date availability filter
    const matchesDate = !filterEventDate || !onlyAvailableOnDate || isCholiAvailableOnDate(choli._id, filterEventDate);

    return matchesSearch && matchesCategory && matchesDate;
  });

  // Infinite Scroll IntersectionObserver for non-logged-in visitors
  useEffect(() => {
    if (currentUser) return; // Only infinite scroll for guests

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          const step = isMobileScreen ? 4 : 12;
          setVisibleCount((prev) => Math.min(prev + step, filteredItems.length));
        }
      },
      { threshold: 0.1, rootMargin: '200px' }
    );

    const el = loadMoreRef.current;
    if (el) observer.observe(el);

    return () => {
      if (el) observer.unobserve(el);
    };
  }, [currentUser, filteredItems.length, isMobileScreen]);

  // Reset to page 1 whenever filters change
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedCategory, filterEventDate]);

  // 4 items on mobile (<768px), 12 items on laptop
  const itemsPerPage = isMobileScreen ? 4 : 12;
  const totalPages = Math.ceil(filteredItems.length / itemsPerPage) || 1;
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedItems = filteredItems.slice(
    (safeCurrentPage - 1) * itemsPerPage,
    safeCurrentPage * itemsPerPage
  );

  // For logged-in staff/admin: use paginated items with numbered navigation
  // For guest visitors: use infinite scroll (visibleCount items)
  const displayedItems = currentUser
    ? paginatedItems
    : filteredItems.slice(0, visibleCount);

  const handleCopyLink = (choli: Choli) => {
    navigator.clipboard?.writeText(
      `Explore "${choli.name}" (${choli.sku}) available for rent at ShreeSakhi Boutique! Rental Rate: ₹${choli.rentalPricePerEvent}/event.`
    );
    toast.success('Outfit details copied for WhatsApp sharing!');
  };

  const handleDelete = (choli: Choli) => {
    if (currentUser?.role !== 'ADMIN') {
      toast.error('Only Admin has permission to delete outfits.');
      return;
    }
    setCholiToDelete(choli);
  };

  const handleBookOutfit = (choliId: string) => {
    const choli = items.find((c) => c._id === choliId);
    if (choli?.status === 'AT_DRY_CLEANER') {
      toast.error(`"${choli.name}" (${choli.sku}) is currently at the dry cleaner and cannot be booked.`);
      return;
    }
    if (choli?.status === 'IN_ALTERATION') {
      toast.error(`"${choli.name}" (${choli.sku}) is currently under alteration and cannot be booked.`);
      return;
    }
    if (choli?.status === 'RETIRED') {
      toast.error(`"${choli.name}" (${choli.sku}) is archived and cannot be booked.`);
      return;
    }
    if (!currentUser) {
      toast.warning('Staff or Owner sign-in required', {
        description: 'Please sign in with your Staff or Owner account to record customer bookings.'
      });
      dispatch(openAuthModal());
      return;
    }
    dispatch(openBookingModal(choliId));
  };

  return (
    <div className="space-y-3 sm:space-y-4 lg:space-y-2.5">
      {/* Filter & Search Bar with Real-Time Date Availability Checker */}
      <div className="bg-white/80 dark:bg-[#072622]/90 backdrop-blur-xl p-3 sm:p-4 lg:p-2.5 rounded-2xl sm:rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-2.5 sm:space-y-3 lg:space-y-2">
        
        {/* Top Search & Event Date Checker Row */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2 sm:gap-3 items-center">
          
          {/* Search Input (Full width for Guests, 6 Cols for Logged-in Staff) */}
          <div className={`relative ${currentUser ? 'md:col-span-6' : 'md:col-span-12'}`}>
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#78716C] dark:text-[#9BB5AF]" />
            <input
              type="text"
              placeholder="Search cholis by name, SKU, color..."
              value={searchQuery}
              onChange={(e) => dispatch(setSearchQuery(e.target.value))}
              className="w-full pl-10 pr-4 py-2 sm:py-2.5 lg:py-1.5 rounded-xl sm:rounded-2xl text-xs sm:text-sm bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] focus:outline-none focus:border-[#DFBD76] transition-all text-[#1C1917] dark:text-[#FAF6EC] placeholder-[#78716C] dark:placeholder-[#9BB5AF]"
            />
          </div>

          {/* Real-Time Event Date Availability Checker (Strictly logged-in users only) */}
          {currentUser && (
            <div className="md:col-span-6 flex items-center gap-2 p-1.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#DFBD76]/50 shadow-inner">
              <CalendarIcon className="w-4 h-4 text-[#DFBD76] ml-2 flex-shrink-0" />
              <DatePicker
                value={filterEventDate ? dayjs(filterEventDate) : null}
                onChange={(newValue: Dayjs | null) => {
                  const val = newValue && newValue.isValid() ? newValue.format('YYYY-MM-DD') : '';
                  setFilterEventDate(val);
                  if (val) {
                    toast.info(`Checking choli availability for ${val}`);
                  }
                }}
                slotProps={{
                  textField: {
                    size: 'small',
                    variant: 'standard',
                    slotProps: {
                      input: { disableUnderline: true },
                      htmlInput: { placeholder: 'Select Event Date to Check Availability' },
                    },
                    sx: {
                      flex: 1,
                      '& .MuiInputBase-input': {
                        fontSize: '0.8125rem',
                        py: 0.5,
                        fontWeight: 600,
                        color: 'inherit',
                      },
                    },
                  },
                  popper: {
                    sx: { zIndex: 9999 },
                  },
                }}
              />
              {filterEventDate && (
                <button
                  onClick={() => {
                    setFilterEventDate('');
                    setOnlyAvailableOnDate(false);
                  }}
                  className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-[#0A2E28] text-[#78716C] dark:text-[#9BB5AF]"
                  title="Clear date filter"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Date Filter Active Toggle Banner (Strictly logged-in users only) */}
        {currentUser && filterEventDate && (
          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-2xl bg-[#DFBD76]/15 dark:bg-[#0A2E28] border border-[#DFBD76]/40 text-xs">
            <span className="text-[#1C1917] dark:text-[#FAF6EC]">
              Checking availability for event date: <strong className="text-[#084C42] dark:text-[#DFBD76]">{new Date(filterEventDate).toDateString()}</strong>
            </span>
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={onlyAvailableOnDate}
                onChange={(e) => setOnlyAvailableOnDate(e.target.checked)}
                className="w-4 h-4 rounded text-[#084C42] focus:ring-[#DFBD76] cursor-pointer"
              />
              <span className="font-bold text-[#084C42] dark:text-[#DFBD76]">
                Show Only Available Cholis
              </span>
            </label>
          </div>
        )}

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-0.5 no-scrollbar">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => dispatch(setSelectedCategory(cat))}
              className={`px-3 sm:px-4 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-bold whitespace-nowrap transition-all ${
                selectedCategory === cat
                  ? 'bg-[#084C42] text-[#FAF6EC] shadow-md shadow-[#084C42]/25 border border-[#DFBD76]'
                  : 'bg-[#FAF8F5] dark:bg-[#041A17] text-[#78716C] dark:text-[#9BB5AF] border border-[#EADFC9]/70 dark:border-[#1A3E38] hover:border-[#DFBD76]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

      </div>

      {/* Total Choli Count Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] sm:text-xs text-[#78716C] dark:text-[#9CA3AF]">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <span suppressHydrationWarning className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#084C42]/10 dark:bg-[#DFBD76]/15 text-[#084C42] dark:text-[#DFBD76] font-bold">
            <Layers className="w-3 h-3" />
            Total: {items.length} Cholis
          </span>
          <span suppressHydrationWarning className="hidden sm:inline">
            • Showing <strong suppressHydrationWarning className="text-[#1C1917] dark:text-[#F5F5F7]">{filteredItems.length}</strong> outfits in vault
          </span>
        </div>
      </div>

      {/* Grid of Cholis with Multi-Photo Carousels & Instant Date Status */}
      {loading && items.length === 0 ? (
        <CholiGridSkeleton />
      ) : filteredItems.length === 0 ? (
        <div className="text-center py-16 bg-white dark:bg-[#072622] rounded-3xl border border-dashed border-[#DFBD76]/50 dark:border-[#1A3E38] p-8 space-y-4 max-w-lg mx-auto shadow-sm">
          <div className="w-14 h-14 rounded-2xl bg-[#084C42]/10 dark:bg-[#DFBD76]/15 flex items-center justify-center mx-auto text-[#084C42] dark:text-[#DFBD76]">
            <CalendarIcon className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h3 className="font-serif text-xl font-bold text-[#1C1917] dark:text-[#FAF6EC]">
              {filterEventDate && onlyAvailableOnDate 
                ? `No outfits available on ${new Date(filterEventDate).toDateString()}`
                : items.length === 0
                ? (isAdmin ? 'Your Choli Vault is Ready to Catalog' : 'No Data Found')
                : 'No Data Found'}
            </h3>
            <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
              {filterEventDate && onlyAvailableOnDate
                ? 'Try selecting a different event date or clearing the date filter.'
                : items.length === 0
                ? (isAdmin
                    ? 'Start building your royal showroom lookbook by cataloging your first designer choli.'
                    : 'No cholis are currently available in the collection. Please check back later.')
                : 'No cholis found matching your search. Try adjusting your search query, selecting "All" categories, or resetting the date filter.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {items.length === 0 && isAdmin && onOpenAddModal && (
              <button
                type="button"
                onClick={onOpenAddModal}
                className="py-2.5 px-5 rounded-2xl bg-gradient-to-r from-[#084C42] to-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/50 text-xs font-bold shadow-md hover:opacity-95 flex items-center gap-2 transition-all active:scale-95"
              >
                <PlusCircle className="w-4 h-4 text-[#DFBD76]" />
                <span>Catalog First Choli</span>
              </button>
            )}

            {items.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  dispatch(setSearchQuery(''));
                  dispatch(setSelectedCategory('All'));
                  setFilterEventDate('');
                  setOnlyAvailableOnDate(false);
                }}
                className="text-xs text-[#084C42] dark:text-[#DFBD76] font-bold underline hover:opacity-80"
              >
                Reset all filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-2.5 lg:gap-3">
          {displayedItems.map((choli) => {
            const hasDateSelected = !!filterEventDate;
            const isAvailableForSelectedDate = isCholiAvailableOnDate(choli._id, filterEventDate);

            return (
              <div
                key={choli._id}
                className="group flex flex-col bg-white dark:bg-[#072622] rounded-2xl sm:rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] overflow-hidden shadow-md hover:shadow-2xl hover:border-[#DFBD76]/50 transition-all duration-300 hover:-translate-y-1"
              >
                {/* Multi-Angle Photo Carousel */}
                <div className="relative">
                  <OutfitPhotoCarousel
                    images={choli.images}
                    title={choli.name}
                    sku={choli.sku}
                    aspectRatio="aspect-[4/5] lg:aspect-auto lg:h-[216px] xl:h-[246px]"
                    onOpenLightbox={(_img, idx) => {
                      setActiveLightbox({
                        images: choli.images,
                        title: choli.name,
                        sku: choli.sku,
                        initialIndex: idx ?? 0,
                      });
                    }}
                  />

                  {/* SKU & Category Floating Badges */}
                  <div className="absolute top-2 left-2 sm:top-3 sm:left-3 flex flex-wrap gap-1 sm:gap-1.5 z-10">
                    <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold tracking-wider bg-black/70 text-white backdrop-blur-md border border-white/10">
                      {choli.sku}
                    </span>
                    <span className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider bg-[#C5A059] text-stone-950 backdrop-blur-md shadow-sm">
                      {choli.category}
                    </span>
                    {choli.status === 'AT_DRY_CLEANER' ? (
                      <button
                        type="button"
                        onClick={() => isStaffOrAdmin && setSelectedCholiForStatus(choli)}
                        className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider bg-sky-600 text-white backdrop-blur-md shadow-sm flex items-center gap-1 ${isStaffOrAdmin ? 'cursor-pointer hover:bg-sky-700' : ''}`}
                        title={isStaffOrAdmin ? "Staff: Click to update status" : undefined}
                      >
                        <Waves className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        <span>Dry Cleaning</span>
                      </button>
                    ) : choli.status === 'IN_ALTERATION' ? (
                      <button
                        type="button"
                        onClick={() => isStaffOrAdmin && setSelectedCholiForStatus(choli)}
                        className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider bg-amber-600 text-white backdrop-blur-md shadow-sm flex items-center gap-1 ${isStaffOrAdmin ? 'cursor-pointer hover:bg-amber-700' : ''}`}
                        title={isStaffOrAdmin ? "Staff: Click to update status" : undefined}
                      >
                        <Scissors className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        <span>In Alteration</span>
                      </button>
                    ) : choli.status === 'RENTED' ? (
                      <button
                        type="button"
                        onClick={() => isStaffOrAdmin && setSelectedCholiForStatus(choli)}
                        className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider bg-[#084C42] text-[#FAF6EC] backdrop-blur-md shadow-sm flex items-center gap-1 ${isStaffOrAdmin ? 'cursor-pointer hover:bg-[#0D5C51]' : ''}`}
                        title={isStaffOrAdmin ? "Staff: Click to update status" : undefined}
                      >
                        <ShoppingBag className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#DFBD76]" />
                        <span>Rented</span>
                      </button>
                    ) : choli.status === 'RETIRED' ? (
                      <button
                        type="button"
                        onClick={() => isStaffOrAdmin && setSelectedCholiForStatus(choli)}
                        className={`px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold uppercase tracking-wider bg-stone-600 text-white backdrop-blur-md shadow-sm flex items-center gap-1 ${isStaffOrAdmin ? 'cursor-pointer hover:bg-stone-700' : ''}`}
                        title={isStaffOrAdmin ? "Staff: Click to update status" : undefined}
                      >
                        <Archive className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        <span>Archived</span>
                      </button>
                    ) : isStaffOrAdmin ? (
                      <button
                        type="button"
                        onClick={() => setSelectedCholiForStatus(choli)}
                        className="px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold tracking-wider bg-emerald-700/85 hover:bg-emerald-700 text-white backdrop-blur-md border border-emerald-400/40 shadow-sm flex items-center gap-1 cursor-pointer"
                        title="Staff: Click to update status (Cleaning, Alteration, etc.)"
                      >
                        <Sparkles className="w-2.5 h-2.5 text-[#DFBD76]" />
                        <span>Available</span>
                      </button>
                    ) : null}
                  </div>

                  {/* Date Availability Indicator Badge */}
                  {hasDateSelected && (
                    <div className="absolute top-2 right-2 sm:top-3 sm:right-3 z-10">
                      <span
                        className={`px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full text-[9px] sm:text-[10px] font-bold backdrop-blur-md shadow-md flex items-center gap-1 ${
                          isAvailableForSelectedDate
                            ? 'bg-emerald-600 text-white'
                            : 'bg-red-600 text-white animate-pulse'
                        }`}
                      >
                        {isAvailableForSelectedDate ? (
                          <>
                            <CheckCircle2 className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                            <span>Available</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                            <span>Booked</span>
                          </>
                        )}
                      </span>
                    </div>
                  )}
                </div>

                {/* Content Details (Comfortable & Balanced) */}
                <div className="p-2 sm:p-2.5 lg:p-2 flex-1 flex flex-col justify-between space-y-1.5 lg:space-y-1.5">
                  
                  <div className="space-y-0.5 lg:space-y-1">
                    <Link 
                      href={`/choli/${choli._id}`}
                      className="font-serif text-xs sm:text-sm lg:text-xs font-bold text-[#1C1917] dark:text-[#FAF6EC] line-clamp-1 hover:text-[#084C42] dark:hover:text-[#DFBD76] transition-colors block leading-snug"
                      title="View Full Details & All Photos"
                    >
                      {choli.name}
                    </Link>

                    {/* Metadata Specs & All Photos Link */}
                    <div className="flex flex-wrap items-center justify-between gap-x-1.5 gap-y-0.5 text-[9px] sm:text-[10px] lg:text-[9.5px] text-[#78716C] dark:text-[#9CA3AF]">
                      <div className="flex items-center gap-1">
                        <span className="flex items-center gap-0.5 font-medium truncate max-w-[65px]">
                          <Tag className="w-2.5 h-2.5 lg:w-2 lg:h-2 text-[#DFBD76] shrink-0" />
                          <span className="truncate">{choli.color}</span>
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-0.5 font-medium">
                          <Ruler className="w-2.5 h-2.5 lg:w-2 lg:h-2 text-[#DFBD76] shrink-0" />
                          {choli.blouseSize}
                        </span>
                      </div>

                      <Link
                        href={`/choli/${choli._id}`}
                        className="inline-flex items-center gap-0.5 text-[9px] lg:text-[8px] font-bold text-[#084C42] dark:text-[#DFBD76] hover:underline shrink-0"
                        title="View All Photos of this Choli"
                      >
                        <Images className="w-2.5 h-2.5 lg:w-2 lg:h-2" />
                        <span>{choli.images.length} 📷</span>
                      </Link>
                    </div>

                    <p className="text-[9px] text-[#78716C] dark:text-[#9CA3AF] line-clamp-1 leading-tight lg:hidden">
                      {choli.fabric} — {choli.description}
                    </p>
                  </div>

                  {/* Rental Pricing Box */}
                  <div className={`bg-[#FAF8F5] dark:bg-[#041A17] p-1 sm:p-1.5 lg:py-1 lg:px-1.5 rounded-lg sm:rounded-xl border border-[#EADFC9]/70 dark:border-[#1A3E38] flex items-center ${currentUser ? 'justify-between' : 'justify-center text-center'}`}>
                    <div className={currentUser ? '' : 'text-center'}>
                      <span className="text-[8px] lg:text-[7.5px] uppercase font-bold tracking-wider text-[#78716C] dark:text-[#9CA3AF] block leading-none mb-0.5">
                        Rent per Event
                      </span>
                      <div className={`flex items-baseline gap-1 ${currentUser ? '' : 'justify-center'}`}>
                        <span className="font-serif text-xs sm:text-sm lg:text-xs font-bold text-[#084C42] dark:text-[#DFBD76] leading-none">
                          ₹{(choli.rentalPricePerEvent ?? 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>

                    {/* Refundable Deposit (Strictly logged-in staff/admin only) */}
                    {currentUser && (
                      <div className="text-right">
                        <span className="text-[8px] lg:text-[7.5px] uppercase font-bold tracking-wider text-[#78716C] dark:text-[#9CA3AF] block leading-none">
                          Deposit
                        </span>
                        <span className="text-[9px] sm:text-[10px] lg:text-[9px] font-bold text-[#1C1917] dark:text-[#FAF6EC] leading-none">
                          ₹{(choli.securityDeposit ?? 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* STRICTLY ADMIN ONLY: Break-Even ROI Tracker */}
                  {currentUser?.role === 'ADMIN' && (
                    <div className="pt-0.5">
                      <BreakEvenTracker choli={choli} compact={true} />
                    </div>
                  )}

                  {/* Action Buttons with Check Date Modal Trigger */}
                  <div className="pt-1 flex items-center gap-1 sm:gap-1.5">
                    {currentUser ? (
                      <>
                        {choli.status === 'AT_DRY_CLEANER' ? (
                          <button
                            type="button"
                            onClick={() => isStaffOrAdmin && setSelectedCholiForStatus(choli)}
                            className={`flex-1 py-1.5 sm:py-2 px-2 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-bold bg-sky-100 text-sky-800 dark:bg-sky-950/40 dark:text-sky-300 border border-sky-300 dark:border-sky-800/50 flex items-center justify-center gap-1 ${
                              isStaffOrAdmin ? 'cursor-pointer hover:bg-sky-200 dark:hover:bg-sky-900/60' : 'cursor-not-allowed opacity-90'
                            }`}
                            title={isStaffOrAdmin ? "Click to update status" : "In dry cleaning"}
                          >
                            <Waves className="w-3 h-3" />
                            <span>Dry Cleaning</span>
                          </button>
                        ) : choli.status === 'IN_ALTERATION' ? (
                          <button
                            type="button"
                            onClick={() => isStaffOrAdmin && setSelectedCholiForStatus(choli)}
                            className={`flex-1 py-1.5 sm:py-2 px-2 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300 border border-amber-300 dark:border-amber-800/50 flex items-center justify-center gap-1 ${
                              isStaffOrAdmin ? 'cursor-pointer hover:bg-amber-200 dark:hover:bg-amber-900/60' : 'cursor-not-allowed opacity-90'
                            }`}
                            title={isStaffOrAdmin ? "Click to update status" : "In alteration"}
                          >
                            <Scissors className="w-3 h-3" />
                            <span>In Alteration</span>
                          </button>
                        ) : choli.status === 'RETIRED' ? (
                          <button
                            type="button"
                            onClick={() => isStaffOrAdmin && setSelectedCholiForStatus(choli)}
                            className={`flex-1 py-1.5 sm:py-2 px-2 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-bold bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300 border border-stone-300 dark:border-stone-700 flex items-center justify-center gap-1 ${
                              isStaffOrAdmin ? 'cursor-pointer hover:bg-stone-200' : 'cursor-not-allowed opacity-90'
                            }`}
                            title={isStaffOrAdmin ? "Click to update status" : "Archived"}
                          >
                            <Archive className="w-3 h-3" />
                            <span>Archived</span>
                          </button>
                        ) : (
                          <button
                            onClick={() => handleBookOutfit(choli._id)}
                            className="flex-1 py-1.5 sm:py-2 px-2.5 rounded-lg sm:rounded-xl text-[10px] sm:text-xs font-bold bg-gradient-to-r from-[#084C42] to-[#0D6357] text-white hover:opacity-95 shadow-md shadow-[#084C42]/20 flex items-center justify-center gap-1 transition-all"
                          >
                            <span>Book Outfit</span>
                            <ChevronRight className="w-3 h-3" />
                          </button>
                        )}

                        {/* Staff / Admin Quick Status Update Trigger Button */}
                        {isStaffOrAdmin && (
                          <button
                            type="button"
                            onClick={() => setSelectedCholiForStatus(choli)}
                            className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-[#DFBD76]/60 hover:bg-[#DFBD76]/20 bg-[#FAF8F5] dark:bg-[#0A2E28] text-[#084C42] dark:text-[#DFBD76] transition-all shadow-sm active:scale-95"
                            title="Staff: Update Outfit Status"
                            aria-label="Update Choli Status"
                          >
                            <Shirt className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {/* Instant Check Date Availability Button */}
                        <button
                          onClick={() => setSelectedCholiForDateCheck(choli)}
                          className="py-1.5 sm:py-2 px-2 rounded-lg sm:rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] bg-[#FAF8F5] dark:bg-[#0A2E28] text-[#1C1917] dark:text-[#FAF6EC] font-semibold text-[10px] sm:text-xs flex items-center gap-1 transition-all"
                          title="Check if this choli is available on your target date"
                        >
                          <CalendarIcon className="w-3 h-3 text-[#DFBD76]" />
                          <span className="hidden sm:inline">Check</span>
                        </button>

                        {/* QR Code Hangtag Modal Trigger */}
                        <button
                          onClick={() => setSelectedCholiForQr(choli)}
                          className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] bg-[#FAF8F5] dark:bg-[#0A2E28] text-[#084C42] dark:text-[#DFBD76] transition-all"
                          title="View & Print Choli QR Hangtag"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      /* When not logged in: Book Now and Check Date / QR buttons are completely removed */
                      <Link
                        href={`/choli/${choli._id}`}
                        className="flex-1 py-1 sm:py-1.5 px-2 rounded-lg text-[10px] lg:text-[9.5px] font-bold bg-[#FAF8F5] dark:bg-[#0A2E28] border border-[#084C42]/20 dark:border-[#DFBD76]/30 text-[#084C42] dark:text-[#DFBD76] hover:bg-[#084C42]/10 dark:hover:bg-[#DFBD76]/10 flex items-center justify-center gap-1 transition-all"
                        title="View Full Details & All Photos"
                      >
                        <span>View Details</span>
                        <ChevronRight className="w-2.5 h-2.5" />
                      </Link>
                    )}

                    {/* Open in Instagram App */}
                    <a
                      href={choli.instagramUrl || APP_CONFIG.DEFAULT_INSTAGRAM_PROFILE}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => openInstagram(choli.instagramUrl || APP_CONFIG.DEFAULT_INSTAGRAM_PROFILE, e)}
                      className="p-1 sm:p-1.5 rounded-lg border border-[#EADFC9] dark:border-[#1A3E38] hover:border-pink-500 hover:bg-pink-50 dark:hover:bg-pink-950/30 bg-[#FAF8F5] dark:bg-[#0A2E28] text-pink-600 dark:text-pink-400 transition-all flex items-center justify-center"
                      title="Open in Instagram App"
                      aria-label="Open in Instagram App"
                    >
                      <InstagramIcon sx={{ fontSize: 13 }} />
                    </a>

                    {/* Share option (Available for all visitors: App Share on Mobile / Link Copy on Laptop) */}
                    <button
                      onClick={() => shareCholiLink(choli)}
                      className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#15803D] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 bg-[#FAF8F5] dark:bg-[#0A2E28] text-[#1C1917] dark:text-[#FAF6EC] transition-all"
                      title="Share Outfit (Share in Apps / Copy Link)"
                      aria-label="Share Outfit"
                    >
                      <Share2 className="w-3.5 h-3.5 text-[#15803D]" />
                    </button>

                    {currentUser?.role === 'ADMIN' && (
                      <button
                        onClick={() => handleDelete(choli)}
                        className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl border border-red-200 dark:border-red-900/40 hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:bg-[#0A2E28] transition-all"
                        title="Delete Outfit (Admin)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                </div>
              </div>
            );
          })}
        </div>

        {/* Infinite Scroll Indicator & Load Trigger for Non-Logged-In Visitors */}
        {!currentUser && (
          <div ref={loadMoreRef} className="py-6 flex flex-col items-center justify-center text-center">
            {visibleCount < filteredItems.length ? (
              <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-white dark:bg-[#072622] border border-[#DFBD76]/50 shadow-md text-xs font-semibold text-[#084C42] dark:text-[#DFBD76] animate-pulse">
                <span className="w-3.5 h-3.5 border-2 border-[#DFBD76] border-t-transparent rounded-full animate-spin" />
                <span>Loading more luxury cholis...</span>
              </div>
            ) : filteredItems.length > (isMobileScreen ? 4 : 12) ? (
              <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
                ✨ You have explored all <span className="font-bold text-[#084C42] dark:text-[#DFBD76]">{filteredItems.length}</span> luxury cholis
              </p>
            ) : null}
          </div>
        )}

        {/* Luxury Showroom Pagination Bar (Strictly for Logged-in Staff/Admin) */}
        {currentUser && totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-6 pb-2 border-t border-[#EADFC9]/60 dark:border-[#1A3E38]">
            <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
              Showing <span className="font-bold text-[#084C42] dark:text-[#DFBD76]">{(safeCurrentPage - 1) * itemsPerPage + 1}</span> - <span className="font-bold text-[#084C42] dark:text-[#DFBD76]">{Math.min(safeCurrentPage * itemsPerPage, filteredItems.length)}</span> of <span className="font-bold text-[#084C42] dark:text-[#DFBD76]">{filteredItems.length}</span> luxury cholis
            </p>

            <div className="flex items-center gap-1 sm:gap-1.5">
              {/* First Page */}
              <button
                type="button"
                onClick={() => {
                  setCurrentPage(1);
                  window.scrollTo({ top: 300, behavior: 'smooth' });
                }}
                disabled={safeCurrentPage === 1}
                className="p-1.5 sm:p-2 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] text-stone-600 dark:text-stone-300 hover:bg-[#FAF8F5] dark:hover:bg-[#041A17] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                title="First Page"
              >
                <ChevronsLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {/* Prev Page */}
              <button
                type="button"
                onClick={() => {
                  setCurrentPage((p) => Math.max(1, p - 1));
                  window.scrollTo({ top: 300, behavior: 'smooth' });
                }}
                disabled={safeCurrentPage === 1}
                className="p-1.5 sm:p-2 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] text-stone-600 dark:text-stone-300 hover:bg-[#FAF8F5] dark:hover:bg-[#041A17] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                title="Previous Page"
              >
                <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {/* Page Numbers */}
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => {
                  const isCurrent = p === safeCurrentPage;
                  return (
                    <button
                      key={`showroom-page-${p}`}
                      type="button"
                      onClick={() => {
                        setCurrentPage(p);
                        window.scrollTo({ top: 300, behavior: 'smooth' });
                      }}
                      className={`min-w-[28px] sm:min-w-[32px] h-7 sm:h-8 px-2 rounded-xl font-bold text-xs transition-all flex items-center justify-center ${
                        isCurrent
                          ? 'bg-gradient-to-r from-[#084C42] to-[#0D6357] text-[#FAF6EC] shadow-sm shadow-[#084C42]/20 border border-[#DFBD76]/50'
                          : 'border border-[#EADFC9] dark:border-[#1A3E38] text-stone-700 dark:text-stone-300 hover:bg-[#FAF8F5] dark:hover:bg-[#041A17]'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>

              {/* Next Page */}
              <button
                type="button"
                onClick={() => {
                  setCurrentPage((p) => Math.min(totalPages, p + 1));
                  window.scrollTo({ top: 300, behavior: 'smooth' });
                }}
                disabled={safeCurrentPage === totalPages}
                className="p-1.5 sm:p-2 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] text-stone-600 dark:text-stone-300 hover:bg-[#FAF8F5] dark:hover:bg-[#041A17] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                title="Next Page"
              >
                <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>

              {/* Last Page */}
              <button
                type="button"
                onClick={() => {
                  setCurrentPage(totalPages);
                  window.scrollTo({ top: 300, behavior: 'smooth' });
                }}
                disabled={safeCurrentPage === totalPages}
                className="p-1.5 sm:p-2 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] text-stone-600 dark:text-stone-300 hover:bg-[#FAF8F5] dark:hover:bg-[#041A17] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
                title="Last Page"
              >
                <ChevronsRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              </button>
            </div>
          </div>
        )}
        </>
      )}

      {/* Date Availability Checker Modal */}
      <DateCheckModal
        choli={selectedCholiForDateCheck}
        isOpen={!!selectedCholiForDateCheck}
        onClose={() => setSelectedCholiForDateCheck(null)}
      />

      {/* Boutique QR Code Hangtag Modal */}
      <CholiQrModal
        choli={selectedCholiForQr}
        isOpen={!!selectedCholiForQr}
        onClose={() => setSelectedCholiForQr(null)}
      />

      {/* Staff / Admin Update Choli Status Modal */}
      <UpdateStatusModal
        choli={selectedCholiForStatus}
        isOpen={Boolean(selectedCholiForStatus)}
        onClose={() => setSelectedCholiForStatus(null)}
      />

      {/* Custom Confirmation Popup for Deleting Outfit */}
      <ConfirmationModal
        isOpen={Boolean(choliToDelete)}
        onClose={() => setCholiToDelete(null)}
        onConfirm={() => {
          if (choliToDelete) {
            dispatch(deleteCholiApi(choliToDelete._id));
            toast.success(`"${choliToDelete.name}" removed from inventory.`);
            setCholiToDelete(null);
          }
        }}
        title="Remove Outfit from Vault?"
        description={`Are you sure you want to remove "${choliToDelete?.name}" (${choliToDelete?.sku}) from the boutique inventory? This will permanently erase its historical costing and records.`}
        confirmText="Yes, Remove Outfit"
        cancelText="No, Keep Outfit"
        type="danger"
        itemPreview={choliToDelete ? {
          title: choliToDelete.name,
          badge: choliToDelete.sku,
          image: choliToDelete.images[0] || '/logo.jpg',
          subtitle: `${choliToDelete.category} • ${choliToDelete.color}`,
          details: [
            { label: 'Rental Fee', value: `₹${(choliToDelete?.rentalPricePerEvent ?? 0).toLocaleString('en-IN')}` },
            { label: 'Deposit', value: `₹${(choliToDelete?.securityDeposit ?? 0).toLocaleString('en-IN')}` },
          ]
        } : undefined}
      />

      {/* Fullscreen Interactive Lightbox Modal with Arrows & Mobile Touch Swipe */}
      <LightboxModal
        isOpen={Boolean(activeLightbox)}
        onClose={() => setActiveLightbox(null)}
        images={activeLightbox?.images || []}
        title={activeLightbox?.title || ''}
        sku={activeLightbox?.sku || ''}
        initialIndex={activeLightbox?.initialIndex || 0}
      />

    </div>
  );
}
