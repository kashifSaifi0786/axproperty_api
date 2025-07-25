const Booking = require("../model/booking");
const { paymentStatusKeys } = require("../utils/menuItems");
const { incentiveMoveToBooking } = require("./incentive");
const {
  calculateTeamIncentives,
} = require("./TeamIncentive/teamIncentive");

const validPaymentStatus = [
  paymentStatusKeys.not_received,
  paymentStatusKeys.pending,
  paymentStatusKeys.received,
];

const updateBookingPayment = async (req, res) => {
  try {
    const id = req.params.id;
    const { paymentStatus } = req.body;

    if (!validPaymentStatus.includes(paymentStatus))
      return res.status(401).json("Invalid Payment Status");

    const booking = await Booking.findById(id);

    if (!booking) return res.status(404).json("Booking not found");

    if (paymentStatus === booking.paymentStatus)
      return res.status(403).json("Payment Status is already updated");

    booking.paymentStatus = paymentStatus;

    await booking.save();

    if (booking.paymentStatus === paymentStatusKeys.received) {
      setImmediate(async () => {
        try {
          await incentiveMoveToBooking(booking);
          setTimeout(async () => {
            await calculateTeamIncentives(booking);
          }, 10000)
          
        } catch (err) {
          console.error("Background incentive calculation after payment failed:", err);
        }
      });
    }

    res.status(200).json("Payment Status updated successfully");
  } catch (err) {
    console.error("Error Update Booking Payment: ", err);
    res.status(500).json("Internal server error");
  }
};

module.exports = { updateBookingPayment };
