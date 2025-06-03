const Category = require("../model/categorySchema");
const cloudinary = require("cloudinary").v2;
const dataUri = require("../utils/dataUri");
const User = require("../model/user");
const Team = require("../model/team");

// Configure Cloudinary with your credentials
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME, // Replace with your cloud name
  api_key: process.env.CLOUDINARY_API_KEY, // Replace with your API key
  api_secret: process.env.CLOUDINARY_API_SECRET, // Replace with your API secret
});

const Expense = require("../model/expenseSchema");
const fs = require("fs");
const path = require("path");
const uploadImage = require("../utils/uploadImage");

const addExpense = async (req, res) => {
  try {
    const payload = JSON.parse(req.body.data);
    const {
      expenseCategory,
      expenseSubCategory,
      expenseAmount,
      vatPercent = 0,
      officeName,
      expenseDate,
      responsiblePerson,
      team,
      remarks,
    } = payload;
    console.log("Request body:", req.body);
    console.log("Request file11:", req.files.receipt);
    // const category = await Category.findById(expenseCategory);
    const categoryId = expenseCategory;
    console.log("categoryId", categoryId);
    const expenseSubCategoryId = expenseSubCategory;
    console.log("expenseSubCategoryId", expenseSubCategoryId);

    // Fetch category and subCategory from the database based on provided IDs
    const category = await Category.findOne({
      _id: categoryId, // Searching for category by ID in the nested array
    });
    console.log("category", category);
    // Ensure category is found
    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Expense category not found",
      });
    }

    // Find the subCategory in the category's subCategory array by the given ID
    const subCategory = await Category.findOne(
      { "subCategory._id": expenseSubCategoryId },
      { "subCategory.$": 1 } // This will return only the matched subCategory
    );
    console.log("subcategory", subCategory);

    if (
      !subCategory ||
      !subCategory.subCategory ||
      subCategory.subCategory.length === 0
    ) {
      return res.status(404).json({
        success: false,
        message: "Subcategory not found",
      });
    }

    console.log("Found Subcategory:", subCategory.subCategory[0]);
    const matchedSubCategory = subCategory.subCategory[0];

    if (!subCategory) {
      return res.status(404).json({
        success: false,
        message: "Expense sub-category not found",
      });
    }

    console.log("category", category);
    console.log("subCategory", subCategory);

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
    console.log("parse", payload);
    const responsibleUser = await User.findById(responsiblePerson);
    if (!responsibleUser) {
      return res.status(404).json({
        success: false,
        message: "Responsible user not found",
      });
    }
    console.log("responsible user", responsibleUser.name);
    const teamData = await User.findById(team);
    if (!teamData) {
      return res.status(404).json({
        success: false,
        message: "teamData user not found",
      });
    }
    console.log("teamData", teamData);

    // VAT Calculations
    const vatAmount = (parsedExpenseAmount * parsedVatPercent) / 100;
    const amountExcludedVat = parsedExpenseAmount - vatAmount;

    let uploadedReceipts = [];
    if (req.files && req.files.receipt) {
      const files = Array.isArray(req.files.receipt)
        ? req.files.receipt
        : [req.files.receipt];

      const uploadPromises = files.map((file) => {
        if (!file.originalname) {
          throw new Error("File object is missing 'originalname' field");
        }

        return uploadImage(file, { folder: "expenses" });
      });

      uploadedReceipts = await Promise.all(uploadPromises);
    }

    const newExpense = new Expense({
      expenseCategory: {
        _id: category._id,
        name: category.CategoryName,
      },
      expenseSubCategory: {
        _id: subCategory._id,
        name: matchedSubCategory.subCategoryName,
      },
      expenseAmount: parsedExpenseAmount,
      vatPercent: parsedVatPercent,
      vatAmount,
      amountExcludedVat,
      officeName,
      expenseDate: parsedExpenseDate,
      responsiblePerson: {
        _id: responsibleUser._id, // Save the ObjectId
        name: responsibleUser.name, // Save the name
      },
      team: {
        _id: teamData._id,
        name: teamData.name,
      },
      remarks,
      receipt: uploadedReceipts,
      createdBy: req.user._id,
    });
    console.log("new Expense", newExpense);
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
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const sortBy = req.query.sortBy || "createdAt";
  const sortOrder = parseInt(req.query.sortOrder) || -1;
  const search = req.query.search || "";

  const pipeline = [];

  try {
    // Apply search if provided
    if (search) {
      const regex = { $regex: search, $options: "i" };
      pipeline.push({
        $match: {
          $or: [
            { expenseCategory: regex },
            { expenseSubCategory: regex },
            { officeName: regex },
            { remarks: regex },
          ],
        },
      });
    }

    // Sort the data
    pipeline.push({
      $sort: { [sortBy]: sortOrder },
    });

    // Select only necessary fields (optional)
    pipeline.push({
      $project: {
        expenseCategory: 1,
        expenseSubCategory: 1,
        expenseAmount: 1,
        vatPercent: 1,
        vatAmount: 1,
        amountExcludedVat: 1,
        officeName: 1,
        expenseDate: 1,
        responsiblePerson: 1,
        team: 1,
        remarks: 1,
        receipt: 1,
        createdBy: 1,
        createdAt: 1,
        updatedAt: 1,
      },
    });

    // Apply pagination
    const aggregate = Expense.aggregate(pipeline);

    const paginatedData = await Expense.aggregatePaginate(aggregate, {
      page,
      limit,
      customLabels: {
        docs: "items",
        totalDocs: "totalItem",
        totalPages: "totalPages",
        page: "currentPage",
        limit: "limit",
        hasNextPage: "hasNext",
        hasPrevPage: "hasPrev",
        nextPage: "next",
        prevPage: "prev",
      },
    });

    // Add pageCounter (manual calculation for the current page starting index)
    const pageCounter =
      (paginatedData.currentPage - 1) * paginatedData.limit + 1;

    res.status(200).json({
      success: true,
      data: paginatedData.items, // List of expenses
      pagination: {
        totalItem: paginatedData.totalItem,
        limit: paginatedData.limit,
        currentPage: paginatedData.currentPage,
        totalPages: paginatedData.totalPages,
        pageCounter: pageCounter,
        hasPrev: paginatedData.hasPrev,
        hasNext: paginatedData.hasNext,
        prev: paginatedData.prev,
        next: paginatedData.next,
      },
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
    console.log("expense ", expense);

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

  console.log("Request params:", req.params);

  try {
    // Validate presence of `req.body.data`
    if (!req.body.data) {
      return res.status(400).json({
        success: false,
        message: "Request body data is missing",
      });
    }

    let payload;
    try {
      payload = JSON.parse(req.body.data);
      console.log("Parsed payload:", payload);
    } catch (error) {
      return res.status(400).json({
        success: false,
        message: "Invalid JSON format in request body data",
        error: error.message,
      });
    }

    const {
      expenseCategory,
      expenseSubCategory,
      expenseAmount,
      vatPercent = 0,
      officeName,
      expenseDate,
      responsiblePerson,
      team,
      remarks,
    } = payload;
    // Validate team field
    let teamData;
    if (team) {
      const teamInfo = await User.findById(team); // Assuming team is an ID
      if (!teamInfo) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }
      teamData = {
        _id: teamInfo._id,
        name: teamInfo.name,
      };
    }

    // Validate and fetch the category
    const category = await Category.findById(expenseCategory);
    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Expense category not found",
      });
    }

    // Validate and fetch the subcategory
    const subCategory = await Category.findOne(
      { "subCategory._id": expenseSubCategory },
      { "subCategory.$": 1 }
    );
    if (
      !subCategory ||
      !subCategory.subCategory ||
      subCategory.subCategory.length === 0
    ) {
      return res.status(404).json({
        success: false,
        message: "Subcategory not found",
      });
    }

    const matchedSubCategory = subCategory.subCategory[0];

    // Validate numeric fields
    const parsedExpenseAmount = parseFloat(expenseAmount);
    if (isNaN(parsedExpenseAmount) || parsedExpenseAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid expense amount",
      });
    }

    const parsedVatPercent = parseFloat(vatPercent);
    if (isNaN(parsedVatPercent) || parsedVatPercent < 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid VAT percent",
      });
    }

    const parsedExpenseDate = new Date(expenseDate);
    if (isNaN(parsedExpenseDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Invalid expense date",
      });
    }

    // Validate responsible person
    const responsibleUser = await User.findById(responsiblePerson);
    if (!responsibleUser) {
      return res.status(404).json({
        success: false,
        message: "Responsible user not found",
      });
    }

    // VAT calculations
    const vatAmount = (parsedExpenseAmount * parsedVatPercent) / 100;
    const amountExcludedVat = parsedExpenseAmount - vatAmount;

    // Handle receipt file uploads
    let uploadedReceipts = [];
    if (req.files && req.files.receipt) {
      const files = Array.isArray(req.files.receipt)
        ? req.files.receipt
        : [req.files.receipt];

      const uploadPromises = files.map((file) =>
        uploadImage(file, { folder: "expenses" })
      );
      uploadedReceipts = await Promise.all(uploadPromises);
    }

    // Prepare update data
    const updateData = {
      expenseCategory: {
        _id: category._id,
        name: category.CategoryName,
      },
      expenseSubCategory: {
        _id: matchedSubCategory._id,
        name: matchedSubCategory.subCategoryName,
      },
      expenseAmount: parsedExpenseAmount,
      vatPercent: parsedVatPercent,
      vatAmount,
      amountExcludedVat,
      officeName,
      expenseDate: parsedExpenseDate,
      responsiblePerson: {
        _id: responsibleUser._id,
        name: responsibleUser.name,
      },
      team: teamData,
      remarks,
    };

    if (uploadedReceipts.length > 0) {
      updateData.receipt = uploadedReceipts;
    }

    // Update the expense in the database
    const updatedExpense = await Expense.findByIdAndUpdate(id, updateData, {
      new: true,
      runValidators: true,
    });
    console.log("updatedExpenses", updatedExpense);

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
  try {
    const ids = req.body.ids;
    console.log("ids", ids);

    if (!Array.isArray(ids) || ids.length === 0)
      return res.status(400).json("Invalid request body");

    const expenses = await Expense.deleteMany({ _id: { $in: ids } });

    if (expenses.deletedCount === 0) {
      return res.status(404).json("No Expenses found to delete");
    }

    let message =
      expenses.deletedCount === 1
        ? "Expense deleted successfully"
        : "Expense deleted successfully";

    res.status(200).json({ message });
  } catch (err) {
    console.log("delete Expense", err);
    res.status(500).json("Internal Server Error");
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
    // Create a new Category document
    const newCategory = new Category({
      CategoryName: categoryName,
      subCategory: subCategories.map((sub) => ({
        subCategoryName: sub.subCategoryName,
      })),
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
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;

  try {
    // Aggregation pipeline
    const pipeline = [
      {
        $sort: { updatedAt: -1 }, // Sort by updatedAt in descending order
      },
    ];

    // MongoDB aggregate query
    const aggregate = Category.aggregate(pipeline);

    // Use aggregatePaginate to paginate the query
    const paginatedData = await Category.aggregatePaginate(aggregate, {
      page,
      limit,
      customLabels: {
        docs: "items",
        totalDocs: "totalItem",
        totalPages: "totalPages",
        page: "currentPage",
        limit: "limit",
        hasNextPage: "hasNext",
        hasPrevPage: "hasPrev",
        nextPage: "next",
        prevPage: "prev",
      },
    });

    // Calculate pageCounter
    const pageCounter =
      (paginatedData.currentPage - 1) * paginatedData.limit + 1;

    // Return the response
    res.status(200).json({
      success: true,
      message: "Categories retrieved successfully",
      data: paginatedData.items, // Paginated categories
      pagination: {
        totalItem: paginatedData.totalItem,
        limit: paginatedData.limit,
        currentPage: paginatedData.currentPage,
        totalPages: paginatedData.totalPages,
        pageCounter: pageCounter,
        hasPrev: paginatedData.hasPrev,
        hasNext: paginatedData.hasNext,
        prev: paginatedData.prev,
        next: paginatedData.next,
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
    const category = await Category.findOne({ _id: id });

    if (!category) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Category retrieved successfully",
      data: category,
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
  const { id } = req.params; // Category ID
  const { categoryName, subCategories = [] } = req.body;

  console.log("Update category ID:", id);
  console.log("Request body:", req.body);

  try {
    // Find and update the category by ID
    const updatedCategory = await Category.findByIdAndUpdate(
      id,
      {
        $set: {
          CategoryName: categoryName,
          subCategory: subCategories.map((sub) => ({
            subCategoryName: sub.subCategoryName,
          })),
        },
      },
      { new: true } // Return the updated document
    );

    console.log("Updated Category:", updatedCategory);

    // If category not found
    if (!updatedCategory) {
      return res.status(404).json({
        success: false,
        message: "Category not found",
      });
    }

    // Respond with success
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
  try {
    const ids = req.body.ids;
    console.log("ids", ids);

    if (!Array.isArray(ids) || ids.length === 0)
      return res.status(400).json("Invalid request body");

    const categories = await Category.deleteMany({
      _id: { $in: ids },
    });

    if (categories.deletedCount === 0) {
      return res.status(404).json("No Categories found to delete");
    }

    let message =
      categories.deletedCount === 1
        ? "Category deleted successfully"
        : "Category deleted successfully";

    res.status(200).json({ message });
  } catch (err) {
    console.log("delete Category", err);
    res.status(500).json("Internal Server Error");
  }
};

const getUserByRole = async (req, res) => {
  try {
    const { role = "" } = req.query; // Get the role from query parameters as a string

    // Split the role query into an array if it's a comma-separated string
    const roleArray = role.split(",").map((r) => r.trim());

    // Build the filter object to search users with roles in the array
    const filter = roleArray.length ? { role: { $in: roleArray } } : {};

    // Fetch only `name` and `_id` of users matching the filter
    const users = await User.find(filter).select("name _id");
    console.log("Fetched Users:", users);

    res.status(200).json({
      success: true,
      data: users,
    });
  } catch (error) {
    console.error("Error fetching users:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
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
  getUserByRole,
};
