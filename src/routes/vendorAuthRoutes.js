
const express = require("express");
const router = express.Router();

const vendorAuthController = require("../controllers/vendorAuthController");
const vendorDashboardController = require("../controllers/vendorDashboardController");
const vendorProductController = require("../controllers/vendorProductController");
const vendorOrderController = require("../controllers/vendorOrderController");

const { requireVendor } = require("../middleware/vendorAuthMiddleware");

// Public vendor login
router.post("/login", vendorAuthController.login);

// Change temporary password
router.post(
  "/change-password",
  requireVendor,
  vendorAuthController.changePassword
);

// Vendor dashboard
router.get(
  "/dashboard",
  requireVendor,
  vendorDashboardController.getDashboard
);

// View own products
router.get(
  "/products",
  requireVendor,
  vendorProductController.getMyProducts
);

// Update own product stock status
router.patch(
  "/products/:id/stock",
  requireVendor,
  vendorProductController.updateStock
);

// Vendor orders & shipping
router.get(
  "/orders",
  requireVendor,
  vendorOrderController.getMyOrders
);

router.patch(
  "/orders/:orderId/ship",
  requireVendor,
  vendorOrderController.shipMyOrder
);

module.exports = router;
