const Recruitment = require("../model/hrms/recruitment");

const addRecruitment = async (req, res) => {
  try {
    const check_recruitment = await Recruitment.findOne({
      name: req.body.name,
    });
    if (check_recruitment) {
      return res.status(400).json({
        success: false,
        message: "Candidate detail already exist ",
        data: null,
      });
    } else {
      const basic_Info = {
        name: req.body.name,
        email: req.body.email,
        mobile: req.body.mobile,
        qualification: req.body.qualification,
        realEstateExperience: req.body.realEstateExperience,
        askingSalary: req.body.askingsalary,
        referredBy: req.body.referredBy,
        interview: {
          scheduledBy: req.body.referredBy,
          interviewDatetime: req.body.date,
        },
        cv: {
          beforeInterview: req.body.beforeInterview,
          afterInterview: req.body.afterInterview,
        },
        progress: {
          updatedBy: req.body.referredBy,
          date: req.body.date,
        },
      };
      const data = await Recruitment.create(basic_Info);
      return res.status(200).json({
        success: false,
        message: "candidate detail add succesfully ",
        data: data,
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};
const changeStatus = async (req, res) => {
  try {
    const { candidateId } = req.params;
    const check_candidate = await Recruitment.findOne(candidateId);
    if (!check_candidate) {
      return res.status(400).json({
        success: false,
        message: "candidate are not found ",
        data: null,
      });
    }
    const progressData = {
      stage: req.body.newStatus,
      updatedBy: req.user._id,
      date: new Date(),
      remarks: `this candidate for ${newStatus}`,
    };
    const updatedCandidate = await Recruitment.findByIdAndUpdate(
      { _id: check_candidate._id },
      {
        $set: { "interview.status": req.body.newStatus },
        $push: { progress: progressData },
      },
      { new: true }
    );
    return res.status(200).json({
      success: true,
      message: "Status changes successfully",
      data: updatedCandidate,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};
const RescheduleInterview = async (req, res) => {
  try {
    const { candidateId, stage, time, remarks } = req.body;

    const check_candidate = await Recruitment.findById(candidateId);
    if (!check_candidate) {
      return res.status(400).json({
        success: false,
        message: "Candidate details not found",
        data: null,
      });
    }
    const progressData = {
      stage,
      updatedBy: req.user._id,
      date: time,
      remarks,
    };
    const updatedCandidate = await Recruitment.findByIdAndUpdate(
      candidateId,
      { $push: { progress: progressData } },
      { new: true }
    );
    return res.status(200).json({
      success: true,
      message: "Interview rescheduled successfully",
      data: updatedCandidate,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};

const candidateDetail = async (req, res) => {
  try {
    const { candidateId } = req.params;
    const check_candidate = await Recruitment.findById(candidateId);
    if (!check_candidate) {
      return res.status(400).json({
        success: false,
        message: "Candidate details not found",
        data: null,
      });
    }
    return res.status(200).json({
      success: true,
      message: "Candidate detail found",
      data: check_candidate,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};

const deleteRecruitment = async (req, res) => {
  try {
    const { candidateId } = req.params;
    const check_candidate = await Recruitment.findById(candidateId);
    if (!check_candidate) {
      return res.status(400).json({
        success: false,
        message: "Candidate details not found.",
        data: null,
      });
    }
    await Recruitment.findByIdAndDelete(candidateId);
    return res.status(200).json({
      success: true,
      message: "Candidate deleted successfully.",
      data: null,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};
const postInterviewProcess = async (req, res) => {
  try {
    const check_candidate = await Recruitment.findOne({ candidateId });
    if (!check_candidate) {
      return res.status(500).json({
        success: false,
        message: "candidate  detail are not found ",
        data: null,
      });
    }
    const offer = {
      salaryOffered: req.body.salaryOffered,
      offerAccepted: req.body.offerAccepted,
      joiningDate: req.body.joiningDate,
      designation: req.body.designation,
      reportingManager: req.body.reportingManager,
      pnl: req.body.pnl,
      remarks: req.body.remarks,
    };
    const updatedCandidate = await Recruitment.findByIdAndUpdate(
      candidateId,
      { $push: { offer: offer } },
      { new: true }
    );
    return res.status(200).json({
      success: true,
      message: "post Interview add successfully ",
      data: updatedCandidate,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};
module.exports = {
  addRecruitment,
  changeStatus,
  RescheduleInterview,
  candidateDetail,
  deleteRecruitment,
  postInterviewProcess,
};
