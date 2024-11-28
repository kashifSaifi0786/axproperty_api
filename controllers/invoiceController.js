const Invoice = require("../model/invoiceSchema");
const Booking = require("../model/booking");
const cloudinary = require("cloudinary").v2;
const dataUri = require("../utils/dataUri");
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME, // Replace with your cloud name
  api_key: process.env.CLOUDINARY_API_KEY, // Replace with your API key
  api_secret: process.env.CLOUDINARY_API_SECRET, // Replace with your API secret
});
const fs = require("fs");
const path = require("path");
const uploadImage = require("../utils/uploadImage");

const generateInvoiceNumber = () => {
  const prefix = "AXP-";
  const suffix = "-2024";
  const randomNumber = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}${randomNumber}${suffix}`;
};

const addInvoice = async (req, res) => {
  const payload = JSON.parse(req.body.data);
  try {
    const {
      projectNo,
      developer,
      clientName,
      saleDate,
      unitPrice,
      companyCommission,
      vatPercent,
      vatAmount,
      totalExcludedVat,
      totalIncludedVat,
      commissionRaisedDate,
      commissionReceivedDate,
      developerCompanyName,
      developerTrnNumber,
      developerAddress,
      invoiceStatus,
      paymentMode,
      receivedBy,
      booking,
      receiptDate,
      unitNumber, // Ensure unitNumber is passed in the body
    } = payload;

    console.log("Request payload:", payload);
    console.log("Request Body:", req.body);

    // Validation for required fields
    // if (
    //   !projectNo ||
    //   !developer ||
    //   !clientName ||
    //   !saleDate ||
    //   !unitPrice ||
    //   !companyCommission ||
    //   !vatAmount ||
    //   !totalExcludedVat ||
    //   !totalIncludedVat ||
    //   !commissionRaisedDate ||
    //   !developerCompanyName ||
    //   !developerTrnNumber ||
    //   !developerAddress ||
    //   !invoiceStatus ||
    //   !paymentMode ||
    //   !unitNumber
    // ) {
    //   return res
    //     .status(400)
    //     .json({ error: "All required fields must be provided." });
    // }

    // Generate invoice number if not provided
    const invoiceNumber = generateInvoiceNumber();

    // Handle file uploads for receipt
    let uploadedReceipts = [];
    if (req.files && req.files.receipt) {
      const files = Array.isArray(req.files.receipt)
        ? req.files.receipt
        : [req.files.receipt];

      const uploadPromises = files.map((file) => {
        if (!file.originalname) {
          throw new Error("File object is missing 'originalname' field");
        }

        return uploadImage(file, { folder: "invoices" }); // Ensure receipts are uploaded to the "invoices" folder
      });

      uploadedReceipts = await Promise.all(uploadPromises);
    }

    // Create new invoice
    const newInvoice = new Invoice({
      invoiceNo: invoiceNumber, // Use provided or generated invoice number
      unitNumber, // Ensure unitNumber is passed
      projectNo,
      developer,
      clientName,
      saleDate,
      unitPrice,
      companyCommission,
      vatPercent,
      vatAmount,
      totalExcludedVat,
      totalIncludedVat,
      commissionRaisedDate,
      commissionReceivedDate,
      developerCompanyName,
      developerTrnNumber,
      developerAddress,
      invoiceStatus,
      paymentMode,
      booking,
      receivedBy,
      receiptDate,
      receipt: uploadedReceipts, // Save uploaded receipt URLs or data
    });

    // Save to database
    const savedInvoice = await newInvoice.save();

    res
      .status(201)
      .json({ message: "Invoice added successfully", data: savedInvoice });
  } catch (error) {
    console.error("Error adding invoice:", error.message);
    res.status(500).json({ error: "Internal server error" });
  }
};

const getBookingDetailsById = async (req, res) => {
  try {
    const { id } = req.params;

    const fieldsToSelect = [
      "projectName",
      "unit",
      "paymentPlan",
      "paymentMode",
      "clientName",
      "commission",
      "commissionPerc",
      "date",
      "paymentStatus",
      "developer",
    ];

    const booking = await Booking.findById(id, fieldsToSelect.join(" ")).exec();

    if (!booking) {
      return res.status(404).json({ error: "Booking not found" });
    }

    res.status(200).json({
      message: "Booking details retrieved successfully",
      data: booking,
    });
  } catch (error) {
    console.error("Error fetching booking details by ID:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
const getInvoices = async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;

  try {
    const totalInvoices = await Invoice.countDocuments();

    const invoices = await Invoice.find()
      .skip((page - 1) * limit)
      .limit(limit)
      .sort({ createdAt: -1 });

    const totalPages = Math.ceil(totalInvoices / limit);
    const hasPrev = page > 1;
    const hasNext = page < totalPages;
    const pageCounter = (page - 1) * limit + 1;

    res.status(200).json({
      success: true,
      message: "Invoices retrieved successfully",
      data: invoices, // List of invoices
      pagination: {
        totalItem: totalInvoices,
        limit: limit,
        currentPage: page,
        totalPages: totalPages,
        pageCounter: pageCounter,
        hasPrev: hasPrev,
        hasNext: hasNext,
        prev: hasPrev ? page - 1 : null,
        next: hasNext ? page + 1 : null,
      },
    });
  } catch (error) {
    console.error("Error fetching invoices:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

const deleteInvoice = async (req, res) => {
  try {
    const ids = req.body.ids;

    if (!Array.isArray(ids) || ids.length === 0)
      return res.status(400).json("Invalid request body");

    const deletedInvoice = await Invoice.deleteMany({ _id: { $in: ids } });
    if (deletedInvoice.deletedCount === 0) {
      return res.status(404).json("No Invoice found to delete");
    }

    let message =
      deletedInvoice.deletedCount === 1
        ? "Invoice deleted successfully"
        : "Invoice deleted successfully";

    res.status(200).json({ message });
  } catch (error) {
    console.error("Error deleting invoice:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
};

const getInvoiceById = async (req, res) => {
  const { id } = req.params;

  try {
    // Validate ID
    if (!id) {
      return res.status(400).json({
        success: false,
        message: "Invoice ID is required",
      });
    }

    // Find invoice by ID
    const invoice = await Invoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    // Send the response
    res.status(200).json({
      success: true,
      message: "Invoice retrieved successfully",
      data: invoice,
    });
  } catch (error) {
    console.error("Error fetching invoice:", error.message);
    res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

const updateInvoice = async (req, res) => {
  try {
    const { id } = req.params; // Get invoice ID from the URL
    const {
      projectNo,
      developer,
      clientName,
      saleDate,
      unitPrice,
      companyCommission,
      vatPercent,
      vatAmount,
      totalExcludedVat,
      totalIncludedVat,
      commissionRaisedDate,
      commissionReceivedDate,
      developerCompanyName,
      developerTrnNumber,
      developerAddress,
      invoiceStatus,
      paymentMode,
      receivedBy,
      receiptNumber,
      receiptDate,
    } = req.body;

    // Find and update the invoice
    const updatedInvoice = await Invoice.findByIdAndUpdate(
      id,
      {
        projectNo,
        developer,
        clientName,
        saleDate,
        unitPrice,
        companyCommission,
        vatPercent,
        vatAmount,
        totalExcludedVat,
        totalIncludedVat,
        commissionRaisedDate,
        commissionReceivedDate,
        developerCompanyName,
        developerTrnNumber,
        developerAddress,
        invoiceStatus,
        paymentMode,
        receivedBy,
        receiptNumber,
        receiptDate,
      },
      { new: true } // Returns the updated invoice
    );

    if (!updatedInvoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Invoice updated successfully",
      data: updatedInvoice,
    });
  } catch (error) {
    console.error("Error updating invoice:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error",
    });
  }
};

module.exports = {
  addInvoice,
  getBookingDetailsById,
  getInvoices,
  deleteInvoice,
  getInvoiceById,
  updateInvoice,
};
