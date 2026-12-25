const { z } = require("zod");

const createVendorSchema = z.object({
  brand_name: z.string().trim().min(2).max(150),

  sku_prefix: z.string().trim().max(30).nullable().optional(),

  commission_percent: z.number().min(0).max(100).optional(),

  email: z.string().email().max(255).nullable().optional(),

  whatsapp: z.string().max(20).nullable().optional(),

  upi_id: z.string().max(150).nullable().optional(),

  bank_account_name: z.string().max(150).nullable().optional(),

  is_active: z.boolean().optional(),
});

const updateVendorSchema = createVendorSchema
  .partial()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field is required"
  );
const resetVendorPasswordSchema = z.object({
  newPassword: z.string().min(8).max(128).optional(),
});
module.exports = {
  createVendorSchema,
  resetVendorPasswordSchema,
  updateVendorSchema,
};
