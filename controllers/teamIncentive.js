const { dayjs, paginationKeys } = require("../utils/commonMethod");
const teamIncentive = require("../model/teamIncentive");
const User = require("../model/user");
const { monthlyTeamIncentiveSlab } = require("../utils/incentiveSlabs");
const { default: mongoose } = require("mongoose");

const initialIncentive = async (booking = null) => {
  try {
    if (!booking) throw new Error("Provide booking");

    const { agents } = booking;

    let date = dayjs(booking.date);
    const month = date.get("month");
    const year = date.get("year");
    console.log("booking", booking);

    await Promise.all(
      agents?.map(async (agent) => {
        const existingIncentive = await teamIncentive.findOne({
          userId: agent._id,
          month,
          year,
        });

        console.log("incentive", existingIncentive);
        if (existingIncentive) {
          let { pendingBookings } = existingIncentive;
          existingIncentive.pendingBookings = [
            ...pendingBookings,
            { bookingId: booking._id, revenue: agent.commission },
          ];

          await existingIncentive.save();
        } else {
          const incentive = new teamIncentive({
            userId: agent._id,
            month,
            year,
            pendingBookings: [
              { bookingId: booking._id, revenue: agent.commission },
            ],
          });
          await incentive.save();
        }
      })
    );
  } catch (err) {
    console.error("Initiate Incentive:", err);
    // throw new Error(err?.message);
  }
};

const teamIncentiveMoveToBooking = async (booking = null) => {
  console.log("booking aaya kya ", booking);
  try {
    if (!booking) throw new Error("Provide booking");

    const { agents } = booking;
    let date = dayjs(booking.date);
    const month = date.get("month");
    const year = date.get("year");

    console.log(month);
    console.log(year);

    await Promise.all(
      agents?.map(async (agent) => {
        const userId = agent._id;

        const existingIncentive = await teamIncentive.findOne({
          userId,
          month,
          year,
        });

        if (!existingIncentive) {
          console.log(
            `No incentive found for user: ${userId}, month: ${month}, year: ${year}`
          );
          return;
        }

        let { pendingBookings, bookings } = existingIncentive;
        console.log("pendingBookings", pendingBookings);

        // ✅ FIX: Ensure `pendingBookings` exists
        if (!pendingBookings || !Array.isArray(pendingBookings)) {
          console.error(`pendingBookings is undefined for user: ${userId}`);
          return;
        }

        const index = pendingBookings.findIndex(
          (bk) => bk.bookingId?.toString() === booking?._id?.toString()
        );

        if (index !== -1) {
          const [movedBooking] = pendingBookings.splice(index, 1);
          console.log(movedBooking);

          movedBooking.revenue = agent.commission;
          bookings.push(movedBooking);

          let totalRevenue = 0;
          bookings = bookings.map((bk) => {
            totalRevenue += bk.revenue;
            return { ...bk, isCalculated: true };
          });

          // incentive calculation
          const totalIncentive = await calculateMonthlyTeamIncentive({
            total: totalRevenue,
            month,
            year,
            userId,
          });

          existingIncentive.totalRevenue = totalRevenue;
          existingIncentive.totalIncentive = totalIncentive;
          existingIncentive.bookings = bookings;
          existingIncentive.pendingBookings = pendingBookings;
          existingIncentive.isCalculated = true;
          existingIncentive.status = "unpaid";

          console.log("saving", existingIncentive);
          await existingIncentive.save();
        }
      })
    );
  } catch (err) {
    console.error("Incentive Move To Booking:", err);
  }
};

const payTeamIncentive = async (req, res) => {
  try {
    const id = req.params.id;

    const incentive = await teamIncentive.findById(id);
    if (!incentive) return res.status(404).json("Incentive not found");

    const { totalIncentive, paidIncentive } = incentive;

    let payingAmount = totalIncentive - paidIncentive;

    const distribution = {};
    distribution.userId = req.user._id;
    distribution.amount = payingAmount;

    incentive.distributions?.push(distribution);
    incentive.totalIncentive = totalIncentive;
    incentive.paidIncentive = totalIncentive;
    incentive.status = "paid";

    await incentive.save();

    res.status(200).json(" Team Incentive payout successfully processed");
  } catch (err) {
    console.error("Pay Incentive:", err);
    res.status(500).json("Internal server error");
  }
};

const calculateMonthlyTeamIncentive = async ({
  total = 0,
  userId,
  month,
  year,
  role,
}) => {
  if (!total) return 0;

  const minPerformanceThreshold = 5; // X must be > 5% to qualify
  let incentivePerc = 0;

  // Fetch user and salary
  const user = await User.findById(userId);
  if (!user || !user.salary) return 0;

  // Fetch total salaries of team
  const teamMembers = await User.find({ _id: userId });
  const totalSalaries = teamMembers.reduce(
    (sum, member) => sum + (member.salary || 0),
    0
  );

  // Fetch team revenue and past incentives
  const teamRevenueData = await teamIncentive.find({ userId, month, year });
  const teamRevenue = teamRevenueData.reduce(
    (sum, record) => sum + record.totalRevenue,
    0
  );
  const previousIncentives = await teamIncentive
    .find({ userId, month: { $lt: month }, year: { $lte: year } })
    .limit(11);

  // Profitability ratio (X)
  const X = totalSalaries > 0 ? (teamRevenue / totalSalaries) * 100 : 0;
  if (X < minPerformanceThreshold) return 0; // No incentive if X < 5%

  // Determine incentive percentage from slabs
  const slab = monthlyTeamIncentiveSlab.find(
    (s) => total >= s.from && (!s.to || total < s.to)
  );
  if (!slab) return 0;
  incentivePerc = slab.incentive;

  // Apply consistency bonus for quarterly/annual performance
  const slabCount = previousIncentives.filter(
    (i) => i.totalRevenue >= slab.from
  ).length;
  if (slabCount >= 12) incentivePerc += slab.annual;
  else if (slabCount >= 3) incentivePerc += slab.quat;

  let totalPaidIncentives = previousIncentives.reduce(
    (sum, i) => sum + i.totalIncentive,
    0
  );
  let profit = teamRevenue - totalSalaries;

  // Role-based adjustments
  if (role === "team_lead") {
    profit = teamRevenue - totalSalaries;
  } else if (role === "assistant_manager") {
    profit = teamRevenue - totalSalaries - totalPaidIncentives;
  } else if (role === "manager") {
    profit = teamRevenue - totalSalaries - totalPaidIncentives;
    return profit > 0 ? (profit * 10) / 100 : 0; // Manager gets 10% of profit
  } else if (role === "sr_manager") {
    profit = teamRevenue - totalSalaries - totalPaidIncentives;
    return profit > 0 ? (profit * 25) / 100 : 0; // Senior Manager gets 25% of profit
  }

  return profit > 0 ? (profit * incentivePerc) / 100 : 0;
};

const getTeamIncentiveList = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search;
    const pipeline = [];

    pipeline.push(
      {
        $lookup: {
          from: "users",
          let: { user: "$userId" },
          pipeline: [
            { $match: { $expr: { $eq: ["$_id", "$$user"] } } },
            { $project: { name: 1, role: 1, lastName: 1 } },
          ],
          as: "user",
        },
      },
      { $unwind: { path: "$user", preserveNullAndEmptyArrays: true } }
    );

    pipeline.push({
      $project: {
        totalRevenue: 1,
        totalIncentive: 1,
        paidIncentive: 1,
        status: 1,
        month: 1,
        year: 1,
        createdAt: 1,
        updatedAt: 1,
        user: 1,
      },
    });
    pipeline.push({
      $sort: {
        createdAt: -1,
      },
    });

    const aggregate = teamIncentive.aggregate(pipeline);

    const paginatedData = await teamIncentive.aggregatePaginate(aggregate, {
      page,
      limit,
      customLabels: paginationKeys(),
    });
    res.status(200).json(paginatedData);
  } catch (err) {
    console.error("Incentive List:", err);
    res.status(500).json("Internal server error");
  }
};

const getTeamIncentiveDetails = async (req, res) => {
  try {
    const id = new mongoose.Types.ObjectId(req.params.id);

    const incentive = await teamIncentive
      .findById(id)
      .populate("userId", "name email role")
      .populate("distributions.userId", "name email role")
      .populate(
        "bookings.bookingId",
        "lead clientName clientEmail clientMobile projectName"
      )
      .populate(
        "pendingBookings.bookingId",
        "lead clientName clientEmail clientMobile projectName"
      );

    if (!incentive) return res.status(404).json("Incentive not found");

    res.status(200).json(incentive);
  } catch (err) {
    console.error("Incentive Details:", err);
    res.status(500).json("Internal server error");
  }
};

module.exports = {
  initialIncentive,
  teamIncentiveMoveToBooking,
  payTeamIncentive,
  calculateMonthlyTeamIncentive,
  getTeamIncentiveList,
  getTeamIncentiveDetails,
};
