
const vendorProductService = require("../services/vendorProductService");
const { updateStockSchema } = require("../validators/vendorProductValidator");

async function getMyProducts(req, res, next) {
  try {
    const products = await vendorProductService.getMyProducts(
      req.vendor.id
    );

    return res.status(200).json({
      ok: true,
      count: products.length,
      products,
    });
  } catch (error) {
    next(error);
  }
}

async function updateStock(req, res, next) {
  try {
    const validation = updateStockSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid stock status",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const result = await vendorProductService.updateStock(
      req.vendor.id,
      req.params.id,
      validation.data.in_stock
    );

    return res.status(200).json({
      ok: true,
      message: "Product stock updated successfully",
      product: result,
    });
  } catch (error) {
    if (error.message === "Product not found") {
      return res.status(404).json({
        ok: false,
        message: error.message,
      });
    }

    if (error.name === "SyntaxError" || error.name === "TypeError") {
      return res.status(400).json({
        ok: false,
        message: "Invalid product ID",
      });
    }

    next(error);
  }
}

module.exports = {
  getMyProducts,
  updateStock,
};
