const router = require("express").Router();
const Team = require("../model/team.js");
const Lead = require("../model/lead.js");
const Meeting = require("../model/meeting.js");
const Booking = require("../model/booking.js");
const { verifyToken } = require("../middleware/access.js");

router.get("/", verifyToken, async (req, res) => {
  const ids = [];
  let leadQuery = {};
  let meetingQuery = {};
  let bookingQuery = {};

  try {
    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
    } else if (req.user.role === "sr_manager") {
      const teams = await Team.find({ srManager: req.user._id });

      ids.push(req.user._id);

      teams.forEach((team) => {
        ids.push(team.manager);
        ids.push(team.assistantManager);
        ids.push(team.teamLead);
        team.agents.forEach((ag) => ids.push(ag));
      });

      leadQuery.assign = {
        $in: ids,
      };

      meetingQuery = {
        $or: [
          {
            agents: {
              $in: [req.user._id],
            },
          },
          {
            createdBy: {
              $in: ids,
            },
          },
        ],
      };

      bookingQuery = {
        $or: [
          {
            createdBy: {
              $in: ids,
            },
          },
          {
            "agents._id": {
              $in: [req.user._id],
            },
          },
        ],
      };
    } else if (req.user.role === "manager") {
      const teams = await Team.find({ manager: req.user._id });

      ids.push(req.user._id);

      teams.forEach((team) => {
        ids.push(team.assistantManager);
        ids.push(team.teamLead);
        team.agents.forEach((ag) => ids.push(ag));
      });

      leadQuery = {
        $or: [
          {
            $and: [{ self: true }, { assign: req.user._id }],
          },
          {
            $and: [{ self: false }, { assign: { $in: ids } }],
          },
        ],
      };

      meetingQuery = {
        $or: [
          {
            agents: {
              $in: [req.user._id],
            },
          },
          {
            createdBy: {
              $in: ids,
            },
          },
        ],
      };

      bookingQuery = {
        $or: [
          {
            createdBy: {
              $in: ids,
            },
          },
          {
            "agents._id": {
              $in: [req.user._id],
            },
          },
        ],
      };
    } else if (req.user.role === "assistant_manager") {
      const teams = await Team.find({ assistantManager: req.user._id });

      ids.push(req.user._id);

      teams.forEach((team) => {
        ids.push(team.teamLead);
        team.agents.forEach((ag) => ids.push(ag));
      });

      leadQuery = {
        $or: [
          {
            $and: [{ self: true }, { assign: req.user._id }],
          },
          {
            $and: [{ self: false }, { assign: { $in: ids } }],
          },
        ],
      };

      meetingQuery = {
        $or: [
          {
            agents: {
              $in: [req.user._id],
            },
          },
          {
            createdBy: {
              $in: ids,
            },
          },
        ],
      };

      bookingQuery = {
        $or: [
          {
            createdBy: {
              $in: ids,
            },
          },
          {
            "agents._id": {
              $in: [req.user._id],
            },
          },
        ],
      };
    } else if (req.user.role === "team_lead") {
      const teams = await Team.find({ teamLead: req.user._id });

      ids.push(req.user._id);

      teams.forEach((team) => {
        team.agents.forEach((ag) => ids.push(ag));
      });

      leadQuery = {
        $or: [
          {
            $and: [{ self: true }, { assign: req.user._id }],
          },
          {
            $and: [{ self: false }, { assign: { $in: ids } }],
          },
        ],
      };

      meetingQuery = {
        $or: [
          {
            agents: {
              $in: [req.user._id],
            },
          },
          {
            createdBy: {
              $in: ids,
            },
          },
        ],
      };

      bookingQuery = {
        $or: [
          {
            createdBy: {
              $in: ids,
            },
          },
          {
            "agents._id": {
              $in: [req.user._id],
            },
          },
        ],
      };
    } else {
      leadQuery = {
        assign: req.user._id,
      };
      meetingQuery = {
        $or: [
          {
            agents: {
              $in: [req.user._id],
            },
          },
          {
            createdBy: req.user._id,
          },
        ],
      };

      bookingQuery = {
        $or: [
          {
            createdBy: req.user._id,
          },
          {
            "agents._id": {
              $in: [req.user._id],
            },
          },
        ],
      };
    }

    const leads = await Lead.countDocuments(leadQuery);
    const meetings = await Meeting.countDocuments(meetingQuery);
    const bookings  = await Booking.countDocuments(bookingQuery)

    res.status(200).json({ leads, meetings, bookings });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
