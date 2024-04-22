const router = require("express").Router();
const dayjs = require("dayjs");
const { getTeamUsers } = require("../../controllers/common");
const { verifyToken } = require("../../middleware/access");
const Att = require("../../model/hrms/attendance");
const Leave = require("../../model/hrms/leaves");
const User = require("../../model/user");
const mongoose = require("mongoose");

let supSubRoles = ["sup_admin", "sub_admin"];

router.get("/", verifyToken, async (req, res) => {
  const userRole = req.user.role;

  try {
    const ids = !supSubRoles.includes(req.user.role)
      ? await getTeamUsers(req.user)
      : [];

    let dayMonth = userRole === "agent" ? "month" : "day";
    const today = dayjs().startOf(dayMonth); // Get the start of today
    const endOf = today.add(1, dayMonth);
    const pipeline = [];

    if (!supSubRoles.includes(req.user.role)) {
      pipeline.push({
        $match: {
          user: { $in: ids },
        },
      });
    }

    pipeline.push(
      {
        $match: {
          createdAt: { $gte: today.toDate(), $lt: endOf.toDate() },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          present: {
            $sum: { $cond: [{ $eq: ["$status", "present"] }, 1, 0] },
          },
          absent: {
            $sum: { $cond: [{ $eq: ["$status", "absent"] }, 1, 0] },
          },
          leave: {
            $sum: { $cond: [{ $eq: ["$status", "leave"] }, 1, 0] },
          },
          halfDay: {
            $sum: { $cond: [{ $eq: ["$status", "halfDay"] }, 1, 0] },
          },
          remoteCheckIn: {
            $sum: { $cond: [{ $eq: ["$punchedInType", "remote"] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          _id: 0,
        },
      }
    );

    const data = await Att.aggregate(pipeline);

    const dataObj = data[0] || {};

    const leaveApplications = await Leave.countDocuments({
      ...(!supSubRoles.includes(req.user.role) && {
        user: {
          $in: ids,
        },
      }),
    });

    res.status(200).json({ data: { ...dataObj, leaveApplications } });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/creditleaves", verifyToken, async (req, res) => {
  const userId = new mongoose.Types.ObjectId(req.user._id);

  try {
    const data = await User.aggregate([
      {
        $match: {
          _id: userId,
        }
      },
      {
        $project: {
          _id: null,
          totalLeaves: "$totalLeaves",
          usedLeaves: "$usedLeaves",
          unusedLeaves: {
            $subtract: ["$totalLeaves", "$usedLeaves"],
          },
        },
      },
    ]);

    res.status(200).json({ data: data[0] })
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
