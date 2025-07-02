const Lead = require("../model/lead");
const User = require("../model/user");
const Recruitment = require("../model/hrms/recruitment");
const exceljs = require("exceljs");
const path = require("path");
const fs = require("fs");
const {
  leadTypeObj,
  statusObj,
  selfObj,
  userTypes,
  leadStatus,
  bookingEntryStatusObj,
  paymentModeObj,
  activeStatusObj,
  buisnessObj,
} = require("../utils/menuItems");
const { formatDate, formatTime } = require("../utils/commonMethod");
const { pipeline } = require("nodemailer/lib/xoauth2");
const booking = require("../model/booking");
const Team = require("../model/team");
const Developer = require("../model/developers");
const leadExcel = async (pipeline = [], res) => {
  try {
    //Pipeline
    // Lookup Team Details for the Assigned Agent
    pipeline.push({
      $lookup: {
        from: "teams",
        let: { agentId: "$assign._id" }, // Get the assigned agent's ID
        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $eq: ["$srManager", "$$agentId"] },
                  { $eq: ["$manager", "$$agentId"] },
                  { $eq: ["$assistantManager", "$$agentId"] },
                  { $eq: ["$teamLead", "$$agentId"] },
                  { $in: ["$$agentId", "$agents"] },
                ],
              },
            },
          },
          { $limit: 1 },
        ],
        as: "teamDetails",
      },
    });

    // Unwind the team details to simplify response structure
    pipeline.push({
      $unwind: {
        path: "$teamDetails",
        preserveNullAndEmptyArrays: true, // Keep leads even if they are unassigned
      },
    });

    pipeline.push(
      {
        $lookup: {
          from: "users",

          let: { srManagerId: "$teamDetails.srManager" },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", "$$srManagerId"] } } },
            { $project: { name: 1, role: 1, lastName: 1 } },
          ],
          //   foreignField: "_id",
          as: "srManagerDetails",
        },
      },
      {
        $unwind: {
          path: "$srManagerDetails",
          preserveNullAndEmptyArrays: true,
        },
      },
      // Lookup for manager
      {
        $lookup: {
          from: "users",
          let: { managerId: "$teamDetails.manager" },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", "$$managerId"] } } },
            { $project: { name: 1, role: 1, lastName: 1 } },
          ],
          as: "managerDetails",
        },
      },
      {
        $unwind: {
          path: "$managerDetails",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: "users",
          let: { teamLeadId: "$teamDetails.teamLead" },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", "$$teamLeadId"] } } },
            { $project: { name: 1, role: 1, lastName: 1 } },
          ],
          as: "teamLeadDetails",
        },
      },
      {
        $unwind: {
          path: "$teamLeadDetails",
          preserveNullAndEmptyArrays: true,
        },
      }
    );
    let num = 1;
    //Excel sheet defined
    const workbook = new exceljs.Workbook();
    const worksheet = workbook.addWorksheet("Leads");
    worksheet.columns = [
      { header: "Source", key: "source", width: 30 },
      { header: "Project", key: "name", width: 30 },
      { header: "Client Name", key: "clientName", width: 30 },
      { header: "Client Mobile", key: "clientMobile", width: 30 },
      { header: "Client Email", key: "clientEmail", width: 30 },
      { header: "Type", key: "type", width: 15 },
      { header: "Whatsapp Link", key: "whatsapp", width: 30 },
      { header: "Status", key: "status", width: 30 },
      { header: "Self", key: "self", width: 30 },
      { header: "Assigned", key: leadStatus.assign, width: 30 },
      { header: "Assigned At", key: "assignedAt", width: 30 },
      { header: "Created At", key: "createdAt", width: 30 },
      { header: "Last Update", key: "updatedAt", width: 30 },
      { header: "Team", key: "team", width: 30 },
      { header: "Comments", key: "comments", width: 30 },
    ];
    const cursor = Lead.aggregate(pipeline).cursor({
      batchSize: 1000,
    });

    await cursor.eachAsync((doc) => {
      let assign = doc.assign || {};

      let teamText = `Sr Manager: ${
        doc?.srManagerDetails?.name || ""
      }\n Manager: ${doc?.managerDetails?.name || ""}\n Team Lead: ${
        doc?.teamLeadDetails?.name || ""
      }`;

      worksheet.addRow({
        source: doc.source,
        name: doc.name,
        clientName: doc.clientName,
        clientMobile: doc.clientMobile,
        clientEmail: doc.clientEmail,
        type: leadTypeObj[doc.type],
        whatsapp: doc.whatsapp,
        status: statusObj[doc.status],
        self: selfObj[doc.self],
        assign: `${assign?.name} (${userTypes[assign?.role]})`,
        assignedAt: doc?.assignedAt
          ? `${formatDate(doc.assignedAt)} ${formatTime(doc.assignedAt)}`
          : "-",
        createdAt: `${formatDate(doc.createdAt)} ${formatTime(doc.createdAt)}`,
        updatedAt: `${formatDate(doc.updatedAt)} ${formatTime(doc.updatedAt)}`,
        team: teamText,
        comments: doc.comments,
      });
      num++;
    });

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", "attachment; filename=leads.xlsx");
    workbook.xlsx.write(res).then(() => {
      res.end();
    });
    return;
  } catch (err) {
    console.log("Download excel error:", JSON.stringify(err, null, 1));
    console.log("Download excel error:", err);
  }
};
// Auto generate USers Excel file for the GET API--------------------------

const userExcel = async (users = [], res) => {
  // try {

  //   router.get("/download-users", async (req, res) => {
  try {
    // Fetch all users from MongoDB
    // const users = await User.aggregate(pipeline);

    // Create a new Excel Workbook
    const workbook = new exceljs.Workbook();
    const worksheet = workbook.addWorksheet("Users");

    // Define Excel Column Headers
    worksheet.columns = [
      { header: "Name", key: "name", width: 20 },
      { header: "Role", key: "role", width: 15 },
      { header: "Mobile", key: "mobile", width: 15 },
      { header: "Email Address", key: "email", width: 25 },
      { header: "Date of Birth", key: "dob", width: 15 },
      { header: "Date of Joining", key: "doj", width: 15 },
      { header: "Salary", key: "salary", width: 15 },
      { header: "Biometric Code", key: "biometricCode", width: 15 },
      { header: "Active Status", key: "activeStatus", width: 15 },
      { header: "Current Address", key: "currentAddress", width: 30 },
      { header: "Current City", key: "currentCity", width: 15 },
      { header: "Current Country", key: "currentCountry", width: 15 },
      { header: "Post Code", key: "currentPostCode", width: 10 },
      { header: "Permanent Address", key: "permanentAddress", width: 30 },
      { header: "Permanent City", key: "permanentCity", width: 15 },
      { header: "Permanent Country", key: "permanentCountry", width: 15 },
      { header: "Post Code", key: "permanentPostCode", width: 10 },
      { header: "Bank Name", key: "bankName", width: 20 },
      { header: "Name on Bank Account", key: "bankAccountName", width: 20 },
      { header: "IBAN", key: "iban", width: 20 },
      { header: "Account Number", key: "accountNumber", width: 20 },
      {
        header: "Emergency Contact Name",
        key: "emergencyContactName",
        width: 20,
      },
      {
        header: "Emergency Contact Mobile",
        key: "emergencyContactMobile",
        width: 15,
      },
      {
        header: "Emergency Contact Relation",
        key: "emergencyContactRelation",
        width: 15,
      },
      { header: "Passport #", key: "passportNumber", width: 15 },
      { header: "Issue Date", key: "issueDate", width: 15 },
      { header: "Expiry Date", key: "expiryDate", width: 15 },
      { header: "Visa Type", key: "visaType", width: 15 },
      { header: "Visa Expiry Date", key: "visaExpiryDate", width: 15 },
      { header: "Device ID", key: "deviceId", width: 15 },
    ];
    console.log(typeof userTypes);
    // Add Data to Excel Rows
    users.forEach((user) => {
      worksheet.addRow({
        name: user.name,
        role: userTypes[user.role],
        mobile: user.mobile,
        email: user.email,
        dob: formatDate(user.DOB),
        doj: formatDate(user.dateOfJoining),
        salary: user.salary,
        biometricCode: user.empCode,
        activeStatus: activeStatusObj[user.activeStatus],
        currentAddress: user.currentAddress?.currentAdd,
        currentCity: user.currentAddress?.currentCity,
        currentCountry: user.currentAddress?.currentCountry,
        currentPostCode: user.currentAddress?.currentPostCode,
        permanentAddress: user.permAddress?.permAdd,
        permanentCity: user.permAddress?.permCity,
        permanentCountry: user.permAddress?.permCountry,
        permanentPostCode: user.permAddress?.permPostCode,
        bankName: user.bankDetails?.bankName,
        bankAccountName: user.bankDetails?.nameOnBank,
        iban: user.bankDetails?.sortCode,
        accountNumber: user.bankDetails?.accountNumber,
        emergencyContactName: user.emergency?.egcName,
        emergencyContactMobile: user.emergency?.egcMobile,
        emergencyContactRelation: user.emergency?.egcRelation,
        passportNumber: user.passport?.passNumber,
        issueDate: formatDate(user.passport?.passDateOfIssue),
        expiryDate: formatDate(user.passport?.passExpiry),
        visaType: user.visa?.vType,
        visaExpiryDate: formatDate(user.visa?.vExpiry),
        deviceId: user.deviceId,
      });
    });

    // Set Headers for File Download
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", "attachment; filename=users.xlsx");

    // Send the Excel File as Response
    await workbook.xlsx.write(res);
    res.end();
  } catch (err) {
    console.error("Error generating Excel:", err);
    res.status(500).json({ message: "Server error" });
  }
  // });
  // } catch (err) { }
};
const bookingExcel = async (pipeline = [], res) => {
  try {
    pipeline.push({
      $lookup: {
        from: "teams",
        let: {
          agentIds: {
            $ifNull: [
              { $map: { input: "$agents", as: "agent", in: "$$agent._id" } },
              [],
            ],
          },
        },

        pipeline: [
          {
            $match: {
              $expr: {
                $or: [
                  { $in: ["$srManager", "$$agentIds"] },
                  { $in: ["$manager", "$$agentIds"] },
                  { $in: ["$assistantManager", "$$agentIds"] },
                  { $in: ["$teamLead", "$$agentIds"] },
                  {
                    $gt: [
                      {
                        $size: {
                          $setIntersection: [
                            "$$agentIds",
                            { $ifNull: ["$agents", []] },
                          ],
                        },
                      },
                      0,
                    ],
                  },
                ],
              },
            },
          },
          {
            $lookup: {
              from: "users",
              localField: "srManager",
              foreignField: "_id",
              as: "srManagerDetails",
            },
          },
          {
            $lookup: {
              from: "users",
              localField: "manager",
              foreignField: "_id",
              as: "managerDetails",
            },
          },
          {
            $lookup: {
              from: "users",
              localField: "assistantManager",
              foreignField: "_id",
              as: "assistantManagerDetails",
            },
          },
          {
            $lookup: {
              from: "users",
              localField: "teamLead",
              foreignField: "_id",
              as: "teamLeadDetails",
            },
          },
          {
            $project: {
              _id: 1,
              name: 1,
              srManager: {
                $ifNull: [
                  { $arrayElemAt: ["$srManagerDetails.name", 0] },
                  null,
                ],
              },
              manager: {
                $ifNull: [{ $arrayElemAt: ["$managerDetails.name", 0] }, null],
              },
              assistantManager: {
                $ifNull: [
                  { $arrayElemAt: ["$assistantManagerDetails.name", 0] },
                  null,
                ],
              },
              teamLead: {
                $ifNull: [{ $arrayElemAt: ["$teamLeadDetails.name", 0] }, null],
              },
              agents: 1,
            },
          },
        ],
        as: "agentTeamDetails",
      },
    });

    // Lookup for Developer
    pipeline.push(
      {
        $lookup: {
          from: "developers",
          localField: "developer",
          foreignField: "_id",
          as: "developerDetails",
        },
      },
      {
        $unwind: {
          path: "$developerDetails",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $addFields: {
          developerName: { $ifNull: ["$developerDetails.name", ""] },
        },
      }
    );

    let num = 1;

    // Excel Workbook & Worksheet Setup
    const workbook = new exceljs.Workbook();
    const worksheet = workbook.addWorksheet("Bookings");

    worksheet.columns = [
      { header: "Closure Status", key: "entityStatus", width: 30 },
      { header: "Date of Closure / Booking Date", key: "date", width: 30 },
      { header: "PNL / Managers", key: "manager", width: 30 },
      { header: "AM", key: "am", width: 30 },
      { header: "Team Leaders", key: "teamLead", width: 15 },
      { header: "Agent", key: "agent", width: 30 },
      { header: "RM", key: "rm", width: 30 },
      { header: "Name of Customer", key: "clientName", width: 30 },
      { header: "Date of Birth", key: "dateOfBirth", width: 30 },
      { header: "Passport No", key: "passport", width: 30 },
      { header: "Developer", key: "developer", width: 30 },
      { header: "Project Name", key: "projectName", width: 30 },
      { header: "Payment Plan", key: "paymentPlan", width: 30 },
      { header: "Type of Property", key: "typeOfProperty", width: 30 },
      { header: "Unit No", key: "unit", width: 30 },
      { header: "Super Area", key: "areaSQFT", width: 30 },
      { header: "Value of Property", key: "total", width: 30 },
      { header: "Slab %", key: "commissionPerc", width: 30 },
      { header: "Client Loyalty", key: "clientLoyalty", width: 30 },
      { header: "Business Status", key: "businessStatus", width: 30 },
      { header: "self", key: "self", width: 30 },
      {
        header: "Slab % (after discount)",
        key: "netRevenueAfterDis",
        width: 30,
      },
      { header: "Gross Revenue", key: "commission", width: 30 },
      { header: "Net Revenue", key: "netRevenue", width: 30 },
      { header: "Booking Status / Remarks", key: "remarks", width: 30 },
      { header: "Mode of Payment", key: "paymentMode", width: 30 },
      { header: "Email ID", key: "clientEmail", width: 30 },
      { header: "Contact Details", key: "clientMobile", width: 30 },
      { header: "Source of Closure", key: "source", width: 30 },
      { header: "Address", key: "address", width: 30 },
      { header: "Commission Distribution", key: "Team_Details", width: 60 },
      { header: "Team Details", key: "distribute", width: 180 },
    ];

    // Process Pipeline Data
    const cursor = booking.aggregate(pipeline).cursor({ batchSize: 1000 });
    console.log("cursor aaya kya ", cursor);

    await cursor.eachAsync((doc) => {
      let assign = doc.assign || {};

      if (doc.agents?.length > 0) {
        // console.log(doc.agentTeamDetails);
      }
      let Team_Details = (doc.agents || [])
        .map((ag) => {
          let hierarchyDetails = {
            srManager: "N/A",
            manager: "N/A",
            assistantManager: "N/A",
            teamLead: "N/A",
            team: "No Team Assigned",
          };

          console.log("docdata", doc.agentTeamDetails, ag);

          // Find the team where this agent belongs
          let teamDetails = doc.agentTeamDetails?.find((team) =>
            team.agents?.some((agentId) => String(agentId) === String(ag._id))
          );

          console.log("Found Team Details:", teamDetails);

          if (teamDetails) {
            Object.assign(hierarchyDetails, {
              team: teamDetails.name || hierarchyDetails.team,
              teamLead: teamDetails.teamLead || hierarchyDetails.teamLead,
            });
          }

          return `${ag.name} : ${ag.commission}(${ag.commissionPerc}%) \n`;
        })
        .join("\n"); // Joins all agent details into a single formatted string

      console.log(Team_Details);

      let distribute = (doc.agents || [])
        .map((ag) => {
          let hierarchyDetails = {
            srManager: "N/A",
            manager: "N/A",
            assistantManager: "N/A",
            teamLead: "N/A",
            team: "No Team Assigned",
          };

          console.log("docdata", doc.agentTeamDetails, ag);

          // Find the team where this agent belongs
          let teamDetails = doc.agentTeamDetails?.find((team) =>
            team.agents?.some((agentId) => String(agentId) === String(ag._id))
          );

          console.log("Found Team Details:", teamDetails);

          if (teamDetails) {
            Object.assign(hierarchyDetails, {
              team: teamDetails.name || hierarchyDetails.team,
              srManager: teamDetails.srManager || hierarchyDetails.srManager,
              manager: teamDetails.manager || hierarchyDetails.manager,
              assistantManager:
                teamDetails.assistantManager ||
                hierarchyDetails.assistantManager,
              teamLead: teamDetails.teamLead || hierarchyDetails.teamLead,
            });
          }

          return `
      ${ag.name} :${ag.commission}
      Team: ${hierarchyDetails.team}
      Sr. Manager: ${hierarchyDetails.srManager}
      Manager: ${hierarchyDetails.manager}
      Assistant Manager: ${hierarchyDetails.assistantManager}
      Team Lead: ${hierarchyDetails.teamLead}\n
     
      ----- `;
        })
        .join("\n");

      let netRevenue =
        doc.commission - (doc.clientLoyalty ?? 0) - (doc.brokerReferral ?? 0);
      let netRevenueAfterDis = doc.total ? (netRevenue / doc.total) * 100 : 0;

      worksheet.addRow({
        entityStatus: bookingEntryStatusObj[doc.inputStatus] || "",
        date: `${formatDate(doc.date)} ${formatTime(doc.date)}`,
        manager: doc.managerDetails?.name || "",
        am: doc.teamDetails?.assistantManager || "",
        teamLead: doc.teamLeadDetails?.name || "",
        agent: assign?.name || "",
        rm: doc.relationshipManager || "",
        clientName: doc.clientName || doc.lead?.clientName || "",
        dateOfBirth: formatDate(doc.dateOfBirth),
        passport: doc.passportNumber || "",
        developer: doc.developerName || "",
        projectName: doc.projectName || "",
        paymentPlan: doc.paymentPlan || "",
        typeOfProperty: doc.typeOfProperty || "",
        unit: doc.unit || "",
        areaSQFT: doc.areaSQFT || "",
        total: doc.total || 0,
        commissionPerc: doc.commissionPerc || 0,
        clientLoyalty: doc.clientLoyalty || 0,
        businessStatus:
          buisnessObj[doc.businessStatus] || doc.businessStatus || "",
        self: doc.lead?.self ? "Yes" : "",
        netRevenueAfterDis: netRevenueAfterDis.toFixed(2),
        commission: doc.commission || 0,
        netRevenue: netRevenue.toFixed(2),
        remarks: doc.remarks || "",
        paymentMode: paymentModeObj[doc.paymentMode] || "",
        clientEmail: doc.clientEmail || doc.lead?.clientEmail || "",
        clientMobile: doc.clientMobile || doc.lead?.clientMobile || "",
        source: leadTypeObj[doc.type] || "",
        address: doc.address || "",
        distribute: distribute,
        Team_Details: Team_Details,
      });

      num++;
    });

    res.setHeader("Content-Disposition", "attachment; filename=Bookings.xlsx");
    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error(error);
    res.status(500).send("Error generating Excel file");
  }
};

const downloadRecruitmentExcel = async (req, res) => {
  try {
    const candidates = await Recruitment.find()
      .populate([
        { path: "referredBy", select: "name lastName" },
        { path: "interview.scheduledBy", select: "name lastName" },
        { path: "offer.reportingManager", select: "name lastName " },
      ])
      .lean();

    if (!candidates.length) {
      return res
        .status(404)
        .json({ success: false, message: "No candidates found" });
    }

    const workbook = new exceljs.Workbook();
    const worksheet = workbook.addWorksheet("Recruitment");

    worksheet.columns = [
      { header: "Name", key: "name", width: 20 },
      { header: "Last Name", key: "lastName", width: 20 },
      { header: "Email", key: "email", width: 30 },
      { header: "Mobile", key: "mobile", width: 20 },
      { header: "Qualification", key: "qualification", width: 20 },
      { header: "Real Estate Exp", key: "realEstateExperience", width: 20 },
      { header: "Asking Salary", key: "askingSalary", width: 15 },
      { header: "Referred By", key: "referredBy", width: 25 },
      { header: "Interview Date", key: "interviewDatetime", width: 25 },
      { header: "Interview Status", key: "interviewStatus", width: 20 },
      { header: "Scheduled By", key: "scheduledBy", width: 25 },
      { header: "Salary Offered", key: "salaryOffered", width: 15 },
      { header: "Offer Accepted", key: "offerAccepted", width: 15 },
      { header: "Joining Date", key: "joiningDate", width: 20 },
      { header: "Designation", key: "designation", width: 20 },
      { header: "Reporting Manager", key: "reportingManager", width: 25 },
    ];

    const capitalizeFirstLetter = (str) =>
      typeof str === "string" && str.length
        ? str.charAt(0).toUpperCase() + str.slice(1).toLowerCase()
        : "";
    const normalizeDesignation = (designation) => {
      if (!designation || typeof designation !== "string") return "";

      const standardDesignations = [
        "Portfolio Manager",
        "Sr. Portfolio Manager",
        "Area Manager",
        "Sr. Area Manager",
        "Regional Manager",
        "Sr. Regional Manager",
        "Vice President Sales",
        "Director",
        "CEO",
        "IT Manager",
        "IT Executive",
        "Marketing Manager",
        "Marketing Executive",
        "Accountant",
        "Finance Executive",
        "Finance Manager",
        "HR Manager",
        "Recruiter",
        "Administrator",
        "Receptionist",
        "Content Creator",
      ];

      const match = standardDesignations.find(
        (d) => d.toLowerCase() === designation.toLowerCase()
      );
      return match || designation;
    };

    const formatValue = (value) =>
      value === undefined || value === null ? "" : value;

    candidates.forEach((c) => {
      worksheet.addRow({
        name: formatValue(c.name),
        lastName: formatValue(c.lastName),
        email: formatValue(c.email),
        mobile: formatValue(c.mobile),
        qualification: formatValue(c.qualification),
        realEstateExperience: formatValue(c.realEstateExperience),
        askingSalary: formatValue(c.askingSalary),
        referredBy: c.referredBy
          ? `${formatValue(c.referredBy.name)} ${formatValue(
              c.referredBy.lastName
            )}`
          : "",
        interviewDatetime: c.interview?.interviewDatetime
          ? new Date(c.interview.interviewDatetime).toLocaleString()
          : "",
        interviewStatus: capitalizeFirstLetter(
          formatValue(c.interview?.status)
        ),
        scheduledBy: c.interview?.scheduledBy
          ? `${formatValue(c.interview.scheduledBy.name)} ${formatValue(
              c.interview.scheduledBy.lastName
            )}`
          : "",
        salaryOffered: formatValue(c.offer?.salaryOffered),
        offerAccepted: c.offer?.offerAccepted ? "Yes" : "No",
        joiningDate: c.offer?.joiningDate
          ? new Date(c.offer.joiningDate).toLocaleDateString()
          : "",
        designation: normalizeDesignation(formatValue(c.offer?.designation)),
        reportingManager: c.offer?.reportingManager
          ? `${formatValue(c.offer.reportingManager.name)} ${formatValue(
              c.offer.reportingManager.lastName
            )}`
          : "",
      });
    });

    const fileName = `recruitment_export_${Date.now()}.xlsx`;
    const filePath = path.join(__dirname, "../tmp", fileName);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    await workbook.xlsx.writeFile(filePath);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename=${fileName}`);

    res.download(filePath, fileName, (err) => {
      if (err) {
        console.error("Download error:", err);
        return res.status(500).send("Failed to download file.");
      }
      fs.unlinkSync(filePath);
    });
  } catch (error) {
    console.error("Excel Export Error:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

module.exports = {
  leadExcel,
  userExcel,
  bookingExcel,
  downloadRecruitmentExcel,
};
