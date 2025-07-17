const {
  createPermissionSet,
  getPermission,
  updatePermissionSet,
} = require("../controllers/userPermission");
const { isSupAdmin, verifyToken } = require("../middleware/access");

const router = require("express").Router();

router.post("/", isSupAdmin, createPermissionSet);
router.get("/getPermissionById/:id", verifyToken, getPermission);
router.post("/updatePermission", isSupAdmin, updatePermissionSet);

module.exports = router;
