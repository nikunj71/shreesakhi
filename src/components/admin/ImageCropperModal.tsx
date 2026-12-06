'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { 
  Crop, 
  ZoomIn, 
  ZoomOut, 
  RotateCw, 
  RotateCcw, 
  Check, 
  X, 
  Move, 
  Sparkles,
  Layers,
  ArrowRight,
  Smartphone,
  Laptop,
  Maximize2,
  CheckCircle2
} from 'lucide-react';

export type AspectRatioType = '3:4' | '9:16' | '4:5' | '16:9' | '4:3' | '1:1';
export type DeviceFilter = 'all' | 'mobile' | 'laptop';

export interface AspectOption {
  label: string;
  value: AspectRatioType;
  ratio: number; // width / height
  device: 'mobile' | 'laptop' | 'universal';
  deviceLabel: string;
  badge: string;
  description: string;
}

export const ASPECT_OPTIONS: AspectOption[] = [
  // Mobile Presets
  {
    label: 'Mobile Portrait (3:4)',
    value: '3:4',
    ratio: 3 / 4,
    device: 'mobile',
    deviceLabel: 'Mobile',
    badge: 'Standard Choli Card',
    description: 'Recommended for smartphone showroom catalog & choli cards',
  },
  {
    label: 'Mobile Full / Story (9:16)',
    value: '9:16',
    ratio: 9 / 16,
    device: 'mobile',
    deviceLabel: 'Mobile',
    badge: 'Full Phone Screen',
    description: 'Tall vertical framing for smartphone screens & Instagram Stories',
  },
  {
    label: 'Mobile Feed (4:5)',
    value: '4:5',
    ratio: 4 / 5,
    device: 'mobile',
    deviceLabel: 'Mobile',
    badge: 'Social Feed',
    description: 'Optimized vertical ratio for mobile Instagram & showcase feeds',
  },

  // Laptop Presets
  {
    label: 'Laptop Widescreen (16:9)',
    value: '16:9',
    ratio: 16 / 9,
    device: 'laptop',
    deviceLabel: 'Laptop',
    badge: 'Widescreen Banner',
    description: 'Wide horizontal hero banner for laptop and computer monitors',
  },
  {
    label: 'Laptop Classic (4:3)',
    value: '4:3',
    ratio: 4 / 3,
    device: 'laptop',
    deviceLabel: 'Laptop',
    badge: 'Desktop Card',
    description: 'Standard landscape display for computer browsers & tablets',
  },

  // Universal
  {
    label: 'Universal Square (1:1)',
    value: '1:1',
    ratio: 1,
    device: 'universal',
    deviceLabel: 'Both',
    badge: 'Universal Grid',
    description: 'Square look that displays equally well on both mobile & laptop',
  },
];

export interface ImageCropperModalProps {
  isOpen: boolean;
  onClose: () => void;
  // Either a list of local Files to crop sequentially
  files?: File[];
  // Or a single image URL to re-crop an existing photo
  imageUrl?: string | null;
  // Callback when a cropped photo is produced
  onCropSave: (croppedFile: File, originalIndex?: number) => Promise<void> | void;
  // Callback when user wants to skip cropping and upload original
  onSkipCrop?: (originalFiles: File[]) => void;
  // Index of the image being edited if re-cropping existing photo
  editingIndex?: number;
}

export function ImageCropperModal({
  isOpen,
  onClose,
  files = [],
  imageUrl = null,
  onCropSave,
  onSkipCrop,
  editingIndex,
}: ImageCropperModalProps) {
  const [currentFileIndex, setCurrentFileIndex] = useState(0);
  const [deviceFilter, setDeviceFilter] = useState<DeviceFilter>('all');
  const [selectedAspect, setSelectedAspect] = useState<AspectRatioType>('3:4');
  const [previewDeviceMode, setPreviewDeviceMode] = useState<'mobile' | 'laptop'>('mobile');
  
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [imageLoaded, setImageLoaded] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);

  // Determine current active file or URL
  const currentFile = files.length > 0 ? files[currentFileIndex] : null;
  const isEditingExistingUrl = Boolean(imageUrl && !currentFile);
  const totalInQueue = files.length;
  const hasMultipleInQueue = totalInQueue > 1;

  // Load the current image source with CORS-safe blob loading for remote URLs, and reset filters/transforms when closed
  useEffect(() => {
    if (!isOpen) {
      setCurrentFileIndex(0);
      setDeviceFilter('all');
      setSelectedAspect('3:4');
      setPreviewDeviceMode('mobile');
      setZoom(1);
      setRotation(0);
      setPan({ x: 0, y: 0 });
      setIsDragging(false);
      setImageSrc(null);
      setImageLoaded(false);
      setIsProcessing(false);
      return;
    }

    setImageLoaded(false);
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });

    if (currentFile) {
      const reader = new FileReader();
      reader.onload = () => {
        setImageSrc(reader.result as string);
      };
      reader.readAsDataURL(currentFile);
    } else if (imageUrl) {
      // Load remote image via blob to avoid canvas tainting
      fetch(imageUrl, { mode: 'cors' })
        .then((res) => {
          if (!res.ok) throw new Error('Fetch failed');
          return res.blob();
        })
        .then((blob) => {
          const objectUrl = URL.createObjectURL(blob);
          setImageSrc(objectUrl);
        })
        .catch(() => {
          // Fallback to direct URL
          setImageSrc(imageUrl);
        });
    } else {
      setImageSrc(null);
    }
  }, [isOpen, currentFile, imageUrl, currentFileIndex]);

  // Reset transforms
  const resetTransform = () => {
    setZoom(1);
    setRotation(0);
    setPan({ x: 0, y: 0 });
  };

  // Rotate 90 degrees clockwise
  const handleRotate = () => {
    setRotation((prev) => (prev + 90) % 360);
  };

  // Mouse / Touch handlers for panning
  const handlePointerDown = (clientX: number, clientY: number) => {
    setIsDragging(true);
    setDragStart({ x: clientX - pan.x, y: clientY - pan.y });
  };

  const handlePointerMove = (clientX: number, clientY: number) => {
    if (!isDragging) return;
    setPan({
      x: clientX - dragStart.x,
      y: clientY - dragStart.y,
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  // Wheel zoom
  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY * -0.002;
    setZoom((prev) => Math.min(Math.max(1, prev + delta), 3.5));
  };

  // Compute crop box size in UI pixels
  const activeAspectObj = ASPECT_OPTIONS.find((a) => a.value === selectedAspect) || ASPECT_OPTIONS[0];
  const activeAspect = activeAspectObj.ratio;

  // Adapt container constraints based on aspect ratio
  const maxBoxWidth = activeAspect > 1.2 ? 380 : 300;
  const maxBoxHeight = 360;
  let boxWidth = maxBoxWidth;
  let boxHeight = Math.round(boxWidth / activeAspect);

  if (boxHeight > maxBoxHeight) {
    boxHeight = maxBoxHeight;
    boxWidth = Math.round(boxHeight * activeAspect);
  }

  // Filtered aspect options based on device tab
  const displayedAspects = ASPECT_OPTIONS.filter((opt) => {
    if (deviceFilter === 'all') return true;
    if (deviceFilter === 'mobile') return opt.device === 'mobile' || opt.device === 'universal';
    if (deviceFilter === 'laptop') return opt.device === 'laptop' || opt.device === 'universal';
    return true;
  });

  // Generate cropped output canvas
  const generateCroppedBlob = useCallback(async (): Promise<File | null> => {
    const img = imgRef.current;
    if (!img) return null;

    // Target export resolution (e.g. 1200px width for crystal clear boutique display)
    const exportWidth = activeAspect > 1 ? 1600 : 1200;
    const exportHeight = Math.round(exportWidth / activeAspect);

    const canvas = document.createElement('canvas');
    canvas.width = exportWidth;
    canvas.height = exportHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // Fill clean white background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, exportWidth, exportHeight);

    const isRotated90 = rotation % 180 !== 0;
    const apparentWidth = isRotated90 ? img.naturalHeight : img.naturalWidth;
    const apparentHeight = isRotated90 ? img.naturalWidth : img.naturalHeight;

    const baseScale = Math.max(boxWidth / apparentWidth, boxHeight / apparentHeight);
    const ratio = exportWidth / boxWidth;

    // Apply translations & rotation matching the viewport
    ctx.save();
    ctx.translate(exportWidth / 2 + pan.x * ratio, exportHeight / 2 + pan.y * ratio);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.scale(zoom * baseScale * ratio, zoom * baseScale * ratio);

    ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
    ctx.restore();

    return new Promise((resolve) => {
      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          const baseName = currentFile
            ? currentFile.name.replace(/\.[^/.]+$/, '')
            : `choli_${Date.now()}`;
          const fileName = `cropped_${selectedAspect.replace(':', 'x')}_${baseName}.jpg`;
          const croppedFile = new File([blob], fileName, { type: 'image/jpeg' });
          resolve(croppedFile);
        },
        'image/jpeg',
        0.92
      );
    });
  }, [activeAspect, boxHeight, boxWidth, currentFile, pan.x, pan.y, rotation, selectedAspect, zoom]);

  // Handle Save / Next
  const handleApplyCrop = async () => {
    try {
      setIsProcessing(true);
      const croppedFile = await generateCroppedBlob();
      if (!croppedFile) {
        throw new Error('Could not process image crop.');
      }

      await onCropSave(croppedFile, editingIndex);

      // If more files remain in the queue, advance to next
      if (currentFileIndex < totalInQueue - 1) {
        setCurrentFileIndex((prev) => prev + 1);
      } else {
        onClose();
        setCurrentFileIndex(0);
      }
    } catch (err: any) {
      console.error('Crop error:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  // Skip current photo (use original without crop)
  const handleSkipCurrent = async () => {
    if (currentFile) {
      await onCropSave(currentFile, editingIndex);
    }
    if (currentFileIndex < totalInQueue - 1) {
      setCurrentFileIndex((prev) => prev + 1);
    } else {
      onClose();
      setCurrentFileIndex(0);
    }
  };

  // Skip all photos (upload originals directly)
  const handleSkipAll = () => {
    if (onSkipCrop && files.length > 0) {
      onSkipCrop(files);
    }
    onClose();
    setCurrentFileIndex(0);
  };

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[99999] bg-black/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 select-none animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div 
        className="w-full max-w-2xl bg-white dark:bg-[#072622] rounded-3xl border border-[#DFBD76]/50 shadow-2xl flex flex-col overflow-hidden text-[#1C1917] dark:text-[#FAF6EC]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header with Title and Mode indicator */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5] dark:bg-[#041A17]/80">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#084C42] dark:bg-[#DFBD76]/20 border border-[#DFBD76]/40 flex items-center justify-center text-[#DFBD76]">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-serif font-bold text-sm sm:text-base text-[#084C42] dark:text-[#DFBD76]">
                  {isEditingExistingUrl ? 'Edit & Re-Crop Existing Photo' : 'Crop & Frame Choli Photo'}
                </h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76] border border-[#DFBD76]/40">
                  Mobile & Laptop Sizing
                </span>
              </div>
              <p className="text-[11px] text-[#78716C] dark:text-[#9BB5AF]">
                {hasMultipleInQueue 
                  ? `Photo ${currentFileIndex + 1} of ${totalInQueue}: ${currentFile?.name || ''}`
                  : isEditingExistingUrl 
                  ? 'Adjust framing and aspect ratio for already uploaded catalog outfit'
                  : 'Adjust sizing for smartphone and laptop boutique display'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-[#78716C] dark:text-[#9BB5AF] hover:bg-[#EADFC9]/40 dark:hover:bg-[#1A3E38] transition-colors"
            title="Close Cropper"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Device Mode Switcher Bar: Mobile vs Laptop vs All */}
        <div className="px-5 py-2.5 bg-[#FAF8F5] dark:bg-[#041A17]/50 border-b border-[#EADFC9]/70 dark:border-[#1A3E38]/70 flex flex-wrap items-center justify-between gap-2">
          {/* Device Tabs */}
          <div className="flex items-center gap-1.5 p-1 rounded-2xl bg-white dark:bg-[#072622] border border-[#EADFC9] dark:border-[#1A3E38]">
            <button
              type="button"
              onClick={() => {
                setDeviceFilter('mobile');
                setSelectedAspect('3:4');
                setPreviewDeviceMode('mobile');
                resetTransform();
              }}
              className={`py-1 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                deviceFilter === 'mobile'
                  ? 'bg-[#084C42] text-[#FAF6EC] shadow-sm'
                  : 'text-[#78716C] dark:text-[#9BB5AF] hover:text-[#084C42] dark:hover:text-[#DFBD76]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>📱 Mobile Sizing</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDeviceFilter('laptop');
                setSelectedAspect('16:9');
                setPreviewDeviceMode('laptop');
                resetTransform();
              }}
              className={`py-1 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all ${
                deviceFilter === 'laptop'
                  ? 'bg-[#084C42] text-[#FAF6EC] shadow-sm'
                  : 'text-[#78716C] dark:text-[#9BB5AF] hover:text-[#084C42] dark:hover:text-[#DFBD76]'
              }`}
            >
              <Laptop className="w-3.5 h-3.5" />
              <span>💻 Laptop Sizing</span>
            </button>

            <button
              type="button"
              onClick={() => setDeviceFilter('all')}
              className={`py-1 px-2.5 rounded-xl text-xs font-semibold transition-all ${
                deviceFilter === 'all'
                  ? 'bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76] font-bold'
                  : 'text-[#78716C] dark:text-[#9BB5AF]'
              }`}
            >
              All Ratios
            </button>
          </div>

          {/* Quick Preview Frame Mode Switcher */}
          <div className="flex items-center gap-1 text-[11px] text-[#78716C] dark:text-[#9BB5AF]">
            <span className="font-medium">Device Frame:</span>
            <button
              type="button"
              onClick={() => setPreviewDeviceMode('mobile')}
              className={`p-1.5 rounded-lg border transition-all ${
                previewDeviceMode === 'mobile'
                  ? 'border-[#DFBD76] bg-[#DFBD76]/15 text-[#084C42] dark:text-[#DFBD76] font-bold'
                  : 'border-transparent text-stone-400 hover:text-stone-600'
              }`}
              title="Preview inside smartphone frame"
            >
              <Smartphone className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setPreviewDeviceMode('laptop')}
              className={`p-1.5 rounded-lg border transition-all ${
                previewDeviceMode === 'laptop'
                  ? 'border-[#DFBD76] bg-[#DFBD76]/15 text-[#084C42] dark:text-[#DFBD76] font-bold'
                  : 'border-transparent text-stone-400 hover:text-stone-600'
              }`}
              title="Preview inside laptop widescreen frame"
            >
              <Laptop className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Aspect Ratio Selector Pills */}
        <div className="px-5 py-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar border-b border-[#EADFC9]/60 dark:border-[#1A3E38]/60 bg-white dark:bg-[#072622]">
          <span className="text-[10px] font-bold text-[#78716C] dark:text-[#9BB5AF] uppercase tracking-wider flex-shrink-0 flex items-center gap-1">
            <Layers className="w-3 h-3 text-[#DFBD76]" />
            Aspect Ratio:
          </span>
          {displayedAspects.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                setSelectedAspect(opt.value);
                setPreviewDeviceMode(opt.device === 'laptop' ? 'laptop' : 'mobile');
                resetTransform();
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                selectedAspect === opt.value
                  ? 'bg-[#084C42] text-[#FAF6EC] border border-[#DFBD76] shadow-sm'
                  : 'bg-[#FAF8F5] dark:bg-[#041A17] text-[#78716C] dark:text-[#9BB5AF] border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76]'
              }`}
              title={opt.description}
            >
              <span>{opt.label}</span>
              <span className={`text-[9px] px-1 py-0.2 rounded font-mono ${
                selectedAspect === opt.value
                  ? 'bg-[#DFBD76]/30 text-[#DFBD76]'
                  : 'bg-stone-200 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
              }`}>
                {opt.deviceLabel}
              </span>
            </button>
          ))}
        </div>

        {/* Viewport & Interactive Crop Window */}
        <div 
          ref={containerRef}
          className="relative bg-stone-950 flex items-center justify-center overflow-hidden min-h-[380px] sm:min-h-[410px] cursor-grab active:cursor-grabbing select-none"
          onWheel={handleWheel}
          onMouseDown={(e) => handlePointerDown(e.clientX, e.clientY)}
          onMouseMove={(e) => handlePointerMove(e.clientX, e.clientY)}
          onMouseUp={handlePointerUp}
          onMouseLeave={handlePointerUp}
          onTouchStart={(e) => {
            if (e.touches.length === 1) {
              handlePointerDown(e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onTouchMove={(e) => {
            if (e.touches.length === 1) {
              handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
            }
          }}
          onTouchEnd={handlePointerUp}
        >
          {/* Background Image rendered with current zoom, rotation, pan */}
          {imageSrc ? (
            <div
              className="absolute pointer-events-none transition-transform duration-75 ease-out"
              style={{
                transform: `translate(${pan.x}px, ${pan.y}px) rotate(${rotation}deg) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Crop preview"
                crossOrigin="anonymous"
                onLoad={() => setImageLoaded(true)}
                className="max-w-none max-h-none pointer-events-none"
                style={{
                  width: boxWidth,
                  height: 'auto',
                  minHeight: boxHeight,
                  objectFit: 'cover',
                }}
              />
            </div>
          ) : (
            <div className="text-stone-400 text-xs flex items-center gap-2">
              <Sparkles className="w-4 h-4 animate-spin text-[#DFBD76]" />
              <span>Loading photo into high-res cropper...</span>
            </div>
          )}

          {/* Semi-transparent Dimming Backdrop Mask */}
          <div className="absolute inset-0 pointer-events-none bg-black/60" />

          {/* Highlighted Crop Box Window with Device Frame Silhouettes */}
          <div 
            className={`relative pointer-events-none border-2 border-[#DFBD76] shadow-[0_0_0_9999px_rgba(0,0,0,0.65)] overflow-hidden transition-all duration-200 ${
              previewDeviceMode === 'mobile' ? 'rounded-2xl' : 'rounded-lg'
            }`}
            style={{
              width: boxWidth,
              height: boxHeight,
            }}
          >
            {/* Rule of Thirds Guidelines Grid */}
            <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
              <div className="border-r border-b border-white/25" />
              <div className="border-r border-b border-white/25" />
              <div className="border-b border-white/25" />

              <div className="border-r border-b border-white/25" />
              <div className="border-r border-b border-white/25" />
              <div className="border-b border-white/25" />

              <div className="border-r border-b border-white/25" />
              <div className="border-r border-b border-white/25" />
              <div />
            </div>

            {/* Corner Bracket Accents in Gold */}
            <div className="absolute top-0 left-0 w-3.5 h-3.5 border-t-2 border-l-2 border-[#DFBD76]" />
            <div className="absolute top-0 right-0 w-3.5 h-3.5 border-t-2 border-r-2 border-[#DFBD76]" />
            <div className="absolute bottom-0 left-0 w-3.5 h-3.5 border-b-2 border-l-2 border-[#DFBD76]" />
            <div className="absolute bottom-0 right-0 w-3.5 h-3.5 border-b-2 border-r-2 border-[#DFBD76]" />

            {/* Simulated Phone Speaker Notch for Mobile Preview */}
            {previewDeviceMode === 'mobile' && (
              <div className="absolute top-1.5 left-1/2 -translate-x-1/2 w-12 h-1 bg-white/40 rounded-full pointer-events-none" />
            )}

            {/* Simulated Laptop Top Cam for Laptop Preview */}
            {previewDeviceMode === 'laptop' && (
              <div className="absolute top-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-white/40 rounded-full pointer-events-none" />
            )}

            {/* Center Crosshair Anchor */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-[#DFBD76]/80 pointer-events-none" />

            {/* Current Active Badge Overlay */}
            <div className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md text-[9px] font-bold text-[#DFBD76] border border-[#DFBD76]/30">
              {activeAspectObj.badge}
            </div>
          </div>

          {/* Interactive Instruction Pill */}
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full bg-black/80 backdrop-blur-md border border-white/10 text-[10px] text-white/90 flex items-center gap-1.5 pointer-events-none shadow-lg whitespace-nowrap">
            <Move className="w-3 h-3 text-[#DFBD76]" />
            <span>Drag photo to position • Scroll or slider to zoom</span>
          </div>
        </div>

        {/* Toolbar: Zoom Slider & Rotate */}
        <div className="px-5 py-3 border-t border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5] dark:bg-[#041A17] flex flex-wrap items-center justify-between gap-3">
          {/* Zoom Slider */}
          <div className="flex items-center gap-2.5 flex-1 min-w-[200px]">
            <button
              type="button"
              onClick={() => setZoom((prev) => Math.max(1, prev - 0.2))}
              className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-stone-800 text-[#78716C] dark:text-[#9BB5AF] transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <input
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="flex-1 accent-[#084C42] dark:accent-[#DFBD76] h-1.5 bg-stone-300 dark:bg-stone-700 rounded-lg cursor-pointer"
            />

            <button
              type="button"
              onClick={() => setZoom((prev) => Math.min(3, prev + 0.2))}
              className="p-1.5 rounded-lg hover:bg-stone-200 dark:hover:bg-stone-800 text-[#78716C] dark:text-[#9BB5AF] transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <span className="text-[11px] font-mono font-bold text-[#084C42] dark:text-[#DFBD76] w-12 text-right">
              {Math.round(zoom * 100)}%
            </span>
          </div>

          {/* Transform Quick Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRotate}
              className="py-1.5 px-3 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] bg-white dark:bg-[#072622] text-xs font-semibold text-[#1C1917] dark:text-[#FAF6EC] flex items-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
              title="Rotate 90 degrees clockwise"
            >
              <RotateCw className="w-3.5 h-3.5 text-[#DFBD76]" />
              <span>Rotate</span>
            </button>

            <button
              type="button"
              onClick={resetTransform}
              className="py-1.5 px-3 rounded-xl border border-[#EADFC9] dark:border-[#1A3E38] hover:border-[#DFBD76] bg-white dark:bg-[#072622] text-xs font-semibold text-[#78716C] dark:text-[#9BB5AF] flex items-center gap-1.5 transition-all shadow-sm active:scale-95 cursor-pointer"
              title="Reset Zoom & Position"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Footer Action Buttons */}
        <div className="px-5 py-3.5 border-t border-[#EADFC9] dark:border-[#1A3E38] bg-white dark:bg-[#072622] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {hasMultipleInQueue && (
              <button
                type="button"
                onClick={handleSkipAll}
                className="py-2 px-3 rounded-xl text-xs font-bold text-[#78716C] dark:text-[#9BB5AF] hover:text-[#084C42] dark:hover:text-[#DFBD76] transition-colors cursor-pointer"
              >
                Upload All As-Is (Skip All)
              </button>
            )}
            {currentFile && (
              <button
                type="button"
                onClick={handleSkipCurrent}
                className="py-2 px-3 rounded-xl text-xs font-bold text-[#78716C] dark:text-[#9BB5AF] hover:bg-stone-100 dark:hover:bg-[#1A3E38] transition-colors cursor-pointer"
                title="Keep original uncropped file for this photo"
              >
                Skip This Photo
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-4 rounded-xl text-xs font-bold text-[#78716C] dark:text-[#9BB5AF] hover:bg-stone-100 dark:hover:bg-[#1A3E38] transition-colors cursor-pointer"
            >
              Cancel
            </button>

            <button
              type="button"
              onClick={handleApplyCrop}
              disabled={!imageLoaded || isProcessing}
              className="py-2.5 px-5 rounded-2xl bg-gradient-to-r from-[#084C42] to-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/50 text-xs font-bold shadow-md hover:opacity-95 flex items-center gap-2 transition-all active:scale-95 disabled:opacity-50 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <Sparkles className="w-4 h-4 animate-spin text-[#DFBD76]" />
                  <span>Processing Crop...</span>
                </>
              ) : currentFileIndex < totalInQueue - 1 ? (
                <>
                  <span>Crop & Next Photo</span>
                  <ArrowRight className="w-4 h-4 text-[#DFBD76]" />
                </>
              ) : (
                <>
                  <Check className="w-4 h-4 text-[#DFBD76]" />
                  <span>
                    {isEditingExistingUrl 
                      ? `Save Photo (${activeAspectObj.deviceLabel} • ${selectedAspect})` 
                      : `Crop & Save (${activeAspectObj.deviceLabel} • ${selectedAspect})`}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
