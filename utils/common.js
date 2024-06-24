const mongoose = require("mongoose");

const supSubAdminArr = ["sup_admin", "sub_admin"];

const leadProjectQuery = (id) => {
  return {
    $project: {
      name: 1,
      clientName: 1,
      clientEmail: {
        $cond: {
          if: {
            $eq: ["$assign._id", new mongoose.Types.ObjectId(id)],
          },
          then: "$clientEmail",
          else: null,
        },
      },
      clientMobile: {
        $cond: {
          if: {
            $eq: ["$assign._id", new mongoose.Types.ObjectId(id)],
          },
          then: "$clientMobile",
          else: null,
        },
      },
      whatsapp: {
        $cond: {
          if: {
            $eq: ["$assign._id", new mongoose.Types.ObjectId(id)],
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
      self: 1,
      assign: {
        _id: 1,
        name: 1,
        role: 1,
      },
    },
  };
};

const meetingPipeline = [
  {
    $lookup: {
      from: "leads", // This should be the collection name of `lead`
      localField: "lead", // The field in the Meeting documents
      foreignField: "_id", // The field in the Lead documents
      as: "lead",
    },
  },
  {
    $unwind: {
      path: "$lead",
      preserveNullAndEmptyArrays: true,
    }, // Unwind the lead to flatten the array
  },
  {
    $lookup: {
      from: "teams", // This should be the collection name of `team`
      localField: "lead.team", // The field in the Lead documents
      foreignField: "_id", // The field in the Team documents
      as: "lead.team",
    },
  },
  {
    $unwind: { path: "$lead.team", preserveNullAndEmptyArrays: true }, // Unwind the team to flatten the array
  },
  {
    $project: {
      "lead.team.agents": 0, // Exclude the agents field from the team documents
    },
  },
  {
    $lookup: {
      from: "users", // Assuming `createdBy` is in the `users` collection
      let: { assignId: "$createdBy" },
      pipeline: [
        { $match: { $expr: { $eq: ["$_id", "$$assignId"] } } },
        { $project: { name: 1, role: 1 } },
      ], // The field in the User documents
      as: "createdBy",
    },
  },
  {
    $unwind: { path: "$createdBy", preserveNullAndEmptyArrays: true }, // Unwind the createdBy to flatten the array
  },

  {
    $sort: {
      createdAt: -1, // Sort by createdAt in descending order
    },
  },
];

module.exports = {
  supSubAdminArr,
  leadProjectQuery,
  meetingPipeline,
};
