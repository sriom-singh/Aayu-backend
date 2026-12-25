require("dotenv").config();

const ImageKit =
  require("@imagekit/nodejs").default ||
  require("@imagekit/nodejs");

const requiredEnv = [
  "IMAGEKIT_PRIVATE_KEY",
];

for (const key of requiredEnv) {
  if (!process.env[key]) {
    throw new Error(`Missing environment variable: ${key}`);
  }
}

const imagekit = new ImageKit({
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
});

module.exports = imagekit;