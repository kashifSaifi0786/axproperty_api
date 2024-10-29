const {
  addProject,
  getProjectListing,
  getProjectDetails,
} = require("../controllers/project");
const { verifyToken } = require("../middleware/access");

const router = require("express").Router();

router.post("/", verifyToken, addProject);
router.get("/", verifyToken, getProjectListing);
router.get("/:id", verifyToken, getProjectDetails);

module.exports = router;
