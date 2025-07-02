const router = require("express").Router();
const {
  addExtraAllowance,
  fetchAllowance,
  allowanceDetail,
} = require("../../controllers/extraAllowance");
const { isSupAndSubAdmin } = require("../../middleware/access");

router.post("/", isSupAndSubAdmin, addExtraAllowance);
router.get("/", isSupAndSubAdmin, allowanceDetail);
router.get("/fetch", isSupAndSubAdmin, fetchAllowance);

module.exports = router;
