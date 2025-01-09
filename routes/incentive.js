const { payIncentive, getIncentiveList } = require("../controllers/incentive");
const { isSupAndSubAdmin, verifyToken } = require("../middleware/access");

const router = require("express").Router();

router.post("/payIncentive/:id", isSupAndSubAdmin, payIncentive);
router.get("/getIncentives", getIncentiveList);

module.exports = router;
