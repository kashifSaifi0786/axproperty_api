const mongoose = require("mongoose");
const dayjs = require("dayjs");
const exceljs = require("exceljs");
const ejs = require("ejs");
const path = require("path");
const puppeteer = require("puppeteer");

const utc = require("dayjs/plugin/utc");
const timezone = require("dayjs/plugin/timezone");
const isBetween = require("dayjs/plugin/isBetween");
const isSameOrBefore = require("dayjs/plugin/isSameOrBefore");
dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(isBetween);
dayjs.extend(isSameOrBefore);
dayjs.tz.setDefault("Asia/Dubai");

const User = require("../../model/user");
const Team = require("../../model/team");
const Department = require("../../model/payroll/department");
const Holiday = require("../../model/payroll/holiday");
const Attendance = require("../../model/hrms/attendance");
const Leave = require("../../model/hrms/leaves");
const Salary = require("../../model/payroll/salary");
const ExtraAllowance = require("../../model/payroll/extraAllowance");
const Booking = require("../../model/booking");
const TeamIncentive = require("../../model/teamIncentive");
const Incentive = require("../../model/incentive");
const Expense = require("../../model/expenseSchema");

const {
  paginationKeys,
  formatDate,
  escapeRegExp,
} = require("../../utils/commonMethod");
const { userTypes } = require("../../utils/menuItems");
const { getTeamUsers } = require("../common");

const monthIndices = {
  0: "Jan",
  1: "Feb",
  2: "Mar",
  3: "Apr",
  4: "May",
  5: "Jun",
  6: "Jul",
  7: "Aug",
  8: "Sep",
  9: "Oct",
  10: "Nov",
  11: "Dec",
};

const calculateSalaryWithoutDeduction = async (
  user,
  month,
  year,
  returnResp = false,
  status = "Unpaid"
) => {
  const prevMonth = month === 0 ? 11 : month - 1;
  const prevYear = month === 0 ? year - 1 : year;
  const start = dayjs.tz(
    `${prevYear}-${String(prevMonth + 1).padStart(2, "0")}-26`,
    "Asia/Dubai"
  );
  const end = dayjs.tz(
    `${year}-${String(month + 1).padStart(2, "0")}-25`,
    "Asia/Dubai"
  );

  const baseSalary = Number.isNaN(parseFloat(user?.salary))
    ? 0
    : parseFloat(user?.salary);

  const extraAllowances = await ExtraAllowance.find({
    user: user?._id,
    date: {
      $gte: start.toDate(),
      $lte: end.toDate(),
    },
  })
    .select("_id amount")
    .lean();

  const allowanceAmount = extraAllowances?.reduce(
    (acc, itm) => Number(itm?.amount) + acc,
    0
  );

  const salaryData = {
    user: user?._id,
    status,
    month,
    year,
    deduction: {
      fullDayleaves: {
        total: 0,
        deductionAmount: 0,
      },
      halfDayleaves: {
        total: 0,
        deductionAmount: 0,
      },
      missingAttendance: {
        total: 0,
        deductionAmount: 0,
      },
    },
    salary: {
      base: baseSalary,
      extraAllowances: extraAllowances?.map((itm) => itm?._id),
    },
  };

  salaryData.total = parseFloat((baseSalary + allowanceAmount).toFixed(2));

  if (returnResp) {
    const savedSalary = await Salary.findOneAndUpdate(
      {
        user: user?._id,
        month: month,
        year: year,
      },
      {
        $set: salaryData,
      },
      {
        new: true,
        upsert: true,
      }
    )
      .populate({ path: "user", select: "_id name role empCode" })
      .populate({ path: "department", select: "_id name" })
      .populate({
        path: "team",
        select: "_id name",
        populate: [
          {
            path: "srManager",
            select: "name role",
          },
          {
            path: "manager",
            select: "name role",
          },
          {
            path: "assistantManager",
            select: "name role",
          },
          {
            path: "teamLead",
            select: "name role",
          },
          {
            path: "agents",
            select: "name role",
          },
        ],
      })
      .populate({
        path: "salary.extraAllowances",
        select: "_id group date amount",
        populate: {
          path: "group",
          select: "name",
        },
      })
      .lean();
    return savedSalary;
  } else {
    await Salary.findOneAndUpdate(
      {
        user: user?._id,
        month: month,
        year: year,
      },
      {
        $set: salaryData,
      },
      {
        new: true,
        upsert: true,
      }
    );
  }
};

const calculateSalary = async (
  userId,
  month,
  year,
  returnResp = false,
  status = "Unpaid"
) => {
  const prevMonth = month === 0 ? 11 : month - 1;
  const prevYear = month === 0 ? year - 1 : year;
  const start = dayjs.tz(
    `${prevYear}-${String(prevMonth + 1).padStart(2, "0")}-26`,
    "Asia/Dubai"
  );
  const end = dayjs.tz(
    `${year}-${String(month + 1).padStart(2, "0")}-25`,
    "Asia/Dubai"
  );

  const user = await User.findById(userId).populate("department").populate({
    path: "shift.detail",
    strictPopulate: false,
  });

  const deptName = user?.department?.name?.toLowerCase();

  if (
    deptName?.includes("higher") ||
    user?.role === "sup_admin" ||
    user?.role === "sub_admin"
  ) {
    return await calculateSalaryWithoutDeduction(
      user,
      month,
      year,
      returnResp,
      status
    );
  }


  const department = await Department.findById(user?.department?._id)
    .populate({
      path: "shift.detail",
      strictPopulate: false,
    })


  let effectiveShift = user?.shift?.type ? user?.shift : department?.shift;
  let effectiveOffDays = user?.offDays?.type
    ? user?.offDays
    : department?.offDays;

  const excludedHolidayIds = new Set([
    ...(user?.excludedHolidays || []).map((h) => h.toString()),
    ...(department?.excludedHolidays || []).map((h) => h.toString()),
  ]);

  const customHolidayMap = new Map();
  (department?.customHolidays || []).forEach((h) => {
    if (!excludedHolidayIds.has(h.holiday.toString())) {
      customHolidayMap.set(h.holiday.toString(), h);
    }
  });

  (user?.customHolidays || []).forEach((h) => {
    if (!excludedHolidayIds.has(h.holiday.toString())) {
      customHolidayMap.set(h.holiday.toString(), h); // override department if exists
    }
  });

  const holidays = await Holiday.find({
    startDate: { $lte: end.toDate() },
    endDate: { $gte: start.toDate() },
  });

  let days = [];
  for (let d = start.clone(); d.isSameOrBefore(end); d = d.add(1, "day")) {
    days.push({
      date: d,
      isOffDay: false,
      isHoliday: false,
      isWorkingDay: true,
      status: null,
      expectedLogin: null,
      expectedLogout: null,
    });
  }


  if (!effectiveOffDays) {
    if (deptName?.includes("sales")) {
      effectiveOffDays = {
        type: "every",
        days: ["Monday"],
      };
    } else if (deptName?.includes("support")) {
      effectiveOffDays = {
        type: "every",
        days: ["Sunday"],
      };
    } else {
      return `Off days are unavailable, neither in it's department nor in the user`;
    }
  }

  // Apply offDays
  if (effectiveOffDays?.type === "every") {
    days.forEach((day) => {
      if (effectiveOffDays.days.includes(day.date.format("dddd"))) {
        day.isOffDay = true;
        day.isWorkingDay = false;
      }
    });
  } else if (effectiveOffDays?.type === "custom") {
    effectiveOffDays.customDays.forEach(({ week, day }) => {
      const matchingDays = days.filter((d) => d.date.format("dddd") === day);
      let targetIndex = -1;
      if (week === "Last") {
        targetIndex = matchingDays.length - 1;
      } else {
        const weekNumberMap = {
          "1st": 0,
          "2nd": 1,
          "3rd": 2,
          "4th": 3,
        };
        targetIndex = weekNumberMap[week];
      }
      // Mark the matched day as off
      const targetDay = matchingDays[targetIndex];
      if (targetDay) {
        targetDay.isOffDay = true;
        targetDay.isWorkingDay = false;
      }
    });
  }

  // Apply holidays
  holidays.forEach((holiday) => {
    if (excludedHolidayIds.has(holiday._id.toString())) return;
    const custom = customHolidayMap.get(holiday._id.toString());
    const hStart = dayjs(custom?.changedStartDate || holiday.startDate);
    const hEnd = dayjs(custom?.changedEndDate || holiday.endDate);

    for (let d = hStart.clone(); d.isSameOrBefore(hEnd); d = d.add(1, "day")) {
      const match = days.find((m) => m.date.isSame(d, "day"));
      if (match) {
        match.isHoliday = true;
        match.isWorkingDay = false;
      }
    }
  });

  const attendances = await Attendance.find({
    user: userId,
    punchedIn: { $gte: start.toDate(), $lte: end.toDate() },
  });
  const leaves = await Leave.find({
    user: userId,
    startDate: { $lte: end.toDate() },
    endDate: { $gte: start.toDate() },
    status: "approved",
  });

  let fullDayLeaves = 0,
    halfDayLeaves = 0,
    missingAttendance = 0;

  if (!effectiveShift) {
    if (deptName?.includes("sales")) {
      effectiveShift = {
        startTime: "09:30",
        endTime: "19:00",
      };
    } else if (deptName?.includes("support")) {
      effectiveShift = {
        startTime: "09:30",
        endTime: "18:30",
      };
    } else {
      return `Shift time unavailable, neither in it's department nor in the user`;
    }
  }

  let shiftStart;
  let shiftEnd;
  if (effectiveShift?.detail && typeof effectiveShift?.detail === "object") {
    shiftStart = dayjs.tz(
      effectiveShift.detail.startTime,
      "HH:mm",
      "Asia/Dubai"
    );
    shiftEnd = dayjs.tz(effectiveShift.detail.endTime, "HH:mm", "Asia/Dubai");
  } else {
    shiftStart = dayjs.tz(effectiveShift.startTime, "HH:mm", "Asia/Dubai");
    shiftEnd = dayjs.tz(effectiveShift.endTime, "HH:mm", "Asia/Dubai");
  }

  days.forEach((day) => {
    if (!day.isWorkingDay) return;

    const leave = leaves.find((l) =>
      day.date.isBetween(dayjs(l.startDate), dayjs(l.endDate), null, "[]")
    );
    const attendance = attendances.find((a) =>
      dayjs(a.punchedIn).isSame(day.date, "day")
    );

    const expectedIn = day.date
      .hour(shiftStart.hour())
      .minute(shiftStart.minute());
    const expectedOut = day.date
      .hour(shiftEnd.hour())
      .minute(shiftEnd.minute());

    let loginHalfDay = false;
    let logoutHalfDay = false;

    if (!leave && !attendance) {
      day.status = "absent";
      missingAttendance++;
      return;
    }

    const isUnpaid = leave?.payType === "unpaid";
    if (leave?.leaveType === "halfDay") {
      if (
        !attendance?.punchedIn ||
        dayjs(attendance.punchedIn).isAfter(expectedIn.add(20, "minute"))
      )
        loginHalfDay = true;
      if (
        !attendance?.punchedOut ||
        dayjs(attendance.punchedOut).isBefore(
          expectedOut.subtract(20, "minute")
        )
      )
        logoutHalfDay = true;

      if ((loginHalfDay || logoutHalfDay) && isUnpaid) {
        day.status = "halfDay";
        halfDayLeaves++;
      } else {
        day.status = "present";
      }
    } else if (leave?.leaveType === "fullDay" && isUnpaid) {
      day.status = "leave";
      fullDayLeaves++;
    } else {
      if (
        !attendance?.punchedIn ||
        dayjs(attendance.punchedIn).isAfter(expectedIn.add(20, "minute"))
      )
        loginHalfDay = true;
      if (
        !attendance?.punchedOut ||
        dayjs(attendance.punchedOut).isBefore(
          expectedOut.subtract(20, "minute")
        )
      )
        logoutHalfDay = true;

      if (loginHalfDay || logoutHalfDay) {
        day.status = "halfDay";
        halfDayLeaves++;
      } else {
        day.status = "present";
      }
    }
  });

  const baseSalary = Number.isNaN(parseFloat(user?.salary))
    ? 0
    : parseFloat(user?.salary);
  const totalDaysInMonth = end.diff(start, "day");
  const salaryPerDay = baseSalary / totalDaysInMonth;
  const halfDaySalary = salaryPerDay / 2;

  const extraAllowances = await ExtraAllowance.find({
    user: new mongoose.Types.ObjectId(userId),
    date: {
      $gte: start.toDate(),
      $lte: end.toDate(),
    },
  })
    .select("_id amount")
    .lean();

  const allowanceAmount = extraAllowances?.reduce(
    (acc, itm) => Number(itm?.amount) + acc,
    0
  );

  const salaryData = {
    user: userId,
    department: user.department._id,
    status,
    month,
    year,
    deduction: {
      fullDayleaves: {
        total: fullDayLeaves,
        deductionAmount: parseFloat((fullDayLeaves * salaryPerDay).toFixed(2)),
      },
      halfDayleaves: {
        total: halfDayLeaves,
        deductionAmount: parseFloat((halfDayLeaves * halfDaySalary).toFixed(2)),
      },
      missingAttendance: {
        total: missingAttendance,
        deductionAmount: parseFloat(
          (missingAttendance * salaryPerDay).toFixed(2)
        ),
      },
    },
    salary: {
      base: baseSalary,
      extraAllowances: extraAllowances?.map((itm) => itm?._id),
    },
  };

  const totalDeduction =
    salaryData.deduction.fullDayleaves.deductionAmount +
    salaryData.deduction.halfDayleaves.deductionAmount +
    salaryData.deduction.missingAttendance.deductionAmount;
  salaryData.total = parseFloat(
    (baseSalary - totalDeduction + allowanceAmount).toFixed(2)
  );

  if (returnResp) {
    const savedSalary = await Salary.findOneAndUpdate(
      {
        user: new mongoose.Types.ObjectId(userId),
        month: month,
        year: year,
      },
      {
        $set: salaryData,
      },
      {
        new: true,
        upsert: true,
      }
    )
      .populate({ path: "user", select: "_id name role empCode" })
      .populate({ path: "department", select: "_id name" })
      .populate({
        path: "team",
        select: "_id name",
        populate: [
          {
            path: "srManager",
            select: "name role",
          },
          {
            path: "manager",
            select: "name role",
          },
          {
            path: "assistantManager",
            select: "name role",
          },
          {
            path: "teamLead",
            select: "name role",
          },
          {
            path: "agents",
            select: "name role",
          },
        ],
      })
      .populate({
        path: "salary.extraAllowances",
        select: "_id group date amount",
        populate: {
          path: "group",
          select: "name",
        },
      })
      .lean();
    return savedSalary;
  } else {
    await Salary.findOneAndUpdate(
      {
        user: new mongoose.Types.ObjectId(userId),
        month: month,
        year: year,
      },
      {
        $set: salaryData,
      },
      {
        new: true,
        upsert: true,
      }
    );
  }
};

// recalc
const reCalculateSalary = async (req, res) => {
  const id = req.params.id;
  try {
    const salary = await Salary.findById(id).select(
      "_id month year status user"
    );
    if (!salary) {
      return res.status(404).json({
        message: "Salary not found.",
      });
    } else if (salary.status === "Paid") {
      return res.status(403).json({
        message: "Cannot re-calulate, Already paid.",
      });
    }
    const result = await calculateSalary(
      salary.user?.toString(),
      salary.month,
      salary.year,
      true,
      salary?.status
    );
    if (!result) {
      res.status(500).json({
        message: "Unable to calculate salary.",
      });
      return;
    }

    if (typeof result === "string") {
      res.status(500).json({
        message: result,
      });
      return;
    }

    res.status(200).json({
      message: "Salary recalculated",
      data: result,
    });
  } catch (err) {
    res.status(500).json({
      message: "Error: " + err.message,
    });
  }
};

// download excel
const downloadSalaries = async (pipeline, res) => {
  try {
    const excelbook = new exceljs.Workbook();
    const worksheet = excelbook.addWorksheet("Salaries");
    worksheet.columns = [
      { header: "User Name", key: "userName", width: 30 },
      { header: "Role", key: "userRole", width: 30 },
      { header: "empCode", key: "userEmpCode", width: 30 },
      { header: "Department", key: "departmentName", width: 30 },
      { header: "Team", key: "teamName", width: 30 },

      { header: "Month", key: "month", width: 30 },
      { header: "Year", key: "year", width: 25 },
      { header: "Status", key: "status", width: 25 },
      { header: "Base Salary", key: "salaryBase", width: 25 },
      {
        header: "Extra Allowances Total",
        key: "salaryExtraAllowancesTotal",
        width: 35,
      },
      { header: "Total", key: "total", width: 25 },
      {
        header: "Full day leaves",
        key: "deductionFullDayleavesTotal",
        width: 35,
      },
      {
        header: "Full day leave deduction",
        key: "deductionFullDayleavesDeductionAmount",
        width: 35,
      },

      {
        header: "Half day leaves",
        key: "deductionHalfDayleavesTotal",
        width: 35,
      },
      {
        header: "Half day leave deduction",
        key: "deductionHalfDayleavesDeductionAmount",
        width: 35,
      },

      {
        header: "Missing attendances",
        key: "deductionMissingAttendance",
        width: 35,
      },
      {
        header: "Missing attendance deduction",
        key: "deductionMissingAttendanceDeductionAmount",
        width: 35,
      },
    ];

    const cursor = Salary.aggregate(pipeline).cursor({
      batchSize: 1000,
    });

    const rows = [];

    await cursor.eachAsync((doc) => {
      if (!doc) return;
      rows.push({
        userName: doc?.user?.name ?? "",
        userRole: doc?.user?.role ?? "",
        userEmpCode: doc?.user?.empCode ?? "",
        departmentName: doc?.department?.name ?? "",
        teamName: doc?.team?.name ?? "",
        month: monthIndices?.[doc?.month],
        year: doc?.year,
        status: doc?.status,
        total: doc?.total ?? 0,
        salaryBase: doc?.salary?.base ?? 0,
        deductionFullDayleavesTotal: doc?.deduction?.fullDayleaves?.total ?? 0,
        deductionFullDayleavesDeductionAmount:
          doc?.deduction?.fullDayleaves?.deductionAmount ?? 0,
        deductionHalfDayleavesTotal: doc?.deduction?.halfDayleaves?.total ?? 0,
        deductionHalfDayleavesDeductionAmount:
          doc?.deduction?.halfDayleaves?.deductionAmount ?? 0,
        deductionMissingAttendance:
          doc?.deduction?.missingAttendance?.total ?? 0,
        deductionMissingAttendanceDeductionAmount:
          doc?.deduction?.missingAttendance?.deductionAmount ?? 0,
        salaryExtraAllowancesTotal: (doc?.salary?.extraAllowances ?? []).reduce(
          (acc, itm) => acc + (itm?.amount || 0),
          0
        ),
      });
    });

    worksheet.addRows(rows);

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", "attachment; filename=salaries.xlsx");
    excelbook.xlsx.write(res).then(() => {
      res.end();
    });
    return;
  } catch (err) {
    res.status(500).json({ message: "Error: " + err.message });
  }
};

// fetch
const getAllSalaries = async (req, res) => {
  const startDate = req.query.startDate;
  const endDate = req.query.endDate;
  const search = req.query.search || "";
  const status = req.query.status || "";
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;

  const month =
    !isNaN(req.query.month) && req.query.month !== ""
      ? parseInt(req.query.month)
      : null;
  const year =
    !isNaN(req.query.year) && req.query.year !== ""
      ? parseInt(req.query.year)
      : null;

  let {
    srManager,
    manager,
    assistantManager,
    teamLead,
    agent,
    exclude = "{}",
    teamId = null,
    departmentId = null,
    dateKey = "createdAt",
  } = req.query;

  const downloadExcel = Number(req.query.downloadExcel) || 0;

  // fallback if not array
  if (srManager && !Array.isArray(srManager)) {
    srManager = [srManager];
  }
  if (manager && !Array.isArray(manager)) {
    manager = [manager];
  }
  if (assistantManager && !Array.isArray(assistantManager)) {
    assistantManager = [assistantManager];
  }
  if (teamLead && !Array.isArray(teamLead)) {
    teamLead = [teamLead];
  }
  if (agent && !Array.isArray(agent)) {
    agent = [agent];
  }

  try {
    // selected members
    let commonArr = [];
    if (srManager && Array.isArray(srManager)) {
      commonArr.push(...srManager);
    } else if (manager && Array.isArray(manager)) {
      commonArr.push(...manager);
    } else if (assistantManager && Array.isArray(assistantManager)) {
      commonArr.push(...assistantManager);
    } else if (teamLead && Array.isArray(teamLead)) {
      commonArr.push(...teamLead);
    } else if (agent && Array.isArray(agent)) {
      commonArr.push(...agent);
    }
    commonArr = commonArr.filter((id) => id);

    // exclude members
    const excludeMembers = JSON.parse(decodeURIComponent(exclude));
    let excludeIds = [];
    if (excludeMembers?.srManager && Array.isArray(srManager)) {
      excludeIds.push(...srManager);
    }
    if (excludeMembers?.manager && Array.isArray(manager)) {
      excludeIds.push(...manager);
    }
    if (excludeMembers?.assistantManager && Array.isArray(assistantManager)) {
      excludeIds.push(...assistantManager);
    }
    if (excludeMembers?.teamLead && Array.isArray(teamLead)) {
      excludeIds.push(...teamLead);
    }
    if (excludeMembers?.agent && Array.isArray(agent)) {
      excludeIds.push(...agent);
    }
    excludeIds = excludeIds.filter((id) => id);

    // if not superadmin/subadmin, get his team
    // team members
    let teamMembers = [];
    if (
      teamId &&
      (req.user.role === "sup_admin" || req.user.role === "sub_admin")
    ) {
      const team = await Team.findById(teamId).lean();
      if (team) {
        teamMembers.push(
          team.srManager,
          team.manager,
          team.assistantManager,
          team.teamLead,
          ...(team.agents || [])
        );
      }
      teamMembers = teamMembers.filter((id) => id);
    } else if (req.user.role !== "sup_admin" || req.user.role !== "sub_admin") {
      teamMembers = await getTeamUsers(req.user);
    }

    let departmentMembers = [];
    if (departmentId) {
      const query = {
        $and: [],
      };
      if (req.user.role === "sr_manager") {
        query = {
          $and: [
            { role: { $in: ["manager", "assistant_manager", "team_lead"] } },
          ],
        };
      } else if (req.user.role === "manager") {
        query = {
          $and: [{ role: { $in: ["assistant_manager", "team_lead"] } }],
        };
      } else if (req.user.role === "assistant_manager") {
        query = {
          $and: [{ role: { $in: ["team_lead"] } }],
        };
      } else if (req.user.role === "team_lead") {
        query = {
          $and: [{ role: { $in: ["agent"] } }],
        };
      }
      query.$and.push({
        department: new mongoose.Types.ObjectId(departmentId),
      });
      departmentMembers = await User.find().select("_id").lean();
      departmentMembers = departmentMembers?.map((itm) => itm?._id);
    }

    const pipeline = [];

    // start date and end date
    if (startDate || endDate) {
      const start = dayjs(startDate).startOf("day").toDate();
      const end = dayjs(endDate).endOf("day").toDate();
      const dateFilter = {};
      if (startDate) dateFilter.$gte = start;
      if (endDate) dateFilter.$lte = end;
      pipeline.push({ $match: { [dateKey]: dateFilter } });
    }

    if (month != null) {
      pipeline.push({ $match: { month } });
    }

    if (year != null) {
      pipeline.push({ $match: { year } });
    }

    //status match
    if (status) {
      pipeline.push({ $match: { status: status } });
    }

    commonArr = [
      ...new Set([...commonArr, ...teamMembers, ...departmentMembers]),
    ];
    commonArr = commonArr.filter((id) => !excludeIds.includes(id));
    if (commonArr.length > 0) {
      pipeline.push({
        $match: {
          user: {
            $in: commonArr.map((id) => new mongoose.Types.ObjectId(id)),
          },
        },
      });
    } else if (commonArr.length === 0 && excludeIds.length > 0) {
      pipeline.push({
        $match: {
          user: {
            $nin: excludeIds.map((id) => new mongoose.Types.ObjectId(id)),
          },
        },
      });
    }

    pipeline.push(
      {
        $lookup: {
          from: "users",
          localField: "user",
          foreignField: "_id",
          as: "user",
          pipeline: [
            {
              $project: {
                name: 1,
                lastName: 1,
                email: 1,
                empCode: 1,
                role: 1,
              },
            },
          ],
        },
      },
      {
        $unwind: { path: "$user", preserveNullAndEmptyArrays: true },
      },
      {
        $lookup: {
          from: "departments",
          localField: "department",
          foreignField: "_id",
          as: "department",
          pipeline: [{ $project: { name: 1 } }],
        },
      },
      {
        $unwind: { path: "$department", preserveNullAndEmptyArrays: true },
      },
      {
        $lookup: {
          from: "teams",
          localField: "team",
          foreignField: "_id",
          as: "team",
          pipeline: [{ $project: { name: 1 } }],
        },
      },
      {
        $unwind: { path: "$team", preserveNullAndEmptyArrays: true },
      },
      // {
      //   $lookup: {
      //     from: "extraallowances",
      //     localField: "salary.extraAllowances",
      //     foreignField: "_id",
      //     as: "extraAllowances",
      //     pipeline: [
      //       {
      //         $lookup: {
      //           from: "allowancegroups",
      //           localField: "group",
      //           foreignField: "_id",
      //           as: "group",
      //           pipeline: [
      //             { $project: { name: 1 } }
      //           ]
      //         }
      //       },
      //       {
      //         $unwind: { path: "$group", preserveNullAndEmptyArrays: true }
      //       },
      //       {
      //         $project: {
      //           amount: 1,
      //           date: 1,
      //           remarks: 1,
      //           group: 1
      //         }
      //       }
      //     ]
      //   }
      // }
      {
        $lookup: {
          from: "extraallowances",
          localField: "salary.extraAllowances",
          foreignField: "_id",
          as: "populatedExtraAllowances",
          pipeline: [
            {
              $lookup: {
                from: "allowancegroups",
                localField: "group",
                foreignField: "_id",
                as: "group",
                pipeline: [{ $project: { name: 1 } }],
              },
            },
            {
              $unwind: { path: "$group", preserveNullAndEmptyArrays: true },
            },
            {
              $project: {
                amount: 1,
                date: 1,
                remarks: 1,
                group: 1,
              },
            },
          ],
        },
      },
      {
        $set: {
          "salary.extraAllowances": "$populatedExtraAllowances",
        },
      },
      {
        $unset: "populatedExtraAllowances",
      }
    );

    if (search) {
      const regex = new RegExp(escapeRegExp(String(search)), "i");
      pipeline.push({
        $match: {
          $or: [
            { "user.name": regex },
            { "department.name": regex },
            { "team.name": regex },
          ],
        },
      });
    }

    if (downloadExcel) {
      downloadSalaries(pipeline, res);
      return;
    }

    const aggregate = Salary.aggregate(pipeline).allowDiskUse(true);
    const paginatedData = await Salary.aggregatePaginate(aggregate, {
      page,
      limit,
      customLabels: paginationKeys(),
      allowDiskUse: true,
    });
    res.status(200).json({
      message: "Salaries fetched successfully",
      data: paginatedData,
    });
  } catch (err) {
    res.status(500).json({
      message: "Error" + err.message,
    });
  }
};

// by user id
const getSalarybyId = async (req, res) => {
  const id = req.params.id;
  try {
    const salary = await Salary.findById(id)
      .populate({ path: "user", select: "_id name role empCode" })
      .populate({ path: "department", select: "_id name" })
      .populate({
        path: "team",
        select: "_id name",
        populate: [
          {
            path: "srManager",
            select: "name role",
          },
          {
            path: "manager",
            select: "name role",
          },
          {
            path: "assistantManager",
            select: "name role",
          },
          {
            path: "teamLead",
            select: "name role",
          },
          {
            path: "agents",
            select: "name role",
          },
        ],
      })
      .populate({
        path: "salary.extraAllowances",
        select: "_id group date amount",
        populate: {
          path: "group",
          select: "name",
        },
      })
      .lean();

    res.status(200).json({
      message: "Salary fetched",
      data: salary,
    });
  } catch (err) {
    res.status(500).json({
      message: "Error: " + err.message,
    });
  }
};

// update status
const updateSalaryStatus = async (req, res) => {
  const { id } = req.params;
  const { status, paymentMethod } = req.body;
  try {
    const result = await Salary.findByIdAndUpdate(id, {
      $set: {
        status,
        paymentMethod,
      },
    });
    if (!result) {
      return res.status(404).json({
        message: "Salary not found / Unable to update status.",
      });
    }
    res.status(200).json({
      message: "Salary updated successfully.",
    });
  } catch (err) {
    res.status(500).json({
      message: "Error: " + err.message,
    });
  }
};

// download salary slip
const downloadSalarySlip = async (req, res) => {
  const { id } = req.params;
  try {
    const salary = await Salary.findById(id)
      .populate({
        path: "user",
        select: "_id name role empCode offDays dateOfJoining designation",
      })
      .populate({ path: "department", select: "_id name offDays" })
      .populate({
        path: "team",
        select: "_id name",
        populate: [
          {
            path: "srManager",
            select: "name role",
          },
          {
            path: "manager",
            select: "name role",
          },
          {
            path: "assistantManager",
            select: "name role",
          },
          {
            path: "teamLead",
            select: "name role",
          },
          {
            path: "agents",
            select: "name role",
          },
        ],
      })
      .populate({
        path: "salary.extraAllowances",
        select: "_id group date amount",
        populate: {
          path: "group",
          select: "name",
        },
      })
      .lean();

    salary.offDays = salary?.user?.offDays || salary?.department?.offDays;

    if (salary.offDays && salary.offDays?.type === "every") {
      salary.offDays = "Every " + salary.offDays?.days.join(", ");
    } else if (salary.offDays && salary.offDays?.type === "custom") {
      salary.offDays = salary.offDays?.customDays.reduce(
        (acc, itm) => acc + ` ${itm.week} ${itm.day}`,
        ""
      );
    } else {
      salary.offDays = "N/A";
    }

    salary.user.role = userTypes?.[salary.user.role] ?? salary.user.role;
    salary.user.dateOfJoining = formatDate(salary.user?.dateOfJoining);
    salary.month = monthIndices?.[salary.month];

    salary.breakdownArr = [
      {
        "Basic Pay": salary.salary.base,
        "Full Day Leaves": salary.deduction.fullDayleaves.deductionAmount,
      },
      {
        [salary.salary.extraAllowances?.[0]?.group?.name ?? 0]:
          salary.salary.extraAllowances?.[0]?.amount ?? 0,
        "Half Day Leaves": salary.deduction.halfDayleaves.deductionAmount,
      },
      {
        [salary.salary.extraAllowances?.[1]?.group?.name ?? 0]:
          salary.salary.extraAllowances?.[1]?.amount ?? 0,
        "Missing Attendances":
          salary.deduction.missingAttendance.deductionAmount,
      },
      ...salary.salary.extraAllowances.slice(2).map((itm) => {
        return {
          0: 0,
          [itm.group.name]: itm.amount,
        };
      }),
    ];

    salary.totalDeduction =
      salary.deduction.fullDayleaves.deductionAmount +
      salary.deduction.halfDayleaves.deductionAmount +
      salary.deduction.missingAttendance.deductionAmount;
    salary.totalEarning =
      salary.salary.base +
      salary.salary.extraAllowances.reduce((acc, itm) => itm.amount + acc, 0);

    salary.generatedAt = dayjs().format("DD/MM/YYYY hh:mm A");

    filepath = path.resolve(__dirname, "./salary.ejs");
    const html = await ejs.renderFile(filepath, { salary }, { async: true });
    const browser = await puppeteer.launch();
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "domcontentloaded" });
    const pdfBuffer = await page.pdf({ format: "A4", printBackground: true });
    await browser.close();

    res.set({
      "Content-Type": "application/pdf",
      "Content-Length": pdfBuffer.length,
      "Content-Disposition": `attachment; filename=slip-${salary._id?.toString()}.pdf`,
    });
    res.end(pdfBuffer);
  } catch (err) {
    console.error("Error download salary: ", err);
    res.status(500).json({ message: "Error: " + err.message });
  }
};

// calculate P&L
const getPnLOverview = async (duration) => {
  try {
    const startDate = dayjs();
    let endDate;

    switch (duration?.toLowerCase()) {
      case "weekly":
        endDate = startDate.subtract(7, "day");
        break;
      case "monthly":
        endDate = startDate.subtract(30, "day");
        break;
      case "quarterly":
        endDate = startDate.subtract(3, "month");
        break;
      case "half-yearly":
        endDate = startDate.subtract(6, "month");
        break;
      case "yearly":
        endDate = startDate.subtract(12, "month");
        break;
      default:
        return res.status(400).json({ error: "Invalid duration" });
    }

    const [bookings, teamIncentives, individualIncentives, salaries] =
      await Promise.all([
        Booking.find({
          createdAt: {
            $gte: endDate.toDate(),
            $lte: startDate.toDate(),
          },
        }).select("commission clientLoyalty brokerReferral"),
        TeamIncentive.find({
          createdAt: {
            $gte: endDate.toDate(),
            $lte: startDate.toDate(),
          },
        }).select("incentiveAmount, status"),
        Incentive.find({
          createdAt: {
            $gte: endDate.toDate(),
            $lte: startDate.toDate(),
          },
        }).select("paidIncentive totalIncentive"),
        Salary.find({
          createdAt: {
            $gte: endDate.toDate(),
            $lte: startDate.toDate(),
          },
        }).select("total"),
      ]);

    const revenue = bookings.reduce((acc, doc) => {
      const netRevenue =
        (doc?.commission || 0) -
        (doc?.clientLoyalty || 0) -
        (doc?.brokerReferral || 0);
      return acc + netRevenue;
    }, 0);

    let paidteamIncentive = 0;
    let unpaidteamIncentive = 0;

    teamIncentives.forEach((itm) => {
      if (itm.status === "in_progress") {
        unpaidteamIncentive += itm?.incentiveAmount ?? 0;
      } else {
        paidteamIncentive += itm?.incentiveAmount ?? 0;
      }
    });

    // individual incentive
    // paid & unpaid
    let paidIndividualIncentive = 0;
    let unpaidIndividualIncentive = 0;

    individualIncentives.forEach((itm) => {
      paidIndividualIncentive += itm?.paidIncentive ?? 0;
      unpaidIndividualIncentive +=
        (itm?.totalIncentive ?? 0) - (itm?.paidIncentive ?? 0);
    });

    // salary
    // paid & unpaid
    let paidSalary = 0;
    let unpaidSalary = 0;

    salaries.forEach((itm) => {
      if (itm.status !== "Paid") {
        unpaidSalary += itm?.total ?? 0;
      } else {
        paidSalary += itm?.total ?? 0;
      }
    });

    return {
      totalRevenue: Math.floor(revenue),
      totalPaid: Math.floor(
        paidIndividualIncentive + paidSalary + paidteamIncentive
      ),
      totalUnpaid: Math.floor(
        unpaidIndividualIncentive + unpaidSalary + unpaidteamIncentive
      ),
    };
  } catch (error) {
    console.error("PnL Overview Error:", error);
    throw error;
  }
};

const generateIntervals = (duration) => {
  const today = dayjs();
  let units = [];
  switch (duration) {
    case "weekly":
      for (let i = 6; i >= 0; i--) {
        const date = today.subtract(i, "day");
        units.push({
          label: date.format("DD MMM"),
          start: date.startOf("day").toDate(),
          end: date.endOf("day").toDate(),
        });
      }
      break;
    case "monthly":
    case "quarterly":
    case "half-yearly":
    case "yearly":
      const monthCount = {
        monthly: 1,
        quarterly: 3,
        "half-yearly": 6,
        yearly: 12,
      }[duration];
      for (let i = monthCount - 1; i >= 0; i--) {
        const date = today.subtract(i, "month");
        units.push({
          label: date.format("MMM YYYY"),
          start: date.startOf("month").toDate(),
          end: date.endOf("month").toDate(),
        });
      }
      break;
    default:
      throw new Error("Invalid duration");
  }
  return units;
};

const getPnL = async (duration) => {
  try {
    const durationKey = duration.toLowerCase();
    const intervals = generateIntervals(durationKey);

    const results = [];

    for (const interval of intervals) {
      const [bookings, teamIncentives, expenses, individualIncentives] =
        await Promise.all([
          Booking.find({
            createdAt: { $gte: interval.start, $lte: interval.end },
          }).select("commission clientLoyalty brokerReferral teamSnapshot"),
          TeamIncentive.find({
            // userId: { $in: srManagers },
            // status: { $ne: "in_progress" }
            createdAt: { $gte: interval.start, $lte: interval.end },
          }).select("incentiveAmount"),
          Expense.aggregate([
            {
              $lookup: {
                from: "categories",
                localField: "expenseCategory",
                foreignField: "_id",
                as: "expenseCategory",
              },
            },
            {
              $unwind: {
                path: "$expenseCategory",
                preserveNullAndEmptyArrays: true,
              },
            },
            {
              $lookup: {
                from: "categories",
                localField: "expenseSubCategory",
                foreignField: "_id",
                as: "expenseSubCategory",
              },
            },
            {
              $unwind: {
                path: "$expenseSubCategory",
                preserveNullAndEmptyArrays: true,
              },
            },
            {
              $match: {
                $or: [
                  { "expenseCategory.CategoryName": { $not: /general/i } },
                  { "expenseSubCategory.CategoryName": { $not: /general/i } },
                ],
                expenseDate: {
                  $gte: interval.start,
                  $lte: interval.end,
                },
                // $or: [
                //   { "responsiblePerson._id": { $in: srManagers } },
                //   { "team._id": { $in: teams } }
                // ]
              },
            },
          ]),
          Incentive.find({
            createdAt: { $gte: interval.start, $lte: interval.end },
          }).select("totalIncentive"),
        ]);

      const revenue = bookings.reduce((acc, doc) => {
        const netRevenue =
          (doc?.commission || 0) -
          (doc?.clientLoyalty || 0) -
          (doc?.brokerReferral || 0);
        return acc + netRevenue;
      }, 0);
      const totalTeamIncentive = teamIncentives.reduce(
        (acc, doc) => acc + (doc?.incentiveAmount || 0),
        0
      );
      const totalExpense = expenses.reduce(
        (acc, itm) => acc + (itm?.expenseAmount || 0),
        0
      );
      const totalIndividualIncentive = individualIncentives.reduce(
        (acc, doc) => acc + (doc?.totalIncentive || 0),
        0
      );

      const profit = Math.floor(
        revenue - (totalExpense - totalTeamIncentive - totalIndividualIncentive)
      );
      results.push({
        label: interval.label,
        revenue: Math.floor(revenue),
        expense: Math.floor(totalExpense),
        teamIncentive: Math.floor(totalTeamIncentive),
        individualIncentive: Math.floor(totalIndividualIncentive),
        loss: Math.floor(
          totalExpense + totalTeamIncentive + totalIndividualIncentive
        ),
        profit: profit < 0 ? 0 : profit,
      });
    }

    return { duration: durationKey, data: results };
  } catch (err) {
    console.error("PnL error:", err);
    throw err;
  }
};

const getPnLAndOverview = async (req, res) => {
  const { duration = "yearly" } = req.params; // weekly, monthly, quarterly, half-yearly, yearly
  try {
    const PnLPromise = getPnL(duration);
    const PnLoverviewPromise = getPnLOverview(duration);
    const results = await Promise.all([PnLPromise, PnLoverviewPromise]);
    res.status(200).json({
      message: "PnL fetched successfully",
      ...results[0],
      ...results[1],
    });
  } catch (err) {
    console.error("PnL error:", err);
    res.status(500).json({ message: "Internal Server Error" });
  }
};



// get my off days
const calculateOffDays = async (userId, startDate = '', endDate = '') => {
  // console.log("calc-started")
  let start, end;
  if (startDate && endDate) {
    start = dayjs.tz(startDate, "Asia/Dubai").startOf("day");
    end = dayjs.tz(endDate, "Asia/Dubai").endOf("day");
  } else {
    // Fallback to a wide range if no dates are given
    start = dayjs.tz("2025-01-01", "Asia/Dubai").startOf("day");
    end = dayjs().tz("Asia/Dubai").endOf("day");
  }

  const user = await User.findById(userId)
    .populate("department")
    .populate({
      path: "shift.detail",
      strictPopulate: false,
    })

  const deptName = user?.department?.name?.toLowerCase();

  const department = await Department.findById(user?.department?._id)
    .populate({
      path: "shift.detail",
      strictPopulate: false,
    })

  let effectiveOffDays = user?.offDays?.type
    ? user?.offDays
    : department?.offDays;

  const excludedHolidayIds = new Set([
    ...(user?.excludedHolidays || []).map((h) => h.toString()),
    ...(department?.excludedHolidays || []).map((h) => h.toString()),
  ]);

  const customHolidayMap = new Map();
  (department?.customHolidays || []).forEach((h) => {
    if (!excludedHolidayIds.has(h.holiday.toString())) {
      customHolidayMap.set(h.holiday.toString(), h);
    }
  });

  (user?.customHolidays || []).forEach((h) => {
    if (!excludedHolidayIds.has(h.holiday.toString())) {
      customHolidayMap.set(h.holiday.toString(), h); // override department if exists
    }
  });

  const holidays = await Holiday.find({
    startDate: { $lte: end.toDate() },
    endDate: { $gte: start.toDate() },
  });

  let days = [];
  for (let d = start.clone(); d.isSameOrBefore(end); d = d.add(1, "day")) {
    days.push({
      date: d,
      isOffDay: false,
      isHoliday: false,
      isOnLeave: false,
      isWorkingDay: true,
    });
  }

  if (!effectiveOffDays) {
    if (deptName?.includes("sales")) {
      effectiveOffDays = {
        type: "every",
        days: ["Monday"]
      }
    } else if (deptName?.includes("support")) {
      effectiveOffDays = {
        type: "every",
        days: ["Sunday"]
      }
    }
  }

  // Apply offDays
  if (effectiveOffDays?.type === "every") {
    days.forEach((day) => {
      if (effectiveOffDays.days.includes(day.date.format("dddd"))) {
        day.isOffDay = true;
        day.isWorkingDay = false;
      }
    });
  } else if (effectiveOffDays?.type === "custom") {
    effectiveOffDays.customDays.forEach(({ week, day }) => {
      const matchingDays = days.filter(d => d.date.format("dddd") === day);
      let targetIndex = -1;
      if (week === "Last") {
        targetIndex = matchingDays.length - 1;
      } else {
        const weekNumberMap = {
          "1st": 0,
          "2nd": 1,
          "3rd": 2,
          "4th": 3,
        };
        targetIndex = weekNumberMap[week];
      }
      // Mark the matched day as off
      const targetDay = matchingDays[targetIndex];
      if (targetDay) {
        targetDay.isOffDay = true;
        targetDay.isWorkingDay = false;
      }
    });
  }

  // Apply holidays
  holidays.forEach((holiday) => {
    if (excludedHolidayIds.has(holiday._id.toString())) return;
    const custom = customHolidayMap.get(holiday._id.toString());
    const hStart = dayjs(custom?.changedStartDate || holiday.startDate);
    const hEnd = dayjs(custom?.changedEndDate || holiday.endDate);

    for (let d = hStart.clone(); d.isSameOrBefore(hEnd); d = d.add(1, "day")) {
      const match = days.find((m) => m.date.isSame(d, "day"));
      if (match) {
        match.isHoliday = true;
        match.isWorkingDay = false;
      }
    }
  });

  const leaves = await Leave.find({
    user: userId,
    startDate: { $lte: end.toDate() },
    endDate: { $gte: start.toDate() },
    status: "approved",
  });

  // apply leaves
  leaves.forEach((leave) => {
    const lStart = dayjs(leave?.startDate);
    const lEnd = dayjs(leave?.endDate);
    for (let d = lStart.clone(); d.isSameOrBefore(lEnd); d = d.add(1, "day")) {
      const match = days.find((m) => m.date.isSame(d, "day"));
      if (match) {
        match.isOnLeave = true;
        match.isWorkingDay = false;
      }
    }
  });
  // console.log("calc-ended")
  return days.filter(d => !d.isWorkingDay).map(d => d.date.toDate());
};

module.exports = {
  reCalculateSalary,
  calculateSalary,
  getSalarybyId,
  getAllSalaries,
  updateSalaryStatus,
  downloadSalarySlip,
  getPnLAndOverview,
  calculateOffDays,
};
