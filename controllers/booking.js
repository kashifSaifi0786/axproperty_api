const Booking = require("../model/booking");
const Team = require("../model/team");
const User = require("../model/user");
const { paymentStatusKeys } = require("../utils/menuItems");
const { incentiveMoveToBooking } = require("./incentive");
const { teamIncentiveMoveToBooking } = require("./teamIncentive");

const validPaymentStatus = [
  paymentStatusKeys.not_received,
  paymentStatusKeys.pending,
  paymentStatusKeys.received,
];

// const updateBookingPayment = async (req, res) => {
//   try {
//     const id = req.params.id;
//     const { paymentStatus } = req.body;
//     console.log("payment status", paymentStatus);

//     if (!validPaymentStatus.includes(paymentStatus))
//       return res.status(401).json("Invalid Payment Status");

//     const booking = await Booking.findById(id);
//     console.log("booking aayi kya", booking);

//     if (!booking) return res.status(404).json("Booking not found");

//     if (paymentStatus === booking.paymentStatus)
//       return res.status(403).json("Payment Status is already updated");

//     booking.paymentStatus = paymentStatus;

//     if (booking.paymentStatus === paymentStatusKeys.received) {
//       console.log("move incentive");
//       await incentiveMoveToBooking(booking);
//     }

//     await booking.save();

//     res.status(200).json("Payment Status updated successfully");
//   } catch (err) {
//     console.error("Error Update Booking Payment: ", err);
//     res.status(500).json("Internal server error");
//   }
// };
const updateBookingPayment = async (req, res) => {
  try {
    const id = req.params.id;
    const { paymentStatus } = req.body;
    console.log("Received Payment Status:", paymentStatus);

    // Validate payment status
    if (!validPaymentStatus.includes(paymentStatus)) {
      return res.status(401).json({ message: "Invalid Payment Status" });
    }

    // Fetch booking details and populate agents
    const booking = await Booking.findById(id).populate(
      "agents",
      "name role commission"
    );
    if (!booking) return res.status(404).json({ message: "Booking not found" });

    console.log("Fetched Booking:", booking);

    if (paymentStatus === booking.paymentStatus) {
      return res
        .status(403)
        .json({ message: "Payment Status is already updated" });
    }

    // Update payment status
    booking.paymentStatus = paymentStatus;

    if (paymentStatus === paymentStatusKeys.received) {
      console.log("Checking agent roles for incentive move...");

      const teamRoles = [
        "assistant_manager",
        "manager",
        "team_lead",
        "sr_manager",
      ];
      const hasTeamRole = booking.agents.some((agent) =>
        teamRoles.includes(agent.role)
      );
      console.log("has team role", hasTeamRole);

      if (hasTeamRole) {
        console.log("Calling teamIncentiveMoveToBooking");
        await teamIncentiveMoveToBooking(booking);
      }
      await incentiveMoveToBooking(booking);
    }

    // Fetch all users except agents
    const teamRoles = [
      "team_lead",
      "manager",
      "assistant_manager",
      "sr_manager",
    ];
    const users = await User.find({ role: { $in: teamRoles } }).select(
      "_id name role"
    );

    console.log("Fetched Users:", users.length > 0 ? users : "No users found");

    if (users.length === 0) {
      return res.status(404).json({ message: "No team users found" });
    }

    // Fetch teams where these users are part of
    const userIds = users.map((user) => user._id);
    const teams = await Team.find({
      $or: [
        { srManager: { $in: userIds } },
        { manager: { $in: userIds } },
        { assistantManager: { $in: userIds } },
        { teamLead: { $in: userIds } },
      ],
    }).populate("agents", "name role");

    console.log("Fetched Teams:", teams.length > 0 ? teams : "No teams found");

    // Prepare team data
    const teamData = teams.map((team) => ({
      teamName: team.name,
      manager: team.manager,
      teamLead: team.teamLead,
      agents: team.agents,
    }));

    console.log(
      "Processed Team Data:",
      teamData.length > 0 ? teamData : "No team data available"
    );

    // Prepare agent details from the booking
    const agentDetails = booking.agents.map((agent) => ({
      agentId: agent._id,
      name: agent.name,
      role: agent.role,
      commission: agent.commission,
    }));

    console.log(
      "Processed Agent Details:",
      agentDetails.length > 0 ? agentDetails : "No agent data available"
    );

    // Save the updated booking
    await booking.save();

    res.status(200).json({
      message: "Payment Status updated successfully",
      teamData,
      agentDetails,
    });
  } catch (err) {
    console.error("Error in updateBookingPayment:", err);
    res.status(500).json({ message: "Internal Server Error" });
  }
};

module.exports = { updateBookingPayment };
