const router = require("express").Router();
const {
  isSupAndSubAdmin,
  permissionAccess,
  verifyToken,
} = require("../../middleware/access");
const {
  addRefferal,
  getRefferal,
  RefferalDetail,
  deleteRefferal,
  updateStatus,
} = require("../../controllers/refferal");

router.post(
  "/:booking_id/:status",
  [verifyToken, permissionAccess("Passback", "releaseRecords")],
  addRefferal
);
router.get("/", isSupAndSubAdmin, getRefferal);
router.get(
  "/:refferal_id",
  [verifyToken, permissionAccess("Passback", "viewRecordDetails")],
  RefferalDetail
);
router.post(
  "/delete",
  [verifyToken, permissionAccess("Passback", "deleteRecords")],
  deleteRefferal
);
router.post("/update_status", isSupAndSubAdmin, updateStatus);
module.exports = router;
