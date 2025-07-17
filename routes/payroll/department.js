const { addDepartment, getDepartments, getDepartmentById, updateDepartment, departmentUsersAssignment, deleteDepartment, getUsersByDepartment } = require("../../controllers/payroll/department")
const { verifyToken } = require("../../middleware/access")

const router = require("express").Router()

router.get("/", verifyToken, getDepartments)
router.post("/add", verifyToken, addDepartment)
router.post("/assign", verifyToken, departmentUsersAssignment)
router.get("/:id/users", verifyToken, getUsersByDepartment)
router.get("/:id", verifyToken, getDepartmentById)
router.put("/:id", verifyToken, updateDepartment)
router.delete("/:id", verifyToken, deleteDepartment)

module.exports = router
