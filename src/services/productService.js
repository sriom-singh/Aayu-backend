
const prisma = require("../config/prisma");

function parseId(id) {
  try {
    if (!/^[1-9]\d*$/.test(String(id))) {
      throw new Error();
    }
    return BigInt(id);
  } catch {
    const error = new Error("Invalid product ID.");
    error.statusCode = 400;
    throw error;
  }
}

function serializeProduct(product) {
  if (!product) return null;

  return {
    ...product,
    id: product.id.toString(),
    vendor_id: product.vendor_id.toString(),
    category_id: product.category_id
      ? product.category_id.toString()
      : null,
    price: Number(product.price),
    mrp: product.mrp === null ? null : Number(product.mrp),
    quantity: product.quantity ?? null,

    vendors: product.vendors
      ? {
          id: product.vendors.id.toString(),
          brand_name: product.vendors.brand_name,
        }
      : undefined,

    categories: product.categories
      ? {
          id: product.categories.id.toString(),
          name: product.categories.name,
          slug: product.categories.slug,
          image: product.categories.image,
        }
      : null,
  };
}

function buildProductData(data) {
  const allowedFields = [
    "sku",
    "name",
    "vendor_id",
    "brand",
    "ean",
    "article",
    "size",
    "price",
    "mrp",
    "tier",
    "need",
    "concerns",
    "ages",
    "skin",
    "area",
    "shape",
    "tint",
    "label",
    "short_description",
    "suits",
    "why",
    "key_points",
    "ingredients",
    "how_to_use",
    "caution",
    "shelf_life",
    "tested",
    "in_stock",
    "is_hidden",
    "media",
    "quantity",
  ];

  const result = {};

  for (const field of allowedFields) {
    if (data[field] !== undefined) {
      result[field] =
        field === "vendor_id" ? BigInt(data[field]) : data[field];
    }
  }

  if (data.category_id !== undefined) {
    result.category_id =
      data.category_id === null ? null : BigInt(data.category_id);
  }

  return result;
}

const productInclude = {
  vendors: {
    select: {
      id: true,
      brand_name: true,
    },
  },
  categories: {
    select: {
      id: true,
      name: true,
      slug: true,
      image: true,
    },
  },
};

async function validateCategory(categoryId) {
  if (categoryId === undefined || categoryId === null) {
    return;
  }

  const category = await prisma.categories.findUnique({
    where: { id: BigInt(categoryId) },
    select: { id: true },
  });

  if (!category) {
    const error = new Error("Category not found.");
    error.statusCode = 400;
    throw error;
  }
}

// Get products with pagination and filters
async function getProducts({
  page = 1,
  limit = 12,
  search,
  brand,
  need,
  category,
  in_stock,
  includeHidden = false,
} = {}) {
  const where = {};

  if (!includeHidden) {
  where.is_hidden = false;
  where.vendors = {
    is: {
      is_active: true,
    },
  };
}
  if (in_stock !== undefined) {
    where.in_stock = in_stock;
  }

  if (brand) {
    where.brand = {
      contains: brand,
      mode: "insensitive",
    };
  }

  if (need) {
    where.need = {
      equals: need,
      mode: "insensitive",
    };
  }

  if (category) {
    where.categories = {
      is: {
        slug: {
          equals: category,
          mode: "insensitive",
        },
      },
    };
  }

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { sku: { contains: search, mode: "insensitive" } },
      { brand: { contains: search, mode: "insensitive" } },
      { article: { contains: search, mode: "insensitive" } },
    ];
  }

  const skip = (page - 1) * limit;

  const [products, total] = await Promise.all([
    prisma.products.findMany({
      where,
      include: productInclude,
      orderBy: { created_at: "desc" },
      skip,
      take: limit,
    }),
    prisma.products.count({ where }),
  ]);

  return {
    products: products.map(serializeProduct),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

// Get one visible product by ID
async function getProductById(id, includeHidden = false) {
  const productId = parseId(id);

  const product = await prisma.products.findFirst({
    where: {
      id: productId,
      ...(includeHidden ? {} : { is_hidden: false }),
    },
    include: productInclude,
  });

  return serializeProduct(product);
}

// Create a product
async function createProduct(data) {
  const vendorId = BigInt(data.vendor_id);

  const vendor = await prisma.vendors.findFirst({
    where: {
      id: vendorId,
      is_active: true,
    },
    select: { id: true },
  });

  if (!vendor) {
    const error = new Error("Active vendor not found.");
    error.statusCode = 400;
    throw error;
  }

  await validateCategory(data.category_id);

  const product = await prisma.products.create({
    data: buildProductData(data),
    include: productInclude,
  });

  return serializeProduct(product);
}

// Update a product

async function updateProduct(id, data) {
  const productId = parseId(id);

  const existing = await prisma.products.findUnique({
    where: { id: productId },
    select: { id: true, sku: true },
  });

  if (!existing) {
    const error = new Error("Product not found.");
    error.statusCode = 404;
    throw error;
  }

  // Check SKU only if the request contains a SKU.
  if (data.sku !== undefined) {
    const duplicateSku = await prisma.products.findFirst({
      where: {
        sku: data.sku,
        id: { not: productId },
      },
      select: { id: true },
    });

    if (duplicateSku) {
      const error = new Error("A product with this SKU already exists.");
      error.statusCode = 409;
      throw error;
    }
  }

  if (data.vendor_id !== undefined) {
    const vendor = await prisma.vendors.findFirst({
      where: {
        id: BigInt(data.vendor_id),
        is_active: true,
      },
      select: { id: true },
    });

    if (!vendor) {
      const error = new Error("Active vendor not found.");
      error.statusCode = 400;
      throw error;
    }
  }

  await validateCategory(data.category_id);

  const product = await prisma.products.update({
    where: { id: productId },
    data: buildProductData(data),
    include: productInclude,
  });

  return serializeProduct(product);
}


// Soft-delete: hide the product instead of permanently deleting it
async function deleteProduct(id) {
  const productId = parseId(id);

  const existing = await prisma.products.findUnique({
    where: { id: productId },
    select: { id: true },
  });

  if (!existing) {
    const error = new Error("Product not found.");
    error.statusCode = 404;
    throw error;
  }

  await prisma.products.update({
    where: { id: productId },
    data: { is_hidden: true },
  });

  return { message: "Product hidden successfully." };
}

// Update stock availability
async function updateProductStock(id, inStock) {
  const productId = parseId(id);

  const product = await prisma.products.update({
    where: { id: productId },
    data: { in_stock: inStock },
    include: productInclude,
  });

  return serializeProduct(product);
}

async function setProductThumbnail(id, image) {
  const productId = parseId(id);

  const product = await prisma.products.findUnique({
    where: { id: productId },
    select: { id: true, media: true },
  });

  if (!product) {
    const error = new Error("Product not found.");
    error.statusCode = 404;
    throw error;
  }

  const currentMedia =
    product.media && typeof product.media === "object" && !Array.isArray(product.media)
      ? product.media
      : {};

  const media = {
    ...currentMedia,
    thumbnail: image,
    main: image,
  };

  const updated = await prisma.products.update({
    where: { id: productId },
    data: { media },
    include: productInclude,
  });

  return serializeProduct(updated);
}

async function addProductImages(id, images) {
  const productId = parseId(id);

  const product = await prisma.products.findUnique({
    where: { id: productId },
    select: { id: true, media: true },
  });

  if (!product) {
    const error = new Error("Product not found.");
    error.statusCode = 404;
    throw error;
  }

  const currentMedia =
    product.media && typeof product.media === "object" && !Array.isArray(product.media)
      ? product.media
      : {};
  const currentGallery = Array.isArray(currentMedia.gallery)
    ? currentMedia.gallery
    : [];
  const gallery = [...currentGallery, ...images];

  const media = {
    ...currentMedia,
    main: currentMedia.thumbnail || currentMedia.main || gallery[0] || null,
    gallery,
  };

  const updated = await prisma.products.update({
    where: { id: productId },
    data: { media },
    include: productInclude,
  });

  return serializeProduct(updated);
}

// Update product visibility
async function updateProductVisibility(id, isHidden) {
  const productId = parseId(id);

  const product = await prisma.products.update({
    where: { id: productId },
    data: { is_hidden: isHidden },
    include: productInclude,
  });

  return serializeProduct(product);
}

async function getAllAdminProducts() {
  const products = await prisma.products.findMany({
    orderBy: [{ created_at: "asc" }, { id: "asc" }],
    include: productInclude,
  });
  return products.map(serializeProduct);
}

async function syncProductsFromCatalog(productsInput = [], brandsInput = {}) {
  const bcrypt = require("bcrypt");
  const crypto = require("crypto");

  const existingVendors = await prisma.vendors.findMany();
  const byPrefix = new Map();
  const byName = new Map();

  for (const v of existingVendors) {
    if (v.sku_prefix) byPrefix.set(v.sku_prefix.toUpperCase(), v);
    if (v.brand_name) byName.set(v.brand_name.trim().toLowerCase(), v);
  }

  let brandsAdded = 0;
  const createdVendors = [];
  const brandKeyToVendorId = new Map();

  for (const [key, br] of Object.entries(brandsInput || {})) {
    if (!br || !br.name) continue;
    const prefix = br.prefix ? String(br.prefix).trim().toUpperCase() : "";
    const nameKey = String(br.name).trim().toLowerCase();

    let vendor =
      (prefix && byPrefix.get(prefix)) ||
      byName.get(nameKey) ||
      null;

    if (!vendor) {
      const baseUsername =
        String(br.name)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "")
          .slice(0, 60) || "vendor";
      let username;
      do {
        username = `${baseUsername}${crypto.randomBytes(3).toString("hex")}`;
      } while (
        await prisma.vendors.findFirst({
          where: { username },
          select: { id: true },
        })
      );
      const temporaryPassword = crypto.randomBytes(12).toString("base64url");
      const passwordHash = await bcrypt.hash(temporaryPassword, 12);

      vendor = await prisma.vendors.create({
        data: {
          brand_name: String(br.name).trim(),
          sku_prefix: prefix || null,
          commission_percent: Number(br.commission) || 0,
          bank_account_name: br.legal ? String(br.legal).trim() : null,
          username,
          password_hash: passwordHash,
          must_change_password: true,
          is_active: true,
        },
      });
      brandsAdded++;
      createdVendors.push({
        brand_name: vendor.brand_name,
        username,
        temporaryPassword,
      });
      if (prefix) byPrefix.set(prefix, vendor);
      byName.set(nameKey, vendor);
    }

    brandKeyToVendorId.set(String(key).toLowerCase(), vendor.id);
  }

  const existingSkus = new Set(
    (await prisma.products.findMany({ select: { sku: true } })).map((p) => p.sku)
  );

  let added = 0;
  for (const item of Array.isArray(productsInput) ? productsInput : []) {
    const sku = String(item?.sku || "").trim();
    if (!sku || existingSkus.has(sku)) continue;

    const prefix = sku.split("-")[0].toUpperCase();
    const vendorKey = String(item.vendorId || "").toLowerCase();
    const vendorId =
      brandKeyToVendorId.get(vendorKey) ||
      byPrefix.get(prefix)?.id ||
      byName.get(vendorKey)?.id ||
      null;

    if (!vendorId) continue;

    await prisma.products.create({
      data: {
        sku,
        name: String(item.name || sku).trim(),
        vendor_id: vendorId,
        brand: item.brand ? String(item.brand).trim() : null,
        size: item.size ? String(item.size).trim() : null,
        price: Math.max(0, Number(item.price) || 0),
        mrp: item.mrp ? Math.max(0, Number(item.mrp)) : null,
        tier: item.tier ? String(item.tier).trim() : null,
        need: item.need ? String(item.need).trim() : null,
        in_stock: true,
        is_hidden: false,
      },
    });
    existingSkus.add(sku);
    added++;
  }

  return { added, brandsAdded, createdVendors };
}

module.exports = {
  getProducts,
  getProductById,
  createProduct,
  updateProduct,
  deleteProduct,
  updateProductStock,
  setProductThumbnail,
  addProductImages,
  updateProductVisibility,
  getAllAdminProducts,
  syncProductsFromCatalog,
};
