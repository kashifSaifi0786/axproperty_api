const Recruitment = require("../model/hrms/recruitment");
const mailService = require("../mailService");
const { downloadRecruitmentExcel } = require("../controllers/excel");
const { changeStatusSchema } = require("../utils/validations");
const { dayjs } = require("../utils/commonMethod");
const { designationObj } = require("../utils/menuItems");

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
      const date = dayjs(req.body.date);

      const htmlContent = `
  
    <div style="max-width: 600px; margin: auto; background-color: #ffffff; border-radius: 12px; padding: 30px; box-shadow: 0 2px 12px rgba(0,0,0,0.08);">

      <div style="border-bottom: 2px solid #2f80ed; padding-bottom: 12px; margin-bottom: 25px;">
        <h2 style="color: #2c3e50; font-size: 26px; margin: 0;">📩 Interview Invitation</h2>
      </div>

      <p style="font-size: 16px; color: #333;">Dear <strong>${
        req.body.name
      }</strong>,</p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        Greetings from <strong>AX Premium Properties</strong>!
        <br><br>
        Thank you for your interest in joining our team. We were impressed by your background and would like to invite you for an interview to further discuss your qualifications and the opportunity with us.
      </p>

      <div style="background-color: #f0f4f8; padding: 18px; border-radius: 10px; margin: 25px 0;">
        <p style="margin: 0; font-weight: bold; color: #2c3e50;">📌 <span style="font-weight: normal;">Interview Details:</span></p>
        <p style="margin: 10px 0 5px; font-size: 15px; color: #555;"><strong>Position:</strong> ${
          designationObj[req.body.designation]
        }</p>
        <p style="margin: 5px 0; font-size: 15px; color: #555;"><strong>Date:</strong> ${date.format(
          "DD/MM/YYYY"
        )}</p>
        <p style="margin: 5px 0 10px; font-size: 15px; color: #555;"><strong>Time:</strong> ${date.format(
          "hh:mm A"
        )}</p>
        <p style="margin: 10px 0 0; font-size: 15px; color: #555;">
          <strong>Location:</strong> AX Premium Properties Office, Office #108, Real Estate International Building, Al Quoz Dubai
          <br>
          <a href="https://maps.app.goo.gl/PZL5SrnzR2HqTasr7" style="color: #2f80ed; text-decoration: none;" target="_blank">📍 View on Google Maps</a>
        </p>
      </div>

      <p style="font-size: 15px; color: #555;">
        Please reply to this email to confirm your availability.
        <br>
        If you require any changes to the proposed schedule or need further details, feel free to reach out.
      </p>

      <p style="font-size: 15px; color: #555;">
        We look forward to meeting you and exploring the potential of having you on our team.
      </p>

      <p style="margin-top: 35px; font-size: 14px; color: #999;">
        Best regards,<br>
        <strong style="color: #2c3e50;">HR Department</strong><br>
        AX Premium Properties<br>
        <a href="mailto:recruiter@axproperties.ae" style="color: #2f80ed; text-decoration: none;">recruiter@axproperties.ae</a><br>
        <a href="https://www.axproperty.com" style="color: #2f80ed; text-decoration: none;">www.axproperty.com</a>
      </p>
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
          date: date.toDate(),
        },
      };
      const mailOptions = {
        from: process.env.SMTP_EMAIL,
        to: basic_Info.email,
        subject: "Interview Invitation – AX Premium Properties",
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

    await selectionRejMail(updatedCandidate);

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

const selectionRejMail = async (candidate) => {
  try {
    if (candidate.interview.status === "selected") {
      const htmlContent = `
    <div style="max-width: 600px; margin: auto; background-color: #ffffff; border-radius: 10px; padding: 30px; box-shadow: 0 0 10px rgba(0,0,0,0.08);">

      <div style="border-bottom: 2px solid #27ae60; padding-bottom: 10px; margin-bottom: 20px;">
        <h2 style="color: #2c3e50; font-size: 24px; margin: 0;">🎉 Congratulations! You're Selected</h2>
      </div>

      <p style="font-size: 16px; color: #333;">Dear <strong>${
        candidate.name
      }</strong>,</p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        Greetings from <strong>AX Premium Properties</strong>!<br><br>
        We are pleased to inform you that after careful evaluation of your interview and profile, 
        you have been <strong style="color: #27ae60;">selected</strong> for the position of 
        <strong>${designationObj[candidate.designation]}</strong> with our team.
      </p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        We were impressed by your skills, experience, and professionalism, and we believe you will be a valuable addition to AX Premium Properties.
      </p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        Our HR team will be reaching out to you shortly with the details regarding your 
        <strong>offer letter</strong>, <strong>onboarding process</strong>, and 
        <strong>documentation requirements</strong>.
      </p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        In the meantime, if you have any questions or need further clarification, feel free to reach out to us.
      </p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        We look forward to welcoming you aboard and working together towards shared success.
      </p>

      <p style="margin-top: 30px; font-size: 14px; color: #999;">
        Warm regards,<br>
        <strong style="color: #2c3e50;">HR Department</strong><br>
        AX Premium Properties<br>
        <a href="mailto:recruiter@axproperties.ae" style="color: #2f80ed; text-decoration: none;">recruiter@axproperties.ae</a><br>
        <a href="https://www.axproperty.com" target="_blank" style="color: #2f80ed; text-decoration: none;">www.axproperty.com</a>
      </p>
    </div>
`;

      const mailOptions = {
        from: process.env.SMTP_EMAIL,
        to: candidate.email,
        subject: `Congratulations – You’ve Been Selected at AX Premium Properties`,
        html: htmlContent,
      };
      await mailService(mailOptions);
    } else if (candidate.interview.status === "rejected") {
      const htmlContent = `
        <div style="max-width: 600px; margin: auto; background-color: #ffffff; border-radius: 10px; padding: 30px; box-shadow: 0 0 10px rgba(0,0,0,0.08);">
          
          <div style="border-bottom: 2px solid #c0392b; padding-bottom: 10px; margin-bottom: 20px;">
            <h2 style="color: #c0392b; font-size: 24px; margin: 0;">📬 Application Update</h2>
          </div>
    
          <p style="font-size: 16px; color: #333;">Dear <strong>${
            candidate.name
          }</strong>,</p>
    
          <p style="font-size: 16px; color: #333;">
            Thank you for taking the time to interview with AX Premium Properties and for your interest in joining our team.
          </p>
    
          <p style="font-size: 16px; color: #333;">
            We truly appreciate the effort you put into the selection process and enjoyed learning more about your background and experience.
          </p>
    
          <p style="font-size: 16px; color: #333;">
            After careful consideration, we regret to inform you that we will not be moving forward with your application for the <strong>${
              designationObj[candidate.designation]
            }</strong> role at this time.
          </p>
    
          <p style="font-size: 16px; color: #333;">
            Please know that this decision was not easy, as we had many strong candidates, and your profile was certainly impressive. We will keep your details on file for future opportunities that may better align with your skills and experience.
          </p>
    
          <p style="font-size: 16px; color: #333;">
            We sincerely wish you continued success in your professional journey and thank you again for considering AX Premium Properties as a potential employer.
          </p>
    
          <p style="font-size: 16px; color: #333; margin-top: 30px;">Warm regards,</p>
    
          <p style="font-size: 16px; color: #333; line-height: 1.6;">
            HR Department<br />
            <strong>AX Premium Properties</strong><br />
            📞 +971 55 627 2296<br />
            📧 <a href="mailto:recruiter@axproperties.ae" style="color: #2980b9;">recruiter@axproperties.ae</a><br />
            🌐 <a href="https://www.axproperty.com" target="_blank" style="color: #2980b9;">www.axproperty.com</a>
          </p>
        </div>
    `;

      const mailOptions = {
        from: process.env.SMTP_EMAIL,
        to: candidate.email,
        subject: `Thank You for Interviewing with AX Premium Properties`,
        html: htmlContent,
      };
      await mailService(mailOptions);
    }
  } catch (error) {
    console.error("Error on interview mail: ", error);
  }
};
const RescheduleInterview = async (req, res) => {
  try {
    const { candidateId, stage = "reschedule", time, remarks } = req.body;

    const check_candidate = await Recruitment.findById(candidateId);
    if (!check_candidate) {
      return res.status(400).json({
        success: false,
        message: "Candidate details not found",
        data: null,
      });
    }

    const date = dayjs(req.body.time);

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
          "interview.interviewDatetime": date.toDate(),
          "interview.status": req.body.stage,
        },
        $push: { progress: progressData },
      },
      { new: true }
    );

    const htmlContent = `
    <div style="max-width: 600px; margin: auto; background-color: #ffffff; border-radius: 10px; padding: 30px; box-shadow: 0 0 10px rgba(0,0,0,0.08);">
      
      <div style="border-bottom: 2px solid #e67e22; padding-bottom: 10px; margin-bottom: 20px;">
        <h2 style="color: #2c3e50; font-size: 24px; margin: 0;">🔔 Interview Rescheduled</h2>
      </div>

      <p style="font-size: 16px; color: #333;">Dear <strong>${
        updatedCandidate.name
      }</strong>,</p>

      <p style="font-size: 15px; color: #555; line-height: 1.6;">
        Greetings from <strong>AX Premium Properties</strong>!<br><br>
        We hope this message finds you well. We would like to inform you that your interview has been 
        <strong style="color: #e67e22;">rescheduled</strong>, and we appreciate your flexibility and continued interest in joining our team.
      </p>

      <div style="background-color: #f9f9f9; padding: 18px; border-radius: 8px; margin: 25px 0;">
        <p style="margin: 0; font-weight: bold; color: #2c3e50;">📌 Updated Interview Details:</p>
        <p style="margin: 10px 0 5px; font-size: 15px; color: #555;"><strong>Position:</strong> ${
          designationObj[updatedCandidate.designation]
        }</p>
        <p style="margin: 5px 0; font-size: 15px; color: #555;"><strong>New Date:</strong> ${date.format(
          "DD/MM/YYYY"
        )}</p>
        <p style="margin: 5px 0 10px; font-size: 15px; color: #555;"><strong>New Time:</strong> ${date.format(
          "hh:mm A"
        )}</p>
        <p style="margin: 10px 0 0; font-size: 15px; color: #555;">
          <strong>Location:</strong> AX Premium Properties Office, Office #108, Real Estate International Building, Al Quoz Dubai
          <br>
          <a href="https://maps.app.goo.gl/PZL5SrnzR2HqTasr7" style="color: #2f80ed; text-decoration: none;" target="_blank">📍 View on Google Maps</a>
        </p>
      </div>

      ${
        remarks
          ? `<p style="font-size: 15px; color: #555;"><strong>Remarks:</strong> ${remarks}</p>`
          : ""
      }

      <p style="font-size: 15px; color: #555;">
        Kindly reply to this email to confirm your availability for the new schedule. If you have any questions or need to propose an alternate time, feel free to let us know — we’ll be happy to accommodate.
      </p>

      <p style="font-size: 15px; color: #555;">
        We look forward to speaking with you and learning more about your potential fit with our dynamic team.
      </p>

      <p style="margin-top: 30px; font-size: 14px; color: #999;">
        Warm regards,<br>
        <strong style="color: #2c3e50;">HR Department</strong><br>
        AX Premium Properties<br>
        <a href="mailto:recruiter@axproperties.ae" style="color: #2f80ed; text-decoration: none;">recruiter@axproperties.ae</a><br>
        <a href="https://www.axproperty.com" style="color: #2f80ed; text-decoration: none;">www.axproperty.com</a>
      </p>
    </div>
`;

    const mailOptions = {
      from: process.env.SMTP_EMAIL,
      to: check_candidate.email,
      subject: "Interview Rescheduling – AX Premium Properties",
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
