const { dayjs } = require("../utils/commonMethod");
const Incentive = require("../model/incentive");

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
        const existingIncentive = await Incentive.findOne({
          userId: agent._id,
          month,
          year,
        });

        console.log("exists", existingIncentive);
        if (existingIncentive) {
          const { pendingBookings, bookings } = existingIncentive;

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

            existingIncentive.isCalculated = false;

            existingIncentive.bookings = bookings;
            existingIncentive.pendingBookings = pendingBookings;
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

module.exports = { initialIncentive, incentiveMoveToBooking };
