
const express = require("express");
const router = express.Router();

const adminController = require("../controllers/adminController");
const { requireAdmin } = require("../middleware/authMiddleware");

// Public login
router.post("/login", adminController.login);

// Protected routes
router.get("/dashboard", requireAdmin, adminController.dashboard);
router.get("/dashboard/stats", requireAdmin, adminController.getDashboardStats);
router.post("/change-password", requireAdmin, adminController.changePassword);

module.exports = router;
