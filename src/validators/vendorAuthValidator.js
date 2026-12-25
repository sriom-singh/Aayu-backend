
const { z } = require("zod");

const vendorLoginSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

const changeVendorPasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "Password must be at least 8 characters"),
});

module.exports = {
  vendorLoginSchema,
  changeVendorPasswordSchema,
};
