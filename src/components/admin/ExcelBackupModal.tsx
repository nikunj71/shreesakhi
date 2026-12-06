'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useAppDispatch, useAppSelector } from '@/store/hooks';
import { fetchCholis } from '@/store/choliSlice';
import { fetchBookings } from '@/store/bookingSlice';
import { 
  exportCholisToExcel, 
  exportBookingsToExcel, 
  exportFullBackupToExcel 
} from '@/lib/excelExport';
import { parseExcelBackup, ParsedExcelBackupResult } from '@/lib/excelImport';
import { 
  FileSpreadsheet, 
  Download, 
  Upload, 
  Database, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  Sparkles, 
  Layers, 
  ClipboardList, 
  FileUp, 
  Loader2,
  RefreshCw
} from 'lucide-react';
import { toast } from 'sonner';

interface ExcelBackupModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ExcelBackupModal({ isOpen, onClose }: ExcelBackupModalProps) {
  const dispatch = useAppDispatch();
  const cholis = useAppSelector((state) => state.cholis.items);
  const bookings = useAppSelector((state) => state.bookings.items);
  const { currentUser } = useAppSelector((state) => state.auth);

  const [activeTab, setActiveTab] = useState<'export' | 'import'>('export');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [parsedData, setParsedData] = useState<ParsedExcelBackupResult | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetBackupModal = () => {
    setActiveTab('export');
    setSelectedFile(null);
    setIsParsing(false);
    setIsRestoring(false);
    setParsedData(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleClose = () => {
    resetBackupModal();
    onClose();
  };

  useEffect(() => {
    if (!isOpen) {
      resetBackupModal();
    }
  }, [isOpen]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        handleClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen]);

  if (!isOpen) return null;

  // Handle Export Actions
  const handleExportCholis = () => {
    try {
      exportCholisToExcel(cholis, currentUser?.role);
      toast.success('Cholis Inventory Excel downloaded successfully!');
    } catch (err: any) {
      toast.error('Failed to export Cholis Excel: ' + (err.message || ''));
    }
  };

  const handleExportBookings = () => {
    try {
      exportBookingsToExcel(bookings);
      toast.success('Bookings Register Excel downloaded successfully!');
    } catch (err: any) {
      toast.error('Failed to export Bookings Excel: ' + (err.message || ''));
    }
  };

  const handleExportFullBackup = () => {
    try {
      exportFullBackupToExcel(bookings, cholis, currentUser?.role);
      toast.success('Full Master Backup Excel downloaded successfully!');
    } catch (err: any) {
      toast.error('Failed to export Master Backup: ' + (err.message || ''));
    }
  };

  // Handle File Selection for Import
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSelectedFile(file);
    setIsParsing(true);
    setParsedData(null);

    try {
      const result = await parseExcelBackup(file);
      setParsedData(result);
      if (result.cholis.length === 0 && result.bookings.length === 0) {
        toast.warning('No compatible Choli or Booking records found in the selected file.', {
          description: 'Please ensure you upload an Excel file exported from Shree Sakhi Boutique.'
        });
      } else {
        toast.success(`Excel parsed: ${result.summary} ready for database restoration.`);
      }
    } catch (err: any) {
      console.error('Excel parse error:', err);
      toast.error('Failed to read Excel file: ' + (err.message || 'Invalid format'));
      setParsedData(null);
    } finally {
      setIsParsing(false);
    }
  };

  // Execute Database Restore via API
  const handleExecuteRestore = async () => {
    if (!parsedData || (parsedData.cholis.length === 0 && parsedData.bookings.length === 0)) {
      toast.error('No valid data available to restore.');
      return;
    }

    try {
      setIsRestoring(true);

      const res = await fetch('/api/backup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          cholis: parsedData.cholis,
          bookings: parsedData.bookings,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Database restoration failed');
      }

      // Refresh local store and application view
      dispatch(fetchCholis('ADMIN'));
      dispatch(fetchBookings());

      toast.success('Database Restored Successfully! 🎉', {
        description: `Restored ${data.cholisRestored} Cholis and ${data.bookingsRestored} Bookings into database.`
      });

      handleClose();
    } catch (err: any) {
      toast.error('Database restore error: ' + (err.message || 'Network error'));
    } finally {
      setIsRestoring(false);
    }
  };

  return (
    <div 
      className="fixed inset-0 z-[99999] bg-black/80 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 select-none animate-in fade-in duration-200"
      onClick={handleClose}
    >
      <div 
        className="w-full max-w-2xl bg-white dark:bg-[#072622] rounded-3xl border border-[#DFBD76]/50 shadow-2xl flex flex-col overflow-hidden text-[#1C1917] dark:text-[#FAF6EC]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5] dark:bg-[#041A17]/80">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-[#084C42] border border-[#DFBD76]/50 flex items-center justify-center text-[#DFBD76] shadow-sm">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-serif font-bold text-base sm:text-lg text-[#084C42] dark:text-[#DFBD76]">
                Excel Data Center & Database Backup
              </h2>
              <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
                Export dedicated registers or restore complete records into database
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="p-2 rounded-xl text-[#78716C] dark:text-[#9BB5AF] hover:bg-[#EADFC9]/40 dark:hover:bg-[#1A3E38] transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation: Export vs Import */}
        <div className="flex border-b border-[#EADFC9] dark:border-[#1A3E38] bg-white dark:bg-[#072622]">
          <button
            type="button"
            onClick={() => setActiveTab('export')}
            className={`flex-1 py-3 px-4 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border-b-2 transition-all ${
              activeTab === 'export'
                ? 'border-[#084C42] dark:border-[#DFBD76] text-[#084C42] dark:text-[#DFBD76] bg-[#084C42]/5 dark:bg-[#DFBD76]/10'
                : 'border-transparent text-[#78716C] dark:text-[#9BB5AF] hover:text-[#084C42]'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>1. Download Excel Backups</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('import')}
            className={`flex-1 py-3 px-4 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 border-b-2 transition-all ${
              activeTab === 'import'
                ? 'border-[#084C42] dark:border-[#DFBD76] text-[#084C42] dark:text-[#DFBD76] bg-[#084C42]/5 dark:bg-[#DFBD76]/10'
                : 'border-transparent text-[#78716C] dark:text-[#9BB5AF] hover:text-[#084C42]'
            }`}
          >
            <Upload className="w-4 h-4" />
            <span>2. Upload Excel & Restore Database</span>
          </button>
        </div>

        {/* Content Area */}
        <div className="p-6 overflow-y-auto max-h-[70vh] space-y-4">
          {/* TAB 1: EXPORT & DOWNLOAD */}
          {activeTab === 'export' && (
            <div className="space-y-4">
              <p className="text-xs text-[#78716C] dark:text-[#9BB5AF]">
                Select which Excel file you wish to export. All exported files include complete specifications so they can be re-uploaded to rebuild your entire database anytime:
              </p>

              {/* Option 1: Cholis Inventory Backup */}
              <div className="p-4 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5] dark:bg-[#041A17] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:border-[#DFBD76]/70 transition-all shadow-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-[#084C42]/10 dark:bg-[#DFBD76]/15 text-[#084C42] dark:text-[#DFBD76]">
                      <Layers className="w-4 h-4" />
                    </span>
                    <h3 className="font-bold text-sm text-[#1C1917] dark:text-[#FAF6EC]">
                      Cholis Inventory & Assets Master Backup
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76]">
                      {cholis.length} Outfits
                    </span>
                  </div>
                  <p className="text-xs text-[#78716C] dark:text-[#9BB5AF] pl-8">
                    Exports SKU, Title, Photos, Sizes, Capital Costs, Rental Rates, and Specifications.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportCholis}
                  className="w-full sm:w-auto py-2 px-4 rounded-xl bg-white dark:bg-[#072622] border border-[#DFBD76] text-[#084C42] dark:text-[#DFBD76] font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#DFBD76]/15 transition-all shadow-sm active:scale-95 flex-shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Cholis Excel</span>
                </button>
              </div>

              {/* Option 2: Bookings Register Backup */}
              <div className="p-4 rounded-2xl border border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5] dark:bg-[#041A17] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:border-[#DFBD76]/70 transition-all shadow-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-[#084C42]/10 dark:bg-[#DFBD76]/15 text-[#084C42] dark:text-[#DFBD76]">
                      <ClipboardList className="w-4 h-4" />
                    </span>
                    <h3 className="font-bold text-sm text-[#1C1917] dark:text-[#FAF6EC]">
                      Customer Bookings & Orders Register Backup
                    </h3>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#DFBD76]/20 text-[#084C42] dark:text-[#DFBD76]">
                      {bookings.length} Bookings
                    </span>
                  </div>
                  <p className="text-xs text-[#78716C] dark:text-[#9BB5AF] pl-8">
                    Exports customer contact details, rental dates, payments, deposits, and order status.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportBookings}
                  className="w-full sm:w-auto py-2 px-4 rounded-xl bg-white dark:bg-[#072622] border border-[#DFBD76] text-[#084C42] dark:text-[#DFBD76] font-bold text-xs flex items-center justify-center gap-2 hover:bg-[#DFBD76]/15 transition-all shadow-sm active:scale-95 flex-shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Bookings Excel</span>
                </button>
              </div>

              {/* Option 3: Full Master Backup */}
              <div className="p-4 rounded-2xl border-2 border-dashed border-[#DFBD76] bg-[#DFBD76]/10 dark:bg-[#DFBD76]/5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 transition-all shadow-sm">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-1.5 rounded-lg bg-[#084C42] text-[#DFBD76]">
                      <FileSpreadsheet className="w-4 h-4" />
                    </span>
                    <h3 className="font-serif font-bold text-sm text-[#084C42] dark:text-[#DFBD76]">
                      Complete Boutique Master Backup (All-in-One)
                    </h3>
                  </div>
                  <p className="text-xs text-[#78716C] dark:text-[#9BB5AF] pl-8">
                    Multi-sheet workbook containing both Cholis Inventory and Bookings Register.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleExportFullBackup}
                  className="w-full sm:w-auto py-2 px-5 rounded-xl bg-gradient-to-r from-[#084C42] to-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/60 font-bold text-xs flex items-center justify-center gap-2 shadow-md hover:opacity-95 transition-all active:scale-95 flex-shrink-0"
                >
                  <Download className="w-3.5 h-3.5 text-[#DFBD76]" />
                  <span>Download Master Backup</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: IMPORT & RESTORE DATABASE */}
          {activeTab === 'import' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold">Safe Database Restore & Sync</strong>
                  <span>
                    Upload any exported Cholis, Bookings, or Master Backup Excel file. Records are matched by SKU and Booking Number to safely restore or update your live database.
                  </span>
                </div>
              </div>

              {/* Upload Dropzone */}
              <div 
                onClick={() => fileInputRef.current?.click()}
                className="py-8 px-4 rounded-2xl border-2 border-dashed border-[#DFBD76]/70 hover:border-[#DFBD76] bg-[#FAF8F5] dark:bg-[#041A17] text-center cursor-pointer space-y-2 hover:bg-[#DFBD76]/10 transition-all group"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".xlsx, .xls"
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div className="w-12 h-12 rounded-2xl bg-[#084C42]/10 dark:bg-[#DFBD76]/15 text-[#084C42] dark:text-[#DFBD76] flex items-center justify-center mx-auto group-hover:scale-110 transition-transform">
                  {isParsing ? (
                    <Loader2 className="w-6 h-6 animate-spin" />
                  ) : (
                    <FileUp className="w-6 h-6" />
                  )}
                </div>

                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-bold text-[#084C42] dark:text-[#DFBD76]">
                    {selectedFile ? selectedFile.name : 'Click to select or drag & drop Excel file (.xlsx)'}
                  </p>
                  <p className="text-[11px] text-[#78716C] dark:text-[#9BB5AF]">
                    Supports Cholis Inventory, Bookings Register, or Master Backup files
                  </p>
                </div>
              </div>

              {/* Parsed Preview Statistics */}
              {parsedData && (
                <div className="p-4 rounded-2xl border border-[#DFBD76]/50 bg-white dark:bg-[#072622] space-y-3 shadow-sm">
                  <div className="flex items-center justify-between border-b border-[#EADFC9]/60 dark:border-[#1A3E38]/60 pb-2">
                    <span className="text-xs font-bold text-[#084C42] dark:text-[#DFBD76] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#DFBD76]" />
                      Ready to Restore to Database
                    </span>
                    <span className="text-[11px] text-[#78716C] dark:text-[#9BB5AF]">
                      Workbook sheets: {parsedData.sheetNames.join(', ')}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-center space-y-1">
                      <span className="text-xs text-[#78716C] dark:text-[#9BB5AF]">Cholis Detected</span>
                      <p className="text-lg font-bold font-serif text-[#084C42] dark:text-[#DFBD76]">
                        {parsedData.cholis.length}
                      </p>
                    </div>

                    <div className="p-3 rounded-xl bg-[#FAF8F5] dark:bg-[#041A17] border border-[#EADFC9] dark:border-[#1A3E38] text-center space-y-1">
                      <span className="text-xs text-[#78716C] dark:text-[#9BB5AF]">Bookings Detected</span>
                      <p className="text-lg font-bold font-serif text-[#084C42] dark:text-[#DFBD76]">
                        {parsedData.bookings.length}
                      </p>
                    </div>
                  </div>

                  {/* Restore Action Button */}
                  <button
                    type="button"
                    onClick={handleExecuteRestore}
                    disabled={isRestoring || (parsedData.cholis.length === 0 && parsedData.bookings.length === 0)}
                    className="w-full py-3 px-4 rounded-2xl bg-gradient-to-r from-[#084C42] to-[#0D6357] text-[#FAF6EC] border border-[#DFBD76]/60 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-md hover:opacity-95 transition-all active:scale-95 disabled:opacity-50"
                  >
                    {isRestoring ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-[#DFBD76]" />
                        <span>Restoring Records to Database...</span>
                      </>
                    ) : (
                      <>
                        <Database className="w-4 h-4 text-[#DFBD76]" />
                        <span>
                          Confirm & Restore {parsedData.cholis.length + parsedData.bookings.length} Records to Database
                        </span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-[#EADFC9] dark:border-[#1A3E38] bg-[#FAF8F5] dark:bg-[#041A17]/80 flex items-center justify-between text-xs text-[#78716C] dark:text-[#9BB5AF]">
          <span>Shree Sakhi Boutique • Automated Data Protection</span>
          <button
            type="button"
            onClick={handleClose}
            className="py-1.5 px-4 rounded-xl text-xs font-bold text-[#78716C] dark:text-[#9BB5AF] hover:bg-stone-200 dark:hover:bg-stone-800 transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
