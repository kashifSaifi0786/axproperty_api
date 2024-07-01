const User = require("../model/user");
const Team = require("../model/team");
const mongoose = require("mongoose");

let teamQuery = [
  { $unwind: "$allIds" },
  {
    $match: {
      allIds: { $ne: null },
    },
  },
  { $group: { _id: null, idArray: { $addToSet: "$allIds" } } },
  { $project: { _id: 0, idArray: 1 } },
];

const getTeamUsers = async (user) => {
  try {
    if (user.role === "sup_admin" || user.role === "sub_admin") {
      return [];
    } else if (user.role === "sr_manager") {
      const filter = await Team.aggregate([
        {
          $match: {
            srManager: new mongoose.Types.ObjectId(user._id),
          },
        },
        {
          $project: {
            allIds: {
              $setUnion: [
                ["$manager"],
                ["$assistantManager"],
                ["$teamLead"],
                "$agents",
              ],
            },
          },
        },
        ...teamQuery,
      ]);

      return filter.length > 0
        ? [...filter[0].idArray, new mongoose.Types.ObjectId(user?._id)]
        : [];
    } else if (user.role === "manager") {
      const filter = await Team.aggregate([
        {
          $match: {
            manager: new mongoose.Types.ObjectId(user._id),
          },
        },
        {
          $project: {
            allIds: {
              $setUnion: [["$assistantManager"], ["$teamLead"], "$agents"],
            },
          },
        },
        ...teamQuery,
      ]);

      return filter.length > 0
        ? [...filter[0].idArray, new mongoose.Types.ObjectId(user?._id)]
        : [];
    } else if (user.role === "assistant_manager") {
      const filter = await Team.aggregate([
        {
          $match: {
            assistantManager: new mongoose.Types.ObjectId(user._id),
          },
        },
        {
          $project: {
            allIds: {
              $setUnion: [["$teamLead"], "$agents"],
            },
          },
        },
        ...teamQuery,
      ]);

      return filter.length > 0
        ? [...filter[0].idArray, new mongoose.Types.ObjectId(user?._id)]
        : [];
    } else if (user.role === "team_lead") {
      const filter = await Team.aggregate([
        {
          $match: {
            teamLead: new mongoose.Types.ObjectId(user._id),
          },
        },
        {
          $project: {
            allIds: {
              $setUnion: ["$agents"],
            },
          },
        },
        ...teamQuery,
      ]);

      return filter.length > 0
        ? [...filter[0].idArray, new mongoose.Types.ObjectId(user?._id)]
        : [];
    } else {
      return [new mongoose.Types.ObjectId(user._id)];
    }
  } catch (err) {
    return [];
  }
};

const checkInTeam = async (user, id) => {
  try {
    if (user.role === "sr_manager") {
      const team = await Team.findOne({
        srManager: user._id,
        $or: [
          { srManager: id },
          { manager: id },
          { assistantManager: id },
          { teamLead: id },
          {
            agents: {
              $in: [id],
            },
          },
        ],
      });

      return team ? [id] : [];
    } else if (user.role === "manager") {
      const team = await Team.findOne({
        manager: user._id,
        $or: [
          { manager: id },
          { assistantManager: id },
          { teamLead: id },
          {
            agents: {
              $in: [id],
            },
          },
        ],
      });

      return team ? [id] : [];
    } else if (user.role === "assistant_manager") {
      const team = await Team.findOne({
        assistantManager: user._id,
        $or: [
          { assistantManager: id },
          { teamLead: id },
          {
            agents: {
              $in: [id],
            },
          },
        ],
      });

      return team ? [id] : [];
    } else if (user.role === "team_lead") {
      const team = await Team.findOne({
        teamLead: user._id,
        $or: [
          { teamLead: id },
          {
            agents: {
              $in: [id],
            },
          },
        ],
      });

      return team ? [id] : [];
    } else {
      return [user._id];
    }
  } catch (err) {
    return [];
  }
};

const populateAgentInfo = async (agents = [], agentIds = []) => {
  const agentDetails = await User.find({ _id: { $in: agentIds } }).select(
    "name role lastName"
  );
  const agentMap = agentDetails.reduce((acc, agent) => {
    acc[agent._id] = agent;
    return acc;
  }, {});
  return agents.map((agent) => ({
    ...agent,
    name: agentMap[agent._id?.toString()]?.name || "",
    role: agentMap[agent._id?.toString()]?.role || "",
    lastName: agentMap[agent._id?.toString()]?.lastName || "",
  }));
};

module.exports = {
  getTeamUsers,
  checkInTeam,
  populateAgentInfo,
};
