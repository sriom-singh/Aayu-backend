
require("dotenv").config();

const prisma = require("./config/prisma");

async function testDatabase() {
  try {
    await prisma.$connect();

    const result = await prisma.$queryRaw`SELECT NOW() AS current_time`;

    console.log("Prisma connected successfully!");
    console.log(result);
  } catch (error) {
    console.error("Prisma connection failed:", error.message);
  } finally {
    await prisma.$disconnect();
  }
}

testDatabase();
