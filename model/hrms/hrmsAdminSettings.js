const mongoose = require("mongoose");

const hrmsAdminSettingsSchema = new mongoose.Schema(
  {
    // approve attendance auto/manualy
    approveBasedAttendance: {
      type: Boolean,
      default: false, // false = auto approve
    },
  },
  { timestamps: true }
);

const HrmsAdminSettings = mongoose.model(
  "HrmsAdminSettings",
  hrmsAdminSettingsSchema
);
module.exports = HrmsAdminSettings;
