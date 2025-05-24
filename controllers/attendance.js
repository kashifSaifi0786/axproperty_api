const User = require("../model/user");
const Att = require("../model/hrms/attendance");
const Leave = require("../model/hrms/leaves");
const { ToIsoTime, dayjs } = require("../utils/commonMethod");
// const dayjs = require("dayjs");
const axios = require("axios");
const utc = require("dayjs/plugin/utc");
const timezone = require("dayjs/plugin/timezone");

//timezone update
dayjs.extend(utc);
dayjs.extend(timezone);

// const updateAttData = async () => {
//   const today = dayjs();
//   if (today.day() === 0 || today.day() === 6) return;
//   //   const startDate = dayjs(new Date()).startOf("day").toDate();

//   // await Att.deleteMany({
//   //   createdAt: {
//   //       $gte: startDate
//   //   }
//   // })

//   // return;
//   try {
//     const users = await User.find().select("-notifications -password");

//     const startDate = dayjs(new Date()).startOf("day").toDate();
//     const startDateDate = new Date(today).toISOString().split("T")[0];
//     const endDateDate = new Date(today.add(1, "day"))
//       .toISOString()
//       .split("T")[0];

//     const token = await getJWTToken();

//     await Promise.all(
//       users.map(async (us) => {
//         if (us.empCode && us.empCode.length > 0) {
//           //check for leave
//           const leave = await Leave.findOne({
//             user: us._id,
//             status: "approved",
//             startDate: { $lte: new Date() },
//             endDate: { $gte: new Date() },
//           });
//           if (!leave) {
//             const { data: result } = await axios.get(
//               `${process.env["PUNCH_URL"]}/iclock/api/transctions/?page_size=100&emp_code=${us.empCode}&start_time=${startDateDate}&end_time=${endDateDate}`,
//               {
//                 headers: {
//                   Authorization: `JWT ${token}`,
//                 },
//               }
//             );
//             let dataLength = result?.data?.length;

//             //logic for absent
//             if (dataLength === 0) {
//               const att = await Att.findOne({
//                 user: us._id,
//                 createdAt: {
//                   $gte: startDate,
//                 },
//               });
//               if (!att) {
//                 const newAtt = new Att({
//                   user: us._id,
//                   status: "absent",
//                   name: us.name,
//                   lastName: us.lastName,
//                   role: us.role,
//                   email: us.email,
//                   mobile: us.mobile,
//                 });

//                 await newAtt.save();
//               }
//             }

//             //logic for present
//             if (dataLength > 0) {
//               let att = await Att.findOne({
//                 user: us._id,
//                 createdAt: {
//                   $gte: startDate,
//                 },
//               });

//               if (!att) {
//                 // If att doesn't exist, create a new document
//                 att = new Att({
//                   user: us._id,
//                   name: us.name,
//                   lastName: us.lastName,
//                   role: us.role,
//                   email: us.email,
//                   mobile: us.mobile,
//                 });
//               }

//               let firstPunch = result.data[0];
//               let lastPunch =
//                 dataLength > 1 ? result.data[dataLength - 1] : null;

//               if (att.punchedInType !== "remote") {
//                 let IsoTime = ToIsoTime(firstPunch.punch_time);
//                 let punchInHour = IsoTime.hour();

//                 att.punchedInType = "office";
//                 att.punchedIn = IsoTime.toISOString();
//                 att.status =
//                   att.status === "halfDay" || punchInHour >= 11
//                     ? "halfDay"
//                     : "present";
//               }
//               if (
//                 lastPunch &&
//                 !["leave", "remote"].includes(att.punchedOutType)
//               ) {
//                 let IsoTime = ToIsoTime(lastPunch.punch_time);
//                 let punchOutHour = IsoTime.hour();

//                 att.punchedOut = IsoTime.toISOString();
//                 att.punchedOutType = "office";

//                 // if (att.status === "present") {
//                 att.status = punchOutHour < 18 ? "halfDay" : "present";
//                 // }
//               }

//               await att.save();
//             }
//           } else {
//             //logic for leave
//             const att = await Att.findOne({
//               user: us._id,
//               createdAt: {
//                 $gte: startDate,
//               },
//             });

//             if (!att) {
//               const newAtt = new Att({
//                 status: "leave",
//                 user: us._id,
//                 name: us.name,
//                 lastName: us.lastName,
//                 role: us.role,
//                 email: us.email,
//                 mobile: us.mobile,
//               });

//               await newAtt.save();
//             }
//           }
//         }
//       })
//     );
//   } catch (err) {
//     console.log(err);
//   }
// };

const deleteTodayAtt = async () => {
  const startDate = dayjs(new Date()).tz("Asia/Dubai").startOf("day").toDate();
  console.log("Resetting Attendance");
  console.log("resetting time", startDate.toLocaleString());
  console.log("local time", new Date().toLocaleString());

  await Att.deleteMany({
    createdAt: {
      $gte: startDate,
    },
  });
};

const updateAttData = async () => {
  const today = dayjs().tz("Asia/Dubai").toDate();
  const tomorrow = dayjs().tz("Asia/Dubai").add(1, "day").toDate();
  // if (today.day() === 0 || today.day() === 6) return;
  //   const startDate = dayjs(new Date()).startOf("day").toDate();

  // await Att.deleteMany({
  //   createdAt: {
  //       $gte: startDate
  //   }
  // })

  // deleteTodayAtt()
  // return;
  try {
    const users = await User.find({
      empCode: { $ne: "", $exists: true },
      activeStatus: "onboard",
    }).select("-notifications -password -hrmsNotifications");

    const startDate = dayjs(new Date())
      .tz("Asia/Dubai")
      .startOf("day")
      .toDate();
    // const startDateDate = new Date(today).toISOString().split("T")[0];
    const startDateDate = `${today.getFullYear()}-${
      today.getMonth() + 1
    }-${today.getDate()}`;
    const endDateDate = `${tomorrow.getFullYear()}-${
      tomorrow.getMonth() + 1
    }-${tomorrow.getDate()}`;

    //set 9 45 according to gst
    const officeStart = dayjs()
      .tz("Asia/Dubai")
      .set("hour", 9)
      .set("minute", 46);
    const officeEnd = dayjs()
      .tz("Asia/Dubai")
      .set("hour", 18)
      .set("minute", 59);
    // const officeEnd = dayjs().set("hour", 20).set("minute", 30);

    //last daytime after that one autoloop will be executed
    const endOfDay = dayjs().tz("Asia/Dubai").set("hour", 23).set("minute", 0);

    const token = await getJWTToken();

    await Promise.all(
      users.map(async (us) => {
        if (us.empCode && us.empCode.length > 0) {
          //check for leave
          const leave = await Leave.findOne({
            user: us._id,
            status: "approved",
            startDate: { $lte: new Date() },
            endDate: { $gte: new Date() },
          });
          if (!leave) {
            const { data: result } = await axios.get(
              `${process.env["PUNCH_URL"]}/iclock/api/transctions/?page_size=500&emp_code=${us.empCode}&start_time=${startDateDate}&end_time=${endDateDate}`,
              // `${process.env["PUNCH_URL"]}/iclock/api/transctions/?page_size=500&emp_code=39&start_time=2024-05-03&end_time=2024-05-04`,
              {
                headers: {
                  Authorization: `JWT ${token}`,
                },
              }
            );
            let dataLength = result?.data?.length;
            // console.log("date", result.data);

            let att = await Att.findOne({
              user: us._id,
              createdAt: {
                $gte: startDate,
              },
            });

            if (dataLength === 0 && (!att || att.status === "absent")) {
              if (!att) {
                att = new Att({
                  user: us._id,
                  status: "absent",
                  name: us.name,
                  lastName: us.lastName,
                  role: us.role,
                  email: us.email,
                  mobile: us.mobile,
                  isApproved: true,
                });
                await att.save();
              }
            } else if (dataLength > 0) {
              //creating new instance if it doesn't exist
              if (!att) {
                att = new Att({
                  user: us._id,
                  name: us.name,
                  lastName: us.lastName,
                  role: us.role,
                  email: us.email,
                  mobile: us.mobile,
                  isApproved: true,
                });
              }

              //first, last punch
              let firstPunch = result.data[0];
              let lastPunch;

              if (dataLength === 1 && att.punchedInType === "remote") {
                lastPunch = firstPunch;
              } else {
                if (dataLength > 1) {
                  lastPunch = result.data[dataLength - 1];
                }
              }

              let punchInIsoTime = ToIsoTime(firstPunch.punch_time);
              let punchOutIsoTime = ToIsoTime(lastPunch?.punch_time);

              if (!att.punchedIn || punchInIsoTime.isBefore(att.punchedIn)) {
                att.punchedIn = punchInIsoTime.toISOString();
                att.punchedInType = "office";
                att.status = punchInIsoTime.isBefore(officeStart)
                  ? "present"
                  : "halfDay";
              }

              //if punchout data is present
              if (lastPunch) {
                //if punchout data is not in record or data comming from punchin machine is lastest.
                if (
                  !att.punchedOut ||
                  punchOutIsoTime.isAfter(att.punchedOut)
                ) {
                  att.punchedOut = punchOutIsoTime.toISOString();
                  att.punchedOutType = "office";
                  delete att.punchOutMeetingLocation;
                  delete att.punchOutMeetingTime;
                  // console.log("punch out", punchOutIsoTime.toDate().toLocaleString());
                  if (punchOutIsoTime.isAfter(officeEnd)) {
                    //bug resolve
                    // att.status = punchInIsoTime.isBefore(officeStart)
                    att.status = officeStart.isAfter(att.punchedIn)
                      ? "present"
                      : "halfDay";
                  } else {
                    //if he goes before time
                    att.status =
                      punchOutIsoTime.diff(att.punchedIn, "hour") < 5
                        ? "absent"
                        : "halfDay";
                  }
                }
              } else {
                // if (!att.punchedOut && endOfDay.isBefore(new Date())) {
                //   att.status = "absent";
                // }
              }
              // console.log('user', us.name)
              // console.log('data', result.data);
              // console.log('att', att)
            }
            if (!att.punchedOut && endOfDay.isBefore(new Date())) {
              att.status = "absent";
            }

            // by default attendance is Approved for biometric attendance
            att.isApproved = true;

            await att.save();
          } else {
            let updateStatus = "leave";

            if (leave.leaveType === "halfDay") {
              updateStatus = "halfDay";
            }

            //logic for leave
            const att = await Att.findOne({
              user: us._id,
              createdAt: {
                $gte: startDate,
              },
            });

            if (!att) {
              const newAtt = new Att({
                status: updateStatus,
                user: us._id,
                name: us.name,
                lastName: us.lastName,
                role: us.role,
                email: us.email,
                mobile: us.mobile,
                isApproved: true,
              });

              await newAtt.save();
            }
          }
        }
      })
    );
  } catch (err) {
    console.log(err);
  }
};

const getJWTToken = async () => {
  try {
    const { data } = await axios.post(
      `${process.env["PUNCH_URL"]}/jwt-api-token-auth`,
      {
        username: process.env["PUNCH_ADMIN"],
        password: process.env["PUNCH_ADMIN_PASS"],
      }
    );

    return data.token;
  } catch (err) {
    console.log("Att Token error", err);
  }
};

const testing = () => {
  const today = dayjs();
  const dubai = dayjs().tz("Asia/Dubai");

  console.log("localtoday", today.toDate().toLocaleString());
  console.log("dubaitoday", dubai.toDate().toLocaleString());
};

const attupdateByLeaveApprove = async ({
  userId,
  startDate,
  endDate,
  status,
}) => {
  let halfDay = "halfDay";

  try {
    let updatingStatus = status === halfDay ? halfDay : "leave";
    const start = dayjs(startDate);
    const end = dayjs(endDate);

    const result = await Att.updateMany(
      {
        user: userId, // Match the specific user
        createdAt: {
          // Ensure the date falls within the range
          $gte: start,
          $lte: end,
        },
      },
      {
        $set: { status: updatingStatus }, // Set the new status for the attendance
      }
    );

    // Log the result of the update
    console.log(
      `Matched: ${result.matchedCount}, Modified: ${result.modifiedCount}`
    );
  } catch (err) {
    console.log("attupdateByLeaveApprove", err);
  }
};

// attupdateByLeaveApprove({
//   status: "halfDay",
//   startDate: "2024-10-18T20:00:00.000Z",
// });

module.exports = {
  updateAttData,
  deleteTodayAtt,
  testing,
  attupdateByLeaveApprove,
};
