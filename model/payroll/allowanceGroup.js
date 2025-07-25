const mongoose = require('mongoose');
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const allowanceGroupSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

allowanceGroupSchema.index({ name: 1 });
allowanceGroupSchema.plugin(aggregatePaginate)
module.exports = mongoose.model('AllowanceGroup', allowanceGroupSchema);
