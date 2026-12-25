
const prisma = require("../config/prisma");
const bcrypt = require("bcrypt");
const crypto = require("crypto");

// Public: List active vendors
async function getPublicVendors() {
  const vendors = await prisma.vendors.findMany({
    where: {
      is_active: true,
    },
    select: {
      id: true,
      brand_name: true,
    },
    orderBy: {
      brand_name: "asc",
    },
  });

  return vendors.map((vendor) => ({
    id: vendor.id.toString(),
    brand_name: vendor.brand_name,
  }));
}

// Admin: List all vendors
async function getAllVendors() {
  const vendors = await prisma.vendors.findMany({
    orderBy: {
      created_at: "desc",
    },
  });

  return vendors.map((vendor) => ({
    id: vendor.id.toString(),
    brand_name: vendor.brand_name,
    username: vendor.username,
    must_change_password: vendor.must_change_password,
    sku_prefix: vendor.sku_prefix,
    commission_percent: Number(vendor.commission_percent),
    email: vendor.email,
    whatsapp: vendor.whatsapp,
    upi_id: vendor.upi_id,
    bank_account_name: vendor.bank_account_name,
    is_active: vendor.is_active,
    created_at: vendor.created_at,
  }));
}

// Admin: Create vendor

async function createVendor(data) {
  const baseUsername = data.brand_name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 60) || "vendor";

  let username;

  // Generate a unique username.
  do {
    const suffix = crypto.randomBytes(3).toString("hex");
    username = `${baseUsername}${suffix}`;
  } while (
    await prisma.vendors.findFirst({
      where: {
        username,
      },
      select: { id: true },
    })
  );

  // Generate a temporary password.
  const temporaryPassword = crypto.randomBytes(12).toString("base64url");

  const passwordHash = await bcrypt.hash(temporaryPassword, 12);

  const vendor = await prisma.vendors.create({
    data: {
      brand_name: data.brand_name,
      username,
      password_hash: passwordHash,
      must_change_password: true,
      sku_prefix: data.sku_prefix ?? null,
      commission_percent: data.commission_percent ?? 0,
      email: data.email ?? null,
      whatsapp: data.whatsapp ?? null,
      upi_id: data.upi_id ?? null,
      bank_account_name: data.bank_account_name ?? null,
      is_active: data.is_active ?? true,
    },
  });

  return {
    id: vendor.id.toString(),
    brand_name: vendor.brand_name,
    username: vendor.username,
    temporaryPassword,
    must_change_password: vendor.must_change_password,
  };
}

// Admin: Update vendor
async function updateVendor(id, data) {
  const vendor = await prisma.vendors.update({
    where: {
      id: BigInt(id),
    },
    data,
  });

  return {
    id: vendor.id.toString(),
    brand_name: vendor.brand_name,
    is_active: vendor.is_active,
  };
}

// Admin: Activate or deactivate vendor
async function setVendorStatus(id, is_active) {
  const vendor = await prisma.vendors.update({
    where: {
      id: BigInt(id),
    },
    data: {
      is_active,
    },
  });

  return {
    id: vendor.id.toString(),
    brand_name: vendor.brand_name,
    is_active: vendor.is_active,
  };
}

async function generateUniqueUsername(brandName) {
  const baseUsername =
    String(brandName || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 60) || "vendor";

  let username;
  do {
    const suffix = crypto.randomBytes(3).toString("hex");
    username = `${baseUsername}${suffix}`;
  } while (
    await prisma.vendors.findFirst({
      where: { username },
      select: { id: true },
    })
  );
  return username;
}

// Admin: Reset vendor password and revoke existing tokens
async function resetVendorPassword(id, newPassword) {
  const existing = await prisma.vendors.findUnique({
    where: { id: BigInt(id) },
    select: { id: true, brand_name: true, username: true },
  });
  if (!existing) {
    const error = new Error("Vendor not found");
    error.statusCode = 404;
    throw error;
  }

  const username = existing.username || (await generateUniqueUsername(existing.brand_name));
  const generatedPassword = newPassword ? null : crypto.randomBytes(12).toString("base64url");
  const effectivePassword = newPassword || generatedPassword;
  const passwordHash = await bcrypt.hash(effectivePassword, 12);

  const vendor = await prisma.vendors.update({
    where: {
      id: BigInt(id),
    },
    data: {
      username,
      password_hash: passwordHash,
      must_change_password: true,
      token_version: {
        increment: 1,
      },
    },
  });

  return {
    id: vendor.id.toString(),
    brand_name: vendor.brand_name,
    username: vendor.username,
    ...(generatedPassword ? { temporaryPassword: generatedPassword } : {}),
    must_change_password: vendor.must_change_password,
  };
}


module.exports = {
  getPublicVendors,
  getAllVendors,
  createVendor,
  updateVendor,
  resetVendorPassword,
  setVendorStatus,
};
