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
  deleteAllowance,
  updateExtraAllowance,
} = require("../../controllers/payroll/extraAllowance");
// const { isSupAndSubAdmin } = require("../../middleware/access");
const { verifyToken, permissionAccess } = require("../../middleware/access");

// Allowance group
router.post(
  "/groups/add",
  [verifyToken, permissionAccess("Allowence", "addGroup")],
  createAllowanceGroup
);
router.put(
  "/groups/:id",
  [verifyToken, permissionAccess("Allowence", "editGroup")],
  updateAllowanceGroup
);
router.get("/groups", verifyToken, getAllowanceGroups);
router.delete(
  "/groups/:id",
  [verifyToken, permissionAccess("Allowence", "deleteGroup")],
  deleteAllowanceGroup
);

// Extra Expense
router.post(
  "/add",
  [verifyToken, permissionAccess("Allowence", "add")],
  addExtraAllowance
);
router.get("/", verifyToken, fetchAllowance);
router.get("/:id", verifyToken, allowanceDetail);
router.put(
  "/:id",
  [verifyToken, permissionAccess("Allowence", "edit")],
  updateExtraAllowance
);
router.delete(
  "/:id",
  [verifyToken, permissionAccess("Allowence", "delete")],
  deleteAllowance
);

module.exports = router;
