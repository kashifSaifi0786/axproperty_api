const router = require("express").Router();
const { verifyToken, isSupAndSubAdmin } = require("../../middleware/access");
const {
  toggleHrmsAdminSettings,
  getHrmsAdminSettings,
} = require("../../controllers/hrmsAdminSettings");

// get settings
router.get("/", verifyToken, getHrmsAdminSettings);

// approve attendance toggle
router.patch(
  "/set-approve-attendance",
  isSupAndSubAdmin,
  toggleHrmsAdminSettings
);

module.exports = router;
