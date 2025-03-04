const router = require("express").Router();
const Team = require("../model/team");
const { verifyToken, isSupAndSubAdmin } = require("../middleware/access");

router.post("/", isSupAndSubAdmin, async (req, res) => {
  const {
    name,
    srManagerId,
    managerId,
    assistantManagerId,
    teamLeadId,
    agents,
    createdBy,
  } = req.body;

  if (!name /*|| !teamLeadId */ || !createdBy) {
    return res.status(403).json("Fields are required");
  }

  let teamObj = {
    name,
    srManager: srManagerId,
    agents,
    createdBy,
  };

  if (managerId) {
    teamObj = { ...teamObj, manager: managerId };
  }

  if (teamLeadId) {
    teamObj = { ...teamObj, teamLead: teamLeadId };
  }

  if (assistantManagerId) {
    teamObj.assistantManager = assistantManagerId;
  }

  try {
    const team = new Team(teamObj);

    await team.save();

    res.status(201).json("Team created successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

// router.get("/", verifyToken, async (req, res) => {
//   try {
//     const user = req.user;
//     let teams = [];

//     if (user.role === "sup_admin" || user.role === "sub_admin") {
//       teams = await Team.find()
//         .populate("srManager", "name role")
//         .populate("manager", "name role")
//         .populate("assistantManager", "name role")
//         .populate("teamLead", "name role")
//         .populate("agents", "name role")
//         .sort({ createdAt: -1 });
//     } else if (user.role === "sr_manager") {
//       teams = await Team.find({ srManager: user._id })
//         .populate("srManager", "name role")
//         .populate("manager", "name role")
//         .populate("assistantManager", "name role")
//         .populate("teamLead", "name role")
//         .populate("agents", "name role")
//         .sort({ createdAt: -1 });
//     } else if (user.role === "manager") {
//       teams = await Team.find({ manager: user._id })
//         .populate("srManager", "name role")
//         .populate("manager", "name role")
//         .populate("assistantManager", "name role")
//         .populate("teamLead", "name role")
//         .populate("agents", "name role")
//         .sort({ createdAt: -1 });
//     } else if (user.role === "assistant_manager") {
//       teams = await Team.find({ assistantManager: user._id })
//         .populate("srManager", "name role")
//         .populate("manager", "name role")
//         .populate("assistantManager", "name role")
//         .populate("teamLead", "name role")
//         .populate("agents", "name role")
//         .sort({ createdAt: -1 });
//     } else if (user.role === "team_lead") {
//       teams = await Team.find({ teamLead: user._id })
//         .populate("srManager", "name role")
//         .populate("manager", "name role")
//         .populate("assistantManager", "name role")
//         .populate("teamLead", "name role")
//         .populate("agents", "name role")
//         .sort({ createdAt: -1 });
//     } else if (user.role === "agent") {
//       teams = await Team.find({
//         agents: { $in: [user._id] },
//       })
//         .populate("srManager", "name role")
//         .populate("manager", "name role")
//         .populate("assistantManager", "name role")
//         .populate("teamLead", "name role")
//         .populate("agents", "name role")
//         .sort({ createdAt: -1 });
//     }

//     res.status(200).json(teams);
//   } catch (err) {
//     console.log(err);
//     res.status(500).json("Internal Server Error");
//   }
// });

router.put("/teamUpdateById/:id", isSupAndSubAdmin, async (req, res) => {
  const {
    name,
    srManagerId,
    managerId,
    assistantManagerId,
    teamLeadId,
    agents,
  } = req.body;

  let teamObj = {
    name,
    srManager: srManagerId,
    agents,
  };

  if (managerId) {
    teamObj = { ...teamObj, manager: managerId };
  }

  if (teamLeadId) {
    teamObj = { ...teamObj, teamLead: teamLeadId };
  }

  if (assistantManagerId) {
    teamObj.assistantManager = assistantManagerId;
  }

  try {
    const saved = await Team.findByIdAndUpdate(req.params.id, {
      $set: teamObj,
    });

    res.status(200).json("Team updated successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

// router.put("/teamUpdateById/:id", isSupAndSubAdmin, async (req, res) => {
//   const {
//     name,
//     srManagerId,
//     managerId,
//     assistantManagerId,
//     teamLeadId,
//     agents,
//   } = req.body;

//   let teamObj = {
//     name,
//     agents,
//   };

//   if (srManagerId) {
//     teamObj.srManager = srManagerId;
//     if (srManagerId === managerId) delete teamObj.manager;
//     if (srManagerId === assistantManagerId) delete teamObj.assistantManager;
//     if (srManagerId === teamLeadId) delete teamObj.teamLead;
//   }

//   if (managerId) {
//     teamObj.manager = managerId;
//     if (managerId === assistantManagerId) delete teamObj.assistantManager;
//     if (managerId === teamLeadId) delete teamObj.teamLead;
//   }

//   if (assistantManagerId) {
//     teamObj.assistantManager = assistantManagerId;
//     if (assistantManagerId === teamLeadId) delete teamObj.teamLead;
//   }

//   if (teamLeadId) {
//     teamObj.teamLead = teamLeadId;
//   }

//   try {
//     const saved = await Team.findByIdAndUpdate(req.params.id, {
//       $set: teamObj,
//     });

//     res.status(200).json("Team updated successfully");
//   } catch (err) {
//     console.log(err);
//     res.status(500).json("Internal server error");
//   }
// });

router.delete("/:id", isSupAndSubAdmin, async (req, res) => {
  try {
    await Team.findByIdAndDelete(req.params.id);

    res.status(200).json("Team deleted successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Sercer Error");
  }
});

module.exports = router;
