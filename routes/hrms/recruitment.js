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
const {
  isSupAndSubAdmin,
  permissionAccess,
  verifyToken,
} = require("../../middleware/access");

router.post(
  "/",
  [verifyToken, permissionAccess("Recruitment", "scheduleInterview")],
  addRecruitment
);
router.post(
  "/reschedule",
  [verifyToken, permissionAccess("Recruitment", "scheduleInterview")],
  RescheduleInterview
);
router.post("/changestatus", isSupAndSubAdmin, changeStatus);
router.get(
  "/:candidateId",
  [verifyToken, permissionAccess("Recruitment", "viewInterviewReports")],
  candidateDetail
);
router.get("/", isSupAndSubAdmin, getAllcandidate);
router.get("/download/excel", isSupAndSubAdmin, downloadRecruitmentExcel);
router.delete("/:candidateId", isSupAndSubAdmin, deleteRecruitment);
router.post("/post-intervierw-process", isSupAndSubAdmin, postInterviewProcess);
router.post(
  "/delete-multiple-candidate",
  [verifyToken, permissionAccess("Recruitment", "delete")],
  deleteMultipleInterviews
);

module.exports = router;
