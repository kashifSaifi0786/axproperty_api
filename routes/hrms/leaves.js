const router = require("express").Router();
const { verifyToken, isSupAndSubAdmin } = require("../../middleware/access");
const Leave = require("../../model/hrms/leaves");
const Team = require("../../model/team");
const mongoose = require("mongoose");
const dayjs = require("dayjs");

router.get("/", verifyToken, async (req, res) => {
  const search = req?.query?.search;
  // const sort = req.query.sort || '';  //new
  const page = req?.query?.page || 1;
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
      console.log("idsWithManagers", idsWithManagers);
      console.log("idsWithOutManagers", idsWithOutManagers);

      query.$and = [];
      //   delete query.$or;

      query.$and.push({
        $or: [
          {
            user: {
              $in: idsWithManagers,
            },
            // status: { $in: ["forwarded", "approved"] },
          },
          {
            user: {
              $in: idsWithOutManagers,
            },
          },
        ],
      });
    } else if (req.user.role === "manager") {
      const teams = await Team.find({ manager: req.user._id });
      const ids = [];
      teams.forEach((team) => {
        ids.push(team.assistantManager);
        ids.push(team.teamLead);
        team.agents.forEach((ag) => ids.push(ag));
      });

      query.$and = [];
      query.$and.push({
        _id: { $in: ids },
      });
      //   query._id = { $in: ids };
    } else if (req.user.role === "assistant_manager") {
      const teams = await Team.find({ assistantManager: req.user._id });
      const ids = [];
      teams.forEach((team) => {
        ids.push(team.teamLead);
        team.agents.forEach((ag) => ids.push(ag));
      });

      query.$and = [];
      query.$and.push({
        _id: { $in: ids },
      });
      //   query._id = { $in: ids };
    } else if (req.user.role === "team_lead") {
      const teams = await Team.find({ teamLead: req.user._id });
      const ids = [];
      teams.forEach((team) => {
        team.agents.forEach((ag) => ids.push(ag));
      });

      query.$and = [];
      query.$and.push({
        _id: { $in: ids },
      });
      //   query._id = { $in: ids };
    } else {
      query.$and = [];
      query.$and.push({
        _id: req.user._id,
      });
      //   query._id = req.user._id;
    }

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
          currentPage: page,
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
router.post("/", verifyToken, async (req, res) => {
  try {
    const {
      user,
      startDate,
      endDate,
      reason,
      email,
      attachments,
      remarks,
      name,
      lastName,
      role,
    } = req.body;

    const startDateDate = new Date(startDate).toISOString().split("T")[0];
    const endDateDate = new Date(endDate).toISOString().split("T")[0];

    const date1 = dayjs(startDateDate);
    const date2 = dayjs(endDateDate);

    if (date1 > date2)
      return res.status(403).json("Start date is greater than End date");

    const leave = await Leave({
      user: req.user._id,
      name,
      lastName,
      email,
      role,
      startDate,
      endDate,
      days: date2.diff(date1, "day") + 1,
      reason,
      remarks,
    });

    await leave.save();

    res
      .status(200)
      .json({ data: leave, message: "Application submitted successfully" });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getDetailsById/:id", verifyToken, async (req, res) => {
  try {
    const leave = await Leave.findById(req.params.id).populate("user", 'name email role mobile')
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
    const status = req?.user?.role === "manager" ? "forwarded" : "approved";

    leave.status = status;
    leave.respondentDetails?.push({
      user: req.user._id,
      name: req.user.name,
      role: req.user.role,
      remarks,
    });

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
    const status = "rejected";

    leave.status = status;
    leave.respondentDetails?.push({
      user: req.user._id,
      name: req.user.name,
      role: req.user.role,
      remarks,
    });

    await leave.save();

    res
      .status(200)
      .json({ data: leave, message: `Leave successfully ${status}` });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
