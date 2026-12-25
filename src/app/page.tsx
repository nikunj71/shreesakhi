'use client';

import React, { useState, useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { toggleTheme, logoutUser, openAuthModal, fetchUsersApi } from '@/store/authSlice';
import { fetchCholis } from '@/store/choliSlice';
import { fetchBookings } from '@/store/bookingSlice';
import { saveStoredCholis, saveStoredBookings } from '@/lib/storage';
import { Navbar } from '@/components/layout/Navbar';
import { AdminSidebar } from '@/components/layout/AdminSidebar';
import { MobileHeader } from '@/components/layout/MobileHeader';
import { BottomNav } from '@/components/layout/BottomNav';
import { AdminCholiTable } from '@/components/admin/AdminCholiTable';
import { ShowroomGallery } from '@/components/showroom/ShowroomGallery';
import { BookingCalendar } from '@/components/calendar/BookingCalendar';
import { BookingsList } from '@/components/booking/BookingsList';
import { AnalyticsDashboard } from '@/components/admin/AnalyticsDashboard';
import { NotificationsPage } from '@/components/notifications/NotificationsPage';
import { ActivityLogsPage } from '@/components/logs/ActivityLogsPage';
import { BookingModal } from '@/components/booking/BookingModal';
import { AddCholiModal } from '@/components/admin/AddCholiModal';
import { ExcelBackupModal } from '@/components/admin/ExcelBackupModal';
import { AuthModal } from '@/components/auth/AuthModal';
import { ConfirmationModal } from '@/components/common/ConfirmationModal';
import { BoutiquePageLoader } from '@/components/common/BoutiqueLoader';
import { Sun, Moon, LogOut, User as UserIcon, ChevronDown, Bell } from 'lucide-react';
import { buildScheduleNotifications } from '@/lib/bookingNotifications';
import {
  OPEN_NOTIFICATIONS_EVENT,
  pushDueAlertsToDevice,
  registerNotificationServiceWorker,
} from '@/lib/mobileNotifications';
import { toast } from 'sonner';

export default function Home() {
  const dispatch = useAppDispatch();
  const [activeTab, setActiveTab] = useState<'showroom' | 'calendar' | 'analytics' | 'bookings' | 'inventory' | 'notifications' | 'logs'>('showroom');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isBackupModalOpen, setIsBackupModalOpen] = useState(false);
  const [calendarTargetCholi, setCalendarTargetCholi] = useState<string | null>(null);
  const [bookingSearchTarget, setBookingSearchTarget] = useState<string | null>(null);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isClearDbModalOpen, setIsClearDbModalOpen] = useState(false);
  const [isClearingDb, setIsClearingDb] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const { currentUser, theme } = useAppSelector((state) => state.auth);
  const bookings = useAppSelector((state) => state.bookings.items);
  const cholis = useAppSelector((state) => state.cholis.items);
  const isAdmin = currentUser?.role === 'ADMIN';

  const urgentNotifications = React.useMemo(
    () =>
      currentUser
        ? buildScheduleNotifications(bookings, cholis).filter(
            (n) => n.urgency === 'today' || n.urgency === 'overdue'
          )
        : [],
    [currentUser, bookings, cholis]
  );

  // Load real inventory and bookings directly from MongoDB
  useEffect(() => {
    dispatch(fetchCholis(currentUser?.role || 'GUEST'));
    dispatch(fetchBookings());
  }, [dispatch, currentUser?.role]);

  // Register Service Worker & push daily pickup/return alerts to mobile notification tray when permitted
  useEffect(() => {
    if (!currentUser) return;
    registerNotificationServiceWorker();

    const applyDeepLinkUrl = (rawUrl: string) => {
      try {
        const parsed = new URL(rawUrl, window.location.origin);
        const tabParam = parsed.searchParams.get('tab');
        const bookingParam = parsed.searchParams.get('booking');
        if (bookingParam) {
          setBookingSearchTarget(bookingParam);
          setActiveTab('bookings');
          return;
        }
        if (tabParam === 'notifications') setActiveTab('notifications');
        else if (tabParam === 'bookings') setActiveTab('bookings');
        else if (tabParam === 'logs') setActiveTab('logs');
      } catch {
        // ignore invalid URLs
      }
    };

    if (typeof window !== 'undefined' && window.location.search) {
      applyDeepLinkUrl(window.location.href);
    }

    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'OPEN_NOTIFICATIONS_TAB') {
        setActiveTab('notifications');
      } else if (event.data?.type === 'OPEN_URL' && typeof event.data?.url === 'string') {
        applyDeepLinkUrl(event.data.url);
      }
    };
    const handleOpenNotificationsEvent = (event: Event) => {
      const detailUrl = (event as CustomEvent<{ url?: string }>)?.detail?.url;
      if (detailUrl) {
        applyDeepLinkUrl(detailUrl);
      } else {
        setActiveTab('notifications');
      }
    };
    navigator.serviceWorker?.addEventListener('message', handleSwMessage);
    window.addEventListener(OPEN_NOTIFICATIONS_EVENT, handleOpenNotificationsEvent);
    return () => {
      navigator.serviceWorker?.removeEventListener('message', handleSwMessage);
      window.removeEventListener(OPEN_NOTIFICATIONS_EVENT, handleOpenNotificationsEvent);
    };
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser || bookings.length === 0) return;
    const allAlerts = buildScheduleNotifications(bookings, cholis);
    pushDueAlertsToDevice(allAlerts);
  }, [currentUser, bookings, cholis]);

  // Automatically default Admin to the Inventory table view upon login
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('tab=notifications') && currentUser) {
      setActiveTab('notifications');
      return;
    }
    if (isAdmin && activeTab === 'showroom') {
      setActiveTab('inventory');
    } else if (!isAdmin && activeTab === 'inventory') {
      setActiveTab('showroom');
    }
  }, [isAdmin]);

  // Ensure unauthenticated users are strictly locked to showroom
  useEffect(() => {
    if (!currentUser && activeTab !== 'showroom') {
      setActiveTab('showroom');
    }
  }, [currentUser, activeTab]);

  const handleCheckCalendar = (choliId: string) => {
    if (!currentUser) {
      dispatch(openAuthModal());
      return;
    }
    setCalendarTargetCholi(choliId);
    setActiveTab('calendar');
  };

  const handleOpenBookingFromNotification = (bookingNumberOrSku: string) => {
    setBookingSearchTarget(bookingNumberOrSku);
    setActiveTab('bookings');
  };

  const handleConfirmClearDb = async () => {
    if (!isAdmin || !currentUser) return;
    setIsClearingDb(true);
    try {
      const res = await fetch('/api/admin/clear-db', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          adminId: currentUser.id,
          adminEmail: currentUser.email,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to clear database records');
      }

      saveStoredCholis([]);
      saveStoredBookings([]);
      setCalendarTargetCholi(null);
      setBookingSearchTarget(null);

      await Promise.all([
        dispatch(fetchCholis(currentUser.role)),
        dispatch(fetchBookings()),
        dispatch(fetchUsersApi()),
      ]);

      setIsClearDbModalOpen(false);
      toast.success(
        `Cleared ${data.deleted?.cholis ?? 0} cholis, ${data.deleted?.bookings ?? 0} bookings, and ${data.deleted?.users ?? 0} non-admin user(s). Only Admin retained.`
      );
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Failed to clear database records';
      toast.error(message);
    } finally {
      setIsClearingDb(false);
    }
  };

  // Show luxury boutique loader until client hydration completes
  if (!mounted) {
    return <BoutiquePageLoader message="Opening Shree Sakhi Choli Vault..." />;
  }

  // RENDER FOR ADMIN (DESKTOP SIDEBAR WHEN LAPTOP MODE + ALL BOTTOM OPTIONS IN MOBILE VIEW)
  if (isAdmin) {
    return (
      <div className="flex min-h-screen bg-[#FAF8F5] dark:bg-[#041A17] text-[#1C1917] dark:text-[#F5F5F7] transition-colors">
        {/* Left Desktop Sidebar: strictly for laptop/desktop mode (md:flex) */}
        <AdminSidebar
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenAddModal={() => setIsAddModalOpen(true)}
          onOpenBackupModal={() => setIsBackupModalOpen(true)}
          onOpenClearDbModal={() => setIsClearDbModalOpen(true)}
        />

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0 min-h-screen">
          {/* Mobile Header: strictly for mobile view (md:hidden) */}
          <MobileHeader
            activeTab={activeTab}
            onOpenNotifications={() => setActiveTab('notifications')}
          />

          {/* Desktop Top Navbar for Admin Workspace */}
          <header className="hidden md:flex items-center justify-between px-6 lg:px-8 py-3.5 border-b border-[#EADFC9] dark:border-[#1A3E38] bg-white/80 dark:bg-[#072622]/80 backdrop-blur-md sticky top-0 z-30 transition-colors">
            {/* Left: Active Module Breadcrumb */}
            <div className="flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-serif font-bold text-[#084C42] dark:text-[#DFBD76] tracking-wide uppercase">
                {activeTab === 'inventory' && '📋 Choli Inventory & Master Register'}
                {activeTab === 'showroom' && '🎴 Shree Sakhi Choli Collection'}
                {activeTab === 'calendar' && '📅 Rental Booking & Availability Calendar'}
                {activeTab === 'bookings' && '📑 Customer Booking & Order Register'}
                {activeTab === 'notifications' && '🔔 Daily Pickup & Return Notifications'}
                {activeTab === 'analytics' && '📊 Financial ROI & Cost Recovery Analytics'}
                {activeTab === 'logs' && '📜 Choli & Booking Activity Logs'}
              </span>
            </div>

            {/* Right: Quick Action Controls + Logged In User Details */}
            <div className="flex items-center gap-3">
              {/* Notification Bell Button */}
              <button
                type="button"
                onClick={() => setActiveTab('notifications')}
                className={`relative p-2 rounded-full border transition-all cursor-pointer ${
                  activeTab === 'notifications'
                    ? 'bg-[#084C42] border-[#DFBD76] text-[#DFBD76]'
                    : 'border-[#EADFC9] dark:border-[#1A3E38] hover:bg-[#FAF8F5] dark:hover:bg-[#0A2E28] text-[#1C1917] dark:text-[#DFBD76]'
                }`}
                title="Pickup & Return Notifications"
                aria-label="Open Notifications"
              >
                <Bell className="w-4 h-4" />
                {urgentNotifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[9px] font-extrabold flex items-center justify-center shadow">
                    {urgentNotifications.length > 9 ? '9+' : urgentNotifications.length}
                  </span>
                )}
              </button>

              {/* Theme Switcher */}
              <button
                onClick={() => dispatch(toggleTheme())}
                className="p-2 rounded-full border border-[#EADFC9] dark:border-[#1A3E38] hover:bg-[#FAF8F5] dark:hover:bg-[#0A2E28] text-[#1C1917] dark:text-[#DFBD76] transition-all"
                title="Toggle Theme"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>

              {/* Logged-In User Details Card with Dropdown & Logout */}
              <div className="relative pl-3 border-l border-[#EADFC9] dark:border-[#1A3E38]">
                <button
                  type="button"
                  onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                  className="flex items-center gap-2.5 p-1 rounded-2xl hover:bg-[#FAF8F5] dark:hover:bg-[#0A2E28] transition-all text-left cursor-pointer"
                  title="Click for Profile & Logout options"
                >
                  <div className="w-8 h-8 rounded-full bg-[#084C42] border-2 border-[#DFBD76] flex items-center justify-center text-[#DFBD76] font-bold font-serif text-xs shadow-sm flex-shrink-0">
                    A
                  </div>
                  <div className="text-left hidden lg:block">
                    <span className="block text-xs font-bold text-[#1C1917] dark:text-[#FAF6EC] leading-tight">
                      {currentUser?.name || 'Boutique Owner'}
                    </span>
                    <span className="inline-block px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-[#DFBD76]/20 text-[#DFBD76] border border-[#DFBD76]/40 leading-none">
                      👑 Boutique Admin
                    </span>
                  </div>
                  <ChevronDown className="w-3.5 h-3.5 text-[#DFBD76]" />
                </button>

                {/* Dropdown Menu */}
                {isUserMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setIsUserMenuOpen(false)}
                    />
                    <div className="absolute right-0 top-12 z-50 w-64 rounded-2xl bg-white dark:bg-[#072622] border border-[#DFBD76]/40 p-3.5 shadow-2xl space-y-3 text-left animate-in fade-in zoom-in-95 duration-150">
                      <div className="flex items-center gap-2.5 pb-2.5 border-b border-[#EADFC9]/70 dark:border-white/10">
                        <div className="w-10 h-10 rounded-full bg-[#084C42] border-2 border-[#DFBD76] flex items-center justify-center text-[#DFBD76] font-bold font-serif text-sm flex-shrink-0">
                          A
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-xs text-[#1C1917] dark:text-[#FAF6EC] truncate">
                            {currentUser?.name || 'Boutique Owner'}
                          </p>
                          <p className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] truncate">
                            {currentUser?.email || 'admin@shreesakhi.com'}
                          </p>
                          <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76] border border-[#DFBD76]/40">
                            👑 Boutique Admin
                          </span>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <button
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            dispatch(openAuthModal());
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#1C1917] dark:text-stone-200 hover:bg-[#FAF8F5] dark:hover:bg-white/10 transition-colors"
                        >
                          <UserIcon className="w-3.5 h-3.5 text-[#DFBD76]" />
                          <span>Switch / Manage Profile</span>
                        </button>

                        <button
                          onClick={() => {
                            setIsUserMenuOpen(false);
                            setIsLogoutModalOpen(true);
                          }}
                          className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>Logout</span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Main Content Viewport with mobile bottom bar padding */}
          <main className="flex-1 max-w-7xl 2xl:max-w-[1680px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-4 lg:py-2.5 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6">
            {activeTab === 'inventory' && (
              <AdminCholiTable 
                onCheckCalendar={handleCheckCalendar}
                onOpenAddModal={() => setIsAddModalOpen(true)}
                onOpenBackupModal={() => setIsBackupModalOpen(true)}
                onSwitchToShowroom={() => setActiveTab('showroom')}
              />
            )}

            {activeTab === 'showroom' && (
              <ShowroomGallery 
                onCheckCalendar={handleCheckCalendar}
                onSwitchToTable={() => setActiveTab('inventory')}
                onOpenAddModal={() => setIsAddModalOpen(true)}
              />
            )}

            {activeTab === 'calendar' && (
              <BookingCalendar initialCholiFilter={calendarTargetCholi} />
            )}

            {activeTab === 'bookings' && (
              <BookingsList
                initialSearch={bookingSearchTarget}
                onClearInitialSearch={() => setBookingSearchTarget(null)}
              />
            )}

            {activeTab === 'notifications' && (
              <NotificationsPage onOpenInBookings={handleOpenBookingFromNotification} />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsDashboard />
            )}

            {activeTab === 'logs' && (
              <ActivityLogsPage onOpenInBookings={handleOpenBookingFromNotification} />
            )}
          </main>

          {/* Luxury Admin Footer (Desktop only) */}
          <footer className="hidden md:block border-t border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5]/80 dark:bg-[#072622]/80 py-4 transition-colors">
            <div className="max-w-7xl 2xl:max-w-[1680px] mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between text-xs text-[#78716C] dark:text-[#9BB5AF]">
              <span className="font-serif font-bold text-xs text-[#084C42] dark:text-[#DFBD76]">
                श्री SAKHI BOUTIQUE • Admin Control Center
              </span>
              <span>Confidential Capital Costing & Break-Even Tracking Active</span>
            </div>
          </footer>
        </div>

        {/* Mobile View Bottom Navigation Bar: all options like earlier */}
        <BottomNav
          activeTab={activeTab}
          setActiveTab={setActiveTab}
          onOpenAddModal={() => setIsAddModalOpen(true)}
        />

        {/* Floating Modals */}
        <BookingModal />
        <AddCholiModal
          isOpen={isAddModalOpen}
          onClose={() => setIsAddModalOpen(false)}
        />
        <ExcelBackupModal
          isOpen={isBackupModalOpen}
          onClose={() => setIsBackupModalOpen(false)}
        />
        <AuthModal />
        <ConfirmationModal
          isOpen={isLogoutModalOpen}
          onClose={() => setIsLogoutModalOpen(false)}
          onConfirm={() => {
            setIsLogoutModalOpen(false);
            dispatch(logoutUser());
            setActiveTab('showroom');
            toast.success('Signed out successfully.');
          }}
          type="warning"
          title="Sign Out Confirmation"
          description={`Are you sure you want to sign out from the boutique management suite as ${currentUser?.name || 'Boutique Owner'}?`}
          confirmText="Yes, Sign Out"
          cancelText="Cancel"
        />
        <ConfirmationModal
          isOpen={isClearDbModalOpen}
          onClose={() => {
            if (!isClearingDb) setIsClearDbModalOpen(false);
          }}
          onConfirm={handleConfirmClearDb}
          type="danger"
          isLoading={isClearingDb}
          title="Clear All Database Records?"
          description="This will permanently delete every Choli inventory record, Booking record, and non-Admin Staff user from the active database. Only Admin account(s) will remain."
          confirmText="Yes, Clear All Data"
          cancelText="Cancel"
          itemPreview={{
            title: 'Active Database Wipe',
            subtitle: 'Only Admin user accounts will be kept',
            badge: 'ADMIN ONLY KEPT',
            details: [
              { label: 'Cholis', value: `${cholis.length}` },
              { label: 'Bookings', value: `${bookings.length}` },
              { label: 'Staff Accounts', value: 'Removed' },
            ],
          }}
        />
      </div>
    );
  }

  // RENDER FOR VISITORS & STAFF (TOP NAVBAR IN LAPTOP MODE + ALL BOTTOM OPTIONS IN MOBILE VIEW)
  return (
    <div className="flex flex-col min-h-screen bg-[#FAF8F5] dark:bg-[#041A17] text-[#1C1917] dark:text-[#F5F5F7] transition-colors">
      {/* Top Navbar (Desktop Only: md:block) */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAddModal={() => setIsAddModalOpen(true)}
        onOpenBackupModal={() => setIsBackupModalOpen(true)}
      />

      {/* Mobile Header: strictly for mobile view (md:hidden) */}
      <MobileHeader
        activeTab={activeTab}
        onOpenNotifications={() => setActiveTab('notifications')}
      />

      {/* Main Content Viewport with mobile bottom bar padding */}
      <main className="flex-1 max-w-7xl 2xl:max-w-[1680px] w-full mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-4 lg:py-2.5 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-6">
        {!currentUser || activeTab === 'showroom' ? (
          <ShowroomGallery 
            onCheckCalendar={handleCheckCalendar} 
            onOpenAddModal={isAdmin ? () => setIsAddModalOpen(true) : undefined} 
          />
        ) : activeTab === 'calendar' ? (
          <BookingCalendar initialCholiFilter={calendarTargetCholi} />
        ) : activeTab === 'bookings' ? (
          <BookingsList
            initialSearch={bookingSearchTarget}
            onClearInitialSearch={() => setBookingSearchTarget(null)}
          />
        ) : activeTab === 'notifications' ? (
          <NotificationsPage onOpenInBookings={handleOpenBookingFromNotification} />
        ) : activeTab === 'analytics' ? (
          <AnalyticsDashboard />
        ) : activeTab === 'logs' ? (
          <ActivityLogsPage onOpenInBookings={handleOpenBookingFromNotification} />
        ) : (
          <ShowroomGallery 
            onCheckCalendar={handleCheckCalendar} 
            onOpenAddModal={isAdmin ? () => setIsAddModalOpen(true) : undefined} 
          />
        )}
      </main>

      {/* Mobile View Bottom Navigation Bar: all options like earlier */}
      <BottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenAddModal={() => setIsAddModalOpen(true)}
      />

      {/* Floating Modals */}
      <BookingModal />
      <AddCholiModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
      <ExcelBackupModal
        isOpen={isBackupModalOpen}
        onClose={() => setIsBackupModalOpen(false)}
      />
      <AuthModal />
    </div>
  );
}
