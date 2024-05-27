const router = require("express").Router();
const Lead = require("../model/lead");
const Team = require("../model/team");
const User = require("../model/user");
const {
  verifyToken,
  isSupAndSubAdmin,
  isSupAdmin,
} = require("../middleware/access");
const mailService = require("../mailService");
const mongoose = require("mongoose");
const ObjectId = mongoose.Types.ObjectId;
const socket = require("../socket");
const { Expo } = require("expo-server-sdk");
const { getTeamUsers, checkInTeam } = require("../controllers/common");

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
            comments: "",
          }))
        );
      } else {
        lead = await Lead.create({
          ...data,
          team: team._id,
          assign,
          status: "new",
        });
      }
    }
    //other than admin section
    else {
      const { data } = req.body;

      if (data instanceof Array) {
        return res.status(403).json("You are not allowed to do that.");
      } else {
        lead = await Lead.create({
          ...data,
          status: "new",
          assign: req.user._id,
          self: true,
        });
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

//create urgently so needs to recheck carefully
// router.get("/", verifyToken, async (req, res) => {
//   //query
//   // const sort = req.query.sort || "new"; //new
//   // const page = req.query.page || "all";
//   // const per_page = 20;

//   //pagination
//   // const skip = (page - 1) * per_page;
//   // const count = await Lead.countDocuments(); //count total items
//   // const pageCount = Math.ceil(count / per_page);
//   // const isNextPage = page != pageCount;
//   // const isPrevPage = page != 1;
//   // let count, pageCount, isNextPage, isPrevPage;
//   let query = {};

//   try {
//     let lead = [];

//     if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
//       // count = await Lead.countDocuments(query); //count total items
//       // pageCount = Math.ceil(count / per_page);
//       // isNextPage = page != pageCount;
//       // isPrevPage = page != 1;

//       lead = await Lead.find(query)
//         .sort({ updatedAt: -1 })
//         // .limit(page === "all" ? null : per_page)
//         // .skip(page === "all" ? null : skip)
//         .populate("assign", "name role")
//         .populate("team");
//     } else if (req.user.role === "sr_manager") {
//       // const teams = await Team.find({ srManager: req.user._id });

//       // const ids = [];
//       // ids.push(req.user._id);

//       // teams.forEach((team) => {
//       //   if (!ids.includes(team.manager)) {
//       //     ids.push(team.manager);
//       //   }
//       //   if (!ids.includes(team.assistantManager)) {
//       //     ids.push(team.assistantManager);
//       //   }
//       //   if (!ids.includes(team.teamLead)) {
//       //     ids.push(team.teamLead);
//       //   }
//       //   if (team.agents && team.agents.length > 0) {
//       //     team.agents.forEach((ag) => {
//       //       ids.push(ag);
//       //     });
//       //   }
//       // });

//       const ids = await getTeamUsers(req.user);
//       ids.push(req.user._id);

//       query = {
//         ...{
//           assign: {
//             $in: ids,
//           },
//         },
//       };

//       // count = await Lead.countDocuments(query); //count total items
//       // pageCount = Math.ceil(count / per_page);
//       // isNextPage = page != pageCount;
//       // isPrevPage = page != 1;

//       lead = await Lead.find(query)
//         .sort({ updatedAt: -1 })
//         // .limit(page === "all" ? null : per_page)
//         // .skip(page === "all" ? null : skip)
//         .populate("team")
//         .populate("assign", "name role");
//     }
//     // else if (req.user.role === "manager") {
//     //   // const teams = await Team.find({ manager: req.user._id });

//     //   // const ids = [];
//     //   // ids.push(req.user._id);

//     //   // teams.forEach((team) => {
//     //   //   if (!ids.includes(team.assistantManager)) {
//     //   //     ids.push(team.assistantManager);
//     //   //   }
//     //   //   if (!ids.includes(team.teamLead)) {
//     //   //     ids.push(team.teamLead);
//     //   //   }
//     //   //   if (team.agents && team.agents.length > 0) {
//     //   //     team.agents.forEach((ag) => {
//     //   //       ids.push(ag);
//     //   //     });
//     //   //   }
//     //   // });
//     //   const ids = await getTeamUsers(req.user);
//     //   ids.push(req.user._id);

//     //   query = {
//     //     ...{
//     //       $or: [
//     //         {
//     //           $and: [{ self: true }, { assign: req.user._id }],
//     //         },
//     //         {
//     //           $and: [{ self: false }, { assign: { $in: ids } }],
//     //         },
//     //       ],
//     //     },
//     //   };

//     //   // count = await Lead.countDocuments(query); //count total items
//     //   // pageCount = Math.ceil(count / per_page);
//     //   // isNextPage = page != pageCount;
//     //   // isPrevPage = page != 1;

//     //   const leads = await Lead.find(query)
//     //     .sort({ updatedAt: -1 })
//     //     // .limit(page === "all" ? null : per_page)
//     //     // .skip(page === "all" ? null : skip)
//     //     .populate("team")
//     //     .populate("assign", "name role");

//     //   lead = leads.map((lead) => {
//     //     if (lead.assign && lead.assign._id == req.user._id) {
//     //       return lead;
//     //     } else {
//     //       const { clientEmail, clientMobile, whatsapp, ...rest } = lead._doc;
//     //       return rest;
//     //     }
//     //   });
//     // }
//     else if (req.user.role === "manager") {
//       const ids = await getTeamUsers(req.user);
//       ids.push(req.user._id);

//       const query = {
//         $or: [
//           {
//             $and: [{ self: true }, { assign: req.user._id }],
//           },
//           {
//             $and: [{ self: false }, { assign: { $in: ids } }],
//           },
//         ],
//       };

//       const leads = await Lead.aggregate([
//         { $match: query },
//         {
//           $lookup: {
//             from: "teams", // Assuming the "team" collection is called "teams"
//             localField: "team",
//             foreignField: "_id",
//             as: "team",
//           },
//         },
//         { $unwind: { path: "$team", preserveNullAndEmptyArrays: true } },
//         {
//           $lookup: {
//             from: "users",
//             localField: "assign",
//             foreignField: "_id",
//             as: "assign",
//           },
//         },
//         { $unwind: { path: "$assign", preserveNullAndEmptyArrays: true } },
//         {
//           $sort: { updatedAt: -1 },
//         },
//         {
//           $addFields: {
//             clientEmail: {
//               $cond: {
//                 if: { $eq: ["$assign._id", req.user._id] },
//                 then: "$clientEmail",
//                 else: null,
//               },
//             },
//             clientMobile: {
//               $cond: {
//                 if: { $eq: ["$assign._id", req.user._id] },
//                 then: "$clientMobile",
//                 else: null,
//               },
//             },
//             whatsapp: {
//               $cond: {
//                 if: { $eq: ["$assign._id", req.user._id] },
//                 then: "$whatsapp",
//                 else: null,
//               },
//             },
//           },
//         },
//         {
//           $project: {
//             clientEmail: 1,
//             clientMobile: 1,
//             whatsapp: 1,
//             team: 1,
//             assign: {
//               name: 1,
//               role: 1,
//             },
//           },
//         },
//       ]);
//     } else if (req.user.role === "assistant_manager") {
//       // const teams = await Team.find({ assistantManager: req.user._id });

//       // const ids = [];
//       // ids.push(req.user._id);

//       // teams.forEach((team) => {
//       //   if (!ids.includes(team.teamLead)) {
//       //     ids.push(team.teamLead);
//       //   }
//       //   if (team.agents && team.agents.length > 0) {
//       //     team.agents.forEach((ag) => {
//       //       ids.push(ag);
//       //     });
//       //   }
//       // });
//       const ids = await getTeamUsers(req.user);
//       ids.push(req.user._id);

//       query = {
//         ...{
//           $or: [
//             {
//               $and: [{ self: true }, { assign: req.user._id }],
//             },
//             {
//               $and: [{ self: false }, { assign: { $in: ids } }],
//             },
//           ],
//         },
//       };

//       // count = await Lead.countDocuments(query); //count total items
//       // pageCount = Math.ceil(count / per_page);
//       // isNextPage = page != pageCount;
//       // isPrevPage = page != 1;

//       const leads = await Lead.find(query)
//         .sort({ updatedAt: -1 })
//         // .limit(page === "all" ? null : per_page)
//         // .skip(page === "all" ? null : skip)
//         .populate("team")
//         .populate("assign", "name role");

//       lead = leads.map((lead) => {
//         if (lead.assign && lead.assign._id == req.user._id) {
//           return lead;
//         } else {
//           const { clientEmail, clientMobile, whatsapp, ...rest } = lead._doc;
//           return rest;
//         }
//       });
//     } else if (req.user.role === "team_lead") {
//       // const teams = await Team.find({ teamLead: req.user._id });

//       // const ids = [];
//       // ids.push(req.user._id);

//       // teams.forEach((team) => {
//       //   if (team.agents && team.agents.length > 0) {
//       //     team.agents.forEach((ag) => {
//       //       ids.push(ag);
//       //     });
//       //   }
//       // });
//       const ids = await getTeamUsers(req.user);
//       ids.push(req.user._id);

//       query = {
//         ...{
//           $or: [
//             {
//               $and: [{ self: true }, { assign: req.user._id }],
//             },
//             {
//               $and: [{ self: false }, { assign: { $in: ids } }],
//             },
//           ],
//         },
//       };

//       // count = await Lead.countDocuments(query); //count total items
//       // pageCount = Math.ceil(count / per_page);
//       // isNextPage = page != pageCount;
//       // isPrevPage = page != 1;

//       const leads = await Lead.find(query)
//         .sort({ updatedAt: -1 })
//         // .limit(page === "all" ? null : per_page)
//         // .skip(page === "all" ? null : skip)
//         .populate("team")
//         .populate("assign", "name role");

//       lead = leads.map((lead) => {
//         if (lead.assign && lead.assign._id == req.user._id) {
//           return lead;
//         } else {
//           const { clientEmail, clientMobile, whatsapp, ...rest } = lead._doc;
//           return rest;
//         }
//       });
//     } else if (req.user.role === "agent") {
//       // count = await Lead.countDocuments({ assign: req.user._id }); //count total items
//       // pageCount = Math.ceil(count / per_page);
//       // isNextPage = page != pageCount;
//       // isPrevPage = page != 1;

//       lead = await Lead.find({ assign: req.user._id })
//         .sort({ updatedAt: -1 })
//         // .limit(page === "all" ? null : per_page)
//         // .skip(page === "all" ? null : skip)
//         .populate("team")
//         .populate("assign", "name role");
//     }

//     // res.status(200).json({
//     //   ...(page !== "all" && {
//     //     pagination: {
//     //       isNextPage,
//     //       isPrevPage,
//     //       currentPage: page,
//     //       totalPage: pageCount,
//     //       per_page,
//     //       totalItem: count,
//     //     },
//     //   }),
//     //   leads: lead,
//     // });
//     res.status(200).json(lead);
//   } catch (err) {
//     console.log(err);
//     res.status(500).json("Internal Server Error");
//   }
// });
router.get("/", verifyToken, async (req, res) => {
  let query = {};

  try {
    let lead = [];

    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      lead = await Lead.find(query)
        .sort({ updatedAt: -1 })
        .populate("assign", "name role")
        .populate("team");
    } else if (req.user.role === "sr_manager") {
      const ids = await getTeamUsers(req.user);
      console.log("Team users' IDs for sr_manager:", ids);
      ids.push(req.user._id);

      query = {
        assign: {
          $in: ids,
        },
      };
      lead = await Lead.find(query)
        .sort({ updatedAt: -1 })
        .populate("team")
        .populate("assign", "name role");
    } else if (req.user.role === "manager") {
      const ids = await getTeamUsers(req.user);
      console.log("Team users' IDs for manager:", ids);
      ids.push(req.user._id);

      query = {
        $or: [
          {
            $and: [{ self: true }, { assign: req.user._id }],
          },
          {
            $and: [{ self: false }, { assign: { $in: ids } }],
          },
        ],
      };

      lead = await Lead.aggregate([
        { $match: query },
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
            localField: "assign",
            foreignField: "_id",
            as: "assign",
          },
        },
        { $unwind: { path: "$assign", preserveNullAndEmptyArrays: true } },
        {
          $project: {
            name: 1,
            clientName: 1,
            clientEmail: {
              $cond: {
                if: { $eq: ["$assign._id", req.user._id] },
                then: "$clientEmail",
                else: null,
              },
            },
            clientMobile: {
              $cond: {
                if: { $eq: ["$assign._id", req.user._id] },
                then: "$clientMobile",
                else: null,
              },
            },
            whatsapp: {
              $cond: {
                if: { $eq: ["$assign._id", req.user._id] },
                then: "$whatsapp",
                else: null,
              },
            },
            status: 1,
            type: 1,
            callLogs: 1,
            createdAt: 1,
            updatedAt: 1,
            team: 1,
            assign: {
              _id: 1,
              name: 1,
              role: 1,
            },
          },
        },
      ]);
    } else if (req.user.role === "assistant_manager") {
      const ids = await getTeamUsers(req.user);
      ids.push(req.user._id);

      query = {
        $or: [
          {
            $and: [{ self: true }, { assign: req.user._id }],
          },
          {
            $and: [{ self: false }, { assign: { $in: ids } }],
          },
        ],
      };

      lead = await Lead.aggregate([
        { $match: query },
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
            localField: "assign",
            foreignField: "_id",
            as: "assign",
          },
        },
        { $unwind: { path: "$assign", preserveNullAndEmptyArrays: true } },

        {
          $project: {
            name: 1,
            clientName: 1,
            clientEmail: {
              $cond: {
                if: { $eq: ["$assign._id", req.user._id] },
                then: "$clientEmail",
                else: null,
              },
            },
            clientMobile: {
              $cond: {
                if: { $eq: ["$assign._id", req.user._id] },
                then: "$clientMobile",
                else: null,
              },
            },
            whatsapp: {
              $cond: {
                if: { $eq: ["$assign._id", req.user._id] },
                then: "$whatsapp",
                else: null,
              },
            },
            status: 1,
            type: 1,
            callLogs: 1,
            createdAt: 1,
            updatedAt: 1,
            team: 1,
            assign: {
              _id: 1,
              name: 1,
              role: 1,
            },
          },
        },
      ]);
    } else if (req.user.role === "team_lead") {
      const ids = await getTeamUsers(req.user);
      ids.push(req.user._id);

      query = {
        $or: [
          {
            $and: [{ self: true }, { assign: req.user._id }],
          },
          {
            $and: [{ self: false }, { assign: { $in: ids } }],
          },
        ],
      };

      lead = await Lead.aggregate([
        { $match: query },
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
            localField: "assign",
            foreignField: "_id",
            as: "assign",
          },
        },
        { $unwind: { path: "$assign", preserveNullAndEmptyArrays: true } },

        {
          $project: {
            name: 1,
            clientName: 1,
            clientEmail: {
              $cond: {
                if: { $eq: ["$assign._id", req.user._id] },
                then: "$clientEmail",
                else: null,
              },
            },
            clientMobile: {
              $cond: {
                if: { $eq: ["$assign._id", req.user._id] },
                then: "$clientMobile",
                else: null,
              },
            },
            whatsapp: {
              $cond: {
                if: { $eq: ["$assign._id", req.user._id] },
                then: "$whatsapp",
                else: null,
              },
            },
            status: 1,
            type: 1,
            callLogs: 1,
            createdAt: 1,
            updatedAt: 1,
            team: 1,
            assign: {
              _id: 1,
              name: 1,
              role: 1,
            },
          },
        },
      ]);
    } else if (req.user.role === "agent") {
      lead = await Lead.find({ assign: req.user._id })
        .sort({ updatedAt: -1 })
        .populate("team")
        .populate("assign", "name role");
    }

    res.status(200).json(lead);
  } catch (err) {
    console.log("Error:", err);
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
  const { assign, srManager, leads } = req.body;
  const connection = socket.connection();
  const participents = [];
  const expo = new Expo();

  try {
    const user = await User.findById(assign).select(
      "name email notifications deviceId"
    );
    if (!user) return res.status(404).json("User not found");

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

    const lds = await Lead.find({ _id: { $in: leads } });

    lds.forEach(async (lead) => {
      lead.team = team;
      lead.assign = assign;
      lead.status = "assign";
      lead.statusInfo = "";

      await lead.save();
    });

    const message = `${
      leads.length > 1 ? leads.length + " " + "New Leads" : "New Lead"
    } Assigned`;

    user.notifications.unshift({
      message,
      type: "Lead",
    });

    const updated = await Lead.updateMany(
      { _id: { $in: leads } },
      { $set: { team, assign, status: "assign", statusInfo: "" } }
    );

    if (team) {
      participents.push(team.srManager);
      participents.push(team.manager);
      participents.push(team.assistantManager);
      participents.push(team.teamLead);
    }
    //adding notification
    // leads.forEach(async (lead) => {
    //   user.notifications.unshift({
    //     message: `New Lead Assigned ${lead.clientName}`,
    //     type: "Lead",
    //     dataId: lead,
    //   });
    // });
    await user.save();

    //if you want multiple email then paste in loop
    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: user.email, // Recipient's email address
      subject: "AXP Connect",
      text: message,
    };
    if (connection) {
      connection.emit("Assign Lead", {
        type: "Lead",
        participents,
        actionBy: req.user._id,
        notifyUsers: [user._id],
        message,
      });
    }
    mailService(mailOptions);

    if (user.deviceId) {
      if (Expo.isExpoPushToken(user.deviceId)) {
        expo.sendPushNotificationsAsync([
          {
            to: user.deviceId,
            title: "Lead",
            body: message,
          },
        ]);
      }
    }

    res.status(200).json("Leads assigned successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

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

    if (req.body.status) {
      lead.status = req.body.status;
    }
    lead.statusInfo = req.body.statusInfo;
    lead.comments = req.body.comments;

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
      }

      match.push({
        assign: {
          $in: ids,
        },
      });
      const selfLeads = await Lead.find({
        $and: [{ self: true }, { assign: req.user._id }],
      })
        .populate("assign", "name role")
        .sort({ updatedAt: -1 });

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
      }

      match.push({
        assign: {
          $in: ids,
        },
      });

      const selfLeads = await Lead.find({
        $and: [{ self: true }, { assign: req.user._id }],
      })
        .populate("assign", "name role")
        .sort({ createdAt: -1 });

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

      if (agent) {
        let check = await checkInTeam(req.user, agent);
        if (check.length > 0) {
          ids.push(agent);
        }
      } else {
        ids = await getTeamUsers(req.user);
      }

      match.push({
        assign: {
          $in: ids,
        },
      });

      const selfLeads = await Lead.find({
        $and: [{ self: true }, { assign: req.user._id }],
      })
        .populate("assign", "name role")
        .sort({ updatedAt: -1 });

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

// router.post("/filterLeads", verifyToken, async (req, res) => {
//   const {
//     type,
//     startDate,
//     status,
//     endDate,
//     srManager,
//     manager,
//     assistantManager,
//     teamLead,
//     agent,
//   } = req.body;
//   const match = [];

//   const cloneStartDate = startDate ? new Date(startDate) : new Date();
//   const cloneEndDate = endDate ? new Date(endDate) : new Date();

//   cloneStartDate.setHours(0, 0, 0, 0);
//   cloneEndDate.setHours(23, 59, 59, 999);

//   match.push({
//     createdAt: {
//       $gte: cloneStartDate,
//       $lte: cloneEndDate,
//     },
//   });

//   if (type) {
//     match.push({ type });
//   }
//   if (status) {
//     match.push({ status });
//   }

//   try {
//     let lead = [];

//     if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
//       if (agent) {
//         match.push({ assign: agent });
//       } else if (teamLead) {
//         match.push({ assign: teamLead });
//       } else if (assistantManager) {
//         match.push({ assign: assistantManager });
//       } else if (manager) {
//         match.push({ assign: manager });
//       } else if (srManager) {
//         match.push({ assign: srManager });
//       }

//       lead = await Lead.find({
//         $and: match,
//       })
//         .populate("assign", "name role")
//         .populate("team")
//         .sort({ createdAt: -1 });
//     } else if (req.user.role === "sr_manager") {
//       const teams = await Team.find({ srManager: req.user._id });

//       const usersInTeam = [];
//       const userIds = [];

//       usersInTeam.push(req.user._id);

//       //itrate over teams and get unique users
//       teams.forEach((team) => {
//         if (team.manager && !usersInTeam.includes(team.manager)) {
//           usersInTeam.push(team.manager.toString());
//         }
//         if (
//           team.assistantManager &&
//           !usersInTeam.includes(team.assistantManager)
//         ) {
//           usersInTeam.push(team.assistantManager.toString());
//         }
//         if (team.teamLead && !usersInTeam.includes(team.teamLead)) {
//           usersInTeam.push(team.teamLead.toString());
//         }
//         team.agents.forEach((agent) => {
//           if (agent && !usersInTeam.includes(agent)) {
//             usersInTeam.push(agent.toString());
//           }
//         });
//       });

//       if (agent) {
//         if (usersInTeam.includes(agent)) {
//           userIds.push(agent);
//         }
//       } else if (teamLead) {
//         if (usersInTeam.includes(teamLead)) {
//           userIds.push(teamLead);
//         }
//       } else if (assistantManager) {
//         if (usersInTeam.includes(assistantManager)) {
//           userIds.push(assistantManager);
//         }
//       } else if (manager) {
//         if (usersInTeam.includes(manager)) {
//           userIds.push(manager);
//         }
//       } else {
//         usersInTeam.forEach((user) => userIds.push(user));
//       }
//       match.push({
//         assign: {
//           $in: userIds,
//         },
//       });

//       const teamSelfLeads = await Lead.find({
//         $and: [...match, { self: true }],
//       })
//         .populate("assign", "name role")
//         .sort({ createdAt: -1 });

//       const nonSelfLeads = await Lead.find({
//         $and: [...match, { self: false }],
//       })
//         .populate("team")
//         .populate("assign", "name role")
//         .sort({ createdAt: -1 });

//       // const filtered = nonSelfLeads.filter((lead) => {
//       //   if (lead.team && lead.team.srManager == req.user._id) {
//       //     return lead;
//       //   }
//       // });

//       lead = [...teamSelfLeads, ...nonSelfLeads];
//     } else if (req.user.role === "manager") {
//       const teams = await Team.find({
//         manager: req.user._id,
//       });

//       const usersInTeam = [];
//       const userIds = [];

//       usersInTeam.push(req.user._id);

//       //itrate over teams and get unique users
//       teams.forEach((team) => {
//         if (
//           team.assistantManager &&
//           !usersInTeam.includes(team.assistantManager)
//         ) {
//           usersInTeam.push(team.assistantManager.toString());
//         }
//         if (team.teamLead && !usersInTeam.includes(team.teamLead)) {
//           usersInTeam.push(team.teamLead.toString());
//         }
//         team.agents.forEach((agent) => {
//           if (agent && !usersInTeam.includes(agent)) {
//             usersInTeam.push(agent.toString());
//           }
//         });
//       });

//       if (agent) {
//         if (usersInTeam.includes(agent)) {
//           userIds.push(agent);
//         }
//       } else if (teamLead) {
//         if (usersInTeam.includes(teamLead)) {
//           userIds.push(teamLead);
//         }
//       } else if (assistantManager) {
//         if (usersInTeam.includes(assistantManager)) {
//           userIds.push(assistantManager);
//         }
//       } else if (manager) {
//         if (usersInTeam.includes(manager)) {
//           userIds.push(manager);
//         }
//       } else {
//         usersInTeam.forEach((user) => userIds.push(user));
//       }

//       match.push({
//         assign: {
//           $in: userIds,
//         },
//       });
//       const selfLeads = await Lead.find({
//         $and: [{ self: true }, { assign: req.user._id }],
//       })
//         .populate("assign", "name role")
//         .sort({ createdAt: -1 });

//       const nonSelfLeads = await Lead.find({
//         $and: [...match, { self: false }],
//       })
//         .populate("team")
//         .populate("assign", "name role")
//         .sort({ createdAt: -1 });

//       const modified = nonSelfLeads.map((lead) => {
//         if (lead.assign && lead.assign._id == req.user._id) {
//           return lead;
//         } else {
//           const { clientEmail, clientMobile, whatsapp, ...rest } = lead._doc;
//           return rest;
//         }
//       });

//       lead = [...selfLeads, ...modified];
//     } else if (req.user.role === "assistant_manager") {
//       const teams = await Team.find({
//         assistantManager: req.user._id,
//       });

//       const usersInTeam = [];
//       const userIds = [];

//       usersInTeam.push(req.user._id);

//       //itrate over teams and get unique users
//       teams.forEach((team) => {
//         if (team.teamLead && !usersInTeam.includes(team.teamLead)) {
//           usersInTeam.push(team.teamLead.toString());
//         }
//         team.agents.forEach((agent) => {
//           if (agent && !usersInTeam.includes(agent)) {
//             usersInTeam.push(agent.toString());
//           }
//         });
//       });

//       if (agent) {
//         if (usersInTeam.includes(agent)) {
//           userIds.push(agent);
//         }
//       } else if (teamLead) {
//         if (usersInTeam.includes(teamLead)) {
//           userIds.push(teamLead);
//         }
//       } else {
//         usersInTeam.forEach((user) => userIds.push(user));
//       }

//       match.push({
//         assign: {
//           $in: userIds,
//         },
//       });
//       const selfLeads = await Lead.find({
//         $and: [{ self: true }, { assign: req.user._id }],
//       })
//         .populate("assign", "name role")
//         .sort({ createdAt: -1 });

//       const nonSelfLeads = await Lead.find({
//         $and: [...match, { self: false }],
//       })
//         .populate("team")
//         .populate("assign", "name role")
//         .sort({ createdAt: -1 });

//       const modified = nonSelfLeads.map((lead) => {
//         if (lead.assign && lead.assign._id == req.user._id) {
//           return lead;
//         } else {
//           const { clientEmail, clientMobile, whatsapp, ...rest } = lead._doc;
//           return rest;
//         }
//       });

//       lead = [...selfLeads, ...modified];
//     } else if (req.user.role === "team_lead") {
//       const teams = await Team.find({
//         teamLead: req.user._id,
//       });

//       const usersInTeam = [];
//       const userIds = [];

//       usersInTeam.push(req.user._id);

//       //itrate over teams and get unique users
//       teams.forEach((team) => {
//         team.agents.forEach((agent) => {
//           if (agent && !usersInTeam.includes(agent)) {
//             usersInTeam.push(agent.toString());
//           }
//         });
//       });

//       if (agent) {
//         if (usersInTeam.includes(agent)) {
//           userIds.push(agent);
//         }
//       } else {
//         usersInTeam.forEach((user) => userIds.push(user));
//       }

//       match.push({
//         assign: {
//           $in: userIds,
//         },
//       });
//       const selfLeads = await Lead.find({
//         $and: [{ self: true }, { assign: req.user._id }],
//       })
//         .populate("assign", "name role")
//         .sort({ createdAt: -1 });

//       const nonSelfLeads = await Lead.find({
//         $and: [...match, { self: false }],
//       })
//         .populate("team")
//         .populate("assign", "name role")
//         .sort({ createdAt: -1 });

//       const modified = nonSelfLeads.map((lead) => {
//         if (lead.assign && lead.assign._id == req.user._id) {
//           return lead;
//         } else {
//           const { clientEmail, clientMobile, whatsapp, ...rest } = lead._doc;
//           return rest;
//         }
//       });

//       lead = [...selfLeads, ...modified];
//     } else if (req.user.role === "agent") {
//       lead = await Lead.find({
//         $and: [...match, { assign: req.user._id }],
//       })
//         .populate("team")
//         .populate("assign", "name role")
//         .sort({ createdAt: -1 });
//     }

//     res.status(200).json(lead);
//   } catch (err) {
//     console.log(err);
//     res.status(500).json("Internal Server Error");
//   }
// });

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

    if (!lead) return res.status(404).json("Lead not found");

    res.status(200).json(lead);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
