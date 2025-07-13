const { Schema, default: mongoose } = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const salarySchema = new Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    },
    department: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Department'
    },
    team: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Team'
    },
    status: {
        type: mongoose.Schema.Types.String,
        enum: ["Unpaid", "Pending", "Paid"],
        default: "Unpaid"
    },
    paymentMethod: {
        type: mongoose.Schema.Types.String,
        enum: ["WPS", "Cash", "Bank Transfer"],
        default: "WPS"
    },
    month: {
        type: mongoose.Schema.Types.Number,
    },
    year: {
        type: mongoose.Schema.Types.Number,
    },
    deduction: {
        fullDayleaves: {
            total: { type: Number, default: 0 },
            deductionAmount: { type: Number, default: 0 }
        },
        halfDayleaves: {
            total: { type: Number, default: 0 },
            deductionAmount: { type: Number, default: 0 }
        },
        missingAttendance: {
            total: { type: Number, default: 0 },
            deductionAmount: { type: Number, default: 0 }
        }
    },
    salary: {
        base: { type: Number, default: 0 },
        extraAllowances: [{
            type: mongoose.Schema.Types.ObjectId,
            ref: "ExtraAllowance"
        }]
    },
    total: {
        type: Number, 
        default: 0
    }
}, { timestamps: true })



salarySchema.plugin(aggregatePaginate)
const Salary = mongoose.model("Salary", salarySchema)
module.exports = Salary