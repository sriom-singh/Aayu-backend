
const categoryService = require("../services/categoryService");

async function getCategories(req, res, next) {
  try {
    const categories = await categoryService.getCategories();

    return res.status(200).json({
      ok: true,
      count: categories.length,
      categories,
    });
  } catch (error) {
    next(error);
  }
}

async function getCategoryBySlug(req, res, next) {
  try {
    const category = await categoryService.getCategoryBySlug(
      req.params.slug
    );

    if (!category) {
      return res.status(404).json({
        ok: false,
        message: "Category not found",
      });
    }

    return res.status(200).json({
      ok: true,
      category,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getCategories,
  getCategoryBySlug,
};
