const { getAllSalaries, getSalarybyId, reCalculateSalary, updateSalaryStatus, downloadSalarySlip } = require("../../controllers/payroll/salary.js")
const { verifyToken } = require("../../middleware/access")

const router = require("express").Router()

router.get("/", verifyToken, getAllSalaries)
router.get("/:id", verifyToken, getSalarybyId)
router.get("/:id/recalculate", verifyToken, reCalculateSalary)
router.put("/:id", verifyToken, updateSalaryStatus) 
router.get("/:id/download", verifyToken, downloadSalarySlip)

module.exports = router