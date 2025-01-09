const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const Types = mongoose.Schema.Types;

const incentiveSchema = new mongoose.Schema(
  {
    userId: { type: Types.ObjectId, required: true },
    totalRevenue: { type: Number, default: 0 },
    totalIncentive: { type: Number, default: 0 },
    paidIncentive: { type: Number, default: 0 },
    status: { type: String, default: "unpaid" },
    month: Number,
    year: Number,
    pendingBookings: [
      {
        bookingId: { type: Types.ObjectId },
        revenue: Number,
      },
    ],
    bookings: [
      {
        bookingId: { type: Types.ObjectId },
        revenue: Number,
        // status: String,
        isCalculated: { type: Boolean, default: false },
      },
    ],
    distributions: [
      {
        userId: { type: Types.ObjectId },
        createdAt: { type: Date, default: Date.now },
        amount: Number,
      },
    ],
    isCalculated: { type: Boolean, default: false },
  },
  { timestamps: true }
);

incentiveSchema.plugin(aggregatePaginate);

module.exports = mongoose.model("Incentive", incentiveSchema);
