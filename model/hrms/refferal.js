const mongoose = require("mongoose");

const RefferalSchema = new mongoose.Schema(
  {
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
    clientName: { type: String, required: true },
    mobile: { type: String, required: true, index: true },
    email: { type: String, required: true, index: true },
    passportNumber: { type: String, required: false },
    eidNumber: { type: String, required: false },
    nationality: { type: String, required: false },
    address: { type: String, required: false },
    projectNumber: { type: String, required: false },
    unitName: { type: String, required: false },
    developerName: { type: String, required: false },
    type: {
      type: String,
      required: true,
      enum: ["clientLoyality", "bookingRefferal"],
    },
    referralAmount: { type: Number, required: false },
    status: {
      type: String,
      required: false,
      enum: ["Paid", "unPaid"],
      default: "unPaid",
    },
    passportDocument: { type: String, required: false },
    visaDocument: { type: String, required: false },
    eidDocument: { type: String, required: false },
  },
  {
    timestamps: true,
  }
);
const Refferal = mongoose.model("Refferal", RefferalSchema);

module.exports = Refferal;
