
const vendorDashboardService = require("../services/vendorDashboardService");

async function getDashboard(req, res, next) {
  try {
    const dashboard = await vendorDashboardService.getDashboard(
      req.vendor.id
    );

    return res.status(200).json({
      ok: true,
      message: "Vendor dashboard loaded successfully",
      ...dashboard,
    });
  } catch (error) {
    if (error.message === "Vendor account not available") {
      return res.status(403).json({
        ok: false,
        message: error.message,
      });
    }

    next(error);
  }
}

module.exports = { getDashboard };
