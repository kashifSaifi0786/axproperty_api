const Lead = require("../model/lead");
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

module.exports = {
  leadExcel,
};
