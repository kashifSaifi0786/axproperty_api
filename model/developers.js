const mongoose = require("mongoose");

const developerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    coordinates: {
      lat: { type: String, default: null },
      lng: { type: String, default: null },
    },
    location: String
  },
  { timestamps: true }
);

module.exports = mongoose.model("Developer", developerSchema);
