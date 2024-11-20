const Invoice = require("../model/invoiceSchema");
const Booking = require("../model/booking");

const generateInvoiceNumber = () => {
  const prefix = "AXP-";
  const suffix = "-2024";
  const randomNumber = Math.floor(100000 + Math.random() * 900000); // 6-digit random number
  return `${prefix}${randomNumber}${suffix}`;
};

const addInvoice = async (req, res) => {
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
      receiptNumber,
      receiptDate,
    } = req.body;

    // Validation
    if (
      !projectNo ||
      !saleDate ||
      !unitPrice ||
      !invoiceStatus ||
      !paymentMode
    ) {
      return res.status(400).json({ error: "Required fields are missing" });
    }

    const invoiceNumber = generateInvoiceNumber();

    // Create new invoice
    const newInvoice = new Invoice({
      invoiceNumber,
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
    });

    // Save to database
    const savedInvoice = await newInvoice.save();
    res
      .status(201)
      .json({ message: "Invoice added successfully", data: savedInvoice });
  } catch (error) {
    console.error("Error adding invoice:", error);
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
  try {
    const { page = 1, limit = 10 } = req.query;

    const invoices = await Invoice.find()
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const totalInvoices = await Invoice.countDocuments();

    res.status(200).json({
      success: true,
      message: "Invoices retrieved successfully",
      data: invoices,
      pagination: {
        currentPage: Number(page),
        totalPages: Math.ceil(totalInvoices / limit),
        totalItems: totalInvoices,
        itemsPerPage: Number(limit),
      },
    });
  } catch (error) {
    console.error("Error fetching invoices:", error);
    res.status(500).json({ success: false, error: "Internal server error" });
  }
};
const deleteInvoice = async (req, res) => {
  try {
    const { id } = req.params;

    const deletedInvoice = await Invoice.findByIdAndDelete(id);

    if (!deletedInvoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Invoice deleted successfully",
      data: deletedInvoice,
    });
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
