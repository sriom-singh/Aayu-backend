
const prisma = require("../config/prisma");

async function getDashboard(vendorId) {
  const id = BigInt(vendorId);

  const [vendor, totalProducts, visibleProducts, inStock, outOfStock, hiddenProducts] =
    await Promise.all([
      prisma.vendors.findUnique({
        where: { id },
        select: {
          id: true,
          brand_name: true,
          username: true,
          email: true,
          whatsapp: true,
          is_active: true,
          must_change_password: true,
        },
      }),

      prisma.products.count({
        where: { vendor_id: id },
      }),

      prisma.products.count({
        where: {
          vendor_id: id,
          is_hidden: false,
        },
      }),

      prisma.products.count({
        where: {
          vendor_id: id,
          is_hidden: false,
          in_stock: true,
        },
      }),

      prisma.products.count({
        where: {
          vendor_id: id,
          is_hidden: false,
          in_stock: false,
        },
      }),

      prisma.products.count({
        where: {
          vendor_id: id,
          is_hidden: true,
        },
      }),
    ]);

  if (!vendor || !vendor.is_active) {
    throw new Error("Vendor account not available");
  }

  return {
    vendor: {
      id: vendor.id.toString(),
      brand_name: vendor.brand_name,
      username: vendor.username,
      email: vendor.email,
      whatsapp: vendor.whatsapp,
      must_change_password: vendor.must_change_password,
    },
    statistics: {
      total_products: totalProducts,
      visible_products: visibleProducts,
      in_stock: inStock,
      out_of_stock: outOfStock,
      hidden_products: hiddenProducts,
    },
  };
}

module.exports = { getDashboard };
