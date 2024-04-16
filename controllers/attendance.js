const User = require("../model/user");
const Att = require("../model/hrms/attendance");
const Leave = require("../model/hrms/leaves");
const { ToIsoTime } = require("../utils/commonMethod");
const dayjs = require("dayjs");
const axios = require("axios");

const updateAttData = async () => {
  const today = dayjs();
  if(today.day() === 0 ||  today.day() === 6) return;
  //   const startDate = dayjs(new Date()).startOf("day").toDate();

  // await Att.deleteMany({
  //   createdAt: {
  //       $gte: startDate
  //   }
  // })

  // return;
  try {
    const users = await User.find().select("-notifications -password");

    const startDate = dayjs(new Date()).startOf("day").toDate();
    const startDateDate = new Date(new Date()).toISOString().split("T")[0];
    // const endDateDate = new Date(startDate.setDate(startDate.getDate() + 1)).toISOString().split("T")[0];
    // console.log('startDate', new Date(startDate.setDate(startDate.getDate() + 1)));
    // console.log('startDate', startDateDate);
    // console.log('endDate', endDateDate);
    const token = await getJWTToken();

    await Promise.all(
      users.map(async (us) => {
        if (true) {
          //check for leave
          const leave = await Leave.findOne({
            user: us._id,
            status: "approved",
            startDate: { $lte: new Date() },
            endDate: { $gte: new Date() },
          });
          if (!leave) {
            const { data: result } = await axios.get(
              `${process.env["PUNCH_URL"]}/iclock/api/transctions/?page_size=100&emp_code=2&start_time=2024-04-03&end_time=2024-04-04`,
              {
                headers: {
                  Authorization:
                    // "JWT YWRtaW5faXFjT1BOT2c3N25RRjhJRzZBeUowV0hzaHh1MHNmNktTR3NHdHU5QkRsa3JKK0ZhWTdMVy9pLzdlNjFFV201OVNOVkRJdldtWXlPdHU5eXBMTlhRaDdHT0tvTGloVyt0N0Jac1Nhc1VrZi9QUmRSUmN2bWRNQXJPNC9JSXFkbmdfMjAyNC0wNC0wNw==",
                    `JWT ${token}`,
                },
              }
            );
            //   console.log("result:", result);
            let dataLength = result?.data?.length;

            //logic for absent
            if (dataLength === 0) {
              const att = await Att.findOne({
                user: us._id,
                createdAt: {
                  $gte: startDate,
                },
              });
              if (!att) {
                const newAtt = new Att({
                  user: us._id,
                  status: "absent",
                });

                await newAtt.save();
              }
            }

            //logic for present
            if (dataLength > 0) {
              let att = await Att.findOne({
                user: us._id,
                createdAt: {
                  $gte: startDate,
                },
              });

              if (!att) {
                // If att doesn't exist, create a new document
                att = new Att({
                  user: us._id,
                  name: us.name,
                  lastName: us.lastName,
                  role: us.role,
                  email: us.email,
                  mobile: us.mobile,
                });
              }

              let firstPunch = result.data[0];
              let lastPunch =
                dataLength > 1 ? result.data[dataLength - 1] : null;

              if (att.punchedInType !== "remote") {
                let IsoTime = ToIsoTime(firstPunch.punch_time);
                let punchInHour = IsoTime.hour();

                att.punchedInType = "office";
                att.punchedIn = IsoTime.toISOString();
                att.status = punchInHour > 11 ? "halfDay" : "present";
              }
              if (
                lastPunch &&
                !["leave", "remote"].includes(att.punchedOutType)
              ) {
                let IsoTime = ToIsoTime(lastPunch.punch_time);
                let punchOutHour = IsoTime.hour();

                att.punchedOut = IsoTime.toISOString();
                att.punchedOutType = "office";

                if (att.status === "present") {
                  att.status = punchOutHour < 18 ? "halfDay" : "present";
                }
              }
              // console.log(result.data);
              await att.save();
              // if (!att) {
              //   //   let IsoTime = ToIsoTime(firstPunch.punch_time);
              //   //   const newAtt = new Att({
              //   //     punchedInType: "office",
              //   //     punchedIn: IsoTime.toISOString(),
              //   //     status: "present",
              //   //     user: us._id,
              //   //     name: us.name,
              //   //     lastName: us.lastName,
              //   //     role: us.role,
              //   //     email: us.email,
              //   //     mobile: us.mobile,
              //   //   });

              //   // console.log("puchIn:", newAtt);

              //   await newAtt.save();
              // } else {
              //   let lastPunch = result.data[dataLength - 1];
              //   // console.log("last", att);
              //   if (
              //     !att.punchedOut ||
              //     !["leave", "remote"].includes(att.punchedOutType)
              //   ) {
              //     let IsoTime = ToIsoTime(lastPunch.punch_time);
              //     //   if (!att.punchedOut || IsoTime.isAfter(att.punchedOut)) {
              //     att.punchedOut = IsoTime.toISOString();
              //     att.punchedOutType = "office";
              //     att.user = us._id;

              //     // console.log("puchout:", att);
              //     await att.save();
              //     //   }
              //   }
              // }
            }
          } else {
            //logic for leave
            const att = await Att.findOne({
              user: us._id,
              createdAt: {
                $gte: startDate,
              },
            });

            if (!att) {
              const newAtt = new Att({
                status: "leave",
                user: us._id,
                name: us.name,
                lastName: us.lastName,
                role: us.role,
                email: us.email,
                mobile: us.mobile,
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

module.exports = {
  updateAttData,
};
