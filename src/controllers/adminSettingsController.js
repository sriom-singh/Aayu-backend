const { z } = require("zod");
const adminSettingsService = require("../services/adminSettingsService");

const UPI_RE = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z][a-zA-Z0-9.\-]{1,63}$/;

const saveSettingsSchema = z.object({
  upi: z
    .string()
    .trim()
    .refine((v) => !v || UPI_RE.test(v), "Enter a valid UPI ID (name@bank).")
    .optional()
    .default(""),
  payeeName: z.string().trim().max(150).optional().default(""),
  whatsapp: z.string().trim().max(25).optional().default(""),
  freeShipAbove: z.coerce.number().finite().min(0).optional().default(0),
  shipFee: z.coerce.number().finite().min(0).optional().default(0),
  payMode: z.enum(["now", "confirm"]).optional().default("confirm"),
  notifyEmail: z
    .string()
    .trim()
    .refine((v) => !v || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), "Invalid notification email.")
    .optional()
    .default(""),
  prefix: z.string().trim().max(10).optional().default("AYV"),
});

async function getSettings(req, res) {
  try {
    const result = await adminSettingsService.getSettings();
    return res.status(200).json({ ok: true, ...result });
  } catch (error) {
    console.error("Get admin settings error:", error);
    return res.status(500).json({ ok: false, message: "Unable to load settings." });
  }
}

async function updateSettings(req, res) {
  try {
    const payload = req.body && req.body.settings ? req.body.settings : req.body;
    const parsed = saveSettingsSchema.safeParse(payload || {});
    if (!parsed.success) {
      return res.status(400).json({
        ok: false,
        message: parsed.error.issues[0]?.message || "Invalid settings.",
      });
    }

    const result = await adminSettingsService.saveSettings(parsed.data);
    return res.status(200).json({
      ok: true,
      message: "Settings saved successfully.",
      ...result,
    });
  } catch (error) {
    console.error("Update admin settings error:", error);
    return res.status(500).json({ ok: false, message: "Unable to save settings." });
  }
}

module.exports = {
  getSettings,
  updateSettings,
};
