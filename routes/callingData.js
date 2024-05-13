const router = require("express").Router();
const CallingData = require("../model/callingData");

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
    console.log("faffafafffafa");
    let callingData;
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
            callingData = await CallingData.create(
                data.map((lead) => ({
                    ...lead,
                    team: team._id,
                    assign,
                    status: "new",
                    comments: "",
                }))
            );
        } else {
            callingData = await CallingData.create({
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
            callingData = await callingData.create({
            ...data,
            status: "new",
            assign: req.user._id,
            self: true,
          });
        }
      }
  
      //if operation not successfull
      if (!callingData) return res.status(401).json("Something went wrong");
  
      const message = `${
        callingData instanceof Array
          ? callingData.length > 1
            ? callingData.length + " " + "New Calling Data Assigned"
            : "New Calling Data Assigned"
          : "New Calling Data Assigned"
      }`;
  
      user.notifications.unshift({
        message,
        type: "callingData",
      });
  
      await user.save();
  
      if (connection) {
        connection.emit("Add Calling Data", {
          type: "callingData",
          id: callingData._id,
          actionBy: req.user._id,
          notifyUsers: [user._id],
          message: message,
        });
      }
  
      res.status(201).json(callingData);
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal Server Error");
    }
  });

  router.get("/", verifyToken, async (req, res) => {
    console.log("daatatta???????????????????",req.query);
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    let query = {};
  
    try {
      let lead = [];
  
      if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
       
        lead = await CallingData.find(query)
          .sort({ updatedAt: -1 })
          .skip(skip)
         .limit(limit)
          .populate("assign", "name role")
          .populate("team");
          console.log(">>>>>>>>>>>>>>>>>>>>",lead);
      }
    else if (req.user.role === "sr_manager") {
        const teams = await Team.find({ srManager: req.user._id }).distinct('_id');
        lead = await CallingData.find({ assign: { $in: [req.user._id, ...teams] } })
            .sort({ updatedAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate("team")
            .populate("assign", "name role");
    }
    else if (req.user.role === "manager") {
        const teams = await Team.find({ manager: req.user._id }).distinct('_id');
        const ids = [req.user._id, ...teams];
        const leads = await CallingData.find({
            $or: [
                { $and: [{ self: true }, { assign: req.user._id }] },
                { $and: [{ self: false }, { assign: { $in: ids } }] }
            ]
        }).sort({ updatedAt: -1 }) .skip(skip)
        .limit(limit).populate("team").populate("assign", "name role");
        lead = leads.map((lead) => {
            if (lead.assign && lead.assign._id == req.user._id) {
                return lead;
            } else {
                const { clientEmail, clientMobile, whatsapp, ...rest } = lead.toObject();
                return rest;
            }
        });
    }
    else if (req.user.role === "assistant_manager") {
        const teams = await Team.find({ assistantManager: req.user._id }).distinct('_id');
        const ids = [req.user._id, ...teams];
        const leads = await CallingData.find({
            $or: [
                { $and: [{ self: true }, { assign: req.user._id }] },
                { $and: [{ self: false }, { assign: { $in: ids } }] }
            ]
        }).sort({ updatedAt: -1 }).skip(skip)
        .limit(limit).populate("team").populate("assign", "name role");
        lead = leads.map((lead) => {
            if (lead.assign && lead.assign._id == req.user._id) {
                return lead;
            } else {
                const { clientEmail, clientMobile, whatsapp, ...rest } = lead.toObject();
                return rest;
            }
        });
    }
    
  
    else if (req.user.role === "team_lead") {
        const teams = await Team.find({ teamLead: req.user._id }).distinct('_id');
        const ids = [req.user._id, ...teams];
        const leads = await CallingData.find({
            $or: [
                { $and: [{ self: true }, { assign: req.user._id }] },
                { $and: [{ self: false }, { assign: { $in: ids } }] }
            ]
        }).sort({ updatedAt: -1 }).populate("team").populate("assign", "name role");
        lead = leads.map((lead) => {
            if (lead.assign && lead.assign._id == req.user._id) {
                return lead;
            } else {
                const { clientEmail, clientMobile, whatsapp, ...rest } = lead.toObject();
                return rest;
            }
        });
    }
    
    else if (req.user.role === "agent") {
        lead = await CallingData.find({ assign: req.user._id })
            .sort({ updatedAt: -1 })
            .populate("team")
            .populate("assign", "name role");
    }
    
      res.status(200).json(lead);
    }
     catch (err) {
      console.log(err);
      res.status(500).json("Internal Server Error");
    }
  });

  router.delete("/:id", isSupAndSubAdmin, async (req, res) => {
    console.log("daata????",req.params.id);
    const connection = socket.connection();
  
    try {
      await CallingData.findByIdAndDelete(req.params.id);
  
      if (connection) {
        connection.emit("Delete Calling Data", {
          type: "calling_data",
          actionBy: req.user._id,
        });
      }
  
      res.status(200).json("Calling Data successfully deleted.");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  });

//   router.put("/callingDataAssignById", verifyToken, async (req, res) => {
//     const { assign,  callingData } = req.body;
//     // const { assign, srManager, leads } = req.body;
//     const connection = socket.connection();
//     const participents = [];
//     const expo = new Expo();
  
//     try {
//       const user = await User.findById(assign).select(
//         "name email notifications deviceId"
//       );
//       if (!user) return res.status(404).json("User not found");

//      if (!(user.role === "sup_admin" || user.role === "sub_admin")) {
//         if (!checkInTeam(req.user, user._id)) {
//             return res.status(401).json("Only sub-admins, sup-admins, or users assigned in teams can assign calling data.");
//         }
//     }

//     const team = await Team.findOne({
//         $or: [
//             { srManager: assign },
//             { manager: assign },
//             { assistantManager: assign },
//             { teamLead: assign },
//             { agents: assign }
//         ]
//     });
//     if (!team) return res.status(401).json("Team not found");

//     // Update calling data
//     await CallingData.updateMany(
//         { _id: { $in: callingData } },
//         { $set: { team, assign, status: "assign", statusInfo: "" } }
//     );

  
//       const lds = await CallingData.find({ _id: { $in: callingData } });
  
//       lds.forEach(async (callingData) => {
//         callingData.team = team;
//         callingData.assign = assign;
//         callingData.status = "assign";
//         callingData.statusInfo = "";
  
//         await callingData.save();
//       });
  
//       const message = `${
//         CallingData.length > 1 ? CallingData.length + " " + "New Calling Data" : "New Calling Data"
//       } Assigned`;
  
//       user.notifications.unshift({
//         message,
//         type: "calling_data",
//       });
  
//       const updated = await CallingData.updateMany(
//         { _id: { $in: CallingData } },
//         { $set: { team, assign, status: "assign", statusInfo: "" } }
//       );
  
//       if (team) {
//         participents.push(team.srManager);
//         participents.push(team.manager);
//         participents.push(team.assistantManager);
//         participents.push(team.teamLead);
//       }
    
//       await user.save();
  
//       const mailOptions = {
//         from: process.env.SMTP_EMAIL, // Sender's email address
//         to: user.email, // Recipient's email address
//         subject: "AXP Connect",
//         text: message,
//       };
//       if (connection) {
//         connection.emit("Assign Calling Data", {
//           type: "calling_data",
//           participents,
//           actionBy: req.user._id,
//           notifyUsers: [user._id],
//           message,
//         });
//       }
//       mailService(mailOptions);
  
//       if (user.deviceId) {
//         if (Expo.isExpoPushToken(user.deviceId)) {
//           expo.sendPushNotificationsAsync([
//             {
//               to: user.deviceId,
//               title: "calling_data",
//               body: message,
//             },
//           ]);
//         }
//       }
  
//       res.status(200).json("Calling Data assigned successfully");
//     } catch (err) {
//       console.log(err);
//       res.status(500).json("Internal server error");
//     }
//   });
router.put("/callingDataAssignById", verifyToken, async (req, res) => {
    const { assign, callingData } = req.body;
    const connection = socket.connection();
    const participents = [];
    const expo = new Expo();

    try {
        const user = await User.findById(assign).select(
                    "name email notifications deviceId"
                  );
        if (!user) return res.status(404).json("User not found");

        if (user.role === "sup_admin" || user.role === "sub_admin") {
            await assignCallingData(user._id, callingData);
        } else {
            const canAssignData = await checkInTeam(req.user, user._id);
            if (!canAssignData.length>0) {
                return res.status(401).json("You can only assign calling data to users in the same team.");
            }
            await assignCallingData(user._id, callingData);
        }

        res.status(200).json("Calling Data assigned successfully");
    } catch (err) {
        console.log(err);
        res.status(500).json("Internal server error");
    }
});

async function assignCallingData(assign, callingData) {
    const team = await Team.findOne({
        $or: [
            { srManager: assign },
            { manager: assign },
            { assistantManager: assign },
            { teamLead: assign },
            { agents: assign }
        ]
    });
    if (!team) throw new Error("Team not found");

    await CallingData.updateMany(
        { _id: { $in: callingData } },
        { $set: { team, assign, status: "assign", statusInfo: "" } }
    );

    const lds = await CallingData.find({ _id: { $in: callingData } });
    const message = `${lds.length > 1 ? lds.length + " New Calling Data" : "New Calling Data"} Assigned`;

    const user = await User.findById(assign).select("name email notifications deviceId");
    if (!user) throw new Error("User not found");
    user.notifications.unshift({ message, type: "calling_data" });
    await user.save();

    const mailOptions = { from: process.env.SMTP_EMAIL, to: user.email, subject: "AXP Connect", text: message };
    const connection = socket.connection();
    if (connection) {
        connection.emit("Assign Calling Data", { type: "calling_data", participents: getTeamMembers(team), actionBy: req.user._id, notifyUsers: [user._id], message });
    }
    mailService(mailOptions);

    const expo = new Expo();
    if (user.deviceId && Expo.isExpoPushToken(user.deviceId)) {
        expo.sendPushNotificationsAsync([{ to: user.deviceId, title: "calling_data", body: message }]);
    }
}
  router.post("/deleteCallingDataByIds", isSupAndSubAdmin, async (req, res) => {
    const connection = socket.connection();
  
    try {
      const result = await CallingData.deleteMany({
        _id: {
          $in: req.body,
        },
      });
  
      if (connection) {
        connection.emit("Delete Calling Data", {
          type: "calling_data",
          actionBy: req.user._id,
        });
      }
  
      res.status(200).json("Calling Data deleted successfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  });
  router.put("/callingDataUpdateById/:id", isSupAndSubAdmin, async (req, res) => {
    const connection = socket.connection();
    const participents = [];
  
    try {
      const { data, assign, srManager } = req.body;
      const lead = await CallingData.findById(req.params.id).populate("team");
  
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
        connection.emit("Update Calling Data", {
          type: "calling_data",
          participents,
          actionBy: req.user._id,
          notifyUsers: [lead.assign && lead.assign._id],
          message: "Calling Data Updated",
        });
      }
  
      res.status(200).json("Calling Data Updated successfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  });
  router.post("/statusUpdateById/:id", verifyToken, async (req, res) => {
    const connection = socket.connection();
    const participents = [];
  
    try {
      const lead = await CallingData.findById(req.params.id);
  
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
        connection.emit("Update Calling Data", {
          type: "calling_data",
          participents,
          actionBy: req.user._id,
        });
      }
  
      res.status(200).json("Calling Data updated successfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  });
  router.post("/filterCallingData", verifyToken, async (req, res) => {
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
  
        lead = await CallingData.find({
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
  
        lead = await CallingData.find({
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
        const selfLeads = await CallingData.find({
          $and: [{ self: true }, { assign: req.user._id }],
        })
          .populate("assign", "name role")
          .sort({ updatedAt: -1 });
  
        const nonSelfLeads = await CallingData.find({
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
  
        const selfLeads = await CallingData.find({
          $and: [{ self: true }, { assign: req.user._id }],
        })
          .populate("assign", "name role")
          .sort({ createdAt: -1 });
  
        const nonSelfLeads = await CallingData.find({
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
  
        const selfLeads = await CallingData.find({
          $and: [{ self: true }, { assign: req.user._id }],
        })
          .populate("assign", "name role")
          .sort({ updatedAt: -1 });
  
        const nonSelfLeads = await CallingData.find({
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
        lead = await CallingData.find({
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
      const lead = await CallingData.findById(req.params.id);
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

  router.get("/getCallingDataById/:id", async (req, res) => {
    try {
      const lead = await CallingData.findById(req.params.id)
        .populate("assign", "name role")
        .populate("team");
  
      if (!lead) return res.status(404).json("Calling Data not found");
  
      res.status(200).json(lead);
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  });
  
  
  module.exports = router;