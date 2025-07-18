const {
  addDepartment,
  getDepartments,
  getDepartmentById,
  updateDepartment,
  departmentUsersAssignment,
  deleteDepartment,
  getUsersByDepartment,
} = require("../../controllers/payroll/department");
const { verifyToken, permissionAccess } = require("../../middleware/access");

const router = require("express").Router();

router.get("/", verifyToken, getDepartments);
router.post(
  "/add",
  [verifyToken, permissionAccess("Department", "add")],
  addDepartment
);
router.post(
  "/assign",
  [verifyToken, permissionAccess("Department", "assignUsers")],
  departmentUsersAssignment
);
router.get(
  "/:id/users",
  [verifyToken, permissionAccess("Department", "viewEmp")],
  getUsersByDepartment
);
router.get("/:id", verifyToken, getDepartmentById);
router.put(
  "/:id",
  [verifyToken, permissionAccess("Department", "edit")],
  updateDepartment
);
router.delete(
  "/:id",
  [verifyToken, permissionAccess("Department", "delete")],
  deleteDepartment
);

module.exports = router;
