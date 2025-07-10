const { default: mongoose, Schema } = require("mongoose");
const jwt = require("jsonwebtoken");
const Joi = require("joi");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const customDaySchema = new Schema(
  {
    week: {
      type: String,
      enum: ["1st", "2nd", "3rd", "4th", "Last"],
      required: true,
    },
    day: {
      type: String,
      enum: [
        "Sunday",
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
      ],
      required: true,
    },
  },
  { _id: false }
);

const offDaysSchema = new Schema(
  {
    type: { type: String, enum: ["every", "custom"], required: true },
    days: [
      {
        type: String,
        enum: [
          "Sunday",
          "Monday",
          "Tuesday",
          "Wednesday",
          "Thursday",
          "Friday",
          "Saturday",
        ],
      },
    ],
    customDays: [customDaySchema],
  },
  { _id: false }
);

const shiftSchema = new Schema(
  {
    type: { type: String, enum: ["normal", "custom"], required: true },
    detail: { type: mongoose.Schema.Types.ObjectId, ref: "Shift" }, // used when type === "normal"
    startTime: { type: String }, // HH:mm
    endTime: { type: String }, // HH:mm
  },
  { _id: false }
);

const customHolidaySchema = new Schema(
  {
    holiday: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Holiday",
      required: true,
    },
    changedStartDate: { type: Date, required: true },
    changedEndDate: { type: Date, required: true },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String },
    lastName: String,
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    mobile: { type: String },
    role: { type: String, required: true },
    customId: { type: String, unique: true, required: true },
    devices: [String],
    empCode: String,
    deviceId: String,
    salary: String,
    dateOfJoining: Date,
    DOB: Date,
    exitDate: Date,
    notifications: [
      {
        message: { type: String },
        type: { type: String, required: true },
        dataId: { type: String },
        seen: { type: Boolean, default: false },
        time: { type: Date, default: Date.now },
      },
    ],
    hrmsNotifications: [
      {
        message: { type: String },
        title: String,
        type: { type: String, enum: ["user", "leave", "attendance"] },
        dataId: { type: String },
        seen: { type: Boolean, default: false },
        time: { type: Date, default: Date.now },
      },
    ],
    currentAddress: {
      currentAdd: String,
      currentCity: String,
      currentCountry: String,
      currentPostCode: String,
    },
    permAddress: {
      permAdd: String,
      permCity: String,
      permCountry: String,
      permPostCode: String,
    },
    bankDetails: {
      nameOnBank: String,
      bankName: String,
      sortCode: String,
      accountNumber: String,
    },
    emergency: {
      egcMobile: String,
      egcName: String,
      egcRelation: String,
    },
    passport: {
      passNumber: String,
      passDateOfIssue: Date,
      passExpiry: Date,
    },
    visa: {
      vType: String,
      vExpiry: Date,
    },
    countryIdNumber: String,
    addressProof: [String],
    permAddressProof: [String],
    bankStatements: [String],
    resume: [String],
    emiratesId: [String],
    pancard: [String],
    aadharCard: [String],
    sscDuc: [String],
    hscDuc: [String],
    degreeCertificate: [String],
    passportFile: [String],
    visaFile: [String],
    isApproved: { type: Boolean, default: false },
    isInvited: { type: Boolean, default: false },
    isPoolRestrict: { type: Boolean, default: false },
    status: {
      type: String,
      default: "new",
      enum: ["pending", "new", "rejected", "approved"],
    },
    isFilled: { type: Boolean, default: false },
    addedFrom: { type: String, enum: ["crms", "hrms"], default: "crms" },
    linkDate: Date,
    isEditable: [String],
    dailyClaim: { type: Number, default: 0 }, // Daily Lead claim limit, resets daily

    totalLeaves: { type: Number, default: 0 },
    usedLeaves: { type: Number, default: 0 },

    advanceLeaves: { type: Number, default: 0 }, // New field to track advance leaves
    usedAdvanceLeaves: { type: Number, default: 0 }, // New field to track advance leaves
    lastAccrualDate: {
      type: Date, // Tracks the last accrual date
    },
    lastResetDate: {
      type: Date, // Tracks the last reset date
    },
    lastLeaveCredit: {
      type: Date, // Tracks the date when advance leaves were last credited by an admin
    },
    // lastLeaveCredit: Date,
    activeStatus: {
      type: String,
      default: "onboard",
      enum: ["onboard", "resign", "terminated"],
    },

    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
    offDays: offDaysSchema,
    shift: shiftSchema,
    excludedHolidays: [
      { type: mongoose.Schema.Types.ObjectId, ref: "Holiday" },
    ],
    customHolidays: [customHolidaySchema],
  },
  { timestamps: true }
);

userSchema.methods.generateAuthToken = function (cb) {
  const token = jwt.sign(
    {
      _id: this._id,
      role: this.role,
      name: this.name,
    },
    process.env.JWT_SEC
  );

  return token;
};

function validateUser(user) {
  const schema = Joi.object({
    name: Joi.string().min(3).max(30).label("Name"),
    email: Joi.string().email({}).required().label("Email"),
    password: Joi.string().min(5).required().label("Password"),
    role: Joi.string().max(15).label("Role"),
    deviceId: Joi.string().label("Device ID"),
  });

  return schema.validate(user);
}

userSchema.plugin(aggregatePaginate);
module.exports = mongoose.model("User", userSchema);
module.exports.validate = validateUser;
