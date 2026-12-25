
const prisma = require("../config/prisma");

async function getCategories({ includeInactive = false } = {}) {
  const categories = await prisma.categories.findMany({
    where: includeInactive ? {} : { is_active: true },
    orderBy: {
      sort_order: "asc",
    },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      image: true,
      is_active: true,
      sort_order: true,
    },
  });

  return categories.map((category) => ({
    ...category,
    id: category.id.toString(),
  }));
}

async function getCategoryBySlug(slug) {
  const category = await prisma.categories.findFirst({
    where: {
      slug: {
        equals: slug,
        mode: "insensitive",
      },
      is_active: true,
    },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      image: true,
      is_active: true,
      sort_order: true,
    },
  });

  if (!category) return null;

  return {
    ...category,
    id: category.id.toString(),
  };
}

module.exports = {
  getCategories,
  getCategoryBySlug,
};
