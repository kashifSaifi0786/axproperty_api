const {
  payIncentive,
  getIncentiveList,
  getIncentiveDetails,
} = require("../controllers/incentive");
const { isSupAndSubAdmin, verifyToken } = require("../middleware/access");

const router = require("express").Router();

router.post("/payIncentive/:id", isSupAndSubAdmin, payIncentive);
router.post("/details/:id", verifyToken, getIncentiveDetails);
router.get("/getIncentives", verifyToken, getIncentiveList);

module.exports = router;
