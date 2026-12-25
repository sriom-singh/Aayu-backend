
const { z } = require("zod");

const createCategorySchema = z.object({
  name: z.string().trim().min(2).max(150),

  slug: z.string()
    .trim()
    .min(2)
    .max(100)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      "Slug must contain lowercase letters, numbers and hyphens only."
    ),

  description: z.string().nullable().optional(),
  image: z.string().max(500).nullable().optional(),

  is_active: z.boolean().optional(),
  sort_order: z.number().int().min(0).optional(),
});

const updateCategorySchema = createCategorySchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field must be provided." }
  );

module.exports = {
  createCategorySchema,
  updateCategorySchema,
};
