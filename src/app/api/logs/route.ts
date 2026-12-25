import { NextResponse } from 'next/server';
import { dbConnect } from '@/lib/dbConnect';
import ActivityLog from '@/models/ActivityLog';

export async function GET(request: Request) {
  try {
    const conn = await dbConnect();
    if (!conn) {
      return NextResponse.json({ success: true, data: [] });
    }

    const { searchParams } = new URL(request.url);
    const limitParam = Number(searchParams.get('limit') || 200);
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 500) : 200;

    const logs = await ActivityLog.find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return NextResponse.json({ success: true, data: logs });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch activity logs';
    return NextResponse.json({ success: false, error: message, data: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const conn = await dbConnect();
    if (!conn) {
      return NextResponse.json({ success: true, data: body });
    }

    const created = await ActivityLog.create({
      actionType: body.actionType || 'BOOKING_UPDATED',
      title: body.title || 'Activity Update',
      description: body.description || '',
      choliId: body.choliId,
      choliSku: body.choliSku,
      choliName: body.choliName,
      choliImage: body.choliImage,
      choliCategory: body.choliCategory,
      bookingId: body.bookingId,
      bookingNumber: body.bookingNumber,
      customerName: body.customerName,
      customerPhone: body.customerPhone,
      previousValue: body.previousValue,
      newValue: body.newValue,
      performedBy: body.performedBy || 'Staff',
    });

    return NextResponse.json({ success: true, data: created });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save activity log';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
