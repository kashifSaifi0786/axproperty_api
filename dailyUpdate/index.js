const cron = require("node-cron");
const Meeting = require("../model/meeting");
const Team = require("../model/team");
const User = require("../model/user");
const mailService = require("../mailService");

const meetingsCheck = async () => {
  const meetings = await Meeting.find();
  //code for node crone
  meetings.forEach(async (meet) => {
    const schDate = new Date(meet.scheduleDate);
    const dateNow = new Date(Date.now());
    const diffTime = Math.abs(schDate - dateNow);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    console.log(diffDays);
    if (diffDays === 3) {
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
      if (team) {
        emails.push(team.srManager.email);
      }

      users.forEach((user) => {
        emails.push(user.email);
      });

      const mailOptions = {
        from: "mohdkashif1008@gmail.com", // Sender's email address
        to: `${emails.join(", ")}`, // Recipient's email address
        subject: "AXP Connect",
        text: `Meeting scheduled at ${meet.locationMeeting} at ${meet.scheduleDate}`,
      };
      mailService(mailOptions);
    }
  });
};

cron.schedule("*/30 * * * * *", meetingsCheck);

module.exports = cron;
