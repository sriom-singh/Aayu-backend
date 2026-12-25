
const imagekitModule = require("@imagekit/nodejs");

const ImageKit =
  imagekitModule.default || imagekitModule;

const { toFile } = imagekitModule;

const imagekit = require("../config/imagekit");

async function uploadImage(
  file,
  folder = "/aayuvaram/products",
  customFileName
) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new Error("A valid image file buffer is required.");
  }

  const safeName = (customFileName || file.originalname)
    .replace(/[^a-zA-Z0-9._-]/g, "_");

  const uploadedFile = await toFile(file.buffer, safeName);

  const result = await imagekit.files.upload({
    file: uploadedFile,
    fileName: safeName,
    folder,
    useUniqueFileName: false,
    overwriteFile: false,
    tags: ["aayuvaram", "product"],
  });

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

async function deleteImage(fileId) {
  if (!fileId) {
    throw new Error("ImageKit file ID is required.");
  }

  return imagekit.files.delete(fileId);
}

module.exports = {
  uploadImage,
  deleteImage,
};
