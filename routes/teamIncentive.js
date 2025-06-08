
const express = require("express");
const router = express.Router();
const teamIncentiveController = require("../controllers/TeamIncentive/teamIncentive");

// Calculate team incentives
// router.post("/calculate", teamIncentiveController.calculateTeamIncentives);

// Pay team incentive
router.post("/:id/pay", teamIncentiveController.payTeamIncentive);

// Mark team incentive as paid
router.post("/:id/mark-paid", teamIncentiveController.markPaid);

// Get incentives for a team
router.get("/", teamIncentiveController.getTeamIncentives);



module.exports = router;