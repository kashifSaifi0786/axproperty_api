const {
  payTeamIncentive,
  getTeamIncentiveList,
  getTeamIncentiveDetails,
} = require("../controllers/teamIncentive");
const { isSupAndSubAdmin, verifyToken } = require("../middleware/access");

const router = require("express").Router();

router.post("/payTeamIncentive/:id", isSupAndSubAdmin, payTeamIncentive);
router.get("/details/:id", verifyToken, getTeamIncentiveDetails);
router.get("/getTeamIncentives", verifyToken, getTeamIncentiveList);

module.exports = router;
