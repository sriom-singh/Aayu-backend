
const { validateCreateOrder } = require("../validators/orderValidator");
const { createOrder } = require("../services/orderService");

async function createOrderController(req, res) {
  try {
    // 1. Validate checkout data
    const validation = validateCreateOrder(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid order details.",
        errors: validation.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    // 2. Create order
    const order = await createOrder(validation.data);

    // 3. Return response
    return res.status(order.already_exists ? 200 : 201).json({
      success: true,
      ...order,
    });

  } catch (error) {
    console.error("Create order error:", error);

    if (error.statusCode) {
      return res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
    }

    // Unique constraint conflict
    if (error.code === "P2002") {
      return res.status(409).json({
        success: false,
        message: "This checkout request has already been processed.",
      });
    }

    // Transaction serialization conflict
    if (error.code === "P2034") {
      return res.status(409).json({
        success: false,
        message: "Order processing conflict. Please retry checkout.",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to place your order. Please try again.",
    });
  }
}

module.exports = {
  createOrderController,
};
