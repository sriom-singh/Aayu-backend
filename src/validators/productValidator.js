
const { z } = require("zod");

// Reusable product fields
const productFields = {
  sku: z.string().trim().min(2).max(80),
  name: z.string().trim().min(2).max(255),
  vendor_id: z.string().regex(/^[1-9]\d*$/, "Invalid vendor ID"),

  // Category and inventory
  category_id: z.string()
    .regex(/^[1-9]\d*$/, "Invalid category ID")
    .nullable()
    .optional(),

  quantity: z.number()
    .int()
    .min(0, "Quantity cannot be negative")
    .nullable()
    .optional(),

  brand: z.string().max(150).nullable().optional(),
  ean: z.string().max(50).nullable().optional(),
  article: z.string().max(100).nullable().optional(),
  size: z.string().max(100).nullable().optional(),

  price: z.number().finite().nonnegative(),
  mrp: z.number().finite().nonnegative().nullable().optional(),

  tier: z.string().max(50).nullable().optional(),
  need: z.string().max(100).nullable().optional(),

  concerns: z.array(z.string()).optional(),
  ages: z.array(z.number().int().min(0).max(120)).optional(),
  skin: z.array(z.string()).optional(),
  area: z.array(z.string()).optional(),

  shape: z.string().max(100).nullable().optional(),
  tint: z.string().max(100).nullable().optional(),
  label: z.string().max(255).nullable().optional(),

  short_description: z.string().nullable().optional(),
  suits: z.string().nullable().optional(),
  why: z.string().nullable().optional(),

  key_points: z.array(z.unknown()).optional(),

  ingredients: z.string().nullable().optional(),
  how_to_use: z.string().nullable().optional(),
  caution: z.string().nullable().optional(),
  shelf_life: z.string().nullable().optional(),

  tested: z.boolean().optional(),
  in_stock: z.boolean().optional(),
  is_hidden: z.boolean().optional(),

  media: z.record(z.string(), z.unknown()).optional(),
};

// Create product validation
const createProductSchema = z.object(productFields);

// Update product validation
const updateProductSchema = z.object(
  Object.fromEntries(
    Object.entries(productFields).map(([key, schema]) => [
      key,
      schema.optional(),
    ])
  )
).refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided." }
);

module.exports = {
  createProductSchema,
  updateProductSchema,
};
