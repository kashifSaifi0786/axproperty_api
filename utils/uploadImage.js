const dataUri = require("./dataUri");
const cloudinary = require("cloudinary").v2;

async function uploadImage(img, options) {
  return new Promise((resolve, reject) => {
    const file = dataUri(img);
    cloudinary.uploader.upload(file.content, options, (err, result) => {
      if (result && result.secure_url) {
        return resolve(result.secure_url);
      }
      return reject({ message: err.message });
    });
  });
}

module.exports = uploadImage;
