
const productService = require("../services/productService");
const { uploadImage } = require("../services/imageService");
const {
  createProductSchema,
  updateProductSchema,
} = require("../validators/productValidator");

function handleError(res, error) {
  console.error("Product controller error:", error);

  if (error.code === "P2002") {
    return res.status(409).json({
      ok: false,
      error: "A product with this SKU already exists.",
    });
  }

  if (error.code === "P2025") {
    return res.status(404).json({
      ok: false,
      error: "Product not found.",
    });
  }

  if (error.code === "P2003") {
    return res.status(400).json({
      ok: false,
      error: "Invalid vendor reference.",
    });
  }

  if (error.name === "ZodError") {
    return res.status(400).json({
      ok: false,
      error: "Validation failed.",
      details: error.issues,
    });
  }

  if (error.message === "Active vendor not found.") {
    return res.status(400).json({
      ok: false,
      error: error.message,
    });
  }

  return res.status(500).json({
    ok: false,
    error: "Internal server error.",
  });
}

// GET /api/products
async function getProducts(req, res) {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 12);

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        ok: false,
        error: "Invalid pagination parameters.",
      });
    }

   const result = await productService.getProducts({
  page,
  limit,
  search: req.query.search,
  brand: req.query.brand,
  need: req.query.need,
  category: req.query.category,
  in_stock: req.query.in_stock,
});

    return res.json({
      ok: true,
      ...result,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// GET /api/products/:id
async function getProduct(req, res) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid product ID.",
      });
    }

    const product = await productService.getProductById(req.params.id);

    if (!product) {
      return res.status(404).json({
        ok: false,
        error: "Product not found.",
      });
    }

    return res.json({
      ok: true,
      product,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// POST /api/products
async function createProduct(req, res) {
  try {
    const data = createProductSchema.parse(req.body);

    const product = await productService.createProduct(data);

    return res.status(201).json({
      ok: true,
      message: "Product created successfully.",
      product,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// PATCH /api/products/:id
async function updateProduct(req, res) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid product ID.",
      });
    }

    const data = updateProductSchema.parse(req.body);

    const product = await productService.updateProduct(
      req.params.id,
      data
    );

    return res.json({
      ok: true,
      message: "Product updated successfully.",
      product,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// DELETE /api/products/:id (soft delete)
async function deleteProduct(req, res) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid product ID.",
      });
    }

    const result = await productService.deleteProduct(req.params.id);

    return res.json({
      ok: true,
      message: result.message || "Product hidden successfully.",
    });
  } catch (error) {
    return handleError(res, error);
  }
}

// PATCH /api/products/:id/stock
async function updateProductStock(req, res) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid product ID.",
      });
    }

    if (typeof req.body.in_stock !== "boolean") {
      return res.status(400).json({
        ok: false,
        error: "in_stock must be true or false.",
      });
    }

    const product = await productService.updateProductStock(
      req.params.id,
      req.body.in_stock
    );

    return res.json({
      ok: true,
      message: "Product stock updated successfully.",
      product,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function uploadProductThumbnail(req, res) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid product ID.",
      });
    }

    if (!req.file) {
      return res.status(400).json({
        ok: false,
        error: "A thumbnail image is required.",
      });
    }

    const image = await uploadImage(
      req.file,
      `/aayuvaram/products/${req.params.id}`,
      `thumb-${req.params.id}-${Date.now()}-${req.file.originalname}`
    );

    const product = await productService.setProductThumbnail(
      req.params.id,
      image
    );

    return res.status(201).json({
      ok: true,
      message: "Product thumbnail uploaded successfully.",
      product,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function uploadProductImages(req, res) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) {
      return res.status(400).json({
        ok: false,
        error: "Invalid product ID.",
      });
    }

    if (!req.files || req.files.length === 0) {
      return res.status(400).json({
        ok: false,
        error: "At least one image is required.",
      });
    }

    const uploadedImages = [];

    for (const [index, file] of req.files.entries()) {
      const image = await uploadImage(
        file,
        `/aayuvaram/products/${req.params.id}`,
        `${req.params.id}-${Date.now()}-${index}-${file.originalname}`
      );

      uploadedImages.push(image);
    }

    const product = await productService.addProductImages(
      req.params.id,
      uploadedImages
    );

    return res.status(201).json({
      ok: true,
      message: "Product images uploaded successfully.",
      product,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function getAllAdminProducts(req, res) {
  try {
    const products = await productService.getAllAdminProducts();
    return res.json({ ok: true, products });
  } catch (error) {
    return handleError(res, error);
  }
}

async function syncProducts(req, res) {
  try {
    const { products, brands } = req.body || {};
    const result = await productService.syncProductsFromCatalog(products, brands);
    return res.json({ ok: true, ...result });
  } catch (error) {
    return handleError(res, error);
  }
}

module.exports = {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  updateProductStock,
  uploadProductThumbnail,
  uploadProductImages,
  getAllAdminProducts,
  syncProducts,
};
