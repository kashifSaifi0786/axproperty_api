const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema({
  name: { type: "string", required: true },
  mobile: { type: "string", required: true },
  country: { type: "string", required: true },
  city: { type: "string", required: true },
  address: { type: "string", required: true },
  clientEmail: { type: "string", required: true },
  productPitch: { type: "string", required: true },
  location: { type: "string", required: true },
  status: { type: "string", required: true },
  schedule: { type: "string", required: true },
  remarks: { type: "string", required: true },
  agents: [
    {
      type: mongoose.Types.ObjectId,
      ref: "User",
    },
  ],
});

module.exports = mongoose.model("Meeting", meetingSchema);
