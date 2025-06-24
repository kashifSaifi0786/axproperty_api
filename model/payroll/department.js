const { Schema, default: mongoose } = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");


const customDaySchema = new Schema({
  week: { type: String, enum: ["1st", "2nd", "3rd", "4th", "Last"], required: true },
  day: { type: String, enum: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], required: true },
}, { _id: false });

const offDaysSchema = new Schema({
  type: { type: String, enum: ["every", "custom"], required: true },
  days: [{ type: String, enum: ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] }],
  customDays: [customDaySchema]
}, { _id: false });

const shiftSchema = new Schema({
  type: { type: String, enum: ["normal", "custom"], required: true },
  detail: { type: mongoose.Schema.Types.ObjectId, ref: "Shift" }, // used when type === "normal"
  startTime: { type: String }, // HH:mm
  endTime: { type: String }    // HH:mm
}, { _id: false });

const customHolidaySchema = new Schema({
  holiday: { type: mongoose.Schema.Types.ObjectId, ref: "Holiday", required: true },
  changedStartDate: { type: Date, required: true },
  changedEndDate: { type: Date, required: true }
}, { _id: false });



const departmentSchema = new Schema({
  name: {
    type: String,
    required: true
  },
  departmentHead: {         // only one of Super admin, subAdmin, manager user
    type: mongoose.Schema.Types.ObjectId, 
    ref: "User"
  },
  offDays: offDaysSchema,
  shift: shiftSchema,
  excludedHolidays: [{ type: mongoose.Schema.Types.ObjectId, ref: "Holiday" }],
  customHolidays: [customHolidaySchema],
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" }
}, { timestamps: true});

departmentSchema.plugin(aggregatePaginate)
module.exports = mongoose.model("Department", departmentSchema);
