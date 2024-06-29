const router = require("express").Router();
const Team = require("../model/team.js");
const User = require("../model/user.js");
const Lead = require("../model/lead.js");
const Meeting = require("../model/meeting.js");
const Booking = require("../model/booking.js");
const { verifyToken } = require("../middleware/access.js");
const { supSubAdminArr, lowLevelLeadPipeline } = require("../utils/common.js");
const { getTeamUsers } = require("../controllers/common.js");
const { default: mongoose } = require("mongoose");
const dayjs = require("dayjs");
const isSameOrAfter = require("dayjs/plugin/isSameOrAfter.js");
dayjs.extend(isSameOrAfter);

const getStartOf = (unit) => {
  const now = dayjs();
  switch (unit) {
    case "week":
      return now.startOf("week").toDate();
    case "month":
      return now.startOf("month").toDate();
    case "year":
      return now.startOf("year").toDate();
    default:
      return now.toDate();
  }
};

router.get("/", verifyToken, async (req, res) => {
  // const ids = [];
  // let leadQuery = {};
  // let meetingQuery = {};
  // let bookingQuery = {};
  const leadPipeline = [];
  const meetingPipeline = [];
  const bookingPipeline = [];
  let countquery = { $count: "count" };

  try {
    if (supSubAdminArr.includes(req.user.role)) {
    } else if (req.user.role === "sr_manager") {
      const ids = await getTeamUsers(req.user);

      leadPipeline.push({
        $match: {
          assign: { $in: ids },
        },
      });

      meetingPipeline.push({
        $match: {
          $or: [
            {
              agents: {
                $in: [new mongoose.Types.ObjectId(req.user._id)],
              },
            },
            {
              createdBy: {
                $in: ids,
              },
            },
          ],
        },
      });

      bookingPipeline.push({
        $match: {
          $or: [
            {
              createdBy: {
                $in: ids,
              },
            },
            {
              "agents._id": {
                $in: [new mongoose.Types.ObjectId(req.user._id)],
              },
            },
          ],
        },
      });
    } else {
      const ids = await getTeamUsers(req.user);

      leadPipeline.push(lowLevelLeadPipeline(req.user, ids));

      meetingPipeline.push({
        $match: {
          $or: [
            {
              agents: {
                $in: [new mongoose.Types.ObjectId(req.user._id)],
              },
            },
            {
              createdBy: {
                $in: ids,
              },
            },
          ],
        },
      });

      bookingPipeline.push({
        $match: {
          $or: [
            {
              createdBy: {
                $in: ids,
              },
            },
            {
              "agents._id": {
                $in: [new mongoose.Types.ObjectId(req.user._id)],
              },
            },
          ],
        },
      });
    }

    leadPipeline.push(countquery);
    meetingPipeline.push(countquery);
    bookingPipeline.push(countquery);

    const [leadCount, meetingCount, bookingCount, userCount] =
      await Promise.all([
        Lead.aggregate(leadPipeline),
        Meeting.aggregate(meetingPipeline),
        Booking.aggregate(bookingPipeline),
        User.aggregate([{ $count: "count" }]),
      ]);

    res.status(200).json({
      leads: leadCount.length ? leadCount[0].count : 0,
      meetings: meetingCount.length ? meetingCount[0].count : 0,
      bookings: bookingCount.length ? bookingCount[0].count : 0,
      users: userCount.length ? userCount[0].count : 0,
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/meetings", verifyToken, async (req, res) => {
  try {
    const startOfWeek = getStartOf("week");
    const startOfMonth = getStartOf("month");
    const startOfYear = getStartOf("year");

    const aggregationPipeline = [
      {
        $unwind: "$meetings",
      },
      {
        $project: {
          status: "$meetings.status",
          scheduleDate: "$meetings.scheduleDate",
          week: { $gte: ["$meetings.scheduleDate", startOfWeek] },
          month: { $gte: ["$meetings.scheduleDate", startOfMonth] },
          year: { $gte: ["$meetings.scheduleDate", startOfYear] },
        },
      },
      {
        $facet: {
          weekly: [
            { $match: { week: true } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          monthly: [
            { $match: { month: true } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          yearly: [
            { $match: { year: true } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
        },
      },
    ];

    const results = await Meeting.aggregate(aggregationPipeline);

    const calculatePercentages = (data) => {
      const total = data.reduce((sum, item) => sum + item.count, 0);
      return data.map((item) => {
        const percentage =
          total > 0 ? ((item.count / total) * 100).toFixed(2) : "0.00";
        return {
          status: item._id,
          count: item.count,
          percentage: percentage,
          fraction: (percentage / 100).toFixed(2), // Adding the fraction key
        };
      });
    };

    const weeklyResults = calculatePercentages(results[0].weekly);
    const monthlyResults = calculatePercentages(results[0].monthly);
    const yearlyResults = calculatePercentages(results[0].yearly);

    res.json({
      weekly: {
        total: weeklyResults.reduce((sum, item) => sum + item.count, 0),
        data: weeklyResults,
      },
      monthly: {
        total: monthlyResults.reduce((sum, item) => sum + item.count, 0),
        data: monthlyResults,
      },
      yearly: {
        total: yearlyResults.reduce((sum, item) => sum + item.count, 0),
        data: yearlyResults,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get("/bookings", verifyToken, async (req, res) => {
  try {
    const startOfWeek = getStartOf("week");
    const startOfMonth = getStartOf("month");
    const startOfYear = getStartOf("year");
    let pipeline = [];

    if (!supSubAdminArr.includes(req.user.role)) {
      const ids = await getTeamUsers(req.user);

      pipeline.push({
        $match: {
          $or: [
            {
              createdBy: {
                $in: ids,
              },
            },
            {
              "agents._id": {
                $in: [new mongoose.Types.ObjectId(req.user._id)],
              },
            },
          ],
        },
      });
    }

    const aggregationPipeline = [
      ...pipeline,
      {
        $project: {
          status: "$status",
          date: "$date",
          week: { $cond: [{ $gte: ["$date", startOfWeek] }, true, false] },
          month: { $cond: [{ $gte: ["$date", startOfMonth] }, true, false] },
          year: { $cond: [{ $gte: ["$date", startOfYear] }, true, false] },
        },
      },
      {
        $facet: {
          weekly: [
            { $match: { week: true } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          monthly: [
            { $match: { month: true } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
          yearly: [
            { $match: { year: true } },
            { $group: { _id: "$status", count: { $sum: 1 } } },
          ],
        },
      },
    ];

    const results = await Booking.aggregate(aggregationPipeline);

    const calculatePercentages = (data) => {
      const total = data.reduce((sum, item) => sum + item.count, 0);
      return data.map((item) => {
        const percentage =
          total > 0 ? ((item.count / total) * 100).toFixed(2) : "0.00";
        return {
          status: item._id,
          count: item.count,
          percentage: percentage,
          fraction: (percentage / 100).toFixed(2), // Adding the fraction key
        };
      });
    };

    const weeklyResults = calculatePercentages(results[0].weekly);
    const monthlyResults = calculatePercentages(results[0].monthly);
    const yearlyResults = calculatePercentages(results[0].yearly);

    res.json({
      weekly: {
        total: weeklyResults.reduce((sum, item) => sum + item.count, 0),
        data: weeklyResults,
      },
      monthly: {
        total: monthlyResults.reduce((sum, item) => sum + item.count, 0),
        data: monthlyResults,
      },
      yearly: {
        total: yearlyResults.reduce((sum, item) => sum + item.count, 0),
        data: yearlyResults,
      },
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

module.exports.getStartOf = getStartOf;
