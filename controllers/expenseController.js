const Category = require("../model/categorySchema");
const cloudinary = require("cloudinary").v2;

// Configure Cloudinary with your credentials
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME, // Replace with your cloud name
  api_key: process.env.CLOUDINARY_API_KEY, // Replace with your API key
  api_secret: process.env.CLOUDINARY_API_SECRET, // Replace with your API secret
});

const Expense = require("../model/expenseSchema");
const fs = require("fs");
const path = require("path");

const addExpense = async (req, res) => {
  try {
    const payload = JSON.parse(req.body.data);
    const {
      expenseCategory,
      expenseSubCategory,
      expenseAmount,
      vatPercent = 0, // Default VAT percent if not provided
      officeName,
      expenseDate,
      responsiblePerson,
      team,
      remarks,
    } = payload;
    console.log("Request body:", req.body);

    console.log("Raw expenseAmount:", expenseAmount);
    console.log("Raw vatPercent:", vatPercent);

    // Ensure expenseAmount is a valid number
    const parsedExpenseAmount = parseFloat(expenseAmount);
    console.log("Parsed expenseAmount:", parsedExpenseAmount);
    if (isNaN(parsedExpenseAmount) || parsedExpenseAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid expense amount",
      });
    }

    // Ensure vatPercent is a valid number
    const parsedVatPercent = parseFloat(vatPercent);
    if (isNaN(parsedVatPercent) || parsedVatPercent < 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid VAT percent",
      });
    }

    // Ensure expenseDate is a valid date
    const parsedExpenseDate = new Date(expenseDate);
    if (isNaN(parsedExpenseDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid expense date",
      });
    }

    // VAT Calculations
    const vatAmount = (parsedExpenseAmount * parsedVatPercent) / 100;
    const amountExcludedVat = parsedExpenseAmount - vatAmount;

    console.log("VAT Amount:", vatAmount);
    console.log("Amount Excluded VAT:", amountExcludedVat);

    // Upload receipt if available
    let uploadedReceipts = [];
    if (req.files && req.files.receipts) {
      const files = Array.isArray(req.files.receipts)
        ? req.files.receipts
        : [req.files.receipts];

      for (const file of files) {
        const uploadResponse = await cloudinary.uploader.upload(file.path, {
          folder: "expenses",
        });
        uploadedReceipts.push(uploadResponse.secure_url);
      }
    }

    // Create new expense
    const newExpense = new Expense({
      expenseCategory,
      expenseSubCategory,
      expenseAmount: parsedExpenseAmount,
      vatPercent: parsedVatPercent,
      vatAmount,
      amountExcludedVat,
      officeName,
      expenseDate: parsedExpenseDate,
      responsiblePerson,
      team,
      remarks,
      receipt: uploadedReceipts,
      createdBy: req.user._id, // Assuming authentication middleware sets req.user
    });

    // Save to database
    const savedExpense = await newExpense.save();

    res.status(201).json({
      success: true,
      message: "Expense added successfully",
      data: savedExpense,
    });
  } catch (error) {
    console.error("Error adding expense:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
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
  const { _id: empId, name, role } = req.user;

  console.log("req.body:", req.body);

  if (!categoryName) {
    return res.status(400).json({
      success: false,
      message: "Category name is required",
    });
  }

  try {
    // Create a new document for each category
    const newCategory = new Category({
      Category: [
        {
          CategoryName: categoryName,
          subCategory: subCategories.map((sub) => ({
            subCategoryName: sub.subCategoryName,
          })),
        },
      ],
      addedBy: { empId, name, role },
    });

    // Save the new document
    const savedCategory = await newCategory.save();

    res.status(201).json({
      success: true,
      message: "Category added successfully",
      data: savedCategory,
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
  const { page = 1, limit = 10 } = req.query; // Get pagination parameters from query string

  try {
    const options = {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    };

    // MongoDB aggregate query for fetching paginated data
    const aggregateQuery = Category.aggregate([
      { $unwind: "$Category" }, // Unwind the Category array
      { $sort: { "Category.updatedAt": -1 } }, // Sort by updatedAt in descending order
    ]);

    // Use aggregatePaginate to paginate the query
    const categories = await Category.aggregatePaginate(
      aggregateQuery,
      options
    );

    // Return the paginated response
    res.status(200).json({
      success: true,
      message: "Categories retrieved successfully",
      data: categories.docs, // Paginated categories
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
  const { ids } = req.body; // `ids` should be an array of subcategory IDs to delete
  console.log("req.body", req.body);

  if (!Array.isArray(ids) || ids.length === 0) {
    return res.status(400).json({
      success: false,
      message: "Please provide an array of subcategory IDs to delete",
    });
  }

  try {
    const categoryDocument = await Category.updateMany(
      { "Category._id": { $in: ids } }, // Match subcategories with `_id` in `ids`
      { $pull: { "Category.$[].subCategory": { _id: { $in: ids } } } }, // Use `$[]` to update all matching array elements
      { new: true } // Ensure the updated document is returned
    );
    console.log("category Documents", categoryDocument);

    if (!categoryDocument.modifiedCount) {
      return res.status(404).json({
        success: false,
        message: "No matching subcategories found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Subcategories deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting subcategories:", error.message);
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
