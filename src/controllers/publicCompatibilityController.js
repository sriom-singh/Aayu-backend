const prisma = require("../config/prisma");
const { validateCreateOrder } = require("../validators/orderValidator");
const { createOrder } = require("../services/orderService");

const STOREFRONT_SETTING_KEYS = [
  "upi",
  "payeeName",
  "payee_name",
  "whatsapp",
  "freeShipAbove",
  "free_ship_above",
  "shipFee",
  "ship_fee",
  "payMode",
  "pay_mode",
];

function settingValue(settings, ...keys) {
  for (const key of keys) {
    if (settings.has(key)) return settings.get(key);
  }
  return null;
}

function settingNumber(settings, fallback, ...keys) {
  const value = Number(settingValue(settings, ...keys));
  return Number.isFinite(value) && value >= 0 ? value : fallback;
}

async function getStorefrontSettings() {
  const rows = await prisma.settings.findMany({
    where: { key: { in: STOREFRONT_SETTING_KEYS } },
    select: { key: true, value: true },
  });
  const settings = new Map(rows.map(({ key, value }) => [key, value]));
  const upi = String(settingValue(settings, "upi") || "").trim();
  const requestedPayMode = settingValue(settings, "payMode", "pay_mode");

  return {
    upi,
    payeeName: String(settingValue(settings, "payeeName", "payee_name") || "").trim(),
    whatsapp: String(settingValue(settings, "whatsapp") || "").trim(),
    freeShipAbove: settingNumber(settings, 0, "freeShipAbove", "free_ship_above"),
    shipFee: settingNumber(settings, 0, "shipFee", "ship_fee"),
    payMode: requestedPayMode === "now" && upi ? "now" : "confirm",
  };
}

async function getPublicConfig(res) {
  const [products, settings] = await Promise.all([
    prisma.products.findMany({
      select: { sku: true, price: true, in_stock: true, is_hidden: true },
    }),
    getStorefrontSettings(),
  ]);
  const productMap = {};

  for (const product of products) {
    productMap[product.sku] = {
      price: Number(product.price),
      inStock: product.in_stock,
      hidden: product.is_hidden,
    };
  }

  return res.json({ ok: true, settings, products: productMap });
}

async function placePublicOrder(body, res) {
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) {
    return res.status(400).json({ ok: false, error: "Your cart is empty." });
  }

  if (
    items.some((item) =>
      !item ||
      typeof item !== "object" ||
      Array.isArray(item) ||
      !String(item.sku || "").trim() ||
      !Number.isInteger(Number(item.qty)) ||
      Number(item.qty) < 1
    )
  ) {
    return res.status(400).json({ ok: false, error: "Invalid order items." });
  }

  const skus = [...new Set(items.map((item) => String(item.sku).trim()))];

  const products = await prisma.products.findMany({
    where: {
      sku: { in: skus },
      is_hidden: false,
      in_stock: true,
      vendors: { is_active: true },
    },
    select: { id: true, sku: true },
  });
  const productIds = new Map(products.map((product) => [product.sku, product.id.toString()]));

  if (productIds.size !== skus.length) {
    return res.status(409).json({
      ok: false,
      stock: true,
      error: "One or more products are unavailable. Please refresh your cart.",
    });
  }

  const validation = validateCreateOrder({
    client_ref: body.clientRef,
    note: typeof body.note === "string" ? body.note : "",
    customer: {
      name: body.customer && body.customer.name,
      phone: body.customer && body.customer.phone,
      address: body.customer && body.customer.address,
      city: body.customer && body.customer.city,
      state: body.customer && body.customer.state,
      pincode: body.customer && (body.customer.pin || body.customer.pincode),
    },
    items: items.map((item) => ({
      product_id: productIds.get(String(item.sku || "").trim()),
      quantity: Number(item.qty),
    })),
  });

  if (!validation.success) {
    return res.status(400).json({
      ok: false,
      error: validation.error.issues[0]?.message || "Invalid order details.",
    });
  }

  const order = await createOrder(validation.data);
  const settings = await getStorefrontSettings();
  const total = order.final_amount === null
    ? Number(order.total_amount) + Number(order.shipping_amount || 0)
    : Number(order.final_amount);
  const pay = settings.payMode === "now" && settings.upi
    ? {
        upi: settings.upi,
        name: settings.payeeName || "AAYUVARAM",
        amount: total,
        note: order.order_number,
      }
    : null;

  return res.status(order.already_exists ? 200 : 201).json({
    ok: true,
    group: order.order_number,
    orderIds: order.orders.map((item) => item.order_number),
    parcels: order.orders.map((item) => ({
      orderId: item.order_number,
      brand: item.brand,
    })),
    total,
    payMode: settings.payMode,
    pay,
  });
}

function digits(value) {
  return String(value || "").replace(/\D/g, "");
}

function phoneMatches(storedPhone, inputDigits) {
  const stored = digits(storedPhone);
  if (!stored || !inputDigits) return false;
  if (inputDigits.length === 4) {
    return stored.slice(-4) === inputDigits;
  }
  if (inputDigits.length >= 10) {
    return stored.slice(-10) === inputDigits.slice(-10);
  }
  return stored === inputDigits;
}

async function trackPublicOrder(body, res) {
  const orderId = String(body.orderId || "").trim().toUpperCase();
  const phone = digits(body.phone);

  if (!orderId || (phone.length !== 4 && phone.length < 10)) {
    return res.status(400).json({
      ok: false,
      error: "Enter your order number and the last 4 digits of your mobile number.",
    });
  }

  const group = await prisma.order_groups.findFirst({
    where: {
      OR: [
        { order_number: orderId },
        { orders: { some: { order_number: orderId } } },
      ],
    },
    include: {
      orders: {
        include: {
          vendors: { select: { brand_name: true } },
          order_items: { select: { product_name: true, quantity: true } },
          order_events: {
            orderBy: { created_at: "asc" },
            select: { status: true, created_at: true },
          },
        },
        orderBy: { id: "asc" },
      },
    },
  });

  if (!group || !phoneMatches(group.phone, phone)) {
    return res.status(404).json({
      ok: false,
      error: "Order not found. Check the order number and phone number.",
    });
  }

  return res.json({
    ok: true,
    orders: group.orders.map((order) => ({
      orderId: order.order_number,
      brand: order.vendors.brand_name,
      amount: Number(order.amount),
      status: order.status,
      createdAt: order.created_at,
      items: order.order_items.map((item) => ({
        name: item.product_name,
        qty: item.quantity,
      })),
      tracking: order.tracking_number || "",
      courier: order.courier || "",
      history: order.order_events.map((event) => ({
        status: event.status,
        at: event.created_at,
      })),
    })),
  });
}

async function publicCompatibilityController(req, res) {
  const { action } = req.body || {};

  if (typeof action !== "string" || !action) {
    return res.status(400).json({ ok: false, error: "Missing or invalid action." });
  }

  try {
    if (action === "health") {
      return res.json({ ok: true, service: "AAYUVARAM API", message: "API is working" });
    }
    if (action === "config") return await getPublicConfig(res);
    if (action === "placeOrder") return await placePublicOrder(req.body, res);
    if (action === "track") return await trackPublicOrder(req.body, res);

    return res.status(404).json({
      ok: false,
      error: `Public action '${action}' is not implemented.`,
    });
  } catch (error) {
    console.error("Public API action failed:", error.message);

    if (error.statusCode) {
      return res.status(error.statusCode).json({ ok: false, error: error.message });
    }
    if (error.code === "P2034") {
      return res.status(409).json({
        ok: false,
        error: "Order processing conflict. Please retry checkout.",
      });
    }
    if (error.code === "P2002") {
      return res.status(409).json({
        ok: false,
        error: "This checkout request has already been processed.",
      });
    }

    return res.status(500).json({
      ok: false,
      error: "The request could not be completed. Please try again.",
    });
  }
}

module.exports = publicCompatibilityController;
