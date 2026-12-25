const express = require("express");
const router = express.Router();

const adminSettingsController = require("../controllers/adminSettingsController");
const { requireAdmin } = require("../middleware/authMiddleware");

router.use(requireAdmin);

router.get("/", adminSettingsController.getSettings);
router.put("/", adminSettingsController.updateSettings);
router.patch("/", adminSettingsController.updateSettings);

module.exports = router;
