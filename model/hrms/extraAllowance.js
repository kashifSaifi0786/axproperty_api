const mongoose = require("mongoose");
const extraAllowanceSchema = new mongoose.Schema({
  group: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Group",
    required: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  date: {
    type: Date,
  },
  amount: { type: Number },
  remarks: { type: String },
  // title: { type: String },
});
const ExtraAllowance = mongoose.model("ExtraAllowance", extraAllowanceSchema);

module.exports = ExtraAllowance;
