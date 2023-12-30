const cron = require("node-cron");
const Meeting = require("../model/meeting");
const Team = require("../model/team");
const User = require("../model/user");
const mailService = require("../mailService");

const meetingsCheck = async () => {
  const meetings = await Meeting.find().populate("lead");
  //code for node crone
  meetings.forEach(async (meet) => {
    const schDate = new Date(meet.scheduleDate);
    const dateNow = new Date(Date.now());
    const diffTime = schDate - dateNow;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

    if (diffDays === 3 || diffDays === 1) {
      const team = await Team.findOne({
        $or: [
          { srManager: meet.createdBy },
          { manager: meet.createdBy },
          { teamLead: meet.createdBy },
          {
            agents: {
              $in: [meet.createdBy],
            },
          },
        ],
      }).populate("srManager", "email");

      const users = await User.find({
        _id: {
          $in: meet.agents,
        },
      }).select("name email");

      let emails = [];
      const date = new Date(meet.scheduleDate);

      if (team) {
        emails.push(team.srManager.email);
      }

      if (meet.lead && meet.lead.clientEmail) {
        emails.push(meet.lead.clientEmail);
      }

      users.forEach((user) => {
        emails.push(user.email);
      });
      console.log(emails);
      const mailOptions = {
        from: process.env.SMTP_EMAIL, // Sender's email address
        to: `${emails.join(", ")}`, // Recipient's email address
        subject: "Meeting Reminder",
        text: `Meeting scheduled at ${
          meet.meetings[meet.meetings.length - 1].location
        } at ${date.toLocaleString("en-US", {
          month: "2-digit",
          day: "2-digit",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}`,
      };
      mailService(mailOptions);
    }
  });
};

cron.schedule("0 10  * * *", meetingsCheck);

module.exports = cron;
