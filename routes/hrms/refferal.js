const router = require("express").Router();
const { isSupAndSubAdmin } = require("../../middleware/access");
const {
  addRefferal,
  getRefferal,
  RefferalDetail,
  deleteRefferal,
} = require("../../controllers/refferal");

router.post("/", isSupAndSubAdmin, addRefferal);
router.get("/", isSupAndSubAdmin, getRefferal);
router.get("/:refferal_id", isSupAndSubAdmin, RefferalDetail);
router.delete("/:refferal_id", isSupAndSubAdmin, deleteRefferal);
module.exports = router;
