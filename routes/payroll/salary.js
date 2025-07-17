const { getAllSalaries, getSalarybyId, reCalculateSalary, updateSalaryStatus, downloadSalarySlip, getPnLAndOverview } = require("../../controllers/payroll/salary.js")
const { verifyToken } = require("../../middleware/access")

const router = require("express").Router()

router.get("/pnl/:duration", verifyToken, getPnLAndOverview)

router.get("/", verifyToken, getAllSalaries)
router.get("/:id", verifyToken, getSalarybyId)
router.put("/:id", verifyToken, updateSalaryStatus) 
router.get("/:id/recalculate", verifyToken, reCalculateSalary)
router.get("/:id/download", verifyToken, downloadSalarySlip)

module.exports = router