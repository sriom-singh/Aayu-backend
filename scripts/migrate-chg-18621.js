require("dotenv").config();

const fs = require("fs");
const path = require("path");

const prisma = require("../src/config/prisma");
const imagekit = require("../src/config/imagekit");
const { toFile } = require("@imagekit/nodejs");

const SKU = "CHG-18621";
const PRODUCT_ID = 1n;

const SOURCE_ROOT = path.resolve(
  "D:/Freelancing/AAYUVARAM-LIVE/website"
);

const IMAGEKIT_FOLDER = `/aayuvaram/products/${SKU}`;

const assets = {
  gallery: [
    {
      source: "img/CHG-18621-1.webp",
      name: "gallery-01.webp",
    },
    {
      source: "img/CHG-18621-2.webp",
      name: "gallery-02.webp",
    },
    {
      source: "img/CHG-18621-3.webp",
      name: "gallery-03.webp",
    },
    {
      source: "img/CHG-18621-4.webp",
      name: "gallery-04.webp",
    },
    {
      source: "img/CHG-18621-5.webp",
      name: "gallery-05.webp",
    },
    {
      source: "img/CHG-18621-6.webp",
      name: "gallery-06.webp",
    },
  ],

  labelImages: [
    {
      source: "img/CHG-18621-lp1.webp",
      name: "label-panel-01.webp",
      caption: "Ingredients & how to use",
      width: 1032,
      height: 2410,
    },
    {
      source: "img/CHG-18621-lp2.webp",
      name: "label-panel-02.webp",
      caption: "Manufacturer, licence & batch details",
      width: 1218,
      height: 2410,
    },
  ],

  testingImages: [
    {
      source: "docs/CHG-18621-test.webp",
      name: "testing-certificate.webp",
    },
  ],
};

function getLocalFile(relativePath) {
  const absolutePath = path.resolve(SOURCE_ROOT, relativePath);
  const relative = path.relative(SOURCE_ROOT, absolutePath);

  if (
    relative.startsWith("..") ||
    path.isAbsolute(relative)
  ) {
    throw new Error(`Invalid source path: ${relativePath}`);
  }

  if (!fs.existsSync(absolutePath)) {
    throw new Error(`Source file missing: ${relativePath}`);
  }

  const buffer = fs.readFileSync(absolutePath);

  if (
    buffer.length < 12 ||
    buffer.toString("ascii", 0, 4) !== "RIFF" ||
    buffer.toString("ascii", 8, 12) !== "WEBP"
  ) {
    throw new Error(`Invalid WebP file: ${relativePath}`);
  }

  if (buffer.length > 5 * 1024 * 1024) {
    throw new Error(`File exceeds 5 MB: ${relativePath}`);
  }

  return buffer;
}

async function getExistingFiles() {
  return imagekit.assets.list({
    path: IMAGEKIT_FOLDER,
    type: "file",
    limit: 100,
  });
}

async function uploadOrReuse(asset, existingFiles) {
  const existing = existingFiles.find(
    (file) =>
      file.name === asset.name &&
      file.filePath === `${IMAGEKIT_FOLDER}/${asset.name}`
  );

  if (existing) {
    console.log(`REUSED: ${asset.name}`);

    return {
      fileId: existing.fileId,
      url: existing.url,
      name: existing.name,
      filePath: existing.filePath,
      size: existing.size,
      width: existing.width,
      height: existing.height,
    };
  }

  const buffer = getLocalFile(asset.source);
  const file = await toFile(buffer, asset.name);

  const result = await imagekit.files.upload({
    file,
    fileName: asset.name,
    folder: IMAGEKIT_FOLDER,
    useUniqueFileName: false,
    overwriteFile: false,
    tags: ["aayuvaram", "product", SKU],
  });

  console.log(`UPLOADED: ${asset.name}`);

  return {
    fileId: result.fileId,
    url: result.url,
    name: result.name,
    filePath: result.filePath,
    size: result.size,
    width: result.width,
    height: result.height,
  };
}

async function main() {
  console.log(`Starting migration for ${SKU}`);

  const product = await prisma.products.findUnique({
    where: { id: PRODUCT_ID },
  });

  if (!product || product.sku !== SKU) {
    throw new Error("Product record does not match expected SKU.");
  }

  if (
    product.media &&
    typeof product.media === "object" &&
    Object.keys(product.media).length > 0
  ) {
    throw new Error(
      "Product already has media. Refusing to overwrite existing metadata."
    );
  }

  const existingFiles = await getExistingFiles();

  console.log(`Existing ImageKit files: ${existingFiles.length}`);

  const uploadedGallery = [];

  for (const asset of assets.gallery) {
    const result = await uploadOrReuse(asset, existingFiles);
    uploadedGallery.push({
      ...result,
      source: {
        type: "local",
        path: asset.source,
      },
    });
  }

  const uploadedLabels = [];

  for (const asset of assets.labelImages) {
    const result = await uploadOrReuse(asset, existingFiles);

    uploadedLabels.push({
      ...result,
      caption: asset.caption,
      width: asset.width,
      height: asset.height,
      source: {
        type: "local",
        path: asset.source,
      },
    });
  }

  const uploadedTesting = [];

  for (const asset of assets.testingImages) {
    const result = await uploadOrReuse(asset, existingFiles);

    uploadedTesting.push({
      ...result,
      source: {
        type: "local",
        path: asset.source,
      },
    });
  }

  if (
    uploadedGallery.length !== 6 ||
    uploadedLabels.length !== 2 ||
    uploadedTesting.length !== 1
  ) {
    throw new Error("Asset count validation failed.");
  }

  const media = {
    main: uploadedGallery[0],
    gallery: uploadedGallery,
    labelImages: uploadedLabels,
    testingImages: uploadedTesting,
    source: {
      catalogue: "AAYUVARAM-LIVE/website/catalog.js",
      drivePhotoUrl:
        "https://drive.google.com/thumbnail?id=1J047osL7UVRzQ0C9q3r68vplsMvh6XH1&sz=w1000",
    },
  };

  const result = await prisma.$transaction(async (tx) => {
    const current = await tx.products.findUnique({
      where: { id: PRODUCT_ID },
      select: { sku: true, media: true },
    });

    if (!current || current.sku !== SKU) {
      throw new Error("Product changed during migration.");
    }

    if (
      current.media &&
      typeof current.media === "object" &&
      Object.keys(current.media).length > 0
    ) {
      throw new Error("Product media changed during migration.");
    }

    return tx.products.update({
      where: { id: PRODUCT_ID },
      data: { media },
      select: {
        id: true,
        sku: true,
        name: true,
        media: true,
      },
    });
  });

  console.log("\nMigration completed successfully.");
  console.log(
    JSON.stringify(
      result,
      (_, value) =>
        typeof value === "bigint" ? value.toString() : value,
      2
    )
  );
}

main()
  .catch((error) => {
    console.error("\nMigration failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });