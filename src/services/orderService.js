const prisma = require("../config/prisma");

const { Prisma } = require("@prisma/client");

function createError(message, statusCode = 400) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}


function normalizePrefix(value) {
  const clean = String(value || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 6);
  return clean || "AYV";
}

function formatOrderNumber(id, prefix = "AYV") {
  return `${normalizePrefix(prefix)}-${String(id).padStart(6, "0")}`;
}

function formatVendorOrderNumber(groupNumber, index) {
  return `${groupNumber}-V${String(index).padStart(2, "0")}`;
}

async function getExistingOrder(tx, clientRef) {
  const group = await tx.order_groups.findUnique({
    where: { client_ref: clientRef },
    include: {
      orders: {
        include: {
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
  });

  if (!group) return null;

  return {
    order_number: group.order_number,
    status: group.orders[0]?.status || "Awaiting payment",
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
    final_amount: group.shipping_confirmed
      ? Number(group.total_amount.add(group.shipping_amount).toFixed(2))
      : null,
    orders: group.orders.map((order) => ({
      order_number: order.order_number,
      brand: order.vendors.brand_name,
      amount: Number(order.amount.toFixed(2)),
      commission: Number(order.commission_amount.toFixed(2)),
      vendor_share: Number(order.vendor_share.toFixed(2)),
    })),
    message: "Order already exists.",
    already_exists: true,
  };
}

async function calculateShipping(tx, subtotal) {
  const rows = await tx.settings.findMany({
    where: {
      key: {
        in: ["freeShipAbove", "free_ship_above", "shipFee", "ship_fee"],
      },
    },
    select: { key: true, value: true },
  });
  const settings = new Map(rows.map(({ key, value }) => [key, Number(value)]));
  const freeShipAbove = settings.get("freeShipAbove") ?? settings.get("free_ship_above") ?? 0;
  const shipFee = settings.get("shipFee") ?? settings.get("ship_fee") ?? 0;

  if (
    !Number.isFinite(freeShipAbove) ||
    !Number.isFinite(shipFee) ||
    freeShipAbove < 0 ||
    shipFee < 0
  ) {
    throw createError("Shipping settings are invalid.", 500);
  }

  if (subtotal.isZero() || (freeShipAbove > 0 && subtotal.greaterThanOrEqualTo(freeShipAbove))) {
    return new Prisma.Decimal(0);
  }

  return new Prisma.Decimal(shipFee);
}

async function createOrderAttempt(data) {
  return prisma.$transaction(
    async (tx) => {
      // 1. Prevent duplicate checkout requests.
      const existingOrder = await getExistingOrder(tx, data.client_ref);

      if (existingOrder) {
        return existingOrder;
      }

      // 2. Collect unique product IDs.
      const productIds = [
        ...new Set(data.items.map((item) => String(item.product_id))),
      ];

      const products = await tx.products.findMany({
        where: {
          id: { in: productIds.map((id) => BigInt(id)) },
          is_hidden: false,
          in_stock: true,
          vendors: { is_active: true },
        },
        select: {
          id: true,
          sku: true,
          name: true,
          price: true,
          vendor_id: true,
          in_stock: true,
          is_hidden: true,
          vendors: {
            select: {
              id: true,
              brand_name: true,
              commission_percent: true,
            },
          },
        },
      });

      if (products.length !== productIds.length) {
        throw createError(
          "One or more products are unavailable. Please refresh your cart.",
        );
      }

      // 3. Map products and group cart entries by vendor.
      const productMap = new Map(
        products.map((product) => [product.id.toString(), product]),
      );

      const vendorGroups = new Map();

      for (const item of data.items) {
        const product = productMap.get(String(item.product_id));

        if (!product) {
          throw createError("Product not found.");
        }

        const vendorId = product.vendor_id.toString();

        if (!vendorGroups.has(vendorId)) {
          vendorGroups.set(vendorId, {
            vendor: product.vendors,
            items: [],
            subtotal: new Prisma.Decimal(0),
          });
        }

        const group = vendorGroups.get(vendorId);

        const lineTotal = product.price.mul(item.quantity);

        group.subtotal = group.subtotal.add(lineTotal);

        group.items.push({
          product_id: product.id,
          sku: product.sku,
          product_name: product.name,
          quantity: item.quantity,
          unit_price: product.price,
          line_total: lineTotal,
        });
      }

      // 4. Calculate the complete product subtotal.
      let totalAmount = new Prisma.Decimal(0);

      for (const group of vendorGroups.values()) {
        totalAmount = totalAmount.add(group.subtotal);
      }

      const shippingAmount = await calculateShipping(tx, totalAmount);

      // 5. Create customer order group.
      const orderGroup = await tx.order_groups.create({
        data: {
          client_ref: data.client_ref,
          customer_name: data.customer.name,
          phone: data.customer.phone,
          address: data.customer.address,
          city: data.customer.city || null,
          state: data.customer.state || null,
          pincode: data.customer.pincode || null,
          total_amount: totalAmount,
          shipping_amount: shippingAmount,
          shipping_confirmed: true,
          confirmed_at: new Date(),
        },
      });

      const prefixRow = await tx.settings.findUnique({
        where: { key: "prefix" },
        select: { value: true },
      });
      const groupOrderNumber = formatOrderNumber(orderGroup.id, prefixRow?.value);

      await tx.order_groups.update({
        where: { id: orderGroup.id },
        data: { order_number: groupOrderNumber },
      });

      // 6. Create individual brand orders.
      let vendorIndex = 1;
      const createdOrders = [];

      for (const [vendorId, group] of vendorGroups) {
        const commissionPercent = group.vendor.commission_percent;

        if (commissionPercent.lt(0) || commissionPercent.gt(100)) {
          throw createError(
            `Invalid commission percentage for vendor ${group.vendor.brand_name}.`,
            500,
          );
        }
        const commissionAmount = group.subtotal
          .mul(commissionPercent)
          .div(100)
          .toDecimalPlaces(2);

        const vendorShare = group.subtotal.sub(commissionAmount);

        const vendorOrder = await tx.orders.create({
          data: {
            order_number: formatVendorOrderNumber(
              groupOrderNumber,
              vendorIndex,
            ),
            group_id: orderGroup.id,
            vendor_id: BigInt(vendorId),
            status: "Awaiting payment",
            amount: group.subtotal,
            commission_amount: commissionAmount,
            vendor_share: vendorShare,
            shipping_amount: new Prisma.Decimal(0),
            source: "website",
            website_ref: data.client_ref,
            order_items: {
              create: group.items,
            },
            order_events: {
              create: {
                status: "Awaiting payment",
                note: data.note
                  ? `Customer note: ${data.note}`
                  : "Customer placed order. Payment pending admin confirmation.",
                changed_by: "system",
              },
            },
          },
        });

        createdOrders.push({
          order_number: vendorOrder.order_number,
          brand: group.vendor.brand_name,
          amount: Number(group.subtotal.toFixed(2)),
          commission: Number(commissionAmount.toFixed(2)),
          vendor_share: Number(vendorShare.toFixed(2)),
        });

        vendorIndex++;
      }

      // 7. Return customer-facing order details.
      return {
        order_number: groupOrderNumber,
        status: "Awaiting payment",
        customer: {
          name: data.customer.name,
          phone: data.customer.phone,
          address: data.customer.address,
          city: data.customer.city || "",
          state: data.customer.state || "",
          pincode: data.customer.pincode || "",
        },
        total_amount: Number(totalAmount.toFixed(2)),
        shipping_amount: Number(shippingAmount.toFixed(2)),
        shipping_confirmed: true,
        final_amount: Number(totalAmount.add(shippingAmount).toFixed(2)),
        orders: createdOrders,
        message: "Order placed successfully. Awaiting payment confirmation.",
        already_exists: false,
      };
    },
    {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    },
  );
}

async function createOrder(data) {
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await createOrderAttempt(data);
    } catch (error) {
      // Retry serialization conflicts.
      if (error.code === "P2034" && attempt < maxAttempts) {
        console.warn(
          `Order transaction conflict. Retrying (${attempt + 1}/${maxAttempts})...`,
        );

        await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
        continue;
      }

      // Another request may have created the same checkout.
      if (error.code === "P2002") {
        const existingOrder = await getExistingOrder(prisma, data.client_ref);

        if (existingOrder) {
          return existingOrder;
        }
      }

      throw error;
    }
  }
}

module.exports = {
  createOrder,
};
