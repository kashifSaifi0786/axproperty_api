const dayjs = require("dayjs");
const utc = require("dayjs/plugin/utc");
const timezone = require("dayjs/plugin/timezone");
const mongoose = require("mongoose");

dayjs.extend(utc);
dayjs.extend(timezone);

dayjs.tz.setDefault(process.env["timezone"] || "Asia/Dubai");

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

function calculateDistance(lat1, lon1, lat2, lon2) {
  const earthRadius = 6371; // Radius of the earth in kilometers
  const dLat = deg2rad(lat2 - lat1);
  const dLon = deg2rad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(deg2rad(lat1)) *
      Math.cos(deg2rad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = earthRadius * c * 1000; // Distance in meters

  return distance;
}

function deg2rad(deg) {
  return deg * (Math.PI / 180);
}

function ToIsoTime(date) {
  const dubaiDate = date;

  const dateObj = dayjs.tz(dubaiDate);

  // return dateObj.toISOString()
  return dateObj;
}

const updateNestedObjects = (sourceObj, dataObj) => {
  Object.keys(dataObj).forEach((key) => {
    if (typeof dataObj[key] === "object" && sourceObj[key]) {
      // If the value is an object and user object has corresponding key, update recursively

      updateNestedObjects(sourceObj[key], dataObj[key]);
    } else {
      // Update the field if it exists in the user object
      sourceObj[key] = dataObj[key];
    }
  });
};

function calculateBookingValues(commissionPerc, total) {
  const commissionPercentage = parseFloat(commissionPerc);
  const totalValue = parseFloat(total);

  if (isNaN(commissionPercentage) || isNaN(totalValue)) {
    return 0;
  }

  const commission = (commissionPercentage / 100) * totalValue;
  return commission.toFixed(2);
}

function calculateBookingPercentage(commission, total) {
  const commissionValue = parseFloat(commission);
  const totalValue = parseFloat(total);

  if (isNaN(commissionValue) || isNaN(totalValue) || totalValue === 0) {
    return 0;
  }

  const commissionPercentage = (commissionValue / totalValue) * 100;
  return commissionPercentage.toFixed(2);
}

const paginationKeys = () => {
  return {
    totalDocs: "totalItem",
    docs: "data",
    limit: "limit",
    page: "currentPage",
    nextPage: "next",
    prevPage: "prev",
    totalPages: "totalPages",
    hasPrevPage: "hasPrev",
    hasNextPage: "hasNext",
    pagingCounter: "pageCounter",
    meta: "pagination",
  };
};

const findCommonIds = (stringArray, objectIdArray) => {
  // Convert string array to ObjectId array
  const objectIdsFromStringArray = stringArray.map(
    (id) => new mongoose.Types.ObjectId(id)
  );

  // Find the common IDs
  const commonIds = objectIdsFromStringArray.filter((id) =>
    objectIdArray.some((objId) => objId.equals(id))
  );

  return commonIds;
};

const formatDate = (date) => {
  return dayjs(date).format("DD/MM/YYYY");
};
const formatTime = (date) => {
  return dayjs(date).format("hh:mm A");
};
const teamLeadFormat = (number) => {
  const numStr = number.toString().replace(/[^0-9-]/g, "");

  if (numStr.startsWith("-051") || numStr.startsWith("-51")) return true;
  if (numStr.startsWith("971-051") || numStr.startsWith("971-51")) return true;

  return false;
};

module.exports = {
  generatePassword,
  publicIdGenerator,
  uniqueId,
  generateOTP,
  calculateDistance,
  ToIsoTime,
  updateNestedObjects,
  paginationKeys,
  findCommonIds,
  dayjs,
  teamLeadFormat,
  formatDate,
  formatTime,
  calculateBookingPercentage,
  calculateBookingValues,
};
