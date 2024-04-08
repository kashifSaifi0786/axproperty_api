const mongoose = require("mongoose");

const attendanceSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    name: String,
    lastName: String,
    role: String,
    email: String,
    mobile: String,
    punchedIn: {
      type: Date,
    },
    punchedInType: {
      type: String,
      enum: ["office", "remote", "leave"],
      default: "office",
    },
    punchedOut: {
      type: Date,
    },
    punchedOutType: {
      type: String,
      enum: ["office", "remote", "leave"],
    //   default: "office",
    },
    remarks: {
      type: String,
    },
    meetingLocation: {
      lat: { type: "string", default: null },
      lng: { type: "string", default: null },
    },
    meetingTime: Date,
    status: {
      type: String,
      enum: ["absent", "present", "halfDay", 'leave'],
      default: "absent",
    },
    issue: {
        type: Boolean,
        default: false
    }
  },
  {
    timestamps: true,
  }
);

const Leave = mongoose.model("Attendance", attendanceSchema);

module.exports = Leave;
