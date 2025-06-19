const mongoose = require("mongoose");

const RecruitmentSchema = new mongoose.Schema(
  {
    // 1. Basic Info
    name: { type: String, required: true },
    lastName: { type: String, required: true },
    email: { type: String, required: true, index: true }, // frequently searched
    mobile: { type: String, required: true, index: true },
    qualification: String,
    realEstateExperience: { type: String },
    askingSalary: Number,
    referredBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    designation: String,
    // 2. Interview Info
    interview: {
      scheduledBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      interviewDatetime: { type: Date, index: true },
      status: {
        type: String,
        enum: ["scheduled", "reScheduled", "selected", "rejected", "notComing"],
        default: "scheduled",
        index: true,
      },
      remarks: String,
    },

    // 3. CVs
    cv: {
      beforeInterview: String,
      afterInterview: String,
    },

    // 4. Offer Details
    offer: {
      salaryOffered: Number,
      offerAccepted: { type: Boolean, default: false },
      joiningDate: Date,
      reportingManager: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      offerlLetter: String,
      pnl: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      remarks: String,
    },

    progress: [
      {
        stage: {
          type: String,
          enum: [
            "scheduled",
            "reschedule",
            "selected",
            "rejected",
            "notComing",
            "postInterview",
          ],
          default: "scheduled",
          index: true,
        },
        updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        date: { type: Date, default: Date.now },
        remarks: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

const Recruitment = mongoose.model("Recruitment", RecruitmentSchema);

module.exports = Recruitment;
