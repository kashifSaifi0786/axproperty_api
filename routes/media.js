const router = require("express").Router();
const upload = require("../middleware/upload");
const uploadImage = require("../utils/uploadImage");

// POST /api/media/upload
router.post("/upload", upload.array("files", 10), async (req, res) => {
  try {
    const files = req.files;

    if (!files || files.length === 0) {
      return res.status(400).json({ error: "No files uploaded" });
    }

    const uploadPromises = files.map((file) =>
      uploadImage(file, { folder: "uploads" })
    );

    const urls = await Promise.all(uploadPromises);

    return res.status(200).json({ urls });
  } catch (error) {
    console.error("Upload error:", error);
    return res.status(500).json({ error: error.message || "Upload failed" });
  }
});

module.exports = router;
