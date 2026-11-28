import * as XLSX from 'xlsx';
import { Choli, Booking, CholiCategory, CholiStatus, PaymentStatus, PaymentMode, DepositRefundStatus, BookingStatus } from '@/types';

export interface ParsedExcelBackupResult {
  cholis: Partial<Choli>[];
  bookings: Partial<Booking>[];
  sheetNames: string[];
  summary: string;
}

/**
 * Parses an uploaded Excel backup workbook (.xlsx or .xls) and maps
 * both Cholis and Bookings records for database restoration.
 */
export async function parseExcelBackup(file: File): Promise<ParsedExcelBackupResult> {
  const arrayBuffer = await file.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });

  const result: ParsedExcelBackupResult = {
    cholis: [],
    bookings: [],
    sheetNames: workbook.SheetNames,
    summary: '',
  };

  for (const sheetName of workbook.SheetNames) {
    const worksheet = workbook.Sheets[sheetName];
    if (!worksheet) continue;

    const rows: Record<string, any>[] = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
    if (rows.length === 0) continue;

    const firstRow = rows[0];
    const keys = Object.keys(firstRow).map((k) => k.trim().toLowerCase());

    const isCholiSheet =
      keys.some((k) => k === 'sku' || k.includes('choli sku')) &&
      keys.some((k) => k.includes('blouse') || k.includes('fabric') || k.includes('skirt') || k.includes('photos') || k.includes('initial purchase'));

    const isBookingSheet =
      keys.some((k) => k.includes('booking id') || k.includes('booking number')) ||
      keys.some((k) => k.includes('pickup date') && k.includes('customer name'));

    if (isCholiSheet) {
      // Map rows to Choli records
      const parsedCholis: Partial<Choli>[] = rows.map((row) => {
        const getVal = (possibleKeys: string[]) => {
          for (const key of Object.keys(row)) {
            const cleanKey = key.trim().toLowerCase();
            if (possibleKeys.some((p) => p.toLowerCase() === cleanKey)) {
              return row[key];
            }
          }
          return '';
        };

        const sku = String(getVal(['sku', 'choli sku'])).trim();
        const name = String(getVal(['name', 'outfit name', 'choli name'])).trim() || `Designer Choli ${sku}`;
        const rawCategory = String(getVal(['category'])).trim();
        const category: CholiCategory = ['Bridal', 'Sangeet', 'Navratri', 'Reception', 'Partywear', 'Sider'].includes(rawCategory)
          ? (rawCategory as CholiCategory)
          : 'Bridal';

        const color = String(getVal(['color'])).trim() || 'Royal';
        const fabric = String(getVal(['fabric'])).trim() || 'Silk & Velvet';
        const blouseSize = String(getVal(['blouse size', 'size'])).trim() || '36 (Alterable 34-38)';
        const skirtLength = Number(getVal(['skirt length (inches)', 'skirt length'])) || 42;

        const rentalPricePerEvent = Number(getVal(['rental price / event (₹)', 'rental price', 'rent'])) || 0;
        const securityDeposit = Number(getVal(['security deposit (₹)', 'security deposit'])) || 0;
        const dryCleaningFee = Number(getVal(['dry cleaning fee (₹)', 'dry cleaning fee'])) || 0;
        const totalCosting = Number(getVal(['initial purchase/stitching cost (₹)', 'initial cost', 'total costing', 'cost'])) || 0;
        const totalEarnedFromRent = Number(getVal(['total rent cleared (₹)', 'total rent cleared', 'total earned'])) || 0;
        const isBreakEvenReached = totalCosting > 0 && totalEarnedFromRent >= totalCosting;

        const rawStatus = String(getVal(['status'])).trim().toUpperCase();
        const status: CholiStatus = ['AVAILABLE', 'RENTED', 'IN_ALTERATION', 'AT_DRY_CLEANER', 'RETIRED'].includes(rawStatus)
          ? (rawStatus as CholiStatus)
          : 'AVAILABLE';

        const description = String(getVal(['description'])).trim();
        const instagramUrl = String(getVal(['instagram url', 'instagram'])).trim();

        // Parse photos (handles pipe |, comma ,, or multiple URLs)
        const rawPhotos = String(getVal(['photo urls (pipe | separated)', 'photo urls', 'photos', 'images'])).trim();
        const images: string[] = rawPhotos
          ? rawPhotos
              .split(/[|,]/)
              .map((s) => s.trim())
              .filter((s) => s.startsWith('http') || s.startsWith('data:') || s.startsWith('/'))
          : [];

        return {
          sku,
          name,
          category,
          color,
          fabric,
          blouseSize,
          skirtLength,
          rentalPricePerEvent,
          securityDeposit,
          dryCleaningFee,
          totalCosting,
          totalEarnedFromRent,
          isBreakEvenReached,
          status,
          description,
          instagramUrl,
          images: images.length > 0 ? images : ['/logo-cropped.png'],
          bufferDaysBefore: 1,
          bufferDaysAfter: 1,
        };
      }).filter((c) => Boolean(c.sku));

      result.cholis.push(...parsedCholis);
    } else if (isBookingSheet) {
      // Map rows to Booking records
      const parsedBookings: Partial<Booking>[] = rows.map((row) => {
        const getVal = (possibleKeys: string[]) => {
          for (const key of Object.keys(row)) {
            const cleanKey = key.trim().toLowerCase();
            if (possibleKeys.some((p) => p.toLowerCase() === cleanKey)) {
              return row[key];
            }
          }
          return '';
        };

        const bookingNumber = String(getVal(['booking id', 'booking number'])).trim() || `BK-${Date.now()}`;
        const choliSku = String(getVal(['choli sku', 'sku'])).trim();
        const choliName = String(getVal(['outfit name', 'choli name'])).trim() || 'Royal Choli';
        const choliImage = String(getVal(['choli photo url', 'photo url', 'image'])).trim();

        const customerName = String(getVal(['customer name', 'name'])).trim() || 'Customer';
        const customerPhone = String(getVal(['customer phone', 'phone'])).trim() || '';
        const alternatePhone = String(getVal(['customer alternate phone', 'alternate phone'])).trim();
        const address = String(getVal(['customer address', 'address'])).trim();
        const idProofNumber = String(getVal(['customer id proof', 'id proof'])).trim();

        const pickupDate = String(getVal(['pickup date'])).trim();
        const eventDate = String(getVal(['event date'])).trim();
        const returnExpectedDate = String(getVal(['return due date', 'return date'])).trim();
        const actualReturnDate = String(getVal(['actual return'])).trim();

        const rentAmount = Number(getVal(['rent fee (₹)', 'rent amount', 'rent'])) || 0;
        const securityDeposit = Number(getVal(['security deposit (₹)', 'security deposit'])) || 0;
        const discount = Number(getVal(['discount (₹)', 'discount'])) || 0;
        const advanceAmount = Number(getVal(['advance paid (₹)', 'advance paid', 'advance'])) || 0;
        const finalTotal = Number(getVal(['total order (₹)', 'total order', 'final total'])) || rentAmount + securityDeposit - discount;

        const rawPaymentStatus = String(getVal(['payment status'])).trim().toUpperCase();
        const paymentStatus: PaymentStatus = ['CLEARED', 'PARTIAL', 'PENDING'].includes(rawPaymentStatus)
          ? (rawPaymentStatus as PaymentStatus)
          : advanceAmount >= finalTotal
          ? 'CLEARED'
          : advanceAmount > 0
          ? 'PARTIAL'
          : 'PENDING';

        const rawPaymentMode = String(getVal(['payment mode'])).trim().toUpperCase();
        const paymentMode: PaymentMode = ['CASH', 'UPI', 'CARD', 'BANK_TRANSFER'].includes(rawPaymentMode)
          ? (rawPaymentMode as PaymentMode)
          : 'UPI';

        const rawDepositStatus = String(getVal(['deposit status'])).trim().toUpperCase();
        const depositRefundStatus: DepositRefundStatus = ['HOLD', 'REFUNDED_FULL', 'DEDUCTED'].includes(rawDepositStatus)
          ? (rawDepositStatus as DepositRefundStatus)
          : 'HOLD';

        const rawOrderStatus = String(getVal(['order status', 'status'])).trim().toUpperCase();
        const status: BookingStatus = ['CONFIRMED', 'PICKED_UP', 'RETURNED', 'CANCELLED'].includes(rawOrderStatus)
          ? (rawOrderStatus as BookingStatus)
          : 'CONFIRMED';

        const bookedBy = String(getVal(['booked by'])).trim() || 'Admin';
        const alterationNotes = String(getVal(['alteration notes', 'notes'])).trim();

        return {
          bookingNumber,
          choliId: choliSku,
          choliSku,
          choliName,
          choliImage,
          customer: {
            name: customerName,
            phone: customerPhone,
            alternatePhone,
            address,
            idProofNumber,
          },
          pickupDate,
          eventDate,
          returnExpectedDate,
          actualReturnDate: actualReturnDate === 'Not Returned Yet' ? undefined : actualReturnDate,
          rentAmount,
          securityDeposit,
          discount,
          advanceAmount,
          finalTotal,
          paymentStatus,
          paymentMode,
          depositRefundStatus,
          status,
          bookedBy,
          alterationNotes,
        };
      }).filter((b) => Boolean(b.bookingNumber));

      result.bookings.push(...parsedBookings);
    }
  }

  const parts = [];
  if (result.cholis.length > 0) parts.push(`${result.cholis.length} Choli Outfits`);
  if (result.bookings.length > 0) parts.push(`${result.bookings.length} Bookings`);
  result.summary = parts.length > 0 ? parts.join(' and ') : 'No valid records detected';

  return result;
}
