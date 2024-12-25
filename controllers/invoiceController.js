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
    const invoice = await Invoice.findById(id)
      .populate("booking")
      .populate("developer");

    if (!invoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    const doc = new PDFDocument({ size: "A4", margin: 50 });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="invoice.pdf"`);

    doc.pipe(res);

    // Header
    doc
      .fontSize(16)
      .font("Helvetica-Bold")
      .text("TAX INVOICE", { align: "center" })
      .moveDown();

    // Company Information
    doc
      .fontSize(10)
      .text(`Company Name: AX PREMIUM PROPERTIES L.L.C`, 50, 80)
      .text(
        `Invoice Date: ${new Date(invoice.createdAt).toLocaleDateString()}`,
        400,
        80,
        { align: "left" }
      )
      .moveDown()
      .text(`Invoice No: ${invoice.invoiceNo}`, 50, 100)
      .text(`Invoice To: ${invoice.developer}`, 400, 100, {
        align: "left",
      })
      .moveDown()
      .text(`TRN: 100580055000003`, 50, 120)
      .text(`TRN: ${invoice.developerTrnNumber}`, 400, 120, { align: "left" })
      .moveDown()
      .text(`Contact Details: 108 Real Estate International Building,`, 50, 140)
      .text(`Sheikh Zayed Road, Dubai, UAE`, 50, 155)
      .text(`Address: ${invoice.developerAddress}`, 400, 140, {
        align: "left",
      })
      .moveDown();

    // Table Header
    const columnWidths = [30, 70, 80, 80, 80, 70, 40, 100];
    const startX = 40;
    const startY = 200;

    // Draw the table header
    doc
      .lineWidth(1)
      .rect(
        startX,
        startY,
        columnWidths.reduce((a, b) => a + b, 0),
        20
      )
      .stroke();

    doc
      .fontSize(9)
      .font("Helvetica-Bold")
      .text("Unit#", startX, startY + 5, {
        width: columnWidths[0],
        align: "center",
      })
      .text("Project No.", startX + columnWidths[0], startY + 5, {
        width: columnWidths[1],
        align: "center",
      })
      .text(
        "Project's Name",
        startX + columnWidths.slice(0, 2).reduce((a, b) => a + b, 0),
        startY + 5,
        {
          width: columnWidths[2],
          align: "center",
        }
      )
      .text(
        "Client Name",
        startX + columnWidths.slice(0, 3).reduce((a, b) => a + b, 0),
        startY + 5,
        {
          width: columnWidths[3],
          align: "center",
        }
      )
      .text(
        "Unit Price (AED)",
        startX + columnWidths.slice(0, 4).reduce((a, b) => a + b, 0),
        startY + 5,
        {
          width: columnWidths[4],
          align: "center",
        }
      )
      .text(
        "Commission %",
        startX + columnWidths.slice(0, 5).reduce((a, b) => a + b, 0),
        startY + 5,
        {
          width: columnWidths[5],
          align: "center",
        }
      )
      .text(
        "VAT %",
        startX + columnWidths.slice(0, 6).reduce((a, b) => a + b, 0),
        startY + 5,
        {
          width: columnWidths[6],
          align: "center",
        }
      )
      .text(
        "Total (AED)",
        startX + columnWidths.slice(0, 7).reduce((a, b) => a + b, 0),
        startY + 5,
        {
          width: columnWidths[7],
          align: "center",
        }
      );

    // Table Content
    let currentY = startY + 20;

    doc
      .lineWidth(0.5)
      .rect(
        startX,
        currentY,
        columnWidths.reduce((a, b) => a + b, 0),
        20
      )
      .stroke();

    doc
      .fontSize(9)
      .font("Helvetica")
      .text(invoice.unitNumber, startX, currentY + 5, {
        width: columnWidths[0],
        align: "center",
      })
      .text(invoice.projectNo, startX + columnWidths[0], currentY + 5, {
        width: columnWidths[1],
        align: "center",
      })
      .text(
        invoice.booking.projectName,
        startX + columnWidths.slice(0, 2).reduce((a, b) => a + b, 0),
        currentY + 5,
        {
          width: columnWidths[2],
          align: "center",
        }
      )
      .text(
        invoice.clientName,
        startX + columnWidths.slice(0, 3).reduce((a, b) => a + b, 0),
        currentY + 5,
        {
          width: columnWidths[3],
          align: "center",
        }
      )
      .text(
        invoice.unitPrice,
        startX + columnWidths.slice(0, 4).reduce((a, b) => a + b, 0),
        currentY + 5,
        {
          width: columnWidths[4],
          align: "center",
        }
      )
      .text(
        invoice.commissionRate,
        startX + columnWidths.slice(0, 5).reduce((a, b) => a + b, 0),
        currentY + 5,
        {
          width: columnWidths[5],
          align: "center",
        }
      )
      .text(
        "5%",
        startX + columnWidths.slice(0, 6).reduce((a, b) => a + b, 0),
        currentY + 5,
        {
          width: columnWidths[6],
          align: "center",
        }
      )
      .text(
        invoice.totalIncludedVat,
        startX + columnWidths.slice(0, 7).reduce((a, b) => a + b, 0),
        currentY + 5,
        {
          width: columnWidths[7],
          align: "center",
        }
      );

    currentY += 20;

    // Bank Details
    doc
      .fontSize(10)
      .font("Helvetica-Bold")
      .text("Broker bank details:", 50, currentY + 30)
      .font("Helvetica")
      .text("Account Name: AX PREMIUM PROPERTIES L.L.C", 50, currentY + 45)
      .text("Bank Name: MASHREQ BANK", 50, currentY + 60)
      .text("Account Number: 0-19120054160", 50, currentY + 75)
      .text("IBAN: AE980330000019120054160", 50, currentY + 90)
      .text("Branch: ISLAMIC BANKING (091)", 50, currentY + 105);

    doc.end();
  } catch (error) {
    console.error("Error generating invoice PDF:", error);
    res.status(500).json({ message: "Internal Server Error" });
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
