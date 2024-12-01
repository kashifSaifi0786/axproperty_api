const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");
const Types = mongoose.Schema.Types;

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNo: {
      type: String,
      required: true, // Auto-generated
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
      required: true,
    },
    projectNo: {
      type: String,
      required: true,
    },
    unitNumber: {
      type: String,
      required: true,
    },
    developer: {
      _id: { type: Types.ObjectId, ref: "Developer" },
      name: { type: String },
    },
    clientName: {
      type: String,
      required: true,
    },
    saleDate: {
      type: Date,
      required: true,
    },
    unitPrice: {
      type: Number,
      required: true,
    },
    companyCommission: {
      type: Number,
      required: true,
    },
    vatPercent: {
      type: Number,
      default: 0,
    },
    vatAmount: {
      type: Number,
      required: true,
    },
    totalExcludedVat: {
      type: Number,
      required: true,
    },
    totalIncludedVat: {
      type: Number,
      required: true,
    },
    commissionRaisedDate: {
      type: Date,
      required: true,
    },
    commissionReceivedDate: {
      type: Date,
    },
    developerCompanyName: {
      type: String,
      required: true,
    },
    developerTrnNumber: {
      type: String,
      required: true,
    },
    developerAddress: {
      type: String,
      required: true,
    },
    invoiceStatus: {
      type: String,
      enum: ["Generated", "Sent", "Received"],
    },
    paymentMode: String,
    receivedBy: {
      _id: { type: Types.ObjectId, ref: "User" },
      name: { type: String },
    },

    receiptDate: {
      type: Date,
    },
    receipt: {
      type: [String],
    },
    cheque: {
      type: [String],
    },
  },
  {
    timestamps: true, // Adds createdAt and updatedAt fields
  }
);

invoiceSchema.plugin(aggregatePaginate);

module.exports = mongoose.model("Invoice", invoiceSchema);
