const { addHoliday, getHolidays, holidayAssignment, updateHoliday, deleteHoliday, getHolidayById, getUsersWithHolidayCount, getDepartmentsWithHolidayCount, getUserHolidayData, getDepartmentHolidayData } = require("../../controllers/payroll/holiday")
const { verifyToken } = require("../../middleware/access")

const router = require("express").Router()

router.get("/", verifyToken, getHolidays)
router.post("/add", verifyToken, addHoliday)
router.post("/assign", verifyToken, holidayAssignment)

router.get("/users", verifyToken, getUsersWithHolidayCount)
router.get("/users/:id", verifyToken, getUserHolidayData)
router.get("/departments", verifyToken, getDepartmentsWithHolidayCount)
router.get("/departments/:id", verifyToken, getDepartmentHolidayData)

router.get("/:id", verifyToken, getHolidayById)
router.put("/:id", verifyToken, updateHoliday)
router.delete("/:id", verifyToken, deleteHoliday)

module.exports = router
