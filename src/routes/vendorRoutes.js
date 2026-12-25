
const express = require("express");
const router = express.Router();

const vendorController = require("../controllers/vendorController");
const { requireAdmin } = require("../middleware/authMiddleware");

// Public route
router.get("/", vendorController.getPublicVendors);

// Admin-only routes
router.get("/admin/all", requireAdmin, vendorController.getAllVendors);
router.post("/admin/create", requireAdmin, vendorController.createVendor);
router.patch("/admin/:id", requireAdmin, vendorController.updateVendor);

router.patch(
  "/admin/:id/status",
  requireAdmin,
  vendorController.setVendorStatus
);

router.patch(
  "/admin/:id/reset-password",
  requireAdmin,
  vendorController.resetVendorPassword
);

module.exports = router;
