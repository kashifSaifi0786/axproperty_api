const Category = require("../model/categorySchema");

const Expense = require("../models/Expense");
const fs = require("fs");
const path = require("path");

exports.addExpense = async (req, res) => {
  const { data } = req.body;
  const parsedData = JSON.parse(data || "{}");
  const addingUser = req.user;

  console.log("Adding user:", addingUser);

  const {
    expenseCategory,
    expenseSubCategory,
    expenseAmount,
    vatPercent,
    officeName,
    expenseDate,
    responsiblePerson,
    team,
    remarks,
  } = parsedData;

  const { receipt } = req.files || {};

  try {
    // Create a new expense object
    const expense = new Expense({
      expenseCategory,
      expenseSubCategory,
      expenseAmount,
      vatPercent,
      officeName,
      expenseDate,
      responsiblePerson,
      team,
      remarks,
      createdBy: addingUser._id,
    });

    // Save receipt files locally
    if (receipt && receipt.length > 0) {
      const receiptUrls = receipt.map((file) => {
        const uploadDir = path.join(__dirname, "../uploads/expenses");
        if (!fs.existsSync(uploadDir)) {
          fs.mkdirSync(uploadDir, { recursive: true });
        }
        const filePath = path.join(
          uploadDir,
          `${Date.now()}_${file.originalname}`
        );
        fs.writeFileSync(filePath, file.buffer);
        return `/uploads/expenses/${path.basename(filePath)}`;
      });
      expense.receipt = receiptUrls;
    }

    console.log("Expense to save:", expense);

    // Save the expense to the database
    await expense.save();

    res.status(200).json({
      message: "Expense added successfully",
      expense,
    });
  } catch (err) {
    console.error("Error adding expense:", err.message);
    res.status(500).json({ message: "Internal server error" });
  }
};

exports.addCategory = async (req, res) => {
  const { categoryName, subCategories } = req.body;
  const { _id: empId, name, role } = req.user;

  try {
    const newCategory = {
      CategoryName: categoryName,
      subCategory:
        subCategories?.map((sub) => ({
          subCategoryName: sub.subCategoryName,
        })) || [],
      addedBy: { empId, name, role },
    };

    const categoryDocument = await Category.findOneAndUpdate(
      {},
      { $push: { Category: newCategory } },
      { new: true, upsert: true }
    );

    res.status(201).json({
      success: true,
      message: "Category added successfully",
      data: newCategory,
    });
  } catch (error) {
    console.error("Error adding category:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.getAllCategories = async (req, res) => {
  const { page = 1, limit = 10 } = req.query;

  try {
    const aggregateQuery = Category.aggregate([{ $unwind: "$Category" }]);
    const options = { page: parseInt(page), limit: parseInt(limit) };

    const categories = await Category.aggregatePaginate(
      aggregateQuery,
      options
    );

    res.status(200).json({
      success: true,
      message: "Categories retrieved successfully",
      data: categories.docs,
      pagination: {
        totalDocs: categories.totalDocs,
        totalPages: categories.totalPages,
        page: categories.page,
        limit: categories.limit,
      },
    });
  } catch (error) {
    console.error("Error fetching categories:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
exports.getCategoryById = async (req, res) => {
  const { id } = req.params;

  try {
    const category = await Category.findOne(
      { "Category._id": id },
      { "Category.$": 1 }
    );

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Category retrieved successfully",
      data: category.Category[0],
    });
  } catch (error) {
    console.error("Error fetching category:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
exports.updateCategoryById = async (req, res) => {
  const { id } = req.params;
  const { categoryName, subCategories } = req.body;

  try {
    const updatedCategory = await Category.findOneAndUpdate(
      { "Category._id": id },
      {
        $set: {
          "Category.$.CategoryName": categoryName,
          "Category.$.subCategory": subCategories.map((sub) => ({
            subCategoryName: sub.subCategoryName,
          })),
        },
      },
      { new: true }
    );

    if (!updatedCategory) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Category updated successfully",
      data: updatedCategory,
    });
  } catch (error) {
    console.error("Error updating category:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
exports.deleteCategoryById = async (req, res) => {
  const { id } = req.params;

  try {
    const categoryDocument = await Category.findOneAndUpdate(
      { "Category._id": id },
      { $pull: { Category: { _id: id } } },
      { new: true }
    );

    if (!categoryDocument) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Category deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting category:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
