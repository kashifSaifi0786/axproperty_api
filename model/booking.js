const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");
const {
  calculateBookingPercentage,
  calculateBookingValues,
} = require("../utils/commonMethod");
const {
  confirmBusinessArr,
  interestBusinessArr,
  cancelbusinessArr,
  eoiCanceledArr,
} = require("../utils/menuItems");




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
    unit: String,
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
    netCommission: Number,
    // Booking date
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
    bookingForm: String,
    ownership: String,

    ownerShipDetails: [
      {
        clientName: String,
        clientMobile: String,
        clientEmail: String,
        passport: String,
        passport2: String,
        emiratesID: String,
        emiratesID2: String,
        visa: String,
        visa2: String,
        passportNumber: String,
        dateOfBirth: Date,
        address: String,
        primary: Boolean,
      },
    ],

    updateCase: [
      {
        remarks: String,
        file: String,
      },
    ],

    businessStatus: String,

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
          type: Number,
          required: true,
        },
        commissionPerc: {
          type: Number,
          required: true,
        },
        name: String,
        role: String,
      },
    ],
    teamSnapshot: new mongoose.Schema(
      {
        teamId: { type: mongoose.Schema.Types.ObjectId, ref: "Team" },
        srManager: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        manager: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        assistantManager: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        teamLead: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
        },
        agents: [
          {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
          },
        ],
      },
      { timestamps: false, _id: false }
    )
  },
  {
    timestamps: true,
  }
);

bookingSchema.pre("save", function (next) {
  const inputStatus = this.inputStatus;

  if (confirmBusinessArr.includes(inputStatus)) {
    this.businessStatus = "confirm_business";
  } else if (interestBusinessArr.includes(inputStatus)) {
    this.businessStatus = "eoi";
  } else if (cancelbusinessArr.includes(inputStatus)) {
    this.businessStatus = "canceled";
  } else if (eoiCanceledArr.includes(inputStatus)) {
    this.businessStatus = "eoi_canceled";
  }
  next();
});

bookingSchema.pre("save", function (next) {
  console.log("pre", this);
  const {
    total,
    clientLoyalty,
    // clientLoyaltyPerc,
    brokerReferral,
    // brokerReferralPerc,
    commission,
    // commissionPerc,
    // netCommission,
    agents = [],
  } = this;

  let clientLoyaltyPerc = calculateBookingPercentage(clientLoyalty, total);
  let brokerReferralPerc = calculateBookingPercentage(brokerReferral, total);
  let commissionPerc = calculateBookingPercentage(commission, total);
  let netCommission = commission - clientLoyalty - brokerReferral;

  this.clientLoyaltyPerc = clientLoyaltyPerc;
  this.brokerReferralPerc = brokerReferralPerc;
  this.commissionPerc = commissionPerc;
  this.netCommission = netCommission;

  console.log("agent", agents);

  this.agents = agents.map((agent) => {
    agent.commissionPerc = calculateBookingPercentage(
      agent.commission,
      netCommission
    );
    return agent;
  });

  console.log("after change", this);
  next();
});

bookingSchema.plugin(aggregatePaginate);
bookingSchema.index({ 'teamSnapshot.teamId': 1, date: 1, paymentStatus: 1 });
module.exports = mongoose.model("Booking", bookingSchema);
