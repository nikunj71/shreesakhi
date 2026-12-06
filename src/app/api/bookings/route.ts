import { NextResponse } from 'next/server';
import { dbConnect } from '@/lib/dbConnect';
import Booking from '@/models/Booking';
import Choli from '@/models/Choli';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');
    const bookingNumber = searchParams.get('bookingNumber');

    const conn = await dbConnect();
    if (!conn) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
    }

    if (id || bookingNumber) {
      const searchTerm = (id || bookingNumber || '').trim();
      const isObjectId = /^[0-9a-fA-F]{24}$/.test(searchTerm);
      const queryConditions: any[] = [];

      if (isObjectId) {
        queryConditions.push({ _id: searchTerm });
      }

      queryConditions.push({ bookingNumber: searchTerm });
      queryConditions.push({ bookingNumber: new RegExp(`^${searchTerm}$`, 'i') });
      const stripped = searchTerm.replace(/^BK-/i, '');
      queryConditions.push({ bookingNumber: `BK-${stripped}` });

      const single = await Booking.findOne({ $or: queryConditions }).lean();
      return NextResponse.json({ success: true, data: single });
    }

    const bookings = await Booking.find({}).sort({ createdAt: -1 }).lean();
    return NextResponse.json({ success: true, data: bookings });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message, data: [] },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const conn = await dbConnect();

    if (!conn) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
    }

    // Check if outfit is currently at the dry cleaner
    const choliIsObjectId = body.choliId && body.choliId.match(/^[0-9a-fA-F]{24}$/);
    const targetCholi = await Choli.findOne({
      $or: [
        ...(choliIsObjectId ? [{ _id: body.choliId }] : []),
        { sku: body.choliSku },
      ],
    });

    if (targetCholi && targetCholi.status === 'AT_DRY_CLEANER') {
      return NextResponse.json(
        {
          success: false,
          error: `Outfit "${targetCholi.name}" (${targetCholi.sku}) is currently at the dry cleaner and cannot be booked.`,
        },
        { status: 400 }
      );
    }

    // Check for overlapping dates if outfit is not cancelled
    const existingOverlap = await Booking.findOne({
      $or: [
        { choliId: body.choliId },
        { choliSku: body.choliSku },
      ],
      status: { $ne: 'CANCELLED' },
      pickupDate: { $lte: body.returnExpectedDate },
      returnExpectedDate: { $gte: body.pickupDate },
    });

    if (existingOverlap) {
      return NextResponse.json(
        {
          success: false,
          error: `Outfit "${body.choliName}" is already reserved by ${existingOverlap.customer.name} (${existingOverlap.pickupDate} to ${existingOverlap.returnExpectedDate})`,
        },
        { status: 400 }
      );
    }

    // Clean client-provided _id if it's a temporary timestamp
    const { _id, ...bookingPayload } = body;
    const rentAmount = Number(bookingPayload.rentAmount || 0);
    const securityDeposit = Number(bookingPayload.securityDeposit || 0);
    const discount = Number(bookingPayload.discount || 0);
    const calculatedFinalTotal = Math.max(0, rentAmount + securityDeposit - discount);

    const bookingData = {
      ...bookingPayload,
      rentAmount,
      securityDeposit,
      discount,
      finalTotal: bookingPayload.finalTotal !== undefined ? Number(bookingPayload.finalTotal) : calculatedFinalTotal,
      advanceAmount: Number(bookingPayload.advanceAmount || 0),
    };
    const newBooking = await Booking.create(bookingData);

    // If payment is cleared or advance paid upon booking, update Choli totalEarnedFromRent (net of discount)
    const effectiveRentAmount = Math.max(0, rentAmount - discount);
    const rentEarnedNow = body.paymentStatus === 'CLEARED'
      ? effectiveRentAmount
      : body.paymentStatus === 'PARTIAL'
      ? Math.min(effectiveRentAmount, Number(body.advanceAmount || 0))
      : 0;

    if (rentEarnedNow > 0) {
      const isObjectId = body.choliId && body.choliId.match(/^[0-9a-fA-F]{24}$/);
      const choli = await Choli.findOne({
        $or: [
          ...(isObjectId ? [{ _id: body.choliId }] : []),
          { sku: body.choliSku },
        ],
      });

      if (choli) {
        choli.totalEarnedFromRent = (choli.totalEarnedFromRent || 0) + rentEarnedNow;
        choli.isBreakEvenReached = choli.totalEarnedFromRent >= (choli.totalCosting || 0);
        await choli.save();
      }
    }

    return NextResponse.json({ success: true, data: newBooking });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Booking ID required' }, { status: 400 });
    }

    const conn = await dbConnect();
    if (!conn) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
    }

    const isObjectId = id.match(/^[0-9a-fA-F]{24}$/);
    const existing = await Booking.findOne({
      $or: [
        ...(isObjectId ? [{ _id: id }] : []),
        { bookingNumber: id },
      ],
    });

    if (!existing) {
      return NextResponse.json({ success: false, error: 'Booking not found' }, { status: 404 });
    }

    // Check if payment changed from PENDING/PARTIAL to CLEARED (net of discount)
    const existingEffectiveRent = Math.max(0, Number(existing.rentAmount || 0) - Number(existing.discount || 0));
    const wasCleared = existing.paymentStatus === 'CLEARED';
    const previousRentEarned = existing.paymentStatus === 'PARTIAL' 
      ? Math.min(existingEffectiveRent, existing.advanceAmount || 0) 
      : (existing.paymentStatus === 'CLEARED' ? existingEffectiveRent : 0);
    const isNowCleared = updates.paymentStatus === 'CLEARED';

    Object.assign(existing, updates);
    const updatedBooking = await existing.save();

    const updatedEffectiveRent = Math.max(0, Number(updatedBooking.rentAmount || 0) - Number(updatedBooking.discount || 0));
    if (!wasCleared && isNowCleared && updatedEffectiveRent > 0) {
      const remainingRentToAdd = Math.max(0, updatedEffectiveRent - previousRentEarned);
      if (remainingRentToAdd > 0) {
        const choliIsObjectId = updatedBooking.choliId && updatedBooking.choliId.match(/^[0-9a-fA-F]{24}$/);
        const choli = await Choli.findOne({
          $or: [
            ...(choliIsObjectId ? [{ _id: updatedBooking.choliId }] : []),
            { sku: updatedBooking.choliSku },
          ],
        });

        if (choli) {
          choli.totalEarnedFromRent = (choli.totalEarnedFromRent || 0) + remainingRentToAdd;
          choli.isBreakEvenReached = choli.totalEarnedFromRent >= (choli.totalCosting || 0);
          await choli.save();
        }
      }
    } else if (updates.status === 'CANCELLED' && existing.status !== 'CANCELLED' && previousRentEarned > 0) {
      // Reverse rent earned when booking is cancelled
      const choliIsObjectId = updatedBooking.choliId && updatedBooking.choliId.match(/^[0-9a-fA-F]{24}$/);
      const choli = await Choli.findOne({
        $or: [
          ...(choliIsObjectId ? [{ _id: updatedBooking.choliId }] : []),
          { sku: updatedBooking.choliSku },
        ],
      });

      if (choli) {
        choli.totalEarnedFromRent = Math.max(0, (choli.totalEarnedFromRent || 0) - previousRentEarned);
        choli.isBreakEvenReached = (choli.totalEarnedFromRent || 0) >= (choli.totalCosting || 0);
        await choli.save();
      }
    }

    return NextResponse.json({ success: true, data: updatedBooking });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get('id');

  if (!id) {
    return NextResponse.json({ success: false, error: 'Booking ID required' }, { status: 400 });
  }

  try {
    const conn = await dbConnect();
    if (conn) {
      const isObjectId = id.match(/^[0-9a-fA-F]{24}$/);
      const booking = await Booking.findOne({
        $or: [
          ...(isObjectId ? [{ _id: id }] : []),
          { bookingNumber: id },
        ],
      });

      if (!booking) {
        return NextResponse.json({ success: false, error: 'Booking not found' }, { status: 404 });
      }

      // Reverse rent calculation when booking is deleted:
      // If booking was already CANCELLED, rent was already reversed upon cancellation.
      // If booking was active, reverse any credited rental income.
      const effectiveRent = Math.max(0, Number(booking.rentAmount || 0) - Number(booking.discount || 0));
      const previouslyCredited = booking.paymentStatus === 'PARTIAL'
        ? Math.min(effectiveRent, Number(booking.advanceAmount || 0))
        : (booking.paymentStatus === 'CLEARED' ? effectiveRent : 0);

      const rentToReverse = booking.status === 'CANCELLED' ? 0 : previouslyCredited;

      const choliIsObjectId = booking.choliId && booking.choliId.match(/^[0-9a-fA-F]{24}$/);
      const choli = await Choli.findOne({
        $or: [
          ...(choliIsObjectId ? [{ _id: booking.choliId }] : []),
          { sku: booking.choliSku },
        ],
      });

      let updatedCholi = null;
      if (choli) {
        if (rentToReverse > 0) {
          choli.totalEarnedFromRent = Math.max(0, (choli.totalEarnedFromRent || 0) - rentToReverse);
          choli.isBreakEvenReached = (choli.totalEarnedFromRent || 0) >= (choli.totalCosting || 0);
          await choli.save();
        }
        updatedCholi = {
          _id: choli._id.toString(),
          sku: choli.sku,
          totalEarnedFromRent: choli.totalEarnedFromRent,
          isBreakEvenReached: choli.isBreakEvenReached,
        };
      }

      await Booking.findByIdAndDelete(booking._id);

      return NextResponse.json({
        success: true,
        message: `Booking ${booking.bookingNumber} deleted; ₹${rentToReverse} rent reversed from choli`,
        deletedId: booking._id.toString(),
        reversedRent: rentToReverse,
        choli: updatedCholi,
      });
    }

    return NextResponse.json({ success: true, message: 'Deleted locally', deletedId: id });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
