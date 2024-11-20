const Category = require("../model/categorySchema");

const Expense = require("../model/expenseSchema");
const fs = require("fs");
const path = require("path");

const addExpense = async (req, res) => {
  const data = req.body;
  console.log("data", data);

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
  } = data;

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

    if (receipt && receipt.length > 0) {
      const receiptUrls = await Promise.all(
        receipt.map(async (file) => {
          const result = await cloudinary.uploader
            .upload_stream(
              {
                resource_type: "image",
                folder: "expenses",
              },
              async (error, result) => {
                if (error)
                  throw new Error("Cloudinary upload failed: " + error.message);
                return result.secure_url;
              }
            )
            .end(file.buffer);
          return result.secure_url;
        })
      );
      expense.receipt = receiptUrls;
    }

    console.log("Expense to save:", expense);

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

const getExpenses = async (req, res) => {
  const { page = 1, limit = 10 } = req.query;

  try {
    const pageNumber = parseInt(page, 10);
    const limitNumber = parseInt(limit, 10);

    const totalExpenses = await Expense.countDocuments();

    const totalPages = Math.ceil(totalExpenses / limitNumber);
    const skip = (pageNumber - 1) * limitNumber;

    const expenses = await Expense.find()
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNumber)
      .lean();

    res.status(200).json({
      success: true,
      currentPage: pageNumber,
      totalPages,
      totalExpenses,
      pageSize: limitNumber,
      expenses,
    });
  } catch (error) {
    console.error("Error retrieving expenses:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
const getExpenseById = async (req, res) => {
  const { id } = req.params;

  try {
    // Query the database for the expense with the given ID
    const expense = await Expense.findById(id);

    if (!expense) {
      return res.status(404).json({
        success: false,
        message: "Expense not found",
      });
    }

    // Respond with the retrieved expense
    res.status(200).json({
      success: true,
      message: "Expense retrieved successfully",
      data: expense,
    });
  } catch (error) {
    console.error("Error fetching expense:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

const updateExpenseById = async (req, res) => {
  const { id } = req.params;
  const updateData = req.body;

  try {
    const updatedExpense = await Expense.findByIdAndUpdate(id, updateData, {
      new: true,
      runValidators: true,
    });

    if (!updatedExpense) {
      return res.status(404).json({
        success: false,
        message: "Expense not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Expense updated successfully",
      data: updatedExpense,
    });
  } catch (error) {
    console.error("Error updating expense:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};
const deleteExpenseById = async (req, res) => {
  const { id } = req.params;

  try {
    const deletedExpense = await Expense.findByIdAndDelete(id);

    if (!deletedExpense) {
      return res.status(404).json({
        success: false,
        message: "Expense not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Expense deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting expense:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

const addCategory = async (req, res) => {
  const { categoryName, subCategories = [] } = req.body;
  console.log("category", categoryName);
  const { _id: empId, name, role } = req.user;

  if (!categoryName) {
    return res.status(400).json({
      success: false,
      message: "Category name is required",
    });
  }

  try {
    const newCategory = {
      CategoryName: categoryName,
      subCategory: subCategories.map((sub) => ({
        subCategoryName: sub.subCategoryName,
      })),
      addedBy: { empId, name, role },
    };

    const categoryDocument = await Category.findOneAndUpdate(
      {},
      { $push: { Category: newCategory } },
      { new: true, upsert: true }
    ).lean();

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

const getAllCategories = async (req, res) => {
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
const getCategoryById = async (req, res) => {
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
const updateCategoryById = async (req, res) => {
  const { id } = req.params;
  console.log("update category", id);
  // const { categoryName, subCategories } = req.body;
  const { categoryName, subCategories = [] } = req.body;

  console.log("update category", req.body);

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
    console.log("update Category", updatedCategory);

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
const deleteCategoryById = async (req, res) => {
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
module.exports = {
  addCategory,
  getAllCategories,
  getCategoryById,
  updateCategoryById,
  deleteCategoryById,
  addExpense,
  getExpenses,
  getExpenseById,
  updateExpenseById,
  deleteExpenseById,
};
