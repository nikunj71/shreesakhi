import * as XLSX from 'xlsx';
import { Booking, Choli } from '@/types';

/**
 * Prepares clean rows for Cholis Inventory export with all fields required for 100% database restoration.
 */
function formatCholisForExcel(cholis: Choli[], role?: string) {
  return cholis.map((c) => {
    const remainingToRecover = Math.max(0, (c.totalCosting || 0) - (c.totalEarnedFromRent || 0));
    const pureProfit = Math.max(0, (c.totalEarnedFromRent || 0) - (c.totalCosting || 0));
    const photoUrls = Array.isArray(c.images) ? c.images.join(' | ') : '';

    return {
      'SKU': c.sku,
      'Name': c.name,
      'Category': c.category,
      'Color': c.color,
      'Fabric': c.fabric,
      'Blouse Size': c.blouseSize,
      'Skirt Length (Inches)': c.skirtLength || 42,
      'Rental Price / Event (₹)': c.rentalPricePerEvent,
      'Security Deposit (₹)': c.securityDeposit,
      'Dry Cleaning Fee (₹)': c.dryCleaningFee || 0,
      'Status': c.status,
      'Description': c.description || '',
      'Instagram URL': c.instagramUrl || '',
      'Photo URLs (Pipe | separated)': photoUrls,
      ...(role === 'ADMIN' ? {
        'Initial Purchase/Stitching Cost (₹)': c.totalCosting || 0,
        'Total Rent Cleared (₹)': c.totalEarnedFromRent || 0,
        'Remaining to Break-Even (₹)': remainingToRecover,
        'Pure Profit Earned (₹)': pureProfit,
        'Break-Even Reached': c.isBreakEvenReached ? 'YES' : 'NO',
      } : {}),
    };
  });
}

/**
 * Prepares clean rows for Bookings Register export with all fields required for 100% database restoration.
 */
function formatBookingsForExcel(bookings: Booking[]) {
  return bookings.map((b) => ({
    'Booking ID': b.bookingNumber,
    'Customer Name': b.customer.name,
    'Customer Phone': b.customer.phone,
    'Customer Alternate Phone': b.customer.alternatePhone || '',
    'Customer Address': b.customer.address || '',
    'Customer ID Proof': b.customer.idProofNumber || '',
    'Choli SKU': b.choliSku,
    'Outfit Name': b.choliName,
    'Choli Photo URL': b.choliImage || '',
    'Pickup Date': b.pickupDate,
    'Event Date': b.eventDate,
    'Return Due Date': b.returnExpectedDate,
    'Actual Return': b.actualReturnDate || 'Not Returned Yet',
    'Rent Fee (₹)': b.rentAmount,
    'Security Deposit (₹)': b.securityDeposit,
    'Discount (₹)': b.discount || 0,
    'Total Order (₹)': b.finalTotal,
    'Advance Paid (₹)': b.advanceAmount || 0,
    'Balance Due (₹)': Math.max(0, b.finalTotal - (b.advanceAmount || 0)),
    'Payment Status': b.paymentStatus,
    'Payment Mode': b.paymentMode,
    'Deposit Status': b.depositRefundStatus,
    'Order Status': b.status,
    'Booked By': b.bookedBy,
    'Alteration Notes': b.alterationNotes || '',
  }));
}

/**
 * EXPORT 1: Dedicated Cholis Inventory & Assets Master Excel
 */
export function exportCholisToExcel(cholis: Choli[], role: string = 'ADMIN') {
  const wb = XLSX.utils.book_new();
  const cholisData = formatCholisForExcel(cholis, role);
  const ws = XLSX.utils.json_to_sheet(cholisData);

  ws['!cols'] = [
    { wch: 14 }, // SKU
    { wch: 32 }, // Name
    { wch: 14 }, // Category
    { wch: 16 }, // Color
    { wch: 22 }, // Fabric
    { wch: 22 }, // Blouse Size
    { wch: 14 }, // Skirt Length
    { wch: 16 }, // Rental Price
    { wch: 16 }, // Security Deposit
    { wch: 14 }, // Dry Cleaning Fee
    { wch: 16 }, // Status
    { wch: 35 }, // Description
    { wch: 28 }, // Instagram URL
    { wch: 45 }, // Photo URLs
    { wch: 18 }, // Cost
    { wch: 16 }, // Earned
    { wch: 16 }, // Break-even
    { wch: 16 }, // Profit
    { wch: 12 }, // Reached
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Cholis Master Inventory');
  const dateStr = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `ShreeSakhi_Cholis_Inventory_Backup_${dateStr}.xlsx`);
}

/**
 * EXPORT 2: Dedicated Customer Bookings Register Excel
 */
export function exportBookingsToExcel(bookings: Booking[]) {
  const wb = XLSX.utils.book_new();
  const bookingsData = formatBookingsForExcel(bookings);
  const ws = XLSX.utils.json_to_sheet(bookingsData);

  ws['!cols'] = [
    { wch: 16 }, // Booking ID
    { wch: 22 }, // Customer Name
    { wch: 16 }, // Customer Phone
    { wch: 16 }, // Alternate Phone
    { wch: 28 }, // Address
    { wch: 16 }, // ID Proof
    { wch: 14 }, // Choli SKU
    { wch: 30 }, // Outfit Name
    { wch: 35 }, // Photo URL
    { wch: 14 }, // Pickup Date
    { wch: 14 }, // Event Date
    { wch: 16 }, // Return Due Date
    { wch: 16 }, // Actual Return
    { wch: 14 }, // Rent Fee
    { wch: 16 }, // Security Deposit
    { wch: 14 }, // Discount
    { wch: 14 }, // Total Order
    { wch: 16 }, // Advance Paid
    { wch: 14 }, // Balance Due
    { wch: 14 }, // Payment Status
    { wch: 16 }, // Payment Mode
    { wch: 14 }, // Deposit Status
    { wch: 14 }, // Order Status
    { wch: 16 }, // Booked By
    { wch: 28 }, // Alteration Notes
  ];

  XLSX.utils.book_append_sheet(wb, ws, 'Bookings Register');
  const dateStr = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `ShreeSakhi_Bookings_Register_Backup_${dateStr}.xlsx`);
}

/**
 * EXPORT 3: Full Boutique Master Backup (Both Cholis and Bookings in one workbook)
 */
export function exportFullBackupToExcel(bookings: Booking[], cholis: Choli[], role: string = 'ADMIN') {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Cholis
  const cholisData = formatCholisForExcel(cholis, role);
  const wsCholis = XLSX.utils.json_to_sheet(cholisData);
  XLSX.utils.book_append_sheet(wb, wsCholis, 'Cholis Inventory');

  // Sheet 2: Bookings
  const bookingsData = formatBookingsForExcel(bookings);
  const wsBookings = XLSX.utils.json_to_sheet(bookingsData);
  XLSX.utils.book_append_sheet(wb, wsBookings, 'Bookings Register');

  const dateStr = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `ShreeSakhi_Full_Master_Backup_${dateStr}.xlsx`);
}

/**
 * Legacy alias for backwards compatibility
 */
export function exportBoutiqueDataToExcel(bookings: Booking[], cholis: Choli[], role?: string) {
  exportFullBackupToExcel(bookings, cholis, role);
}
