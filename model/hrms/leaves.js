const mongoose = require("mongoose");

// const leaveSchema = new mongoose.Schema(
//   {
//     user: {
//       type: mongoose.Schema.Types.ObjectId,
//       ref: "User",
//       required: true,
//     },
//     name: String,
//     lastName: String,
//     role: String,
//     email: String,
//     mobile: String,
//     startDate: {
//       type: Date,
//       required: true,
//     },
//     endDate: {
//       type: Date,
//       required: true,
//     },
//     days: Number,
//     reason: {
//       type: String,
//     },
//     remarks: {
//       type: String,
//     },
//     attachments: [String],
//     status: {
//       type: String,
//       enum: ["pending", "approved", "forwarded", "rejected", "cancel"],
//       default: "pending",
//     },
//     payType: {
//       type: String,
//       enum: ["paid", "unpaid"],
//       default: "paid",
//     },
//     respondentDetails: [
//       {
//         user: {
//           type: mongoose.Schema.Types.ObjectId,
//           ref: "User",
//           required: true,
//         },
//         name: String,
//         role: String,
//         remarks: String,
//       },
//     ],
//   },
//   {
//     timestamps: true,
//   }
// );

const leaveSchema = new mongoose.Schema(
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
    startDate: {
      type: Date,
      required: true,
    },
    endDate: {
      type: Date,
      required: true,
    },
    days: Number,
    leaveType: {
      type: String,
      enum: ["fullDay", "halfDay"],
      default: "full-day",
    },
    reason: {
      type: String,
    },
    remarks: {
      type: String,
    },
    attachments: [String],
    approveType: {
      type: mongoose.Schema.Types.String,
      enum: ["totalLeaves", "advanceLeaves"],
    },
    status: {
      type: String,
      enum: ["pending", "approved", "forwarded", "rejected", "cancel"],
      default: "pending",
    },
    payType: {
      type: String,
      enum: ["paid", "unpaid"],
      default: "paid",
    },
    respondentDetails: [
      {
        user: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        name: String,
        role: String,
        remarks: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

const Leave = mongoose.model("Leave", leaveSchema);

module.exports = Leave;
