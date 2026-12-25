
const vendorService = require("../services/vendorService");

const {
  createVendorSchema,
  updateVendorSchema,
  resetVendorPasswordSchema,
} = require("../validators/vendorValidator");

async function getPublicVendors(req, res, next) {
  try {
    const vendors = await vendorService.getPublicVendors();
    return res.status(200).json({ ok: true, vendors });
  } catch (error) {
    next(error);
  }
}

async function getAllVendors(req, res, next) {
  try {
    const vendors = await vendorService.getAllVendors();
    return res.status(200).json({ ok: true, vendors });
  } catch (error) {
    next(error);
  }
}

async function createVendor(req, res, next) {
  try {
    const validation = createVendorSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid vendor details",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const vendor = await vendorService.createVendor(validation.data);

    return res.status(201).json({
      ok: true,
      message: "Vendor created successfully. Share these credentials securely.",
      vendor,
    });
  } catch (error) {
    next(error);
  }
}

async function updateVendor(req, res, next) {
  try {
    const validation = updateVendorSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid vendor details",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const vendor = await vendorService.updateVendor(
      req.params.id,
      validation.data
    );

    return res.status(200).json({
      ok: true,
      message: "Vendor updated successfully",
      vendor,
    });
  } catch (error) {
    next(error);
  }
}

async function setVendorStatus(req, res, next) {
  try {
    const { is_active } = req.body;

    if (typeof is_active !== "boolean") {
      return res.status(400).json({
        ok: false,
        message: "is_active must be a boolean",
      });
    }

    const vendor = await vendorService.setVendorStatus(
      req.params.id,
      is_active
    );

    return res.status(200).json({
      ok: true,
      message: "Vendor status updated successfully",
      vendor,
    });
  } catch (error) {
    next(error);
  }
}

async function resetVendorPassword(req, res, next) {
  try {
    const validation = resetVendorPasswordSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        ok: false,
        message: "Invalid password",
        errors: validation.error.flatten().fieldErrors,
      });
    }

    const vendor = await vendorService.resetVendorPassword(
      req.params.id,
      validation.data.newPassword
    );

    return res.status(200).json({
      ok: true,
      message: "Vendor password reset successfully. Password change is required at next login.",
      vendor,
    });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  getPublicVendors,
  getAllVendors,
  createVendor,
  updateVendor,
  setVendorStatus,
  resetVendorPassword,
};
