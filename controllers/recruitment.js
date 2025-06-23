const Recruitment = require("../model/hrms/recruitment");
const mailService = require("../mailService");
const { downloadRecruitmentExcel } = require("../controllers/excel");
const { changeStatusSchema } = require("../utils/validations");

const addRecruitment = async (req, res) => {
  try {
    const check_recruitment = await Recruitment.findOne({
      email: req.body.email,
    });
    if (check_recruitment) {
      return res.status(400).json({
        success: false,
        message: "Candidate detail already exist ",
        data: null,
      });
    } else {
      const date = new Date(req.body.date);

      // Format for a specific locale and options
      const formattedDate = date.toLocaleString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
        timeZoneName: "short", // Optional: shows time zone abbreviation
      });

      const htmlContent = `
  <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f6f8; padding: 40px;">
    <div style="max-width: 600px; margin: auto; background-color: #ffffff; border-radius: 12px; padding: 30px; box-shadow: 0 2px 12px rgba(0,0,0,0.08);">

      <div style="border-bottom: 2px solid #27ae60; padding-bottom: 12px; margin-bottom: 25px;">
        <h2 style="color: #2c3e50; font-size: 26px; margin: 0;">✅ Interview Scheduled</h2>
      </div>

      <p style="font-size: 16px; color: #333;">Hi <strong>${req.body.name}</strong>,</p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        We are pleased to inform you that your interview has been <strong style="color: #27ae60;">scheduled</strong>.
        Please find the interview details below:
      </p>

      <div style="background-color: #f0f4f8; padding: 18px; border-radius: 10px; margin: 25px 0;">
        <p style="margin: 0; font-weight: bold; color: #2c3e50;">📅 <span style="font-weight: normal;">Date & Time:</span></p>
        <p style="margin: 5px 0 15px 0; color: #555; font-size: 15px;">${formattedDate}</p>


      <p style="font-size: 15px; color: #555;">
        Please be prepared and reach out if you have any questions. We look forward to speaking with you.
      </p>

      <p style="margin-top: 35px; font-size: 14px; color: #999;">
        Best Regards,<br>
        <strong style="color: #2c3e50;">HR Team</strong><br>
        AX Property Real Estate Broker LLC
      </p>
    </div>
  </div>
`;
      const basic_Info = {
        name: req.body.name,
        lastName: req.body.lastName,
        email: req.body.email,
        mobile: req.body.mobile,
        qualification: req.body.qualification,
        realEstateExperience: req.body.realEstateExperience,
        askingSalary: req.body.askingsalary,
        referredBy: req.body.referredBy,
        designation: req.body.designation,
        interview: {
          scheduledBy: req.body.referredBy,
          interviewDatetime: req.body.date,
        },
        cv: {
          beforeInterview: req.body.beforeInterview,
          afterInterview: req.body.afterInterview,
        },
        progress: {
          updatedBy: req.user._id,
          date: req.body.date,
        },
      };
      const mailOptions = {
        from: process.env.SMTP_EMAIL,
        to: basic_Info.email,
        subject: "schedule Interview",
        html: htmlContent,
      };
      await mailService(mailOptions);
      const data = await Recruitment.create(basic_Info);
      return res.status(200).json({
        success: true,
        message: "candidate detail add succesfully ",
        data: data,
      });
    }
  } catch (error) {
    console.log("error:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};
const changeStatus = async (req, res) => {
  try {
    const { error, value } = changeStatusSchema.validate(req.body);
    if (error) {
      return res.status(400).json({
        success: false,
        message: error.details[0].message,
        data: null,
      });
    }
    const { candidateId } = req.query;
    const check_candidate = await Recruitment.findById(candidateId);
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
      remarks: req.body.remarks || `this candidate for ${req.body.newStatus}`,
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
    console.log("error", error);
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
      {
        $set: {
          "interview.scheduledBy": req.user._id,
          "interview.interviewDatetime": req.body.time,
          "interview.status": req.body.stage,
        },
        $push: { progress: progressData },
      },
      { new: true }
    );
    const date = new Date(req.body.time);
    const formattedDate = date.toLocaleString("en-US", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
      timeZoneName: "short", // Optional: shows time zone abbreviation
    });
    const htmlContent = `
  <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f4f6f8; padding: 40px;">
    <div style="max-width: 600px; margin: auto; background-color: #ffffff; border-radius: 10px; padding: 30px; box-shadow: 0 0 10px rgba(0,0,0,0.08);">
      <div style="border-bottom: 2px solid #3498db; padding-bottom: 10px; margin-bottom: 20px;">
        <h2 style="color: #2c3e50; font-size: 24px; margin: 0;">🔔 Interview Rescheduled Notification</h2>
      </div>

      <p style="font-size: 16px; color: #333;">Dear <strong>${
        check_candidate.name
      }</strong>,</p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        This is to inform you that your interview has been <strong style="color: #d35400;">rescheduled</strong>. Please see the updated details below:
      </p>

      <div style="background-color: #f9f9f9; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p style="margin: 0; font-weight: bold; color: #2c3e50;">📅 Date & Time:</p>
        <p style="margin: 5px 0 15px 0; color: #555;">${formattedDate}</p>

        <p style="margin: 0; font-weight: bold; color: #2c3e50;">📝 Remarks:</p>
        <p style="margin: 5px 0 0 0; color: #555;">${
          remarks || "No additional remarks."
        }</p>
      </div>

      <p style="font-size: 15px; color: #555;">
        If you have any questions or would like to further discuss the new schedule, feel free to reach out.
      </p>

      <p style="margin-top: 30px; font-size: 14px; color: #999;">
        Best Regards,<br>
        <strong style="color: #2c3e50;">HR Team</strong><br>
        AX Property Real Estate Broker LLC
      </p>
    </div>
  </div>
`;
    const mailOptions = {
      from: process.env.SMTP_EMAIL,
      to: check_candidate.email,
      subject: "Reschedule Interview",
      html: htmlContent,
    };
    await mailService(mailOptions);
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
    const candidateData = await Recruitment.findById(candidateId).populate([
      { path: "referredBy", select: "name lastName role " },
      {
        path: "offer.pnl",
        select: "name lastName role",
      },
      {
        path: "offer.reportingManager",
        select: "name lastName role",
      },
    ]);
    if (!candidateData) {
      return res.status(400).json({
        success: false,
        message: "Candidate details not found",
        data: null,
      });
    }

    return res.status(200).json({
      success: true,
      message: "Candidate detail found",
      data: candidateData,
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
    const { candidateId } = req.body;
    const check_candidate = await Recruitment.findById(candidateId);
    if (!check_candidate) {
      return res.status(500).json({
        success: false,
        message: "candidate detail are not found ",
        data: null,
      });
    }
    const offer = {
      salaryOffered: req.body.salaryOffered,
      offerAccepted: req.body.offerAccepted,
      joiningDate: req.body.joiningDate,
      reportingManager: req.body.reportingManager,
      pnl: req.body.pnl,
      remarks: req.body.remarks,
      offerLetter: req.body.offerLetter,
      cv: {
        afterInterview: req.body.afterInterview,
      },
    };
    const progress = {
      stage: "postInterview",
      updatedBy: req.user._id,
      date: new Date(),
      remarks: req.body.remarks || `this candidate for ${req.body.newStatus}`,
    };
    const updatedCandidate = await Recruitment.findByIdAndUpdate(
      candidateId,
      { $set: { offer: offer }, $push: { progress: progress } },
      { new: true }
    );
    return res.status(200).json({
      success: true,
      message: "post Interview add successfully ",
      data: updatedCandidate,
    });
  } catch (error) {
    console.log("error:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};

const getAllcandidate = async (req, res) => {
  try {
    const {
      limit = 20,
      search = "",
      sortBy = "createdAt",
      sortOrder = "desc",
      downloadExcel = "false",
    } = req.query;
    const page = parseInt(req.query.page) || 1;

    const orConditions = [];

    if (search) {
      const searchParts = search.trim().split(" ");
      if (searchParts.length > 1) {
        const firstNameRegex = { $regex: searchParts[0], $options: "i" };
        const lastNameRegex = {
          $regex: searchParts.slice(1).join(" "),
          $options: "i",
        };

        orConditions.push({
          $and: [{ name: firstNameRegex }, { lastName: lastNameRegex }],
        });
      } else {
        const searchRegex = { $regex: search, $options: "i" };
        orConditions.push(
          { name: searchRegex },
          { lastName: searchRegex },
          { email: searchRegex },
          { mobile: searchRegex }
        );
      }
    }

    const query = orConditions.length ? { $or: orConditions } : {};

    const sortField =
      sortBy === "interviewDate" ? "interview.interviewDatetime" : sortBy;
    const sortOptions = {};
    sortOptions[sortField] = sortOrder === "asc" ? 1 : -1;

    const totalItem = await Recruitment.countDocuments(query);
    const totalPages = Math.ceil(totalItem / limit);
    const currentPage = Number(page);
    const hasNext = currentPage < totalPages;
    const hasPrev = currentPage > 1;

    if (downloadExcel === "true") {
      return await downloadRecruitmentExcel(req, res);
    }

    const getAlldata = await Recruitment.find(query)
      .populate([
        { path: "referredBy", select: "name lastName role " },
        {
          path: "offer.pnl",
          select: "name lastName role",
        },
        {
          path: "offer.reportingManager",
          select: "name lastName role",
        },
      ])
      .skip((currentPage - 1) * limit)
      .limit(Number(limit))
      .sort(sortOptions);

    return res.status(200).json({
      success: true,
      message: "Candidate list retrieved successfully",
      data: getAlldata,
      pagination: {
        currentPage,
        hasNext,
        hasPrev,
        limit: Number(limit),
        next: hasNext ? currentPage + 1 : null,
        prev: hasPrev ? currentPage - 1 : null,
        pageCounter: currentPage,
        totalItem,
        totalPages,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};

const deleteMultipleInterviews = async (req, res) => {
  try {
    const { candidateIds } = req.body;

    if (!Array.isArray(candidateIds) || candidateIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide an array of interview IDs to delete.",
      });
    }

    const result = await Recruitment.deleteMany({
      _id: { $in: candidateIds },
    });

    return res.status(200).json({
      success: true,
      message: `interview deleted successfully.`,
      data: null,
    });
  } catch (error) {
    console.error("Error deleting interviews:", error);
    return res.status(500).json({
      success: false,
      message: "An error occurred while deleting interviews.",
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
  getAllcandidate,
  deleteMultipleInterviews,
};
