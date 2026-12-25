
const prisma = require("../config/prisma");
const { Prisma } = require("@prisma/client");
const adminSettingsService = require("./adminSettingsService");

const VALID_STATUSES = [
  "Awaiting payment",
  "Paid",
  "Sent to vendor",
  "Shipped",
  "Delivered",
  "Returned",
  "Cancelled",
];

function serializeFlatOrder(order, storeSettings) {
  const group = order.order_groups || {};
  const vendor = order.vendors || {};
  const amount = Number(order.amount);
  const commission = Number(order.commission_amount);
  const vendorShare = Number(order.vendor_share);
  const shipping = Number(order.shipping_amount || group.shipping_amount || 0);
  const commissionPct = vendor.commission_percent !== undefined
    ? Number(vendor.commission_percent)
    : (amount > 0 ? Math.round((commission / amount) * 10000) / 100 : 0);

  const paidEvent = (order.order_events || []).find((e) => e.status === "Paid");
  const noteEvent = (order.order_events || []).find(
    (e) => e.note && e.note.startsWith("Customer note: ")
  );

  return {
    id: order.id.toString(),
    orderId: order.order_number,
    group: group.order_number || order.order_number,
    groupId: group.id ? group.id.toString() : null,
    vendorId: order.vendor_id.toString(),
    vendorName: vendor.brand_name || "",
    collectedBy: "aayuvaram",
    payeeName: storeSettings.payeeName || "AAYUVARAM",
    payeeUpi: storeSettings.upi || "",
    amount,
    shipping,
    commissionPct,
    commission,
    vendorShare,
    status: order.status,
    settled: order.is_settled,
    tracking: order.tracking_number || "",
    courier: order.courier || "",
    source: order.source || "Website",
    webRef: order.website_ref || "",
    note: noteEvent ? noteEvent.note.slice("Customer note: ".length) : "",
    createdAt: order.created_at,
    paidAt: paidEvent ? paidEvent.created_at : null,
    deliveredAt: order.delivered_at || null,
    customer: {
      name: group.customer_name || "",
      phone: group.phone || "",
      address: group.address || "",
      city: group.city || "",
      state: group.state || "",
      pin: group.pincode || "",
    },
    items: (order.order_items || []).map((item) => ({
      name: item.product_name,
      sku: item.sku,
      qty: item.quantity,
      price: Number(item.unit_price),
    })),
    history: (order.order_events || [])
      .slice()
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .map((ev) => ({
        status: ev.status,
        at: ev.created_at,
        by: ev.changed_by || "",
        note: ev.note || "",
      })),
  };
}

async function getFlatOrders() {
  const [{ settings }, orders] = await Promise.all([
    adminSettingsService.getSettings(),
    prisma.orders.findMany({
      orderBy: { created_at: "desc" },
      include: {
        order_groups: true,
        vendors: {
          select: {
            id: true,
            brand_name: true,
            commission_percent: true,
          },
        },
        order_items: { orderBy: { id: "asc" } },
        order_events: { orderBy: { created_at: "asc" } },
      },
    }),
  ]);

  return orders.map((order) => serializeFlatOrder(order, settings));
}

async function findOrderByIdOrNumber(tx, idOrNumber) {
  const raw = String(idOrNumber || "").trim();
  if (!raw) return null;

  if (/^[1-9]\d*$/.test(raw)) {
    return tx.orders.findUnique({
      where: { id: BigInt(raw) },
      include: { order_groups: true },
    });
  }

  return tx.orders.findUnique({
    where: { order_number: raw.toUpperCase() },
    include: { order_groups: true },
  });
}

async function updateOrderStatusAndTracking(idOrNumber, payload, admin) {
  const hasStatus = payload.status !== undefined && payload.status !== "";
  const hasTracking = payload.tracking !== undefined;
  const hasCourier = payload.courier !== undefined;

  if (!hasStatus && !hasTracking && !hasCourier) {
    const error = new Error("Nothing to update.");
    error.statusCode = 400;
    throw error;
  }

  if (hasStatus && !VALID_STATUSES.includes(payload.status)) {
    const error = new Error("Invalid order status.");
    error.statusCode = 400;
    throw error;
  }

  const { settings } = await adminSettingsService.getSettings();

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await findOrderByIdOrNumber(tx, idOrNumber);
    if (!existing) {
      const error = new Error("Order not found.");
      error.statusCode = 404;
      throw error;
    }

    const data = { updated_at: new Date() };
    if (hasTracking) data.tracking_number = String(payload.tracking || "").trim() || null;
    if (hasCourier) data.courier = String(payload.courier || "").trim() || null;
    if (hasStatus) {
      data.status = payload.status;
      if (payload.status === "Delivered" && !existing.delivered_at) {
        data.delivered_at = new Date();
      }
    }

    await tx.orders.update({
      where: { id: existing.id },
      data,
    });

    if (hasStatus && payload.status !== existing.status) {
      await tx.order_events.create({
        data: {
          order_id: existing.id,
          status: payload.status,
          note: payload.note ? String(payload.note).trim() : null,
          changed_by: admin?.username ? `admin:${admin.username}` : "admin",
        },
      });

      if (payload.status === "Paid" && existing.group_id) {
        const existingPayment = await tx.payments.findFirst({
          where: { order_group_id: existing.group_id },
          select: { id: true },
        });
        if (existingPayment) {
          await tx.payments.update({
            where: { id: existingPayment.id },
            data: {
              payment_status: "verified",
              verified_by: admin?.id ? BigInt(admin.id) : null,
              verified_at: new Date(),
              updated_at: new Date(),
            },
          });
        } else {
          await tx.payments.create({
            data: {
              order_group_id: existing.group_id,
              amount: existing.order_groups?.total_amount || existing.amount,
              currency: "INR",
              payment_method: "UPI",
              payment_status: "verified",
              recorded_by: admin?.id ? BigInt(admin.id) : null,
              verified_by: admin?.id ? BigInt(admin.id) : null,
              received_at: new Date(),
              verified_at: new Date(),
            },
          });
        }
      }
    } else if (hasTracking || hasCourier) {
      const tr = data.tracking_number ?? existing.tracking_number;
      const cr = data.courier ?? existing.courier;
      await tx.order_events.create({
        data: {
          order_id: existing.id,
          status: existing.status,
          note: `Tracking updated${cr ? ` (${cr})` : ""}${tr ? `: ${tr}` : ""}`,
          changed_by: admin?.username ? `admin:${admin.username}` : "admin",
        },
      });
    }

    return tx.orders.findUnique({
      where: { id: existing.id },
      include: {
        order_groups: true,
        vendors: {
          select: {
            id: true,
            brand_name: true,
            commission_percent: true,
          },
        },
        order_items: { orderBy: { id: "asc" } },
        order_events: { orderBy: { created_at: "asc" } },
      },
    });
  });

  return serializeFlatOrder(updated, settings);
}

async function createManualOrder(input, admin) {
  const vendorIdStr = String(input.vendorId || "").trim();
  if (!/^[1-9]\d*$/.test(vendorIdStr)) {
    const error = new Error("Select a valid brand.");
    error.statusCode = 400;
    throw error;
  }

  const rawItems = Array.isArray(input.items) ? input.items : [];
  const validItems = rawItems.filter((it) => it && String(it.name || "").trim());
  if (!validItems.length) {
    const error = new Error("Add at least one item.");
    error.statusCode = 400;
    throw error;
  }

  const customer = input.customer || {};
  const custName = String(customer.name || "").trim();
  const custPhone = String(customer.phone || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  const custAddr = String(customer.address || "").trim();
  if (custName.length < 2) {
    const error = new Error("Customer name is required.");
    error.statusCode = 400;
    throw error;
  }
  if (!/^\d{10,15}$/.test(custPhone)) {
    const error = new Error("Enter a valid customer mobile number.");
    error.statusCode = 400;
    throw error;
  }
  if (custAddr.length < 5) {
    const error = new Error("Customer delivery address is required.");
    error.statusCode = 400;
    throw error;
  }

  const { settings } = await adminSettingsService.getSettings();

  const created = await prisma.$transaction(async (tx) => {
    const vendor = await tx.vendors.findUnique({
      where: { id: BigInt(vendorIdStr) },
      select: { id: true, brand_name: true, commission_percent: true },
    });
    if (!vendor) {
      const error = new Error("Selected brand not found.");
      error.statusCode = 404;
      throw error;
    }

    const skus = [...new Set(validItems.map((it) => String(it.sku || "").trim()).filter(Boolean))];
    const dbProducts = skus.length
      ? await tx.products.findMany({
          where: { sku: { in: skus } },
          select: { id: true, sku: true },
        })
      : [];
    const skuToProductId = new Map(dbProducts.map((p) => [p.sku, p.id]));

    let computedItemsTotal = new Prisma.Decimal(0);
    const preparedItems = validItems.map((it) => {
      const qty = Math.max(1, Number.parseInt(it.qty, 10) || 1);
      const unitPrice = new Prisma.Decimal(Math.max(0, Number(it.price) || 0)).toDecimalPlaces(2);
      const lineTotal = unitPrice.mul(qty).toDecimalPlaces(2);
      computedItemsTotal = computedItemsTotal.add(lineTotal);
      const sku = String(it.sku || "").trim() || "MANUAL";
      return {
        product_id: skuToProductId.get(sku) || null,
        sku,
        product_name: String(it.name).trim().slice(0, 255),
        quantity: qty,
        unit_price: unitPrice,
        line_total: lineTotal,
      };
    });

    const shippingDec = new Prisma.Decimal(Math.max(0, Number(input.shipping) || 0)).toDecimalPlaces(2);
    const overrideAmount = Number(input.amount);
    const totalDec = Number.isFinite(overrideAmount) && overrideAmount > 0
      ? new Prisma.Decimal(overrideAmount).toDecimalPlaces(2)
      : computedItemsTotal.add(shippingDec).toDecimalPlaces(2);

    const commissionPct = vendor.commission_percent;
    const commissionAmount = totalDec.mul(commissionPct).div(100).toDecimalPlaces(2);
    const vendorShare = totalDec.sub(commissionAmount);

    const group = await tx.order_groups.create({
      data: {
        customer_name: custName,
        phone: custPhone,
        address: custAddr,
        city: String(customer.city || "").trim() || null,
        state: String(customer.state || "").trim() || null,
        pincode: String(customer.pin || customer.pincode || "").trim() || null,
        total_amount: totalDec.sub(shippingDec).gte(0) ? totalDec.sub(shippingDec) : totalDec,
        shipping_amount: shippingDec,
        shipping_confirmed: true,
        confirmed_at: new Date(),
        confirmed_by: admin?.id ? BigInt(admin.id) : null,
      },
    });

    const prefix = adminSettingsService.normalizePrefix(settings.prefix);
    const groupOrderNumber = `${prefix}-${String(group.id).padStart(6, "0")}`;

    await tx.order_groups.update({
      where: { id: group.id },
      data: { order_number: groupOrderNumber },
    });

    const noteText = String(input.note || "").trim();
    const order = await tx.orders.create({
      data: {
        order_number: `${groupOrderNumber}-V01`,
        group_id: group.id,
        vendor_id: vendor.id,
        status: "Awaiting payment",
        amount: totalDec,
        commission_amount: commissionAmount,
        vendor_share: vendorShare,
        shipping_amount: shippingDec,
        source: String(input.source || "WhatsApp").trim() || "WhatsApp",
        website_ref: String(input.webRef || "").trim() || null,
        order_items: { create: preparedItems },
        order_events: {
          create: {
            status: "Awaiting payment",
            note: noteText ? `Customer note: ${noteText}` : "Manual order created by admin.",
            changed_by: admin?.username ? `admin:${admin.username}` : "admin",
          },
        },
      },
      include: {
        order_groups: true,
        vendors: {
          select: {
            id: true,
            brand_name: true,
            commission_percent: true,
          },
        },
        order_items: { orderBy: { id: "asc" } },
        order_events: { orderBy: { created_at: "asc" } },
      },
    });

    return order;
  });

  return serializeFlatOrder(created, settings);
}

async function settleVendorOrders(vendorId, admin) {
  if (!/^[1-9]\d*$/.test(String(vendorId || ""))) {
    const error = new Error("Invalid vendor ID.");
    error.statusCode = 400;
    throw error;
  }

  return prisma.$transaction(async (tx) => {
    const pending = await tx.orders.findMany({
      where: {
        vendor_id: BigInt(vendorId),
        status: "Delivered",
        is_settled: false,
      },
      select: { id: true },
    });

    if (!pending.length) {
      return { settledCount: 0 };
    }

    const ids = pending.map((o) => o.id);
    await tx.orders.updateMany({
      where: { id: { in: ids } },
      data: { is_settled: true, updated_at: new Date() },
    });

    await tx.order_events.createMany({
      data: ids.map((id) => ({
        order_id: id,
        status: "Delivered",
        note: "Weekly settlement completed",
        changed_by: admin?.username ? `admin:${admin.username}` : "admin",
      })),
    });

    return { settledCount: ids.length };
  });
}

async function getOrders({
  page = 1,
  limit = 10,
  search = "",
  status = "",
}) {
  const skip = (page - 1) * limit;

  const where = {};

  // Search customer and order details.
  if (search) {
    where.OR = [
      {
        order_number: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        customer_name: {
          contains: search,
          mode: "insensitive",
        },
      },
      {
        phone: {
          contains: search,
        },
      },
      {
        orders: {
          some: {
            order_number: {
              contains: search,
              mode: "insensitive",
            },
          },
        },
      },
    ];
  }

  // Filter customer groups by vendor-order status.
  if (status) {
    where.orders = {
      some: {
        status,
      },
    };
  }

  const [orders, total] = await prisma.$transaction([
    prisma.order_groups.findMany({
      where,
      skip,
      take: limit,
      orderBy: {
        created_at: "desc",
      },
      include: {
        orders: {
          select: {
            id: true,
            order_number: true,
            status: true,
            amount: true,
            commission_amount: true,
            vendor_share: true,
            vendors: {
              select: {
                brand_name: true,
              },
            },
          },
          orderBy: {
            id: "asc",
          },
        },
      },
    }),

    prisma.order_groups.count({ where }),
  ]);

  return {
    orders: orders.map((group) => ({
      id: group.id.toString(),
      order_number: group.order_number,
      customer: {
        name: group.customer_name,
        phone: group.phone,
        address: group.address,
        city: group.city || "",
        state: group.state || "",
        pincode: group.pincode || "",
      },
      total_amount: Number(group.total_amount.toFixed(2)),
      shipping_amount: Number(group.shipping_amount.toFixed(2)),
      shipping_confirmed: group.shipping_confirmed,
      created_at: group.created_at,
      vendor_orders: group.orders.map((order) => ({
        id: order.id.toString(),
        order_number: order.order_number,
        brand: order.vendors.brand_name,
        status: order.status,
        amount: Number(order.amount.toFixed(2)),
        commission: Number(order.commission_amount.toFixed(2)),
        vendor_share: Number(order.vendor_share.toFixed(2)),
      })),
    })),
    pagination: {
      total,
      page,
      limit,
      total_pages: Math.ceil(total / limit),
    },
  };
}

async function getOrderById(id) {
  if (!/^[1-9]\d*$/.test(String(id))) {
    const error = new Error("Invalid order ID.");
    error.statusCode = 400;
    throw error;
  }

  const group = await prisma.order_groups.findUnique({
    where: {
      id: BigInt(id),
    },
    include: {
      orders: {
        include: {
          vendors: {
            select: {
              id: true,
              brand_name: true,
              whatsapp: true,
              email: true,
            },
          },
          order_items: {
            select: {
              id: true,
              product_id: true,
              sku: true,
              product_name: true,
              quantity: true,
              unit_price: true,
              line_total: true,
            },
          },
          order_events: {
            orderBy: {
              created_at: "desc",
            },
          },
        },
        orderBy: {
          id: "asc",
        },
      },
      payments: {
        orderBy: {
          created_at: "desc",
        },
      },
    },
  });

  if (!group) {
    const error = new Error("Order not found.");
    error.statusCode = 404;
    throw error;
  }

  return {
    id: group.id.toString(),
    order_number: group.order_number,
    client_ref: group.client_ref,

    customer: {
      name: group.customer_name,
      phone: group.phone,
      address: group.address,
      city: group.city || "",
      state: group.state || "",
      pincode: group.pincode || "",
    },

    amounts: {
      subtotal: Number(group.total_amount.toFixed(2)),
      shipping: Number(group.shipping_amount.toFixed(2)),
      shipping_confirmed: group.shipping_confirmed,
      final_amount: group.shipping_confirmed
        ? Number(
            group.total_amount.add(group.shipping_amount).toFixed(2)
          )
        : null,
    },

    confirmation: {
      confirmed_at: group.confirmed_at,
      confirmed_by: group.confirmed_by?.toString() || null,
    },

    created_at: group.created_at,

    vendor_orders: group.orders.map((order) => ({
      id: order.id.toString(),
      order_number: order.order_number,
      vendor: {
        id: order.vendors.id.toString(),
        brand: order.vendors.brand_name,
        whatsapp: order.vendors.whatsapp,
        email: order.vendors.email,
      },

      status: order.status,

      amounts: {
        subtotal: Number(order.amount.toFixed(2)),
        shipping: Number(order.shipping_amount.toFixed(2)),
        commission: Number(order.commission_amount.toFixed(2)),
        vendor_share: Number(order.vendor_share.toFixed(2)),
      },

      tracking: {
        courier: order.courier,
        tracking_number: order.tracking_number,
      },

      settlement: {
        is_settled: order.is_settled,
      },

      delivered_at: order.delivered_at,
      created_at: order.created_at,
      updated_at: order.updated_at,

      items: order.order_items.map((item) => ({
        id: item.id.toString(),
        product_id: item.product_id?.toString() || null,
        sku: item.sku,
        product_name: item.product_name,
        quantity: item.quantity,
        unit_price: Number(item.unit_price.toFixed(2)),
        line_total: Number(item.line_total.toFixed(2)),
      })),

      status_history: order.order_events.map((event) => ({
        id: event.id.toString(),
        status: event.status,
        note: event.note,
        changed_by: event.changed_by,
        created_at: event.created_at,
      })),
    })),

    payments: group.payments.map((payment) => ({
      id: payment.id.toString(),
      amount: Number(payment.amount.toFixed(2)),
      currency: payment.currency,
      payment_method: payment.payment_method,
      transaction_reference: payment.transaction_reference,
      payment_status: payment.payment_status,
      proof_url: payment.proof_url,
      customer_note: payment.customer_note,
      admin_note: payment.admin_note,
      recorded_by: payment.recorded_by?.toString() || null,
      verified_by: payment.verified_by?.toString() || null,
      received_at: payment.received_at,
      verified_at: payment.verified_at,
      created_at: payment.created_at,
    })),
  };
}

async function updateShipping(id, shippingAmount, adminId) {
  if (!/^[1-9]\d*$/.test(String(id))) {
    const error = new Error("Invalid order ID.");
    error.statusCode = 400;
    throw error;
  }

  if (
    shippingAmount === undefined ||
    !/^\d+(\.\d{1,2})?$/.test(String(shippingAmount)) ||
    !Number.isFinite(Number(shippingAmount))
  ) {
    const error = new Error("Enter a valid shipping amount with up to 2 decimal places.");
    error.statusCode = 400;
    throw error;
  }

  const shippingCents = Math.round(Number(shippingAmount) * 100);

  return prisma.$transaction(async (tx) => {
    const group = await tx.order_groups.findUnique({
      where: { id: BigInt(id) },
      include: {
        orders: {
          orderBy: { id: "asc" },
        },
      },
    });

    if (!group) {
      const error = new Error("Order not found.");
      error.statusCode = 404;
      throw error;
    }

    if (group.shipping_confirmed) {
      const error = new Error("Shipping has already been confirmed.");
      error.statusCode = 409;
      throw error;
    }

    if (!group.orders.length) {
      const error = new Error("No vendor orders found.");
      error.statusCode = 400;
      throw error;
    }

    const vendorAmounts = group.orders.map((order) =>
      Math.round(Number(order.amount) * 100)
    );

    const totalSubtotalCents = vendorAmounts.reduce(
      (sum, amount) => sum + amount,
      0
    );

    if (totalSubtotalCents <= 0) {
      const error = new Error("Cannot allocate shipping to a zero-value order.");
      error.statusCode = 400;
      throw error;
    }

    let allocatedCents = 0;

    for (let i = 0; i < group.orders.length; i++) {
      const isLast = i === group.orders.length - 1;

      const orderShippingCents = isLast
        ? shippingCents - allocatedCents
        : Math.floor(
            (shippingCents * vendorAmounts[i]) / totalSubtotalCents
          );

      allocatedCents += orderShippingCents;

      await tx.orders.update({
        where: { id: group.orders[i].id },
        data: {
          shipping_amount: (orderShippingCents / 100).toFixed(2),
        },
      });
    }

    const updatedGroup = await tx.order_groups.update({
      where: { id: BigInt(id) },
      data: {
        shipping_amount: (shippingCents / 100).toFixed(2),
        shipping_confirmed: true,
        confirmed_at: new Date(),
        confirmed_by: BigInt(adminId),
      },
    });

    return {
      id: updatedGroup.id.toString(),
      order_number: updatedGroup.order_number,
      subtotal: Number(updatedGroup.total_amount.toFixed(2)),
      shipping: Number(updatedGroup.shipping_amount.toFixed(2)),
      final_amount: Number(
        updatedGroup.total_amount
          .add(updatedGroup.shipping_amount)
          .toFixed(2)
      ),
      shipping_confirmed: updatedGroup.shipping_confirmed,
      vendor_shipping: group.orders.map((order, index) => ({
        order_number: order.order_number,
        shipping_amount: Number(
          (
            (index === group.orders.length - 1
              ? shippingCents - group.orders
                  .slice(0, index)
                  .reduce(
                    (sum, _, previousIndex) =>
                      sum +
                      Math.floor(
                        (shippingCents * vendorAmounts[previousIndex]) /
                          totalSubtotalCents
                      ),
                    0
                  )
              : Math.floor(
                  (shippingCents * vendorAmounts[index]) /
                    totalSubtotalCents
                )) / 100
          ).toFixed(2)
        ),
      })),
    };
  });
}

module.exports = {
  getOrders,
  getOrderById,
  updateShipping,
  getFlatOrders,
  updateOrderStatusAndTracking,
  createManualOrder,
  settleVendorOrders,
};
