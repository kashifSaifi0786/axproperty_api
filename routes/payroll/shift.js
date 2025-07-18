const {
  getShifts,
  addShift,
  shiftAssignment,
  getShiftById,
  updateShift,
  deleteShift,
  getUsersByShift,
  getDepartmentsByShift,
} = require("../../controllers/payroll/shift");
const { verifyToken, permissionAccess } = require("../../middleware/access");

const router = require("express").Router();

router.get("/", verifyToken, getShifts);
router.post("/add", [verifyToken, permissionAccess("Shift", "add")], addShift);
router.post(
  "/assign",
  [verifyToken, permissionAccess("Shift", "assignShift")],
  shiftAssignment
);
router.get("/:id/users", verifyToken, getUsersByShift);
router.get("/:id/departments", verifyToken, getDepartmentsByShift);
router.get("/:id", verifyToken, getShiftById);
router.put(
  "/:id",
  [verifyToken, permissionAccess("Shift", "edit")],
  updateShift
);
router.delete(
  "/:id",
  [verifyToken, permissionAccess("Shift", "delete")],
  deleteShift
);

module.exports = router;
