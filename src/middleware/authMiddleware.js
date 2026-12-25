
require("dotenv").config();

const jwt = require("jsonwebtoken");
const prisma = require("../config/prisma");

async function requireAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        ok: false,
        message: "Authentication required",
      });
    }

    const token = authHeader.split(" ")[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.role !== "admin") {
      return res.status(403).json({
        ok: false,
        message: "Admin access required",
      });
    }

    if (!decoded.id || !/^\d+$/.test(decoded.id)) {
      return res.status(401).json({
        ok: false,
        message: "Invalid admin token",
      });
    }

    const admin = await prisma.admins.findUnique({
      where: {
        id: BigInt(decoded.id),
      },
      select: {
        id: true,
        username: true,
        is_active: true,
        token_version: true,
      },
    });

    if (!admin || !admin.is_active) {
      return res.status(403).json({
        ok: false,
        message: "Admin account is inactive or unavailable",
      });
    }

    // Reject old or unversioned tokens.
    if (
      typeof decoded.token_version !== "number" ||
      decoded.token_version !== admin.token_version
    ) {
      return res.status(401).json({
        ok: false,
        message: "Admin token has been revoked. Please log in again.",
      });
    }

    req.admin = {
      id: admin.id.toString(),
      username: admin.username,
      role: "admin",
    };

    next();
  } catch (error) {
    if (
      error.name === "JsonWebTokenError" ||
      error.name === "TokenExpiredError"
    ) {
      return res.status(401).json({
        ok: false,
        message: "Invalid or expired token",
      });
    }

    next(error);
  }
}

module.exports = {
  requireAdmin,
};
