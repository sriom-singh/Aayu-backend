/**
 * Idempotent catalog import script for Neon PostgreSQL.
 * Reads BRANDS & PRODUCTS from AAYUVARAM-LIVE/website/catalog.js and maps
 * img/ and docs/ paths to your ImageKit URL endpoint (no file uploads performed).
 *
 * Usage (from backend/):
 *   # Preview without modifying DB (default):
 *   node scripts/importCatalog.js --dry-run
 *
 *   # Apply changes to Neon DB:
 *   node scripts/importCatalog.js --apply
 *
 *   # Optional flags:
 *   --catalog="d:/Freelancing/AAYUVARAM-LIVE updated1/AAYUVARAM-LIVE/website/catalog.js"
 *   --endpoint="https://ik.imagekit.io/<your_id>"
 *   --img-prefix="aayuvaram"   (if you uploaded img/ and docs/ under /aayuvaram/ in ImageKit)
 *   --hide-removed             (set is_hidden=true, in_stock=false on DB SKUs missing from catalog.js)
 */

require("dotenv").config();

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const prisma = require("../src/config/prisma");

const DEFAULT_CATALOG =
  "d:/Freelancing/AAYUVARAM-LIVE updated1/AAYUVARAM-LIVE/website/catalog.js";

const NEED_TO_CATEGORY = {
  Skin: { slug: "skin", name: "Skin Care", sort_order: 1 },
  Hair: { slug: "hair", name: "Hair Care", sort_order: 2 },
  Tea: { slug: "tea", name: "Herbal Teas", sort_order: 3 },
  Snacks: { slug: "snacks", name: "Snacks & Laddoos", sort_order: 4 },
  Body: { slug: "body", name: "Body Care", sort_order: 5 },
  Honey: { slug: "honey", name: "Honey & Sweeteners", sort_order: 6 },
  Millets: { slug: "millets", name: "Millets & Grains", sort_order: 7 },
  Nuts: { slug: "nuts", name: "Dry Fruits & Nuts", sort_order: 8 },
  Copper: { slug: "copper", name: "Copper & Utensils", sort_order: 9 },
  Fitness: { slug: "fitness", name: "Wellness & Fitness", sort_order: 10 },
};

function parseArgs(argv) {
  const opts = {
    apply: false,
    dryRun: true,
    hideRemoved: false,
    catalogPath: DEFAULT_CATALOG,
    endpoint: process.env.IMAGEKIT_URL_ENDPOINT || "",
    imgPrefix: "",
  };

  for (const arg of argv) {
    if (arg === "--apply") {
      opts.apply = true;
      opts.dryRun = false;
    } else if (arg === "--dry-run") {
      opts.apply = false;
      opts.dryRun = true;
    } else if (arg === "--hide-removed") {
      opts.hideRemoved = true;
    } else if (arg.startsWith("--catalog=")) {
      opts.catalogPath = arg.slice("--catalog=".length).replace(/^"|"$/g, "");
    } else if (arg.startsWith("--endpoint=")) {
      opts.endpoint = arg.slice("--endpoint=".length).replace(/^"|"$/g, "");
    } else if (arg.startsWith("--img-prefix=")) {
      opts.imgPrefix = arg.slice("--img-prefix=".length).replace(/^"|"$/g, "");
    }
  }

  return opts;
}

function normalizeEndpoint(endpoint) {
  return String(endpoint || "").trim().replace(/\/+$/, "");
}

function normalizePrefix(prefix) {
  const clean = String(prefix || "").trim().replace(/^\/+|\/+$/g, "");
  return clean ? `/${clean}` : "";
}

function buildAsset(relPath, endpoint, imgPrefix, extra = {}) {
  const cleanRel = String(relPath || "").trim().replace(/^\/+/, "");
  if (!cleanRel) return null;

  if (/^https?:\/\//i.test(cleanRel)) {
    return {
      url: cleanRel,
      name: path.basename(cleanRel.split("?")[0]),
      filePath: cleanRel,
      ...extra,
    };
  }

  const filePath = `${imgPrefix}/${cleanRel}`;
  return {
    url: `${endpoint}${filePath}`,
    name: path.basename(cleanRel),
    filePath,
    source: { type: "imagekit-path", path: cleanRel },
    ...extra,
  };
}

function loadCatalog(catalogPath) {
  const resolved = path.resolve(catalogPath);
  if (!fs.existsSync(resolved)) {
    throw new Error(`Catalog file not found: ${resolved}`);
  }
  const code = fs.readFileSync(resolved, "utf8");
  const sandbox = {};
  vm.runInNewContext(
    `${code}\nthis.__BRANDS = BRANDS;\nthis.__PRODUCTS = PRODUCTS;`,
    sandbox
  );
  if (!sandbox.__BRANDS || !Array.isArray(sandbox.__PRODUCTS)) {
    throw new Error("Could not extract BRANDS and PRODUCTS from catalog.js");
  }
  return {
    brands: sandbox.__BRANDS,
    products: sandbox.__PRODUCTS,
    resolvedPath: resolved,
  };
}

function parseAges(ages) {
  if (Array.isArray(ages)) {
    return ages.map((n) => Number.parseInt(n, 10)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 120);
  }
  if (typeof ages === "string") {
    return [...ages]
      .map((ch) => Number.parseInt(ch, 10))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 120);
  }
  return [];
}

function toStringArray(value) {
  if (Array.isArray(value)) {
    return value.map((v) => String(v || "").trim()).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }
  return [];
}

function buildMedia(product, endpoint, imgPrefix) {
  const galleryPaths = Array.isArray(product.gallery)
    ? product.gallery.filter(Boolean)
    : [];
  const thumbPath = product.img || galleryPaths[0] || "";

  const thumbnail = thumbPath
    ? buildAsset(thumbPath, endpoint, imgPrefix)
    : null;

  const gallery = galleryPaths
    .map((p) => buildAsset(p, endpoint, imgPrefix))
    .filter(Boolean);

  const labelImages = Array.isArray(product.labelPanels)
    ? product.labelPanels
        .map((panel) => {
          if (!Array.isArray(panel) || !panel[0]) return null;
          const extra = {};
          if (panel[1]) extra.caption = String(panel[1]);
          if (Number.isFinite(panel[2])) extra.width = Number(panel[2]);
          if (Number.isFinite(panel[3])) extra.height = Number(panel[3]);
          return buildAsset(panel[0], endpoint, imgPrefix, extra);
        })
        .filter(Boolean)
    : product.labelImg
    ? [buildAsset(product.labelImg, endpoint, imgPrefix)].filter(Boolean)
    : [];

  const testingImages = [];
  if (product.testImg) {
    const extra = {};
    if (product.testAlt) extra.alt = String(product.testAlt);
    if (product.testTag) extra.tag = String(product.testTag);
    if (product.testKind) extra.kind = String(product.testKind);
    testingImages.push(buildAsset(product.testImg, endpoint, imgPrefix, extra));
  }

  const meta = {};
  if (Array.isArray(product.also) && product.also.length) meta.also = product.also;
  if (Array.isArray(product.flags) && product.flags.length) meta.flags = product.flags;
  if (product.bestFor) meta.bestFor = product.bestFor;
  if (product.benefits) meta.benefits = product.benefits;

  return {
    ...(thumbnail ? { thumbnail, main: thumbnail } : {}),
    gallery,
    labelImages,
    testingImages,
    ...(Object.keys(meta).length ? { meta } : {}),
    source: {
      catalogue: "AAYUVARAM-LIVE updated1/website/catalog.js",
      ...(product.photo ? { drivePhotoUrl: product.photo } : {}),
    },
  };
}

async function generateUniqueUsername(brandName) {
  const base =
    String(brandName || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "")
      .slice(0, 60) || "vendor";

  let username;
  do {
    username = `${base}${crypto.randomBytes(3).toString("hex")}`;
  } while (
    await prisma.vendors.findFirst({
      where: { username },
      select: { id: true },
    })
  );
  return username;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const endpoint = normalizeEndpoint(opts.endpoint);
  const imgPrefix = normalizePrefix(opts.imgPrefix);

  if (!endpoint) {
    throw new Error(
      "Missing IMAGEKIT_URL_ENDPOINT in .env (or pass --endpoint=https://ik.imagekit.io/<id>)."
    );
  }

  const { brands, products, resolvedPath } = loadCatalog(opts.catalogPath);

  console.log("========================================");
  console.log(opts.apply ? "MODE: APPLY (writing to Neon DB)" : "MODE: DRY-RUN (no DB writes)");
  console.log("Catalog:", resolvedPath);
  console.log("ImageKit Endpoint:", endpoint);
  console.log("ImageKit Path Prefix:", imgPrefix || "(root)");
  console.log("Hide removed SKUs:", opts.hideRemoved);
  console.log(`Loaded ${Object.keys(brands).length} brands, ${products.length} products`);
  console.log("========================================\n");

  const existingVendors = await prisma.vendors.findMany();
  const vendorByPrefix = new Map();
  const vendorByName = new Map();
  for (const v of existingVendors) {
    if (v.sku_prefix) vendorByPrefix.set(v.sku_prefix.toUpperCase(), v);
    if (v.brand_name) vendorByName.set(v.brand_name.trim().toLowerCase(), v);
  }

  const existingCategories = await prisma.categories.findMany();
  const categoryBySlug = new Map(existingCategories.map((c) => [c.slug.toLowerCase(), c]));

  const existingProducts = await prisma.products.findMany({
    select: { id: true, sku: true, is_hidden: true },
  });
  const productBySku = new Map(existingProducts.map((p) => [p.sku, p]));

  const stats = {
    vendorsCreated: 0,
    vendorsUpdated: 0,
    categoriesCreated: 0,
    productsCreated: 0,
    productsUpdated: 0,
    productsHidden: 0,
  };
  const createdVendorCredentials = [];
  const brandKeyToVendorId = new Map();

  // 1. Upsert Vendors
  for (const [key, br] of Object.entries(brands)) {
    const prefix = br.prefix ? String(br.prefix).trim().toUpperCase() : null;
    const name = String(br.name || key).trim();
    const existing =
      (prefix && vendorByPrefix.get(prefix)) ||
      vendorByName.get(name.toLowerCase()) ||
      null;

    if (existing) {
      if (opts.apply) {
        const updated = await prisma.vendors.update({
          where: { id: existing.id },
          data: {
            brand_name: name,
            sku_prefix: prefix,
            commission_percent: Number(br.commission) || 0,
            bank_account_name: br.legal ? String(br.legal).trim() : existing.bank_account_name,
            is_active: true,
          },
        });
        brandKeyToVendorId.set(key, updated.id);
      } else {
        brandKeyToVendorId.set(key, existing.id);
      }
      stats.vendorsUpdated++;
      console.log(`VENDOR UPDATE: ${name} (${prefix || "-"}, ${br.commission}%)`);
    } else {
      if (opts.apply) {
        const username = await generateUniqueUsername(name);
        const tempPassword = crypto.randomBytes(12).toString("base64url");
        const passwordHash = await bcrypt.hash(tempPassword, 12);
        const created = await prisma.vendors.create({
          data: {
            brand_name: name,
            sku_prefix: prefix,
            commission_percent: Number(br.commission) || 0,
            bank_account_name: br.legal ? String(br.legal).trim() : null,
            username,
            password_hash: passwordHash,
            must_change_password: true,
            is_active: true,
          },
        });
        brandKeyToVendorId.set(key, created.id);
        createdVendorCredentials.push({ brand_name: name, username, temporaryPassword: tempPassword });
      }
      stats.vendorsCreated++;
      console.log(`VENDOR CREATE: ${name} (${prefix || "-"}, ${br.commission}%)`);
    }
  }

  // 2. Ensure Categories exist for every `need` in catalog.js
  const neededKeys = [...new Set(products.map((p) => p.need).filter(Boolean))];
  for (const need of neededKeys) {
    const def = NEED_TO_CATEGORY[need] || {
      slug: String(need).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, ""),
      name: String(need),
      sort_order: 99,
    };
    if (categoryBySlug.has(def.slug)) continue;

    if (opts.apply) {
      const created = await prisma.categories.create({
        data: {
          name: def.name,
          slug: def.slug,
          sort_order: def.sort_order,
          is_active: true,
        },
      });
      categoryBySlug.set(def.slug, created);
    } else {
      categoryBySlug.set(def.slug, { id: null, slug: def.slug, name: def.name });
    }
    stats.categoriesCreated++;
    console.log(`CATEGORY CREATE: ${def.name} (${def.slug})`);
  }

  // 3. Upsert Products
  const incomingSkus = new Set();
  for (const p of products) {
    const sku = String(p.sku || "").trim();
    if (!sku) continue;
    incomingSkus.add(sku);

    const vendorId = brandKeyToVendorId.get(p.brand) || null;
    if (opts.apply && !vendorId) {
      throw new Error(`No vendor_id resolved for product ${sku} (brand=${p.brand})`);
    }

    const catDef = NEED_TO_CATEGORY[p.need];
    const catSlug = catDef
      ? catDef.slug
      : p.need
      ? String(p.need).toLowerCase().replace(/[^a-z0-9]+/g, "-")
      : null;
    const category = catSlug ? categoryBySlug.get(catSlug) : null;

    const brandObj = brands[p.brand];
    const data = {
      sku,
      name: String(p.name || sku).trim(),
      brand: brandObj ? brandObj.name : String(p.brand || "").trim() || null,
      ean: p.ean ? String(p.ean).trim() : null,
      article: p.article ? String(p.article).trim() : null,
      size: p.size ? String(p.size).trim() : null,
      price: Math.max(0, Number(p.price) || 0),
      mrp: Number(p.mrp) > 0 ? Number(p.mrp) : null,
      tier: p.tier ? String(p.tier).trim() : null,
      need: p.need ? String(p.need).trim() : null,
      concerns: toStringArray(p.concerns),
      ages: parseAges(p.ages),
      skin: toStringArray(p.skin),
      area: toStringArray(p.area),
      shape: p.shape ? String(p.shape).trim() : null,
      tint: p.tint ? String(p.tint).trim() : null,
      label: p.label ? String(p.label).trim() : null,
      short_description: p.short ? String(p.short).trim() : null,
      suits: p.suits ? String(p.suits).trim() : null,
      why: p.why ? String(p.why).trim() : null,
      key_points: Array.isArray(p.key) ? p.key : [],
      ingredients: p.ingredients ? String(p.ingredients).trim() : null,
      how_to_use: p.howto ? String(p.howto).trim() : null,
      caution: p.caution ? String(p.caution).trim() : null,
      shelf_life: p.shelf ? String(p.shelf).trim() : null,
      tested: !!p.tested,
      in_stock: true,
      is_hidden: false,
      media: buildMedia(p, endpoint, imgPrefix),
      category_id: category && category.id ? category.id : null,
      updated_at: new Date(),
    };

    const existing = productBySku.get(sku);
    if (existing) {
      if (opts.apply) {
        await prisma.products.update({
          where: { id: existing.id },
          data: {
            ...data,
            vendor_id: vendorId,
          },
        });
      }
      stats.productsUpdated++;
    } else {
      if (opts.apply) {
        await prisma.products.create({
          data: {
            ...data,
            vendor_id: vendorId,
          },
        });
      }
      stats.productsCreated++;
    }
  }

  // 4. Optionally hide removed SKUs (never hard-delete to preserve order_items FK history)
  const removedSkus = existingProducts
    .filter((p) => !incomingSkus.has(p.sku))
    .map((p) => p.sku);

  if (opts.hideRemoved && removedSkus.length) {
    if (opts.apply) {
      const res = await prisma.products.updateMany({
        where: { sku: { in: removedSkus } },
        data: { is_hidden: true, in_stock: false, updated_at: new Date() },
      });
      stats.productsHidden = res.count;
    } else {
      stats.productsHidden = removedSkus.length;
    }
    console.log(`\nREMOVED SKUs ${opts.apply ? "HIDDEN" : "WOULD HIDE"}:`, removedSkus);
  } else if (removedSkus.length) {
    console.log(`\nNOTE: ${removedSkus.length} DB SKU(s) not in new catalog.js (pass --hide-removed to hide them):`, removedSkus);
  }

  console.log("\n========================================");
  console.log("SUMMARY:", stats);
  if (createdVendorCredentials.length) {
    console.log("\nNEW VENDOR CREDENTIALS (save securely — shown once):");
    for (const c of createdVendorCredentials) {
      console.log(`  - ${c.brand_name}: username="${c.username}" tempPassword="${c.temporaryPassword}"`);
    }
  }
  if (opts.dryRun) {
    console.log("\nDry run complete. Re-run with --apply to write these changes to Neon DB.");
  } else {
    console.log("\nCatalog import completed successfully.");
  }
  console.log("========================================");
}

main()
  .catch((err) => {
    console.error("\nCatalog import failed:", err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
