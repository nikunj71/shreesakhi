'use client';

import React, { use, useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { toggleTheme, openAuthModal } from '@/store/authSlice';
import { Choli } from '@/types';
import { openBookingModal, fetchBookings } from '@/store/bookingSlice';
import { fetchCholis } from '@/store/choliSlice';
import { getStoredCholis } from '@/lib/storage';
import { CholiQrModal } from '@/components/choli/CholiQrModal';
import { UpdateStatusModal } from '@/components/choli/UpdateStatusModal';
import { AddCholiModal } from '@/components/admin/AddCholiModal';
import { ImageCropperModal } from '@/components/admin/ImageCropperModal';
import { BookingModal } from '@/components/booking/BookingModal';
import { AuthModal } from '@/components/auth/AuthModal';
import { CholiDetailSkeleton } from '@/components/common/BoutiqueLoader';
import { shareCholiLink } from '@/lib/share';
import { 
  ArrowLeft, 
  Calendar as CalendarIcon, 
  CheckCircle2, 
  XCircle, 
  Share2, 
  Sparkles, 
  ShieldCheck, 
  QrCode, 
  Tag, 
  Ruler, 
  Layers, 
  Moon, 
  Sun, 
  Phone,
  MessageCircle,
  Scissors,
  Images,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  X,
  ZoomIn,
  AlertTriangle,
  Shirt,
  Waves,
  Archive,
  ShoppingBag,
  Edit3,
  Crop
} from 'lucide-react';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';
import { BoutiqueDatePicker } from '@/components/common/BoutiqueDatePicker';
import dayjs, { Dayjs } from 'dayjs';
import InstagramIcon from '@mui/icons-material/Instagram';
import { APP_CONFIG } from '@/constants';
import { toast } from 'sonner';
import { openInstagram } from '@/lib/instagram';

interface CholiPageProps {
  params: Promise<{ id: string }>;
}

const ANGLE_LABELS = [
  'Front Look & Silhouette',
  'Full Skirt Flare & Kalis',
  'Back Cut & Blouse Work',
  'Handcrafted Zardozi & Embroidery',
  'Dupatta Draping & Borders',
  'Artisanal Craftsmanship Detail'
];

export default function CholiDetailsPage({ params }: CholiPageProps) {
  const resolvedParams = use(params);
  const rawId = resolvedParams?.id || '';
  const decodedId = decodeURIComponent(rawId).trim();

  const dispatch = useAppDispatch();
  const { items: cholis, loading: cholisLoading } = useAppSelector((state) => state.cholis);
  const bookings = useAppSelector((state) => state.bookings.items);
  const { currentUser, theme } = useAppSelector((state) => state.auth);
  const isDark = theme === 'dark';

  const [remoteCholi, setRemoteCholi] = useState<Choli | null>(null);
  const [localCholis, setLocalCholis] = useState<Choli[]>([]);
  const [hasAttemptedFetch, setHasAttemptedFetch] = useState(false);

  // Immediately read from localStorage on client
  useEffect(() => {
    const stored = getStoredCholis();
    if (stored && stored.length > 0) {
      setLocalCholis(stored);
    }
  }, []);

  // Check Redux state first, then localStorage fallback
  const findMatch = (list: Choli[]) =>
    list.find(
      (c) =>
        c._id === rawId ||
        c._id === decodedId ||
        (c.sku && c.sku.toLowerCase() === rawId.toLowerCase()) ||
        (c.sku && c.sku.toLowerCase() === decodedId.toLowerCase())
    );

  const storeCholi = findMatch(cholis) || findMatch(localCholis);
  const choli = storeCholi || remoteCholi;

  useEffect(() => {
    if (cholis.length === 0) {
      dispatch(fetchCholis(currentUser?.role || 'GUEST'));
    }
    if (bookings.length === 0) {
      dispatch(fetchBookings());
    }
  }, [dispatch, cholis.length, bookings.length, currentUser?.role]);

  useEffect(() => {
    if (!storeCholi && rawId) {
      fetch(`/api/cholis/${encodeURIComponent(decodedId)}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.data) {
            setRemoteCholi(data.data);
          }
        })
        .catch(console.error)
        .finally(() => {
          setHasAttemptedFetch(true);
        });
    } else if (storeCholi) {
      setHasAttemptedFetch(true);
    }
  }, [decodedId, rawId, storeCholi]);

  const isLoading = !choli && (!hasAttemptedFetch || cholisLoading);

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [lightboxImageIdx, setLightboxImageIdx] = useState<number | null>(null);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isPhotoCropModalOpen, setIsPhotoCropModalOpen] = useState(false);
  const [checkEventDate, setCheckEventDate] = useState<string>('');
  
  // Save re-cropped photo directly from details page
  const handleSaveDetailCrop = async (croppedFile: File) => {
    if (!choli) return;
    try {
      toast.info('Uploading re-cropped photo to Cloudinary...');
      const formData = new FormData();
      formData.append('file', croppedFile);

      const uploadRes = await fetch('/api/upload-file', {
        method: 'POST',
        body: formData,
      });

      const uploadData = await uploadRes.json();
      if (!uploadRes.ok || !uploadData.success || !uploadData.url) {
        throw new Error(uploadData.error || 'Failed to upload cropped photo');
      }

      const newUrl = uploadData.url;
      const updatedImages = [...safeImages];
      updatedImages[selectedImageIdx] = newUrl;

      // Update in MongoDB via API
      const patchRes = await fetch(`/api/cholis/${encodeURIComponent(choli._id || choli.sku)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ images: updatedImages }),
      });

      const patchData = await patchRes.json();
      if (!patchRes.ok || !patchData.success) {
        throw new Error(patchData.error || 'Failed to save updated choli');
      }

      // Update local state and Redux
      if (remoteCholi) {
        setRemoteCholi({ ...remoteCholi, images: updatedImages });
      }
      dispatch(fetchCholis(currentUser?.role || 'GUEST'));

      toast.success('Choli photo cropped and updated for Laptop & Mobile views!');
      setIsPhotoCropModalOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Error updating photo');
    }
  };
  const [touchStartX, setTouchStartX] = useState<number | null>(null);
  const [touchStartY, setTouchStartY] = useState<number | null>(null);

  // Fullscreen Lightbox Touch Handlers
  const [lbTouchStartX, setLbTouchStartX] = useState<number | null>(null);
  const [lbTouchStartY, setLbTouchStartY] = useState<number | null>(null);

  const isStaffOrAdmin = currentUser?.role === 'STAFF' || currentUser?.role === 'ADMIN';

  const safeImages = choli?.images && choli.images.length > 0 
    ? choli.images 
    : ['/logo.jpg'];

  // Keyboard navigation for fullscreen lightbox
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (lightboxImageIdx === null) return;
    if (e.key === 'Escape') {
      setLightboxImageIdx(null);
    } else if (e.key === 'ArrowRight') {
      setLightboxImageIdx((prev) => (prev === null ? 0 : (prev + 1) % safeImages.length));
    } else if (e.key === 'ArrowLeft') {
      setLightboxImageIdx((prev) => (prev === null ? 0 : (prev === 0 ? safeImages.length - 1 : prev - 1)));
    }
  }, [lightboxImageIdx, safeImages.length]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);

  if (isLoading && !choli) {
    return <CholiDetailSkeleton />;
  }

  if (!choli) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-amber-100 dark:bg-amber-950/40 text-amber-600 flex items-center justify-center">
          <Tag className="w-8 h-8" />
        </div>
        <h1 className="font-serif text-2xl font-bold text-[#1C1917] dark:text-[#F5F5F7]">
          Outfit Not Found
        </h1>
        <p className="text-xs text-[#78716C] max-w-sm">
          The choli tag you scanned does not match any current active choli in our boutique register.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#084C42] text-[#FAF6EC] font-bold text-xs shadow-md"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to Showroom Catalog</span>
        </Link>
      </div>
    );
  }

  // Check date availability
  const conflictingBooking = checkEventDate 
    ? bookings.find((b) => {
        if (b.status === 'CANCELLED' || b.status === 'RETURNED' || b.choliId !== choli._id) return false;
        return checkEventDate >= b.pickupDate && checkEventDate <= b.returnExpectedDate;
      })
    : null;

  const handleBookOutfit = () => {
    if (choli.status === 'AT_DRY_CLEANER') {
      toast.error(`"${choli.name}" (${choli.sku}) is currently at the dry cleaner and cannot be booked.`);
      return;
    }
    if (!currentUser) {
      toast.warning('Staff or Owner sign-in required', {
        description: 'Please sign in with your Staff or Owner account to record customer bookings.'
      });
      dispatch(openAuthModal());
      return;
    }
    dispatch(openBookingModal(choli._id));
  };

  const handleWhatsAppInquiry = () => {
    const text = encodeURIComponent(
      `Hello ShreeSakhi Boutique! I am viewing "${choli.name}" (${choli.sku}). I would like to inquire about renting this outfit for my upcoming event. Rental rate: ₹${choli.rentalPricePerEvent}.`
    );
    window.open(`https://wa.me/?text=${text}`, '_blank');
  };

  const handleShare = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.href);
      toast.success('Outfit link copied to clipboard!');
    }
  };

  const handlePrevImage = () => {
    setSelectedImageIdx((prev) => (prev === 0 ? safeImages.length - 1 : prev - 1));
  };

  const handleNextImage = () => {
    setSelectedImageIdx((prev) => (prev === safeImages.length - 1 ? 0 : prev + 1));
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (safeImages.length <= 1) return;
    setTouchStartX(e.touches[0].clientX);
    setTouchStartY(e.touches[0].clientY);
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX === null || touchStartY === null || safeImages.length <= 1) return;
    const diffX = e.changedTouches[0].clientX - touchStartX;
    const diffY = e.changedTouches[0].clientY - touchStartY;

    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 35) {
      if (diffX < 0) {
        // Slid right-to-left -> Next Photo
        handleNextImage();
      } else {
        // Slid left-to-right -> Previous Photo
        handlePrevImage();
      }
    }
    setTouchStartX(null);
    setTouchStartY(null);
  };

  const handleLbTouchStart = (e: React.TouchEvent) => {
    if (safeImages.length <= 1) return;
    setLbTouchStartX(e.touches[0].clientX);
    setLbTouchStartY(e.touches[0].clientY);
  };

  const handleLbTouchEnd = (e: React.TouchEvent) => {
    if (lbTouchStartX === null || lbTouchStartY === null || safeImages.length <= 1) return;
    const diffX = e.changedTouches[0].clientX - lbTouchStartX;
    const diffY = e.changedTouches[0].clientY - lbTouchStartY;

    if (Math.abs(diffX) > Math.abs(diffY) && Math.abs(diffX) > 35) {
      if (diffX < 0) {
        // Slid right-to-left -> Next Photo
        setLightboxImageIdx((prev) => (prev === null ? 0 : (prev + 1) % safeImages.length));
      } else {
        // Slid left-to-right -> Previous Photo
        setLightboxImageIdx((prev) => (prev === null ? 0 : (prev === 0 ? safeImages.length - 1 : prev - 1)));
      }
    }
    setLbTouchStartX(null);
    setLbTouchStartY(null);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] dark:bg-[#041A17] text-[#1C1917] dark:text-[#F5F5F7] transition-colors pb-20">
      
      {/* Top Floating Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#072622]/95 backdrop-blur-md border-b border-[#EADFC9] dark:border-[#1A3E38] transition-colors shadow-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <Link
            href="/"
            className="flex items-center gap-2 text-xs font-bold text-[#084C42] dark:text-[#DFBD76] hover:opacity-85 transition-opacity"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Showroom Collection</span>
          </Link>

          {/* Center Brand Identity */}
          <Link href="/" className="flex items-center gap-2 hover:opacity-90 transition-opacity">
            <div className="h-9 px-2.5 rounded-xl bg-[#025151] border border-[#DFBD76]/70 flex items-center justify-center shadow-sm">
              <img src="/logo-cropped.png" alt="श्री SAKHI BOUTIQUE" className="h-6 w-auto object-contain" />
            </div>
          </Link>

          {/* Right Action Icons */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsQrModalOpen(true)}
              className="p-2 rounded-full border border-[#EADFC9] dark:border-[#1A3E38] hover:bg-[#FAF8F5] dark:hover:bg-[#0A2E28] text-[#084C42] dark:text-[#DFBD76] transition-all"
              title="View & Print QR Hangtag"
            >
              <QrCode className="w-4 h-4" />
            </button>
            <button
              onClick={() => dispatch(toggleTheme())}
              className="p-2 rounded-full border border-[#EADFC9] dark:border-[#1A3E38] hover:bg-[#FAF8F5] dark:hover:bg-[#0A2E28] text-[#1C1917] dark:text-[#DFBD76] transition-all"
              title="Toggle Dark/Light Mode"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        
        {/* Top Split Section: Main Photo & Choli Specs/Rent */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* Left Column: Interactive Featured Photo Viewer & Thumbnails (7 Cols) */}
          <div className="lg:col-span-7 space-y-4">
            
            {/* Main Featured Photo Box with Touch Swipe Support */}
            <div className="bg-white dark:bg-[#072622] rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] overflow-hidden shadow-lg p-2 sm:p-3 relative group">
              <div 
                className="relative aspect-[3/4] max-h-[560px] w-full rounded-2xl overflow-hidden bg-stone-100 dark:bg-stone-900 select-none touch-pan-y"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                <img
                  src={safeImages[selectedImageIdx]}
                  alt={`${choli.name} - ${ANGLE_LABELS[selectedImageIdx] || 'Angle'}`}
                  className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-105 cursor-pointer"
                  onClick={() => setLightboxImageIdx(selectedImageIdx)}
                />

                {/* Subtle Luxury Gradient Vignette */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/25 pointer-events-none" />

                {/* Top Badges */}
                <div className="absolute top-4 left-4 flex flex-wrap gap-2 z-10">
                  <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-black/75 text-white backdrop-blur-md border border-white/20 shadow-md">
                    {choli.sku}
                  </span>
                  <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[#DFBD76] text-[#041A17] shadow-md">
                    {choli.category}
                  </span>
                  {choli.status === 'AT_DRY_CLEANER' ? (
                    <button
                      type="button"
                      onClick={() => isStaffOrAdmin && setIsStatusModalOpen(true)}
                      className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-sky-600 text-white shadow-md flex items-center gap-1.5 ${isStaffOrAdmin ? 'cursor-pointer hover:bg-sky-700' : ''}`}
                      title={isStaffOrAdmin ? "Staff: Click to update status" : undefined}
                    >
                      <Waves className="w-3.5 h-3.5" />
                      <span>Dry Cleaning</span>
                    </button>
                  ) : choli.status === 'IN_ALTERATION' ? (
                    <button
                      type="button"
                      onClick={() => isStaffOrAdmin && setIsStatusModalOpen(true)}
                      className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-amber-600 text-white shadow-md flex items-center gap-1.5 ${isStaffOrAdmin ? 'cursor-pointer hover:bg-amber-700' : ''}`}
                      title={isStaffOrAdmin ? "Staff: Click to update status" : undefined}
                    >
                      <Scissors className="w-3.5 h-3.5" />
                      <span>In Alteration</span>
                    </button>
                  ) : choli.status === 'RENTED' ? (
                    <button
                      type="button"
                      onClick={() => isStaffOrAdmin && setIsStatusModalOpen(true)}
                      className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-[#084C42] text-[#FAF6EC] shadow-md flex items-center gap-1.5 ${isStaffOrAdmin ? 'cursor-pointer hover:bg-[#0D5C51]' : ''}`}
                      title={isStaffOrAdmin ? "Staff: Click to update status" : undefined}
                    >
                      <ShoppingBag className="w-3.5 h-3.5 text-[#DFBD76]" />
                      <span>Rented</span>
                    </button>
                  ) : choli.status === 'RETIRED' ? (
                    <button
                      type="button"
                      onClick={() => isStaffOrAdmin && setIsStatusModalOpen(true)}
                      className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-stone-600 text-white shadow-md flex items-center gap-1.5 ${isStaffOrAdmin ? 'cursor-pointer hover:bg-stone-700' : ''}`}
                      title={isStaffOrAdmin ? "Staff: Click to update status" : undefined}
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archived</span>
                    </button>
                  ) : isStaffOrAdmin ? (
                    <button
                      type="button"
                      onClick={() => setIsStatusModalOpen(true)}
                      className="px-3 py-1 rounded-full text-xs font-bold tracking-wider bg-emerald-700/85 hover:bg-emerald-700 text-white shadow-md flex items-center gap-1.5 cursor-pointer"
                      title="Staff: Click to update status (Cleaning, Alteration, etc.)"
                    >
                      <Sparkles className="w-3 h-3 text-[#DFBD76]" />
                      <span>Available</span>
                    </button>
                  ) : null}
                </div>

                {/* Photo Angle Counter & Description Badge */}
                <div className="absolute top-4 right-4 px-3 py-1 rounded-full text-xs font-bold bg-black/70 text-[#DFBD76] backdrop-blur-md border border-[#DFBD76]/30 shadow-md flex items-center gap-1.5">
                  <Images className="w-3.5 h-3.5 text-[#DFBD76]" />
                  <span>{selectedImageIdx + 1} / {safeImages.length}</span>
                </div>

                {/* Bottom Active Angle Name */}
                <div className="absolute bottom-4 left-4 right-16 z-10 text-white">
                  <span className="text-[10px] uppercase font-bold tracking-widest text-[#DFBD76] block">
                    Current Angle View
                  </span>
                  <p className="font-serif font-bold text-sm sm:text-base drop-shadow-md truncate">
                    {ANGLE_LABELS[selectedImageIdx] || `View Angle ${selectedImageIdx + 1}`}
                  </p>
                </div>

                {/* Crop & Resize Photo Button for Admin/Staff */}
                {isStaffOrAdmin && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setIsPhotoCropModalOpen(true);
                    }}
                    className="absolute bottom-4 right-16 p-2.5 rounded-full bg-black/60 hover:bg-[#DFBD76] text-[#DFBD76] hover:text-stone-950 backdrop-blur-md border border-[#DFBD76]/40 transition-all active:scale-95 shadow-lg cursor-pointer"
                    title="Crop & Resize Photo (Laptop & Mobile)"
                  >
                    <Crop className="w-4 h-4" />
                  </button>
                )}

                {/* Fullscreen Zoom Lightbox Button */}
                <button
                  onClick={() => setLightboxImageIdx(selectedImageIdx)}
                  className="absolute bottom-4 right-4 p-2.5 rounded-full bg-black/60 hover:bg-[#084C42] text-white backdrop-blur-md border border-white/20 transition-all active:scale-95 shadow-lg"
                  title="Open Fullscreen Lightbox"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>

                {/* Previous / Next Arrow Controls */}
                {safeImages.length > 1 && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePrevImage();
                      }}
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center transition-all backdrop-blur-md shadow-md active:scale-90"
                      title="Previous Photo"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNextImage();
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/50 hover:bg-black/80 text-white flex items-center justify-center transition-all backdrop-blur-md shadow-md active:scale-90"
                      title="Next Photo"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Micro-Thumbnail Strip Below Main Photo */}
            {safeImages.length > 1 && (
              <div className="flex items-center gap-2.5 overflow-x-auto pb-1 custom-scrollbar">
                {safeImages.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`relative w-20 h-24 rounded-2xl overflow-hidden border-2 flex-shrink-0 transition-all shadow-sm ${
                      selectedImageIdx === idx
                        ? 'border-[#084C42] dark:border-[#DFBD76] ring-2 ring-[#DFBD76]/50 scale-105 opacity-100'
                        : 'border-[#EADFC9] dark:border-[#1A3E38] opacity-60 hover:opacity-100 hover:border-[#DFBD76]'
                    }`}
                  >
                    <img src={img} alt="" className="w-full h-full object-cover" />
                    <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-black/75 text-white">
                      #{idx + 1}
                    </span>
                  </button>
                ))}
              </div>
            )}

          </div>

          {/* Right Column: Choli Details & Rent Info (5 Cols) */}
          <div className="lg:col-span-5 space-y-6">
            
            {/* Title & Metadata Card */}
            <div className="bg-white dark:bg-[#072622] p-5 sm:p-6 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-[#084C42]/10 dark:bg-[#DFBD76]/15 text-[#084C42] dark:text-[#DFBD76]">
                  ✨ Authentic Designer Atelier
                </span>
                <div className="flex items-center gap-1.5">
                  <a
                    href={choli.instagramUrl || APP_CONFIG.DEFAULT_INSTAGRAM_PROFILE}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openInstagram(choli.instagramUrl || APP_CONFIG.DEFAULT_INSTAGRAM_PROFILE, e)}
                    className="p-1.5 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-pink-500 hover:bg-pink-50 dark:hover:bg-pink-950/30 bg-[#FAF8F5] dark:bg-[#041A17] text-pink-600 dark:text-pink-400 transition-colors flex items-center justify-center"
                    title="Open in Instagram App"
                    aria-label="Open in Instagram App"
                  >
                    <InstagramIcon sx={{ fontSize: 16 }} />
                  </a>
                  {/* Share option (Available for all visitors: App Share on Mobile / Link Download on Laptop) */}
                  <button
                    onClick={() => shareCholiLink(choli)}
                    className="p-1.5 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] hover:bg-[#FAF8F5] dark:hover:bg-[#041A17] text-stone-500 hover:text-[#084C42] dark:hover:text-[#DFBD76] transition-colors"
                    title="Share Outfit (Share in Apps / Download Link)"
                    aria-label="Share Outfit"
                  >
                    <Share2 className="w-4 h-4 text-[#15803D]" />
                  </button>
                </div>
              </div>

              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#1C1917] dark:text-[#FAF6EC] leading-tight">
                {choli.name}
              </h1>

              {/* Staff / Admin Live Garment Status Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38]">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium text-[#78716C] dark:text-[#9BB5AF]">Garment Status:</span>
                  <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                    choli.status === 'AT_DRY_CLEANER'
                      ? 'bg-sky-100 text-sky-800 dark:bg-sky-950/50 dark:text-sky-300 border border-sky-300 dark:border-sky-800'
                      : choli.status === 'IN_ALTERATION'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                      : choli.status === 'RENTED'
                      ? 'bg-[#084C42]/10 text-[#084C42] dark:bg-[#DFBD76]/15 dark:text-[#DFBD76] border border-[#084C42]/30 dark:border-[#DFBD76]/40'
                      : choli.status === 'RETIRED'
                      ? 'bg-stone-100 text-stone-700 dark:bg-stone-800 dark:text-stone-300 border border-stone-300 dark:border-stone-700'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800'
                  }`}>
                    {choli.status === 'AT_DRY_CLEANER' ? (
                      <>
                        <Waves className="w-3.5 h-3.5 text-sky-600" />
                        <span>In Dry Cleaning</span>
                      </>
                    ) : choli.status === 'IN_ALTERATION' ? (
                      <>
                        <Scissors className="w-3.5 h-3.5 text-amber-600" />
                        <span>Under Alteration</span>
                      </>
                    ) : choli.status === 'RENTED' ? (
                      <>
                        <ShoppingBag className="w-3.5 h-3.5 text-[#DFBD76]" />
                        <span>Currently Rented</span>
                      </>
                    ) : choli.status === 'RETIRED' ? (
                      <>
                        <Archive className="w-3.5 h-3.5 text-stone-500" />
                        <span>Archived</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Ready & Available</span>
                      </>
                    )}
                  </span>
                </div>

                {isStaffOrAdmin && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsStatusModalOpen(true)}
                      className="py-1 px-3 rounded-xl bg-gradient-to-r from-[#084C42] to-[#0D6357] hover:opacity-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                      title="Staff: Update choli status (Cleaning, Alteration, etc.)"
                    >
                      <Shirt className="w-3.5 h-3.5 text-[#DFBD76]" />
                      <span>Update Status</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsEditModalOpen(true)}
                      className="py-1 px-3 rounded-xl border border-[#DFBD76]/50 bg-[#DFBD76]/10 hover:bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76] font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                      title="Edit choli photos, specs, and details"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Choli</span>
                    </button>

                    <Link
                      href={`/choli/${choli._id}/orders`}
                      className="py-1 px-3 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5] dark:bg-[#041A17] hover:border-[#DFBD76] text-[#084C42] dark:text-[#DFBD76] font-bold text-xs flex items-center gap-1.5 shadow-sm active:scale-95 transition-all"
                      title="View all orders for this choli"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 text-[#DFBD76]" />
                      <span>View Orders</span>
                    </Link>
                  </div>
                )}
              </div>

              <p className="text-xs text-[#78716C] dark:text-[#9BB5AF] leading-relaxed">
                {choli.description}
              </p>

              {/* Choli Specifications Grid */}
              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-[#EADFC9]/60 dark:border-[#1A3E38]">
                <div className="p-2.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/70 dark:border-[#1A3E38]">
                  <span className="text-[10px] uppercase font-bold text-[#78716C] dark:text-[#9BB5AF] block">
                    Color & Palette
                  </span>
                  <span className="font-bold text-xs text-[#1C1917] dark:text-[#FAF6EC]">
                    {choli.color}
                  </span>
                </div>

                <div className="p-2.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/70 dark:border-[#1A3E38]">
                  <span className="text-[10px] uppercase font-bold text-[#78716C] dark:text-[#9BB5AF] block">
                    Fabric & Craft
                  </span>
                  <span className="font-bold text-xs text-[#1C1917] dark:text-[#FAF6EC] truncate block">
                    {choli.fabric}
                  </span>
                </div>

                <div className="p-2.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/70 dark:border-[#1A3E38]">
                  <span className="text-[10px] uppercase font-bold text-[#78716C] dark:text-[#9BB5AF] block">
                    Blouse Sizing
                  </span>
                  <span className="font-bold text-xs text-[#084C42] dark:text-[#DFBD76]">
                    {choli.blouseSize}
                  </span>
                </div>

                <div className="p-2.5 rounded-2xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9]/70 dark:border-[#1A3E38]">
                  <span className="text-[10px] uppercase font-bold text-[#78716C] dark:text-[#9BB5AF] block">
                    Skirt Flare Length
                  </span>
                  <span className="font-bold text-xs text-[#1C1917] dark:text-[#FAF6EC]">
                    {choli.skirtLength} inches
                  </span>
                </div>
              </div>

              {/* Turnaround Guidelines */}
              <div className="flex items-center gap-2 p-2.5 rounded-2xl bg-[#DFBD76]/15 border border-[#DFBD76]/40 text-xs text-[#084C42] dark:text-[#DFBD76]">
                <Scissors className="w-4 h-4 flex-shrink-0" />
                <span className="text-[11px] font-medium">
                  Custom in-house alteration available • ±{choli.bufferDaysBefore}/{choli.bufferDaysAfter} days turnaround buffer
                </span>
              </div>
            </div>

            {/* Rent Information & Pricing Box */}
            <div className="bg-gradient-to-br from-white via-[#FAF8F5] to-white dark:from-[#072622] dark:via-[#041A17] dark:to-[#072622] p-5 sm:p-6 rounded-3xl border-2 border-[#DFBD76] shadow-md space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#EADFC9] dark:border-[#1A3E38]">
                <span className="text-xs font-bold uppercase tracking-wider text-[#084C42] dark:text-[#DFBD76]">
                  💎 Rental Tariff & Terms
                </span>
                <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                  Event Rental Window
                </span>
              </div>

              {/* Rates Breakdown */}
              <div className={`grid ${currentUser ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                <div className={`p-4 rounded-2xl bg-white dark:bg-[#072622] border border-[#EADFC9] dark:border-[#1A3E38] ${!currentUser ? 'text-center' : ''}`}>
                  <span className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] block uppercase font-bold tracking-wider mb-1">
                    Rent per Event
                  </span>
                  <div className="font-serif font-bold text-2xl sm:text-3xl text-[#084C42] dark:text-[#DFBD76]">
                    ₹{(choli.rentalPricePerEvent ?? 0).toLocaleString('en-IN')}
                  </div>
                  <span className="text-[11px] text-[#78716C] dark:text-[#9BB5AF] block mt-1">Full event access</span>
                </div>

                {/* Refundable Security Deposit (Strictly logged-in users only) */}
                {currentUser && (
                  <div className="p-3.5 rounded-2xl bg-white dark:bg-[#072622] border border-[#EADFC9] dark:border-[#1A3E38]">
                    <span className="text-[10px] text-[#78716C] dark:text-[#9BB5AF] block uppercase font-semibold">
                      Security Deposit
                    </span>
                    <div className="font-serif font-bold text-2xl text-[#1C1917] dark:text-[#FAF6EC]">
                      ₹{(choli.securityDeposit ?? 0).toLocaleString('en-IN')}
                    </div>
                    <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold block">
                      100% Refundable
                    </span>
                  </div>
                )}
              </div>

              {(choli.dryCleaningFee ?? 0) > 0 && (
                <div className="flex items-center justify-between text-xs px-1 text-[#78716C] dark:text-[#9BB5AF]">
                  <span>Professional Dry Cleaning & Sanitization:</span>
                  <strong className="text-[#1C1917] dark:text-[#FAF6EC]">₹{(choli.dryCleaningFee ?? 0).toLocaleString('en-IN')}</strong>
                </div>
              )}

              {/* Instant Real-Time Date Availability Checker (MUI DatePicker) - Strictly logged-in users only */}
              {currentUser && (
                <div className="pt-2 space-y-2 border-t border-[#EADFC9]/60 dark:border-[#1A3E38]">
                  <label className="font-bold text-xs text-[#1C1917] dark:text-[#FAF6EC] flex items-center justify-between">
                    <span className="flex items-center gap-1.5">
                      <CalendarIcon className="w-3.5 h-3.5 text-[#DFBD76]" />
                      <span>Check Date Availability:</span>
                    </span>
                    {checkEventDate && (
                      <button
                        onClick={() => setCheckEventDate('')}
                        className="text-[10px] text-[#78716C] underline hover:text-[#084C42] dark:hover:text-[#DFBD76]"
                      >
                        Clear
                      </button>
                    )}
                  </label>

                  <div className="rounded-2xl bg-white dark:bg-[#0A2E28] border border-[#DFBD76] p-1.5 shadow-sm">
                    <BoutiqueDatePicker
                      value={checkEventDate ? dayjs(checkEventDate) : null}
                      onChange={(newValue: Dayjs | null) => {
                        setCheckEventDate(newValue && newValue.isValid() ? newValue.format('YYYY-MM-DD') : '');
                      }}
                      placeholder="Select Event Date"
                      clearableAction
                      textFieldSx={{ px: 1 }}
                      inputSx={{
                        fontSize: '0.8125rem',
                        fontWeight: 700,
                        color: isDark ? '#DFBD76' : '#084C42',
                      }}
                    />
                  </div>

                  {checkEventDate && (
                    <div>
                      {choli.status === 'AT_DRY_CLEANER' ? (
                        <div className="p-3 rounded-2xl bg-sky-50 dark:bg-sky-950/30 border border-sky-300 dark:border-sky-800 text-sky-800 dark:text-sky-300 text-xs flex items-center gap-2 font-semibold">
                          <Waves className="w-4 h-4 text-sky-600 flex-shrink-0" />
                          <span>This choli is currently at the dry cleaner and cannot be booked.</span>
                        </div>
                      ) : choli.status === 'IN_ALTERATION' ? (
                        <div className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300 text-xs flex items-center gap-2 font-semibold">
                          <Scissors className="w-4 h-4 text-amber-600 flex-shrink-0" />
                          <span>This choli is under alteration with the master tailor and cannot be booked.</span>
                        </div>
                      ) : choli.status === 'RETIRED' ? (
                        <div className="p-3 rounded-2xl bg-stone-100 dark:bg-stone-800 border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300 text-xs flex items-center gap-2 font-semibold">
                          <Archive className="w-4 h-4 text-stone-500 flex-shrink-0" />
                          <span>This choli is archived and unavailable for bookings.</span>
                        </div>
                      ) : !conflictingBooking ? (
                        <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2 font-semibold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                          <span>100% Available on {new Date(checkEventDate).toDateString()}! Ready to reserve.</span>
                        </div>
                      ) : (
                        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-950/30 border border-red-300 dark:border-red-800 text-red-800 dark:text-red-300 text-xs flex items-center gap-2 font-semibold">
                          <XCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
                          <span>Already booked on {new Date(checkEventDate).toDateString()}. Please pick another date!</span>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Action Buttons Section with Clear Hierarchy & Section Spacing */}
              <div className="pt-3 border-t border-[#EADFC9]/70 dark:border-[#1A3E38] space-y-4">
                {/* 1. Customer Primary Booking Action (Strictly logged-in users only) */}
                {currentUser && (
                  <div>
                    {choli.status === 'AT_DRY_CLEANER' ? (
                      <Button
                        fullWidth
                        variant="contained"
                        onClick={() => isStaffOrAdmin ? setIsStatusModalOpen(true) : undefined}
                        sx={{
                          borderRadius: '16px',
                          py: 1.5,
                          fontSize: '0.875rem',
                          fontWeight: 800,
                          letterSpacing: '0.01em',
                          backgroundColor: '#e0f2fe !important',
                          color: '#0369a1 !important',
                          border: '1px solid #7dd3fc',
                          cursor: isStaffOrAdmin ? 'pointer' : 'not-allowed',
                        }}
                      >
                        🧺 At Dry Cleaner {isStaffOrAdmin ? '— Click to Update' : '— Cannot Be Booked'}
                      </Button>
                    ) : choli.status === 'IN_ALTERATION' ? (
                      <Button
                        fullWidth
                        variant="contained"
                        onClick={() => isStaffOrAdmin ? setIsStatusModalOpen(true) : undefined}
                        sx={{
                          borderRadius: '16px',
                          py: 1.5,
                          fontSize: '0.875rem',
                          fontWeight: 800,
                          letterSpacing: '0.01em',
                          backgroundColor: '#fef3c7 !important',
                          color: '#92400e !important',
                          border: '1px solid #fcd34d',
                          cursor: isStaffOrAdmin ? 'pointer' : 'not-allowed',
                        }}
                      >
                        🪡 Under Alteration {isStaffOrAdmin ? '— Click to Update' : '— Cannot Be Booked'}
                      </Button>
                    ) : choli.status === 'RETIRED' ? (
                      <Button
                        fullWidth
                        variant="contained"
                        onClick={() => isStaffOrAdmin ? setIsStatusModalOpen(true) : undefined}
                        sx={{
                          borderRadius: '16px',
                          py: 1.5,
                          fontSize: '0.875rem',
                          fontWeight: 800,
                          letterSpacing: '0.01em',
                          backgroundColor: '#f5f5f4 !important',
                          color: '#57534e !important',
                          border: '1px solid #d6d3d1',
                          cursor: isStaffOrAdmin ? 'pointer' : 'not-allowed',
                        }}
                      >
                        📦 Archived {isStaffOrAdmin ? '— Click to Update' : '— Cannot Be Booked'}
                      </Button>
                    ) : (
                      <Button
                        fullWidth
                        variant="contained"
                        color="primary"
                        onClick={handleBookOutfit}
                        startIcon={<Sparkles style={{ width: 17, height: 17, color: '#DFBD76' }} />}
                        sx={{
                          borderRadius: '16px',
                          py: 1.5,
                          fontSize: '0.875rem',
                          fontWeight: 800,
                          letterSpacing: '0.01em',
                          boxShadow: '0 4px 16px rgba(8, 76, 66, 0.35)',
                        }}
                      >
                        Book / Reserve This Choli
                      </Button>
                    )}
                  </div>
                )}

                {/* 2. Staff / Admin Action Section (With Dedicated Margin Above & Below) */}
                {isStaffOrAdmin && (
                  <div className="my-5 pt-3.5 pb-3 px-3.5 rounded-2xl bg-[#084C42]/5 dark:bg-[#DFBD76]/5 border border-dashed border-[#DFBD76]/40 dark:border-[#DFBD76]/30 space-y-2.5">
                    <div className="flex items-center justify-between px-0.5">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-[#084C42] dark:text-[#DFBD76] flex items-center gap-1.5">
                        <Shirt className="w-3.5 h-3.5 text-[#DFBD76]" />
                        Staff Management Action
                      </span>
                      <span className="text-[9px] px-2 py-0.5 rounded-full font-bold bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76] border border-[#DFBD76]/30">
                        Internal Only
                      </span>
                    </div>

                    <Button
                      fullWidth
                      variant="outlined"
                      onClick={() => setIsStatusModalOpen(true)}
                      startIcon={<Shirt style={{ width: 16, height: 16, color: '#DFBD76' }} />}
                      sx={{
                        borderRadius: '14px',
                        py: 1.25,
                        fontSize: '0.8125rem',
                        fontWeight: 700,
                        borderColor: '#DFBD76',
                        color: isDark ? '#DFBD76' : '#084C42',
                        backgroundColor: isDark ? 'rgba(7, 38, 34, 0.6)' : '#ffffff',
                        '&:hover': {
                          borderColor: '#C5A059',
                          backgroundColor: isDark ? 'rgba(223, 189, 118, 0.12)' : 'rgba(8, 76, 66, 0.05)',
                        },
                      }}
                    >
                      Staff Action: Update Outfit Status
                    </Button>
                  </div>
                )}

                {/* 3. Customer Direct Inquiries & Social Connections Section */}
                <div className="space-y-3 pt-1">
                  <div className={`grid ${currentUser ? 'grid-cols-2' : 'grid-cols-1'} gap-3`}>
                    <Button
                      variant="outlined"
                      onClick={handleWhatsAppInquiry}
                      startIcon={<MessageCircle style={{ width: 15, height: 15, color: '#15803D' }} />}
                      sx={{
                        borderRadius: '14px',
                        py: 1.1,
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        borderColor: isDark ? '#1A3E38' : '#EADFC9',
                        color: isDark ? '#4ADE80' : '#15803D',
                        bgcolor: isDark ? '#072622' : '#FAF8F5',
                        '&:hover': {
                          borderColor: '#15803D',
                          bgcolor: isDark ? '#0A2E28' : 'rgba(21, 128, 61, 0.08)',
                        },
                      }}
                    >
                      WhatsApp
                    </Button>

                    {currentUser && (
                      <Button
                        variant="outlined"
                        onClick={() => setIsQrModalOpen(true)}
                        startIcon={<QrCode style={{ width: 15, height: 15, color: '#DFBD76' }} />}
                        sx={{
                          borderRadius: '14px',
                          py: 1.1,
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          borderColor: isDark ? '#1A3E38' : '#EADFC9',
                          color: isDark ? '#DFBD76' : '#084C42',
                          bgcolor: isDark ? '#072622' : '#FAF8F5',
                          '&:hover': {
                            borderColor: '#DFBD76',
                            bgcolor: isDark ? '#0A2E28' : 'rgba(223, 189, 118, 0.08)',
                          },
                        }}
                      >
                        Choli QR
                      </Button>
                    )}
                  </div>

                  {/* Dedicated Open in Instagram App Button */}
                  <Button
                    fullWidth
                    variant="outlined"
                    component="a"
                    href={choli.instagramUrl || APP_CONFIG.DEFAULT_INSTAGRAM_PROFILE}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e: React.MouseEvent) => openInstagram(choli.instagramUrl || APP_CONFIG.DEFAULT_INSTAGRAM_PROFILE, e)}
                    startIcon={<InstagramIcon sx={{ fontSize: 18, color: '#E1306C' }} />}
                    sx={{
                      borderRadius: '14px',
                      py: 1.1,
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      borderColor: 'rgba(225, 48, 108, 0.35)',
                      color: isDark ? '#F472B6' : '#E1306C',
                      bgcolor: isDark ? '#072622' : '#FAF8F5',
                      '&:hover': {
                        borderColor: '#E1306C',
                        bgcolor: 'rgba(225, 48, 108, 0.08)',
                      },
                    }}
                  >
                    Open in Instagram App
                  </Button>
                </div>
              </div>

            </div>

          </div>

        </div>

        {/* PROMINENT DEDICATED SECTION: ALL PHOTOS OF THIS CHOLI */}
        <section className="bg-white dark:bg-[#072622] p-5 sm:p-8 rounded-3xl border border-[#EADFC9] dark:border-[#1A3E38] shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#EADFC9]/60 dark:border-[#1A3E38]">
            <div>
              <div className="flex items-center gap-2">
                <Images className="w-5 h-5 text-[#084C42] dark:text-[#DFBD76]" />
                <h2 className="font-serif font-bold text-lg sm:text-xl text-[#1C1917] dark:text-[#FAF6EC]">
                  All Photos & Angles ({safeImages.length} High-Resolution Shots)
                </h2>
              </div>
              <p className="text-xs text-[#78716C] dark:text-[#9BB5AF] mt-0.5">
                Every craftsmanship angle of {choli.name} captured in ultra-detail. Tap any photo to enlarge in full screen.
              </p>
            </div>

            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#DFBD76]/15 text-[#084C42] dark:text-[#DFBD76] border border-[#DFBD76]/30 self-start sm:self-auto">
              <ZoomIn className="w-3.5 h-3.5" />
              <span>Click photo to expand</span>
            </span>
          </div>

          {/* Grid of ALL Choli Photos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {safeImages.map((img, idx) => {
              const isSelected = selectedImageIdx === idx;
              const label = ANGLE_LABELS[idx] || `Angle ${idx + 1}`;

              return (
                <div
                  key={idx}
                  onClick={() => {
                    setSelectedImageIdx(idx);
                    setLightboxImageIdx(idx);
                  }}
                  className={`group relative rounded-3xl overflow-hidden border-2 cursor-pointer transition-all duration-300 bg-[#FAF8F5] dark:bg-[#041A17] shadow-sm hover:shadow-xl ${
                    isSelected
                      ? 'border-[#084C42] dark:border-[#DFBD76] ring-2 ring-[#DFBD76]/50'
                      : 'border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76]'
                  }`}
                >
                  {/* Photo Container */}
                  <div className="aspect-[3/4] w-full overflow-hidden relative">
                    <img
                      src={img}
                      alt={`${choli.name} - ${label}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                    />

                    {/* Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent opacity-80 group-hover:opacity-90 transition-opacity" />

                    {/* Angle Number Badge */}
                    <div className="absolute top-3 left-3 px-2.5 py-0.5 rounded-full text-[10px] font-bold font-mono bg-black/70 text-white backdrop-blur-md border border-white/20">
                      Shot #{idx + 1}
                    </div>

                    {/* Expand Icon */}
                    <div className="absolute top-3 right-3 p-1.5 rounded-full bg-black/60 text-white opacity-0 group-hover:opacity-100 transition-opacity backdrop-blur-sm">
                      <Maximize2 className="w-3.5 h-3.5" />
                    </div>

                    {/* Bottom Caption & Label */}
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <span className="text-[10px] uppercase font-bold text-[#DFBD76] block tracking-wider">
                        Angle {idx + 1}
                      </span>
                      <p className="font-serif font-bold text-xs sm:text-sm drop-shadow-sm leading-tight">
                        {label}
                      </p>
                    </div>
                  </div>

                  {/* Quick Select Bar */}
                  <div className="p-2.5 flex items-center justify-between text-xs bg-white dark:bg-[#041A17] border-t border-[#EADFC9]/60 dark:border-[#1A3E38]">
                    <span className="text-[11px] text-[#78716C] dark:text-[#9BB5AF]">
                      {isSelected ? '✨ Active View' : 'Tap to View'}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedImageIdx(idx);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-[11px] font-bold text-[#084C42] dark:text-[#DFBD76] hover:underline"
                    >
                      Set as Hero ↑
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

      </main>

      {/* QR Code Modal for Printing Hang-Tag */}
      {isQrModalOpen && (
        <CholiQrModal
          choli={choli}
          isOpen={isQrModalOpen}
          onClose={() => setIsQrModalOpen(false)}
        />
      )}

      {/* Staff / Admin Update Status Modal */}
      {choli && (
        <UpdateStatusModal
          choli={choli}
          isOpen={isStatusModalOpen}
          onClose={() => setIsStatusModalOpen(false)}
          onStatusUpdated={(updated) => setRemoteCholi(updated)}
        />
      )}

      {/* Interactive Multi-Photo Fullscreen Lightbox */}
      {lightboxImageIdx !== null && (
        <div
          className="fixed inset-0 z-[9999] bg-black/95 backdrop-blur-xl flex flex-col justify-between p-4 sm:p-6 select-none animate-in fade-in duration-200"
          onClick={() => setLightboxImageIdx(null)}
        >
          {/* Top Bar inside Lightbox */}
          <div 
            className="flex items-center justify-between text-white max-w-6xl w-full mx-auto pb-3 border-b border-white/10 z-10"
            onClick={(e) => e.stopPropagation()}
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-[#DFBD76] text-[#041A17]">
                  {choli.sku}
                </span>
                <h3 className="font-serif font-bold text-sm sm:text-base text-white truncate max-w-xs sm:max-w-md">
                  {choli.name}
                </h3>
              </div>
              <span className="text-xs text-white/70">
                {ANGLE_LABELS[lightboxImageIdx] || 'Angle'} • Shot {lightboxImageIdx + 1} of {safeImages.length}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden sm:inline text-xs text-white/50">
                Use ← / → keys to navigate • ESC to close
              </span>
              <button
                onClick={() => setLightboxImageIdx(null)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/25 text-white transition-colors"
                title="Close Fullscreen View (Esc)"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Center Main High-Res Lightbox Image with Touch Gesture Navigation */}
          <div 
            className="relative flex-1 flex items-center justify-center py-2 max-w-5xl w-full mx-auto select-none touch-pan-y"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={handleLbTouchStart}
            onTouchEnd={handleLbTouchEnd}
          >
            <img
              src={safeImages[lightboxImageIdx]}
              alt={`${choli.name} Fullscreen Shot ${lightboxImageIdx + 1}`}
              className="max-h-[75dvh] max-w-full rounded-2xl object-contain shadow-2xl border border-white/10"
            />

            {/* Left & Right Lightbox Arrows */}
            {safeImages.length > 1 && (
              <>
                <button
                  onClick={() => setLightboxImageIdx((prev) => (prev === null ? 0 : (prev === 0 ? safeImages.length - 1 : prev - 1)))}
                  className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/60 hover:bg-[#084C42] border border-white/20 text-white flex items-center justify-center transition-all shadow-xl active:scale-95"
                  title="Previous Angle"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  onClick={() => setLightboxImageIdx((prev) => (prev === null ? 0 : (prev + 1) % safeImages.length))}
                  className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/60 hover:bg-[#084C42] border border-white/20 text-white flex items-center justify-center transition-all shadow-xl active:scale-95"
                  title="Next Angle"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}
          </div>

          {/* Bottom Thumbnails Strip in Lightbox */}
          {safeImages.length > 1 && (
            <div 
              className="max-w-xl mx-auto w-full flex items-center justify-center gap-2 overflow-x-auto pt-2 z-10"
              onClick={(e) => e.stopPropagation()}
            >
              {safeImages.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setLightboxImageIdx(idx)}
                  className={`w-14 h-16 rounded-xl overflow-hidden border-2 flex-shrink-0 transition-all ${
                    lightboxImageIdx === idx
                      ? 'border-[#DFBD76] scale-110 shadow-lg shadow-[#DFBD76]/30'
                      : 'border-white/20 opacity-50 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Floating Global Modals */}
      <BookingModal />
      <AuthModal />
      {choli && (
        <AddCholiModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          choliToEdit={choli}
        />
      )}

      {/* Photo Crop & Resize Modal for Existing Outfit */}
      <ImageCropperModal
        isOpen={isPhotoCropModalOpen}
        onClose={() => setIsPhotoCropModalOpen(false)}
        imageUrl={safeImages[selectedImageIdx]}
        editingIndex={selectedImageIdx}
        onCropSave={handleSaveDetailCrop}
      />

    </div>
  );
}
