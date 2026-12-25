const express = require("express");
const router = express.Router();

const categoryController = require("../controllers/categoryController");

// Get all active categories
router.get("/", categoryController.getCategories);

// Get one category by slug
router.get("/:slug", categoryController.getCategoryBySlug);

module.exports = router;
