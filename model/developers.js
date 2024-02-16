const mongoose = require("mongoose");

const developerSchema = new mongoose.Schema(
  {
    name: { type: "string", required: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Developer", developerSchema);
