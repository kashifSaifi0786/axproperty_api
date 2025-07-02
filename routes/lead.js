const router = require("express").Router();
const schedule = require("node-schedule");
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

const {
  leadProjectQuery,
  lowLevelLeadPipeline,
  supSubAdminArr,
} = require("../utils/common");
const {
  paginationKeys,
  dayjs,
  formatDate,
  escapeRegExp,
} = require("../utils/commonMethod");
const {
  leadStatus,
  userTypes,
  activeStatusObj,
} = require("../utils/menuItems");
const {
  getStatusHistory,
  leadPoolList,
  claimLead,
  sendToLeadPool,
  pushNotification,
} = require("../controllers/lead");
const { commonGetLeadQuery } = require("../utils/commonQueries");
const { leadExcel } = require("../controllers/excel");
const { sendMetaConversion } = require("../controllers/leadAutomate");

const Project = require("../model/projects");
const { sendWMessage } = require("../services/twilioClient");
const { twTemp } = require("../utils/twilioTemplates");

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
            assignedAt: dayjs().toDate(),
            status: "new",
            assignedUsers: [{ userId: assign }],
          }))
        );
      } else {
        lead = await Lead.create({
          ...data,
          team: team._id,
          assign,
          assignedAt: dayjs().toDate(),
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
          assignedAt: dayjs().toDate(),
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
  const pipeline = [
    {
      $match: {
        $or: [{ isPooled: false }, { isPooled: { $exists: false } }],
      },
    },
  ];
  const startDate = req.query.startDate;
  const endDate = req.query.endDate;
  const search = req.query.search || "";
  const type = req.query.type || "lead";
  const status = req.query.status || "";
  const projectId = req.query.projectId || "";
  const source = req.query.source || "";
  const individual = req.query.individual;
  let {
    srManager,
    manager,
    assistantManager,
    teamLead,
    agent,
    exclude = "{}",
    teamId = null,
    dateKey = "createdAt",
    include = "{}",
  } = req.query;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const skipType = req.query.skipType || false;
  const pagination = Boolean(req.query.pagination) || true;
  const downloadExcel = req.query.downloadExcel || false;
  // fallback
  if (srManager && !Array.isArray(srManager)) {
    srManager = [srManager];
  }
  if (manager && !Array.isArray(manager)) {
    manager = [manager];
  }
  if (assistantManager && !Array.isArray(assistantManager)) {
    assistantManager = [assistantManager];
  }
  if (teamLead && !Array.isArray(teamLead)) {
    teamLead = [teamLead];
  }
  if (agent && !Array.isArray(agent)) {
    agent = [agent];
  }

  let commonArr = [];
  if (srManager && Array.isArray(srManager)) {
    commonArr.push(...srManager);
  } else if (manager && Array.isArray(manager)) {
    commonArr.push(...manager);
  } else if (assistantManager && Array.isArray(assistantManager)) {
    commonArr.push(...assistantManager);
  } else if (teamLead && Array.isArray(teamLead)) {
    commonArr.push(...teamLead);
  } else if (agent && Array.isArray(agent)) {
    commonArr.push(...agent);
  }
  commonArr = commonArr.filter((id) => id);

  let includeMembers = JSON.parse(decodeURIComponent(include));
  let includeIds = [];
  if (includeMembers?.srManager && Array.isArray(srManager)) {
    includeIds.push(...srManager);
  }
  if (includeMembers?.manager && Array.isArray(manager)) {
    includeIds.push(...manager);
  }
  if (includeMembers?.assistantManager && Array.isArray(assistantManager)) {
    includeIds.push(...assistantManager);
  }
  if (includeMembers?.teamLead && Array.isArray(teamLead)) {
    includeIds.push(...teamLead);
  }
  if (includeMembers?.agent && Array.isArray(agent)) {
    includeIds.push(...agent);
  }
  includeIds = includeIds.filter((id) => id);

  const excludeMembers = JSON.parse(decodeURIComponent(exclude));
  let excludeIds = [];
  if (excludeMembers?.srManager && Array.isArray(srManager)) {
    excludeIds.push(...srManager);
  }
  if (excludeMembers?.manager && Array.isArray(manager)) {
    excludeIds.push(...manager);
  }
  if (excludeMembers?.assistantManager && Array.isArray(assistantManager)) {
    excludeIds.push(...assistantManager);
  }
  if (excludeMembers?.teamLead && Array.isArray(teamLead)) {
    excludeIds.push(...teamLead);
  }
  if (excludeMembers?.agent && Array.isArray(agent)) {
    excludeIds.push(...agent);
  }
  excludeIds = excludeIds.filter((id) => id);

  let teamMembers = [];
  if (teamId) {
    const team = await Team.findById(teamId).lean();
    if (team) {
      if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
        teamMembers.push(
          team.srManager,
          team.manager,
          team.assistantManager,
          team.teamLead,
          ...(team.agents || [])
        );
      } else if (req.user.role === "sr_manager") {
        teamMembers.push(
          team.manager,
          team.assistantManager,
          team.teamLead,
          ...(team.agents || [])
        );
      } else if (req.user.role === "manager") {
        teamMembers.push(
          team.assistantManager,
          team.teamLead,
          ...(team.agents || [])
        );
      } else if (req.user.role === "assistant_manager") {
        teamMembers.push(team.teamLead, ...(team.agents || []));
      } else if (req.user.role === "team_lead") {
        teamMembers.push(...(team.agents || []));
      }
      teamMembers = teamMembers.filter((id) => id);
    }
  }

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
      const project = await Project.findById(projectId).select("projectName");
      if (project) {
        pipeline.push({
          $match: {
            $or: [
              { projectId: new mongoose.Types.ObjectId(projectId) },
              {
                name: {
                  $regex: new RegExp(escapeRegExp(project?.projectName), "i"),
                },
              },
            ],
          },
        });
      } else {
        pipeline.push({
          $match: {
            projectId: new mongoose.Types.ObjectId(projectId),
          },
        });
      }
    }

    if (source) {
      pipeline.push({
        $match: {
          source: new RegExp(escapeRegExp(String(source)), "i"),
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
          // [downloadExcel === "true" ? "createdAt" : "updatedAt"]: dateFilter,
          [downloadExcel === "true" ? "createdAt" : dateKey]: dateFilter,
        },
      });
    }

    commonArr = [...new Set([...commonArr, ...teamMembers])];
    commonArr = commonArr.filter((id) => !excludeIds.includes(id));
    commonArr = commonArr.filter((id) => includeIds.includes(id));
    // user
    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      if (commonArr.length > 0) {
        pipeline.push({
          $match: {
            assign: {
              $in: commonArr.map((id) => new mongoose.Types.ObjectId(id)),
            },
          },
        });
      } else if (
        commonArr.length === 0 &&
        excludeIds.length > 0 &&
        includeIds.length > 0
      ) {
        pipeline.push({
          $match: {
            assign: {
              $in: includeIds.map((id) => new mongoose.Types.ObjectId(id)),
              $nin: excludeIds.map((id) => new mongoose.Types.ObjectId(id)),
            },
          },
        });
      }
      pipeline.push(...commonGetLeadQuery);
    } else if (req.user.role === "sr_manager") {
      if (individual === "true") {
        pipeline.push({
          $match: {
            assign: new mongoose.Types.ObjectId(req.user._id),
          },
        });
      } else if (commonArr.length > 0) {
        //check the selected user is in my team.
        pipeline.push({
          $match: {
            assign: {
              $in: commonArr.map((id) => new mongoose.Types.ObjectId(id)),
            },
          },
        });
      } else if (
        commonArr.length === 0 &&
        excludeIds.length > 0 &&
        includeIds.length > 0
      ) {
        const users = await getTeamUsers(req.user);
        pipeline.push({
          $match: {
            assign: {
              $in: users
                .map((id) => id?.toString())
                .filter((id) => !excludeIds.includes(id))
                .filter((id) => includeIds.includes(id))
                .map((id) => new mongoose.Types.ObjectId(id)),
            },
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
      } else if (commonArr.length > 0) {
        pipeline.push({
          $match: {
            $and: [
              { self: false },
              {
                assign: {
                  $in: commonArr.map((id) => new mongoose.Types.ObjectId(id)),
                },
              },
            ],
          },
        });
      } else if (
        commonArr.length === 0 &&
        excludeIds.length > 0 &&
        includeIds.length > 0
      ) {
        const users = await getTeamUsers(req.user);
        pipeline.push({
          $match: {
            $or: [
              selfQuery,
              {
                $and: [
                  { self: false },
                  {
                    assign: {
                      $in: users
                        .map((id) => id?.toString())
                        .filter((id) => !excludeIds.includes(id))
                        .filter((id) => includeIds.includes(id))
                        .map((id) => new mongoose.Types.ObjectId(id)),
                    },
                  },
                ],
              },
            ],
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

    if (search) {
      // const regex = { $regex: search, $options: "i" };
      const regex = new RegExp(escapeRegExp(String(search)), "i");
      pipeline.push({
        $match: {
          $or: [
            { name: regex },
            { source: regex },
            { clientName: regex },
            { clientEmail: regex },
            { clientMobile: regex },
            { whatsapp: regex },
            { status: regex },
            // { comments: regex },
            { "assign.name": regex },
            { "assign.lastName": regex },
            { "assign.email": regex },
            { "assign.mobile": regex },
            { "assign.empCode": regex },
            // { "team.name": regex },
            // Add other fields you want to search in here
          ],
        },
      });
    }

    if (downloadExcel === "true") {
      await leadExcel(pipeline, res);
      return;
    } else {
      let aggregate = Lead.aggregate(pipeline).allowDiskUse(true);

      const paginatedData = await Lead.aggregatePaginate(aggregate, {
        page,
        limit,
        pagination,
        customLabels: paginationKeys(),
        allowDiskUse: true,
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
      await assignLeads(user._id, leads, req.user._id);
    } else {
      const canAssignData = await checkInTeam(req.user, user._id);
      if (!canAssignData.length > 0) {
        return res
          .status(401)
          .json("You can only assign leads to users in the same team.");
      }
      await assignLeads(user._id, leads, req.user._id);
    }

    res.status(200).json("Leads assigned successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

async function assignLeads(assign, leads, assignBy) {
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
        team: team?._id,
        assign,
        assignedAt: dayjs().toDate(),
        status: leadStatus.assign,
        statusInfo: "",
      },
      $push: {
        assignedUsers: {
          userId: assign,
          assignBy,
        },
      },
    }
  );

  const lds = await Lead.find({ _id: { $in: leads } });

  const messagePrefix = lds.length > 1 ? lds.length + " New Leads" : "New Lead";
  const message = `${messagePrefix} Assigned`;

  const user = await User.findById(assign).select(
    "name email lastName notifications deviceId mobile"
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

  const mobileNumber = user.mobile?.replace(/[+-]/g, "");
  //whatsapp message
  await sendWMessage({
    to: mobileNumber,
    contendSid: twTemp.assignLead,
    body: {
      1: `${user.name} ${user.lastName || ""}`,
      2: messagePrefix,
      3: dayjs().toDate().toLocaleString(),
    },
  });

  //email message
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

router.post("/bulkStatusUpdateById", verifyToken, async (req, res) => {
  const connection = socket.connection();
  const participents = new Set();
  let { _ids = [], status, comments, followUpTime } = req.body;
  const leadResults = [];

  const updateLeadStatus = async (leadId) => {
    try {
      const lead = await Lead.findById(leadId);
      if (!lead) {
        leadResults.push({
          _id: leadId,
          clientName: "N/A",
          message: "Lead not found",
          success: false,
        });
        return;
      }

      if (
        req.user.role !== "sup_admin" &&
        req.user._id !== lead.assign.toString()
      ) {
        // return res.status(403).json("You are not allowed to do that");
        leadResults.push({
          _id: leadId,
          clientName: lead?.clientName,
          message: "You are not allowed to change status of this lead",
          success: false,
        });
        return;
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
        let date = dayjs(followUpTime);

        lead.statusHistory = [
          ...lead.statusHistory,
          { from, to, userId: req.user._id },
        ];
        lead.status = to;
        lead.statusChangedAt = dayjs().toDate();

        if (lead.status === "followUp_required") {
          schedule.scheduleJob(date, async function () {
            const expo = new Expo();
            const user = await User.findById(lead.assign);
            if (user && user.deviceId && Expo.isExpoPushToken(user.deviceId)) {
              // console.log("run");
              expo.sendPushNotificationsAsync([
                {
                  to: user.deviceId,
                  title: "leads",
                  body: `Follow Up Notification for ${lead.name}`,
                },
              ]);
            }
          });
        }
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
      await sendMetaConversion(lead.toObject());

      if (team) {
        participents.add(team.srManager);
        participents.add(team.manager);
        participents.add(team.assistantManager);
        participents.add(team.teamLead);
      }

      // console.log(lead.assign);
      if (lead.assign !== req.user._id) {
        participents.add(lead.assign);
      }

      leadResults.push({
        _id: leadId,
        clientName: lead?.clientName,
        success: true,
        message: "Lead status updated successfully",
      });
    } catch (err) {
      console.log(err);
      // res.status(500).json("Internal server error");
      leadResults.push({
        _id: leadId,
        clientName: "N/A",
        success: false,
        message: "Internal server error",
      });
      return;
    }
  };

  const tasks = _ids.map((leadId) => updateLeadStatus(leadId));
  await Promise.all(tasks);

  if (connection) {
    connection.emit("Update Lead", {
      type: "Lead",
      participents,
      actionBy: req.user._id,
    });
  }
  res.status(200).json({
    message: "Bulk update processed",
    leadResults,
  });
});

router.post("/statusUpdateById/:id", verifyToken, async (req, res) => {
  const connection = socket.connection();
  const participents = [];
  let { status, comments, followUpTime } = req.body;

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

    let date = dayjs(followUpTime);
    if (status && status !== lead.status) {
      let from = lead.status;
      let to = status;

      lead.statusHistory = [
        ...lead.statusHistory,
        { from, to, userId: req.user._id },
      ];
      lead.status = to;
      lead.statusChangedAt = dayjs().toDate();
    }
    if (lead.status === "followUp_required") {
      schedule.scheduleJob(date.toDate(), async function () {
        const expo = new Expo();
        const user = await User.findById(lead.assign);
        if (user && user.deviceId && Expo.isExpoPushToken(user.deviceId)) {
          console.log("run");
          expo.sendPushNotificationsAsync([
            {
              to: user.deviceId,
              title: "leads",
              body: `Follow Up Notification for ${lead.name}`,
            },
          ]);
        }
      });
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
    await sendMetaConversion(lead.toObject());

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
        .populate(leadStatus.assign, "name role")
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
        .populate(leadStatus.assign, "name role")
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
          .populate(leadStatus.assign, "name role")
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
        .populate(leadStatus.assign, "name role")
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
          .populate(leadStatus.assign, "name role")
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
        .populate(leadStatus.assign, "name role")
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
          .populate(leadStatus.assign, "name role")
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
        .populate(leadStatus.assign, "name role")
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
        .populate(leadStatus.assign, "name role")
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

router.get("/getLeadById/:id", verifyToken, async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id)
      .populate(leadStatus.assign, "name role")
      .populate("team");

    if (!lead) return res.status(404).json("Lead not found");

    // Extract user ID from somewhere (e.g., logged-in user or query param)
    const userId = req.user?._id; // Make sure to pass this in request

    // Apply the same logic as aggregation $cond
    const isAssignedToUser =
      supSubAdminArr.includes(req.user.role) ||
      (lead.status !== leadStatus.assign &&
        lead.assign?._id?.toString() === userId);

    const responseLead = {
      ...lead.toObject(),
      clientEmail: isAssignedToUser ? lead.clientEmail : null,
      clientMobile: isAssignedToUser ? lead.clientMobile : null,
      whatsapp: isAssignedToUser ? lead.whatsapp : null,
    };

    res.status(200).json(responseLead);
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
      .populate(leadStatus.assign, "name role")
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
router.put("/notes/:leadId/:notesId", isSupAndSubAdmin, async (req, res) => {
  try {
    const { leadId, notesId } = req.params;
    const { note } = req.body;

    if (![leadId, notesId].every(mongoose.Types.ObjectId.isValid)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leadId or notesId format",
      });
    }

    if (!note?.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Note content is required" });
    }

    const updatedLead = await Lead.findOneAndUpdate(
      { _id: leadId, "notes._id": notesId },
      {
        $set: {
          "notes.$.note": note.trim(),
          "notes.$.createdAt": new Date(),
        },
      },
      { new: true }
    );

    if (!updatedLead) {
      return res
        .status(404)
        .json({ success: false, message: "Lead or note not found" });
    }

    res.status(200).json({
      success: true,
      message: "Note updated successfully",
      data: updatedLead,
    });
  } catch (error) {
    console.error("Error updating note:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

router.delete("/notes/:leadId/:notesId", isSupAndSubAdmin, async (req, res) => {
  try {
    const { leadId, notesId } = req.params;

    if (![leadId, notesId].every(mongoose.Types.ObjectId.isValid)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leadId or notesId format",
      });
    }

    const updatedLead = await Lead.findByIdAndUpdate(
      leadId,
      { $pull: { notes: { _id: notesId } } },
      { new: true }
    );

    if (!updatedLead) {
      return res
        .status(404)
        .json({ success: false, message: "Lead or note not found" });
    }

    res.status(200).json({
      success: true,
      message: "Note deleted successfully",
      data: updatedLead,
    });
  } catch (error) {
    console.error("Error deleting note:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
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
      {
        $lookup: {
          from: "users", // Name of the User collection
          localField: "assignedUsers.assignBy", // Match userId in assignedUsers
          foreignField: "_id", // Match the _id field in User collection
          as: "assignByDetails", // Output array containing matched user details
        },
      },
      { $unwind: "$userDetails" }, // Unwind userDetails to simplify the structure
      {
        $unwind: { path: "$assignByDetails", preserveNullAndEmptyArrays: true },
      },
      {
        $project: {
          name: "$userDetails.name", // Include user name
          role: "$userDetails.role", // Include user role
          assignedAt: "$assignedUsers.assignedAt", // Include assignedAt
          additional: "$assignedUsers.additional",
          assignByName: "$assignByDetails.name",
          assignByRole: "$assignByDetails.role",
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

router.get("/leadPoolList", verifyToken, leadPoolList);
router.post("/claimLead/:id", verifyToken, claimLead);
router.post("/sendToLeadPool", verifyToken, sendToLeadPool);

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
router.post("/notification", isSupAndSubAdmin, pushNotification);

module.exports = router;
