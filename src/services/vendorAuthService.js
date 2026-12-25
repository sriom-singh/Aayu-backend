
const prisma = require("../config/prisma");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

function generateVendorToken(vendor) {
  return jwt.sign(
    {
      id: vendor.id.toString(),
      username: vendor.username,
      role: "vendor",
      token_version: vendor.token_version,
      mustChangePassword: vendor.must_change_password,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "1d",
    }
  );
}

// Vendor login
async function login(username, password) {
  const vendor = await prisma.vendors.findFirst({
    where: {
      username,
      is_active: true,
    },
  });

  if (!vendor || !vendor.password_hash) {
    throw new Error("Invalid username or password");
  }

  const passwordMatches = await bcrypt.compare(
    password,
    vendor.password_hash
  );

  if (!passwordMatches) {
    throw new Error("Invalid username or password");
  }

  const token = generateVendorToken(vendor);

  return {
    token,
    vendor: {
      id: vendor.id.toString(),
      username: vendor.username,
      brand_name: vendor.brand_name,
      must_change_password: vendor.must_change_password,
    },
  };
}

// Change temporary or existing password
async function changePassword(vendorId, currentPassword, newPassword) {
  const vendor = await prisma.vendors.findUnique({
    where: {
      id: BigInt(vendorId),
    },
  });

  if (!vendor || !vendor.is_active || !vendor.password_hash) {
    throw new Error("Vendor account not available");
  }

  const passwordMatches = await bcrypt.compare(
    currentPassword,
    vendor.password_hash
  );

  if (!passwordMatches) {
    throw new Error("Current password is incorrect");
  }

  if (currentPassword === newPassword) {
    throw new Error("New password must be different");
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);

  const updatedVendor = await prisma.vendors.update({
    where: {
      id: vendor.id,
    },
    data: {
      password_hash: newPasswordHash,
      must_change_password: false,
      token_version: {
        increment: 1,
      },
    },
  });

  // Issue a fresh JWT with the updated token version.
  const token = generateVendorToken(updatedVendor);

  return {
    token,
    vendor: {
      id: updatedVendor.id.toString(),
      username: updatedVendor.username,
      brand_name: updatedVendor.brand_name,
      must_change_password: updatedVendor.must_change_password,
    },
  };
}

module.exports = {
  login,
  changePassword,
};
