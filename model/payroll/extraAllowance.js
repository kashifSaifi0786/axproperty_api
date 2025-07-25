const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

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

extraAllowanceSchema.index({ group: 1 })
extraAllowanceSchema.plugin(aggregatePaginate)
const ExtraAllowance = mongoose.model("ExtraAllowance", extraAllowanceSchema);
module.exports = ExtraAllowance;
