const { default: mongoose } = require("mongoose");

const meetingsQuery = (user, ids) => {
  return {
    $match: {
      $or: [
        {
          agents: {
            $in: [new mongoose.Types.ObjectId(user._id)],
          },
        },
        {
          createdBy: {
            $in: ids,
          },
        },
      ],
    },
  };
};

const bookingQuery = (user, ids) => {
  return {
    $match: {
      $or: [
        {
          createdBy: {
            $in: ids,
          },
        },
        // {
        //   "agents._id": {
        //     $in: [new mongoose.Types.ObjectId(user._id)],
        //   },
        // },
        {
          "agents._id": {
            $in: ids,
          },
        },
      ],
    },
  };
};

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
      let: { assignId: "$assign" },
      pipeline: [
        { $match: { $expr: { $eq: ["$_id", "$$assignId"] } } },
        { $project: { name: 1, role: 1 } },
      ],
      as: "assign",
    },
  },
  { $unwind: { path: "$assign", preserveNullAndEmptyArrays: true } },
  { $unwind: { path: "$team", preserveNullAndEmptyArrays: true } },
  {
    $project: {
      callLogs: 0,
    },
  },
];

module.exports = {
  meetingsQuery,
  bookingQuery,
  commonGetLeadQuery,
};
