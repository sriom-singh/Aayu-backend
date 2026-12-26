
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

const prisma = require("./config/prisma");
const productRoutes = require("./routes/productRoutes");
const vendorRoutes = require("./routes/vendorRoutes");
const adminRoutes = require("./routes/adminRoutes");
const vendorAuthRoutes = require("./routes/vendorAuthRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const adminCategoryRoutes = require("./routes/adminCategoryRoutes");
const orderRoutes = require("./routes/orderRoutes");
const adminOrderRoutes = require("./routes/adminOrderRoutes");
const adminSettingsRoutes = require("./routes/adminSettingsRoutes");
const publicCompatibilityController = require("./controllers/publicCompatibilityController");

const app = express();

app.use(helmet());
const corsOptions = {
  origin: "https://aayu-frontend-ten.vercel.app",
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  preflightContinue:false,
  allowedHeaders: ["Content-Type", "Authorization"],
  optionsSuccessStatus: 204,
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));
app.use(express.text({
  type: "text/plain",
  limit: "1mb"
}));

app.use(express.json({ limit: "1mb" }));

// Support the existing AAYUVARAM frontend.
app.use((req, res, next) => {
  if (typeof req.body === "string") {
    try {
      req.body = JSON.parse(req.body);
    } catch {
      return res.status(400).json({
        ok: false,
        error: "Invalid JSON request."
      });
    }
  }

  next();
});

// API health check.
app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "AAYUVARAM API",
    message: "Backend is running"
  });
});

// Database health check using Prisma.
app.get("/health/db", async (req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.json({
      ok: true,
      database: "connected"
    });
  } catch (error) {
    console.error("Database health check failed:", error.message);

    res.status(503).json({
      ok: false,
      database: "unavailable"
    });
  }
});

// Public compatibility actions used by the current storefront.
app.post("/api", publicCompatibilityController);

// API routes
app.use("/api/products", productRoutes);
app.use("/api/vendors", vendorRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/vendors/auth", vendorAuthRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/admin/categories", adminCategoryRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/admin/orders", adminOrderRoutes);
app.use("/api/admin/settings", adminSettingsRoutes);

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    await prisma.$connect();

    console.log("Prisma database connected successfully.");

    app.listen(PORT, () => {
      console.log(`AAYUVARAM API running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
}

startServer();

async function shutdown() {
  console.log("Shutting down AAYUVARAM API...");

  await prisma.$disconnect();

  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
