const router = require("express").Router();
const {
  addRecruitment,
  changeStatus,
  RescheduleInterview,
  candidateDetail,
  deleteRecruitment,
  postInterviewProcess,
  getAllcandidate,
  deleteMultipleInterviews,
} = require("../../controllers/recruitment");
const { downloadRecruitmentExcel } = require("../../controllers/excel");
const { isSupAndSubAdmin } = require("../../middleware/access");

router.post("/", isSupAndSubAdmin, addRecruitment);
router.post("/reschedule", isSupAndSubAdmin, RescheduleInterview);
router.post("/changestatus", isSupAndSubAdmin, changeStatus);
router.get("/:candidateId", isSupAndSubAdmin, candidateDetail);
router.get("/", isSupAndSubAdmin, getAllcandidate);
router.get("/download/excel", isSupAndSubAdmin, downloadRecruitmentExcel);
router.delete("/:candidateId", isSupAndSubAdmin, deleteRecruitment);
router.post("/post-intervierw-process", isSupAndSubAdmin, postInterviewProcess);
router.post(
  "/delete-multiple-candidate",
  isSupAndSubAdmin,
  deleteMultipleInterviews
);

module.exports = router;
