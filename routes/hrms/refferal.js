const router = require("express").Router();
const { isSupAndSubAdmin } = require("../../middleware/access");
const {
  addRefferal,
  getRefferal,
  RefferalDetail,
} = require("../../controllers/refferal");

router.post("/", isSupAndSubAdmin, addRefferal);
router.get("/", isSupAndSubAdmin, getRefferal);
router.get("/:refferal_id", isSupAndSubAdmin, RefferalDetail);
module.exports = router;
