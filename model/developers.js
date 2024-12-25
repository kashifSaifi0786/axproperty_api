const mongoose = require("mongoose");

const developerSchema = new mongoose.Schema(
  {
    name: { type: "string", required: true },
    coordinates: {
      lat: { type: "string", default: null },
      lng: { type: "string", default: null },
    },
    location: String,
    invoiceTemplate: {
      data: Buffer,
      contentType: String,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Developer", developerSchema);
