const router = require("express").Router();
const {
  verifyToken,
  isSupAndSubAdmin,
  permissionAccess,
} = require("../../middleware/access");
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
const { getTeamUsers, checkInTeam } = require("../../controllers/common");

const utc = require("dayjs/plugin/utc");
const timezone = require("dayjs/plugin/timezone");
const { deductLeaves } = require("../../controllers/leave");
const { leavePayTypes, leaveTypes } = require("../../utils/menuItems");
const HrmsAdminSettings = require("../../model/hrms/hrmsAdminSettings");
const { calculateOffDays } = require("../../controllers/payroll/salary");
// const { default: pLimit } = require("p-limit");

//timezone update
dayjs.extend(utc);
dayjs.extend(timezone);

let supSubAdmin = ["sup_admin", "sub_admin"];

router.get("/", verifyToken, async (req, res) => {
  const search = req?.query?.search;
  // const sort = req.query.sort || "";
  const page = req?.query?.page || 1;
  const today = req?.query?.today || false;
  const issue = req?.query?.issue || false;
  const userId = req.query.userId || null;
  const startDate = req.query.startDate || null;
  const endDate = req.query.endDate || null;
  const per_page = 20;
  let query = {};

  if (!issue) {
    await updateAttData();
  }

  try {
    if (!supSubAdmin.includes(req.user.role) && !userId) {
      const ids = await getTeamUsers(req.user);
      ids.push(new mongoose.Types.ObjectId(req.user._id));
      query.$and = [];
      query.$and.push({
        user: { $in: ids },
      });
    }

    if (today) {
      const today = dayjs().startOf("day"); // Get the start of today
      const endOf = today.add(1, "day");

      query.$and = query.$and ?? [];
      query.$and.push({
        createdAt: { $gte: today.toDate(), $lt: endOf.toDate() },
      });
    }

    if (startDate) {
      const date = dayjs(startDate).startOf("day");
      query.$and = query.$and ?? [];
      query.$and.push({
        createdAt: { $gte: date },
      });
    }

    if (endDate) {
      const date = dayjs(endDate).endOf("day");
      query.$and = query.$and ?? [];
      query.$and.push({
        createdAt: { $lte: date },
      });
    }

    if (userId) {
      const ids = supSubAdmin.includes(req.user.role)
        ? [userId]
        : await checkInTeam(req.user, userId);

      query.$and = query.$and ?? [];
      query.$and.push({
        user: { $in: ids },
      });
    }

    if (search) {
      let regex = { $regex: search, $options: "i" };
      query.$and = query.$and ?? [];
      query.$and.push({
        $or: [
          { name: regex },
          { lastName: regex },
          { role: regex },
          { email: regex },
          { status: regex },
        ],
      });
    }

    if (issue) {
      query.$and = query.$and ?? [];
      query.$and.push({
        issue: { $eq: true },
      });
    }

    //logic for pagination
    const skip = (page - 1) * per_page;
    const count = await Att.countDocuments({
      ...query,
      isApproved: { $ne: false },
    }); //count total items
    const pageCount = Math.ceil(count / per_page);
    const isNextPage = page != pageCount;
    const isPrevPage = page != 1;

    const attendances = await Att.find({ ...query, isApproved: { $ne: false } })
      .sort({ [issue ? "updatedAt" : "createdAt"]: -1 })
      .limit(page === "all" ? null : per_page)
      .skip(page === "all" ? null : skip);

    // filter out
    const users = [
      ...new Set((attendances ?? []).map((i) => i.user?.toString())),
    ];
    const todayStart = today ? dayjs().startOf("day") : startDate;
    const todayEnd = today ? todayStart.add(1, "day") : endDate;
    const limit = pLimit(50);
    const userOffDayResults = await Promise.all(
      users.map((userId) =>
        limit(() => calculateOffDays(userId, todayStart, todayEnd))
      )
    );
    // Build map: { userId: Set<YYYY-MM-DD> }
    const userOffDaysMap = {};
    users.forEach((user, index) => {
      userOffDaysMap[user] = new Set(
        userOffDayResults[index].map((d) => dayjs(d).format("YYYY-MM-DD"))
      );
    });

    const filteredAttendances = attendances.filter((att) => {
      const userId = att.user?.toString();
      const offDates = userOffDaysMap[userId];
      if (!offDates) return true;

      const dateField = issue ? att.updatedAt : att.createdAt;
      const attendanceDate = dayjs(dateField).format("YYYY-MM-DD");
      return !offDates.has(attendanceDate);
    });

    res.status(200).json({
      data: filteredAttendances,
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
  const startDate = dayjs(new Date()).tz("Asia/Dubai").startOf("day").toDate();
  const endDate = dayjs(new Date()).tz("Asia/Dubai").endOf("day").toDate();
  let type = req.body.type || "punchIn";
  let developerId = req.body.developerId || "";
  let meetingId = req.body.meetingId || "";
  let deviceIP = req.ip.replace(/^::ffff:/, "");
  let lat = req.body.coor?.lat || 0;
  let lng = req.body.coor?.lng || 0;
  let selected = req.body.selected || "meeting";
  let coor = {};
  let meetingType = "meeting";
  let meetingLocation = "";
  let meetingTime = new Date();
  let self = false;

  try {
    // Punch in stoped for sometime due to client requirement at 1 May
    //     return res.status(403)
    //       .json(`Please note that check-in and check-out must be done from the office.
    //  If you have an external meeting, you are required to email your Manager and Team Leader with the meeting details, including the location, date, and time.`);

    if (!lat && !lng) return res.status(403).json("Please send location");

    if (selected === "developer" && !developerId) {
      return res.status(403).json("Fields are required");
    } else if (selected === "meeting" && !meetingId) {
      return res.status(403).json("Fields are required");
    }

    let att = await Att.findOne({
      user: req.user._id,
      createdAt: {
        $gte: startDate,
      },
    });

    if (att?.punchedIn && type === "punchIn")
      return res.status(403).json("Already Punched In");

    if (!att) {
      const us = await User.findById(req.user._id).select(
        "name lastName role email mobile"
      );

      att = new Att({
        user: us._id,
        name: us.name,
        lastName: us.lastName,
        role: us.role,
        email: us.email,
        mobile: us.mobile,
        deviceToken: us.deviceToken,
        deviceIP,
      });
    }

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
      const lastMeeting = meeting?.lastMeeting || {};
      coor = lastMeeting?.coordinates || {};
      meetingTime = lastMeeting?.scheduleDate;
      self = meeting.self;
      meetingLocation = lastMeeting?.location;
    } else {
      const developer = await Developer.findById(developerId);
      if (!developer) return res.status(403).json("Developer not found.");

      coor = developer.coordinates || {};
      meetingLocation = developer.location;
      meetingType = "developer";
    }

    const distance = calculateDistance(lat, lng, coor.lat, coor.lng);

    if (distance > 1000)
      return res.status(403).json("You are not in the range.");

    const time = dayjs().tz("Asia/Dubai");
    const officeStart = dayjs()
      .tz("Asia/Dubai")
      .set("hour", 9)
      .set("minute", 46);
    const officeEnd = dayjs()
      .tz("Asia/Dubai")
      .set("hour", 18)
      .set("minute", 59);

    if (!att.punchedIn) {
      att.punchedIn = time.toDate();
      att.punchedInType = "remote";
      att.punchInSelf = self;
      att.punchInMeetingLocation = meetingLocation;
      att.punchInMeetingTime = meetingTime;
      att.userLocation = {
        lat,
        lng,
      };
      att.type = meetingType;
      att.status = officeStart.isAfter(time) ? "present" : "halfDay";
    } else {
      att.punchedOut = time.toDate();
      att.punchedOutType = "remote";
      att.punchOutSelf = self;
      att.punchOutMeetingLocation = meetingLocation;
      att.punchOutMeetingTime = meetingTime;
      att.userLocation = {
        lat,
        lng,
      };
      if (time.isAfter(officeEnd)) {
        att.status = officeStart.isAfter(att.punchedIn) ? "present" : "halfDay";
      } else {
        //if he goes before time
        att.status =
          time.diff(att.punchedIn, "hour") < 5 ? "absent" : "halfDay";
      }
      // att.status =
      //   att.status === "halfDay" || time.hour() < 19 ? "halfDay" : "present";
    }

    // dynamically setting
    let hrmsSettings = await HrmsAdminSettings.findOne();
    if (hrmsSettings && hrmsSettings?.approveBasedAttendance) {
      att.isApproved = !hrmsSettings?.approveBasedAttendance;
    }

    // check the status to update isApproved
    if (att.status == "absent" || !att.punchedIn) {
      att.isApproved = true;
    }

    await att.save();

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

router.post(
  "/updateStatusById/:id",
  [verifyToken, permissionAccess("HRMS", "changeAttendanceStatus")],
  async (req, res) => {
    const {
      status,
      remarks,
      punchedIn,
      punchedOut,
      payType = leavePayTypes.unpaid,
    } = req.body;
    const today = dayjs().startOf("day");

    try {
      const att = await Att.findById(req.params.id);
      if (!att) return res.status(404).json("Record not found");
      if (today < att.createdAt)
        return res.status(403).json("Today's attendance is unchangeable");

      // Fetch the user associated with the attendance
      const user = await User.findById(att.user);
      if (!user) return res.status(404).json("User not found");

      // Handle leave deduction for status changes
      if (
        payType === leavePayTypes.paid &&
        ["leave", leaveTypes.halfDay].includes(status)
      ) {
        // const requiredLeaves = 1;
        const deductingLeaves = status === "leaves" ? 1 : 0.5;

        const result = deductLeaves({ user, deductingLeaves });

        if (result.error) {
          return res.status(400).json(result.error);
        }
        console.log(result);

        // Check if user has enough leaves
        // const availableLeaves = user.totalLeaves - user.usedLeaves;
        // if (availableLeaves < requiredLeaves) {
        //   return res
        //     .status(400)
        //     .json(`Not enough leave balance. Available: ${availableLeaves}`);
        // }

        // // Deduct leave if sufficient balance
        // user.usedLeaves += requiredLeaves;
        await user.save(); // Save the updated leave data for the user
      }

      att.issueDetails.changedBy = req.user._id;
      att.issueDetails.name = req.user.name;
      att.issueDetails.oldStatus = att.status;
      att.issueDetails.role = req.user.role;

      if (punchedIn) {
        att.punchedIn = dayjs(punchedIn).toDate();
      }

      if (punchedOut) {
        att.punchedOut = dayjs(punchedOut).toDate();
      }

      att.resolveRemarks = remarks;
      att.status = status;
      att.resolve = true;

      await att.save();

      return res
        .status(200)
        .json({ data: att, message: "Record status successfully updated" });
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  }
);

router.post("/issueRaiseById/:id", verifyToken, async (req, res) => {
  const { status, remarks } = req.body;
  const today = dayjs().startOf("day");

  try {
    const att = await Att.findById(req.params.id);
    if (!att) return res.status(404).json("Record not found");
    if (today < att.createdAt)
      return res
        .status(403)
        .json("Not allowed to raise issue for today's attendance");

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

router.post(
  "/approve-attendance/:id",
  [verifyToken, permissionAccess("HRMS", "attendanceApproval")],
  async (req, res) => {
    try {
      const attendanceId = req.params?.id;

      if (!attendanceId) {
        return res.status(404).json("Required fields are missing");
      }

      let attendance = await Att.findById(attendanceId);

      if (attendance.isApproved) {
        return res.status(400).json("Attendance is already aproved");
      }

      attendance.isApproved = true;

      attendance.save();

      return res.status(200).json("Attendance aproved successfully");
    } catch (err) {
      console.log(err);
      return res.status(500).json("Internal server error");
    }
  }
);

// get un-approved attendances
router.get(
  "/get-notapproved-attendance",
  isSupAndSubAdmin,
  async (req, res) => {
    try {
      const search = req?.query?.search;
      // const sort = req.query.sort || "";
      const page = req?.query?.page || 1;
      const today = req?.query?.today || false;
      // const issue = req?.query?.issue || false;
      const userId = req.query.userId || null;
      const startDate = req.query.startDate || null;
      const endDate = req.query.endDate || null;
      const per_page = 20;
      let query = {};

      if (today) {
        const today = dayjs().startOf("day"); // Get the start of today
        const endOf = today.add(1, "day");

        query.$and = query.$and ?? [];
        query.$and.push({
          createdAt: { $gte: today.toDate(), $lt: endOf.toDate() },
        });
      }

      if (startDate) {
        const date = dayjs(startDate).startOf("day");
        query.$and = query.$and ?? [];
        query.$and.push({
          createdAt: { $gte: date },
        });
      }

      if (endDate) {
        const date = dayjs(endDate).endOf("day");
        query.$and = query.$and ?? [];
        query.$and.push({
          createdAt: { $lte: date },
        });
      }

      if (userId) {
        const ids = supSubAdmin.includes(req.user.role)
          ? [userId]
          : await checkInTeam(req.user, userId);

        query.$and = query.$and ?? [];
        query.$and.push({
          user: { $in: ids },
        });
      }

      if (search) {
        let regex = { $regex: search, $options: "i" };
        query.$and = query.$and ?? [];
        query.$and.push({
          $or: [
            { name: regex },
            { lastName: regex },
            { role: regex },
            { email: regex },
            { status: regex },
          ],
        });
      }

      //logic for pagination
      const skip = (page - 1) * per_page;
      const count = await Att.countDocuments({ ...query, isApproved: false }); //count total items
      const pageCount = Math.ceil(count / per_page);
      const isNextPage = page != pageCount;
      const isPrevPage = page != 1;

      let attendances = await Att.find({ isApproved: false, ...query })
        .limit(page === "all" ? null : per_page)
        .skip(page === "all" ? null : skip);

      // filter out
      const users = [
        ...new Set((attendances ?? []).map((i) => i.user?.toString())),
      ];
      // console.log("users to apply filters", users)
      const todayStart = today ? dayjs().startOf("day") : startDate;
      const todayEnd = today ? todayStart.add(1, "day") : endDate;
      const limit = pLimit(50);
      const userOffDayResults = await Promise.all(
        users.map((userId) =>
          limit(() => calculateOffDays(userId, todayStart, todayEnd))
        )
      );
      // Build map: { userId: Set<YYYY-MM-DD> }
      const userOffDaysMap = {};
      users.forEach((user, index) => {
        userOffDaysMap[user] = new Set(
          userOffDayResults[index].map((d) => dayjs(d).format("YYYY-MM-DD"))
        );
      });
      const filteredAttendances = attendances.filter((att) => {
        const userId = att.user?.toString();
        const offDates = userOffDaysMap[userId];
        if (!offDates) return true;
        const dateField = att.createdAt;
        const attendanceDate = dayjs(dateField).format("YYYY-MM-DD");
        return !offDates.has(attendanceDate);
      });

      res.status(200).json({
        data: filteredAttendances,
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
      return res.status(500).json("Internal server error");
    }
  }
);

module.exports = router;
