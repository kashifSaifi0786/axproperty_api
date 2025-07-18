const {
  setOffDays,
  getUsersByoffDays,
  getDepartmentsByOffDays,
} = require("../../controllers/payroll/offDays");
const { verifyToken, permissionAccess } = require("../../middleware/access");

const router = require("express").Router();

router.post(
  "/set",
  [verifyToken, permissionAccess("OffDays", "set")],
  setOffDays
);
router.get("/users", verifyToken, getUsersByoffDays);
router.get("/departments", verifyToken, getDepartmentsByOffDays);

module.exports = router;
