import { NextResponse } from 'next/server';
import { dbConnect } from '@/lib/dbConnect';
import Customer from '@/models/Customer';

export async function GET() {
  try {
    const conn = await dbConnect();
    if (!conn) {
      return NextResponse.json({ success: true, data: [] });
    }

    const customers = await Customer.find({}).sort({ name: 1 }).lean();
    return NextResponse.json({ success: true, data: customers });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to fetch customers';
    return NextResponse.json({ success: false, error: message, data: [] }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const phone = typeof body?.phone === 'string' ? body.phone.trim() : '';

    if (!name || !phone) {
      return NextResponse.json(
        { success: false, error: 'Customer name and phone are required' },
        { status: 400 }
      );
    }

    const conn = await dbConnect();
    if (!conn) {
      return NextResponse.json({ success: true, data: { _id: `local-${Date.now()}`, name, phone } });
    }

    // Match by _id if provided, otherwise by phone or exact case-insensitive name
    const existing = body._id
      ? await Customer.findById(body._id)
      : await Customer.findOne({
          $or: [
            { phone },
            { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
          ],
        });

    if (existing) {
      existing.name = name;
      existing.phone = phone;
      if (body.alternatePhone !== undefined) existing.alternatePhone = body.alternatePhone || '';
      if (body.address !== undefined) existing.address = body.address || '';
      if (body.idProofNumber !== undefined) existing.idProofNumber = body.idProofNumber || '';
      const saved = await existing.save();
      return NextResponse.json({ success: true, data: saved });
    }

    const created = await Customer.create({
      name,
      phone,
      alternatePhone: body.alternatePhone || '',
      address: body.address || '',
      idProofNumber: body.idProofNumber || '',
    });

    return NextResponse.json({ success: true, data: created });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to save customer';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { id, name, phone, alternatePhone, address, idProofNumber } = body;

    if (!id) {
      return NextResponse.json({ success: false, error: 'Customer ID required' }, { status: 400 });
    }

    const conn = await dbConnect();
    if (!conn) {
      return NextResponse.json({ success: false, error: 'Database unavailable' }, { status: 503 });
    }

    const customer = await Customer.findById(id);
    if (!customer) {
      return NextResponse.json({ success: false, error: 'Customer not found' }, { status: 404 });
    }

    if (typeof name === 'string' && name.trim()) customer.name = name.trim();
    if (typeof phone === 'string' && phone.trim()) customer.phone = phone.trim();
    if (alternatePhone !== undefined) customer.alternatePhone = alternatePhone || '';
    if (address !== undefined) customer.address = address || '';
    if (idProofNumber !== undefined) customer.idProofNumber = idProofNumber || '';

    const updated = await customer.save();
    return NextResponse.json({ success: true, data: updated });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to update customer';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
