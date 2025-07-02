const router = require("express").Router();
const { createAllowanceGroup, getAllowanceGroups, updateAllowanceGroup, deleteAllowanceGroup } = require("../../controllers/payroll/allowanceGroup");
const {
  addExtraAllowance,
  fetchAllowance,
  allowanceDetail,
} = require("../../controllers/payroll/extraAllowance");
// const { isSupAndSubAdmin } = require("../../middleware/access");


// Allowance group
router.post("/groups/add", createAllowanceGroup);
router.put("/groups/:id", updateAllowanceGroup);
router.get("/groups", getAllowanceGroups);
router.delete("/groups", deleteAllowanceGroup);


// Extra Expense
router.post("/", addExtraAllowance);
router.get("/:id", allowanceDetail);
router.get("/fetch", fetchAllowance);

module.exports = router;
