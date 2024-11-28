const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const expenseSchema = new mongoose.Schema(
  {
    // expenseCategory: {
    //   type: String,
    //   required: true,
    // },
    // expenseSubCategory: {
    //   type: String,
    //   required: true,
    // },
    expenseCategory: {
      type: {
        id: { type: mongoose.Schema.Types.ObjectId, required: true }, // Reference ID
        name: { type: String, required: true }, // Name of the category
      },
      required: true,
    },
    expenseSubCategory: {
      type: {
        id: { type: mongoose.Schema.Types.ObjectId, required: true }, // Reference ID
        name: { type: String, required: true }, // Name of the subcategory
      },
      required: true,
    },
    expenseAmount: {
      type: Number,
      //   required: true,
    },
    vatPercent: {
      type: Number,
      default: 0,
    },
    vatAmount: {
      type: Number,
      default: 0,
    },
    amountExcludedVat: {
      type: Number,
      default: 0,
    },
    officeName: {
      type: String,
      required: true,
    },
    expenseDate: {
      type: Date,
      required: true,
    },
    responsiblePerson: {
      type: {
        _id: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        name: {
          type: String,
          required: true,
        },
      },
      required: true,
    },
    // referencing to the upper rank user.
    team: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    remarks: {
      type: String,
    },
    receipt: {
      type: [String],
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// Middleware to calculate VAT and amount excluded VAT before saving
expenseSchema.pre("save", function (next) {
  if (this.vatPercent && this.expenseAmount) {
    this.vatAmount = (this.vatPercent / 100) * this.expenseAmount;
    this.amountExcludedVat = this.expenseAmount - this.vatAmount;
  } else {
    this.vatAmount = 0;
    this.amountExcludedVat = this.expenseAmount;
  }
  next();
});

expenseSchema.plugin(aggregatePaginate);

module.exports = mongoose.model("Expense", expenseSchema);
