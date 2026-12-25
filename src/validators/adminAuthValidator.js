
const { z } = require("zod");

const changeAdminPasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8).max(128),
});

module.exports = {
  changeAdminPasswordSchema,
};
