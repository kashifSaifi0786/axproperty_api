const { dayjs, paginationKeys } = require("../utils/commonMethod");
const Incentive = require("../model/incentive");
const { monthlyIncentiveSlab } = require("../utils/incentiveSlabs");
const { default: mongoose } = require("mongoose");
const { supSubAdminArr } = require("../utils/common");
const { getTeamUsers } = require("./common");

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
        const existingIncentive = await Incentive.findOne({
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
          const incentive = new Incentive({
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

const incentiveMoveToBooking = async (booking = null) => {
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
        const existingIncentive = await Incentive.findOne({
          userId,
          month,
          year,
        });

        console.log("exists", existingIncentive);
        if (existingIncentive) {
          let { pendingBookings, bookings } = existingIncentive;

          const index = pendingBookings.findIndex(
            (bk) => bk.bookingId?.toString() === booking?._id?.toString()
          );
          //removing from pending and move to booking
          if (index !== -1) {
            // Remove the object from pendingBookings and add to bookings
            const [movedBooking] = pendingBookings.splice(index, 1);
            console.log(movedBooking);

            movedBooking.revenue = agent.commission;
            bookings.push(movedBooking);

            // let totalRevenue = bookings.reduce(
            //   (sum, booking) => sum + (booking.revenue || 0),
            //   0
            // );

            let totalRevenue = 0;

            bookings = bookings.map((bk) => {
              totalRevenue += bk.revenue;

              return { ...bk, isCalculated: true };
            });

            //incentive calculation
            const totalIncentive = await calculateMonthlyIncentive({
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
          }

          console.log("saving", existingIncentive);
          await existingIncentive.save();
        }
      })
    );
  } catch (err) {
    console.error("Incentive Move To Booking:", err);
  }
};

const payIncentive = async (req, res) => {
  try {
    const id = req.params.id;

    const incentive = await Incentive.findById(id);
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

    res.status(200).json("Incentive payout successfully processed");
  } catch (err) {
    console.error("Pay Incentive:", err);
    res.status(500).json("Internal server error");
  }
};

const calculateMonthlyIncentive = async ({
  total = 0,
  userId,
  month,
  year,
}) => {
  if (!total) return 0;
  let incentivePerc = 0;
  let calculatedValue = 0;
  let slabCount = 1;
  let quat = 3;
  let consistantForMonths = true;

  const condition = (total, from, to) => total >= from && (!to || total < to);

  const slab = monthlyIncentiveSlab.find((value) =>
    condition(total, value.from, value.to)
  );

  if (!slab) return calculatedValue;
  incentivePerc = slab.incentive;

  const incentives = await Incentive.find({
    userId,
    month: { $lt: month },
    year: { $lte: year },
  })
    .limit(11)
    .sort({ year: -1, month: -1 });

  for (const ict of incentives) {
    if (condition(ict.totalRevenue, slab.from, slab.to)) {
      slabCount++;
    } else if (slabCount < quat) {
      consistantForMonths = false;
    }
  }

  if (slabCount === 12) {
    incentivePerc += slab.annual;
  }

  if (consistantForMonths && slabCount === 3) {
    incentivePerc += slab.quat;
  }

  calculatedValue = (total * incentivePerc) / 100;

  //   console.log(incentives);

  return calculatedValue;
};

const getIncentiveList = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search;
    const pipeline = [];

    if (!supSubAdminArr.includes(req.user.role)) {
      const users = await getTeamUsers(req.user);

      pipeline.push({
        $match: {
          userId: { $in: users },
        },
      });
    }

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

    const aggregate = Incentive.aggregate(pipeline);

    const paginatedData = await Incentive.aggregatePaginate(aggregate, {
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

const getIncentiveDetails = async (req, res) => {
  try {
    const id = new mongoose.Types.ObjectId(req.params.id);

    const incentive = await Incentive.findById(id)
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
  incentiveMoveToBooking,
  payIncentive,
  calculateMonthlyIncentive,
  getIncentiveList,
  getIncentiveDetails,
};
