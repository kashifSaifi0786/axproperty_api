const TeamIncentive = require("../../model/teamIncentive");
const TeamIncentiveCalculator = require("./calculator");
const Booking = require("../../model/booking");
const Team = require("../../model/team");
const { default: mongoose } = require("mongoose");

// const calculateTeamIncentives = async (req, res) => {
//   try {
//     const { teamId, month, year } = req.body;

//     const calculator = new TeamIncentiveCalculator(teamId, month, year);
//     const isInitialized = await calculator.initialize();

//     if (!isInitialized) {
//       return res.status(400).json("No team snapshot available");
//     }

//     const roles = ["team_lead", "assistant_manager", "manager", "sr_manager"];

//     for (const role of roles) {
//       const userId = calculator.teamSnapshot[role];
//       if (!userId) continue;

//       const result = await calculator.calculateForRole(role);
//       if (!result) continue;

//       // Save incentive with slab information
//       await TeamIncentive.findOneAndUpdate(
//         {
//           userId,
//           teamId,
//           role,
//           month,
//           year,
//         },
//         {
//           $set: {
//             incentiveAmount: result.incentiveAmount,
//             bonusDetails: result.bonusDetails,
//             slabAchieved: result.slabAchieved, // Store slab info for TL/AM
//             hierarchySnapshot: calculator.teamSnapshot,
//             status: "in_progress",
//           },
//         },
//         { upsert: true, new: true }
//       );
//       // Cache calculated incentive for higher roles
//       calculator.calculatedIncentives[userId] = result.incentiveAmount;
//     }

//     res.status(200).json("Team incentives calculated");
//   } catch (err) {
//     res.status(500).json(err.message);
//   }
// };



const calculateTeamIncentives = async (booking) => {
  if (!booking || !booking?.teamSnapshot) return;
  console.log("Running TI calculation")

  try {
    const date = new Date(booking?.date);
    const month = date.getMonth();
    const year = date.getFullYear();
    const teamId = booking.teamSnapshot.teamId;

    const calculator = new TeamIncentiveCalculator(teamId, month, year);
    const isInitialized = await calculator.initialize();

    if (!isInitialized) {
      throw new Error("No team snapshot available");
    }

    const roles = {
      "teamLead": "team_lead",
      "assistantManager": "assistant_manager",
      "manager": "manager",
      "srManager": "sr_manager"
    }

    for (const roleKey in roles) {
      const userId = calculator.teamSnapshot[roleKey];
      if (!userId) continue;

      const result = await calculator.calculateForRole(roles[roleKey]);
      console.log("TI result", roles[roleKey], result)
      if (!result) continue;


      // Past 
      const existingRecord = await TeamIncentive.findOne({
        userId,
        teamId,
        role: roles[roleKey],
        month,
        year,
      });

      const newIncentive = result.incentiveAmount;
      const oldIncentive = existingRecord?.incentiveAmount || 0;

      // Calculate delta
      const bookingIncentive = newIncentive - oldIncentive;

      const alreadyIncluded = existingRecord?.bookingBreakdown?.some(
        entry => entry.bookingId?.toString() === booking._id?.toString()
      );

      // Save incentive with slab information
      if (!alreadyIncluded) {
        await TeamIncentive.findOneAndUpdate(
          {
            userId,
            teamId,
            role: roles[roleKey],
            month,
            year,
          },
          {
            $set: {
              incentiveAmount: result.incentiveAmount,
              bonusDetails: result.bonusDetails,
              slabAchieved: result.slabAchieved, // Store slab info for TL/AM
              hierarchySnapshot: calculator.teamSnapshot,
              status: "ready_to_go",
            },
            $addToSet: {
              bookingBreakdown: {
                $each: [{
                  bookingId: booking._id,
                  amount: bookingIncentive,
                }]
              },
            }
          },
          { upsert: true, new: true }
        );
      }
      // Cache calculated incentive for higher roles
      calculator.calculatedIncentives[userId] = result.incentiveAmount;
    }
  } catch (err) {
    console.log("Team incentive calculation error: " + err.message)
    throw err;
  }
};


const payTeamIncentive = async (req, res) => {
  try {
    const incentive = await TeamIncentive.findById(req.params.id);
    if (!incentive) return res.status(404).json("Not found");

    if (incentive.status !== "ready_to_go") {
      return res.status(400).json("Incentive not ready for payout");
    }

    const payoutAmount = incentive.incentiveAmount - incentive.paidAmount;

    incentive.distributions.push({
      userId: req.user._id,
      amount: payoutAmount
    });

    incentive.paidAmount = incentive.incentiveAmount;
    incentive.status = "paid_out";

    await incentive.save();
    res.status(200).json("Payment processed");
  } catch (err) {
    res.status(500).json(err.message);
  }
};

const getTeamIncentives = async (req, res) => {
  try {
    const { teamId, month, year, page = 1, limit = 20 } = req.query;
    const query = {};


    if (req.user.role !== "sup_admin" && req.user.role !== "sub_admin") {
      query.userId = req.user._id;
    }

    if (teamId) query.teamId = new mongoose.Types.ObjectId(teamId);
    if (month) query.month = parseInt(month);
    if (year) query.year = parseInt(year);

    // Parse pagination parameters
    const pageInt = parseInt(page);
    const limitInt = parseInt(limit);
    const skip = (pageInt - 1) * limitInt;

    // Get total count for pagination
    const totalItems = await TeamIncentive.countDocuments(query);
    const totalPages = Math.ceil(totalItems / limitInt);

    // Get paginated results
    const incentives = await TeamIncentive.find(query)
      .skip(skip)
      .limit(limitInt)
      .populate("userId", "name role")
      .populate("teamId", "name")
      .populate("hierarchySnapshot.srManager", "name")
      .populate("hierarchySnapshot.manager", "name")
      .populate("hierarchySnapshot.assistantManager", "name")
      .populate("hierarchySnapshot.teamLead", "name")
      .populate("hierarchySnapshot.agents", "name");

    res.status(200).json({
      totalItems,
      totalPages,
      hasNext: pageInt < totalPages,
      hasPrev: pageInt > 1,
      nextPage: pageInt < totalPages ? pageInt + 1 : null,
      prevPage: pageInt > 1 ? pageInt - 1 : null,
      currentPage: pageInt,
      limit: limitInt,
      items: incentives,
      message: "Fetched successfully"
    });
  } catch (err) {
    console.log(err)
    res.status(500).json({
      message: "Error fetching team incentives",
      error: err.message
    });
  }
};

const getTeamIncentiveById = async (req, res) => {
  try {
    const incentive = await TeamIncentive.findById(req.params.id)
      .populate("userId", "name role")
      .populate("teamId", "name")
      .populate("hierarchySnapshot.srManager", "name")
      .populate("hierarchySnapshot.manager", "name")
      .populate("hierarchySnapshot.assistantManager", "name")
      .populate("hierarchySnapshot.teamLead", "name")
      .populate("hierarchySnapshot.agents", "name")
      .populate("bookingBreakdown.bookingId", "clientName projectName")
      .populate("distributions.userId", "name").lean();
    res.status(200).json({ message: "Details fetched", data: incentive })
  } catch (err) {
    res.status(500).json({ message: "internal server error" })
  }
}


const markPaid = async (req, res) => {
  try {
    const incentive = await TeamIncentive.findById(req.params.id);
    if (!incentive) return res.status(404).json("Not found");

    incentive.status = "paid_out";
    incentive.paidAmount = incentive.incentiveAmount;
    await incentive.save();

    res.status(200).json("Incentive marked as paid");
  } catch (err) {
    res.status(500).json(err.message);
  }
};




// States
// const updateTeamIncentiveState = async (month, year, teamId) => {
//   // Get start/end dates for the month
//   const startDate = new Date(year, month, 1);
//   const endDate = new Date(year, month + 1, 0);

//   // Check for unpaid bookings in this team for the month
//   const unpaidCount = await Booking.countDocuments({
//     "teamSnapshot.teamId": teamId,
//     date: { $gte: startDate, $lte: endDate },
//     paymentStatus: { $ne: "received" },
//   });

//   if (unpaidCount === 0) {
//     await TeamIncentive.updateMany(
//       { teamId, month, year, status: "in_progress" },
//       { $set: { status: "ready_to_go" } }
//     );
//   }
// };

// after booking payment confirmation
// const handleBookingPaymentForTeamIncentive = async (booking) => {
//   if (!booking || !booking?.teamSnapshot) return;
//   const date = new Date(booking?.date);
//   const month = date.getMonth();
//   const year = date.getFullYear();

//   await updateTeamIncentiveState(month, year, booking.teamSnapshot.teamId);
// };





module.exports = {
  // initialCalcTeamIncentives,
  // updateTeamIncentiveState,
  // handleBookingPaymentForTeamIncentive,
  calculateTeamIncentives,
  payTeamIncentive,
  getTeamIncentives,
  getTeamIncentiveById,
  markPaid,
};
