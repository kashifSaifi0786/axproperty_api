const { default: mongoose } = require("mongoose");

const meetingsQuery = (user, ids) => {
  return {
    $match: {
      $or: [
        {
          agents: {
            $in: [new mongoose.Types.ObjectId(user._id)],
          },
        },
        {
          createdBy: {
            $in: ids,
          },
        },
      ],
    },
  };
};

const bookingQuery = (user, ids) => {
  return {
    $match: {
      $or: [
        {
          createdBy: {
            $in: ids,
          },
        },
        {
          "agents._id": {
            $in: [new mongoose.Types.ObjectId(user._id)],
          },
        },
      ],
    },
  };
};

module.exports = {
  meetingsQuery,
  bookingQuery,
};
