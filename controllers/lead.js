const { default: mongoose } = require("mongoose");
const Lead = require("../model/lead");

const getStatusHistory = async (req, res) => {
  try {
    let id = req.params.id;

    const statusHistory = await Lead.aggregate([
      { $match: { _id: new mongoose.Types.ObjectId(id) } }, // Match the specific lead
      { $unwind: "$statusHistory" }, // Unwind the assignedUsers array
      {
        $lookup: {
          from: "users", // Name of the User collection
          localField: "statusHistory.userId", // Match userId in assignedUsers
          foreignField: "_id", // Match the _id field in User collection
          as: "userDetails", // Output array containing matched user details
        },
      },
      { $unwind: "$userDetails" }, // Unwind userDetails to simplify the structure
      {
        $project: {
          name: "$userDetails.name", // Include user name
          role: "$userDetails.role", // Include user role
          createdAt: "$statusHistory.createdAt", // Include assignedAt
          from: "$statusHistory.from",
          to: "$statusHistory.to",
          commentFrom: "$statusHistory.commentFrom",
          commentTo: "$statusHistory.commentTo",
        },
      },
      { $sort: { createdAt: -1 } },
    ]);

    res.status(200).json({
      success: true,
      data: statusHistory,
    });
  } catch (err) {
    console.error("get Notes History: ", err);
    res.status(500).json("Internal server error");
  }
};

module.exports = { getStatusHistory };
