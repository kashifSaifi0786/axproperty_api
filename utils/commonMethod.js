function generatePassword() {
  let length = 8,
    charset = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789",
    val = "";
  for (let i = 0; i < length; i++) {
    val += charset.charAt(Math.floor(Math.random() * charset.length));
  }
  return val;
}

function uniqueId(previosId = "AXP0001") {
  const lastNumber = previosId.split("P")[1];
  const updatedNumber = (parseInt(lastNumber) + 1).toString();

  return `AXP${updatedNumber.padStart(4, 0)}`;
}

function publicIdGenerator(url) {
  const splitArr = url.split("/");
  const folder = splitArr[splitArr.length - 2];
  const publicId = splitArr[splitArr.length - 1];
  const publicIdWithoutExt = publicId.substring(0, publicId.indexOf("."));

  return [folder, publicIdWithoutExt];
}

function generateOTP() {
  let digits = "0123456789";
  let OTP = "";
  for (let i = 0; i < 4; i++) {
    OTP += digits[Math.floor(Math.random() * 10)];
  }
  return OTP;
}

module.exports = {
  generatePassword,
  publicIdGenerator,
  uniqueId,
  generateOTP,
};
