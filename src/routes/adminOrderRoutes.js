
const express = require("express");
const router = express.Router();

const adminOrderController = require("../controllers/adminOrderController");
const { requireAdmin } = require("../middleware/authMiddleware");

// All order-management routes require admin authentication.
router.use(requireAdmin);

// View orders
router.get("/", adminOrderController.getOrders);
router.get("/flat", adminOrderController.getFlatOrders);
router.post("/", adminOrderController.createManualOrder);
router.post("/vendors/:vendorId/settle", adminOrderController.settleVendor);
router.get("/:id", adminOrderController.getOrderById);

// Manage orders
router.patch("/:id/shipping", adminOrderController.updateShipping);
router.patch("/:id/status", adminOrderController.updateStatus);

module.exports = router;
