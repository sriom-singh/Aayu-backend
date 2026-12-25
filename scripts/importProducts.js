require("dotenv").config();
const prisma = require("../src/config/prisma");

const VENDOR_ID = 1n;

const products = [
  { sku: "CHG-18621", name: "Red Rice Face Serum", price: 740 },
  { sku: "CHG-18620", name: "Vit-C & Gotu Kola Face Serum", price: 740 },
  { sku: "CHG-18618", name: "Gotu Kola & Green Tea Face Wash", price: 740 },
  { sku: "CHG-18616", name: "Vit-C Foaming Face Wash", price: 750 },
  { sku: "CHG-18617", name: "Vit-B Foaming Face Wash", price: 750 },
  { sku: "CHG-18614", name: "Powder Foam Cleanser Vit-C", price: 440 },
  { sku: "CHG-18615", name: "Powder Foam Cleanser De-Tan", price: 440 },
  { sku: "CHG-18613", name: "Triphala Deep Cleansing Oil", price: 920 },
  { sku: "CHG-18623", name: "Gotu Kola & Avocado Day Cream", price: 945 },
  { sku: "CHG-18622", name: "Manjishtadi Clay Face Mask", price: 1035 },
  { sku: "CHG-18619", name: "Rose & Saffron Face Mist", price: 850 },
  { sku: "CHG-18625", name: "Manjishta & Cow Ghee Lip Balm", price: 440 },
  { sku: "CHG-18626", name: "Licorice & Cow Ghee Lip Balm", price: 440 },
  { sku: "CHG-18627", name: "Beetroot & Cow Ghee Lip Balm", price: 440 },
  { sku: "CHG-18610", name: "Rose & Pink Clay Soap", price: 347 },
  { sku: "CHG-18608", name: "Aloe Vera Soap", price: 347 },
  { sku: "CHG-18609", name: "Honey & Lemon Soap", price: 347 },
  { sku: "CHG-18611", name: "Kalonji & Activated Charcoal Soap", price: 347 },
  { sku: "CHG-18612", name: "De-Tan Soap for Men", price: 347 },
  { sku: "CHG-18630", name: "Rose & Vetiver Body Wash", price: 960 },
  { sku: "CHG-18631", name: "Sweet Orange & Bergamot Body Wash", price: 960 },
  { sku: "CHG-18628", name: "Scalp & Hair Oil", price: 1023 },
  { sku: "CHG-18624", name: "Gotu Kola & Pumpkin Beard Oil", price: 650 },
  { sku: "CHG-18629", name: "Lavender & Bergamot Foot Soak & Bath Salt", price: 620 },
];

async function main() {
  // Verify vendor exists before importing.
  const vendor = await prisma.vendors.findUnique({
    where: { id: VENDOR_ID },
    select: { id: true, brand_name: true },
  });

  if (!vendor) {
    throw new Error("Vendor ID 1 was not found.");
  }

  let imported = 0;

  for (const product of products) {
    await prisma.products.upsert({
      where: { sku: product.sku },

      create: {
        ...product,
        vendor_id: VENDOR_ID,
        mrp: null,
        in_stock: true,
        is_hidden: false,
      },

      update: {
        name: product.name,
        price: product.price,
        vendor_id: VENDOR_ID,
        in_stock: true,
        is_hidden: false,
      },
    });

    imported++;
  }

  console.log("--------------------------------");
  console.log("Product import completed");
  console.log("Vendor:", vendor.brand_name);
  console.log("Vendor ID:", vendor.id.toString());
  console.log("Products processed:", imported);
  console.log("--------------------------------");
}

main()
  .catch((error) => {
    console.error("Product import failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
