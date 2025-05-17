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
const { meetingsQuery, bookingQuery } = require("../utils/commonQueries.js");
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
    case "yesterday":
      return now.subtract(1, "day").startOf("day").toDate();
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

      meetingPipeline.push(meetingsQuery(req.user, ids));

      bookingPipeline.push(bookingQuery(req.user, ids));
    } else {
      const ids = await getTeamUsers(req.user);

      leadPipeline.push(lowLevelLeadPipeline(req.user, ids));

      meetingPipeline.push(meetingsQuery(req.user, ids));

      bookingPipeline.push(bookingQuery(req.user, ids));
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
  let match = [];
  try {
    const startOfWeek = getStartOf("week");
    const startOfMonth = getStartOf("month");
    const startOfYear = getStartOf("year");

    if (!supSubAdminArr.includes(req.user.role)) {
      const ids = await getTeamUsers(req.user);
      match.push(meetingsQuery(req.user, ids));
    }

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

    const results = await Meeting.aggregate([...match, ...aggregationPipeline]);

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

      pipeline.push(bookingQuery(req.user, ids));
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






router.get("/lead-quality", verifyToken, async (req, res) => {
  const yesterdayDate = getStartOf("yesterday");
  const startOfWeek = getStartOf("week");
  const startOfMonth = getStartOf("month");
  const startOfYear = getStartOf("year");

  try {
    const { startDate, endDate } = req.query;
    const leadPipeline = [];

    if (startDate || endDate) {
      const start = dayjs(startDate).startOf("day").toDate();
      const end = dayjs(endDate).endOf("day").toDate();
      leadPipeline.push({
        $match: {
          createdAt: {
            $gte: start,
            $lte: end,
          },
        },
      });
    }

    if (supSubAdminArr.includes(req.user.role)) {
      leadPipeline.push({
        $match: {
          self: false,
        },
      });
    } else if (req.user.role === "sr_manager") {
      const ids = await getTeamUsers(req.user);
      leadPipeline.push({
        $match: {
          self: false,
          assign: { $in: ids },
        },
      });
    } else {
      const ids = await getTeamUsers(req.user);
      // leadPipeline.push(lowLevelLeadPipeline(req.user, ids));
      let selfQuery = {
        $and: [
          { self: false },
          { assign: new mongoose.Types.ObjectId(req.user._id) },
        ],
      };
      leadPipeline.push({
        $match: {
          $or: [
            selfQuery,
            {
              $and: [{ self: false }, { assign: { $in: ids } }],
            },
          ],
        },
      });
    }

    const categories = ["Qualified", "Disqualified", "Pending", "Lost"];

    leadPipeline.push(
      ...[
        {
          $match: {
            type: "lead",
          },
        },
        {
          $addFields: {
            yesterday: { $gte: ["$createdAt", yesterdayDate] },
            week: { $gte: ["$createdAt", startOfWeek] },
            month: { $gte: ["$createdAt", startOfMonth] },
            year: { $gte: ["$createdAt", startOfYear] },
            statusCategory: {
              $switch: {
                branches: [
                  {
                    case: {
                      $in: [
                        "$status",
                        [
                          "active_cold",
                          "active_hot",
                          "meeting_scheduled",
                          "followUp_required",
                          "deal_booked",
                        ],
                      ],
                    },
                    then: "Qualified",
                  },
                  {
                    case: {
                      $in: [
                        "$status",
                        [
                          "wrong_details",
                          "broker",
                          "disqualified",
                          "not_interested",
                        ],
                      ],
                    },
                    then: "Disqualified",
                  },
                  {
                    case: {
                      $in: [
                        "$status",
                        [
                          "assign",
                          "claimed",
                          "not_able_to_connect",
                          "no_response",
                          "nr_event",
                        ],
                      ],
                    },
                    then: "Pending",
                  },
                  {
                    case: {
                      $in: ["$status", ["lost"]],
                    },
                    then: "Lost",
                  },
                ],
                default: null,
              },
            },
          },
        },
        {
          $match: { statusCategory: { $ne: null } },
        },
        {
          $facet: {
            yesterday: [
              { $match: { yesterday: true } },
              { $group: { _id: "$statusCategory", count: { $sum: 1 } } },
              {
                $group: {
                  _id: null,
                  counts: {
                    $push: { k: "$_id", v: "$count" },
                  },
                },
              },
              {
                $addFields: {
                  counts: {
                    $arrayToObject: {
                      $concatArrays: [
                        categories.map((c) => ({ k: c, v: 0 })),
                        "$counts",
                      ],
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  counts: {
                    $mergeObjects: categories
                      .map((c) => ({ [c]: 0 }))
                      .reduce((a, b) => Object.assign(a, b), {}),
                  },
                  merged: "$counts",
                },
              },
              {
                $replaceRoot: {
                  newRoot: {
                    $mergeObjects: [
                      "$merged",
                      {
                        Total: {
                          $sum: categories.map((c) => `$merged.${c}`),
                        },
                      },
                    ],
                  },
                },
              },
            ],
            weekly: [
              { $match: { week: true } },
              { $group: { _id: "$statusCategory", count: { $sum: 1 } } },
              {
                $group: {
                  _id: null,
                  counts: {
                    $push: { k: "$_id", v: "$count" },
                  },
                },
              },
              {
                $addFields: {
                  counts: {
                    $arrayToObject: {
                      $concatArrays: [
                        categories.map((c) => ({ k: c, v: 0 })),
                        "$counts",
                      ],
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  counts: {
                    $mergeObjects: categories
                      .map((c) => ({ [c]: 0 }))
                      .reduce((a, b) => Object.assign(a, b), {}),
                  },
                  merged: "$counts",
                },
              },
              {
                $replaceRoot: {
                  newRoot: {
                    $mergeObjects: [
                      "$merged",
                      {
                        Total: {
                          $sum: categories.map((c) => `$merged.${c}`),
                        },
                      },
                    ],
                  },
                },
              },
            ],
            monthly: [
              { $match: { month: true } },
              { $group: { _id: "$statusCategory", count: { $sum: 1 } } },
              {
                $group: {
                  _id: null,
                  counts: {
                    $push: { k: "$_id", v: "$count" },
                  },
                },
              },
              {
                $addFields: {
                  counts: {
                    $arrayToObject: {
                      $concatArrays: [
                        categories.map((c) => ({ k: c, v: 0 })),
                        "$counts",
                      ],
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  counts: {
                    $mergeObjects: categories
                      .map((c) => ({ [c]: 0 }))
                      .reduce((a, b) => Object.assign(a, b), {}),
                  },
                  merged: "$counts",
                },
              },
              {
                $replaceRoot: {
                  newRoot: {
                    $mergeObjects: [
                      "$merged",
                      {
                        Total: {
                          $sum: categories.map((c) => `$merged.${c}`),
                        },
                      },
                    ],
                  },
                },
              },
            ],
            yearly: [
              { $match: { year: true } },
              { $group: { _id: "$statusCategory", count: { $sum: 1 } } },
              {
                $group: {
                  _id: null,
                  counts: {
                    $push: { k: "$_id", v: "$count" },
                  },
                },
              },
              {
                $addFields: {
                  counts: {
                    $arrayToObject: {
                      $concatArrays: [
                        categories.map((c) => ({ k: c, v: 0 })),
                        "$counts",
                      ],
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  counts: {
                    $mergeObjects: categories
                      .map((c) => ({ [c]: 0 }))
                      .reduce((a, b) => Object.assign(a, b), {}),
                  },
                  merged: "$counts",
                },
              },
              {
                $replaceRoot: {
                  newRoot: {
                    $mergeObjects: [
                      "$merged",
                      {
                        Total: {
                          $sum: categories.map((c) => `$merged.${c}`),
                        },
                      },
                    ],
                  },
                },
              },
            ],
          },
        },
      ]
    );

    const [results] = await Lead.aggregate(leadPipeline);

    res.status(200).json({
      yesterday: results.yesterday[0],
      weekly: results.weekly[0],
      monthly: results.monthly[0],
      yearly: results.yearly[0],
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/lead-project-wise", verifyToken, async (req, res) => {
  const { startDate, endDate } = req.query;
  const leadPipeline = [];

  if (startDate || endDate) {
    const start = dayjs(startDate).startOf("day").toDate();
    const end = dayjs(endDate).endOf("day").toDate();
    leadPipeline.push({
      $match: {
        createdAt: {
          $gte: start,
          $lte: end,
        },
      },
    });
  }

  try {

    if (supSubAdminArr.includes(req.user.role)) {
      leadPipeline.push({
        $match: {
          self: false,
        },
      });
    } else if (req.user.role === "sr_manager") {
      const ids = await getTeamUsers(req.user);
      leadPipeline.push({
        $match: {
          self: false,
          assign: { $in: ids },
        },
      });
    } else {
      const ids = await getTeamUsers(req.user);
      let selfQuery = {
        $and: [
          { self: false },
          { assign: new mongoose.Types.ObjectId(req.user._id) },
        ],
      };
      leadPipeline.push({
        $match: {
          $or: [
            selfQuery,
            {
              $and: [{ self: false }, { assign: { $in: ids } }],
            },
          ],
        },
      });
    }

    leadPipeline.push(
      ...[
        {
          $match: {
            type: "lead",
          },
        },
        {
          $lookup: {
            from: "projects",
            localField: "projectId",
            foreignField: "_id",
            as: "project",
          },
        },
        {
          $unwind: "$project",
        },
        {
          $group: {
            _id: "$project.projectName",
            count: { $sum: 1 },
          },
        },
        {
          $project: {
            _id: 0,
            projectName: "$_id",
            count: 1,
          },
        },
      ]
    );

    const results = await Lead.aggregate(leadPipeline);
    res.status(200).json({
      leadCount: results,
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/closing-lead-project-wise", verifyToken, async (req, res) => {
  const { startDate, endDate } = req.query;
  const leadPipeline = [];

  if (startDate || endDate) {
    const start = dayjs(startDate).startOf("day").toDate();
    const end = dayjs(endDate).endOf("day").toDate();
    leadPipeline.push({
      $match: {
        createdAt: {
          $gte: start,
          $lte: end,
        },
      },
    });
  }

  try {
    if (supSubAdminArr.includes(req.user.role)) {
      leadPipeline.push({
        $match: {
          self: false,
        },
      });
    } else if (req.user.role === "sr_manager") {
      const ids = await getTeamUsers(req.user);
      leadPipeline.push({
        $match: {
          self: false,
          assign: { $in: ids },
        },
      });
    } else {
      const ids = await getTeamUsers(req.user);
      let selfQuery = {
        $and: [
          { self: false },
          { assign: new mongoose.Types.ObjectId(req.user._id) },
        ],
      };
      leadPipeline.push({
        $match: {
          $or: [
            selfQuery,
            {
              $and: [{ self: false }, { assign: { $in: ids } }],
            },
          ],
        },
      });
    }

    leadPipeline.push(
      ...[
        {
          $match: {
            status: "deal_booked",
            type: "lead",
          },
        },
        {
          $lookup: {
            from: "projects",
            localField: "projectId",
            foreignField: "_id",
            as: "project",
          },
        },
        {
          $unwind: "$project",
        },
        {
          $group: {
            _id: "$project.projectName",
            count: { $sum: 1 },
          },
        },
        {
          $project: {
            _id: 0,
            projectName: "$_id",
            count: 1,
          },
        },
      ]
    );

    const results = await Lead.aggregate(leadPipeline);
    res.status(200).json({
      leadCount: results,
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});


module.exports = router;

module.exports.getStartOf = getStartOf;
