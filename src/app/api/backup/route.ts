import { NextResponse } from 'next/server';
import { dbConnect } from '@/lib/dbConnect';
import Choli from '@/models/Choli';
import Booking from '@/models/Booking';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { cholis = [], bookings = [] } = body;

    const conn = await dbConnect();
    let cholisRestored = 0;
    let bookingsRestored = 0;

    if (conn) {
      // 1. Restore / Upsert Cholis
      if (Array.isArray(cholis) && cholis.length > 0) {
        for (const item of cholis) {
          if (!item.sku) continue;

          const sku = String(item.sku).trim();
          const updateData = {
            sku,
            name: item.name || `Choli ${sku}`,
            category: item.category || 'Bridal',
            color: item.color || 'Royal',
            fabric: item.fabric || 'Silk & Velvet',
            blouseSize: item.blouseSize || '36 (Alterable 34-38)',
            skirtLength: item.skirtLength || 42,
            images: Array.isArray(item.images) && item.images.length > 0 ? item.images : ['/logo-cropped.png'],
            totalCosting: item.totalCosting || 0,
            rentalPricePerEvent: item.rentalPricePerEvent || 0,
            securityDeposit: item.securityDeposit || 0,
            dryCleaningFee: item.dryCleaningFee || 0,
            totalEarnedFromRent: item.totalEarnedFromRent || 0,
            isBreakEvenReached: item.totalCosting > 0 && item.totalEarnedFromRent >= item.totalCosting,
            status: item.status || 'AVAILABLE',
            description: item.description || '',
            instagramUrl: item.instagramUrl || '',
            bufferDaysBefore: item.bufferDaysBefore || 1,
            bufferDaysAfter: item.bufferDaysAfter || 1,
          };

          await Choli.findOneAndUpdate(
            { sku },
            { $set: updateData },
            { upsert: true, new: true, setDefaultsOnInsert: true }
          );
          cholisRestored++;
        }
      }

      // 2. Restore / Upsert Bookings
      if (Array.isArray(bookings) && bookings.length > 0) {
        for (const b of bookings) {
          if (!b.bookingNumber) continue;

          const bookingNumber = String(b.bookingNumber).trim();

          // Match choli by SKU if possible to keep choliId consistent
          let resolvedCholiId = b.choliId || b.choliSku;
          const matchingCholi = await Choli.findOne({ sku: b.choliSku });
          if (matchingCholi) {
            resolvedCholiId = String(matchingCholi._id);
          }

          const updateBookingData = {
            bookingNumber,
            choliId: resolvedCholiId,
            choliSku: b.choliSku || matchingCholi?.sku || 'UNKNOWN-SKU',
            choliName: b.choliName || matchingCholi?.name || 'Designer Choli',
            choliImage: b.choliImage || matchingCholi?.images?.[0] || '',
            customer: {
              name: b.customer?.name || 'Customer',
              phone: b.customer?.phone || '',
              alternatePhone: b.customer?.alternatePhone || '',
              address: b.customer?.address || '',
              idProofNumber: b.customer?.idProofNumber || '',
            },
            pickupDate: b.pickupDate || new Date().toISOString().split('T')[0],
            eventDate: b.eventDate || b.pickupDate || new Date().toISOString().split('T')[0],
            returnExpectedDate: b.returnExpectedDate || b.pickupDate || new Date().toISOString().split('T')[0],
            actualReturnDate: b.actualReturnDate || undefined,
            rentAmount: b.rentAmount || 0,
            securityDeposit: b.securityDeposit || 0,
            discount: b.discount || 0,
            advanceAmount: b.advanceAmount || 0,
            finalTotal: b.finalTotal || (b.rentAmount || 0) + (b.securityDeposit || 0) - (b.discount || 0),
            paymentStatus: b.paymentStatus || 'PENDING',
            paymentMode: b.paymentMode || 'UPI',
            depositRefundStatus: b.depositRefundStatus || 'HOLD',
            status: b.status || 'CONFIRMED',
            bookedBy: b.bookedBy || 'Admin',
            alterationNotes: b.alterationNotes || '',
          };

          await Booking.findOneAndUpdate(
            { bookingNumber },
            { $set: updateBookingData },
            { upsert: true, new: true, setDefaultsOnInsert: true }
          );
          bookingsRestored++;
        }
      }
    }

    return NextResponse.json({
      success: true,
      cholisRestored,
      bookingsRestored,
      message: `Database restored: ${cholisRestored} cholis and ${bookingsRestored} bookings processed.`,
    });
  } catch (error: any) {
    console.error('Database restore error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Failed to restore database from backup' },
      { status: 500 }
    );
  }
}
