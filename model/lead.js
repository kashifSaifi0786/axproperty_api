const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const leadSchema = new mongoose.Schema(
  {
    source: String,
    name: { type: "string", required: true },
    clientName: { type: "string", required: true },
    clientMobile: { type: "string", required: true },
    clientEmail: { type: "string", required: true },
    whatsapp: String,
    status: { type: "string", default: "new" },
    statusInfo: { type: "string" },
    comments: { type: "string" },
    additionalQuestions: String,
    notes: [
      {
        note: String,
        createdAt: { type: "date", default: Date.now },
        createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        createdByName: String,
      },
    ],
    type: String,
    leadgenId: String,
    formId: String,
    pageId: String,
    isMetaConversionsAPICalled: {
      type: mongoose.Schema.Types.Boolean,
      required: false,
      default: false,
    },
    projectId: mongoose.Schema.Types.ObjectId,
    callLogs: [
      {
        duration: String,
        callTime: { type: "date", default: Date.now },
      },
    ],
    self: { type: "boolean", default: false },
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Team",
    },
    assign: {
      type: mongoose.Types.ObjectId,
      ref: "User",
    },
    assignedAt: Date,
    isSocial: { type: Boolean, default: false },
    statusChangedAt: Date,
    assignedUsers: [
      {
        userId: {
          type: mongoose.Types.ObjectId,
          ref: "User",
        },
        //additional message like, Assigned by meta
        assignBy: {
          type: mongoose.Types.ObjectId,
          ref: "User",
        },
        additional: String,
        assignedAt: { type: "date", default: Date.now },
      },
    ],
    statusHistory: [
      {
        userId: mongoose.Schema.Types.ObjectId,
        from: String,
        to: String,
        commentFrom: String,
        commentTo: String,
        additional: String,
        createdAt: { type: Date, default: Date.now },
      },
    ],
    claimCount: { type: Number, default: 0 },
    claimedAt: Date,
    isPooled: {
      type: mongoose.Schema.Types.Boolean,
      required: false,
    },
  },
  { timestamps: true }
);

leadSchema.pre("save", function (next) {
  this.isPooled = false;

  next();
});

leadSchema.index({ updatedAt: -1 });
leadSchema.plugin(aggregatePaginate);

module.exports = mongoose.model("Lead", leadSchema);
