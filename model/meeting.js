const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const meetingSchema = new mongoose.Schema(
  {
    clientCountry: { type: "string", required: true },
    clientCity: { type: "string", required: true },
    clientAddress: { type: "string", required: true },
    productPitch: { type: "string", required: true },
    scheduleDate: Date,
    otp: { type: "string" },
    // locationMeeting: { type: "string", required: true },
    self: { type: "boolean", default: false },
    // status: { type: "string" },
    // remarks: { type: "string" },
    meetings: [
      {
        scheduleDate: Date,
        remarks: String,
        location: String,
        status: String,
        coordinates: {
          lat: { type: "string", default: null },
          lng: { type: "string", default: null },
        },
        conductCoordinates: {
          lat: { type: "string", default: null },
          lng: { type: "string", default: null },
        },
        isMobile: { type: "boolean", default: false },
        isLocationGranted: { type: "boolean", default: false },
        conductMeetingAddress: String,
      },
    ],
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
    },
    createdBy: {
      type: mongoose.Types.ObjectId,
      ref: "User",
    },

    agents: [
      {
        type: mongoose.Types.ObjectId,
        ref: "User",
      },
    ],
  },
  {
    timestamps: true,
  }
);

meetingSchema.plugin(aggregatePaginate);

module.exports = mongoose.model("Meeting", meetingSchema);
