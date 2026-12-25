
const jwt = require("jsonwebtoken");
const prisma = require("../config/prisma");

async function requireVendor(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        ok: false,
        message: "Vendor authentication required",
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.role !== "vendor") {
      return res.status(403).json({
        ok: false,
        message: "Vendor access required",
      });
    }

    const vendor = await prisma.vendors.findUnique({
      where: {
        id: BigInt(decoded.id),
      },
      select: {
        id: true,
        username: true,
        brand_name: true,
        is_active: true,
        must_change_password: true,
        token_version: true,
      },
    });

    if (!vendor || !vendor.is_active) {
      return res.status(403).json({
        ok: false,
        message: "Vendor account is inactive or unavailable",
      });
    }

    // Reject tokens issued before a password change or reset.
    if (
      typeof decoded.token_version !== "number" ||
      decoded.token_version !== vendor.token_version
    ) {
      return res.status(401).json({
        ok: false,
        message: "Vendor token has been revoked. Please log in again.",
      });
    }

    if (
      vendor.must_change_password &&
      req.path !== "/change-password"
    ) {
      return res.status(403).json({
        ok: false,
        message: "Change your temporary password first",
        must_change_password: true,
      });
    }

    req.vendor = {
      id: vendor.id.toString(),
      username: vendor.username,
      brand_name: vendor.brand_name,
      must_change_password: vendor.must_change_password,
    };

    next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        ok: false,
        message: "Invalid or expired vendor token",
      });
    }

    next(error);
  }
}

module.exports = { requireVendor };
