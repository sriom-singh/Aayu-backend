
const prisma = require("../config/prisma");

async function getAllCategories() {
  const categories = await prisma.categories.findMany({
    orderBy: [
      { sort_order: "asc" },
      { id: "asc" },
    ],
    include: {
      _count: {
        select: {
          products: true,
        },
      },
    },
  });

  return categories.map((category) => ({
    id: category.id.toString(),
    name: category.name,
    slug: category.slug,
    description: category.description,
    image: category.image,
    is_active: category.is_active,
    sort_order: category.sort_order,
    product_count: category._count.products,
    created_at: category.created_at,
    updated_at: category.updated_at,
  }));
}

async function createCategory(data) {
  const category = await prisma.categories.create({
    data: {
      name: data.name,
      slug: data.slug,
      description: data.description ?? null,
      image: data.image ?? null,
      is_active: data.is_active ?? true,
      sort_order: data.sort_order ?? 0,
    },
  });

  return {
    ...category,
    id: category.id.toString(),
  };
}

async function updateCategory(id, data) {
  const category = await prisma.categories.update({
    where: {
      id: BigInt(id),
    },
    data,
  });

  return {
    ...category,
    id: category.id.toString(),
  };
}

async function updateCategoryStatus(id, isActive) {
  const category = await prisma.categories.update({
    where: {
      id: BigInt(id),
    },
    data: {
      is_active: isActive,
    },
  });

  return {
    id: category.id.toString(),
    name: category.name,
    is_active: category.is_active,
  };
}

module.exports = {
  getAllCategories,
  createCategory,
  updateCategory,
  updateCategoryStatus,
};
