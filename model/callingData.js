const mongoose = require("mongoose");
const { Schema } = mongoose;

const callingDataSchema = new Schema(
    {
        name: { type: String, required: true },
        clientName: { type: String, required: true },
        clientMobile: { type: String, required: true },
        clientEmail: { type: String, required: true },
        whatsapp: String,
        status: String,
        statusInfo: String,
        comments: String,
        type: { type: String, default: "calling_data" },
        callLogs: [
            {
                duration: String,
                callTime: { type: Date, default: Date.now }
            }
        ],
        self: {
            type: Boolean,
            default: false
        },
        team: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Team"
        },
        assign: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User"
        }
    },
    { timestamps: true }
);

module.exports = mongoose.model("callingData", callingDataSchema);
