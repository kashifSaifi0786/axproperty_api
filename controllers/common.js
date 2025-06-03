const User = require("../model/user");
const Team = require("../model/team");
const mongoose = require("mongoose");
const { dayjs } = require("../utils/commonMethod");
const isSameOrAfter = require("dayjs/plugin/isSameOrAfter");

dayjs.extend(isSameOrAfter);

let teamQuery = [
  { $unwind: "$allIds" },
  {
    $match: {
      allIds: { $ne: null },
    },
  },
  { $group: { _id: null, idArray: { $addToSet: "$allIds" } } },
  { $project: { _id: 0, idArray: 1 } },
];

const getTeamUsers = async (user) => {
  try {
    if (user.role === "sup_admin" || user.role === "sub_admin") {
      return [];
    } else if (user.role === "sr_manager") {
      const filter = await Team.aggregate([
        {
          $match: {
            srManager: new mongoose.Types.ObjectId(user._id),
          },
        },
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
        ...teamQuery,
      ]);

      return filter.length > 0
        ? [...filter[0].idArray, new mongoose.Types.ObjectId(user?._id)]
        : [];
    } else if (user.role === "manager") {
      const filter = await Team.aggregate([
        {
          $match: {
            manager: new mongoose.Types.ObjectId(user._id),
          },
        },
        {
          $project: {
            allIds: {
              $setUnion: [["$assistantManager"], ["$teamLead"], "$agents"],
            },
          },
        },
        ...teamQuery,
      ]);

      return filter.length > 0
        ? [...filter[0].idArray, new mongoose.Types.ObjectId(user?._id)]
        : [];
    } else if (user.role === "assistant_manager") {
      const filter = await Team.aggregate([
        {
          $match: {
            assistantManager: new mongoose.Types.ObjectId(user._id),
          },
        },
        {
          $project: {
            allIds: {
              $setUnion: [["$teamLead"], "$agents"],
            },
          },
        },
        ...teamQuery,
      ]);

      return filter.length > 0
        ? [...filter[0].idArray, new mongoose.Types.ObjectId(user?._id)]
        : [];
    } else if (user.role === "team_lead") {
      const filter = await Team.aggregate([
        {
          $match: {
            teamLead: new mongoose.Types.ObjectId(user._id),
          },
        },
        {
          $project: {
            allIds: {
              $setUnion: ["$agents"],
            },
          },
        },
        ...teamQuery,
      ]);

      return filter.length > 0
        ? [...filter[0].idArray, new mongoose.Types.ObjectId(user?._id)]
        : [];
    } else {
      return [new mongoose.Types.ObjectId(user._id)];
    }
  } catch (err) {
    return [];
  }
};

const checkInTeam = async (user, id) => {
  try {
    if (user.role === "sr_manager") {
      const team = await Team.findOne({
        srManager: user._id,
        $or: [
          { srManager: id },
          { manager: id },
          { assistantManager: id },
          { teamLead: id },
          {
            agents: {
              $in: [id],
            },
          },
        ],
      });

      return team ? [id] : [];
    } else if (user.role === "manager") {
      const team = await Team.findOne({
        manager: user._id,
        $or: [
          { manager: id },
          { assistantManager: id },
          { teamLead: id },
          {
            agents: {
              $in: [id],
            },
          },
        ],
      });

      return team ? [id] : [];
    } else if (user.role === "assistant_manager") {
      const team = await Team.findOne({
        assistantManager: user._id,
        $or: [
          { assistantManager: id },
          { teamLead: id },
          {
            agents: {
              $in: [id],
            },
          },
        ],
      });

      return team ? [id] : [];
    } else if (user.role === "team_lead") {
      const team = await Team.findOne({
        teamLead: user._id,
        $or: [
          { teamLead: id },
          {
            agents: {
              $in: [id],
            },
          },
        ],
      });

      return team ? [id] : [];
    } else {
      return [user._id];
    }
  } catch (err) {
    return [];
  }
};

const populateAgentInfo = async (agents = [], agentIds = []) => {
  const agentDetails = await User.find({ _id: { $in: agentIds } }).select(
    "name role lastName"
  );
  const agentMap = agentDetails.reduce((acc, agent) => {
    acc[agent._id] = agent;
    return acc;
  }, {});
  return agents.map((agent) => ({
    ...agent,
    name: agentMap[agent._id?.toString()]?.name || "",
    role: agentMap[agent._id?.toString()]?.role || "",
    lastName: agentMap[agent._id?.toString()]?.lastName || "",
  }));
};

// const calculateLeaves = async (user) => {
//   const now = dayjs(); // Current date
//   const dateOfJoining = dayjs(user.dateOfJoining); // Employee's joining date
//   const probationEnd = dateOfJoining.add(6, "month"); // Probation end is 6 months after joining

//   // Check if probation is completed
//   if (now.isBefore(probationEnd)) {
//     return { message: "Employee is still under probation" };
//   }

//   // Calculate months since probation ended
//   const monthsSinceProbation = now.diff(probationEnd, "month");
//   let accruedLeaves = monthsSinceProbation * 2.5; // 2.5 days leave per month

//   // Annual reset logic: Reset leaves on the probation anniversary date every year
//   const lastReset = dayjs(user.lastLeaveCredit || probationEnd);
//   const nextResetDate = lastReset.add(1, "year");

//   if (now.isAfter(nextResetDate)) {
//     // Reset the leave balance and used leaves
//     user.totalLeaves = 0;
//     user.usedLeaves = 0;
//     user.lastLeaveCredit = now.toDate(); // Update last reset date

//     // Add the newly accrued leaves for the current year, deduct advance leaves
//     if (user.advanceLeaves > 0) {
//       if (user.advanceLeaves <= accruedLeaves) {
//         accruedLeaves -= user.advanceLeaves;
//         user.advanceLeaves = 0; // Clear advance leaves if fully deducted
//       } else {
//         user.advanceLeaves -= accruedLeaves;
//         accruedLeaves = 0; // No new leaves this month due to remaining advance leave balance
//       }
//     }

//     user.totalLeaves = accruedLeaves; // Update total leaves after deduction
//   } else {
//     // Monthly leave accrual logic (outside of reset period)
//     if (user.advanceLeaves > 0) {
//       if (user.advanceLeaves <= accruedLeaves) {
//         accruedLeaves -= user.advanceLeaves;
//         user.advanceLeaves = 0; // Clear advance leaves if fully deducted
//       } else {
//         user.advanceLeaves -= accruedLeaves;
//         accruedLeaves = 0; // No new leaves due to remaining advance leave balance
//       }
//     }

//     user.totalLeaves += accruedLeaves; // Add accrued leaves to the total
//   }

//   await user.save(); // Save the updated user data
//   return {
//     message: "Leaves updated successfully",
//     totalLeaves: user.totalLeaves,
//   };
// };

// calculateLeaves function example

// const calculateLeaves = async (userId, creditedAdvanceLeave = false) => {
//   const user = await User.findById(userId);

//   if (!user) {
//     throw new Error("User not found");
//   }

//   const now = dayjs(); // Current date
//   const dateOfJoining = dayjs(user.dateOfJoining);
//   const probationEnd = dateOfJoining.add(6, "month"); // Probation ends 6 months after joining

//   // Check if the employee is still within probation
//   if (now.isBefore(probationEnd)) {
//     return { message: "Employee is still under probation" };
//   }

//   // Calculate the number of full months since the end of probation
//   let monthsSinceProbation = now.diff(probationEnd, "month", true); // Include fractional months
//   monthsSinceProbation = Math.floor(monthsSinceProbation); // Accrue only for full months

//   // Accrue leaves only if at least one full month has passed
//   let accruedLeaves =
//     monthsSinceProbation > 0 ? monthsSinceProbation * 2.5 : 1 * 2.5;

//   // Annual reset logic based on probation anniversary
//   const yearsSinceProbationEnd = now.diff(probationEnd, "year");
//   const nextResetDate = probationEnd.add(yearsSinceProbationEnd, "year"); // Reset on annual anniversary

//   let resetOccurred = false;

//   // Reset leaves on the exact anniversary of the probation end
//   console.log("month", monthsSinceProbation);
//   console.log(
//     "check",
//     now.isSame(nextResetDate, "day") && !monthsSinceProbation
//   );
//   if (now.isSame(nextResetDate, "day") && monthsSinceProbation) {
//     user.totalLeaves = 0;
//     user.usedLeaves = 0;
//     resetOccurred = true; // Mark that reset occurred
//   }

//   // Only accrue leaves if reset did not occur
//   if (!resetOccurred) {
//     // Deduct advance leaves first (not during reset)
//     if (user.advanceLeaves > 0) {
//       if (user.advanceLeaves <= accruedLeaves) {
//         accruedLeaves -= user.advanceLeaves;
//         user.advanceLeaves = 0;
//       } else {
//         user.advanceLeaves -= accruedLeaves;
//         accruedLeaves = 0;
//       }
//     }

//     // Ensure total leaves can't go negative, even after reset
//     user.totalLeaves = Math.max(user.totalLeaves + accruedLeaves, 0);
//   }

//   // If advance leaves were credited by a super admin, update lastLeaveCredit
//   if (creditedAdvanceLeave) {
//     user.lastLeaveCredit = now.toDate();
//   }

//   // Save changes to the user
//   await user.save();

//   // Return the correct message based on whether reset occurred
//   if (resetOccurred) {
//     return { message: "Leaves updated successfully with annual reset." };
//   }

//   return { message: "Leaves updated successfully" };
// };

// const calculateLeaves = async (userId, creditedAdvanceLeave = false) => {
//   const user = await User.findById(userId);

//   if (!user) {
//     throw new Error("User not found");
//   }

//   const now = dayjs(); // Current date
//   const dateOfJoining = dayjs(user.dateOfJoining);
//   const probationEnd = dateOfJoining.add(6, "month"); // Probation ends 6 months after joining

//   // Check if the employee is still within probation
//   if (now.isBefore(probationEnd)) {
//     return { message: "Employee is still under probation" };
//   }

//   // Calculate the number of full months since the end of probation
//   let monthsSinceProbation = now.diff(probationEnd, "month", true); // Include fractional months
//   monthsSinceProbation = Math.floor(monthsSinceProbation); // Accrue only for full months

//   // Annual reset logic based on probation anniversary
//   const yearsSinceProbationEnd = now.diff(probationEnd, "year");
//   const nextResetDate = probationEnd.add(yearsSinceProbationEnd, "year"); // Reset on annual anniversary

//   let resetOccurred = false;

//   // Check if the reset has already happened this year
//   console.log("month", monthsSinceProbation);
//   console.log(
//     "check",
//     now.isSame(nextResetDate, "day") && !monthsSinceProbation
//   );
//   if (now.isSame(nextResetDate, "day") && monthsSinceProbation) {
//     if (!user.lastResetDate || !dayjs(user.lastResetDate).isSame(now, "year")) {
//       // Perform reset if it hasn't happened this year
//       user.totalLeaves = 0;
//       user.usedLeaves = 0;
//       user.lastResetDate = now.toDate();
//       resetOccurred = true;
//     }
//   }

//   console.log(user);
//   console.log(!resetOccurred);
//   console.log(user.lastAccrualDate);
//   console.log(now.diff(dayjs(user.lastAccrualDate), "month") === 0);
//   // If leaves are already up to date (last accrual was in the current month), skip accrual and reset
//   if (
//     !resetOccurred &&
//     user.lastAccrualDate &&
//     now.diff(dayjs(user.lastAccrualDate), "month") === 0
//   ) {
//     return { message: "No leaves accrued, already up to date." };
//   }

//   // Accrue leaves only if reset did not occur
//   if (!resetOccurred) {
//     let accruedLeaves =
//       monthsSinceProbation > 0 ? monthsSinceProbation * 2.5 : 1 * 2.5;

//     // Deduct advance leaves if necessary
//     if (user.advanceLeaves > 0) {
//       if (user.advanceLeaves <= accruedLeaves) {
//         accruedLeaves -= user.advanceLeaves;
//         user.advanceLeaves = 0;
//       } else {
//         user.advanceLeaves -= accruedLeaves;
//         accruedLeaves = 0;
//       }
//     }

//     // Ensure total leaves can't go negative, even after reset
//     user.totalLeaves = Math.max(user.totalLeaves + accruedLeaves, 0);
//     user.lastAccrualDate = now.toDate(); // Update last accrual date
//   }

//   // Save changes to the user
//   await user.save();

//   // Return the correct message based on whether reset occurred
//   if (resetOccurred) {
//     return { message: "Leaves updated successfully with annual reset." };
//   }

//   return { message: "Leaves updated successfully" };
// };

// const calculateLeaves = async (userId, creditedAdvanceLeave = false) => {
//   const user = await User.findById(userId);
//   let probationTime = 6;

//   if (!user) {
//     throw new Error("User not found");
//   }

//   console.log("name", user.name);
//   console.log("lastName", user.lastName);
//   console.log("lastName", user.email);

//   const now = dayjs().set("date", 1); // Current date
//   const dateOfJoining = dayjs(user.dateOfJoining);
//   const probationEnd = dateOfJoining.add(probationTime, "month"); // Probation ends 6 months after joining
//   const probationEndMonthStart = dayjs(probationEnd).set("date", 1);
//   const thisYearsAnniversary = dayjs(probationEnd).year(now.year());

//   const monthStartForAnniversary =
//     now.diff(probationEnd, "month") > 12
//       ? thisYearsAnniversary.set("date", 1)
//       : probationEndMonthStart;

//   // Check if the employee is still within probation
//   if (now.isBefore(probationEnd)) {
//     return { message: "Employee is still under probation" };
//   }

//   // Annual reset on joining date anniversary

//   // Calculate the correct anniversary date (this year or next)
//   const anniversaryDate = now.isAfter(thisYearsAnniversary)
//     ? thisYearsAnniversary.add(1, "year") // Use next year's anniversary if this year's has passed
//     : thisYearsAnniversary;

//   //annual reset
//   if (
//     (now.isSame(anniversaryDate, "day") || now.isAfter(anniversaryDate)) && // Check if today is the anniversary or past the anniversary
//     !dayjs(user.lastResetDate).isSame(anniversaryDate, "year") // Reset if it hasn't been done this year
//   ) {
//     console.log("annual reset");
//     // Perform the reset
//     user.totalLeaves = 2.5; // Reset to 2.5 leaves after the reset
//     user.usedLeaves = 0; // Reset used leaves
//     user.lastResetDate = now.toDate(); // Set the last reset date to today
//     user.lastAccrualDate = now.toDate();

//     await user.save();

//     return { message: "Leaves reset for new cycle." };
//   }

//   // Check for missed months accrual (happens before monthly accrual)
//   const missedMonths =
//     now.diff(dayjs(user.lastAccrualDate || monthStartForAnniversary), "month") +
//     1;

//   if (missedMonths > 1) {
//     console.log(probationEnd.toDate().toLocaleString());
//     console.log(monthStartForAnniversary.toDate().toLocaleString());
//     console.log("missed months: ", missedMonths);
//     console.log(
//       "month start: ",
//       monthStartForAnniversary.toDate().toLocaleString()
//     );
//     const leavesToAccrue = missedMonths * 2.5;
//     user.totalLeaves += leavesToAccrue;
//     user.lastAccrualDate = now.toDate();
//     await user.save();
//     return { message: `${leavesToAccrue} leaves accrued for missed months.` };
//   }

//   // First accrual on probation end date
//   if (
//     now.isSame(probationEnd, "day") &&
//     (!user.lastAccrualDate || now.isAfter(user.lastAccrualDate))
//   ) {
//     console.log(now.isSame(probationEnd, "day"));
//     user.totalLeaves += 2.5;
//     user.lastAccrualDate = now.toDate();
//     await user.save();
//     return { message: "Leaves accrued successfully after probation." };
//   }

//   // Monthly accrual happens on the 1st of each month after probation ends
//   if (now.isSame(now.startOf("month"), "day") && now.isAfter(probationEnd)) {
//     const nextAccrualDate = dayjs(user.lastAccrualDate || probationEnd)
//       .add(1, "month")
//       .startOf("month");
//     console.log("1st month each");

//     // Accrue 2.5 leaves if a full month has passed since the last accrual
//     if (!user.lastAccrualDate || now.isSameOrAfter(nextAccrualDate)) {
//       user.totalLeaves += 2.5;
//       user.lastAccrualDate = now.toDate();
//       console.log("fulll month passed");

//       // Deduct advance leaves, if any
//       if (user.usedAdvanceLeaves > 0) {
//         const leavesToDeduct = Math.min(user.usedAdvanceLeaves, 2.5);
//         user.totalLeaves -= leavesToDeduct;
//         user.advanceLeaves -= leavesToDeduct;
//       }

//       await user.save();
//       return {
//         message: "Leaves accrued successfully and advance leaves deducted.",
//       };
//     }
//   }

//   return { message: "No leaves accrued, already up to date." };
// };

const calculateLeaves = async (userId, creditedAdvanceLeave = false) => {
  try {
    const user = await User.findById(userId);
    let probationTime = 6;
    let leavePerDay = 2.5;

    if (!user) {
      throw new Error("User not found");
    }

    const now = dayjs();
    const joiningDate = dayjs(user.dateOfJoining);
    const thisMonthStart = now.startOf("month");
    const probationEnd = joiningDate.add(probationTime, "month");
    const monthStartForProbationEnd = probationEnd.startOf("month");
    const thisYearsAnniversary = monthStartForProbationEnd.year(dayjs().year());
    const consideringAnniversary = thisYearsAnniversary.isAfter(now)
      ? thisYearsAnniversary.subtract(1, "year")
      : thisYearsAnniversary;

    console.log("user:", user.name + " ", user.lastName);
    console.log("joining:", joiningDate.toDate().toLocaleString());
    console.log("probation:", probationEnd.toDate().toLocaleString());
    console.log("total leaves:", user.totalLeaves);

    if (now.isBefore(probationEnd)) {
      console.log("return");
      return { message: "Employee is still under probation" };
    }

    const monthDiff = now.diff(consideringAnniversary, "month") + 1;

    const convertedNumber = convertNumber(monthDiff);
    console.log("diff", monthDiff);
    console.log("convert", convertedNumber);
    const lastAccrue = dayjs(user.lastAccrualDate);

    if (user.lastAccrualDate && lastAccrue.isSameOrAfter(thisMonthStart)) {
      console.log("Leaves already up to date");
      return;
    }

    // if (!user.lastAccrualDate || !lastAccrue.isSameOrAfter(thisMonthStart)) {
    console.log("in");
    // user.totalLeaves = convertedNumber * leavePerDay;
    user.totalLeaves = user.totalLeaves + leavePerDay;

    //leave reset or add
    //Previous logic changed by new policy
    // if (convertedNumber === 1 ) {

    // December reset leaves, on january leaves become 2.5 (New Login)

    if (dayjs().month() === 0) {
      console.log("first month");

      user.totalLeaves = leavePerDay;
      user.usedLeaves = 0;
      user.usedAdvanceLeaves = 0;
      user.advanceLeaves = 0;

      user.lastResetDate = now.toDate();
      user.lastAccrualDate = now.toDate();
    } else {
      //other leave logic
      console.log("other month");
      // Deduct advance leaves, if any
      if (user.usedAdvanceLeaves > 0) {
        console.log("advance leave deduct");
        const leavesToDeduct = Math.min(user.usedAdvanceLeaves, 2.5);

        user.usedLeaves += leavesToDeduct;
        user.advanceLeaves -= leavesToDeduct;
        user.usedAdvanceLeaves -= leavesToDeduct;
      }
      user.lastAccrualDate = now.toDate();
    }
    // }

    // console.log("total leaves", user.totalLeaves);
    console.log("total leaves new:", user.totalLeaves);
    await user.save();
  } catch (err) {
    console.log("err accrue leaves", err);
  }
};

function convertNumber(num) {
  return ((num - 1) % 12) + 1;
}

module.exports = {
  getTeamUsers,
  checkInTeam,
  populateAgentInfo,
  calculateLeaves,
};
