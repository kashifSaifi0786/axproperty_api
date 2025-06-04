const router = require("express").Router();
const {
  addRecruitment,
  changeStatus,
  RescheduleInterview,
  candidateDetail,
  deleteRecruitment,
  postInterviewProcess,
  getAllcandidate,
} = require("../../controllers/recruitment");
const { isSupAndSubAdmin } = require("../../middleware/access");

router.post("/", isSupAndSubAdmin, addRecruitment);
router.post("/reschedule", isSupAndSubAdmin, RescheduleInterview);
router.post("/changestatus", isSupAndSubAdmin, changeStatus);
router.get("/:candidateId", isSupAndSubAdmin, candidateDetail);
router.get("/", isSupAndSubAdmin, getAllcandidate);
router.delete("/:candidateId", isSupAndSubAdmin, deleteRecruitment);
router.post("/post-intervierw-process", isSupAndSubAdmin, postInterviewProcess);

module.exports = router;
