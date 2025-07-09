const router = require("express").Router();
const {
  createAllowanceGroup,
  getAllowanceGroups,
  updateAllowanceGroup,
  deleteAllowanceGroup,
} = require("../../controllers/payroll/allowanceGroup");
const {
  addExtraAllowance,
  fetchAllowance,
  allowanceDetail,
  deleteExtraAllowance,
  updateExtraAllowance,
} = require("../../controllers/payroll/extraAllowance");
// const { isSupAndSubAdmin } = require("../../middleware/access");
const { verifyToken } = require("../../middleware/access");

// Allowance group
router.post("/groups/add", verifyToken, createAllowanceGroup);
router.put("/groups/:id", verifyToken, updateAllowanceGroup);
router.get("/groups", verifyToken, getAllowanceGroups);
router.delete("/groups/:id", verifyToken, deleteAllowanceGroup);

// Extra Expense
router.post("/add", verifyToken, addExtraAllowance);
router.get("/:id", verifyToken, allowanceDetail);
router.get("/", verifyToken, fetchAllowance);
router.put("/:id", verifyToken, updateExtraAllowance);
router.delete("/:id", verifyToken, deleteExtraAllowance);

module.exports = router;
