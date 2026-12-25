
const adminService = require("../services/adminService");
const adminDashboardService = require("../services/adminDashboardService");
const {
  changeAdminPasswordSchema,
} = require("../validators/adminAuthValidator");

async function login(req, res) {
  try {
    const { username, password } = req.body;

    const result = await adminService.login(username, password);

    return res.status(200).json({
      ok: true,
      message: "Login successful",
      ...result,
    });
  } catch (error) {
    return res.status(401).json({
      ok: false,
      message: error.message,
    });
  }
}

async function changePassword(req, res) {
  try {
    const validation = changeAdminPasswordSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid password details",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const { currentPassword, newPassword } = validation.data;

    const result = await adminService.changePassword(
      req.admin.id,
      currentPassword,
      newPassword
    );

    return res.status(200).json({
      ok: true,
      message: "Admin password changed successfully. Previous tokens have been revoked.",
      ...result,
    });
  } catch (error) {
    const statusCode =
      error.message === "Current password is incorrect" ? 401 :
      error.message === "New password must be different" ? 400 :
      error.message === "Admin account not available" ? 403 : 500;

    return res.status(statusCode).json({
      ok: false,
      message: error.message,
    });
  }
}

async function dashboard(req, res) {
  try {
    return res.status(200).json({
      ok: true,
      admin: req.admin,
      message: "Admin dashboard",
    });
  } catch (error) {
    return res.status(500).json({
      ok: false,
      message: "Unable to load dashboard",
    });
  }
}

async function getDashboardStats(req, res) {
  try {
    const stats = await adminDashboardService.getDashboardStats();

    return res.status(200).json({
      ok: true,
      stats,
    });
  } catch (error) {
    console.error("Admin dashboard stats error:", error);

    return res.status(500).json({
      ok: false,
      message: "Unable to fetch dashboard statistics",
    });
  }
}

module.exports = {
  login,
  changePassword,
  dashboard,
  getDashboardStats,
};
