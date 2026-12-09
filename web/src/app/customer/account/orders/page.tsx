
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { listCustomerOrdersWithItems, listOrderItemStatusHistory } from '@/lib/db';
import { listShipmentsForCustomer } from '@/lib/shipments';
import OrdersClient from './OrdersClient';

export const dynamic = 'force-dynamic';

export default async function CustomerOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{
    order?: string;
    review?: string;
  }>;
}) {
  const session = await getSession();

  if (!session || session.role !== 'customer') {
    redirect('/auth/login?next=/customer/account/orders');
  }

  const params = await searchParams;

  const parsedOrderId = Number(params.order);
  const parsedReviewItemId = Number(params.review);

  const targetOrderId =
    Number.isSafeInteger(parsedOrderId) && parsedOrderId > 0
      ? parsedOrderId
      : null;

  const targetReviewItemId =
    Number.isSafeInteger(parsedReviewItemId) && parsedReviewItemId > 0
      ? parsedReviewItemId
      : null;

  const [withItems, shipments] = await Promise.all([
    listCustomerOrdersWithItems(session.id),
    listShipmentsForCustomer(session.id),
  ]);

  const trackingByItem = new Map(
    shipments.map((s) => [s.order_item_id, s])
  );
  const statusHistoryByItem = await listOrderItemStatusHistory(
    withItems.flatMap(({ items }) => items.map((item) => item.id)),
  );

  const initial = withItems.map(({ order, items }) => ({
    id: order.id,
    status: order.status,
    method: order.payment_method,
    total: Number(order.total_amount),
    created_at: order.created_at,

    items: items.map((i) => {
      const sh = trackingByItem.get(i.id);
      const activity = [
        ...(statusHistoryByItem.get(i.id) ?? []),
        ...(sh?.status_history ?? []).map(({ status, at, by }) => ({ status, at, by })),
      ].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
      return {
        id: i.id,
        product_id: i.product_id,
        name: i.product_name,
        qty: i.quantity,
        status: i.status,
        price: Number(i.price),
        rating: i.review_rating,
        shipment_status: sh?.status ?? null,
        activity,
        purchase_type: i.purchase_type ?? 'product',
        ticket_code: i.ticket_code ?? null,
        selected_session: i.selected_session ?? null,
        selected_variant: i.selected_variant ?? null,
        attendee_name: i.attendee_name ?? null,
        image_path: i.image_path ?? null,
      };
    }),
  }));

  return (
    <main className="min-h-screen bg-canvas px-4 py-7 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl">
        <OrdersClient
          initial={initial}
          targetOrderId={targetOrderId}
          targetReviewItemId={targetReviewItemId}
        />
      </div>
    </main>
  );
}
