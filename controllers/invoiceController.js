const Invoice = require("../model/invoiceSchema");
const Booking = require("../model/booking");
const cloudinary = require("cloudinary").v2;
const PDFDocument = require("pdfkit");
const dataUri = require("../utils/dataUri");
const User = require("../model/user");
const Developer = require("../model/developers");
const mongoose = require("mongoose");

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});
const fs = require("fs");
const path = require("path");
const uploadImage = require("../utils/uploadImage");

const generateInvoiceNumber = () => {
  const prefix = "AXP/VAT/";
  const randomNumber = Math.floor(1000 + Math.random() * 9000); // Generate a 4-digit random number
  return `${prefix}${randomNumber}`;
};

const addInvoice = async (req, res) => {
  const payload = req.body;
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
      booking,
      unitNumber,
    } = payload;

    const invoiceNumber = generateInvoiceNumber();
    const user = await Developer.findById(developer);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const newInvoice = new Invoice({
      invoiceNo: invoiceNumber,
      unitNumber,
      projectNo,
      developer: { _id: user._id, name: user.name },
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
      booking,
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

    console.log("id", id);
    console.log("body", req.body);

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
      { new: true }
    );

    console.log("invoice", updatedInvoice);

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
const downloadInvoice = async (req, res) => {
  const { id } = req.params;

  try {
    // Fetch invoice data by ID
    const invoice = await Invoice.findById(id)
      .populate("booking")
      .populate("developer");
    console.log("invoice ", invoice);

    if (!invoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    // Create a new PDF document
    const doc = new PDFDocument({ margin: 30 });

    // Set response headers
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=invoice-${invoice.invoiceNo}.pdf`
    );

    // Stream the PDF to the response
    doc.pipe(res);

    // Add content to the PDF
    doc
      .fontSize(25)
      .fillColor("#007BFF")
      .text("Invoice", 150, 20, { align: "center" });

    doc
      .fontSize(12)
      .fillColor("gray")
      .text(`Generated on: ${new Date().toLocaleString()}`, { align: "right" });

    doc.moveDown(2);

    // Add a horizontal line for separation
    doc.moveTo(50, 80).lineTo(550, 80).stroke("#007BFF");

    doc.moveDown(1.5);

    // Add Invoice Details
    doc
      .fontSize(18)
      .fillColor("black")
      .text(`Invoice Details`, { underline: true });
    doc.moveDown(0.5);
    doc
      .fontSize(14)
      .fillColor("black")
      .text(`Invoice No: `, { ...(invoice.invoiceNo && { continued: true }) })
      .font("Helvetica-Bold")
      .text(`${invoice.invoiceNo ? invoice.invoiceNo : ""}`, {
        fillColor: "#007BFF",
      });

    doc.font("Helvetica").text(`Client Name: ${invoice.clientName}`);
    doc.text(`Project Number: ${invoice.projectNo}`);
    doc.text(`Unit Number: ${invoice.unitNumber}`);
    doc.text(`Sale Date: ${new Date(invoice.saleDate).toLocaleDateString()}`);
    doc.text(`Invoice Status: ${invoice.invoiceStatus}`);
    doc.moveDown(1);

    // Add Pricing and VAT Details
    doc
      .fontSize(18)
      .fillColor("black")
      .text(`Pricing and VAT Details`, { underline: true });
    doc.moveDown(0.5);

    doc
      .fontSize(14)
      .text(`Unit Price: ${invoice.unitPrice}`, { continued: true })
      .text(` | Company Commission: ${invoice.companyCommission}%`);
    doc.text(
      `VAT Percent: ${invoice.vatPercent}% | VAT Amount: ${invoice.vatAmount}`
    );
    doc.text(
      `Total Excluding VAT: ${invoice.totalExcludedVat} | Total Including VAT: ${invoice.totalIncludedVat}`
    );
    doc.moveDown(1);

    // Add Developer Details
    doc
      .fontSize(18)
      .fillColor("black")
      .text(`Developer Details`, { underline: true });
    doc.moveDown(0.5);
    doc.fontSize(14).text(`Company Name: ${invoice.developerCompanyName}`);
    doc.text(`TRN Number: ${invoice.developerTrnNumber}`);
    doc.text(`Address: ${invoice.developerAddress}`);
    doc.moveDown(1);

    // Add Footer Section
    doc
      .moveTo(50, doc.page.height - 50)
      .lineTo(550, doc.page.height - 50)
      .stroke("#007BFF");

    // Finalize the PDF and end the stream
    doc.end();
  } catch (error) {
    console.error("Error generating invoice PDF:", error);
    res.status(500).json({ message: "Failed to generate invoice PDF" });
  }
};
const uploadReceivedStatus = async (req, res) => {
  try {
    const { id } = req.params;
    let { data } = req.body;

    let { paymentMode, receivedBy, receiptDate } = JSON.parse(data);

    let uploadedReceipts = [];
    let uploadedCheques = [];

    // Validate receivedBy
    if (!mongoose.Types.ObjectId.isValid(receivedBy)) {
      return res.status(400).json({
        success: false,
        message: "Invalid User ID format",
      });
    }

    // Find user
    const user = await User.findById(receivedBy);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    console.log("User found:", user);

    if (req.files && req.files.receipt) {
      const files = Array.isArray(req.files.receipt)
        ? req.files.receipt
        : [req.files.receipt];

      const receiptUploadPromises = files.map((file) => {
        if (!file.originalname) {
          throw new Error("Receipt file is missing 'originalname' field");
        }
        return uploadImage(file, { folder: "invoices/receipts" });
      });

      uploadedReceipts = await Promise.all(receiptUploadPromises);
    }

    if (req.files && req.files.cheque) {
      const files = Array.isArray(req.files.cheque)
        ? req.files.cheque
        : [req.files.cheque];

      const chequeUploadPromises = files.map((file) => {
        if (!file.originalname) {
          throw new Error("Cheque file is missing 'originalname' field");
        }
        return uploadImage(file, { folder: "invoices/cheques" });
      });

      uploadedCheques = await Promise.all(chequeUploadPromises);
    }

    // Find and update the invoice
    const updatedInvoice = await Invoice.findByIdAndUpdate(
      id,
      {
        paymentMode,
        receivedBy: { _id: user._id, name: user.name },
        receiptDate,
        receipt: uploadedReceipts,
        cheque: uploadedCheques,
        invoiceStatus: "received",
      },
      { new: true }
    );

    if (!updatedInvoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Invoice received status changed successfully",
      data: updatedInvoice,
    });
  } catch (error) {
    console.error("Error updating invoice status:", error);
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
  downloadInvoice,
  uploadReceivedStatus,
};
