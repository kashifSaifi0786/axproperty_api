const router = require("express").Router();
const Meeting = require("../model/meeting");
const Team = require("../model/team");
const User = require("../model/user");
const { verifyToken, isSupAdmin } = require("../middleware/access");
const { meetingValdation } = require("../utils/validations");
const mailService = require("../mailService");
const mongoose = require("mongoose");
const ObjectId = mongoose.Types.ObjectId;
const socket = require("../socket");

router.post("/", verifyToken, async (req, res) => {
  const connection = socket.connection();

  try {
    const { error } = meetingValdation.validate(req.body);
    if (error) {
      return res.status(401).json(error.details[0].message);
    }

    const meeting = new Meeting({
      ...req.body,
      meetings: [
        {
          scheduleDate: req.body.scheduleDate,
          location: req.body.location,
          remarks: req.body.remarks,
          status: req.body.status,
        },
      ],
      createdBy: req.user._id,
      agents: req.body.self ? [] : req.body.agents,
    });

    const saved = await meeting.save();

    //populate to find lead assign
    const meetingWithLead = await saved.populate("lead");
    //email and notifications section
    const team =
      req.user.role === "sup_admin" || req.user.role === "sub_admin"
        ? await Team.findOne({
            $or: [
              // for self
              { srManager: meetingWithLead.lead.assign },
              { manager: meetingWithLead.lead.assign },
              { teamLead: meetingWithLead.lead.assign },
              // for non self
              {
                agents: {
                  $in: saved.agents,
                },
              },
            ],
          })
        : await Team.findOne({
            $or: [
              { srManager: req.user._id },
              { manager: req.user._id },
              { teamLead: req.user._id },
              {
                agents: {
                  $in: [...saved.agents, req.user._id],
                },
              },
            ],
          });

    const users =
      team && !saved.self
        ? await User.find({
            $or: [
              { _id: team.srManager },
              { _id: saved.createdBy },
              {
                _id: {
                  $in: saved.agents,
                },
              },
            ],
          }).select("name email notifications")
        : team && saved.self && meetingWithLead.lead
        ? await User.find({
            $or: [
              { _id: team.srManager },
              { _id: meetingWithLead.lead.assign },
            ],
          }).select("name email notifications")
        : await User.find({
            _id: {
              $in: saved.agents,
            },
          }).select("name email notifications");

    const date = new Date(saved.scheduleDate);
    let emails = [];

    users.forEach(async (user) => {
      emails.push(user.email);
      user.notifications.unshift({
        message: `Meeting Scheduled at ${
          saved.meetings[0].location
        } at ${date.toLocaleString("en-US", {
          month: "2-digit",
          day: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}`,
        type: "Meeting",
        dataId: meeting._id.toString(),
      });
      await user.save();
    });

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: `${emails.join(", ")}`, // Recipient's email address
      subject: "AXP Connect",
      text: `Meeting Scheduled at ${
        saved.meetings[0].location
      } at ${date.toLocaleString("en-US", {
        month: "2-digit",
        day: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })}`,
    };

    if (connection) {
      connection.emit("Add Meeting", [req.user._id]);
    }
    mailService(mailOptions);

    res.status(201).json("Meeting saved successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/", verifyToken, async (req, res) => {
  try {
    let meetings = [];

    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      meetings = await Meeting.find()
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "sr_manager") {
      let ids = [];
      ids.push(req.user._id);
      const teams = await Team.find({ srManager: req.user._id });

      //itrate over teams and get unique users
      teams.forEach((team) => {
        if (!ids.includes(team.manager)) {
          ids.push(team.manager);
        }
        if (!ids.includes(team.teamLead)) {
          ids.push(team.teamLead);
        }
        team.agents.forEach((agent) => {
          if (!ids.includes(agent)) {
            ids.push(agent);
          }
        });
      });

      const selfMeetings = await Meeting.find({
        $and: [
          { self: true },
          {
            createdBy: {
              $in: ids,
            },
          },
        ],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      const teamMeetings = await Meeting.find({ self: false })
        .populate("lead")
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      const filteredTM = teamMeetings.filter((meet) => {
        if (meet.lead && meet.lead.team) {
          if (
            meet.lead.team.srManager == req.user._id ||
            meet.lead.team.manager == req.user._id ||
            meet.lead.team.teamLead == req.user._id
          ) {
            return meet;
          }
        }
      });

      meetings = [...selfMeetings, ...filteredTM];
    } else if (req.user.role === "manager" || req.user.role === "team_lead") {
      const selfMeetings = await Meeting.find({
        $and: [{ self: true }, { createdBy: req.user._id }],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      const teamMeetings = await Meeting.find({ self: false })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      const filteredTM = teamMeetings.filter((meet) => {
        if (meet.lead && meet.lead.team) {
          if (
            meet.lead.team.manager == req.user._id ||
            meet.lead.team.teamLead == req.user._id
          ) {
            return meet;
          }
        }
      });

      meetings = [...selfMeetings, ...filteredTM];
    } else {
      const selfMeetings = await Meeting.find({
        $and: [{ self: true }, { createdBy: req.user._id }],
      })
        .populate("lead")
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      const teamMeetings = await Meeting.find({
        agents: {
          $in: [req.user._id],
        },
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      meetings = [...selfMeetings, ...teamMeetings];
    }

    res.status(200).json(meetings);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.put("/updateMeetingById/:id", isSupAdmin, async (req, res) => {
  const connection = socket.connection();

  // const { error } = meetingValdation.validate(req.body);
  // if (error) {
  //   return res.status(401).json(error.details[0].message);
  // }

  try {
    // if (req.user.role === "sub_admin" || req.user.role === "sub_admin") {
    //   const { agents } = req.body;

    //   const team = await Team.findOne({
    //     agents: { $all: agents },
    //   });
    //   if (!team) {
    //     return res.status(404).json("Team not found");
    //   }

    //   await Meeting.findByIdAndUpdate(req.params.id, {
    //     $set: {
    //       ...req.body,
    //       team,
    //     },
    //   });
    // } else if (req.user.role === "sr_manager") {
    //   await Meeting.findByIdAndUpdate(req.params.id, {
    //     $set: req.body,
    //   });
    // } else {
    //   await Meeting.findByIdAndUpdate(req.params.id, {
    //     $set: {
    //       status: req.body.status,
    //       scheduleDate: req.body.scheduleDate,
    //       remarks: req.body.remarks,
    //     },
    //   });
    // }

    if (req.user.role === "sup_admin") {
      const { location, scheduleDate, remarks, status, ...rest } = req.body;

      const team = await Team.findOne({
        agents: { $all: req.body.agents },
      });
      if (!team) {
        return res.status(404).json("Team not found");
      }

      const meeting = await Meeting.findById(req.params.id);
      meeting.$set({ ...rest, scheduleDate, team });

      meeting.meetings[0] = {
        location,
        scheduleDate,
        status,
        remarks,
      };

      await meeting.save();
    }

    if (connection) {
      connection.emit("Update Meeting", [req.user._id]);
    }
    res.status(200).json("Meeting updated successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/reScheduleMeetingById/:id", verifyToken, async (req, res) => {
  const connection = socket.connection();

  try {
    const { scheduleDate, location, remarks } = req.body;

    if (!scheduleDate || !location || !remarks) {
      return res.status(403).json("Fields are required");
    }

    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json("Meeting not found");

    if (meeting.createdBy.toString() !== req.user._id)
      return res.status(401).json("You are not allowed to do that");

    //collecting users for sending email
    const team = await Team.findOne({
      $or: [
        { srManager: req.user._id },
        { manager: req.user._id },
        { teamLead: req.user._id },
        {
          agents: {
            $in: [req.user._id],
          },
        },
      ],
    });

    const users = await User.find({
      $or: [
        { _id: team ? team.srManager : meeting.createdBy },
        {
          _id: {
            $in: meeting.agents,
          },
        },
      ],
    }).select("name email notifications");

    //saving meeting
    meeting.meetings.push({
      location,
      remarks,
      scheduleDate,
      status: "reschedule",
    });
    meeting.scheduleDate = scheduleDate;

    await meeting.save();

    let emails = [];
    const date = new Date(scheduleDate);

    users.forEach(async (user) => {
      emails.push(user.email);
      user.notifications.unshift({
        message: `Meeting Rescheduled at ${location} at ${date.toLocaleString(
          "en-US",
          {
            month: "2-digit",
            day: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          }
        )}`,
        type: "Meeting",
        dataId: meeting._id.toString(),
      });
      await user.save();
    });

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: `${emails.join(", ")}`, // Recipient's email address
      subject: "AXP Connect",
      text: `Meeting Rescheduled at ${location} at ${date.toLocaleString(
        "en-US",
        {
          month: "2-digit",
          day: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }
      )}`,
    };

    if (connection) {
      connection.emit("Update Meeting", [req.user._id]);
    }
    mailService(mailOptions);

    res.status(200).json("Meeting Reschedule");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/conductById/:id", verifyToken, async (req, res) => {
  const date = new Date();
  const connection = socket.connection();

  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json("Meeting not found");

    if (meeting.createdBy.toString() !== req.user._id)
      return res.status(401).json("You are not allowed to do that");

    const { followUpId, remarks } = req.body;

    // meeting.meetings = meeting.meetings.map((meet) => {
    //   return meet._id.toString() === followUpId
    //     ? { ...meet, status: "conducted", remarks }
    //     : meet;
    // });
    const followUp = meeting.meetings[meeting.meetings.length - 1];

    if (
      followUp._id.toString() !== followUpId ||
      date.toDateString() !== followUp.scheduleDate.toDateString()
    ) {
      return res.status(403).json("You are trying to conduct wrong meeting");
    }
    const conducted = { ...followUp._doc, status: "conducted", remarks };
    meeting.meetings[meeting.meetings.length - 1] = conducted;

    await meeting.save();
    if (connection) {
      connection.emit("Update Meeting", [req.user._id]);
    }

    res.status(200).json("Meeting conducted");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/deleteMeetingsById", isSupAdmin, async (req, res) => {
  const connection = socket.connection();

  try {
    await Meeting.deleteMany({
      _id: {
        $in: req.body,
      },
    });

    if (connection) {
      connection.emit("Delete Meeting", [req.user._id]);
    }
    res.status(200).json("Meetings deleted successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/filterMeetings", verifyToken, async (req, res) => {
  const { status, startDate, endDate, srManager, manager, teamLead, agent } =
    req.body;
  const match = [];
  const userIds = [];

  match.push({
    scheduleDate: { $gte: new Date(startDate), $lte: new Date(endDate) },
  });
  if (status) {
    match.push({
      $expr: {
        $eq: [{ $arrayElemAt: ["$meetings.status", -1] }, status],
      },
    });
  }

  try {
    let meetings = [];

    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      if (agent) {
        userIds.push(agent);
      } else if (teamLead) {
        userIds.push(teamLead);
      } else if (manager) {
        userIds.push(manager);
      } else if (srManager) {
        userIds.push(srManager);
      }

      if (userIds.length > 0) {
        match.push({
          createdBy: {
            $in: userIds,
          },
        });
      }

      meetings = await Meeting.find({
        $and: match,
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "sr_manager") {
      const usersInTeam = [];
      usersInTeam.push(req.user._id);
      const teams = await Team.find({ srManager: req.user._id });

      //itrate over teams and get unique users
      teams.forEach((team) => {
        if (!usersInTeam.includes(team.manager)) {
          usersInTeam.push(team.manager.toString());
        }
        if (!usersInTeam.includes(team.teamLead)) {
          usersInTeam.push(team.teamLead.toString());
        }
        team.agents.forEach((agent) => {
          if (!usersInTeam.includes(agent)) {
            usersInTeam.push(agent.toString());
          }
        });
      });

      if (agent) {
        if (usersInTeam.includes(agent)) {
          userIds.push(agent);
        }
      } else if (teamLead) {
        if (usersInTeam.includes(teamLead)) {
          userIds.push(teamLead);
        }
      } else if (manager) {
        if (usersInTeam.includes(manager)) {
          userIds.push(manager);
        }
      } else {
        usersInTeam.forEach((user) => userIds.push(user));
      }

      match.push({
        createdBy: {
          $in: userIds,
        },
      });
      const selfMeetings = await Meeting.find({
        $and: [...match, { self: true }],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      const teamMeetings = await Meeting.find({
        $and: [...match, { self: false }],
      })
        .populate("lead")
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      meetings = [...selfMeetings, ...teamMeetings];
    } else if (req.user.role === "manager" || req.user.role === "team_lead") {
      const usersInTeam = [];
      usersInTeam.push(req.user._id);
      const teams = await Team.find({
        $or: [{ manager: req.user._id }, { teamLead: req.user._id }],
      });

      //itrate over teams and get unique users
      teams.forEach((team) => {
        if (!usersInTeam.includes(team.teamLead)) {
          usersInTeam.push(team.teamLead.toString());
        }
        team.agents.forEach((agent) => {
          if (!usersInTeam.includes(agent)) {
            usersInTeam.push(agent.toString());
          }
        });
      });

      if (agent) {
        if (usersInTeam.includes(agent)) {
          userIds.push(agent);
        }
      } else if (teamLead) {
        if (usersInTeam.includes(teamLead)) {
          userIds.push(teamLead);
        }
      } else {
        usersInTeam.forEach((user) => userIds.push(user));
      }

      const selfMeetings = await Meeting.find({
        $and: [...match, { self: true }, { createdBy: req.user._id }],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      match.push({
        createdBy: {
          $in: userIds,
        },
      });

      const teamMeetings = await Meeting.find({
        $and: [...match, { self: false }],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      meetings = [...selfMeetings, ...teamMeetings];
    } else {
      const selfMeetings = await Meeting.find({
        $and: [...match, { self: true }, { createdBy: req.user._id }],
      })
        .populate("lead")
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      const teamMeetings = await Meeting.find({
        $and: [
          ...match,
          {
            agents: {
              $in: [req.user._id],
            },
          },
        ],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      meetings = [...selfMeetings, ...teamMeetings];
    }

    res.status(200).json(meetings);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
