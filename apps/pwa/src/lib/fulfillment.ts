import { store } from './store';
import { getPlanById, OrderDbRecord, EntitlementDbRecord } from '@instasite/shared';

export interface FulfillPaidOrderOptions {
  orderId: string;
  source: 'gateway-callback' | 'admin-manual';
  refId?: string | null;
  adminUserId?: string | null;
}

export interface FulfillPaidOrderResult {
  order: OrderDbRecord;
  entitlement: EntitlementDbRecord | null;
  idempotent: boolean;
}

/**
 * Unified, shared verified-payment fulfillment path used by BOTH:
 * 1. Gateway callback (Task 5.3)
 * 2. Admin manual confirmation for offline payments (Task 7.1)
 *
 * Ensures:
 * - Order is updated to 'paid' status with timestamp and reference ID.
 * - Source metadata ('gateway-callback' or 'admin-manual') and adminUserId are stored in entitlement features JSON.
 * - Direct DB entitlement inserts are never performed bypassing this path.
 * - Idempotency: replayed callbacks or repeated admin confirmations do not create duplicate entitlements.
 */
export function fulfillPaidOrder(options: FulfillPaidOrderOptions): FulfillPaidOrderResult {
  const { orderId, source, refId, adminUserId } = options;

  const order = store.getOrderById(orderId);
  if (!order) {
    throw new Error(`سفارشی با شناسه ${orderId} یافت نشد.`);
  }

  // 1. Idempotency Check: if already paid, return the existing entitlement
  if (order.status === 'paid') {
    const existingEntitlement = store.getEntitlementByOrderId(order.id);
    return {
      order,
      entitlement: existingEntitlement,
      idempotent: true,
    };
  }

  const now = new Date().toISOString();
  const generatedRefId =
    refId ||
    (source === 'admin-manual'
      ? `admin_manual_${adminUserId || 'system'}_${Date.now()}`
      : `ref_${Date.now()}`);

  // 2. Verified: Update order to 'paid'
  const orderUpdates: Partial<Omit<OrderDbRecord, 'id' | 'createdAt'>> = {
    status: 'paid',
    paidAt: now,
    gatewayRefId: generatedRefId,
    errorMessage: null,
  };

  if (source === 'admin-manual') {
    orderUpdates.gateway = 'admin-manual';
  }

  const updatedOrder = store.updateOrder(order.id, orderUpdates);
  if (!updatedOrder) {
    throw new Error(`خطا در به‌روزرسانی وضعیت سفارش ${orderId}.`);
  }

  // 3. Activate Entitlement with metadata snapshot
  const plan = getPlanById(order.planId);
  const baseLimits = plan?.limits || {};

  const metadata: Record<string, any> = {
    source,
    fulfilledAt: now,
  };
  if (adminUserId) {
    metadata.adminUserId = adminUserId;
  }

  const featuresSnapshot = {
    ...baseLimits,
    _meta: metadata,
  };

  const entitlementId = `ent_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const entitlement = store.createEntitlement({
    id: entitlementId,
    userId: order.userId,
    projectId: order.projectId,
    planId: order.planId,
    orderId: order.id,
    status: 'active',
    featuresJson: JSON.stringify(featuresSnapshot),
    startsAt: now,
    expiresAt: null, // Lifetime or renewal date
  });

  return {
    order: updatedOrder,
    entitlement,
    idempotent: false,
  };
}
