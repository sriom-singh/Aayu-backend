
const categoryService = require("../services/adminCategoryService");

const {
  createCategorySchema,
  updateCategorySchema,
} = require("../validators/categoryValidator");

function handleError(res, error) {
  console.error("Admin category error:", error);

  if (error.code === "P2002") {
    return res.status(409).json({
      ok: false,
      message: "A category with this slug already exists.",
    });
  }

  if (error.code === "P2025") {
    return res.status(404).json({
      ok: false,
      message: "Category not found.",
    });
  }

  if (error.name === "ZodError") {
    return res.status(400).json({
      ok: false,
      message: "Validation failed.",
      details: error.issues,
    });
  }

  return res.status(500).json({
    ok: false,
    message: "Internal server error.",
  });
}

async function getAllCategories(req, res) {
  try {
    const categories = await categoryService.getAllCategories();

    return res.status(200).json({
      ok: true,
      count: categories.length,
      categories,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function createCategory(req, res) {
  try {
    const data = createCategorySchema.parse(req.body);
    const category = await categoryService.createCategory(data);

    return res.status(201).json({
      ok: true,
      message: "Category created successfully.",
      category,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function updateCategory(req, res) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) {
      return res.status(400).json({
        ok: false,
        message: "Invalid category ID.",
      });
    }

    const data = updateCategorySchema.parse(req.body);
    const category = await categoryService.updateCategory(
      req.params.id,
      data
    );

    return res.status(200).json({
      ok: true,
      message: "Category updated successfully.",
      category,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

async function updateCategoryStatus(req, res) {
  try {
    if (!/^[1-9]\d*$/.test(req.params.id)) {
      return res.status(400).json({
        ok: false,
        message: "Invalid category ID.",
      });
    }

    if (typeof req.body.is_active !== "boolean") {
      return res.status(400).json({
        ok: false,
        message: "is_active must be true or false.",
      });
    }

    const category = await categoryService.updateCategoryStatus(
      req.params.id,
      req.body.is_active
    );

    return res.status(200).json({
      ok: true,
      message: "Category status updated successfully.",
      category,
    });
  } catch (error) {
    return handleError(res, error);
  }
}

module.exports = {
  getAllCategories,
  createCategory,
  updateCategory,
  updateCategoryStatus,
};
