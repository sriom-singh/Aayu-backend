
const { z } = require("zod");

const createOrderSchema = z.object({
  client_ref: z
    .string()
    .trim()
    .min(10, "Invalid checkout reference.")
    .max(150, "Checkout reference is too long."),

  customer: z.object({
    name: z
      .string()
      .trim()
      .min(2, "Customer name is required.")
      .max(150),

    phone: z
      .string()
      .trim()
      .regex(/^[+]?[0-9\s()-]{10,20}$/, "Invalid phone number."),

    address: z
      .string()
      .trim()
      .min(5, "Delivery address is required."),

    city: z.string().trim().max(100).optional().default(""),
    state: z.string().trim().max(100).optional().default(""),
    pincode: z.string().trim().max(15).optional().default(""),
  }),

  note: z.string().trim().max(500).optional().default(""),

  items: z
    .array(
      z.object({
        product_id: z
          .string()
          .regex(/^[1-9]\d*$/, "Invalid product ID.")
          .or(z.number().int().positive()),

        quantity: z
          .number()
          .int()
          .positive("Quantity must be at least 1.")
          .max(100, "Maximum quantity per item is 100."),
      })
    )
    .min(1, "At least one product is required.")
    .max(50, "Maximum 50 product entries per order."),
});

function validateCreateOrder(data) {
  return createOrderSchema.safeParse(data);
}

module.exports = {
  validateCreateOrder,
};
