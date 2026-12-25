
const express = require("express");
const router = express.Router();

const categoryController = require("../controllers/adminCategoryController");
const { requireAdmin } = require("../middleware/authMiddleware");

// All routes require admin authentication
router.use(requireAdmin);

// View all categories, including inactive
router.get("/", categoryController.getAllCategories);

// Create category
router.post("/", categoryController.createCategory);

// Update category details
router.patch("/:id", categoryController.updateCategory);

// Activate or deactivate category
router.patch("/:id/status", categoryController.updateCategoryStatus);

module.exports = router;
