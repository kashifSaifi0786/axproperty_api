const extraAllowance = require("../model/hrms/extraAllowance");

// const addExtraAllowance = async (req, res) => {
//   try {
//     const { group, user, date, amount, title, remarks } = req.body;

//     if (!Array.isArray(group) || !Array.isArray(user)) {
//       return res.status(400).json({
//         success: false,
//         message: "groups and users must be arrays",
//         data: null,
//       });
//     }
//     let createdAllowances = [];
//     let skipped = [];
//     for (const groupId of group) {
//       for (const userId of user) {
//         const exists = await extraAllowance.findOne({
//           group: groupId,
//           user: userId,
//         });
//         if (exists) {
//           skipped.push({ group: groupId, user: userId });
//           continue;
//         }
//         const allowanceData = {
//           group: groupId,
//           user: userId,
//           date,
//           amount,
//           title,
//           remarks,
//         };

//         const newAllowance = await extraAllowance.create(allowanceData);
//         createdAllowances.push(newAllowance);
//       }
//     }
//     return res.status(200).json({
//       success: true,
//       message: "add allowance successfully",
//       data: newAllowance,
//     });
//   } catch (error) {
//     return res
//       .status(500)
//       .json({ success: false, message: error.message, data: null });
//   }
// };

const addExtraAllowance = async (req, res) => {
  try {
    const { group, user, date, amount, title, remarks } = req.body;

    if (!Array.isArray(group) || !Array.isArray(user)) {
      return res.status(400).json({
        success: false,
        message: "groups and users must be arrays",
        data: null,
      });
    }

    let createdAllowances = [];
    let skipped = [];

    // Build all group-user pairs
    let tasks = [];
    for (const groupId of group) {
      for (const userId of user) {
        tasks.push({ groupId, userId });
      }
    }

    // Find existing allowances in one query
    const existing = await extraAllowance.find({
      $or: tasks.map((t) => ({
        group: t.groupId,
        user: t.userId,
      })),
    });

    const existingMap = new Set(
      existing.map((e) => `${e.group.toString()}-${e.user.toString()}`)
    );

    let toCreate = [];

    for (const t of tasks) {
      const key = `${t.groupId}-${t.userId}`;
      if (existingMap.has(key)) {
        skipped.push({ group: t.groupId, user: t.userId });
      } else {
        toCreate.push({
          group: t.groupId,
          user: t.userId,
          date,
          amount,
          title,
          remarks,
        });
      }
    }
    if (toCreate.length > 0) {
      const created = await extraAllowance.insertMany(toCreate);
      createdAllowances = created;
    }
    return res.status(200).json({
      success: true,
      message: "Processed group-user allowances",
      data: {
        created: createdAllowances,
        skipped: skipped,
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};

const allowanceDetail = async (req, res) => {
  try {
    const { allowance_id } = req.query;
    const allowance = await extraAllowance
      .findById(allowance_id)
      .populate({ path: "user", select: "name lastName role" });
    if (!allowance) {
      return res
        .status(404)
        .json({ success: false, message: "allowance not found ", data: null });
    }
    return res.status(201).json({
      success: true,
      message: "allowance detail found here",
      data: allowance,
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: error.message, data: null });
  }
};
const fetchAllowance = async (req, res) => {
  try {
    const { groupId } = req.query;
    const fetchAllowanceData = await extraAllowance
      .find({ group: groupId })
      .populate([{ path: "user", select: "name lastName role" }]);
    return res.status(200).json({
      success: true,
      message: "allowance data here ",
      data: fetchAllowanceData,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};

module.exports = { addExtraAllowance, allowanceDetail, fetchAllowance };
