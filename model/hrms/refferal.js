const mongoose = require("mongoose");

const RefferalSchema = new mongoose.Schema(
  {
    booking_id: { type: mongoose.Schema.Types.ObjectId, ref: "Booking" },
    clinetName: { type: String, required: true },
    mobile: { type: String, required: true, index: true },
    email: { type: String, required: true, index: true },
    Passport_number: { type: String, required: false },
    Eid: { type: String, required: false },
    Nationality: { type: String, required: false },
    Address: { type: String, required: false },
    ProjectNumber: { type: String, required: false },
    UnitName: { type: String, required: false },
    DeveloperName: { type: String, required: false },
    type: {
      type: String,
      required: true,
      enum: ["clientLoyality", "bookingRefferal"],
    },
    RefferalAmount: { type: Number, required: false },
    Status: {
      type: String,
      required: false,
      enum: ["Paid", "unPaid"],
      default: "unPaid",
    },
    Passport: { type: String, required: false },
    visa: { type: String, required: false },
    Eid_dcoument: { type: String, required: false },
  },
  {
    timestamps: true,
  }
);
const Refferal = mongoose.model("Refferal", RefferalSchema);

module.exports = Refferal;
