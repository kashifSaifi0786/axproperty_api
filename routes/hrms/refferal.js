const router = require("express").Router();
const { isSupAndSubAdmin } = require("../../middleware/access");
const {
  addRefferal,
  getRefferal,
  RefferalDetail,
  deleteRefferal,
  updateStatus,
} = require("../../controllers/refferal");

router.post("/:booking_id/:status", isSupAndSubAdmin, addRefferal);
router.get("/", isSupAndSubAdmin, getRefferal);
router.get("/:refferal_id", isSupAndSubAdmin, RefferalDetail);
router.post("/delete", isSupAndSubAdmin, deleteRefferal);
router.post("/update_status", isSupAndSubAdmin, updateStatus);
module.exports = router;
