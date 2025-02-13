// const team = require("../model/team");
const Team = require("../model/team");
const User = require("../model/user");
const mongoose = require("mongoose");
const resetLeadClaimLimit = async () => {
  try {
    const result = await User.updateMany(
      {},
      {
        $set: {
          dailyClaim: 0,
        },
      }
    );

    console.log("Claim Limit resets:", result);
  } catch (err) {
    console.log("Reset Claim Limit:", err);
  }
};

async function getUsersForLeadPool(userId) {
  try {
    const user = new mongoose.Types.ObjectId(userId); // Convert userId to ObjectId

    const usersTeam = await Team.findOne({
      $or: [
        { srManager: user },
        { manager: user },
        { assistantManager: user },
        { teamLead: user },
        { agents: { $in: [user] } },
      ],
    });

    console.log(usersTeam);
    const pipeline = [
      {
        $match: {
          // $or: [
          //   { srManager: user },
          //   { manager: user },
          //   { assistantManager: user },
          //   { teamLead: user },
          //   { agents: { $in: [user] } },
          // ],
          manager: usersTeam ? usersTeam.manager : user,
        },
      },
      {
        $project: {
          memberIds: {
            $setUnion: [
              // {
              //   $cond: [{ $ifNull: ["$srManager", false] }, ["$srManager"], []],
              // },
              { $cond: [{ $ifNull: ["$manager", false] }, ["$manager"], []] },
              {
                $cond: [
                  { $ifNull: ["$assistantManager", false] },
                  ["$assistantManager"],
                  [],
                ],
              },
              { $cond: [{ $ifNull: ["$teamLead", false] }, ["$teamLead"], []] },
              { $ifNull: ["$agents", []] },
            ],
          },
        },
      },
      {
        $unwind: "$memberIds",
      },
      {
        $group: {
          _id: null,
          uniqueIds: { $addToSet: "$memberIds" },
        },
      },
      {
        $project: {
          _id: 0,
          uniqueIds: 1,
        },
      },
    ];

    const result = await Team.aggregate(pipeline).exec();

    if (result.length > 0) {
      const resultIds = result[0].uniqueIds;
      console.log(resultIds, "resultIds");
      return resultIds;
    } else {
      return [];
    }
  } catch (error) {
    console.error(error);
    return [];
  }
}

module.exports = {
  resetLeadClaimLimit,
  getUsersForLeadPool,
};
