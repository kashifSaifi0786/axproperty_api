const cron = require("node-cron");
const Meeting = require("../model/meeting");
const Team = require("../model/team");
const User = require("../model/user");
const mailService = require("../mailService");
const { Expo } = require("expo-server-sdk");
const { dayjs } = require("../utils/commonMethod");
const {
  updateAttData,
  deleteTodayAtt,
  testing,
} = require("../controllers/attendance");
const { accrueLeaves } = require("../controllers/leave");
const { resetLeadClaimLimit } = require("../controllers/user");
const { leadStatus } = require("../utils/menuItems");
const Lead = require("../model/lead");
const { leadDistribution } = require("../controllers/project");
const { sendWMessage } = require("../services/twilioClient");
const { twTemp } = require("../utils/twilioTemplates");
const { calculateSalary } = require("../controllers/payroll/salary.js");

const timezone = "Asia/Dubai";

const meetingsCheck = async () => {
  const expo = new Expo();
  const meetings = await Meeting.find().populate("lead");
  const messages = [];

  //code for node crone
  meetings.forEach(async (meet) => {
    if (meet.lead && meet.lead.clientEmail) {
      if (meet.meetings.length > 0) {
        const lastMeeting = meet.meetings[meet.meetings.length - 1] || {};
        const schDate = new Date(lastMeeting.scheduleDate);
        const dateNow = new Date(Date.now());
        const diffTime = schDate - dateNow;
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

        if (diffDays === 2 || diffDays === 1) {
          const users = await User.find({
            _id: {
              $in: meet.agents,
            },
          });

          let text = `
Dear ${meet.lead.clientName},
                    
I hope this message finds you well. We are excited to extend an invitation for a meeting on ${schDate.getDate()}/${(
              schDate.getMonth() + 1
            )
              .toString()
              .padStart(
                2,
                "0"
              )}/${schDate.getFullYear()} at ${schDate.toLocaleTimeString(
                "en-US",
                {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Asia/dubai",
                }
              )} in ${lastMeeting.location
            }. Your insights and feedback are invaluable to us, and we believe this meeting will be a great opportunity to align our goals and ensure a successful collaboration.
                                
Meeting Details:
                                
Date: ${schDate.getDate()}/${(schDate.getMonth() + 1)
              .toString()
              .padStart(2, "0")}/${schDate.getFullYear()}
                                
Time: ${schDate.toLocaleTimeString("en-US", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "Asia/dubai",
              })}
                                
Location: ${lastMeeting.location}
                                
Find the location: https://www.google.com/maps?q=${lastMeeting.coordinates.lat
            },${lastMeeting.coordinates.lng}
                                
We are committed to ensuring that this meeting is productive and meaningful. Your participation is crucial for the success of our collaboration, and we look forward to your insights and contributions.
                                
Please confirm your attendance
                                
Thank you, and we look forward to meeting with you.
                                
Best regards,
AX Property Real Estate Broker LLC
                      `;

          let emails = [];

          users.forEach((user) => {
            emails.push(user.email);
            if (user.deviceId) {
              if (Expo.isExpoPushToken(user.deviceId)) {
                messages.push({
                  to: user.deviceId,
                  title: "Meeting Reminder",
                  body: text,
                });
              }
            }
          });

          const mailOptions = {
            from: process.env.SMTP_EMAIL, // Sender's email address
            to: meet.lead.clientEmail, // Recipient's email address
            cc: `${emails.join(", ")}`,
            subject: "Meeting Reminder",
            text,
          };
          mailService(mailOptions);

          expo.sendPushNotificationsAsync(messages);
        }
      }
    }
  });
};

const meetingUpdatingReminder = async () => {
  const expo = new Expo();
  const messages = [];
  const meetings = await Meeting.find().populate("lead").populate("createdBy");

  meetings.forEach((meet) => {
    const scheduleDate = new Date(meet.scheduleDate); // Scheduled date (in this case, 5:00 PM)
    const updatedAt = new Date(meet.updatedAt);
    const dayAfterTomorrow = new Date();
    dayAfterTomorrow.setDate(scheduleDate.getDate() + 2);
    dayAfterTomorrow.setMonth(scheduleDate.getMonth());
    dayAfterTomorrow.setFullYear(scheduleDate.getFullYear());

    const lead = meet.lead ?? {};
    const meetings = meet.meetings || [];

    if (
      scheduleDate < new Date() &&
      updatedAt < scheduleDate &&
      new Date() < dayAfterTomorrow
    ) {
      // Perform your operation here
      if (
        meetings.length > 0 &&
        meetings[meetings.length - 1].status !== "conducted"
      ) {
        if (meet.createdBy) {
          console.log(meet.createdBy.email);
          const lastMeeting = meetings[meetings.length - 1] || {};
          const date = new Date(lastMeeting.scheduleDate);
          const deviceId = meet.createdBy.deviceId;

          let text = `Please update the status of the following meeting.

Client Name: ${lead.clientName}

Meeting Address: ${lastMeeting.location}

Meeting Date/Time: ${date.getDate()}/${(date.getMonth() + 1)
              .toString()
              .padStart(2, "0")}/${date.getFullYear()}/${date.toLocaleTimeString(
                "en-US",
                {
                  hour: "2-digit",
                  minute: "2-digit",
                  timeZone: "Asia/dubai",
                }
              )}
          
Thank you,
AX Property
          `;

          if (deviceId) {
            if (Expo.isExpoPushToken(deviceId)) {
              messages.push({
                to: deviceId,
                title: "Meeting Reminder",
                body: text,
              });
            }
          }

          mailService({
            from: process.env.SMTP_EMAIL, // Sender's email address
            to: `${meet.createdBy.email}`, // Recipient's email address
            subject: "Meeting Reminder",
            text,
          });

          expo.sendPushNotificationsAsync(messages);
        }
      }
    }
  });
};

const leaveCredit = async () => {
  try {
    const sixMonthsAgo = dayjs().subtract(6, "month");
    const oneYearsAgo = dayjs().subtract(1, "year");
    const onePointSixYearsAgo = dayjs()
      .subtract(1, "year")
      .subtract(6, "month");

    // const sixMonthUsers = await User.updateMany(
    //   {
    //     dateOfJoining: {
    //       $lte: sixMonthsAgo.toDate(),
    //     },
    //     lastLeaveCredit: {
    //       $lte: sixMonthsAgo.toDate(),
    //     },
    //     totalLeaves: { $lt: 15 },
    //   },
    //   {
    //     $set: {
    //       totalLeaves: 15,
    //       usedLeaves: 0,
    //       lastLeaveCredit: new Date(),
    //     },
    //   }
    // );

    const yearlyUpdateUsers = await User.updateMany(
      {
        $or: [
          {
            dateOfJoining: {
              $lte: sixMonthsAgo.toDate(),
            },
            $or: [
              {
                lastLeaveCredit: {
                  $lte: sixMonthsAgo.toDate(),
                },
              },
              { lastLeaveCredit: { $exists: false } },
            ],
            // lastLeaveCredit: {
            //   $lte: sixMonthsAgo.toDate(),
            // },
            totalLeaves: { $lt: 30 },
          },
          {
            dateOfJoining: {
              $lte: onePointSixYearsAgo.toDate(),
            },
            lastLeaveCredit: {
              $lte: oneYearsAgo.toDate(),
            },
          },
        ],
      },
      {
        $set: {
          totalLeaves: 30,
          usedLeaves: 0,
          lastLeaveCredit: new Date(),
        },
      }
    );
    console.log(yearlyUpdateUsers);
  } catch (err) {
    console.log(err);
  }
};

const sendPunchNotification = async () => {
  // const expo = new Expo();
  // const messages = [];
  const users = await User.aggregate([
    {
      $match: {
        empCode: { $ne: "", $exists: true },
        deviceId: { $ne: null },
      },
    },
    {
      $project: {
        to: "$deviceId",
        title: "Punch Reminder",
        body: "You are not Punch In in System", // Replace "text" with the actual text you want to use
      },
    },
  ]);
};

// const sendBirthdayGreetings = async () => {
//   try {
//     const expo = new Expo();
//     const today = new Date();
//     const todayStr = `${today.getMonth() + 1}-${today.getDate()}`; // Format: MM-DD
//     console.log("📅 Today:", todayStr);

//     // Fetch onboard users with DOB and deviceId
//     const users = await User.find(
//       {
//         activeStatus: "onboard",
//         DOB: { $exists: true },
//         deviceId: { $ne: null },
//       },
//       { name: 1, DOB: 1, deviceId: 1 }
//     );

//     if (!users.length) {
//       console.log("🚫 No onboard users found.");
//       return;
//     }

//     const messages = [];
//     const birthdayUsers = [];

//     // 1️⃣ Identify birthday users and send personal greeting
//     users.forEach((user) => {
//       const dob = new Date(user.DOB);
//       const dobStr = `${dob.getMonth() + 1}-${dob.getDate()}`;
//       const isValidToken = Expo.isExpoPushToken(user.deviceId);

//       if (dobStr === todayStr && isValidToken) {
//         birthdayUsers.push(user);
//         messages.push({
//           to: user.deviceId,
//           title: "🎉 Happy Birthday!",
//           body: `🎂🎈 Happy Birthday, ${user.name}! Wishing you a fantastic day ahead! 🎊`,
//         });
//       }
//     });

//     if (!birthdayUsers.length) {
//       console.log("🎂 No birthdays today.");
//       return;
//     }

//     // 2️⃣ Notify everyone about the birthday(s) (including birthday users about other birthday users)
//     const birthdayNames = birthdayUsers.map((u) => u.name);

//     users.forEach((user) => {
//       const isValidToken = Expo.isExpoPushToken(user.deviceId);
//       if (!isValidToken) return;

//       birthdayNames.forEach((name) => {
//         if (user.name !== name) {
//           messages.push({
//             to: user.deviceId,
//             title: "🎉 Birthday Notification",
//             body: "It's ${name}'s birthday today! 🎉🎂 Let's wish them an amazing day filled with joy and celebration!"
//           });
//         }
//       });
//     });

//     // 3️⃣ Send notifications in chunks
//     if (messages.length) {
//       const chunks = expo.chunkPushNotifications(messages);
//       for (const chunk of chunks) {
//         await expo.sendPushNotificationsAsync(chunk);
//       }
//       console.log(`✅ Sent ${messages.length} notifications.`);
//     } else {
//       console.log("⚠️ No valid messages to send.");
//     }
//   } catch (error) {
//     console.error("❌ Error in sendBirthdayGreetings:", error);
//   }
// };

const sendBirthdayGreetings = async () => {
  try {
    const expo = new Expo();
    const today = dayjs();

    // ✅ Step 1: Fetch all onboard users with DOB and device tokens
    const users = await User.find(
      {
        activeStatus: "onboard",
        DOB: { $exists: true },
        deviceId: { $ne: null },
      },
      { name: 1, DOB: 1, deviceId: 1 }
    );

    if (!users.length) {
      console.log("🚫 No onboard users found.");
      return;
    }

    const birthdayUsers = [];
    const birthdayNames = [];
    const birthdayTokens = new Map();

    console.log(users);
    // ✅ Step 2: Separate birthday users using dayjs().isSame()
    for (const user of users) {
      const dob = dayjs(user.DOB);

      const isBirthday =
        dob.date() === today.date() && dob.month() === today.month();

      if (isBirthday && Expo.isExpoPushToken(user.deviceId)) {
        birthdayUsers.push(user);
        birthdayNames.push(user.name);
        birthdayTokens.set(user.deviceId, user.name);
      }
    }

    if (!birthdayUsers.length) {
      console.log("🎂 No birthdays today.");
      return;
    }

    const allBirthdayMessage = `It's ${birthdayNames.join(
      ", "
    )}'s birthday today! Lets Celebrate`;

    const messages = [];

    // ✅ Step 3: Prepare all push messages in one loop
    for (const user of users) {
      const { name, deviceId } = user;
      if (!Expo.isExpoPushToken(deviceId)) continue;

      if (birthdayTokens.has(deviceId)) {
        // Send birthday greeting
        messages.push({
          to: deviceId,
          title: "🎉 Happy Birthday!",
          body: `Thank you for being an integral part of our team.
Wishing you success, joy, and new opportunities in the year ahead.
Happy Birthday, ${name}! 🎈`,
        });

        // Optional: Also show other birthdays to birthday user
        // const others = birthdayNames.filter((n) => n !== name);
        // if (others.length) {
        //   messages.push({
        //     to: deviceId,
        //     title: "🎉 Other Birthdays Today",
        //     body: `It's also ${others.join(", ")}'s birthday today! 🎉🎂`,
        //   });
        // }
      }

      messages.push({
        to: deviceId,
        title: "🎉 Birthday Notification",
        body: allBirthdayMessage,
      });
    }

    // ✅ Step 4: Send notifications in chunks
    const chunks = expo.chunkPushNotifications(messages);
    await Promise.all(
      chunks.map((chunk) => expo.sendPushNotificationsAsync(chunk))
    );

    console.log(`✅ Sent ${messages.length} birthday notifications.`);
  } catch (error) {
    console.error("❌ Error in sendBirthdayGreetings:", error);
  }
};

const sendVisaExpiryNotifications = async () => {
  try {
    const expo = new Expo();

    // Calculate the date 7 days from now
    const sevenDaysLater = dayjs().add(7, "day");
    console.log("📅 Checking for visas expiring on:", sevenDaysLater.toDate());

    // Fetch onboard users with visa expiry date and deviceId
    const users = await User.find(
      {
        activeStatus: "onboard",
        "visa.vExpiry": { $exists: true },
        deviceId: { $ne: null },
      },
      { name: 1, visa: 1, deviceId: 1, lastName: 1 }
    );

    if (!users.length) {
      console.log("🚫 No onboard users found.");
      return;
    }

    const messages = [];
    const hrUsers = await User.find(
      {
        email: {
          $in: ["hr@axproperty.com", "aakriti.bisht@axproperty.com"],
        },
        deviceId: { $ne: null },
      },
      { name: 1, email: 1, deviceId: 1, mobile: 1, lastName: 1 }
    );

    users.forEach((user) => {
      const expiryDate = dayjs(user?.visa?.vExpiry);

      if (
        user?.visa?.vExpiry &&
        expiryDate.format("YYYY-MM-DD") === sevenDaysLater.format("YYYY-MM-DD")
      ) {
        hrUsers.forEach(async (hrUser) => {
          messages.push({
            to: hrUser.deviceId,
            title: "📅 Visa Expiry Reminder",
            body: `This is a reminder that ${username} visa is due to expire on ${expiryDate}
            Kindly take the necessary steps for renewal to avoid any inconvenience.
            If you have already initiated the process, please disregard this message.
            Thank you.
            AX Premium Properties - HR Department`,
          });

          const htmlContent = `
  <div style="font-family: 'Roboto', sans-serif; background-color: #f0f4f8; padding: 40px;">
    <div style="max-width: 600px; margin: auto; background-color: #ffffff; padding: 30px; border-radius: 10px;">
      <h1 style="color: #2c3e50; font-size: 24px;">📢 Visa Expiry Reminder</h1>
      <p style="font-size: 16px; color: #333;">Hello HR Team,</p>
      <p style="font-size: 16px;">We would like to remind you that <span style="font-weight: bold; color: #0056b3;">${user.name
            }</span>'s visa will expire on 
        <span style="background-color: #ffeeba; padding: 2px 8px; border-radius: 4px;">${expiryDate
              .toDate()
              .toDateString()}</span>.</p>
      <p style="font-size: 15px; color: #555;">Kindly make the necessary arrangements to renew it at the earliest convenience.</p>
      <p style="font-size: 14px; color: #999; margin-top: 30px;">Thanks,<br>AX Property Real Estate Broker LLC</p>
    </div>
  </div>
`;

          const mailOptions = {
            from: process.env.SMTP_EMAIL, // Sender's email address
            to: hrUser.email, // Recipient's email address
            subject: "📅 Visa Expiry Reminder",
            html: htmlContent,
          };

          // Mail sender
          await mailService(mailOptions);

          try {
            const mobileNumber = hrUser.mobile?.replace(/[+-]/g, "");
            //whatsapp message
            await sendWMessage({
              to: mobileNumber,
              contendSid: twTemp.assignLead,
              body: {
                1: `${user.name} ${user.lastName || ""}'s`,
                2: expiryDate.toDate().toLocaleDateString(),
              },
            });
          } catch (err) {
            console.error("Error visa expiry whatsapp:", err);
          }
        });
      }
    });

    if (messages.length) {
      const chunks = expo.chunkPushNotifications(messages);
      for (const chunk of chunks) {
        await expo.sendPushNotificationsAsync(chunk);
      }
      console.log(`✅ Sent ${messages.length} visa expiry notifications.`);
    } else {
      console.log("⚠️ No visa expiry notifications to send.");
    }
  } catch (error) {
    console.error("❌ Error in sendVisaExpiryGreetings:", error);
  }
};

const WORK_START = 10;
const WORK_END = 20; // Updated to 8 PM

const REQUIRED_WORK_HOURS = 8;

function calculateWorkingHours(start, end) {
  let totalHours = 0;
  let current = dayjs(start);
  const endTime = dayjs(end);

  while (current.isBefore(endTime)) {
    const workStart = current.hour(WORK_START).minute(0).second(0);
    const workEnd = current.hour(WORK_END).minute(0).second(0);

    if (endTime.isBefore(workStart)) break;

    const from = current.isAfter(workStart) ? current : workStart;
    const to = endTime.isBefore(workEnd) ? endTime : workEnd;

    if (from.isBefore(to)) {
      totalHours += to.diff(from, "minute") / 60;
    }

    current = current.add(1, "day").hour(WORK_START).minute(0).second(0);
  }

  return totalHours;
}

const autoAssign = async () => {
  const currentHour = new Date().getHours();
  if (currentHour < 10 || currentHour >= 20) return;

  const tenDaysAgo = dayjs().subtract(10, "day").toDate();

  try {
    //Find lead for assign only and no longer 10 days
    const leads = await Lead.find({
      status: leadStatus.assign,
      createdAt: { $gte: tenDaysAgo },
    });
    console.log(leads.length);

    await Promise.all(
      leads.map(async (lead) => {
        const hoursElapsed = calculateWorkingHours(
          dayjs(lead.statusChangedAt),
          dayjs()
        );
        if (hoursElapsed < REQUIRED_WORK_HOURS) return;

        //3rd argument is check duplicate
        await leadDistribution(lead, "Forwarded by TAT", false);
        lead.statusChangedAt = dayjs().toDate();

        if (lead.type === "lead" && !lead.self) {
          lead.isPooled = false;
        }
        await lead.save();
        console.log(lead.name + " pass\n\n");
      })
    );
    console.log("Leads Auto assign completed");
  } catch (error) {
    console.error("❌ Reassignment job failed:", error);
  }
};

// mark lead for pool
const markLeadForPool = async () => {
  const leadPoolStatuses = [
    leadStatus.assign,
    leadStatus.new,
    leadStatus.no_response,
    leadStatus.not_able_to_connect,
  ];
  const leadPoolStartDate = dayjs.tz("2024-12-01");
  const inactivityPeriod = dayjs().subtract(3, "day");
  const self = false;
  const type = "lead";

  try {
    const updateLead = await Lead.updateMany(
      {
        isPooled: { $ne: true },
        type,
        status: { $in: leadPoolStatuses },
        self,
        updatedAt: { $lte: inactivityPeriod.toDate() },
        createdAt: { $gte: leadPoolStartDate.toDate() },
      },
      {
        $set: { isPooled: true },
      }
    );
    console.log(`${updateLead.modifiedCount} leads marked as pooled.`);
  } catch (err) {
    console.error("Error updating pooled leads:", err);
  }
};

cron.schedule("0 10-20 * * *", markLeadForPool);
cron.schedule("0 10-20 * * *", autoAssign);

// cron.schedule("*/20 * * * * *", leaveCredit);
cron.schedule("0 6 * * *", accrueLeaves);
cron.schedule("10 6 * * *", resetLeadClaimLimit, {
  timezone,
});
cron.schedule("0 8 * * *", updateAttData, {
  timezone,
});
cron.schedule("45 23 * * *", updateAttData, {
  timezone,
});
cron.schedule("59 7 * * *", deleteTodayAtt, {
  timezone,
});
cron.schedule("0 10  * * *", meetingsCheck);
cron.schedule("30 10,12,14,16,18 * * *", meetingUpdatingReminder);
cron.schedule("0 9 * * *", sendVisaExpiryNotifications, {
  timezone,
});

cron.schedule("0 8 * * *", sendBirthdayGreetings, {
  timezone,
});

// cron.schedule("*/20 * * * * *", accrueLeaves);
// cron.schedule("*/20 * * * * *", meetingUpdatingReminder);

const calculateSalaryCorn = async () => {
  console.log("calculating salaries")
  try {
    const users = await User.find({ activeStatus: "onboard" }).select("_id").lean()
    const date = new Date()
    const month = date.getMonth(); // 0 based index
    const year = date.getFullYear();
    // console.log(users)
    const promises = users.map((usr) =>
      calculateSalary(usr?._id?.toString(), month, year)
    );
    await Promise.all(promises);
    console.log("Salary calculation complete");
  } catch (err) {
    console.log("Salary Calculation Error: " + err.message)
  }
}

// "*/1 * * * *"
cron.schedule("0 0 26 * *", calculateSalaryCorn, {
  timezone,
});
cron.schedule("0 12 26 * *", calculateSalaryCorn, {
  timezone,
});


module.exports = cron;
