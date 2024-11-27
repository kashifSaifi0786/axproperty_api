const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNumber: {
      type: String,
      required: true,
    },
    booking: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Booking",
    },
    projectNo: {
      type: String,
      required: true,
    },
    unitNumber: {
      type: String,
    },
    developer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Developer",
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
      required: true,
    },
    paymentMode: {
      type: String,
      enum: ["Cash", "Card", "Bank Transfer", "Cheque"],
      required: true,
    },
    receivedBy: {
      type: String,
    },
    receiptNumber: {
      type: String,
    },
    receiptDate: {
      type: Date,
    },
  },
  {
    timestamps: true,
  }
);

invoiceSchema.plugin(aggregatePaginate);

module.exports = mongoose.model("Invoice", invoiceSchema);
