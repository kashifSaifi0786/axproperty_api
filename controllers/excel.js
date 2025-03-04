const Lead = require("../model/lead");
const User = require("../model/user");
const exceljs = require("exceljs");
const {
  leadTypeObj,
  statusObj,
  selfObj,
  userTypes,
  leadStatus,
} = require("../utils/menuItems");
const { formatDate, formatTime } = require("../utils/commonMethod");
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
      { header: "Created At", key: "createdAt", width: 30 },
      { header: "Last Update", key: "updatedAt", width: 30 },
      { header: "Team", key: "team", width: 30 },
      { header: "Comments", key: "comments", width: 30 },
    ];
    const cursor = Lead.aggregate(pipeline).cursor({
      batchSize: 1000,
    });

    await cursor.eachAsync((doc) => {
      console.log(num, JSON.stringify(doc, null, 2));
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

const userExcel = async (pipeline = [], res) => {
  // try {

  //   router.get("/download-users", async (req, res) => {
  try {
    // Fetch all users from MongoDB
    console.log(pipeline);
    const users = await User.aggregate(pipeline);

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
module.exports = {
  leadExcel,
  userExcel,
};
