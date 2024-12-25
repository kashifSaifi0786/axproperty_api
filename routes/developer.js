const router = require("express").Router();
const { isSupAndSubAdmin, verifyToken } = require("../middleware/access");
const Developer = require("../model/developers");
const Invoice = require("../model/invoiceSchema");

const upload = require("../middleware/upload");
const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");
const uploadImage = require("../utils/uploadImage");
const fs = require("fs");
const path = require("path");
const cloudinary = require("cloudinary").v2;
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

router.post("/", isSupAndSubAdmin, async (req, res) => {
  try {
    const developer = new Developer(req.body);

    const saved = await developer.save();

    res.status(200).json(saved);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

router.get("/", async (req, res) => {
  try {
    const developers = await Developer.find();

    res.status(200).json(developers);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/developerUpdateById/:id", isSupAndSubAdmin, async (req, res) => {
  const { name, coordinates, location } = req.body;

  try {
    const developer = await Developer.findById(req.params.id);
    developer.name = name;
    developer.coordinates = coordinates;
    developer.location = location;

    const saved = await developer.save();
    res.status(200).json(saved);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/deleteDevelopersByIds", isSupAndSubAdmin, async (req, res) => {
  try {
    const deleted = await Developer.deleteMany({
      _id: {
        $in: req.body,
      },
    });

    res.status(200).json("Developers deleted successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getDeveloperOptions", verifyToken, async (req, res) => {
  try {
    const options = await Developer.aggregate([
      {
        $addFields: {
          value: "$_id",
          label: "$name",
        },
      },
      {
        $project: {
          value: 1,
          label: 1,
        },
      },
    ]);

    res.status(200).json({ options });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});
router.post(
  "/uploadInvoiceFormat/:developerId",
  upload.single("file"),
  async (req, res) => {
    try {
      const developerId = req.params.developerId;
      const file = req.file;

      console.log("Developer ID:", developerId);
      console.log("Uploaded file:", file);

      if (!file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      if (file.mimetype !== "application/pdf") {
        return res
          .status(400)
          .json({ message: "Invalid file type. Only PDF is allowed." });
      }

      const fileBuffer = file.buffer;
      const contentType = file.mimetype;

      const existingRecord = await Developer.findById(developerId);

      if (existingRecord) {
        existingRecord.invoiceTemplate = {
          data: Buffer.from(fileBuffer),
          contentType,
        };
        await existingRecord.save();
        console.log("Invoice template updated successfully");
      } else {
        const newRecord = new Developer({
          _id: developerId,
          invoiceTemplate: {
            data: Buffer.from(fileBuffer),
            contentType,
          },
        });
        await newRecord.save();
        console.log("New invoice template saved successfully");
      }

      res.status(200).json({
        message: "Invoice template uploaded and saved successfully",
      });
    } catch (err) {
      console.error("Error uploading invoice template:", err.message);
      res
        .status(500)
        .json({ message: "Internal server error", error: err.message });
    }
  }
);

router.get("/downloadInvoiceFormat/:developerId", async (req, res) => {
  try {
    const { developerId } = req.params;

    const developer = await Developer.findById(developerId);
    if (!developer || !developer.invoiceTemplate) {
      return res.status(404).json({ message: "Invoice template not found" });
    }

    res.set("Content-Type", developer.invoiceTemplate.contentType);
    res.send(developer.invoiceTemplate.data);
  } catch (error) {
    console.error("Error fetching invoice template:", error.message);
    res
      .status(500)
      .json({ message: "Internal server error", error: error.message });
  }
});

router.get("/generateInvoice/:developerId/:invoiceId", async (req, res) => {
  try {
    const { developerId, invoiceId } = req.params;

    const developer = await Developer.findById(developerId);
    if (
      !developer ||
      !developer.invoiceTemplate ||
      !developer.invoiceTemplate.data
    ) {
      return res
        .status(404)
        .json({ message: "Invoice template not found or is invalid" });
    }

    const invoice = await Invoice.findById(invoiceId);
    if (!invoice) {
      return res
        .status(404)
        .json({ message: "Invoice not found for this ID." });
    }
    console.log("invoice data aaya kya  ", invoice);

    const pdfData = Buffer.from(developer.invoiceTemplate.data, "base64");
    console.log("pdfData", pdfData);
    fs.writeFileSync("template_debug.pdf", pdfData);
    console.log('PDF template saved as "template_debug.pdf".');

    const pdfDoc = await PDFDocument.load(pdfData);
    console.log("pdfDoc", pdfDoc);
    const pages = pdfDoc.getPages();
    console.log("pages", pages);
    const firstPage = pages[0];
    const font = await pdfDoc.embedFont(StandardFonts.Helvetica);

    const rectX = 50;
    const rectY = 400;
    const rectWidth = 500;
    const rectHeight = 50;

    firstPage.drawRectangle({
      x: rectX,
      y: rectY,
      width: rectWidth,
      height: rectHeight,
      color: rgb(1, 1, 1),
    });

    const rowY = 400;
    const columnX = [50, 103, 165, 230, 300, 355, 420, 460, 510];

    const rowData = [
      invoice.unitNumber || "N/A",
      invoice.clientName || "N/A",
      new Date(invoice.saleDate).toLocaleDateString() || "N/A",
      invoice.unitPrice ? invoice.unitPrice.toFixed(2) : "0.00",
      invoice.companyCommission
        ? `${invoice.companyCommission.toFixed(2)}%`
        : "0%",
      invoice.totalExcludedVat ? invoice.totalExcludedVat.toFixed(2) : "0.00",
      invoice.vatPercent ? `${invoice.vatPercent.toFixed(2)}%` : "0%",
      invoice.vatAmount ? invoice.vatAmount.toFixed(2) : "0.00",
      invoice.totalIncludedVat ? invoice.totalIncludedVat.toFixed(2) : "0.00",
    ];
    console.log("rowData aaya kya ", rowData);

    rowData.forEach((data, index) => {
      firstPage.drawText(data, {
        x: columnX[index],
        y: rowY + 5,
        size: 10,
        font,
        color: rgb(0, 0, 0),
      });
    });

    // Save the modified PDF
    const filledPdf = await pdfDoc.save();
    fs.writeFileSync("Generated_Invoice_Debug.pdf", filledPdf);
    console.log('Generated PDF saved as "Generated_Invoice_Debug.pdf".');

    // Send the generated PDF in the response
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="Invoice_${developerId}_${invoiceId}.pdf"`
    );
    res.write(filledPdf);
    res.end();
  } catch (err) {
    console.error("Error generating invoice:", err.message);
    res
      .status(500)
      .json({ message: "Internal server error", error: err.message });
  }
});

module.exports = router;
