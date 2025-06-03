const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const Types = mongoose.Schema.Types;

const projectSchema = new mongoose.Schema(
  {
    projectName: { type: Types.String, required: true },
    status: { type: Types.String },
    srManager: { type: Types.ObjectId },
    leads: [{ type: Types.ObjectId, ref: "Lead" }],
    members: [{ type: Types.ObjectId, ref: "User" }],
    formId: { type: Types.String },
    pageName: { type: Types.String },
    source: { type: Types.String },
    isRoadShow: { type: Boolean, default: false },
    lastAssignedIndex: { type: Number, default: 0 },
  },
  { timestamps: true }
);

projectSchema.plugin(aggregatePaginate);

module.exports = mongoose.model("Project", projectSchema);
