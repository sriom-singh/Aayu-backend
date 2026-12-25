
const prisma = require("../config/prisma");

async function getMyProducts(vendorId) {
  const products = await prisma.products.findMany({
    where: {
      vendor_id: BigInt(vendorId),
    },
    select: {
      id: true,
      sku: true,
      name: true,
      brand: true,
      price: true,
      mrp: true,
      size: true,
      short_description: true,
      in_stock: true,
      quantity: true,
      is_hidden: true,
      media: true,
      updated_at: true,
      categories: {
        select: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
    orderBy: {
      created_at: "desc",
    },
  });

  return products.map((product) => ({
    ...product,
    id: product.id.toString(),
    price: Number(product.price),
    mrp: product.mrp === null ? null : Number(product.mrp),
    categories: product.categories
      ? {
          ...product.categories,
          id: product.categories.id.toString(),
        }
      : null,
  }));
}

async function updateStock(vendorId, productId, inStock) {
  const id = BigInt(productId);

  const result = await prisma.products.updateMany({
    where: {
      id,
      vendor_id: BigInt(vendorId),
    },
    data: {
      in_stock: inStock,
    },
  });

  if (result.count === 0) {
    throw new Error("Product not found");
  }

  return {
    id: productId,
    in_stock: inStock,
  };
}

module.exports = {
  getMyProducts,
  updateStock,
};
