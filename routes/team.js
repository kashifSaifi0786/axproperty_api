const router = require("express").Router();
const Team = require("../model/team");
const { verifyToken, isSupAndSubAdmin } = require("../middleware/access");
const User = require("../model/user");
const { default: mongoose } = require("mongoose");
const { getMyTeams } = require("../controllers/team");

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

router.get("/", verifyToken, async (req, res) => {
  try {
    const user = req.user;
    let teams = [];

    if (user.role === "sup_admin" || user.role === "sub_admin") {
      teams = await Team.find()
        .populate("srManager", "name role")
        .populate("manager", "name role")
        .populate("assistantManager", "name role")
        .populate("teamLead", "name role")
        .populate("agents", "name role")
        .sort({ createdAt: -1 });
    } else if (user.role === "sr_manager") {
      teams = await Team.find({ srManager: user._id })
        .populate("srManager", "name role")
        .populate("manager", "name role")
        .populate("assistantManager", "name role")
        .populate("teamLead", "name role")
        .populate("agents", "name role")
        .sort({ createdAt: -1 });
    } else if (user.role === "manager") {
      teams = await Team.find({ manager: user._id })
        .populate("srManager", "name role")
        .populate("manager", "name role")
        .populate("assistantManager", "name role")
        .populate("teamLead", "name role")
        .populate("agents", "name role")
        .sort({ createdAt: -1 });
    } else if (user.role === "assistant_manager") {
      teams = await Team.find({ assistantManager: user._id })
        .populate("srManager", "name role")
        .populate("manager", "name role")
        .populate("assistantManager", "name role")
        .populate("teamLead", "name role")
        .populate("agents", "name role")
        .sort({ createdAt: -1 });
    } else if (user.role === "team_lead") {
      teams = await Team.find({ teamLead: user._id })
        .populate("srManager", "name role")
        .populate("manager", "name role")
        .populate("assistantManager", "name role")
        .populate("teamLead", "name role")
        .populate("agents", "name role")
        .sort({ createdAt: -1 });
    } else if (user.role === "agent") {
      teams = await Team.find({
        agents: { $in: [user._id] },
      })
        .populate("srManager", "name role")
        .populate("manager", "name role")
        .populate("assistantManager", "name role")
        .populate("teamLead", "name role")
        .populate("agents", "name role")
        .sort({ createdAt: -1 });
    }

    res.status(200).json(teams);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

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

router.get("/getMyAllTeamMembers", verifyToken, async (req, res) => {
  try {
    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      const users = await User.aggregate([
        {
          $addFields: {
            label: "$name",
            value: "$_id",
          },
        },
        {
          $group: {
            _id: "$role",
            docs: {
              $push: {
                label: "$label",
                value: "$value",
              },
            },
          },
        },
        {
          $match: {
            _id: { $ne: null },
          },
        },
        {
          $sort: {
            createdAt: -1,
          },
        },
      ]).allowDiskUse(true);

      let data = {};
      if (users && Array.isArray(users)) {
        for (const user of users) {
          data[user._id] = user.docs;
        }
      }
      res.status(200).json(data);
      return;
    }
    const pipeline = [];
    const getMatchbyRole = (req) => {
      const userId = new mongoose.Types.ObjectId(req.user._id);
      const roleObj = {
        sr_manager: () => ({ srManager: userId }),
        manager: () => ({ manager: userId }),
        assistant_manager: () => ({ assistantManager: userId }),
        team_lead: () => ({ teamLead: userId }),
        agent: () => ({ agents: { $in: [userId] } }),
      };
      if (typeof roleObj?.[req.user.role] === "function") {
        return roleObj?.[req.user.role]();
      }
      return null;
    };

    const matchQuery = getMatchbyRole(req);
    if (matchQuery) {
      pipeline.push({
        $match: matchQuery,
      });
    }

    pipeline.push(
      {
        $lookup: {
          from: "users",
          localField: "srManager",
          foreignField: "_id",
          as: "srManagerUser",
        },
      },
      { $unwind: { path: "$srManagerUser", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "users",
          localField: "manager",
          foreignField: "_id",
          as: "managerUser",
        },
      },
      { $unwind: { path: "$managerUser", preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: "users",
          localField: "assistantManager",
          foreignField: "_id",
          as: "assistantManagerUser",
        },
      },
      {
        $unwind: {
          path: "$assistantManagerUser",
          preserveNullAndEmptyArrays: true,
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "teamLead",
          foreignField: "_id",
          as: "teamLeadUser",
        },
      },
      { $unwind: { path: "$teamLeadUser", preserveNullAndEmptyArrays: true } },

      {
        $lookup: {
          from: "users",
          localField: "agents",
          foreignField: "_id",
          as: "agentsUser",
        },
      },

      {
        $addFields: {
          srManagerUsr: {
            label: "$srManagerUser.name",
            value: "$srManagerUser._id",
          },
          managerUsr: {
            label: "$managerUser.name",
            value: "$managerUser._id",
          },
          assistantManagerUsr: {
            label: "$assistantManagerUser.name",
            value: "$assistantManagerUser._id",
          },
          teamLeadUsr: {
            label: "$teamLeadUser.name",
            value: "$teamLeadUser._id",
          },
          agentsUsr: {
            $map: {
              input: "$agentsUser",
              as: "agent",
              in: { label: "$$agent.name", value: "$$agent._id" },
            },
          },
        },
      },
      {
        $group: {
          _id: null,
          sr_manager: { $addToSet: "$srManagerUsr" },
          manager: { $addToSet: "$managerUsr" },
          assistant_manager: { $addToSet: "$assistantManagerUsr" },
          team_lead: { $addToSet: "$teamLeadUsr" },
          agents: { $push: "$agentsUsr" },
        },
      },
      {
        $addFields: {
          agent: {
            $reduce: {
              input: "$agents",
              initialValue: [],
              in: { $setUnion: ["$$value", "$$this"] }, // flatten & deduplicate
            },
          },
        },
      },
      {
        $project: {
          _id: 0,
          sr_manager: 1,
          manager: 1,
          assistant_manager: 1,
          team_lead: 1,
          agent: 1,
        },
      }
    );

    const users = await Team.aggregate(pipeline).allowDiskUse(true);
    res.status(200).json(users[0]);
  } catch (e) {
    res.status(500).json({ message: "Internal server error" });
  }
});

router.get("/myTeams", verifyToken, getMyTeams);

module.exports = router;
