const vendorOrderService = require("../services/vendorOrderService");

async function getMyOrders(req, res, next) {
  try {
    const result = await vendorOrderService.getVendorOrders(req.vendor.id);
    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        ok: false,
        message: error.message,
      });
    }
    next(error);
  }
}

async function shipMyOrder(req, res, next) {
  try {
    const order = await vendorOrderService.shipVendorOrder(
      req.vendor.id,
      req.vendor.username,
      req.params.orderId,
      req.body || {}
    );
    return res.status(200).json({
      ok: true,
      message: "Shipping tracking updated.",
      order,
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        ok: false,
        message: error.message,
      });
    }
    next(error);
  }
}

module.exports = {
  getMyOrders,
  shipMyOrder,
};
