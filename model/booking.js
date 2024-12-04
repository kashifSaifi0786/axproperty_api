const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const bookingSchema = new mongoose.Schema(
  {
    meeting: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Meeting",
    },
    lead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Lead",
    },
    developer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Developer",
    },

    projectName: String,
    unit: Number,
    areaSQFT: Number,
    total: Number,
    propertyDetails: String,
    paymentPlan: String,
    paymentMode: String,
    clientName: {
      type: String,
      index: true,
    },
    clientMobile: {
      type: String,
      index: true,
    },
    clientEmail: {
      type: String,
      index: true,
    },
    type: {
      type: String,
      index: true,
    },
    whatsapp: String,
    token: {
      type: "boolean",
      default: false,
    },
    bookingAmount: Number,
    clientLoyalty: Number,
    clientLoyaltyPerc: Number,
    brokerReferral: Number,
    brokerReferralPerc: Number,
    commission: Number,
    commissionPerc: Number,
    date: Date,
    inputStatus: String,
    paymentStatus: String,
    remarks: String,
    passportNumber: String,
    dateOfBirth: Date,
    typeOfProperty: String,
    address: String,
    status: {
      type: "string",
      default: "pending",
    },

    relationshipManager: String,

    paymentProof: String,
    paymentProofArr: [String],
    otherDocs: [String],
    paymentProof2: String,
    passport: String,
    passport2: String,
    emiratesID: String,
    emiratesID2: String,
    visa: String,
    visa2: String,

    updateCase: [
      {
        remarks: String,
        file: String,
      },
    ],

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    createdByName: String,
    createdByRole: String,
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
        name: String,
        role: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

bookingSchema.plugin(aggregatePaginate);

module.exports = mongoose.model("Booking", bookingSchema);
