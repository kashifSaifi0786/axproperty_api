const {
  addHoliday,
  getHolidays,
  holidayAssignment,
  updateHoliday,
  deleteHoliday,
  getHolidayById,
  getUsersWithHolidayCount,
  getDepartmentsWithHolidayCount,
  getUserHolidayData,
  getDepartmentHolidayData,
} = require("../../controllers/payroll/holiday");
const { verifyToken, permissionAccess } = require("../../middleware/access");

const router = require("express").Router();

router.get("/", verifyToken, getHolidays);
router.post(
  "/add",
  [verifyToken, permissionAccess("PublicHolidays", "add")],
  addHoliday
);
router.post(
  "/assign",
  [verifyToken, permissionAccess("PublicHolidays", "assign")],
  holidayAssignment
);

router.get("/users", verifyToken, getUsersWithHolidayCount);
router.get("/users/:id", verifyToken, getUserHolidayData);
router.get("/departments", verifyToken, getDepartmentsWithHolidayCount);
router.get("/departments/:id", verifyToken, getDepartmentHolidayData);

router.get("/:id", verifyToken, getHolidayById);
router.put(
  "/:id",
  [verifyToken, permissionAccess("PublicHolidays", "edit")],
  updateHoliday
);
router.delete(
  "/:id",
  [verifyToken, permissionAccess("PublicHolidays", "delete")],
  deleteHoliday
);

module.exports = router;
