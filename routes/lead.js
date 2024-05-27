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
let supSubAdmin = ["sup_admin", "sub_admin"];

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
      localField: "assign",
      foreignField: "_id",
      as: "assign",
    },
  },
  { $unwind: { path: "$assign", preserveNullAndEmptyArrays: true } },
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
  const search = req?.query?.search;
  // const sort = req.query.sort || "";
  const page = parseInt(req?.query?.page || 1);
  const limit = parseInt(req.query.limit || 10);

  const skip = (page - 1) * limit;

  try {
    let match = [];
    let query = [];

    if (supSubAdmin.includes(req.user.role)) {
      query = [
        ...match,
        ...commonGetLeadQuery,
        {
          $project: {
            _id: 1,
            name: 1,
            clientName: 1,
            clientMobile: 1,
            clientEmail: 1,
            whatsapp: 1,
            status: 1,
            comments: 1,
            type: 1,
            self: 1,
            team: 1,
            assign: {
              _id: "$assign._id",
              name: "$assign.name",
              email: "$assign.email",
              role: "$assign.role",
              customId: "$assign.customId",
            },
          },
        },
        {
          $facet: {
            pagination: [
              { $count: "totalItem" }, // count total documents
              {
                $addFields: {
                  currentPage: page,
                  limit: limit,
                  totalPage: {
                    $ceil: { $divide: ["$totalItem", limit] },
                  },
                  isNextPage: {
                    $cond: {
                      if: {
                        $gt: [
                          { $ceil: { $divide: ["$totalItem", limit] } },
                          page,
                        ],
                      },
                      then: true,
                      else: false,
                    },
                  },
                  isPrevPage: {
                    $cond: {
                      if: { $gt: [page, 1] },
                      then: true,
                      else: false,
                    },
                  },
                },
              },
            ],
            data: [{ $skip: skip }, { $limit: limit }],
          },
        },
        {
          $project: {
            pagination: { $arrayElemAt: ["$pagination", 0] },
            data: 1,
          },
        },
      ];
    } else if (req.user.role === "sr_manager") {
      const ids = await getTeamUsers(req.user);
      ids.push(new mongoose.Types.ObjectId(req.user._id));

      match.push({
        $match: {
          assign: { $in: ids },
        },
      });

      query = [
        ...match,
        ...commonGetLeadQuery,
        {
          $project: {
            _id: 1,
            name: 1,
            clientName: 1,
            clientMobile: 1,
            clientEmail: 1,
            whatsapp: 1,
            status: 1,
            comments: 1,
            type: 1,
            self: 1,
            team: 1,
            assign: {
              _id: "$assign._id",
              name: "$assign.name",
              email: "$assign.email",
              role: "$assign.role",
              customId: "$assign.customId",
            },
          },
        },
        {
          $facet: {
            pagination: [
              { $count: "totalItem" }, // count total documents
              {
                $addFields: {
                  currentPage: page,
                  limit: limit,
                  totalPage: {
                    $ceil: { $divide: ["$totalItem", limit] },
                  },
                  isNextPage: {
                    $cond: {
                      if: {
                        $gt: [
                          { $ceil: { $divide: ["$totalItem", limit] } },
                          page,
                        ],
                      },
                      then: true,
                      else: false,
                    },
                  },
                  isPrevPage: {
                    $cond: {
                      if: { $gt: [page, 1] },
                      then: true,
                      else: false,
                    },
                  },
                },
              },
            ],
            data: [{ $skip: skip }, { $limit: limit }],
          },
        },
        {
          $project: {
            pagination: { $arrayElemAt: ["$pagination", 0] },
            data: 1,
          },
        },
      ];
    } else {
      const ids = await getTeamUsers(req.user);
      ids.push(new mongoose.Types.ObjectId(req.user._id));

      match.push({
        $match: {
          $or: [
            {
              $and: [
                { self: true },
                { assign: new mongoose.Types.ObjectId(req.user._id) },
              ],
            },
            { $and: [{ self: false }, { assign: { $in: ids } }] },
          ],
        },
      });

      query = [
        ...match,
        ...commonGetLeadQuery,
        {
          $project: {
            name: 1,
            clientName: 1,
            clientEmail: {
              $cond: {
                if: {
                  $eq: [
                    "$assign._id",
                    new mongoose.Types.ObjectId(req.user._id),
                  ],
                },
                then: "$clientEmail",
                else: null,
              },
            },
            clientMobile: {
              $cond: {
                if: {
                  $eq: [
                    "$assign._id",
                    new mongoose.Types.ObjectId(req.user._id),
                  ],
                },
                then: "$clientMobile",
                else: null,
              },
            },
            whatsapp: {
              $cond: {
                if: {
                  $eq: [
                    "$assign._id",
                    new mongoose.Types.ObjectId(req.user._id),
                  ],
                },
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
        {
          $facet: {
            pagination: [
              { $count: "totalItem" }, // count total documents
              {
                $addFields: {
                  currentPage: page,
                  limit: limit,
                  totalPage: {
                    $ceil: { $divide: ["$totalItem", limit] },
                  },

                  isNextPage: {
                    $cond: {
                      if: {
                        $gt: [
                          { $ceil: { $divide: ["$totalItems", limit] } },
                          page,
                        ],
                      },
                      then: true,
                      else: false,
                    },
                  },
                  isPrevPage: {
                    $cond: {
                      if: { $gt: [page, 1] },
                      then: true,
                      else: false,
                    },
                  },
                },
              },
            ],
            data: [{ $skip: skip }, { $limit: limit }],
          },
        },
        {
          $project: {
            pagination: { $arrayElemAt: ["$pagination", 0] },
            data: 1,
          },
        },
      ];
    }

    const lead = await Lead.aggregate(query);
    res.status(200).json(lead[0] || {});
  } catch (err) {
    console.log("Error:", err);
    res.status(500).json("Internal Server Error");
  }
});

// router.get("/", verifyToken, async (req, res) => {
//   let query = {};

//   try {
//     let lead = [];

//     if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
//       lead = await Lead.find(query)
//         .sort({ updatedAt: -1 })
//         .populate("assign", "name role")
//         .populate("team");
//     } else if (req.user.role === "sr_manager") {
//       const ids = await getTeamUsers(req.user);
//       console.log("Team users' IDs for sr_manager:", ids);
//       ids.push(req.user._id);

//       query = {
//         assign: {
//           $in: ids,
//         },
//       };
//       lead = await Lead.find(query)
//         .sort({ updatedAt: -1 })
//         .populate("team")
//         .populate("assign", "name role");
//     } else if (req.user.role === "manager") {
//       const ids = await getTeamUsers(req.user);
//       console.log("Team users' IDs for manager:", ids);
//       ids.push(req.user._id);

//       query = {
//         $or: [
//           {
//             $and: [{ self: true }, { assign: req.user._id }],
//           },
//           {
//             $and: [{ self: false }, { assign: { $in: ids } }],
//           },
//         ],
//       };

//       lead = await Lead.aggregate([
//         { $match: query },
//         { $sort: { updatedAt: -1 } },
//         {
//           $lookup: {
//             from: "teams",
//             localField: "team",
//             foreignField: "_id",
//             as: "team",
//           },
//         },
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
//           $project: {
//             name: 1,
//             clientName: 1,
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
//             status: 1,
//             type: 1,
//             callLogs: 1,
//             createdAt: 1,
//             updatedAt: 1,
//             team: 1,
//             assign: {
//               _id: 1,
//               name: 1,
//               role: 1,
//             },
//           },
//         },
//       ]);
//     } else if (req.user.role === "assistant_manager") {
//       const ids = await getTeamUsers(req.user);
//       ids.push(req.user._id);

//       query = {
//         $or: [
//           {
//             $and: [{ self: true }, { assign: req.user._id }],
//           },
//           {
//             $and: [{ self: false }, { assign: { $in: ids } }],
//           },
//         ],
//       };

//       lead = await Lead.aggregate([
//         { $match: query },
//         { $sort: { updatedAt: -1 } },
//         {
//           $lookup: {
//             from: "teams",
//             localField: "team",
//             foreignField: "_id",
//             as: "team",
//           },
//         },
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
//           $project: {
//             name: 1,
//             clientName: 1,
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
//             status: 1,
//             type: 1,
//             callLogs: 1,
//             createdAt: 1,
//             updatedAt: 1,
//             team: 1,
//             assign: {
//               _id: 1,
//               name: 1,
//               role: 1,
//             },
//           },
//         },
//       ]);
//     } else if (req.user.role === "team_lead") {
//       const ids = await getTeamUsers(req.user);
//       ids.push(req.user._id);

//       query = {
//         $or: [
//           {
//             $and: [{ self: true }, { assign: req.user._id }],
//           },
//           {
//             $and: [{ self: false }, { assign: { $in: ids } }],
//           },
//         ],
//       };

//       lead = await Lead.aggregate([
//         { $match: query },
//         { $sort: { updatedAt: -1 } },
//         {
//           $lookup: {
//             from: "teams",
//             localField: "team",
//             foreignField: "_id",
//             as: "team",
//           },
//         },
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
//           $project: {
//             name: 1,
//             clientName: 1,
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
//             status: 1,
//             type: 1,
//             callLogs: 1,
//             createdAt: 1,
//             updatedAt: 1,
//             team: 1,
//             assign: {
//               _id: 1,
//               name: 1,
//               role: 1,
//             },
//           },
//         },
//       ]);
//     } else if (req.user.role === "agent") {
//       lead = await Lead.find({ assign: req.user._id })
//         .sort({ updatedAt: -1 })
//         .populate("team")
//         .populate("assign", "name role");
//     }

//     res.status(200).json(lead);
//   } catch (err) {
//     console.log("Error:", err);
//     res.status(500).json("Internal Server Error");
//   }
// });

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
    { $set: { team, assign, status: "assign", statusInfo: "" } }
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
