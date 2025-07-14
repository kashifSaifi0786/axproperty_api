const router = require("express").Router();
const {
  verifyToken,
  isSupAndSubAdmin,
  permissionAccess,
} = require("../../middleware/access");
const Leave = require("../../model/hrms/leaves");
const Att = require("../../model/hrms/attendance");
const Team = require("../../model/team");
const User = require("../../model/user");
const mongoose = require("mongoose");
// const dayjs = require("dayjs");
const { dayjs } = require("../../utils/commonMethod");
const upload = require("../../middleware/upload");
const uploadImage = require("../../utils/uploadImage");
const { supSubAdminArr } = require("../../utils/common");
const { getTeamUsers } = require("../../controllers/common");
const mailService = require("../../mailService");
const { leaveTypes } = require("../../utils/menuItems");
const { attupdateByLeaveApprove } = require("../../controllers/attendance");
const userPermission = require("../../model/userPermission");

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

// router.post(
//   "/",
//   [upload.fields([{ name: "attachments", maxCount: 5 }]), verifyToken],
//   async (req, res) => {
//     try {
//       const { data } = req.body;
//       const parsedData = JSON.parse(data || "{}");
//       const {
//         startDate,
//         endDate,
//         reason,
//         remarks,
//         payType = "paid",
//       } = parsedData;
//       // const { startDate, endDate, reason, remarks } = req.body;
//       const { attachments } = req.files || {};

//       if (!startDate || !endDate)
//         return res.status(403).json("Fields are required.");

//       const date1 = dayjs(startDate).startOf("day");
//       const date2 = dayjs(endDate).endOf("day");

//       if (date1 > date2)
//         return res.status(403).json("Start date is greater than End date");

//       const user = await User.findById(req.user?._id);
//       if (!user) return res.status(404).json("User not found");

//       let days = date2.diff(date1, "day") + 1;
//       let availableLeaves = user.totalLeaves - user.usedLeaves;

//       //check for enough leaves
//       if (payType === "paid" && days > availableLeaves) {
//         return res.status(403).json("Don't have Enough Leaves");
//       }

//       const leave = await Leave({
//         user: req.user._id,
//         name: user.name,
//         lastName: user.lastName,
//         email: user.email,
//         role: user.role,
//         mobile: user.mobile,
//         startDate: date1,
//         endDate: date2.endOf("day"),
//         days,
//         reason,
//         remarks,
//         payType,
//       });

//       if (attachments && attachments.length > 0) {
//         const uploadPromises = attachments.map(async (item) => {
//           const res = await uploadImage(item, {
//             folder: "Leave_Docs",
//           });
//           return res;
//         });
//         let resolve = await Promise.all(uploadPromises);
//         leave.attachments = resolve;
//       }

//       let message = `New Leave Application of ${user.name} for ${days} days`;

//       //Users to be inform
//       const team = await Team.findOne({
//         $or: [
//           { srManager: leave.user },
//           { manager: leave.user },
//           { assistantManager: leave.user },
//           { teamLead: leave.user },
//           {
//             agents: {
//               $in: [leave.user],
//             },
//           },
//         ],
//       })
//         .select("srManager manager")
//         .populate("srManager", "email name")
//         .populate("manager", "email name");

//       let existUser = team?.manager ?? team?.srManager;

//       let id = existUser?._id;
//       let email = existUser?.email;

//       await User.updateMany(
//         {
//           $or: [{ role: "sub_admin" }, { _id: id }],
//         },
//         {
//           $push: {
//             hrmsNotifications: {
//               title: "Leave Request",
//               message,
//               dataId: leave._id,
//               type: "leave",
//             },
//           },
//         }
//       );

//       await leave.save();

//       const mailOptions = {
//         from: process.env.SMTP_EMAIL, // Sender's email address
//         to: email, // Recipient's email address
//         // cc: `${emails.join(", ")}`,
//         subject: "New Leave Request",
//         text: message,
//       };
//       mailService(mailOptions);

//       res
//         .status(200)
//         .json({ data: leave, message: "Application submitted successfully" });
//     } catch (err) {
//       console.log(err);
//       res.status(500).json("Internal server error");
//     }
//   }
// );

router.post(
  "/",
  [upload.fields([{ name: "attachments", maxCount: 5 }]), verifyToken],
  async (req, res) => {
    try {
      const { data } = req.body;
      const parsedData = JSON.parse(data || "{}");
      const {
        startDate,
        endDate,
        reason,
        remarks,
        payType = "paid",
        leaveType = leaveTypes.fullDay, // Changed to fullDay
      } = parsedData;
      const { attachments } = req.files || {};

      if (!startDate || !endDate)
        return res.status(403).json("Fields are required.");

      const date1 = dayjs(startDate).startOf("day");
      const date2 = dayjs(endDate).endOf("day");

      if (date1 > date2)
        return res.status(403).json("Start date is greater than End date");

      const user = await User.findById(req.user?._id);
      if (!user) return res.status(404).json("User not found");

      let days = date2.diff(date1, "day") + 1;

      // Half day leave cannot be more than one day
      if (leaveType === leaveTypes.halfDay && days > 1) {
        return res
          .status(401)
          .json(
            "To Apply Half Day Leave, Start Date and End Date must be the same"
          );
      }

      // Adjust the number of days for half-day leave
      if (leaveType === leaveTypes.halfDay) {
        days = 0.5; // Assign half a day for half-day leaves
      }

      const {
        totalLeaves = 0,
        usedLeaves = 0,
        advanceLeaves = 0,
        usedAdvanceLeaves = 0,
      } = user;

      let availableLeaves =
        totalLeaves - usedLeaves + (advanceLeaves - usedAdvanceLeaves);

      // Check for enough leaves
      if (payType === "paid" && days > availableLeaves) {
        return res.status(403).json("Don't have Enough Leaves");
      }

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
        payType,
        leaveType, // Save the leaveType in the Leave record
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

      let message = `New Leave Application of ${user.name} for ${days} day(s)`;

      // Users to be informed
      const team = await Team.findOne({
        $or: [
          { srManager: leave.user },
          { manager: leave.user },
          { assistantManager: leave.user },
          { teamLead: leave.user },
          {
            agents: {
              $in: [leave.user],
            },
          },
        ],
      })
        .select("srManager manager")
        .populate("srManager", "email name")
        .populate("manager", "email name");

      let existUser = team?.manager ?? team?.srManager;

      let id = existUser?._id;
      let email = existUser?.email;

      await User.updateMany(
        {
          $or: [{ role: "sub_admin" }, { _id: id }],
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

      await leave.save();

      const mailOptions = {
        from: process.env.SMTP_EMAIL, // Sender's email address
        to: email, // Recipient's email address
        subject: "New Leave Request",
        text: message,
      };
      mailService(mailOptions);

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

router.post(
  "/leaveApproveById/:id",
  [verifyToken, permissionAccess("Leaves", "leaveApproval")],
  async (req, res) => {
    let approved = "approved";
    try {
      const { remarks } = req.body;
      const leave = await Leave.findById(req.params.id);
      if (!leave) return res.status(403).json("Leave not found");
      if (leave.status === approved)
        return res.status(403).json("Leave already approved");

      const user = await User.findById(leave.user);
      if (!user) return res.status(404).json("User not found");

      // Step 1: Deduct from usedLeaves (connected to totalLeaves)
      const { totalLeaves = 0, usedLeaves = 0 } = user;
      const availableLeaves = totalLeaves - usedLeaves;

      let remainingLeaves = leave.days;

      const status = req?.user?.role === "manager" ? "forwarded" : approved;

      if (leave.payType === "paid" && status === approved) {
        if (availableLeaves >= remainingLeaves) {
          user.usedLeaves += remainingLeaves;
          remainingLeaves = 0;
        } else {
          remainingLeaves -= availableLeaves;
          user.usedLeaves += availableLeaves; // Use all available leaves from total
        }

        // Step 2: Deduct remaining leaves from usedAdvanceLeaves (connected to advanceLeaves)
        const { advanceLeaves = 0, usedAdvanceLeaves = 0 } = user;

        const availableAdvanceLeaves = advanceLeaves - usedAdvanceLeaves;

        if (remainingLeaves > 0 && availableAdvanceLeaves >= remainingLeaves) {
          user.usedAdvanceLeaves += remainingLeaves;
          remainingLeaves = 0;
        } else if (
          remainingLeaves > 0 &&
          availableAdvanceLeaves < remainingLeaves
        ) {
          return res.status(400).json("Not enough leaves available");
        }
      }

      leave.status = status;
      // leave.approveType = approveType;
      leave.respondentDetails?.push({
        user: req.user._id,
        name: req.user.name,
        role: req.user.role,
        remarks,
      });

      let mailOptions = {};

      if (status === "forwarded") {
        const team = await Team.findOne({
          $or: [
            { srManager: leave.user },
            { manager: leave.user },
            { assistantManager: leave.user },
            { teamLead: leave.user },
            {
              agents: {
                $in: [leave.user],
              },
            },
          ],
        })
          .select("srManager")
          .populate("srManager", "email name");

        if (team?.srManager?.email) {
          mailOptions = {
            from: process.env.SMTP_EMAIL, // Sender's email address
            to: team?.srManager?.email, // Recipient's email address
            subject: "Leave Request Forward",
            text: `New leave of ${user.name} for ${leave.days} days has been forwarded.`,
          };
        }
      } else {
        let message = `Your leave request for ${leave.days} has been approved`;

        user.hrmsNotifications?.push({
          title: "Leave Request",
          message,
          dataId: leave._id,
          type: "leave",
        });

        mailOptions = {
          from: process.env.SMTP_EMAIL, // Sender's email address
          to: user.email, // Recipient's email address
          subject: "Leave Request Approved",
          text: message,
        };
      }
      mailService(mailOptions);

      await leave.save();
      await user.save();
      await attupdateByLeaveApprove({
        userId: user._id,
        startDate: leave.startDate,
        endDate: leave.endDate,
        status: leave.leaveType,
      });

      res
        .status(200)
        .json({ data: leave, message: `Leave successfully ${status}` });
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  }
);

router.post(
  "/leaveRejectById/:id",
  [verifyToken, permissionAccess("Leaves", "leaveApproval")],
  async (req, res) => {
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
  }
);

router.post(
  "/leaveCancelById/:id",
  [verifyToken, permissionAccess("Leaves", "leaveApproval")],
  async (req, res) => {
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
      if (!leave) return res.status(404).json("Leave not found");

      const user = await User.findById(leave.user);

      let message = `Your leave for ${leave.days} days is Cancelled.`;

      leave.status = "cancel";
      leave.respondentDetails?.push({
        user: req.user._id,
        name: req.user.name,
        role: req.user.role,
      });

      if (leave.payType === "paid") {
        // let approveType = "advanceLeaves";

        let remainingLeaves = leave.days;

        // Step 1: Reverse from usedAdvanceLeaves first (if advance leaves were used)
        if (user.usedAdvanceLeaves >= remainingLeaves) {
          user.usedAdvanceLeaves -= remainingLeaves;
          remainingLeaves = 0;
        } else {
          remainingLeaves -= user.usedAdvanceLeaves;
          user.usedAdvanceLeaves = 0; // Reset used advance leaves
        }

        // Step 2: Reverse from usedLeaves (if any leave was deducted from total)
        if (remainingLeaves > 0 && user.usedLeaves >= remainingLeaves) {
          user.usedLeaves -= remainingLeaves;
        } else if (remainingLeaves > 0 && user.usedLeaves < remainingLeaves) {
          return res.status(400).json("Error: Inconsistent leave counts");
        }
      }

      user.hrmsNotifications.push({
        title: "Leave Request",
        message,
        dataId: leave._id,
        type: "leave",
      });

      await leave.save();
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
  }
);

router.get("/dashboardData", verifyToken, async (req, res) => {
  let match = [];

  try {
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
          cancel: {
            $sum: { $cond: [{ $eq: ["$status", "cancel"] }, 1, 0] },
          },
          forwarded: {
            $sum: { $cond: [{ $eq: ["$status", "forwarded"] }, 1, 0] },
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
