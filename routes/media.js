const router = require("express").Router();
const upload = require("../middleware/upload");
const uploadImage = require("../utils/uploadImage");

router.post("/upload", upload.array("files", 10), async (req, res) => {
  try {
    const files = req.files;
    const folderName = req.body.place || "uploads";
    console.log("folderName", folderName);

    if (!files || files.length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }

    const uploadPromises = files.map((file) =>
      uploadImage(file, { folder: folderName })
    );
    console.log("uploadParams", uploadPromises);

    const urls = await Promise.all(uploadPromises);
    console.log("files urls", urls);

    return res.status(200).json({
      message: "Files uploaded successfully",
      urls,
    });
  } catch (error) {
    console.error("Upload error:", error);
    return res.status(500).json({ error: error.message || "Upload failed" });
  }
});

module.exports = router;
