
const express = require("express");
const router = express.Router();
const teamIncentiveController = require("../controllers/TeamIncentive/teamIncentive");
const { verifyToken } = require("../middleware/access");

// Calculate team incentives
// router.post("/calculate", teamIncentiveController.calculateTeamIncentives);

// Pay team incentive

router.get("/", verifyToken, teamIncentiveController.getTeamIncentives);
router.get("/:id", verifyToken, teamIncentiveController.getTeamIncentiveById);
router.post("/:id/pay", verifyToken, teamIncentiveController.payTeamIncentive);
router.post("/:id/mark-paid", verifyToken, teamIncentiveController.markPaid);

module.exports = router;