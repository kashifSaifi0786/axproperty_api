const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema({
  clientName: { type: "string", required: true },
  clientMobile: { type: "string", required: true },
  clientCountry: { type: "string", required: true },
  clientCity: { type: "string", required: true },
  clientAddress: { type: "string", required: true },
  clientEmail: { type: "string", required: true },
  productPitch: { type: "string", required: true },
  scheduleDate: Date,
  locationMeeting: { type: "string", required: true },
  status: { type: "string" },
  remarks: { type: "string" },
  createdBy: {
    type: mongoose.Types.ObjectId,
    ref: "User",
  },
  team: {
    type: mongoose.Types.ObjectId,
    ref: "Team",
  },
  agents: [
    {
      type: mongoose.Types.ObjectId,
      ref: "User",
    },
  ],
});

module.exports = mongoose.model("Meeting", meetingSchema);
