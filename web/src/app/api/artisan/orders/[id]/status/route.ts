import { NextResponse } from 'next/server';
import { getVerifiedArtisanSession } from '@/lib/artisanAuth';
import { updateOrderItemStatus, getOrderItem, getOrder, pushNotification } from '@/lib/db';
import { getShipmentByOrderItem } from '@/lib/shipments';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getVerifiedArtisanSession();
  if (!session || session.role !== 'artisan') {
    return NextResponse.json({ status: 'error' }, { status: 401 });
  }
  const { id } = await params;
  const { status } = (await req.json()) as { status?: string };
  if (status === 'received') {
    return NextResponse.json(
      { status: 'error', message: 'Only the customer can confirm receipt of this item.' },
      { status: 403 }
    );
  }
  const allowed = ['preparing', 'ready_to_ship', 'shipped', 'cancelled', 'no_show'];
  if (!status || !allowed.includes(status)) {
    return NextResponse.json({ status: 'error', message: 'Invalid status.' }, { status: 400 });
  }

  const item = await getOrderItem(Number(id));
  if (!item || item.artisan_id !== session.id) {
    return NextResponse.json({ status: 'error', message: 'Order item not found.' }, { status: 404 });
  }

  let shipment = null;
  if (status === 'shipped') {
    if (item.status !== 'ready_to_ship') {
      return NextResponse.json(
        { status: 'error', message: 'The item must be ready to ship before it can be marked shipped.' },
        { status: 409 }
      );
    }
    shipment = await getShipmentByOrderItem(item.id);
    if (!shipment) {
      return NextResponse.json(
        { status: 'error', message: 'Book a J&T shipment before marking this item as shipped.' },
        { status: 409 }
      );
    }
  }

  await updateOrderItemStatus(item.id, status);
  const order = await getOrder(item.order_id);
  if (order) {
    const msgs: Record<string, string> = {
      preparing: `⏳ The artisan is now preparing your order for '${item.product_name}'.`,
      ready_to_ship: `📦 Your order for '${item.product_name}' is packed and ready to ship!`,
      shipped: `🚚 Your order for '${item.product_name}' has been handed to J&T Express. Tracking number: ${shipment?.tracking_number ?? 'available in My Orders & Purchases'}.`,
      cancelled: `❌ Your order for '${item.product_name}' has been cancelled by the artisan.`,
      no_show: `⚠️ You were marked absent for '${item.product_name}'. Please contact support.`,
    };
    await pushNotification({
      userId: order.customer_id, role: 'customer', type: 'order_update',
      message: msgs[status] ?? `Order update for '${item.product_name}'.`,
      data: { order_item_id: item.id, order_id: order.id },
    });
  }
  return NextResponse.json({ status: 'success' });
}
