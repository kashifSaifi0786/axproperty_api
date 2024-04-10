const router = require("express").Router();
const { verifyToken, isSupAndSubAdmin } = require("../../middleware/access");
// const Leave = require("../../model/hrms/leaves");
const Att = require("../../model/hrms/attendance");
const Team = require("../../model/team");
const User = require("../../model/user");
const Meeting = require("../../model/meeting");
const Developer = require("../../model/developers");
const mongoose = require("mongoose");
const dayjs = require("dayjs");
const { calculateDistance, ToIsoTime } = require("../../utils/commonMethod");
// const dayjs = require("dayjs");
// const upload = require("../../middleware/upload");
// const uploadImage = require("../../utils/uploadImage");
const axios = require("axios");
const { updateAttData } = require("../../controllers/attendance");

router.get("/", verifyToken, async (req, res) => {
  const search = req?.query?.search;
  // const sort = req.query.sort || '';  //new
  const page = req?.query?.page || 1;
  const today = req?.query?.today || false;
  const per_page = 10;
  let query = {};

  //   //     const startDate = dayjs(new Date()).startOf("day").toDate();

  //   //   await Att.deleteMany({
  //   //     createdAt: {
  //   //         $gte: startDate
  //   //     }
  //   //   })

  //   try {
  //     const users = await User.find().select("-notifications -password");

  //     const startDate = dayjs(new Date()).startOf("day").toDate();
  //     const startDateDate = new Date(new Date()).toISOString().split("T")[0];

  //     users.map(async (us) => {
  //       if (true) {
  //         const { data: result } = await axios.get(
  //           `http://135.181.234.24:8086/iclock/api/transctions/?page_size=100&emp_code=4&start_time=2024-04-03&end_time=2024-04-04`,
  //           {
  //             headers: {
  //               Authorization:
  //                 "JWT YWRtaW5faXFjT1BOT2c3N25RRjhJRzZBeUowV0hzaHh1MHNmNktTR3NHdHU5QkRsa3JKK0ZhWTdMVy9pLzdlNjFFV201OVNOVkRJdldtWXlPdHU5eXBMTlhRaDdHT0tvTGloVyt0N0Jac1Nhc1VrZi9QUmRSUmN2bWRNQXJPNC9JSXFkbmdfMjAyNC0wNC0wNQ==",
  //             },
  //           }
  //         );
  //         console.log("result:", result);
  //         let dataLength = result?.data?.length;
  //         if (dataLength > 0) {
  //           const att = await Att.findOne({
  //             user: us._id,
  //             createdAt: {
  //               $gte: startDate,
  //             },
  //           });

  //           if (!att) {
  //             let firstPunch = result.data[0];
  //             let IsoTime = ToIsoTime(firstPunch.punch_time);
  //             const newAtt = new Att({
  //               punchedInType: "office",
  //               punchedIn: IsoTime.toISOString(),
  //               status: "present",
  //               user: us._id,
  //             });

  //             console.log("puchIn:", newAtt);

  //             await newAtt.save();
  //           } else {
  //             let lastPunch = result.data[dataLength - 1];
  //             console.log("last", att);
  //             if (
  //               !att.punchedOut ||
  //               !["leave", "remote"].includes(att.punchedOutType)
  //             ) {
  //               let IsoTime = ToIsoTime(lastPunch.punch_time);
  //               console.log("iso", IsoTime.format("YYYY-MM-DD HH:MM:A"));
  //               // if (!att.punchedOut || att.punchedOut < punchOutTime) {
  //               //   if (!att.punchedOut || IsoTime.isAfter(att.punchedOut)) {
  //               att.punchedOut = IsoTime.toISOString();
  //               att.punchedOutType = "office";
  //               att.user = us._id;

  //               console.log("puchout:", att);
  //               await att.save();
  //               //   }
  //             }
  //           }
  //         }
  //       }
  //     });
  //   } catch (err) {
  //     console.log(err);
  //   }

  await updateAttData();

  try {
    //updating query according to role
    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
    } else if (req.user.role === "sr_manager") {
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
          },
        },
        ...teamQuery,
      ]);

      const ids =
        filterWithManager.length > 0 ? filterWithManager[0].idArray : [];

      query.$and = [];

      query.$and.push({
        $or: [
          {
            user: {
              $in: ids,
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
        user: { $in: ids },
      });
    } else if (req.user.role === "assistant_manager") {
      const teams = await Team.find({ assistantManager: req.user._id });
      const ids = [];
      teams.forEach((team) => {
        ids.push(team.teamLead);
        team.agents.forEach((ag) => ids.push(ag));
      });

      query.$and = [];
      query.$and.push({
        user: { $in: ids },
      });
    } else if (req.user.role === "team_lead") {
      const teams = await Team.find({ teamLead: req.user._id });
      const ids = [];
      teams.forEach((team) => {
        team.agents.forEach((ag) => ids.push(ag));
      });

      query.$and = [];
      query.$and.push({
        user: { $in: ids },
      });
    } else {
      query.$and = [];
      query.$and.push({
        user: req.user._id,
      });
    }

    //will do after
    // if (search) {
    //   let regex = { $regex: search, $options: "i" };
    //   query.$and = query.$and ?? [];
    //   query.$and.push({
    //     $or: [
    //       { name: regex },
    //       { lastName: regex },
    //       { role: regex },
    //       { status: regex },
    //     ],
    //   });
    // }

    //logic for pagination
    const skip = (page - 1) * per_page;
    const count = await Att.countDocuments(query); //count total items
    const pageCount = Math.ceil(count / per_page);
    const isNextPage = page != pageCount;
    const isPrevPage = page != 1;

    const leaves = await Att.find(query)
      .sort({ createdAt: -1 })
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

router.post("/remotePunch", verifyToken, async (req, res) => {
  const startDate = dayjs(new Date()).startOf("day").toDate();
  const endDate = dayjs(new Date()).endOf("day").toDate();
  let type = req.body.type || "punchIn";
  let developerId = req.body.developerId || "";
  let meetingId = req.body.meetingId || "";
  let lat = req.body.coor?.lat || 0;
  let lng = req.body.coor?.lng || 0;
  let selected = req.body.selected || "meeting";
  let coor = {};

  try {
    const att = await Att.findOne({
      user: req.user._id,
      createdAt: {
        $gte: startDate,
      },
    });

    if (att && type === "punchIn")
      return res.status(403).json("Already Punched In");

    if (selected === "meeting") {
      const meetings = await Meeting.aggregate([
        {
          $match: {
            _id: new mongoose.Types.ObjectId(meetingId),
            scheduleDate: {
              $gte: startDate,
              $lt: endDate,
            },
          },
        },
        {
          $addFields: {
            lastMeeting: { $arrayElemAt: ["$meetings", -1] },
          },
        },
      ]);

      if (!meetings || meetings.length === 0)
        return res.status(403).json("Meeting not found.");
      const meeting = meetings[0];
      coor = meeting.lastMeeting?.coordinates || {};
    } else {
      const developer = await Developer.findById(developerId);
      if (!developer) return res.status(403).json("Developer not found.");

      coor = developer.coordinates || {};
    }

    const distance = calculateDistance(lat, lng, coor.lat, coor.lng);

    if (distance > 1000)
      return res.status(403).json("You are not in the range.");

    if (!att) {
      const newAtt = new Att({
        punchedInType: "remote",
        punchedIn: new Date(),
        status: "present",
        user: req.user._id,
      });

      await newAtt.save();
    } else {
      att.punchedOut = new Date();
      att.punchedOutType = "remote";
      att.user = req.user._id;

      await att.save();
    }

    return res.status(200).json({ message: "Record added successfully" });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getDetailsById/:id", verifyToken, async (req, res) => {
  try {
    const att = await Att.findById(req.params.id);
    if (!att) return res.status(404).json("Record not found");

    return res.status(200).json(att);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/updateStatusById/:id", verifyToken, async (req, res) => {
  const { status, remarks } = req.body;

  try {
    const att = await Att.findById(req.params.id);
    if (!att) return res.status(404).json("Record not found");

    att.remarks = remarks;
    att.status = status;
    att.issue = false;

    await att.save();

    return res
      .status(200)
      .json({ data: att, message: "Record status successfully updated" });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/issueRaiseById/:id", verifyToken, async (req, res) => {
  const { status, remarks } = req.body;

  try {
    const att = await Att.findById(req.params.id);
    if (!att) return res.status(404).json("Record not found");

    att.remarks = remarks;
    att.issue = true;

    await att.save();

    return res
      .status(200)
      .json({ data: att, message: "Issue submitted successfully" });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
