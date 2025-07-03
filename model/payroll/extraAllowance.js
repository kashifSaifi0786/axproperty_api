const mongoose = require("mongoose");

const extraAllowanceSchema = new mongoose.Schema({
  group: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "AllowanceGroup",
    required: true,
  },
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  departmentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Department",
    required: false,
  },
  teamId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Team",
    required: false,
  },
  date: {
    type: Date,
    required: true,
  },
  amount: { type: Number, required: true },
  remarks: { type: String },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
  }
}, { timestamps: true });

const ExtraAllowance = mongoose.model("ExtraAllowance", extraAllowanceSchema);
module.exports = ExtraAllowance;
