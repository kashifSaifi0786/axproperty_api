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

module.exports = {
  supSubAdminArr,
  leadProjectQuery,
};
