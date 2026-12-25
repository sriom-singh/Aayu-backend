
const prisma = require("../config/prisma");

async function getDashboardStats() {
  const [
    totalProducts,
    visibleProducts,
    hiddenProducts,
    inStockProducts,
    outOfStockProducts,
    totalCategories,
    activeCategories,
    totalVendors,
    activeVendors,
    totalAdmins,
  ] = await Promise.all([
    prisma.products.count(),
    prisma.products.count({ where: { is_hidden: false } }),
    prisma.products.count({ where: { is_hidden: true } }),
    prisma.products.count({ where: { in_stock: true } }),
    prisma.products.count({ where: { in_stock: false } }),
    prisma.categories.count(),
    prisma.categories.count({ where: { is_active: true } }),
    prisma.vendors.count(),
    prisma.vendors.count({ where: { is_active: true } }),
    prisma.admins.count({ where: { is_active: true } }),
  ]);

  return {
    products: {
      total: totalProducts,
      visible: visibleProducts,
      hidden: hiddenProducts,
      in_stock: inStockProducts,
      out_of_stock: outOfStockProducts,
    },
    categories: {
      total: totalCategories,
      active: activeCategories,
      inactive: totalCategories - activeCategories,
    },
    vendors: {
      total: totalVendors,
      active: activeVendors,
      inactive: totalVendors - activeVendors,
    },
    admins: {
      total_active: totalAdmins,
    },
  };
}

module.exports = { getDashboardStats };
