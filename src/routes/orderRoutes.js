
const express = require("express");
const router = express.Router();

const {
  createOrderController,
} = require("../controllers/orderController");

// Customer checkout
router.post("/", createOrderController);

module.exports = router;
