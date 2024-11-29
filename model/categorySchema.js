const mongoose = require("mongoose");
const aggregatePaginate = require("mongoose-aggregate-paginate-v2");

const categorySchema = new mongoose.Schema(
  {
    addedBy: {
      empId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
      name: String,
      role: String,
    },
    // Category:
    //   {
    //     CategoryName: String,
    //     subCategory: [
    //       {
    //         subCategoryName: {
    //           type: String,
    //         },
    //       },
    //     ],
    //   },
    CategoryName: String,
    subCategory: [
      {
        subCategoryName: {
          type: String,
        },
      },
    ],
  },
  {
    timestamps: true,
  }
);

categorySchema.plugin(aggregatePaginate);

module.exports = mongoose.model("Category", categorySchema);
