
const express = require("express");
const router = express.Router();

const productController = require("../controllers/productController");
const { requireAdmin } = require("../middleware/authMiddleware");
const uploadImages = require("../middleware/uploadMiddleware");

// Admin-only product listing & catalog sync (defined before /:id)
router.get("/admin/all", requireAdmin, productController.getAllAdminProducts);
router.post("/admin/sync", requireAdmin, productController.syncProducts);

// Public product routes
router.get("/", productController.getProducts);
router.get("/:id", productController.getProduct);

// Admin-only product management
router.post("/", requireAdmin, productController.createProduct);
router.patch("/:id", requireAdmin, productController.updateProduct);
router.delete("/:id", requireAdmin, productController.deleteProduct);
router.patch("/:id/stock", requireAdmin, productController.updateProductStock);

// Admin-only product thumbnail & gallery image upload
router.post(
  "/:id/thumbnail",
  requireAdmin,
  uploadImages.single("thumbnail"),
  productController.uploadProductThumbnail
);

router.post(
  "/:id/images",
  requireAdmin,
  uploadImages.array("images", 10),
  productController.uploadProductImages
);

module.exports = router;
