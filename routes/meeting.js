const router = require("express").Router();
const Lead = require("../model/lead");
const Meeting = require("../model/meeting");
const Team = require("../model/team");
const User = require("../model/user");
const {
  verifyToken,
  isSupAdmin,
  isSupAndSubAdmin,
} = require("../middleware/access");
const jwt = require("jsonwebtoken");
const { meetingValdation } = require("../utils/validations");
const mailService = require("../mailService");
const {
  generateOTP,
  paginationKeys,
  findCommonIds,
  formatDate,
  formatTime,
  escapeRegExp,
} = require("../utils/commonMethod");
const mongoose = require("mongoose");
const ObjectId = mongoose.Types.ObjectId;
const socket = require("../socket");
const axios = require("axios");
const meeting = require("../model/meeting");
const { Expo } = require("expo-server-sdk");
const dayjs = require("dayjs");
const { meetingPipeline, supSubAdminArr } = require("../utils/common");
const { getTeamUsers } = require("../controllers/common");
const { meetingsQuery } = require("../utils/commonQueries");
const { meetingStatus, selfObj, userTypes } = require("../utils/menuItems");
const exceljs = require("exceljs");
const lead = require("../model/lead");

router.post("/", verifyToken, async (req, res) => {
  const connection = socket.connection();
  //for sending notification
  const notifyUsers = [];
  const expo = new Expo();
  const messages = [];

  try {
    const { error } = meetingValdation.validate(req.body);
    if (error) {
      return res.status(401).json(error.details[0].message);
    }

    const lead = await Lead.findById(req.body.lead);

    if (!lead) {
      return res.status(403).json("Lead not found");
    }

    const meeting = new Meeting({
      ...req.body,
      self: lead.self,
      meetings: [
        {
          scheduleDate: req.body.scheduleDate,
          location: req.body.location,
          remarks: req.body.remarks,
          status: req.body.status,
          coordinates: req.body.coordinates,
        },
      ],
      createdBy: req.user._id,
      agents: req.body.agents,
    });

    const saved = await meeting.save();

    //email and notifications section
    const team =
      req.user.role === "sup_admin" || req.user.role === "sub_admin"
        ? await Team.findOne({
            $or: [
              // for self
              { srManager: lead.assign },
              { manager: lead.assign },
              { teamLead: lead.assign },
              // for non self
              {
                agents: {
                  $in: [lead.assign],
                },
              },
            ],
          })
        : await Team.findOne({
            $or: [
              { srManager: req.user._id },
              { manager: req.user._id },
              { teamLead: req.user._id },
              {
                agents: {
                  $in: [req.user._id],
                },
              },
            ],
          });

    //Im updating this code if it runs fine then remove the commented code.
    // const users =
    //   team && !saved.self
    //     ? await User.find({
    //         $or: [
    //           { _id: team.srManager },
    //           { _id: saved.createdBy },
    //           {
    //             _id: {
    //               $in: saved.agents,
    //             },
    //           },
    //         ],
    //       }).select("name email notifications")
    //     : team && saved.self
    //     ? await User.find({
    //         $or: [{ _id: team.srManager }, { _id: lead.assign }],
    //       }).select("name email notifications")
    //     : await User.find({
    //         _id: {
    //           $in: saved.agents,
    //         },
    //       }).select("name email notifications");
    const users = team
      ? await User.find({
          $or: [
            { _id: team.manager },
            { _id: team.teamLead },
            { _id: saved.createdBy },
            {
              _id: {
                $in: saved.agents,
              },
            },
          ],
        }).select("name email notifications deviceId")
      : await User.find({
          $or: [
            { _id: lead.assign },
            { _id: saved.createdBy },
            {
              _id: {
                $in: saved.agents,
              },
            },
          ],
        }).select("name email notifications deviceId");

    const date = new Date(saved.scheduleDate);
    let emails = [];
    const message = `Meeting Scheduled at ${
      saved.meetings[0].location
    } at ${date.toLocaleString("en-US", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/dubai",
    })}`;

    if (team) {
      notifyUsers.push(team.srManager);
    }

    users.forEach(async (user) => {
      emails.push(user.email);
      notifyUsers.push(user._id);

      if (user.deviceId) {
        if (Expo.isExpoPushToken(user.deviceId)) {
          messages.push({
            to: user.deviceId,
            title: "Meeting",
            body: message,
          });
        }
      }
      user.notifications.unshift({
        message,
        type: "Meeting",
        dataId: meeting._id.toString(),
      });
      await user.save();
    });

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: lead.clientEmail, // Recipient's email address
      cc: `${emails.join(", ")}`,
      subject: `Meeting Invitation - ${lead.clientName} and ${req.user.name}`,
      text: `
Dear ${lead.clientName},

I hope this message finds you well. We are excited to extend an invitation for a meeting on ${date.getDate()}/${(
        date.getMonth() + 1
      )
        .toString()
        .padStart(2, "0")}/${date.getFullYear()} at ${date.toLocaleTimeString(
        "en-US",
        {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/dubai",
        }
      )} in ${
        saved.meetings[0].location
      }. Your insights and feedback are invaluable to us, and we believe this meeting will be a great opportunity to align our goals and ensure a successful collaboration.

Meeting Details:

Date: ${date.getDate()}/${(date.getMonth() + 1)
        .toString()
        .padStart(2, "0")}/${date.getFullYear()}

Time: ${date.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/dubai",
      })}

Location: ${saved.meetings[0].location}

Find the location: https://www.google.com/maps?q=${req.body.coordinates.lat},${
        req.body.coordinates.lng
      }

We are committed to ensuring that this meeting is productive and meaningful. Your participation is crucial for the success of our collaboration, and we look forward to your insights and contributions.

Please confirm your attendance

Thank you, and we look forward to meeting with you.

Best regards,
AX Property Real Estate Broker LLC
      `,
    };

    if (connection) {
      connection.emit("Add Meeting", {
        type: "Meeting",
        id: meeting._id,
        notifyUsers,
        actionBy: req.user._id,
        message,
      });
    }
    mailService(mailOptions);

    expo.sendPushNotificationsAsync(messages);

    res.status(201).json("Meeting saved successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/", verifyToken, async (req, res) => {
  const pipeline = [];
  const startDate = req.query.startDate;
  const endDate = req.query.endDate;
  const search = req.query.search || "";
  const status = req.query.status || "";
  // const individual = req.query.individual;
  const {
    srManager,
    manager,
    assistantManager,
    teamLead,
    agent,
    clientName,
    clientMobile,
    clientEmail,
    exclude = "{}",
    teamId = null,
  } = req.query;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const pagination = req.query.pagination || true;
  const downloadExcel = req.query.downloadExcel || false;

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

  try {
    //multiple users array store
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

    let teamMembers = [];
    if (teamId) {
      const team = await Team.findById(teamId).lean();
      if (team) {
        if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
          teamMembers.push(
            team.srManager,
            team.manager,
            team.assistantManager,
            team.teamLead,
            ...(team.agents || [])
          );
        } else if (req.user.role === "sr_manager") {
          teamMembers.push(
            team.manager,
            team.assistantManager,
            team.teamLead,
            ...(team.agents || [])
          );
        } else if (req.user.role === "manager") {
          teamMembers.push(
            team.assistantManager,
            team.teamLead,
            ...(team.agents || [])
          );
        } else if (req.user.role === "assistant_manager") {
          teamMembers.push(team.teamLead, ...(team.agents || []));
        } else if (req.user.role === "team_lead") {
          teamMembers.push(...(team.agents || []));
        }
        teamMembers = teamMembers.filter((id) => id);
      }
    }

    //datewise filter
    if (startDate || endDate) {
      const start = dayjs(startDate).startOf("day").toDate();
      const end = dayjs(endDate).endOf("day").toDate();
      const dateFilter = {};
      if (startDate) dateFilter.$gte = start;
      if (endDate) dateFilter.$lte = end;
      pipeline.push({ $match: { scheduleDate: dateFilter } });
    }

    //status match
    if (status) {
      pipeline.push({
        $match: {
          $expr: {
            $eq: [{ $arrayElemAt: ["$meetings.status", -1] }, status],
          },
        },
      });
    }

    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      commonArr = [...new Set([...commonArr, ...teamMembers])];
      commonArr = commonArr.filter((id) => !excludeIds.includes(id));
      if (commonArr.length > 0) {
        pipeline.push({
          $match: {
            createdBy: {
              $in: commonArr.map((id) => new mongoose.Types.ObjectId(id)),
            },
          },
        });
      } else if (commonArr.length === 0 && excludeIds.length > 0) {
        pipeline.push({
          $match: {
            createdBy: {
              $nin: excludeIds.map((id) => new mongoose.Types.ObjectId(id)),
            },
          },
        });
      }
      pipeline.push(...meetingPipeline);
    } else {
      const ids = await getTeamUsers(req.user);
      if (commonArr.length > 0 || teamMembers.length > 0) {
        let commonIds = findCommonIds(commonArr, ids);
        commonIds = commonIds.map((id) => id?.toString());
        commonIds = [...new Set([...commonIds, ...teamMembers])];
        commonIds = commonIds.filter((id) => !excludeIds.includes(id));
        if (commonIds.length > 0)
          pipeline.push({
            $match: {
              createdBy: {
                $in: commonIds,
              },
            },
          });
        else if (commonIds.length === 0 && excludeIds.length > 0) {
          const userIds = ids.map(id => id?.toString()).filter(id => !excludeIds.includes(id)).map(id => new mongoose.Types.ObjectId(id))
          pipeline.push(meetingsQuery(req.user, userIds));
        }
      } else {
        pipeline.push(meetingsQuery(req.user, ids));
      }

      pipeline.push(...meetingPipeline);
    }

    //search filter
    if (search) {
      // const regex = { $regex: search, $options: "i" };
      const regex = new RegExp(escapeRegExp(String(search)), "i");

      pipeline.push({
        $match: {
          $or: [
            { "lead.name": regex },
            { "lead.clientName": regex },
            { "lead.clientEmail": regex },
            { "lead.clientMobile": regex },
            { "lead.source": regex },
            { "lead.projectId": regex },

            { "createdBy.name": regex },
            { clientCountry: regex },
            { clientCity: regex },
            { clientAddress: regex },
            { productPitch: regex },
            { "meetings.location": regex },
            { "meetings.remarks": regex },
            { "meetings.status": regex },
            { "meetings.conductMeetingAddress": regex },
            // Add other fields you want to search in here
          ],
        },
      });
    }

    if (clientMobile) {
      pipeline.push({
        $match: {
          "lead.clientMobile": clientMobile,
        },
      });
    }

    if (clientEmail) {
      pipeline.push({
        $match: {
          "lead.clientEmail": clientEmail,
        },
      });
    }

    if (clientName) {
      pipeline.push({
        $match: {
          "lead.clientName": { $regex: clientName, $options: "i" },
        },
      });
    }

    if (downloadExcel === "true") {
      let aggregate = Meeting.aggregate(pipeline);
      const data = await Meeting.aggregatePaginate(aggregate, {
        page,
        limit,
        pagination: false,
        customLabels: paginationKeys(),
      });

      const workbook = new exceljs.Workbook();
      const worksheet = workbook.addWorksheet("Meetings");
      worksheet.columns = [
        { header: "Client Name", key: "clientName", width: 30 },
        { header: "Client Mobile", key: "clientMobile", width: 30 },
        { header: "Product Pitch", key: "productPitch", width: 30 },
        { header: "Self", key: "self", width: 30 },
        { header: "Meeting Date", key: "scheduleDate", width: 15 },
        { header: "Status", key: "status", width: 30 },
        { header: "Created By", key: "createdBy", width: 30 },
        { header: "Team", key: "team", width: 30 },
        { header: "Participants", key: "participants", width: 30 },
        { header: "Follow Ups", key: "followUps", width: 30 },
        { header: "Created At", key: "createdAt", width: 30 },
        { header: "Last Update", key: "updatedAt", width: 30 },
      ];
      const addRowsToWorksheet = async (data, worksheet) => {
        for (const doc of data?.data || []) {
          let lead = doc?.lead || {};
          let createdBy = doc.createdBy || {};
          let meetings = doc.meetings || [];
          let meetingLength = meetings.length;
          let createdById = createdBy?._id || "";
          let agents = doc.agents || [];

          let lastMeeting =
            meetingLength > 0 ? meetings[meetingLength - 1] : {};
          const team = createdById
            ? await Team.findOne({
                $or: [
                  { srManager: createdById },
                  { manager: createdById },
                  { assistantManager: createdById },
                  { teamLead: createdById },
                  {
                    agents: {
                      $in: [createdById],
                    },
                  },
                ],
              })
                .populate("srManager", "name role")
                .populate("manager", "name role")
                .populate("teamLead", "name role")
            : {};

          let users = await User.find({
            _id: {
              $in: agents,
            },
          }).select("name role");

          let teamText = `Sr Manager: ${
            team?.srManager?.name || ""
          }\n Manager: ${team?.manager?.name || ""}\n Team Lead: ${
            team?.teamLead?.name || ""
          }`;

          let followUp = "";
          meetings?.forEach((meet, index) => {
            followUp = followUp + `Meeting ${index + 1}\n\n`;
            followUp =
              followUp +
              `Date: ${formatDate(meet?.scheduleDate)}, ${formatTime(
                meet?.scheduleDate
              )}\n`;
            followUp = followUp + "Location: " + meet.location + "\n";
            followUp = followUp + "Remarks: " + meet.remarks + "\n";
            followUp =
              followUp + "Status: " + meetingStatus[meet?.status] + "\n\n";
          });

          let participantsText = "";

          users.forEach((user) => {
            participantsText =
              participantsText + `${user.name} (${userTypes[user.role]})`;
          });

          worksheet.addRow({
            clientName: lead.clientName,
            clientMobile: lead.clientMobile,
            productPitch: doc.productPitch,
            self: selfObj[doc.self],
            scheduleDate: `${formatDate(doc.createdAt)}`,
            whatsapp: doc.whatsapp,
            status: meetingStatus[lastMeeting.status],
            createdBy: `${createdBy?.name}`,
            team: teamText,
            participants: participantsText,
            followUps: followUp,
            createdAt: `${formatDate(doc.createdAt)} ${formatTime(
              doc.createdAt
            )}`,
            updatedAt: `${formatDate(doc.updatedAt)} ${formatTime(
              doc.updatedAt
            )}`,
          });
        }
      };
      await addRowsToWorksheet(data, worksheet);
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader("Content-Disposition", "attachment; filename=leads.xlsx");
      workbook.xlsx.write(res).then(() => {
        res.end();
      });
    } else {
      let aggregate = Meeting.aggregate(pipeline);

      const paginatedData = await Meeting.aggregatePaginate(aggregate, {
        page,
        limit,
        pagination,
        customLabels: paginationKeys(),
      });
      res.status(200).json(paginatedData);
    }
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getMeetingForBooking", verifyToken, async (req, res) => {
  const pipeline = [];
  const search = req.query.search;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const pagination = req.query.pagination || true;

  try {
    if (!supSubAdminArr.includes(req.user.role)) {
      // const ids = await getTeamUsers(req.user);
      pipeline.push({
        $match: {
          createdBy: new mongoose.Types.ObjectId(req.user._id),
        },
      });
    }
    pipeline.push(...meetingPipeline);
    pipeline.push({
      $project: {
        "lead.name": 1,
        "lead.clientName": 1,
        "lead.clientEmail": 1,
        "lead.name": 1,
        clientAddress: 1,
        clientCity: 1,
        clientCountry: 1,
        createdBy: 1,
      },
    });
    if (search) {
      const regex = { $regex: search, $options: "i" };
      pipeline.push({
        $match: {
          $or: [{ "lead.clientName": regex }, { clientAddress: regex }],
        },
      });
    }
    pipeline.push({
      $addFields: {
        label: {
          $concat: [
            { $ifNull: ["$lead.clientName", "NA"] },
            " (",
            { $ifNull: ["$clientAddress", "NA"] },
            ")",
          ],
        },
        name: {
          $concat: [
            { $ifNull: ["$lead.clientName", "NA"] },
            " (",
            { $ifNull: ["$clientAddress", "NA"] },
            ")",
          ],
        },
      },
    });

    let aggregate = Meeting.aggregate(pipeline);
    const data = await Meeting.aggregatePaginate(aggregate, {
      page,
      limit,
      pagination,
      customLabels: paginationKeys(),
    });

    res.status(200).json(data);
  } catch (err) {
    console.log("get meeting for booking", err);
  }
});

router.get("/meetingDetailsById/:id", verifyToken, async (req, res) => {
  try {
    const { id } = req.params;
    const meeting = await Meeting.findById(id)
      .populate({
        path: "lead",
        populate: [
          {
            path: "team",
            select: "-agents",
          },
        ],
      })
      .populate("createdBy", "name role");

    res.status(200).json(meeting);
  } catch (err) {
    console.log("meeting details", err);
    res.status(500).json("Internal server error");
  }
});

router.post("/meetingOtpGenerate/:id", verifyToken, async (req, res) => {
  const date = new Date();

  // const { followUpId } = req.body;

  try {
    const meeting = await Meeting.findById(req.params.id).populate("lead");
    if (!meeting) return res.status(404).json("Meeting not found");

    if (meeting.createdBy.toString() !== req.user._id)
      return res.status(401).json("You are not allowed to do that");

    const followUp = meeting.meetings[meeting.meetings.length - 1];

    if (
      // followUp._id.toString() !== followUpId ||
      date.toDateString() !== followUp.scheduleDate.toDateString()
    ) {
      return res.status(403).json("Wrong meeting");
    }

    const otp = generateOTP();
    meeting.otp = otp;

    const clientEmail =
      meeting.lead && meeting.lead.clientEmail ? meeting.lead.clientEmail : "";
    const clientName =
      meeting.lead && meeting.lead.clientName ? meeting.lead.clientName : "";
    const clientMobile =
      meeting.lead && meeting.lead.clientMobile
        ? meeting.lead.clientMobile
        : "";

    const text = `
    Hello ${clientName},
    
    Thank you for joining the meeting with our agents. To ensure the security of your meeting, we have generated a one-time password (OTP) for verification.
    
    Your OTP is: ${otp}
    
    Please give this OTP to our agent to confirm your presence in the meeting. If you have any issue please feel free to contact our support (+971555075487)
    Thank you,
    AX Property
          `;

    const mailOptionsClient = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: clientEmail, // Recipient's email address
      subject: "OTP Validation",
      text: text,
    };

    await meeting.save();
    mailService(mailOptionsClient);

    //sending otp to mobile number
    const mobileText = `Dear Client, Thanks for joining the meeting. Your OTP is: ${otp}. Provide it to our representative to confirm your presence.For Support, contact: +97142871748`;
    await axios.get(
      `https://api.smsala.com/api/SendSMS?api_id=${
        process.env.SMS_API_ID
      }&api_password=${
        process.env.SMS_API_PASS
      }&sms_type=T&encoding=T&sender_id=${
        process.env.SMS_SENDER_ID
      }&phonenumber=${clientMobile.replace("-", "")}&textmessage=${mobileText}`
    );

    res.status(200).json("Otp generated");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/meetingOtpVerify/:id", verifyToken, async (req, res) => {
  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json("Meeting not found");

    if (meeting.createdBy.toString() !== req.user._id)
      return res.status(401).json("You are not allowed to do that");

    if (meeting.otp !== req.body.otp) {
      return res.status(403).json("Invalid OTP");
    }

    const token = jwt.sign({ id: meeting._id }, process.env.JWT_SEC, {
      expiresIn: "5m",
    });

    return res.status(200).json({ token });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.put("/updateMeetingById/:id", isSupAndSubAdmin, async (req, res) => {
  const connection = socket.connection();

  // const { error } = meetingValdation.validate(req.body);
  // if (error) {
  //   return res.status(401).json(error.details[0].message);
  // }

  try {
    const { location, scheduleDate, remarks, status, coordinates, ...rest } =
      req.body;

    // const team = await Team.findOne({
    //   agents: { $all: req.body.agents },
    // });
    // if (!team) {
    //   return res.status(404).json("Team not found");
    // }

    const meeting = await Meeting.findById(req.params.id);
    meeting.$set({
      ...rest,
      ...(meeting.meetings.length === 1 && { scheduleDate }),
    });

    meeting.meetings[0] = {
      location,
      scheduleDate,
      coordinates,
      status,
      remarks,
    };

    await meeting.save();

    if (connection) {
      connection.emit("Update Meeting", {
        type: "Meeting",
        id: meeting._id,
        notifyUsers: [],
        participents: [],
        actionBy: req.user._id,
      });
    }
    res.status(200).json("Meeting updated successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/reScheduleMeetingById/:id", verifyToken, async (req, res) => {
  const connection = socket.connection();
  const participents = [];
  const notifyUsers = [];
  const expo = new Expo();
  let messages = [];

  try {
    const { scheduleDate, location, remarks, coordinates } = req.body;

    if (!scheduleDate || !location || !remarks) {
      return res.status(403).json("Fields are required");
    }

    const meeting = await Meeting.findById(req.params.id).populate("lead");
    if (!meeting) return res.status(404).json("Meeting not found");

    if (meeting.createdBy.toString() !== req.user._id)
      return res.status(401).json("You are not allowed to do that");

    //collecting users for sending email
    const team = await Team.findOne({
      $or: [
        { srManager: req.user._id },
        { manager: req.user._id },
        { teamLead: req.user._id },
        {
          agents: {
            $in: [req.user._id],
          },
        },
      ],
    });

    const users = await User.find({
      $or: [
        { _id: team ? team.manager : meeting.createdBy },
        { _id: team ? team.teamLead : meeting.createdBy },
        {
          _id: {
            $in: meeting.agents,
          },
        },
      ],
    }).select("name email notifications deviceId");

    //saving meeting
    meeting.meetings.push({
      location,
      remarks,
      coordinates,
      scheduleDate,
      status: "reschedule",
    });
    meeting.scheduleDate = scheduleDate;

    await meeting.save();

    let emails = [];
    let clientMail = "";
    const date = new Date(scheduleDate);
    const message = `Meeting Rescheduled at ${location} at ${date.toLocaleString(
      "en-US",
      {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/dubai",
      }
    )}`;

    if (meeting.lead && meeting.lead.clientEmail) {
      clientMail = meeting.lead.clientEmail;
    }

    if (team) {
      participents.push(team.srManager);
    }

    users.forEach(async (user) => {
      emails.push(user.email);
      notifyUsers.push(user._id);

      if (user.deviceId) {
        if (Expo.isExpoPushToken(user.deviceId)) {
          messages.push({
            to: user.deviceId,
            title: "Meeting",
            body: message,
          });
        }
      }

      user.notifications.unshift({
        message,
        type: "Meeting",
        dataId: meeting._id.toString(),
      });
      await user.save();
    });

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: clientMail,
      cc: `${emails.join(", ")}`, // Recipient's email address
      subject: `Meeting Invitation - ${meeting?.lead?.clientName} and ${req.user.name}`,
      text: `
Dear ${meeting.lead ? meeting?.lead?.clientName : ""},

I hope this message finds you well. We are excited to extend an invitation for a meeting on ${date.getDate()}/${(
        date.getMonth() + 1
      )
        .toString()
        .padStart(2, "0")}/${date.getFullYear()} at ${date.toLocaleTimeString(
        "en-US",
        {
          hour: "2-digit",
          minute: "2-digit",
          timeZone: "Asia/dubai",
        }
      )} in ${location}. Your insights and feedback are invaluable to us, and we believe this meeting will be a great opportunity to align our goals and ensure a successful collaboration.

Meeting Details:

Date: ${date.getDate()}/${(date.getMonth() + 1)
        .toString()
        .padStart(2, "0")}/${date.getFullYear()}

Time: ${date.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        timeZone: "Asia/dubai",
      })}

Location: ${location}

Find the location: https://www.google.com/maps?q=${coordinates.lat},${
        coordinates.lng
      }

We are committed to ensuring that this meeting is productive and meaningful. Your participation is crucial for the success of our collaboration, and we look forward to your insights and contributions.

Please confirm your attendance

Thank you, and we look forward to meeting with you.

Best regards,
AX Property Real Estate Broker LLC
      `,
    };

    if (connection) {
      connection.emit("Update Meeting", {
        type: "Meeting",
        id: meeting._id,
        participents,
        notifyUsers,
        actionBy: req.user._id,
        message,
      });
    }
    mailService(mailOptions);

    expo.sendPushNotificationsAsync(messages);

    res.status(200).json("Meeting Reschedule");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/conductById/:id", verifyToken, async (req, res) => {
  const date = new Date();
  const connection = socket.connection();
  const {
    followUpId,
    remarks,
    token,
    conductCoordinates,
    isMobile,
    isLocationGranted,
    conductMeetingAddress,
  } = req.body;
  // const participents = [];

  try {
    const meeting = await Meeting.findById(req.params.id);
    if (!meeting) return res.status(404).json("Meeting not found");

    if (meeting.createdBy.toString() !== req.user._id)
      return res.status(401).json("You are not allowed to do that");

    const followUp = meeting.meetings[meeting.meetings.length - 1];

    if (
      followUp._id.toString() !== followUpId ||
      date.toDateString() !== followUp.scheduleDate.toDateString()
    ) {
      return res.status(403).json("You are trying to conduct wrong meeting");
    }
    const conducted = {
      ...followUp._doc,
      status: "conducted",
      remarks,
      conductCoordinates,
      isMobile,
      isLocationGranted,
      conductMeetingAddress,
    };
    meeting.meetings[meeting.meetings.length - 1] = conducted;

    await meeting.save();
    res.status(200).json("Meeting Conducted");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }

  // if (!token) return res.status(403).json("Token not provided");

  // jwt.verify(token, process.env.JWT_SEC, async (err, body) => {
  //   if (err) return res.status(403).json("Link Expired");

  //   try {
  //     if (req.params.id !== body.id)
  //       return res.status(401).json("You are not allowed to do that");

  //     const meeting = await Meeting.findById(req.params.id);
  //     if (!meeting) return res.status(404).json("Meeting not found");

  //     if (meeting.createdBy.toString() !== req.user._id)
  //       return res.status(401).json("You are not allowed to do that");

  //     // meeting.meetings = meeting.meetings.map((meet) => {
  //     //   return meet._id.toString() === followUpId
  //     //     ? { ...meet, status: "conducted", remarks }
  //     //     : meet;
  //     // });
  //     const followUp = meeting.meetings[meeting.meetings.length - 1];

  //     if (
  //       followUp._id.toString() !== followUpId ||
  //       date.toDateString() !== followUp.scheduleDate.toDateString()
  //     ) {
  //       return res.status(403).json("You are trying to conduct wrong meeting");
  //     }
  //     const conducted = {
  //       ...followUp._doc,
  //       status: "conducted",
  //       remarks,
  //       conductCoordinates,
  //     };
  //     meeting.meetings[meeting.meetings.length - 1] = conducted;

  //     await meeting.save();
  //     if (connection) {
  //       connection.emit("Update Meeting", {
  //         type: "Meeting",
  //         id: meeting._id,
  //         message: "Meeting conducted",
  //       });
  //     }

  //     res.status(200).json("Meeting conducted");
  //   } catch (err) {
  //     console.log(err);
  //     res.status(500).json("Internal server error");
  //   }
  // });
});

router.post("/deleteMeetingsById", isSupAdmin, async (req, res) => {
  const connection = socket.connection();

  try {
    await Meeting.deleteMany({
      _id: {
        $in: req.body,
      },
    });

    if (connection) {
      connection.emit("Delete Meeting", {
        type: "Meeting",
        actionBy: req.user._id,
      });
    }
    res.status(200).json("Meetings deleted successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/filterMeetings", verifyToken, async (req, res) => {
  const {
    status,
    startDate,
    endDate,
    srManager,
    manager,
    assistantManager,
    teamLead,
    agent,
    clientName,
    clientMobile,
    clientEmail,
  } = req.body;
  const match = [];
  let userIds = [];

  const cloneStartDate = startDate ? new Date(startDate) : new Date();
  const cloneEndDate = endDate ? new Date(endDate) : new Date();

  cloneStartDate.setHours(0, 0, 0, 0);
  cloneEndDate.setHours(23, 59, 59, 999);

  match.push({
    scheduleDate: {
      $gte: cloneStartDate,
      $lte: cloneEndDate,
    },
  });
  if (status) {
    match.push({
      $expr: {
        $eq: [{ $arrayElemAt: ["$meetings.status", -1] }, status],
      },
    });
  }

  if (clientName) {
    const leads = await Lead.find({
      clientName: { $regex: new RegExp(`^${clientName}$`, "i") },
    });
    const leadIds = leads.map((lead) => lead._id);
    match.push({
      lead: {
        $in: leadIds,
      },
    });
  }

  if (clientEmail) {
    const leads = await Lead.find({
      clientEmail: { $regex: new RegExp(`^${clientEmail}$`, "i") },
    });
    const leadIds = leads.map((lead) => lead._id);
    match.push({
      lead: {
        $in: leadIds,
      },
    });
  }

  if (clientMobile) {
    const leads = await Lead.find({
      clientMobile,
    });
    const leadIds = leads.map((lead) => lead._id);
    match.push({
      lead: {
        $in: leadIds,
      },
    });
  }

  try {
    let meetings = [];

    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      if (agent && agent.length > 0) {
        userIds = agent;
      } else if (teamLead && teamLead.length > 0) {
        userIds = teamLead;
      } else if (assistantManager && assistantManager.length > 0) {
        userIds = assistantManager;
      } else if (manager && manager.length > 0) {
        userIds = manager;
      } else if (srManager && srManager.length > 0) {
        userIds = srManager;
      }

      if (userIds.length > 0) {
        match.push({
          createdBy: {
            $in: userIds,
          },
        });
      }

      meetings = await Meeting.find({
        $and: match,
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "sr_manager") {
      let userSelected = false;
      const usersInTeam = [];
      usersInTeam.push(req.user._id);
      const teams = await Team.find({ srManager: req.user._id });

      //itrate over teams and get unique users
      teams.forEach((team) => {
        if (team.manager && !usersInTeam.includes(team.manager)) {
          usersInTeam.push(team.manager.toString());
        }
        if (
          team.assistantManager &&
          !usersInTeam.includes(team.assistantManager)
        ) {
          usersInTeam.push(team.assistantManager.toString());
        }
        if (team.teamLead && !usersInTeam.includes(team.teamLead)) {
          usersInTeam.push(team.teamLead.toString());
        }
        team.agents.forEach((agent) => {
          if (agent && !usersInTeam.includes(agent)) {
            usersInTeam.push(agent.toString());
          }
        });
      });

      if (agent && agent.length > 0) {
        userSelected = true;
        agent.forEach((ag) => {
          if (usersInTeam.includes(ag)) {
            userIds.push(ag);
          }
        });
      } else if (teamLead && teamLead.length > 0) {
        userSelected = true;
        teamLead.forEach((TL) => {
          if (usersInTeam.includes(TL)) {
            userIds.push(TL);
          }
        });
      } else if (assistantManager && assistantManager.length > 0) {
        userSelected = true;
        assistantManager.forEach((am) => {
          if (usersInTeam.includes(am)) {
            userIds.push(am);
          }
        });
      } else if (manager && manager.length > 0) {
        userSelected = true;
        manager.forEach((mn) => {
          if (usersInTeam.includes(mn)) {
            userIds.push(mn);
          }
        });
      } else {
        usersInTeam.forEach((user) => userIds.push(user));
      }

      if (userSelected) {
        match.push({
          createdBy: {
            $in: userIds,
          },
        });
      } else {
        match.push({
          $or: [
            {
              createdBy: {
                $in: userIds,
              },
            },
            {
              agents: {
                $in: [req.user._id],
              },
            },
          ],
        });
      }
      // match.push({
      //   createdBy: {
      //     $in: userIds,
      //   },
      // });
      meetings = await Meeting.find({
        $and: [...match],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });

      // const teamMeetings = await Meeting.find({
      //   $and: [...match, { self: false }],
      // })
      //   .populate("lead")
      //   .populate({
      //     path: "lead",
      //     populate: [
      //       {
      //         path: "team",
      //         select: "-agents",
      //       },
      //     ],
      //   })
      //   .populate("createdBy", "name role")
      //   .sort({ createdAt: -1 });

      // meetings = [...selfMeetings, ...teamMeetings];
    } else if (req.user.role === "manager") {
      let userSelected = false;
      const usersInTeam = [];
      usersInTeam.push(req.user._id);
      const teams = await Team.find({ manager: req.user._id });

      //itrate over teams and get unique users
      teams.forEach((team) => {
        if (
          team.assistantManager &&
          !usersInTeam.includes(team.assistantManager)
        ) {
          usersInTeam.push(team.assistantManager.toString());
        }
        if (team.teamLead && !usersInTeam.includes(team.teamLead)) {
          usersInTeam.push(team.teamLead.toString());
        }
        team.agents.forEach((agent) => {
          if (agent && !usersInTeam.includes(agent)) {
            usersInTeam.push(agent.toString());
          }
        });
      });

      if (agent && agent.length > 0) {
        userSelected = true;
        agent.forEach((ag) => {
          if (usersInTeam.includes(ag)) {
            userIds.push(ag);
          }
        });
      } else if (teamLead && teamLead.length > 0) {
        userSelected = true;
        teamLead.forEach((TL) => {
          if (usersInTeam.includes(TL)) {
            userIds.push(TL);
          }
        });
      } else if (assistantManager && assistantManager.length > 0) {
        userSelected = true;
        assistantManager.forEach((am) => {
          if (usersInTeam.includes(am)) {
            userIds.push(am);
          }
        });
      } else {
        usersInTeam.forEach((user) => userIds.push(user));
      }

      if (userSelected) {
        match.push({
          createdBy: {
            $in: userIds,
          },
        });
      } else {
        match.push({
          $or: [
            {
              createdBy: {
                $in: userIds,
              },
            },
            {
              agents: {
                $in: [req.user._id],
              },
            },
          ],
        });
      }

      meetings = await Meeting.find({
        $and: [...match],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "assistant_manager") {
      let userSelected = false;
      const usersInTeam = [];
      usersInTeam.push(req.user._id);
      const teams = await Team.find({ assistantManager: req.user._id });

      //itrate over teams and get unique users
      teams.forEach((team) => {
        if (team.teamLead && !usersInTeam.includes(team.teamLead)) {
          usersInTeam.push(team.teamLead.toString());
        }
        team.agents.forEach((agent) => {
          if (agent && !usersInTeam.includes(agent)) {
            usersInTeam.push(agent.toString());
          }
        });
      });

      if (agent && agent.length > 0) {
        userSelected = true;
        agent.forEach((ag) => {
          if (usersInTeam.includes(ag)) {
            userIds.push(ag);
          }
        });
      } else if (teamLead && teamLead.length > 0) {
        userSelected = true;
        teamLead.forEach((TL) => {
          if (usersInTeam.includes(TL)) {
            userIds.push(TL);
          }
        });
      } else {
        usersInTeam.forEach((user) => userIds.push(user));
      }

      if (userSelected) {
        match.push({
          createdBy: {
            $in: userIds,
          },
        });
      } else {
        match.push({
          $or: [
            {
              createdBy: {
                $in: userIds,
              },
            },
            {
              agents: {
                $in: [req.user._id],
              },
            },
          ],
        });
      }

      meetings = await Meeting.find({
        $and: [...match],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "team_lead") {
      let userSelected = false;
      const usersInTeam = [];
      usersInTeam.push(req.user._id);
      const teams = await Team.find({ teamLead: req.user._id });

      //itrate over teams and get unique users
      teams.forEach((team) => {
        team.agents.forEach((agent) => {
          if (agent && !usersInTeam.includes(agent)) {
            usersInTeam.push(agent.toString());
          }
        });
      });

      if (agent && agent.length > 0) {
        userSelected = true;
        agent.forEach((ag) => {
          if (usersInTeam.includes(ag)) {
            userIds.push(ag);
          }
        });
      } else {
        usersInTeam.forEach((user) => userIds.push(user));
      }

      if (userSelected) {
        match.push({
          createdBy: {
            $in: userIds,
          },
        });
      } else {
        match.push({
          $or: [
            {
              createdBy: {
                $in: userIds,
              },
            },
            {
              agents: {
                $in: [req.user._id],
              },
            },
          ],
        });
      }

      meetings = await Meeting.find({
        $and: [...match],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });
    } else {
      meetings = await Meeting.find({
        $and: [
          ...match,
          {
            $or: [
              { createdBy: req.user._id },
              {
                agents: {
                  $in: [req.user._id],
                },
              },
            ],
          },
        ],
      })
        .populate({
          path: "lead",
          populate: [
            {
              path: "team",
              select: "-agents",
            },
          ],
        })
        .populate("createdBy", "name role")
        .sort({ createdAt: -1 });
    }

    res.status(200).json(meetings);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getTodaysMeetings", verifyToken, async (req, res) => {
  const userObjId = new mongoose.Types.ObjectId(req.user._id);
  const startDate = dayjs(new Date()).startOf("day").toDate();
  const endDate = dayjs(new Date()).endOf("day").toDate();

  try {
    const options = await Meeting.aggregate([
      {
        $match: {
          createdBy: userObjId,
          scheduleDate: {
            $gte: startDate,
            $lt: endDate,
          },
        },
      },
      // {
      //   $addFields:  {
      //     lastMeeting: { $arrayElemAt: ["$meetings", -1] }
      //   }
      // },
      {
        $project: {
          lead: 1,
          // lastMeeting: 1
        },
      },
      {
        $lookup: {
          from: "leads",
          localField: "lead",
          foreignField: "_id",
          as: "leadUser",
        },
      },
      {
        $unwind: "$leadUser",
      },
      {
        $addFields: {
          value: "$_id",
          label: {
            $concat: [
              { $ifNull: ["$leadUser.clientName", ""] }, // Provide an empty string if clientCity is null
              // " ",
              // { $ifNull: ["$leadUser.clientEmail", ""] } // Provide an empty string if clientCountry is null
            ],
          },
        },
      },
      {
        $project: {
          value: 1,
          label: 1,
        },
      },
    ]);

    res.status(200).json({ options });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

// get all latest meeting
router.get("/getLatestMeetings/:leadId", verifyToken, async (req, res) => {
  let { leadId } = req.params;
  console.log("leadId", leadId);
  if (!mongoose.Types.ObjectId.isValid(leadId)) {
    return res.status(400).json({ message: "Invalid lead ID" });
  }
  const leadObjectId = new mongoose.Types.ObjectId(leadId);

  try {
    const aggPipeline = [
      { $match: { lead: leadObjectId } },
      {
        $project: {
          lead: 1,
          latestMeeting: { $arrayElemAt: ["$meetings", -1] },
        },
      },
    ];
    const meetingDoc = await Meeting.aggregate(aggPipeline);
    console.log("meetingDoc", meetingDoc);

    if (meetingDoc.length == 0) {
      return res
        .status(404)
        .json({ message: "No meeting document found for the given lead ID" });
    }
    console.log(meetingDoc);

    return res.status(200).json({
      data: meetingDoc,

      message: "Latest meeting fetched successfully",
    });
  } catch (error) {
    console.error("Error fetching latest meeting:", error.message);
    return res.status(500).json({
      message: "An error occurred while fetching the meeting",
      error: error.message,
    });
  }
});

module.exports = router;
