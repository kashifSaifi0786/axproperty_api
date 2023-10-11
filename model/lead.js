const mongoose = require("mongoose");

const leadSchema = new mongoose.Schema(
  {
    name: { type: "string", required: true },
    clientName: { type: "string", required: true },
    clientMobile: { type: "string", required: true },
    clientEmail: { type: "string", required: true },
    whatsapp: String,
    status: { type: "string", required: true },
    statusInfo: { type: "string", required: true },
    // comments: [],
    agent: {
      type: mongoose.Types.ObjectId,
      ref: "User",
    },
    sr_manager: {
      type: mongoose.Types.ObjectId,
      ref: "User",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Lead", leadSchema);
