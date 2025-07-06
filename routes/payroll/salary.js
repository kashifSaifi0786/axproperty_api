const { getAllSalaries, getSalarybyUserId, reCalculateSalary } = require("../../controllers/payroll/salary")
const { verifyToken } = require("../../middleware/access")

const router = require("express").Router()

router.get("/", verifyToken, getAllSalaries)
router.get("/:id", verifyToken, getSalarybyUserId)
router.get("/:id/recalculate", verifyToken, reCalculateSalary)

module.exports = router