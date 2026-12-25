
require("dotenv").config();

const prisma = require("../config/prisma");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

function generateAdminToken(admin) {
  return jwt.sign(
    {
      id: admin.id.toString(),
      username: admin.username,
      role: "admin",
      token_version: admin.token_version,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "1d",
    }
  );
}

// Admin login
async function login(username, password) {
  const admin = await prisma.admins.findFirst({
    where: {
      username,
      is_active: true,
    },
  });

  if (!admin) {
    throw new Error("Invalid username or password");
  }

  const passwordMatches = await bcrypt.compare(
    password,
    admin.password_hash
  );

  if (!passwordMatches) {
    throw new Error("Invalid username or password");
  }

  const token = generateAdminToken(admin);

  return {
    token,
    admin: {
      id: admin.id.toString(),
      username: admin.username,
    },
  };
}

// Change admin password and revoke previous tokens
async function changePassword(adminId, currentPassword, newPassword) {
  const admin = await prisma.admins.findUnique({
    where: {
      id: BigInt(adminId),
    },
  });

  if (!admin || !admin.is_active) {
    throw new Error("Admin account not available");
  }

  const passwordMatches = await bcrypt.compare(
    currentPassword,
    admin.password_hash
  );

  if (!passwordMatches) {
    throw new Error("Current password is incorrect");
  }

  if (currentPassword === newPassword) {
    throw new Error("New password must be different");
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);

  const updatedAdmin = await prisma.admins.update({
    where: {
      id: admin.id,
    },
    data: {
      password_hash: newPasswordHash,
      token_version: {
        increment: 1,
      },
    },
  });

  // Generate a fresh token with the updated version.
  const token = generateAdminToken(updatedAdmin);

  return {
    token,
    admin: {
      id: updatedAdmin.id.toString(),
      username: updatedAdmin.username,
    },
  };
}

module.exports = {
  login,
  changePassword,
};
