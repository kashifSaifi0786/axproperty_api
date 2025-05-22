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
      // default: "office",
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
    deviceIP: String,
    deviceToken: String,
    resolveRemarks: String,
    isApproved: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ["absent", "present", "halfDay", "leave"],
      default: "absent",
    },
    type: {
      type: String,
      enum: ["meeting", "developer"],
    },
    issue: {
      type: Boolean,
      default: false,
    },
    resolve: {
      type: Boolean,
      default: false,
    },
    issueDetails: {
      oldStatus: String,
      changedBy: mongoose.Schema.Types.ObjectId,
      name: String,
      role: String,
    },
    //locations
    punchInMeetingLocation: String,
    punchInSelf: {
      type: Boolean,
    },
    punchOutSelf: {
      type: Boolean,
    },
    punchOutMeetingLocation: String,
    punchInMeetingTime: Date,
    punchOutMeetingTime: Date,
    meetingLocation: {
      lat: { type: "string", default: null },
      lng: { type: "string", default: null },
    },
    meetingTime: Date,
    userLocation: {
      lat: { type: "string", default: null },
      lng: { type: "string", default: null },
    },
  },
  {
    timestamps: true,
  }
);

const Leave = mongoose.model("Attendance", attendanceSchema);

module.exports = Leave;
