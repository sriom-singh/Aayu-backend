const { z } = require("zod");

const updateStockSchema = z.object({
  in_stock: z.boolean({
    error: "Stock status must be true or false",
  }),
});

module.exports = {
  updateStockSchema,
};
