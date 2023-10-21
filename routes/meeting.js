const router = require("express").Router();
const { verifyToken } = require("../middleware/access");
const Meeting = require("../model/meeting");
const Team = require("../model/team");
const { meetingValdation } = require("../utils/validations");

router.post("/", verifyToken, async (req, res) => {
  try {
    // const { error } = meetingValdation.validate(req.body);
    // if (error) {
    //   return res.status(401).json(error.details[0].message);
    // }
    // let team;

    // if (!req.body.self) {
    //   const { agents } = req.body;

    //   team = await Team.findOne({
    //     agents: { $all: agents },
    //   });
    //   if (!team) {
    //     return res.status(404).json("Team not found");
    //   }
    // }

    // const meeting = new Meeting({
    //   ...req.body,
    //   team: !req.body.self ? team._id : null,
    //   createdBy: req.user._id,
    // });

    // const saved = await meeting.save();

    const meeting = new Meeting({
      ...req.body,
      agents: req.body.self ? [] : agents,
    });

    await meeting.save();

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
      meetings = await Meeting.find();
    } else if (
      req.user.role === "sr_manager" ||
      req.user.role === "manager" ||
      req.user.role === "team_lead"
    ) {
      const selfMeetings = await Meeting.find({
        $and: [{ self: true }, { createdBy: req.user._id }],
      }).sort({ createdAt: -1 });

      const teamMeetings = await Meeting.find({ self: false })
        .populate("team")
        .sort({ createdAt: -1 });

      const filteredTM = teamMeetings.filter(
        (lead) =>
          lead.team.srManager == req.user._id ||
          lead.team.manager == req.user._id ||
          lead.team.teamLead == req.user._id
      );

      meetings = [...selfMeetings, ...filteredTM];
    } else {
      meetings = await Meeting.find({
        agents: {
          $in: [req.user._id],
        },
      });
    }

    res.status(200).json(meetings);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.put("/updateMeetingById/:id", verifyToken, async (req, res) => {
  const { error } = meetingValdation.validate(req.body);
  if (error) {
    return res.status(401).json(error.details[0].message);
  }

  try {
    if (req.user.role === "sub_admin" || req.user.role === "sub_admin") {
      const { agents } = req.body;

      const team = await Team.findOne({
        agents: { $all: agents },
      });
      if (!team) {
        return res.status(404).json("Team not found");
      }

      await Meeting.findByIdAndUpdate(req.params.id, {
        $set: {
          ...req.body,
          team,
        },
      });
    } else if (req.user.role === "sr_manager") {
      await Meeting.findByIdAndUpdate(req.params.id, {
        $set: req.body,
      });
    } else {
      await Meeting.findByIdAndUpdate(req.params.id, {
        $set: {
          status: req.body.status,
          scheduleDate: req.body.scheduleDate,
          remarks: req.body.remarks,
        },
      });
    }

    res.status(200).json("Meeting updated successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/conductById/:id", async (req, res) => {
  try {
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
