import { NextResponse } from 'next/server';
import { store } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { projectId, customerName, customerPhone, selectedService, preferredTime } = body;

    if (!customerName || !customerPhone) {
      return NextResponse.json({ error: 'نام و شماره تماس الزامی است.' }, { status: 400 });
    }

    const booking = store.addBooking({
      projectId,
      customerName,
      customerPhone,
      selectedService: selectedService || 'عمومی',
      preferredTime: preferredTime || 'عصر',
    });

    return NextResponse.json({ success: true, booking });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function GET() {
  const bookings = store.getBookings();
  return NextResponse.json({ success: true, bookings });
}
