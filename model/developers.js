const mongoose = require("mongoose");

const developerSchema = new mongoose.Schema(
  {
    name: { type: "string", required: true },
    coordinates: {
      lat: { type: "string", default: null },
      lng: { type: "string", default: null },
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Developer", developerSchema);
