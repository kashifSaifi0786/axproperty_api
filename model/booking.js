const mongoose = require("mongoose");

const bookingSchema = new mongoose.Schema(
  {
    meeting: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Meeting",
    },
    projectName: String,
    unit: Number,
    areaSQFT: Number,
    total: Number,
    propertyDetails: String,
    paymentPlan: String,
    paymentMode: String,
    token: {
      type: "boolean",
      default: false,
    },
    bookingAmount: Number,
    passback: Number,
    commission: Number,
    date: Date,
    inputStatus: String,
    paymentStatus: String,
    remarks: String,
    status: {
      type: "string",
      default: "pending",
    },

    developer: String,
    relationshipManager: String,

    paymentProof: String,
    paymentProof2: String,
    passport: String,
    passport2: String,
    emiratesID: String,
    emiratesID2: String,
    visa: String,
    visa2: String,

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    agents: [
      {
        _id: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        commission: {
          type: "number",
          required: true,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model("Booking", bookingSchema);
