const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");


const teamIncentiveSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    teamId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
      required: true
    },
    role: {
      type: String,
      enum: ["team_lead", "assistant_manager", "manager", "sr_manager"],
      required: true
    },
    month: {
      type: Number,
      required: true,
      min: 0,
      max: 11
    },
    year: {
      type: Number,
      required: true
    },
    status: {
      type: String,
      enum: ["in_progress", "ready_to_go", "paid_out"],
      default: "in_progress"
    },
    distributions: [{
      userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      amount: Number,
      createdAt: { type: Date, default: Date.now }
    }],
    hierarchySnapshot: {  // Capture team structure at calculation time
      srManager: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      manager: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      assistantManager: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      teamLead: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      agents: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }]
    },
    incentiveAmount: Number,
    paidAmount: {
      type: Number,
      default: 0
    },
    slabAchieved: {
      from: Number,
      to: Number,
      incentive: Number,
      quat: Number,
      annual: Number,
      consecutiveMonths: Number,
    },
    bonusDetails: {
      base: Number,        // Base incentive amount
      quarterly: Number,   // Quarterly bonus amount
      annual: Number       // Annual bonus amount
    },
    bookingBreakdown: [
      {
        bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
        amount: Number,
      }
    ],
  },
  { timestamps: true }
);

teamIncentiveSchema.index({ userId: 1, teamId: 1, year: 1, month: 1 });
teamIncentiveSchema.plugin(aggregatePaginate)
module.exports = mongoose.model("TeamIncentive", teamIncentiveSchema);