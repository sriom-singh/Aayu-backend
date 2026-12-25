
const adminOrderService = require("../services/adminOrderService");

async function getOrders(req, res) {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);

    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(req.query.limit, 10) || 10)
    );

    const search = String(req.query.search || "").trim();
    const status = String(req.query.status || "").trim();

    const result = await adminOrderService.getOrders({
      page,
      limit,
      search,
      status,
    });

    return res.status(200).json({
      ok: true,
      ...result,
    });
  } catch (error) {
    console.error("Admin get orders error:", error);

    return res.status(500).json({
      ok: false,
      message: "Unable to fetch orders.",
    });
  }
}
async function getOrderById(req, res) {
  try {
    const order = await adminOrderService.getOrderById(req.params.id);

    return res.status(200).json({
      ok: true,
      order,
    });
  } catch (error) {
    console.error("Admin get order details error:", error);

    const statusCode = error.statusCode || 500;

    return res.status(statusCode).json({
      ok: false,
      message:
        statusCode === 500
          ? "Unable to fetch order details."
          : error.message,
    });
  }
}

async function updateShipping(req, res) {
  try {
    const { shipping_amount } = req.body;

    const result = await adminOrderService.updateShipping(
      req.params.id,
      shipping_amount,
      req.admin.id
    );

    return res.status(200).json({
      ok: true,
      message: "Shipping confirmed successfully.",
      order: result,
    });
  } catch (error) {
    console.error("Admin update shipping error:", error);

    const statusCode = error.statusCode || 500;

    return res.status(statusCode).json({
      ok: false,
      message:
        statusCode === 500
          ? "Unable to update shipping."
          : error.message,
    });
  }
}

async function getFlatOrders(req, res) {
  try {
    const orders = await adminOrderService.getFlatOrders();
    return res.status(200).json({ ok: true, orders });
  } catch (error) {
    console.error("Admin get flat orders error:", error);
    return res.status(500).json({
      ok: false,
      message: "Unable to fetch orders.",
    });
  }
}

async function createManualOrder(req, res) {
  try {
    const payload = req.body && req.body.order ? req.body.order : req.body;
    const order = await adminOrderService.createManualOrder(payload || {}, req.admin);
    return res.status(201).json({
      ok: true,
      message: "Order created successfully.",
      order,
    });
  } catch (error) {
    console.error("Admin create manual order error:", error);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      ok: false,
      message: statusCode === 500 ? "Unable to create order." : error.message,
    });
  }
}

async function updateStatus(req, res) {
  try {
    const order = await adminOrderService.updateOrderStatusAndTracking(
      req.params.id,
      req.body || {},
      req.admin
    );
    return res.status(200).json({
      ok: true,
      message: "Order updated successfully.",
      order,
    });
  } catch (error) {
    console.error("Admin update order status error:", error);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      ok: false,
      message: statusCode === 500 ? "Unable to update order." : error.message,
    });
  }
}

async function settleVendor(req, res) {
  try {
    const result = await adminOrderService.settleVendorOrders(
      req.params.vendorId,
      req.admin
    );
    return res.status(200).json({
      ok: true,
      message: "Vendor settlement recorded.",
      ...result,
    });
  } catch (error) {
    console.error("Admin settle vendor error:", error);
    const statusCode = error.statusCode || 500;
    return res.status(statusCode).json({
      ok: false,
      message: statusCode === 500 ? "Unable to settle vendor orders." : error.message,
    });
  }
}

module.exports = {
  getOrders,
  getFlatOrders,
  getOrderById,
  updateShipping,
  createManualOrder,
  updateStatus,
  settleVendor,
};
