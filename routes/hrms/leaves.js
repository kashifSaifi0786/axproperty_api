const router = require("express").Router();
const { verifyToken, isSupAndSubAdmin } = require("../../middleware/access");
const Leave = require("../../model/hrms/leaves");
const Att = require("../../model/hrms/attendance");
const Team = require("../../model/team");
const User = require("../../model/user");
const mongoose = require("mongoose");
const dayjs = require("dayjs");
const upload = require("../../middleware/upload");
const uploadImage = require("../../utils/uploadImage");
const { supSubAdminArr } = require("../../utils/common");
const { getTeamUsers } = require("../../controllers/common");
const mailService = require("../../mailService");

router.get("/", verifyToken, async (req, res) => {
  const search = req?.query?.search;
  // const sort = req.query.sort || '';  //new
  const page = req?.query?.page || 1;
  const today = req?.query?.today || false;
  const per_page = 10;
  let query = {};

  try {
    //updating query according to role
    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
    } else if (req.user.role === "sr_manager") {
      const teams = await Team.find({ srManager: req.user._id });

      //   const idsWithManagers = [];
      //   const idsWithOutManagers = [];
      //   teams.forEach((team) => {
      //     if (team.manager) {
      //       idsWithManagers.push(team.manager);
      //       idsWithManagers.push(team.assistantManager);
      //       idsWithManagers.push(team.teamLead);
      //       team.agents.forEach((ag) => idsWithManagers.push(ag));
      //     } else {
      //       idsWithOutManagers.push(team.assistantManager);
      //       idsWithOutManagers.push(team.teamLead);
      //       team.agents.forEach((ag) => idsWithOutManagers.push(ag));
      //     }
      //   });
      let teamQuery = [
        {
          $project: {
            allIds: {
              $setUnion: [
                ["$manager"],
                ["$assistantManager"],
                ["$teamLead"],
                "$agents",
              ],
            },
          },
        },
        { $unwind: "$allIds" },
        { $group: { _id: null, idArray: { $addToSet: "$allIds" } } },
        { $project: { _id: 0, idArray: 1 } },
      ];

      const filterWithManager = await Team.aggregate([
        {
          $match: {
            srManager: new mongoose.Types.ObjectId(req.user._id),
            manager: { $exists: true },
          },
        },
        ...teamQuery,
      ]);

      const filterWithOutManagers = await Team.aggregate([
        {
          $match: {
            srManager: new mongoose.Types.ObjectId(req.user._id),
            manager: { $exists: false },
          },
        },
        ...teamQuery,
      ]);

      const idsWithManagers =
        filterWithManager.length > 0 ? filterWithManager[0].idArray : [];
      const idsWithOutManagers =
        filterWithOutManagers.length > 0
          ? filterWithOutManagers[0].idArray
          : [];

      query.$and = [];
      //   delete query.$or;

      query.$and.push({
        $or: [
          {
            user: {
              $in: idsWithManagers,
            },
            status: { $in: ["forwarded", "approved"] },
          },
          {
            user: {
              $in: idsWithOutManagers,
            },
          },
        ],
      });
    } else {
      const ids = await getTeamUsers(req.user);
      query.$and = [];
      query.$and.push({
        user: { $in: ids },
      });
    }
    // } else if (req.user.role === "manager") {
    //   const teams = await Team.find({ manager: req.user._id });
    //   const ids = [];
    //   teams.forEach((team) => {
    //     ids.push(team.assistantManager);
    //     ids.push(team.teamLead);
    //     team.agents.forEach((ag) => ids.push(ag));
    //   });

    //   query.$and = [];
    //   query.$and.push({
    //     user: { $in: ids },
    //   });
    //   //   query._id = { $in: ids };
    // } else if (req.user.role === "assistant_manager") {
    //   const teams = await Team.find({ assistantManager: req.user._id });
    //   const ids = [];
    //   teams.forEach((team) => {
    //     ids.push(team.teamLead);
    //     team.agents.forEach((ag) => ids.push(ag));
    //   });

    //   query.$and = [];
    //   query.$and.push({
    //     user: { $in: ids },
    //   });
    //   //   query._id = { $in: ids };
    // } else if (req.user.role === "team_lead") {
    //   const teams = await Team.find({ teamLead: req.user._id });
    //   const ids = [];
    //   teams.forEach((team) => {
    //     team.agents.forEach((ag) => ids.push(ag));
    //   });

    //   query.$and = [];
    //   query.$and.push({
    //     user: { $in: ids },
    //   });
    //   //   query._id = { $in: ids };
    // } else {
    //   query.$and = [];
    //   query.$and.push({
    //     user: req.user._id,
    //   });
    //   //   query._id = req.user._id;
    // }

    if (search) {
      let regex = { $regex: search, $options: "i" };
      query.$and = query.$and ?? [];
      query.$and.push({
        $or: [
          { name: regex },
          { lastName: regex },
          { role: regex },
          { status: regex },
        ],
      });
    }
    if (today) {
      query.startDate = {
        $lte: new Date(),
      };
      query.endDate = {
        $gte: new Date(),
      };
    }

    //logic for pagination
    const skip = (page - 1) * per_page;
    const count = await Leave.countDocuments(query); //count total items
    const pageCount = Math.ceil(count / per_page);
    const isNextPage = page != pageCount;
    const isPrevPage = page != 1;

    const leaves = await Leave.find(query)
      .sort({ updatedAt: -1 })
      .limit(page === "all" ? null : per_page)
      .skip(page === "all" ? null : skip);

    res.status(200).json({
      data: leaves,
      ...(page !== "all" && {
        pagination: {
          isNextPage,
          isPrevPage,
          currentPage: parseInt(page),
          totalPage: pageCount,
          per_page,
          totalItem: count,
        },
      }),
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

// router.get("/", verifyToken, async (req, res) => {
//   const search = req?.query?.search;
//   // const sort = req.query.sort || '';  //new
//   const page = req?.query?.page || 1;
//   const per_page = 10;
//   let query = {};

//   try {
//     let teamQuery = [
//       {
//         $project: {
//           allIds: {
//             $setUnion: [
//               ["$manager"],
//               ["$assistantManager"],
//               ["$teamLead"],
//               "$agents",
//             ],
//           },
//         },
//       },
//       { $unwind: "$allIds" },
//       { $group: { _id: null, idArray: { $addToSet: "$allIds" } } },
//       { $project: { _id: 0, idArray: 1 } },
//     ];

//     const filterWithManager = await Team.aggregate([
//       {
//         $match: {
//           srManager: new mongoose.Types.ObjectId(req.user._id),
//           teamLead: { $exists: true },
//         },
//       },
//       ...teamQuery,
//     ]);

//     const filterWithOutManagers = await Team.aggregate([
//       {
//         $match: {
//           srManager: new mongoose.Types.ObjectId(req.user._id),
//           teamLead: { $exists: false },
//         },
//       },
//       ...teamQuery,
//     ]);

//     const idsWithManagers = filterWithManager.length > 0 ? filterWithManager[0].idArray : [];
//     const idsWithOutManagers = filterWithOutManagers.length > 0 ? filterWithOutManagers[0].idArray : [];
//     console.log("idsWithManagers", idsWithManagers);
//     console.log("idsWithOutManagers", idsWithOutManagers);
//   } catch (err) {
//     console.log(err);
//     res.status(500).json("Internal server error");
//   }
// });
router.post(
  "/",
  [upload.fields([{ name: "attachments", maxCount: 5 }]), verifyToken],
  async (req, res) => {
    try {
      const { data } = req.body;
      const parsedData = JSON.parse(data || "{}");
      const { startDate, endDate, reason, remarks } = parsedData;
      // const { startDate, endDate, reason, remarks } = req.body;
      const { attachments } = req.files || {};

      if (!startDate || !endDate)
        return res.status(403).json("Fields are required.");

      const startDateDate = new Date(startDate).toISOString().split("T")[0];
      const endDateDate = new Date(endDate).toISOString().split("T")[0];

      const date1 = dayjs(startDateDate);
      const date2 = dayjs(endDateDate);

      if (date1 > date2)
        return res.status(403).json("Start date is greater than End date");

      const user = await User.findById(req.user?._id);
      if (!user) return res.status(404).json("User not found");

      console.log("date1", date1);
      console.log("date2", date2);

      let days = date2.diff(date1, "day") + 1;

      const leave = await Leave({
        user: req.user._id,
        name: user.name,
        lastName: user.lastName,
        email: user.email,
        role: user.role,
        mobile: user.mobile,
        startDate: date1,
        endDate: date2.endOf("day"),
        days,
        reason,
        remarks,
      });

      if (attachments && attachments.length > 0) {
        const uploadPromises = attachments.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "Leave_Docs",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        leave.attachments = resolve;
      }

      let message = `New Leave Application of ${user.name} for ${days} days`;

      await User.updateMany(
        {
          role: {
            $in: ["sup_admin", "sub_admin"],
          },
        },
        {
          $push: {
            hrmsNotifications: {
              title: "Leave Request",
              message,
              dataId: leave._id,
              type: "leave",
            },
          },
        }
      );

      // await leave.save();

      // const mailOptions = {
      //   from: process.env.SMTP_EMAIL, // Sender's email address
      //   to: savedUser.email, // Recipient's email address
      //   // cc: `${emails.join(", ")}`,
      //   subject: "Leave Request",
      //   text: message,
      // };
      // mailService(mailOptions);

      res
        .status(200)
        .json({ data: leave, message: "Application submitted successfully" });
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  }
);

router.get("/getDetailsById/:id", verifyToken, async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id).populate(
      "user",
      "name email role mobile"
    );
    if (!leave) return res.status(404).json("Leave not found");

    res.status(200).json(leave);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/leaveApproveById/:id", verifyToken, async (req, res) => {
  try {
    if (
      req.user.role === "assistant_manager" ||
      req.user.role === "team_lead" ||
      req.user.role === "agent"
    )
      return res.status(403).json("You are unauthorized");

    const { remarks } = req.body;
    const leave = await Leave.findById(req.params.id);
    if (!leave) return res.status(403).json("Leave not found");
    if (leave.status === "approved")
      return res.status(403).json("Leave already approved");
    const status = req?.user?.role === "manager" ? "forwarded" : "approved";

    leave.status = status;
    leave.respondentDetails?.push({
      user: req.user._id,
      name: req.user.name,
      role: req.user.role,
      remarks,
    });

    let message = "Your leave has been Approved.";

    const savedUser = await User.findByIdAndUpdate(
      leave.user,
      {
        $inc: { usedLeaves: 1 },
        $push: {
          hrmsNotifications: {
            title: "Leave Request",
            message,
            dataId: leave._id,
            type: "leave",
          },
        },
      },
      { new: true }
    );

    if (!savedUser) return res.status(404).json("User not found");

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: savedUser.email, // Recipient's email address
      // cc: `${emails.join(", ")}`,
      subject: "Leave Request",
      text: message,
    };
    mailService(mailOptions);

    await leave.save();

    res
      .status(200)
      .json({ data: leave, message: `Leave successfully ${status}` });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/leaveRejectById/:id", verifyToken, async (req, res) => {
  try {
    const { remarks } = req.body;
    const leave = await Leave.findById(req.params.id);
    if (!leave) return res.status(403).json("Leave not found");
    if (leave.status === "rejected")
      return res.status(403).json("Leave already rejected");
    const status = "rejected";

    leave.status = status;
    leave.respondentDetails?.push({
      user: req.user._id,
      name: req.user.name,
      role: req.user.role,
      remarks,
    });

    let message = "Your leave has been Rejected.";

    const savedUser = await User.findByIdAndUpdate(
      leave.user,
      {
        $push: {
          hrmsNotifications: {
            title: "Leave Request",
            message,
            dataId: leave._id,
            type: "leave",
          },
        },
      },
      { new: true }
    );

    await leave.save();

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: savedUser.email, // Recipient's email address
      // cc: `${emails.join(", ")}`,
      subject: "Leave Request",
      text: message,
    };
    mailService(mailOptions);

    res
      .status(200)
      .json({ data: leave, message: `Leave successfully ${status}` });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/leaveCancelById/:id", isSupAndSubAdmin, async (req, res) => {
  try {
    const leave = await Leave.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: "cancel",
        },
      },
      {
        new: true,
      }
    );
    const user = await User.findById(leave.user);

    let message = `Your leave for ${leave.days} days is Cancelled.`;

    user.usedLeaves = user.usedLeaves - 1;
    user.hrmsNotifications.push({
      title: "Leave Request",
      message,
      dataId: leave._id,
      type: "leave",
    });

    await user.save();

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: user.email, // Recipient's email address
      // cc: `${emails.join(", ")}`,
      subject: "Leave Request",
      text: message,
    };
    mailService(mailOptions);

    res
      .status(200)
      .json({ data: leave, message: `Leave Cancelled successfully` });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/dashboardData", verifyToken, async (req, res) => {
  let match = [];

  try {
    // if (req.user?.role === "sup_admin" || req.user?.role === "sub_admin") {
    // } else if (req.user?.role === "sr_manager") {
    //   let ids = [];
    //   const teams = await Team.find({ srManager: req.user._id });
    //   teams.forEach((tm) => {
    //     ids.push(tm.manager);
    //     ids.push(tm.assistantManager);
    //     ids.push(tm.teamLead);
    //     tm.agents?.forEach((ag) => ids.push(ag));
    //   });

    //   match.push({
    //     $match: {
    //       user: { $in: ids },
    //     },
    //   });
    // } else if (req.user?.role === "manager") {
    //   let ids = [];
    //   const teams = await Team.find({ manager: req.user._id });
    //   teams.forEach((tm) => {
    //     ids.push(tm.assistantManager);
    //     ids.push(tm.teamLead);
    //     tm.agents?.forEach((ag) => ids.push(ag));
    //   });

    //   match.push({
    //     $match: {
    //       user: { $in: ids },
    //     },
    //   });
    // } else if (req.user?.role === "assistant_manager") {
    //   let ids = [];
    //   const teams = await Team.find({ assistantManager: req.user._id });
    //   teams.forEach((tm) => {
    //     ids.push(tm.teamLead);
    //     tm.agents?.forEach((ag) => ids.push(ag));
    //   });

    //   match.push({
    //     $match: {
    //       user: { $in: ids },
    //     },
    //   });
    // } else if (req.user?.role === "team_lead") {
    //   let ids = [];
    //   const teams = await Team.find({ teamLead: req.user._id });
    //   teams.forEach((tm) => {
    //     tm.agents?.forEach((ag) => ids.push(ag));
    //   });

    //   match.push({
    //     $match: {
    //       user: { $in: ids },
    //     },
    //   });
    // } else {
    //   match.push({
    //     $match: { user: new mongoose.Types.ObjectId(req.user._id) },
    //   });
    // }
    if (!supSubAdminArr.includes(req.user.role)) {
      const ids = await getTeamUsers(req.user);
      match.push({
        $match: {
          user: { $in: ids },
        },
      });
    }

    const data = await Leave.aggregate([
      ...match,
      {
        $group: {
          _id: null,
          totalLeaves: { $sum: 1 },
          approved: {
            $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] },
          },
          rejected: {
            $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] },
          },
          pending: {
            $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] },
          },
          // employeesOnLeave: {
          //   $sum: {
          //     $cond: [
          //       {
          //         $and: [
          //           { $gte: [new Date(), "$startDate"] },
          //           { $lte: [new Date(), "$endDate"] },
          //           { $eq: ["$status", "approved"] },
          //         ],
          //       },
          //       1,
          //       0,
          //     ],
          //   },
          // },
        },
      },
      {
        $project: {
          _id: 0,
        },
      },
    ]);

    const today = dayjs().startOf("day"); // Get the start of today
    const endOf = today.add(1, "day");

    const attData = await Att.aggregate([
      ...match,
      {
        $match: {
          createdAt: { $gte: today.toDate(), $lt: endOf.toDate() },
        },
      },
      {
        $group: {
          _id: null,
          total: {
            $sum: 1,
          },
          present: {
            $sum: { $cond: [{ $eq: ["$status", "present"] }, 1, 0] },
          },
          absent: {
            $sum: { $cond: [{ $eq: ["$status", "absent"] }, 1, 0] },
          },
          leave: {
            $sum: { $cond: [{ $eq: ["$status", "leave"] }, 1, 0] },
          },
        },
      },
    ]);

    const leaveObj = data[0] || {};
    const attObj = attData[0] || {};

    res.status(200).json({
      data: {
        ...leaveObj,
        absent: attObj.absent,
        present: attObj.present,
        leave: attObj.leave,
        total: attObj.total,
      },
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
