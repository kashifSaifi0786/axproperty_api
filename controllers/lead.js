const { default: mongoose } = require("mongoose");
const Lead = require("../model/lead");
const {
  getAllProjectMemberIdsForUser,
  getAllProjectMemberIdsForSrManager,
} = require("./project");
const {
  dayjs,
  paginationKeys,
  escapeRegExp,
} = require("../utils/commonMethod");
const { commonGetLeadQuery } = require("../utils/commonQueries");
const User = require("../model/user");
const { supSubAdminArr } = require("../utils/common");
const { userRoles, leadStatus, modules } = require("../utils/menuItems");
const { getUsersForLeadPool } = require("./user");
const { getTeamUsers } = require("./common");
const { Expo } = require("expo-server-sdk");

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

const leadPoolList = async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const search = req.query.search;
  // const type = "lead";
  const pipeline = [
    {
      $match: { isPooled: true },
    },
  ];
  // const leadPoolStatuses = [
  //   leadStatus.assign,
  //   leadStatus.new,
  //   leadStatus.no_response,
  //   leadStatus.not_able_to_connect,
  // ];

  // const leadPoolStartDate = dayjs.tz("2024-12-01");
  // const self = false;

  // const changedTimePeriod = dayjs().subtract(3, "day");
  try {
    if (![...supSubAdminArr, userRoles.sr_manager].includes(req.user.role)) {
      const members = await getUsersForLeadPool(req.user._id);
      console.log("lead pool members", members);
      pipeline.push({
        $match: {
          assign: {
            $in: members,
          },
        },
      });
    }

    if (req.user.role === userRoles.sr_manager) {
      const members = await getTeamUsers(req.user);

      pipeline.push({
        $match: {
          assign: {
            $in: members,
          },
        },
      });
    }

    // pipeline.push({
    //   $match: {
    //     status: {
    //       $in: leadPoolStatuses,
    //     },

    //     self,
    //     type,
    //     // $or: [{ leadgenId: { $exists: true } }, { isSocial: true }],
    //   },
    // });

    // pipeline.push({
    //   $match: {
    //     updatedAt: {
    //       $lt: changedTimePeriod.toDate(),
    //     },
    //     createdAt: {
    //       $gte: leadPoolStartDate.toDate(),
    //     },
    //   },
    // });

    if (search) {
      // const regex = { $regex: search, $options: "i" };
      const regex = new RegExp(escapeRegExp(String(search)), "i");
      pipeline.push({
        $match: {
          $or: [
            { name: regex },
            { source: regex },
            { clientName: regex },
            { clientEmail: regex },
            { clientMobile: regex },
            { whatsapp: regex },
            { status: regex },
            { comments: regex },
            { "assign.name": regex },
            { "assign.lastName": regex },
            { "assign.email": regex },
            { "assign.mobile": regex },
            { "assign.empCode": regex },
            { "team.name": regex },
          ],
        },
      });
    }

    pipeline.push(...commonGetLeadQuery);

    pipeline.push({
      $project: {
        name: 1,
        source: 1,
        clientName: 1,
        self: 1,
        status: 1,
        type: 1,
        createdAt: 1,
        updatedAt: 1,
        isSocial: 1,
        assign: 1,
      },
    });

    const aggregate = Lead.aggregate(pipeline);

    const paginatedData = await Lead.aggregatePaginate(aggregate, {
      page,
      limit,
      customLabels: paginationKeys(),
    });
    res.status(200).json(paginatedData);
  } catch (err) {
    console.error("get Lead Pool: ", err);
    res.status(500).json("Internal server error");
  }
};

const claimLead = async (req, res) => {
  const message = "Claimed by Lead pool";
  const dailyLimit = 2;

  try {
    const { id } = req.params;

    const lead = await Lead.findById(id);

    if (!lead) return res.status(404).json({ message: "Lead not found" });

    const user = await User.findById(req.user._id).select(
      "name email role dailyClaim"
    );

    if (!user) return res.status(404).json({ message: "User not found" });

    // const changedTimePeriod = dayjs().subtract(3, "day");
    // const lastUpdatedAt = dayjs(lead.updatedAt);

    // if (lastUpdatedAt.isAfter(changedTimePeriod))
    //   return res.status(403).json("You are not allowed to claim this lead.");

    if (user.dailyClaim >= dailyLimit)
      return res.status(403).json("Your claim limit of 2 leads exceeds.");

    user.dailyClaim++;

    lead.status = leadStatus.assign;
    lead.statusChangedAt = dayjs().toDate();
    lead.assign = user._id;
    lead.assignedAt = dayjs().toDate();
    lead.claimedAt = dayjs().toDate();
    lead.assignedUsers.push({
      userId: user._id,
      additional: message,
    });

    let claimCount = lead.claimCount || "-";
    claimCount++;

    lead.claimCount = claimCount;
    lead.isPooled = false;

    const result = await lead.save();
    await user.save();

    res.status(200).json({ data: lead, message: "Lead Claimed successfully" });
  } catch (err) {
    console.error("get Lead Pool: ", err);
    res.status(500).json("Internal server error");
  }
};

const sendToLeadPool = async (req, res) => {
  const { _ids = [] } = req.body;
  try {
    const objectIds = _ids.map((id) => new mongoose.Types.ObjectId(id));
    const results = await Lead.updateMany(
      { _id: { $in: objectIds } },
      { $set: { isPooled: true } }
    );
    res
      .status(200)
      .json({ message: `${results.modifiedCount} Leads sent to the pool.` });
  } catch (err) {
    res.status(400).json({ message: `Unable to send to lead pool` });
  }
};

const pushNotification = async (req, res) => {
  try {
    const expo = new Expo();
    const { leadId, message } = req.body;

    // Find the lead
    const checkLead = await Lead.findById(leadId);
    if (!checkLead) {
      return res
        .status(404)
        .json({ success: false, message: "Lead not found", data: null });
    }

    // Find the user assigned to the lead
    const assignedUser = await User.findById(checkLead.assign);
    if (!assignedUser || !assignedUser.deviceId) {
      return res.status(404).json({
        success: false,
        message: "Device ID not found for assigned user",
        data: null,
      });
    }

    // Validate Expo push token
    if (!Expo.isExpoPushToken(assignedUser.deviceId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid Expo push token",
        data: null,
      });
    }

    const notificationMessage = [
      {
        to: assignedUser.deviceId,
        title: "📢 Notify Team Member",
        body: message,
        data: { id: leadId, module: modules.lead },
      },
    ];

    // Send push notification
    const chunks = expo.chunkPushNotifications(notificationMessage);
    for (const chunk of chunks) {
      await expo.sendPushNotificationsAsync(chunk);
    }

    return res.status(200).json({
      success: true,
      message: "Notification sent successfully",
      data: null,
    });
  } catch (error) {
    console.error("Error in pushNotification:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};

module.exports = {
  getStatusHistory,
  leadPoolList,
  claimLead,
  sendToLeadPool,
  pushNotification,
};
