const {
  getAllSalaries,
  getSalarybyId,
  reCalculateSalary,
  updateSalaryStatus,
  downloadSalarySlip,
  getPnLAndOverview,
} = require("../../controllers/payroll/salary.js");
const { verifyToken, permissionAccess } = require("../../middleware/access");

const router = require("express").Router();

router.get("/pnl/:duration", verifyToken, getPnLAndOverview);

router.get("/", verifyToken, getAllSalaries);
router.get("/:id", verifyToken, getSalarybyId);
router.put(
  "/:id",
  [verifyToken, permissionAccess("Salary", "updateStatus")],
  updateSalaryStatus
);
router.get("/:id/recalculate", verifyToken, reCalculateSalary);
router.get(
  "/:id/download",
  [verifyToken, permissionAccess("Salary", "download")],
  downloadSalarySlip
);

module.exports = router;
