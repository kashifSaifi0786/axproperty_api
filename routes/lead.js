const router = require("express").Router();
const Lead = require("../model/lead");
const Team = require("../model/team");
const User = require("../model/user");
const Booking = require("../model/booking");
const upload = require("../middleware/upload");
const { getBookingDetails } = require("../controllers/invoiceController");
const {
  verifyToken,
  isSupAndSubAdmin,
  isSupAdmin,
  isAdminAndSrManager,
} = require("../middleware/access");
const mailService = require("../mailService");
const mongoose = require("mongoose");
const ObjectId = mongoose.Types.ObjectId;
const socket = require("../socket");
const { Expo } = require("expo-server-sdk");
const { getTeamUsers, checkInTeam } = require("../controllers/common");
const {
  addCategory,
  getAllCategories,
  getCategoryById,
  updateCategoryById,
  deleteCategoryById,
  addExpense,
  getExpenses,
  getExpenseById,
  updateExpenseById,
  deleteExpenseById,
  getUserByRole,
} = require("../controllers/expenseController");
const {
  addInvoice,
  getBookingDetailsById,
  getInvoices,
  deleteInvoice,
  updateInvoice,
  getInvoiceById,
  downloadInvoice,
  uploadReceivedStatus,
} = require("../controllers/invoiceController");

const { leadProjectQuery, lowLevelLeadPipeline } = require("../utils/common");
const {
  paginationKeys,
  dayjs,
  formatDate,
  formatTime,
} = require("../utils/commonMethod");
const exceljs = require("exceljs");
const {
  leadTypeObj,
  statusObj,
  selfObj,
  userTypes,
} = require("../utils/menuItems");
const { getStatusHistory } = require("../controllers/lead");

const commonGetLeadQuery = [
  { $sort: { updatedAt: -1 } },
  {
    $lookup: {
      from: "teams",
      localField: "team",
      foreignField: "_id",
      as: "team",
    },
  },
  {
    $lookup: {
      from: "users",
      let: { assignId: "$assign" },
      pipeline: [
        { $match: { $expr: { $eq: ["$_id", "$$assignId"] } } },
        { $project: { name: 1, role: 1 } },
      ],
      as: "assign",
    },
  },
  { $unwind: { path: "$assign", preserveNullAndEmptyArrays: true } },
  { $unwind: { path: "$team", preserveNullAndEmptyArrays: true } },
  {
    $project: {
      callLogs: 0,
    },
  },
];

router.post("/", verifyToken, async (req, res) => {
  let lead;
  const connection = socket.connection();

  //needs to change status to new
  try {
    const { data, assign, srManager } = req.body;

    //find user
    const user = await User.findById(assign ? assign : req.user._id).select(
      "name email notifications deviceId"
    );
    if (!user) return res.status(404).json("User not found");

    //admin section
    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      //find team
      const team = await Team.findOne({
        $and: [
          { srManager },
          {
            $or: [
              { srManager: assign },
              { manager: assign },
              { assistantManager: assign },
              { teamLead: assign },
              { agents: { $in: [assign] } },
            ],
          },
        ],
      });
      if (!team) return res.status(401).json("Team not found");

      if (data instanceof Array) {
        lead = await Lead.create(
          data.map((lead) => ({
            ...lead,
            team: team._id,
            assign,
            status: "new",
            assignedUsers: [{ userId: assign }],
          }))
        );
      } else {
        lead = await Lead.create({
          ...data,
          team: team._id,
          assign,
          status: "new",
          assignedUsers: [{ userId: assign }],
        });
      }
    }
    //other than admin section
    else {
      const { data } = req.body;

      if (data instanceof Array) {
        return res.status(403).json("You are not allowed to do that.");
      } else {
        let leadData = {
          ...data,
          status: "new",
          assign: req.user._id,
          self: true,
        };
        leadData.assignedUsers = [];
        leadData.assignedUsers.push({ userId: req.user._id });

        lead = await Lead.create(leadData);
      }
    }

    //if operation not successfull
    if (!lead) return res.status(401).json("Something went wrong");

    const message = `${
      lead instanceof Array
        ? lead.length > 1
          ? lead.length + " " + "New Leads Assigned"
          : "New Lead Assigned"
        : "New Lead Assigned"
    }`;

    user.notifications.unshift({
      message,
      type: "Lead",
    });

    await user.save();

    if (connection) {
      connection.emit("Add Lead", {
        type: "Lead",
        id: lead._id,
        actionBy: req.user._id,
        notifyUsers: [user._id],
        message: message,
      });
    }

    res.status(201).json(lead);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

router.get("/", verifyToken, async (req, res) => {
  const pipeline = [];
  const startDate = req.query.startDate;
  const endDate = req.query.endDate;
  const search = req.query.search || "";
  const type = req.query.type || "lead";
  const status = req.query.status || "";
  const projectId = req.query.projectId || "";
  const individual = req.query.individual;
  const { srManager, manager, assistantManager, teamLead, agent } = req.query;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skipType = req.query.skipType || false;
  const pagination = Boolean(req.query.pagination) || true;
  const downloadExcel = req.query.downloadExcel || false;

  // stoing id
  const id = agent || teamLead || assistantManager || manager || srManager;

  //store role according to id
  const role = agent
    ? "agent"
    : teamLead
    ? "team_lead"
    : assistantManager
    ? "assistant_manager"
    : manager
    ? "manager"
    : srManager
    ? "sr_manager"
    : null;

  try {
    //filter by type
    if (!skipType) {
      pipeline.push({
        $match: {
          type,
        },
      });
    }

    // Status filter
    if (status) {
      pipeline.push({
        $match: {
          status: status,
        },
      });
    }

    if (projectId) {
      pipeline.push({
        $match: {
          projectId: new mongoose.Types.ObjectId(projectId),
        },
      });
    }

    //datewise filter
    if (startDate || endDate) {
      const start = dayjs(startDate).startOf("day").toDate();
      const end = dayjs(endDate).endOf("day").toDate();

      const dateFilter = {};
      if (startDate) dateFilter.$gte = start;
      if (endDate) dateFilter.$lte = end;
      pipeline.push({
        $match: {
          [downloadExcel === "true" ? "createdAt" : "updatedAt"]: dateFilter,
        },
      });
    }

    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      if (id) {
        ids = await getTeamUsers({
          role,
          _id: id,
        });

        pipeline.push({
          $match: {
            assign: { $in: ids },
          },
        });
      }

      pipeline.push(...commonGetLeadQuery);
    } else if (req.user.role === "sr_manager") {
      //get my leads
      if (individual === "true") {
        console.log("individual");
        pipeline.push({
          $match: {
            assign: new mongoose.Types.ObjectId(req.user._id),
          },
        });
      }
      // get leads of team of selected user.
      else if (id) {
        console.log("id");
        console.log(id);
        //check the selected user is in my team.
        let check = await checkInTeam(req.user, id);
        let ids = [];

        //if user is my team member than fetch his teams users according to hirarchy.
        if (check.length > 0) {
          ids = await getTeamUsers({
            role,
            _id: id,
          });
        }

        pipeline.push({
          $match: {
            assign: { $in: ids },
          },
        });
      } else {
        //get my team members ids
        const users = await getTeamUsers(req.user);

        pipeline.push({
          $match: {
            assign: { $in: users },
          },
        });
      }

      pipeline.push(...commonGetLeadQuery);
    } else {
      // stoing id
      const id = agent || teamLead || assistantManager;

      //store role according to id
      const role = agent
        ? "agent"
        : teamLead
        ? "team_lead"
        : assistantManager
        ? "assistant_manager"
        : null;

      //self query for requesting user
      let selfQuery = {
        $and: [
          { self: true },
          { assign: new mongoose.Types.ObjectId(req.user._id) },
        ],
      };

      //get my leads
      if (individual === "true") {
        pipeline.push({
          $match: {
            assign: new mongoose.Types.ObjectId(req.user._id),
          },
        });
      }
      // get leads of team of selected user.
      else if (id) {
        //check the selected user is in my team.
        let check = await checkInTeam(req.user, id);
        let ids = [];

        //if user is my team member than fetch his teams users according to hirarchy.
        if (check.length > 0) {
          ids = await getTeamUsers({
            role,
            _id: id,
          });
        }

        pipeline.push({
          $match: {
            $and: [{ self: false }, { assign: { $in: ids } }],
          },
        });
      } else {
        //get my team members ids
        const users = await getTeamUsers(req.user);

        pipeline.push({
          $match: {
            $or: [
              selfQuery,
              {
                $and: [{ self: false }, { assign: { $in: users } }],
              },
            ],
          },
        });
      }

      pipeline.push(...commonGetLeadQuery);
      pipeline.push(leadProjectQuery(req.user._id));
    }
    //this search is put here because of searching in embedded obj.
    //filter by search
    if (search) {
      const regex = { $regex: search, $options: "i" };

      pipeline.push({
        $match: {
          $or: [
            { name: regex },
            { clientName: regex },
            { clientEmail: regex },
            { email: regex },
            { "assign.name": regex },
            { clientMobile: regex },
            { status: regex },
            // Add other fields you want to search in here
          ],
        },
      });
    }

    // else {
    //   const ids = await getTeamUsers(req.user);
    //   ids.push(new mongoose.Types.ObjectId(req.user._id));

    //   query = {
    //     ...query,
    //     ...{
    //       $or: [
    //         {
    //           $and: [
    //             { self: true },
    //             { assign: new mongoose.Types.ObjectId(req.user._id) },
    //           ],
    //         },
    //         {
    //           $and: [{ self: false }, { assign: { $in: ids } }],
    //         },
    //       ],
    //     },
    //   };

    //   lead = await Lead.aggregate([
    //     { $match: query },
    //     ...commonGetLeadQuery,
    //     leadProjectQuery(req.user._id),
    //   ]);
    // }

    // let aggregate = Lead.aggregate(pipeline);
    // const data = await Lead.aggregatePaginate(aggregate, {
    //   page,
    //   limit,
    //   pagination,
    //   customLabels: paginationKeys(),
    // });
    if (downloadExcel === "true") {
      let aggregate = Lead.aggregate(pipeline);
      const data = await Lead.aggregatePaginate(aggregate, {
        page,
        limit,
        pagination: false,
        customLabels: paginationKeys(),
      });

      const workbook = new exceljs.Workbook();
      const worksheet = workbook.addWorksheet("Leads");
      worksheet.columns = [
        { header: "Source", key: "name", width: 30 },
        { header: "Client Name", key: "clientName", width: 30 },
        { header: "Client Mobile", key: "clientMobile", width: 30 },
        { header: "Client Email", key: "clientEmail", width: 30 },
        { header: "Type", key: "type", width: 15 },
        { header: "Whatsapp Link", key: "whatsapp", width: 30 },
        { header: "Status", key: "status", width: 30 },
        { header: "Self", key: "self", width: 30 },
        { header: "Assigned", key: "assign", width: 30 },
        { header: "Created At", key: "createdAt", width: 30 },
        { header: "Last Update", key: "updatedAt", width: 30 },
        // { header: "Team", key: "team", width: 30 },
        { header: "Comments", key: "comments", width: 30 },
      ];
      const addRowsToWorksheet = async (data, worksheet) => {
        for (const doc of data?.data || []) {
          let assign = doc.assign || {};
          let assignId = assign?._id || "";
          // const team = assignId
          //   ? await Team.findOne({
          //       $or: [
          //         { srManager: assignId },
          //         { manager: assignId },
          //         { assistantManager: assignId },
          //         { teamLead: assignId },
          //         {
          //           agents: {
          //             $in: [assignId],
          //           },
          //         },
          //       ],
          //     })
          //       .populate("srManager", "name role")
          //       .populate("manager", "name role")
          //       .populate("teamLead", "name role")
          //   : {};

          console.log(assign);
          // let teamText = `Sr Manager: ${
          //   team?.srManager?.name || ""
          // }\n Manager: ${team?.manager?.name || ""}\n Team Lead: ${
          //   team?.teamLead?.name || ""
          // }`;

          worksheet.addRow({
            name: doc.name,
            clientName: doc.clientName,
            clientMobile: doc.clientMobile,
            clientEmail: doc.clientEmail,
            type: leadTypeObj[doc.type],
            whatsapp: doc.whatsapp,
            status: statusObj[doc.status],
            self: selfObj[doc.self],
            assign: `${assign?.name} (${userTypes[assign?.role]})`,
            createdAt: `${formatDate(doc.createdAt)} ${formatTime(
              doc.createdAt
            )}`,
            updatedAt: `${formatDate(doc.updatedAt)} ${formatTime(
              doc.updatedAt
            )}`,
            // team: teamText,
            comments: doc.comments,
          });
        }
      };
      await addRowsToWorksheet(data, worksheet);
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader("Content-Disposition", "attachment; filename=leads.xlsx");
      workbook.xlsx.write(res).then(() => {
        res.end();
      });
    } else {
      let aggregate = Lead.aggregate(pipeline);

      const paginatedData = await Lead.aggregatePaginate(aggregate, {
        page,
        limit,
        pagination,
        customLabels: paginationKeys(),
      });
      res.status(200).json(paginatedData);
    }
    // res.status(200).json(data);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

router.delete("/:id", isSupAndSubAdmin, async (req, res) => {
  const connection = socket.connection();

  try {
    await Lead.findByIdAndDelete(req.params.id);

    if (connection) {
      connection.emit("Delete Lead", {
        type: "Lead",
        actionBy: req.user._id,
      });
    }

    res.status(200).json("Lead successfully deleted.");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.put("/leadAssignById", verifyToken, async (req, res) => {
  console.log("jdfskjfdsjfj", req.body);
  const { assign, leads } = req.body;
  const connection = socket.connection();
  const participents = [];
  const expo = new Expo();

  try {
    const user = await User.findById(assign).select(
      "name email notifications deviceId"
    );
    if (!user) return res.status(404).json("User not found");

    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      await assignLeads(user._id, leads);
    } else {
      const canAssignData = await checkInTeam(req.user, user._id);
      if (!canAssignData.length > 0) {
        return res
          .status(401)
          .json("You can only assign leads to users in the same team.");
      }
      await assignLeads(user._id, leads);
    }

    res.status(200).json("Leads assigned successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

async function assignLeads(assign, leads) {
  const team = await Team.findOne({
    $or: [
      { srManager: assign },
      { manager: assign },
      { assistantManager: assign },
      { teamLead: assign },
      { agents: assign },
    ],
  });
  if (!team) throw new Error("Team not found");

  await Lead.updateMany(
    { _id: { $in: leads } },
    {
      $set: {
        team,
        assign,
        status: "assign",
        statusInfo: "",
      },
      $push: {
        assignedUsers: {
          userId: assign,
        },
      },
    }
  );

  const lds = await Lead.find({ _id: { $in: leads } });
  const message = `${
    lds.length > 1 ? lds.length + " New Leads" : "New Leads"
  } Assigned`;

  const user = await User.findById(assign).select(
    "name email notifications deviceId"
  );
  if (!user) throw new Error("User not found");
  user.notifications.unshift({ message, type: "Lead" });
  await user.save();

  const mailOptions = {
    from: process.env.SMTP_EMAIL,
    to: user.email,
    subject: "AXP Connect",
    text: message,
  };
  const connection = socket.connection();
  if (connection) {
    connection.emit("Assign Leads", {
      type: "Lead",
      participants: getTeamUsers(team),
      actionBy: user._id,
      notifyUsers: [user._id],
      message,
    });
  }
  mailService(mailOptions);

  const expo = new Expo();
  if (user.deviceId && Expo.isExpoPushToken(user.deviceId)) {
    expo.sendPushNotificationsAsync([
      { to: user.deviceId, title: "leads", body: message },
    ]);
  }
}

router.post("/deleteLeadsByIds", isSupAndSubAdmin, async (req, res) => {
  const connection = socket.connection();

  try {
    const result = await Lead.deleteMany({
      _id: {
        $in: req.body,
      },
    });

    if (connection) {
      connection.emit("Delete Lead", {
        type: "Lead",
        actionBy: req.user._id,
      });
    }

    res.status(200).json("Leads deleted successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.put("/leadUpdateById/:id", isSupAndSubAdmin, async (req, res) => {
  const connection = socket.connection();
  const participents = [];

  try {
    const { data, assign, srManager } = req.body;
    const lead = await Lead.findById(req.params.id).populate("team");

    lead.name = data.name;
    lead.clientName = data.clientName;
    lead.clientMobile = data.clientMobile;
    lead.clientEmail = data.clientEmail;
    lead.whatsapp = data.whatsapp;
    lead.type = data.type;

    if (!lead.self) {
      if (!lead.team || lead.team.srManager != srManager) {
        const team = await Team.findOne({
          $and: [
            { srManager },
            {
              $or: [
                { srManager: assign },
                { manager: assign },
                { assistantManager: assign },
                { teamLead: assign },
                { agents: { $in: [assign] } },
              ],
            },
          ],
        });
        if (!team) return res.status(401).json("Team not found");
      }
    }

    if (lead.team) {
      participents.push(lead.team.srManager);
      participents.push(lead.team.manager);
      participents.push(lead.team.assistantManager);
      participents.push(lead.team.teamLead);
    }

    await lead.save();
    if (connection) {
      connection.emit("Update Lead", {
        type: "Lead",
        participents,
        actionBy: req.user._id,
        notifyUsers: [lead.assign && lead.assign._id],
        message: "Lead Updated",
      });
    }

    res.status(200).json("Lead Updated successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/statusUpdateById/:id", verifyToken, async (req, res) => {
  const connection = socket.connection();
  const participents = [];
  let { status, comments } = req.body;

  try {
    const lead = await Lead.findById(req.params.id);

    if (
      req.user.role !== "sup_admin" &&
      req.user._id !== lead.assign.toString()
    ) {
      return res.status(403).json("You are not allowed to do that");
    }
    const team = await Team.findOne({
      $or: [
        { srManager: lead.assign },
        { manager: lead.assign },
        { assistantManager: lead.assign },
        { teamLead: lead.assign },
        {
          agents: {
            $in: [lead.assign],
          },
        },
      ],
    });

    if (status && status !== lead.status) {
      let from = lead.status;
      let to = status;

      lead.statusHistory = [
        ...lead.statusHistory,
        { from, to, userId: req.user._id },
      ];
      lead.status = to;
    }
    lead.statusInfo = req.body.statusInfo;

    if (comments && lead.comments !== comments) {
      let commentFrom = lead.comments;

      lead.statusHistory = [
        ...lead.statusHistory,
        { commentFrom, commentTo: comments, userId: req.user._id },
      ];
      lead.comments = comments;
    }

    await lead.save();

    if (team) {
      participents.push(team.srManager);
      participents.push(team.manager);
      participents.push(team.assistantManager);
      participents.push(team.teamLead);
    }

    console.log(lead.assign);
    if (lead.assign !== req.user._id) {
      participents.push(lead.assign);
    }

    if (connection) {
      connection.emit("Update Lead", {
        type: "Lead",
        participents,
        actionBy: req.user._id,
      });
    }

    res.status(200).json("Lead updated successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/filterLeads", verifyToken, async (req, res) => {
  const {
    type,
    startDate,
    status,
    endDate,
    srManager,
    manager,
    assistantManager,
    teamLead,
    agent,
  } = req.body;
  const match = [];

  const cloneStartDate = startDate ? new Date(startDate) : new Date();
  const cloneEndDate = endDate ? new Date(endDate) : new Date();

  // cloneStartDate.setHours(0, 0, 0, 0);
  cloneEndDate.setHours(23, 59, 59, 999);

  match.push({
    createdAt: {
      $gte: cloneStartDate,
      $lte: cloneEndDate,
    },
  });

  if (type) {
    match.push({ type });
  }
  if (status) {
    match.push({ status });
  }

  try {
    let lead = [];

    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      let ids = [];
      let selected = false;

      if (agent) {
        selected = true;
        ids = [agent];
      } else if (teamLead) {
        selected = true;
        ids = await getTeamUsers({
          role: "team_lead",
          _id: teamLead,
        });
        ids.push(teamLead);
      } else if (assistantManager) {
        selected = true;
        ids = await getTeamUsers({
          role: "assistant_manager",
          _id: assistantManager,
        });
        ids.push(assistantManager);
      } else if (manager) {
        selected = true;
        ids = await getTeamUsers({
          role: "manager",
          _id: manager,
        });
        ids.push(manager);
      } else if (srManager) {
        selected = true;
        ids = [srManager];
      }

      if (selected) {
        match.push({
          assign: {
            $in: ids,
          },
        });
      }

      lead = await Lead.find({
        $and: match,
      })
        .populate("assign", "name role")
        .populate("team")
        .sort({ updatedAt: -1 });
    } else if (req.user.role === "sr_manager") {
      if (srManager) {
        let userIds = [];
        if (srManager === req.user._id) {
          userIds.push(req.user._id);
        }
        match.push({
          assign: {
            $in: userIds,
          },
        });
      } else {
        let ids = [];

        if (agent) {
          let check = await checkInTeam(req.user, agent);
          if (check.length > 0) {
            ids.push(agent);
          }
        } else if (teamLead) {
          let check = await checkInTeam(req.user, teamLead);
          if (check.length > 0) {
            ids = await getTeamUsers({
              role: "team_lead",
              _id: teamLead,
            });
            ids.push(teamLead);
          }
        } else if (assistantManager) {
          let check = await checkInTeam(req.user, assistantManager);
          if (check.length > 0) {
            ids = await getTeamUsers({
              role: "assistant_manager",
              _id: assistantManager,
            });
            ids.push(assistantManager);
          }
        } else if (manager) {
          let check = await checkInTeam(req.user, manager);
          if (check.length > 0) {
            ids = await getTeamUsers({
              role: "manager",
              _id: manager,
            });
            ids.push(manager);
          }
        } else {
          ids = await getTeamUsers(req.user);
          ids.push(req.user._id);
        }

        match.push({
          assign: {
            $in: ids,
          },
        });
      }

      lead = await Lead.find({
        $and: match,
      })
        .populate("team")
        .populate("assign", "name role")
        .sort({ updatedAt: -1 });
    } else if (req.user.role === "manager") {
      let ids = [];
      let selfLeads = [];

      if (agent) {
        let check = await checkInTeam(req.user, agent);
        if (check.length > 0) {
          ids.push(agent);
        }
      } else if (teamLead) {
        let check = await checkInTeam(req.user, teamLead);
        if (check.length > 0) {
          ids = await getTeamUsers({
            role: "team_lead",
            _id: teamLead,
          });
          ids.push(teamLead);
        }
      } else if (assistantManager) {
        let check = await checkInTeam(req.user, assistantManager);
        if (check.length > 0) {
          ids = await getTeamUsers({
            role: "assistant_manager",
            _id: assistantManager,
          });
          ids.push(assistantManager);
        }
      } else {
        ids = await getTeamUsers(req.user);
        ids.push(req.user._id);

        selfLeads = await Lead.find({
          $and: [{ self: true }, { assign: req.user._id }],
        })
          .populate("assign", "name role")
          .sort({ updatedAt: -1 });
      }

      match.push({
        assign: {
          $in: ids,
        },
      });

      const nonSelfLeads = await Lead.find({
        $and: [...match, { self: false }],
      })
        .populate("team")
        .populate("assign", "name role")
        .sort({ updatedAt: -1 });

      const modified = nonSelfLeads.map((lead) => {
        if (lead.assign && lead.assign._id == req.user._id) {
          return lead;
        } else {
          const { clientEmail, clientMobile, whatsapp, ...rest } = lead._doc;
          return rest;
        }
      });

      lead = [...selfLeads, ...modified];
    } else if (req.user.role === "assistant_manager") {
      let ids = [];
      let selfLeads = [];

      if (agent) {
        let check = await checkInTeam(req.user, agent);
        if (check.length > 0) {
          ids.push(agent);
        }
      } else if (teamLead) {
        let check = await checkInTeam(req.user, teamLead);
        if (check.length > 0) {
          ids = await getTeamUsers({
            role: "team_lead",
            _id: teamLead,
          });
          ids.push(teamLead);
        }
      } else {
        ids = await getTeamUsers(req.user);
        ids.push(req.user._id);

        selfLeads = await Lead.find({
          $and: [{ self: true }, { assign: req.user._id }],
        })
          .populate("assign", "name role")
          .sort({ createdAt: -1 });
      }

      match.push({
        assign: {
          $in: ids,
        },
      });

      const nonSelfLeads = await Lead.find({
        $and: [...match, { self: false }],
      })
        .populate("team")
        .populate("assign", "name role")
        .sort({ createdAt: -1 });

      const modified = nonSelfLeads.map((lead) => {
        if (lead.assign && lead.assign._id == req.user._id) {
          return lead;
        } else {
          const { clientEmail, clientMobile, whatsapp, ...rest } = lead._doc;
          return rest;
        }
      });

      lead = [...selfLeads, ...modified];
    } else if (req.user.role === "team_lead") {
      let ids = [];

      let selfLeads = [];

      if (agent) {
        let check = await checkInTeam(req.user, agent);
        if (check.length > 0) {
          ids.push(agent);
        }
      } else {
        ids = await getTeamUsers(req.user);
        ids.push(req.user._id);

        selfLeads = await Lead.find({
          $and: [...match, { self: true }, { assign: req.user._id }],
        })
          .populate("assign", "name role")
          .sort({ updatedAt: -1 });
      }

      match.push({
        assign: {
          $in: ids,
        },
      });

      const nonSelfLeads = await Lead.find({
        $and: [...match, { self: false }],
      })
        .populate("team")
        .populate("assign", "name role")
        .sort({ updatedAt: -1 });

      const modified = nonSelfLeads.map((lead) => {
        if (lead.assign && lead.assign._id == req.user._id) {
          return lead;
        } else {
          const { clientEmail, clientMobile, whatsapp, ...rest } = lead._doc;
          return rest;
        }
      });

      lead = [...selfLeads, ...modified];
    } else if (req.user.role === "agent") {
      lead = await Lead.find({
        $and: [...match, { assign: req.user._id }],
      })
        .populate("team")
        .populate("assign", "name role")
        .sort({ createdAt: -1 });
    }

    res.status(200).json(lead);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

router.post("/updateCallLogById/:id", verifyToken, async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) return res.status(404).json("Lead not found");
    console.log("lead", lead);
    console.log("body", req.body);

    lead.callLogs.push({
      duration: req.body.duration,
      callTime: req.body.callTime,
    });
    const saved = await lead.save();
    res.status(200).json({ message: "Call log saved", data: saved });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getLeadById/:id", async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id)
      .populate("assign", "name role")
      .populate("team");

    console.log(req.params);
    if (!lead) return res.status(404).json("Lead not found");

    res.status(200).json(lead);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/addNotes/:id", verifyToken, async (req, res) => {
  try {
    const { note } = req.body;

    if (!note) return res.status(404).json("Please provide a note");

    const lead = await Lead.findById(req.params.id)
      .populate("assign", "name role")
      .populate("team");

    if (!lead) return res.status(404).json("Lead not found");

    lead.notes.unshift({
      note,
      createdBy: req.user._id,
      createdByName: req.user.name,
    });

    await lead.save();

    res.status(200).json({ data: lead, message: "Note added successfully" });
  } catch (err) {
    console.error("Error Add Notes:", err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getAssignedHistory/:id", isAdminAndSrManager, async (req, res) => {
  try {
    const id = req.params.id;
    const assignedUsersHistory = await Lead.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(id) } }, // Match the specific lead
      { $unwind: "$assignedUsers" }, // Unwind the assignedUsers array
      {
        $lookup: {
          from: "users", // Name of the User collection
          localField: "assignedUsers.userId", // Match userId in assignedUsers
          foreignField: "_id", // Match the _id field in User collection
          as: "userDetails", // Output array containing matched user details
        },
      },
      { $unwind: "$userDetails" }, // Unwind userDetails to simplify the structure
      {
        $project: {
          name: "$userDetails.name", // Include user name
          role: "$userDetails.role", // Include user role
          assignedAt: "$assignedUsers.assignedAt", // Include assignedAt
          additional: "$assignedUsers.additional",
        },
      },
      { $sort: { assignedAt: -1 } }, // Sort by assignedAt in ascending order (use -1 for descending)
    ]);

    res.status(200).json({
      success: true,
      data: assignedUsersHistory,
    });
  } catch (err) {
    console.error("Error Add Notes:", err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getStatusHistory/:id", isAdminAndSrManager, getStatusHistory);

// router.post("/add-invoice", isSupAndSubAdmin, addInvoice);

// category api
router.post("/add-category", isSupAndSubAdmin, addCategory);

router.get("/get-all-category", getAllCategories);

router.get("/get-category/:id", getCategoryById);

router.put("/update-category/:id", isSupAndSubAdmin, updateCategoryById);

router.post("/delete-category", isSupAndSubAdmin, deleteCategoryById);

// expense api
router.post(
  "/add-expense",
  verifyToken,
  upload.fields([{ name: "receipt", maxCount: 10 }]),
  addExpense
);
router.get("/getExpenses", getExpenses);
router.get("/get-expenses/:id", getExpenseById);
router.get("/getUserByRole/", getUserByRole);

router.put(
  "/update-expenses/:id",
  [isSupAndSubAdmin, upload.fields([{ name: "receipt", maxCount: 10 }])],
  updateExpenseById
);
router.post("/delete-expenses", isSupAndSubAdmin, deleteExpenseById);

// invoice api

router.post("/add-invoice", isSupAndSubAdmin, addInvoice);
router.get("/getInvoices", getInvoices);
router.get("/bookings/:id", getBookingDetailsById);
router.post("/deleteInvoice", isSupAndSubAdmin, deleteInvoice);
router.get("/getInvoiceById/:id", getInvoiceById);
router.put("/updateInvoice/:id", isSupAndSubAdmin, updateInvoice);
router.put(
  "/uploadReceivedStatus/:id",
  upload.fields([
    { name: "receipt", maxCount: 10 },
    { name: "cheque", maxCount: 10 },
  ]),
  uploadReceivedStatus
);

router.get("/download-invoice/:id", downloadInvoice);

module.exports = router;
