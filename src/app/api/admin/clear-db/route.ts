import mongoose from 'mongoose';
import { NextResponse } from 'next/server';
import { dbConnect } from '@/lib/dbConnect';
import Choli from '@/models/Choli';
import Booking from '@/models/Booking';
import User from '@/models/User';

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const adminId = typeof body?.adminId === 'string' ? body.adminId.trim() : '';
    const adminEmail = typeof body?.adminEmail === 'string' ? body.adminEmail.trim().toLowerCase() : '';

    if (!adminId && !adminEmail) {
      return NextResponse.json(
        { success: false, error: 'Admin verification details are required.' },
        { status: 401 }
      );
    }

    const conn = await dbConnect();
    if (!conn) {
      return NextResponse.json(
        { success: false, error: 'Database connection unavailable.' },
        { status: 503 }
      );
    }

    const identityFilters: Record<string, unknown>[] = [];
    if (adminId && mongoose.Types.ObjectId.isValid(adminId)) {
      identityFilters.push({ _id: adminId });
    }
    if (adminEmail) {
      identityFilters.push({ email: adminEmail });
    }

    if (identityFilters.length === 0) {
      return NextResponse.json(
        { success: false, error: 'Invalid admin credentials.' },
        { status: 403 }
      );
    }

    const adminUser = await User.findOne({
      role: 'ADMIN',
      $or: identityFilters,
    }).lean();

    if (!adminUser) {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Only Admin users can clear database records.' },
        { status: 403 }
      );
    }

    const [choliResult, bookingResult, userResult] = await Promise.all([
      Choli.deleteMany({}),
      Booking.deleteMany({}),
      User.deleteMany({ role: { $ne: 'ADMIN' } }),
    ]);

    const remainingAdmins = await User.countDocuments({ role: 'ADMIN' });

    return NextResponse.json({
      success: true,
      message: 'All records removed from database. Only Admin account(s) retained.',
      deleted: {
        cholis: choliResult.deletedCount ?? 0,
        bookings: bookingResult.deletedCount ?? 0,
        users: userResult.deletedCount ?? 0,
      },
      remainingAdmins,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to clear database records';
    console.error('Database clear error:', error);
    return NextResponse.json(
      { success: false, error: message },
      { status: 500 }
    );
  }
}
