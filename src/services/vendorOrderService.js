const prisma = require("../config/prisma");

const ADDRESS_VISIBLE_STATUSES = new Set([
  "Paid",
  "Sent to vendor",
  "Shipped",
  "Delivered",
  "Returned",
]);

const SHIPPABLE_STATUSES = new Set(["Paid", "Sent to vendor", "Shipped"]);

function serializeVendorOrder(order, vendor) {
  const group = order.order_groups || {};
  const amount = Number(order.amount);
  const commission = Number(order.commission_amount);
  const vendorShare = Number(order.vendor_share);
  const commissionPct = vendor.commission_percent !== undefined
    ? Number(vendor.commission_percent)
    : (amount > 0 ? Math.round((commission / amount) * 10000) / 100 : 0);

  const paidEvent = (order.order_events || []).find((e) => e.status === "Paid");
  const noteEvent = (order.order_events || []).find(
    (e) => e.note && e.note.startsWith("Customer note: ")
  );
  const showAddress = ADDRESS_VISIBLE_STATUSES.has(order.status);

  return {
    id: order.id.toString(),
    orderId: order.order_number,
    status: order.status,
    amount,
    commissionPct,
    commission,
    vendorShare,
    collectedBy: "aayuvaram",
    settled: order.is_settled,
    tracking: order.tracking_number || "",
    courier: order.courier || "",
    note: noteEvent ? noteEvent.note.slice("Customer note: ".length) : "",
    createdAt: order.created_at,
    paidAt: paidEvent ? paidEvent.created_at : null,
    deliveredAt: order.delivered_at || null,
    items: (order.order_items || []).map((item) => ({
      name: item.product_name,
      sku: item.sku,
      qty: item.quantity,
      price: Number(item.unit_price),
    })),
    customer: showAddress
      ? {
          name: group.customer_name || "",
          phone: group.phone || "",
          address: group.address || "",
          city: group.city || "",
          state: group.state || "",
          pin: group.pincode || "",
        }
      : null,
  };
}

async function getVendorOrders(vendorId) {
  const id = BigInt(vendorId);

  const [vendor, orders] = await Promise.all([
    prisma.vendors.findUnique({
      where: { id },
      select: {
        id: true,
        brand_name: true,
        username: true,
        commission_percent: true,
        whatsapp: true,
        email: true,
        is_active: true,
        must_change_password: true,
      },
    }),
    prisma.orders.findMany({
      where: { vendor_id: id },
      orderBy: { created_at: "desc" },
      include: {
        order_groups: true,
        order_items: { orderBy: { id: "asc" } },
        order_events: { orderBy: { created_at: "asc" } },
      },
    }),
  ]);

  if (!vendor || !vendor.is_active) {
    const error = new Error("Vendor account not available");
    error.statusCode = 403;
    throw error;
  }

  return {
    vendor: {
      id: vendor.id.toString(),
      name: vendor.brand_name,
      brand_name: vendor.brand_name,
      username: vendor.username,
      commission: Number(vendor.commission_percent),
      whatsapp: vendor.whatsapp,
      email: vendor.email,
      must_change_password: vendor.must_change_password,
    },
    orders: orders.map((order) => serializeVendorOrder(order, vendor)),
  };
}

async function shipVendorOrder(vendorId, vendorUsername, orderIdOrNumber, payload) {
  const tracking = String(payload.tracking || "").trim();
  const courier = String(payload.courier || "").trim();

  if (!tracking) {
    const error = new Error("Enter the tracking number.");
    error.statusCode = 400;
    throw error;
  }

  const raw = String(orderIdOrNumber || "").trim();
  const where = /^[1-9]\d*$/.test(raw)
    ? { id: BigInt(raw) }
    : { order_number: raw.toUpperCase() };

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.orders.findUnique({
      where,
      include: {
        vendors: {
          select: { id: true, commission_percent: true },
        },
      },
    });

    if (!existing || existing.vendor_id !== BigInt(vendorId)) {
      const error = new Error("Order not found.");
      error.statusCode = 404;
      throw error;
    }

    if (!SHIPPABLE_STATUSES.has(existing.status)) {
      const error = new Error("Order cannot be marked shipped in its current status.");
      error.statusCode = 409;
      throw error;
    }

    await tx.orders.update({
      where: { id: existing.id },
      data: {
        status: "Shipped",
        tracking_number: tracking,
        courier: courier || null,
        updated_at: new Date(),
      },
    });

    await tx.order_events.create({
      data: {
        order_id: existing.id,
        status: "Shipped",
        note: `Tracking${courier ? ` (${courier})` : ""}: ${tracking}`,
        changed_by: vendorUsername ? `vendor:${vendorUsername}` : "vendor",
      },
    });

    return tx.orders.findUnique({
      where: { id: existing.id },
      include: {
        order_groups: true,
        vendors: { select: { commission_percent: true } },
        order_items: { orderBy: { id: "asc" } },
        order_events: { orderBy: { created_at: "asc" } },
      },
    });
  });

  return serializeVendorOrder(updated, updated.vendors || {});
}

module.exports = {
  getVendorOrders,
  shipVendorOrder,
};
