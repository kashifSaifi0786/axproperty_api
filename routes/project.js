const {
  addProject,
  getProjectListing,
  getProjectDetails,
  deleteProjects,
  editProject,
} = require("../controllers/project");
const { verifyToken, isSupAndSubAdmin } = require("../middleware/access");

const router = require("express").Router();

router.post("/", verifyToken, addProject);
router.get("/", verifyToken, getProjectListing);
router.post("/deleteProjects", isSupAndSubAdmin, deleteProjects);
router.post("/updateProject/:id", isSupAndSubAdmin, editProject);
router.get("/:id", verifyToken, getProjectDetails);

module.exports = router;
