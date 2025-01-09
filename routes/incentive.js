const { payIncentive } = require("../controllers/incentive");
const { isSupAndSubAdmin } = require("../middleware/access");

const router = require("express").Router();

router.post("/payIncentive/:id", isSupAndSubAdmin, payIncentive);

module.exports = router;
