const { getShifts, addShift, shiftAssignment, getShiftById, updateShift, deleteShift, getUsersByShift, getDepartmentsByShift } = require("../../controllers/payroll/shift")
const { verifyToken } = require("../../middleware/access")

const router = require("express").Router()

router.get("/", verifyToken, getShifts)
router.post("/add", verifyToken, addShift)
router.post("/assign", verifyToken, shiftAssignment)
router.get("/:id/users", verifyToken, getUsersByShift)
router.get("/:id/departments", verifyToken, getDepartmentsByShift)
router.get("/:id", verifyToken, getShiftById)
router.put("/:id", verifyToken, updateShift)
router.delete("/:id", verifyToken, deleteShift)

module.exports = router
