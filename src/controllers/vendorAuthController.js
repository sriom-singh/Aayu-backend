
const vendorAuthService = require("../services/vendorAuthService");

const {
  vendorLoginSchema,
  changeVendorPasswordSchema,
} = require("../validators/vendorAuthValidator");

// Vendor login
async function login(req, res, next) {
  try {
    const validation = vendorLoginSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid login details",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { username, password } = validation.data;

    const result = await vendorAuthService.login(username, password);

    return res.status(200).json({
      ok: true,
      message: "Vendor login successful",
      ...result,
    });
  } catch (error) {
    if (error.message === "Invalid username or password") {
      return res.status(401).json({
        ok: false,
        message: error.message,
      });
    }

    next(error);
  }
}

// Change vendor password
async function changePassword(req, res, next) {
  try {
    const validation = changeVendorPasswordSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid password details",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { currentPassword, newPassword } = validation.data;

    const result = await vendorAuthService.changePassword(
      req.vendor.id,
      currentPassword,
      newPassword
    );

    return res.status(200).json({
      ok: true,
      message: "Password changed successfully",
      ...result,
    });
  } catch (error) {
    if (
      error.message === "Current password is incorrect" ||
      error.message === "New password must be different"
    ) {
      return res.status(400).json({
        ok: false,
        message: error.message,
      });
    }

    next(error);
  }
}

module.exports = {
  login,
  changePassword,
};
