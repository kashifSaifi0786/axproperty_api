const router = require("express").Router();
const Booking = require("../model/booking");
const Lead = require("../model/lead");
const Meeting = require("../model/meeting");
const Team = require("../model/team");
const User = require("../model/user");
const Developer = require("../model/developers");
const upload = require("../middleware/upload");
const {
  verifyToken,
  isAdminAndSrManager,
  isSupAdmin,
  isSupAndSubAdmin,
  permissionAccess,
} = require("../middleware/access");
const cloudinary = require("cloudinary").v2;
const mailService = require("../mailService");
const {
  publicIdGenerator,
  findCommonIds,
  paginationKeys,
  dayjs,
  formatDate,
  formatTime,
  escapeRegExp,
} = require("../utils/commonMethod");
const mongoose = require("mongoose");
const ObjectId = mongoose.Types.ObjectId;
const uploadImage = require("../utils/uploadImage");
const { Expo } = require("expo-server-sdk");
const socket = require("../socket");
const {
  bookingPipeline,
  constructPipeline,
  supSubAdminArr,
} = require("../utils/common");
const {
  getTeamUsers,
  populateAgentInfo,
  checkInTeam,
} = require("../controllers/common");
const { verify } = require("jsonwebtoken");
const { getStartOf } = require("./dashboard");
const { bookingQuery } = require("../utils/commonQueries");
const { bookingExcel } = require("../controllers/excel");
const {
  bookingEntryStatusObj,
  paymentModeObj,
  leadTypeObj,
  paymentStatusKeys,
  cancelbusinessArr,
  eoiCanceledArr,
  interestBusinessArr,
  confirmBusinessArr,
  selfObj,
  userRoles,
} = require("../utils/menuItems");

const exceljs = require("exceljs");
const {
  initialIncentive,
  incentiveMoveToBooking,
} = require("../controllers/incentive");
const { updateBookingPayment } = require("../controllers/booking");
const {
  initialCalcTeamIncentives,
} = require("../controllers/TeamIncentive/teamIncentive");

let cancellationStatus = ["deal_cancelled", "rejected", "reject_timeout"];

router.post(
  "/V2",
  [verifyToken, permissionAccess("Bookings", "add")],
  async (req, res) => {
    const {
      developer,
      relationshipManager,
      meeting,
      projectName,
      clientName,
      clientMobile,
      clientEmail,
      ownership,
      ownerShipDetails = [],
      unit,
      areaSQFT,
      total,
      propertyDetails,
      paymentPlan,
      paymentMode,
      token,
      bookingAmount,
      clientLoyalty,
      clientLoyaltyPerc,
      brokerReferral,
      brokerReferralPerc,
      commission,
      commissionPerc,
      netCommission,
      date,
      inputStatus,
      paymentStatus,
      remarks,
      passportNumber,
      dateOfBirth,
      typeOfProperty,
      address,
      agents = [],

      paymentProofArr = [],
      otherDocs = [],
      paymentProof = "",
      paymentProof2 = "",
      passport = "",
      passport2 = "",
      emiratesID = "",
      emiratesID2 = "",
      visa = "",
      visa2 = "",
      bookingForm = "",
    } = req.body;

    const booking = new Booking({
      developer,
      relationshipManager,
      meeting,
      projectName,
      clientName,
      clientMobile,
      clientEmail,
      ownership,
      unit,
      areaSQFT,
      total,
      propertyDetails,
      paymentPlan,
      paymentMode,
      token,
      bookingAmount,
      clientLoyalty,
      clientLoyaltyPerc,
      brokerReferral,
      brokerReferralPerc,
      commission,
      commissionPerc,
      netCommission,
      date,
      inputStatus,
      paymentStatus,
      remarks,
      passportNumber,
      dateOfBirth,
      typeOfProperty,
      address,
      agents,
      ownerShipDetails,

      // file URLs
      paymentProofArr,
      otherDocs,
      paymentProof,
      paymentProof2,
      passport,
      passport2,
      emiratesID,
      emiratesID2,
      visa,
      visa2,
      bookingForm,
    });

    const connection = socket.connection();
    //users for notifications
    const notifyUsers = [];
    const expo = new Expo();
    const messages = [];

    try {
      // const booking = new Booking(parsedData);
      booking.createdBy = req.user._id;
      const meeting = await Meeting.findOne({ _id: booking.meeting }).populate(
        "lead"
      );

      if (!meeting) {
        return res.status(404).json("Meeting not found");
      }
      if (!meeting.lead) {
        return res.status(404).json("Lead not found");
      }

      let lead = meeting.lead;
      booking.lead = meeting.lead;
      booking.clientName = clientName;
      booking.clientEmail = clientEmail;
      booking.clientMobile = clientMobile;
      booking.ownership = ownership;
      booking.type = lead.type;
      booking.whatsapp = lead.whatsapp;
      booking.createdByName = req.user.name;

      // save current team
      let assigendUser = req.user._id;
      let teamForSnapShot = undefined;
      const leadInfo = await Lead.findById(lead);
      if (leadInfo && leadInfo.assign) {
        assigendUser = leadInfo.assign;
        teamForSnapShot = await Team.findOne({
          $or: [
            { srManager: assigendUser },
            { manager: assigendUser },
            { assistantManager: assigendUser },
            { teamLead: assigendUser },
            { agents: { $in: [assigendUser] } },
          ],
        });
      } else {
        teamForSnapShot = await Team.findOne({
          $or: [
            { srManager: assigendUser },
            { manager: assigendUser },
            { assistantManager: assigendUser },
            { teamLead: assigendUser },
            { agents: { $in: [assigendUser] } },
          ],
        });
      }

      if (teamForSnapShot) {
        booking.teamSnapshot = {
          teamId: teamForSnapShot._id,
          srManager: teamForSnapShot.srManager,
          manager: teamForSnapShot.manager,
          assistantManager: teamForSnapShot.assistantManager,
          teamLead: teamForSnapShot.teamLead,
          agents: teamForSnapShot.agents,
        };
      }

      let agentIds = booking.agents.map((agent) => agent._id);
      //populating agents, adding name, role and more
      booking.agents = await populateAgentInfo(booking.agents, agentIds);

      let lineManagerIds = [];

      await Promise.all(
        booking.agents?.map(async (ag) => {
          const team = await Team.findOne({
            $or: [
              { srManager: ag._id },
              { manager: ag._id },
              { assistantManager: ag._id },
              { teamLead: ag._id },
              {
                agents: {
                  $in: [ag._id],
                },
              },
            ],
          });

          if (ag.role === userRoles.agent) {
            lineManagerIds.push(
              ...[team.teamLead, team.assistantManager, team.manager]
            );
          } else if (ag.role === userRoles.team_lead) {
            lineManagerIds.push(...[team.assistantManager, team.manager]);
          } else if (ag.role === userRoles.assistant_manager) {
            lineManagerIds.push(team.manager);
          }
        })
      );

      const users = await User.find({
        $or: [
          {
            _id: {
              $in: lineManagerIds,
            },
          },
          {
            _id: {
              $in: agentIds,
            },
          },
        ],
      });

      await booking.save();

      let emails = [];

      //static emails add by clients requiest
      if (process.env.NODE_ENV === "production") {
        emails.push(
          "syed.umair@axproperty.com",
          "hr@axproperty.com",
          "suraj@axproperty.com",
          "nadeem@axproperty.com"
        );
      }

      let message = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Email Template</title>
    <style>
        body { font-family: Arial, sans-serif; padding: 20px; }
        table { width: 100%; border-collapse: collapse; border: 1px solid #000; margin-bottom: 20px; }
        td { border: 1px solid #000; padding: 10px; }
        .section-title { font-size: 18px; font-weight: bold; text-align: center; padding: 10px; border-bottom: 1px solid #000; }
        .bold { font-weight: bold; }
    </style>
</head>
<body>

    <p>Booking of <strong>${
      meeting.lead.clientName
    }</strong> created by <strong>${req.user.name}</strong>.</p>

    <!-- Client Information -->
    <table>
        <tr><td colspan="2" class="section-title">Client Information</td></tr>
        <tr><td class="bold">Source</td><td>${lead?.source || ""}</td></tr>
        <tr><td class="bold">Client Name</td><td>${lead.clientName}</td></tr>
        <tr><td class="bold">Mobile Number</td><td>${
          lead.clientMobile
        }</td></tr>
        <tr><td class="bold">Email Address</td><td>${lead.clientEmail}</td></tr>
        <tr><td class="bold">Type</td><td>${
          leadTypeObj[lead.type] || lead.type
        }</td></tr>

        <tr><td class="bold">Address</td><td>${meeting.clientAddress}</td></tr>
        <tr><td class="bold">Country</td><td>${meeting.clientCountry}</td></tr>
      <tr><td class="bold">Date of Birth</td><td>${new Date(
        booking.dateOfBirth
      ).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })}</td></tr>

       
    </table>


    <!-- Project Information -->
    <table>
        <tr><td colspan="2" class="section-title">Project Information</td></tr>
        <tr><td class="bold">Project Name</td><td>${
          booking.projectName
        }</td></tr>
        <tr><td class="bold">Unit Number</td><td>${booking.unit}</td></tr>
        <tr><td class="bold">Area SQFT</td><td>${booking.areaSQFT}</td></tr>
    </table>
    <!-- Payment Plans -->
    <table>
        <tr><td colspan="2" class="section-title">Payment Plans</td></tr>
        <tr><td class="bold">Payment Plan</td><td>${
          booking.paymentPlan
        }</td></tr>
        <tr><td class="bold">Mode of Payment</td><td>${
          booking.paymentMode
        }</td></tr>
      <tr><td class="bold">Token Paid</td><td>${
        selfObj[booking.token]
      }</td></tr>
</td></tr>
        <tr><td class="bold">Booking Amount</td><td>${
          booking.bookingAmount
        }</td></tr>
    </table>

    <!-- Commission Information -->
    <table>
        <tr><td colspan="2" class="section-title">Commission Information</td></tr>
        <tr><td class="bold">Client Loyalty</td><td>${booking.clientLoyalty} (${
        booking.clientLoyaltyPerc
      }%)</td></tr>
        <tr><td class="bold">Broker Referral</td><td>${
          booking.brokerReferral
        } (${booking.brokerReferralPerc}%)</td></tr>
        <tr><td class="bold">Gross Revenue</td><td>${booking.commission} (${
        booking.commissionPerc
      }%)</td></tr>
        <tr><td class="bold">Net Revenue</td><td>${
          booking.netCommission
        }</td></tr>
    </table>

</body>
</html>
`;

      emails.push("mohdkashif1008@gmail.com");
      users.forEach(async (user) => {
        emails.push(user.email);
        notifyUsers.push(user._id);

        if (user.deviceId) {
          if (Expo.isExpoPushToken(user.deviceId)) {
            messages.push({
              to: user.deviceId,
              title: "New Booking",
              body: message,
            });
          }
        }

        user.notifications.unshift({
          message: "New Booking",
          type: "Booking",
          dataId: booking._id.toString(),
        });
        await user.save();
      });

      const mailOptions = {
        from: process.env.SMTP_EMAIL, // Sender's email address
        to: `${emails.join(", ")}`, // Recipient's email address
        subject: "Booking",
        html: message,
      };

      if (connection) {
        connection.emit("Add Booking", {
          actionBy: req.user._id,
          type: "Booking",
          id: booking._id,
          participents: [],
          notifyUsers,
          message,
        });
      }
      mailService(mailOptions);

      expo.sendPushNotificationsAsync(messages);

      res.status(200).json("Booking saved successfully");
    } catch (error) {
      console.log(error);
      res.status(500).json("Internal server error");
    }
  }
);

router.post(
  "/",
  [
    upload.fields([
      { name: "paymentProof", maxCount: 1 },
      { name: "paymentProofArr", maxCount: 8 },
      { name: "otherDocs", maxCount: 4 },
      { name: "paymentProof2", maxCount: 1 },
      { name: "passport", maxCount: 1 },
      { name: "passport2", maxCount: 1 },
      { name: "emiratesID", maxCount: 1 },
      { name: "emiratesID2", maxCount: 1 },
      { name: "visa", maxCount: 1 },
      { name: "visa2", maxCount: 1 },
      { name: "bookingForm", maxCount: 1 },
    ]),
    verifyToken,
  ],
  async (req, res) => {
    console.log("hjkjkjkkj");
    const { data } = req.body;
    console.log("req.body", req.body);
    const {
      paymentProofArr,
      otherDocs,
      paymentProof,
      paymentProof2,
      passport,
      passport2,
      emiratesID,
      emiratesID2,
      visa,
      visa2,
      bookingForm,
    } = req.files;
    const parsedData = JSON.parse(data);
    console.log("parsedData", parsedData);
    const connection = socket.connection();
    //users for notifications
    const notifyUsers = [];
    const expo = new Expo();
    const messages = [];

    try {
      const booking = new Booking(parsedData);
      console.log("booking aaya kya??????????????????????????? ", booking);
      booking.createdBy = req.user._id;
      const meeting = await Meeting.findOne({ _id: booking.meeting }).populate(
        "lead"
      );

      if (!meeting) {
        return res.status(404).json("Meeting not found");
      }
      if (!meeting.lead) {
        return res.status(404).json("Lead not found");
      }

      let lead = meeting.lead;
      // console.log("Line n71", booking);
      booking.lead = meeting.lead;
      booking.clientName = booking.clientName;
      booking.clientEmail = booking.clientEmail;
      booking.clientMobile = booking.clientMobile;
      booking.ownership = booking.ownership;
      booking.type = lead.type;
      booking.whatsapp = lead.whatsapp;
      booking.createdByName = req.user.name;

      // save current team
      let assigendUser = req.user._id;
      let teamForSnapShot = undefined;
      const leadInfo = await Lead.findById(lead);
      if (leadInfo && leadInfo.assign) {
        assigendUser = leadInfo.assign;
        teamForSnapShot = await Team.findOne({
          $or: [
            { srManager: assigendUser },
            { manager: assigendUser },
            { assistantManager: assigendUser },
            { teamLead: assigendUser },
            { agents: { $in: [assigendUser] } },
          ],
        });
      } else {
        teamForSnapShot = await Team.findOne({
          $or: [
            { srManager: assigendUser },
            { manager: assigendUser },
            { assistantManager: assigendUser },
            { teamLead: assigendUser },
            { agents: { $in: [assigendUser] } },
          ],
        });
      }

      if (teamForSnapShot) {
        booking.teamSnapshot = {
          teamId: teamForSnapShot._id,
          srManager: teamForSnapShot.srManager,
          manager: teamForSnapShot.manager,
          assistantManager: teamForSnapShot.assistantManager,
          teamLead: teamForSnapShot.teamLead,
          agents: teamForSnapShot.agents,
        };
      }

      const team =
        req.user.role !== "sup_admin" && req.user.role !== "sub_admin"
          ? await Team.findOne({
              $or: [
                { srManager: req.user._id },
                { manager: req.user._id },
                { assistantManager: req.user._id },
                { teamLead: req.user._id },
                {
                  agents: {
                    $in: [req.user._id],
                  },
                },
              ],
            })
          : null;

      let agentIds = booking.agents.map((agent) => agent._id);
      const users = team
        ? await User.find({
            $or: [
              { _id: req.user._id },
              { _id: team.srManager },
              {
                _id: {
                  $in: agentIds,
                },
              },
            ],
          })
        : await User.find({
            $or: [
              { _id: req.user._id },
              {
                _id: {
                  $in: agentIds,
                },
              },
            ],
          });

      if (paymentProofArr && paymentProofArr.length > 0) {
        const uploadPromises = paymentProofArr.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "Payment_Proof",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        booking.paymentProofArr = resolve;
      }

      if (otherDocs && otherDocs.length > 0) {
        const uploadPromises = otherDocs.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "Other_Docs",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        booking.otherDocs = resolve;
      }
      if (passport && passport[0]) {
        const secure_url = await uploadImage(passport[0], {
          folder: "Passport",
        });
        booking.passport = secure_url;
      }
      if (passport2 && passport2[0]) {
        const secure_url = await uploadImage(passport2[0], {
          folder: "Passport",
        });
        booking.passport2 = secure_url;
      }
      if (emiratesID && emiratesID[0]) {
        const secure_url = await uploadImage(emiratesID[0], {
          folder: "Emirates_ID",
        });
        booking.emiratesID = secure_url;
      }
      if (emiratesID2 && emiratesID2[0]) {
        const secure_url = await uploadImage(emiratesID2[0], {
          folder: "Emirates_ID",
        });
        booking.emiratesID2 = secure_url;
      }
      if (visa && visa[0]) {
        const secure_url = await uploadImage(visa[0], { folder: "Visa" });
        booking.visa = secure_url;
      }
      if (visa2 && visa2[0]) {
        const secure_url = await uploadImage(visa2[0], { folder: "Visa" });
        booking.visa2 = secure_url;
      }
      if (bookingForm && bookingForm[0]) {
        const secure_url = await uploadImage(bookingForm[0], {
          folder: "bookingForm",
        });
        booking.bookingForm = secure_url;
      }

      //adding agent
      booking.agents = await populateAgentInfo(booking.agents, agentIds);
      console.log("booking save hua ki nahi 34332333333", booking);

      await booking.save();

      let emails = [];
      // emails.push("ahilsaif573@gmail.com");

      //       let message = `Booking of ${meeting.lead.clientName} created by ${req.user.name}.\n
      // Project Name: ${booking.projectName}
      // Unit: ${booking.unit}
      // Area (SQFT): ${booking.areaSQFT}
      // Remarks: ${booking.remarks}
      // Total: ${booking.total}
      // Type of Property: ${booking.typeOfProperty}
      // `;

      //       // Booking Amount and Remarks
      //       message += `Passport Number: ${booking.passportNumber}
      // Booking Amount: ${booking.bookingAmount}
      // Remarks: ${booking.remarks}`;
      let message = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Email Template</title>
    <style>
        body { font-family: Arial, sans-serif; padding: 20px; }
        table { width: 100%; border-collapse: collapse; border: 1px solid #000; margin-bottom: 20px; }
        td { border: 1px solid #000; padding: 10px; }
        .section-title { font-size: 18px; font-weight: bold; text-align: center; padding: 10px; border-bottom: 1px solid #000; }
        .bold { font-weight: bold; }
    </style>
</head>
<body>

    <p>Booking of <strong>${
      meeting.lead.clientName
    }</strong> created by <strong>${req.user.name}</strong>.</p>

    <!-- Client Information -->
    <table>
        <tr><td colspan="2" class="section-title">Client Information</td></tr>
        <tr><td class="bold">Source</td><td>${lead?.source || ""}</td></tr>
        <tr><td class="bold">Client Name</td><td>${lead.clientName}</td></tr>
        <tr><td class="bold">Mobile Number</td><td>${
          lead.clientMobile
        }</td></tr>
        <tr><td class="bold">Email Address</td><td>${lead.clientEmail}</td></tr>
        <tr><td class="bold">Type</td><td>${
          leadTypeObj[lead.type] || lead.type
        }</td></tr>

        <tr><td class="bold">Address</td><td>${meeting.clientAddress}</td></tr>
        <tr><td class="bold">Country</td><td>${meeting.clientCountry}</td></tr>
      <tr><td class="bold">Date of Birth</td><td>${new Date(
        booking.dateOfBirth
      ).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })}</td></tr>

       
    </table>


    <!-- Project Information -->
    <table>
        <tr><td colspan="2" class="section-title">Project Information</td></tr>
        <tr><td class="bold">Project Name</td><td>${
          booking.projectName
        }</td></tr>
        <tr><td class="bold">Unit Number</td><td>${booking.unit}</td></tr>
        <tr><td class="bold">Area SQFT</td><td>${booking.areaSQFT}</td></tr>
    </table>
    <!-- Payment Plans -->
    <table>
        <tr><td colspan="2" class="section-title">Payment Plans</td></tr>
        <tr><td class="bold">Payment Plan</td><td>${
          booking.paymentPlan
        }</td></tr>
        <tr><td class="bold">Mode of Payment</td><td>${
          booking.paymentMode
        }</td></tr>
      <tr><td class="bold">Token Paid</td><td>${
        selfObj[booking.token]
      }</td></tr>
</td></tr>
        <tr><td class="bold">Booking Amount</td><td>${
          booking.bookingAmount
        }</td></tr>
    </table>

    <!-- Commission Information -->
    <table>
        <tr><td colspan="2" class="section-title">Commission Information</td></tr>
        <tr><td class="bold">Client Loyalty</td><td>${booking.clientLoyalty} (${
        booking.clientLoyaltyPerc
      }%)</td></tr>
        <tr><td class="bold">Broker Referral</td><td>${
          booking.brokerReferral
        } (${booking.brokerReferralPerc}%)</td></tr>
        <tr><td class="bold">Gross Revenue</td><td>${booking.commission} (${
        booking.commissionPerc
      }%)</td></tr>
        <tr><td class="bold">Net Revenue</td><td>${
          booking.netCommission
        }</td></tr>
    </table>

</body>
</html>
`;

      console.log(message);

      users.forEach(async (user) => {
        emails.push(user.email);
        notifyUsers.push(user._id);

        if (user.deviceId) {
          if (Expo.isExpoPushToken(user.deviceId)) {
            messages.push({
              to: user.deviceId,
              title: "New Booking",
              body: message,
            });
          }
        }

        user.notifications.unshift({
          message: "New Booking",
          type: "Booking",
          dataId: booking._id.toString(),
        });
        await user.save();
      });

      const mailOptions = {
        from: process.env.SMTP_EMAIL, // Sender's email address
        to: `${emails.join(", ")}`, // Recipient's email address
        subject: "Booking",
        html: message,
      };

      if (connection) {
        connection.emit("Add Booking", {
          actionBy: req.user._id,
          type: "Booking",
          id: booking._id,
          participents: [],
          notifyUsers,
          message,
        });
      }
      mailService(mailOptions);

      expo.sendPushNotificationsAsync(messages);

      res.status(200).json("Booking saved successfully");
    } catch (error) {
      console.log(error);
      res.status(500).json("Internal server error");
    }
  }
);

router.get("/", verifyToken, async (req, res) => {
  // console.log("dekho data aaya kya");
  const pipeline = [
    {
      $lookup: {
        from: "developers",
        localField: "developer",
        foreignField: "_id",
        as: "developer_info",
      },
    },
    {
      $set: {
        developer: {
          $cond: {
            if: { $gt: [{ $size: "$developer_info" }, 0] },
            then: { $arrayElemAt: ["$developer_info", 0] },
            else: "$developer",
          },
        },
      },
    },
    {
      $unset: "developer_info",
    },
  ];

  const {
    status,
    type,
    name,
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
    relationshipManager,
    projectName,
    inputStatus,
    developer,
    paymentStatus,
    paymentMode,
    token,
    search,
    businessStatus,
    exclude = "{}",
    teamId = null,
  } = req.query;
  const unit = parseInt(req.query.unit || 0);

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
    if (startDate || endDate) {
      console.log(startDate);
      const start = dayjs(startDate).startOf("day").toDate();
      const end = dayjs(endDate).endOf("day").toDate();
      const dateFilter = {};
      if (startDate) dateFilter.$gte = start;
      if (endDate) dateFilter.$lte = end;
      pipeline.push({
        $match: {
          // [downloadExcel === "true" ? "createdAt" : "date"]: dateFilter,
          date: dateFilter,
        },
      });
    }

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
      pipeline.push(...bookingPipeline);
    } else {
      const ids = await getTeamUsers(req.user);
      if (commonArr.length > 0 || teamMembers.length > 0) {
        let commonIds = findCommonIds(commonArr, ids);
        commonIds = commonIds.map((id) => id?.toString());
        commonIds = [...new Set([...commonIds, ...teamMembers])];
        commonIds = commonIds.filter((id) => !excludeIds.includes(id));
        if (commonIds.length > 0) {
          pipeline.push({
            $match: {
              createdBy: {
                $in: commonIds.map((id) => new mongoose.Types.ObjectId(id)),
              },
            },
          });
        } else if (commonIds.length === 0 && excludeIds.length > 0) {
          const userIds = ids
            .map((id) => id?.toString())
            .filter((id) => !excludeIds.includes(id))
            .map((id) => new mongoose.Types.ObjectId(id));
          pipeline.push(bookingQuery(req.user, userIds));
        }
      } else {
        pipeline.push(bookingQuery(req.user, ids));
      }

      pipeline.push(...bookingPipeline);
    }

    if (status) {
      pipeline.push({
        $match: {
          status,
        },
      });
    }
    if (businessStatus) {
      pipeline.push({
        $match: {
          businessStatus,
        },
      });
    }
    if (name) {
      pipeline.push({
        $match: { "lead.name": { $regex: name, $options: "i" } },
      });
    }
    if (clientName) {
      pipeline.push({
        $match: { "lead.clientName": { $regex: clientName, $options: "i" } },
      });
    }
    if (clientMobile) {
      pipeline.push({
        $match: {
          "lead.clientMobile": { $regex: clientMobile, $options: "i" },
        },
      });
    }
    if (clientEmail) {
      pipeline.push({
        $match: { "lead.clientEmail": { $regex: clientEmail, $options: "i" } },
      });
    }
    if (relationshipManager) {
      pipeline.push({
        $match: {
          relationshipManager: { $regex: relationshipManager, $options: "i" },
        },
      });
    }
    if (type) {
      pipeline.push({
        $match: {
          "lead.type": type,
        },
      });
    }

    if (unit) {
      pipeline.push({
        $match: { unit },
      });
    }
    if (projectName) {
      pipeline.push({
        $match: {
          projectName: { $regex: projectName, $options: "i" },
        },
      });
    }
    if (inputStatus && inputStatus.length > 0) {
      pipeline.push({
        $match: {
          inputStatus: {
            $in: inputStatus,
          },
        },
      });
    }
    if (developer && developer.length > 0) {
      pipeline.push({
        $match: {
          developer: {
            $in: developer,
          },
        },
      });
    }
    if (paymentStatus && paymentStatus.length > 0) {
      pipeline.push({
        $match: {
          paymentStatus: {
            $in: paymentStatus,
          },
        },
      });
    }
    if (paymentMode && paymentMode.length > 0) {
      pipeline.push({
        $match: {
          paymentMode: {
            $in: paymentMode,
          },
        },
      });
    }
    if (token) {
      pipeline.push({
        $match: {
          token,
        },
      });
    }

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

            { name: regex },
            { clientName: regex },
            { clientEmail: regex },
            { clientMobile: regex },
            { status: regex },
            { projectName: regex },
            { relationshipManager: regex },
            { propertyDetails: regex },
            { typeOfProperty: regex },
            { paymentMode: regex },
            { paymentStatus: regex },
            { passportNumber: regex },
            { address: regex },
            { emiratesID: regex },
            { ownership: regex },
            { businessStatus: regex },
            { "ownerShipDetails.clientName": regex },
            { "agents.name": regex },

            { "meeting.clientCity": regex },
            { "meeting.clientCountry": regex },
            { "meeting.clientAddress": regex },
            { "meeting.productPitch": regex },
            { "meeting.meetings.location": regex },

            { "developer.name": regex },
            { "developer.location": regex },

            // Add other fields you want to search in here
          ],
        },
      });
    }

    // } else if (req.user.role === "sr_manager") {
    //   const teams = await Team.find({ srManager: req.user._id });

    //   let ids = [];
    //   ids.push(req.user._id);

    //   //itrate over teams and get unique users
    //   teams.forEach((team) => {
    //     if (!ids.includes(team.manager)) {
    //       ids.push(team.manager);
    //     }
    //     if (!ids.includes(team.assistantManager)) {
    //       ids.push(team.assistantManager);
    //     }
    //     if (!ids.includes(team.teamLead)) {
    //       ids.push(team.teamLead);
    //     }
    //     team.agents.forEach((agent) => {
    //       if (!ids.includes(agent)) {
    //         ids.push(agent);
    //       }
    //     });
    //   });

    //   bookings = await Booking.find({
    //     $or: [
    //       {
    //         createdBy: {
    //           $in: ids,
    //         },
    //       },
    //       {
    //         "agents._id": {
    //           $in: [req.user._id],
    //         },
    //       },
    //     ],
    //   })
    //     .populate("meeting")
    //     .sort({ createdAt: -1 });
    // } else if (req.user.role === "manager") {
    //   const teams = await Team.find({ manager: req.user._id });
    //   const ids = [];
    //   ids.push(req.user._id);

    //   teams.forEach((team) => {
    //     ids.push(team.assistantManager);
    //     ids.push(team.teamLead);
    //     if (team.agents && team.agents.length > 0) {
    //       team.agents.forEach((ag) => {
    //         ids.push(ag);
    //       });
    //     }
    //   });

    //   bookings = await Booking.find({
    //     $or: [
    //       {
    //         createdBy: {
    //           $in: ids,
    //         },
    //       },
    //       {
    //         "agents._id": {
    //           $in: [req.user._id],
    //         },
    //       },
    //     ],
    //   })
    //     .populate("meeting")
    //     .sort({ createdAt: -1 });
    // } else if (req.user.role === "assistant_manager") {
    //   const teams = await Team.find({ assistantManager: req.user._id });
    //   const ids = [];
    //   ids.push(req.user._id);

    //   teams.forEach((team) => {
    //     ids.push(team.teamLead);
    //     if (team.agents && team.agents.length > 0) {
    //       team.agents.forEach((ag) => {
    //         ids.push(ag);
    //       });
    //     }
    //   });

    //   bookings = await Booking.find({
    //     $or: [
    //       {
    //         createdBy: {
    //           $in: ids,
    //         },
    //       },
    //       {
    //         "agents._id": {
    //           $in: [req.user._id],
    //         },
    //       },
    //     ],
    //   })
    //     .populate("meeting")
    //     .sort({ createdAt: -1 });
    // } else if (req.user.role === "team_lead") {
    //   const teams = await Team.find({ teamLead: req.user._id });
    //   const ids = [];
    //   ids.push(req.user._id);

    //   teams.forEach((team) => {
    //     if (team.agents && team.agents.length > 0) {
    //       team.agents.forEach((ag) => {
    //         ids.push(ag);
    //       });
    //     }
    //   });

    //   bookings = await Booking.find({
    //     $or: [
    //       {
    //         createdBy: {
    //           $in: ids,
    //         },
    //       },
    //       {
    //         "agents._id": {
    //           $in: [req.user._id],
    //         },
    //       },
    //     ],
    //   })
    //     .populate("meeting")
    //     .sort({ createdAt: -1 });
    // } else if (req.user.role === "agent") {
    //   bookings = await Booking.find({
    //     $or: [
    //       { createdBy: req.user._id },
    //       {
    //         "agents._id": {
    //           $in: [req.user._id],
    //         },
    //       },
    //     ],
    //   })
    //     .populate("meeting")
    //     .sort({ createdAt: -1 });
    // }

    if (downloadExcel === "true") {
      await bookingExcel(pipeline, res);
      return;
    } else {
      let aggregate = Booking.aggregate(pipeline).allowDiskUse(true);

      const paginatedData = await Booking.aggregatePaginate(aggregate, {
        page,
        limit,
        pagination,
        customLabels: paginationKeys(),
        allowDiskUse: true,
      });
      res.status(200).json(paginatedData);
    }
    // res.status(200).json(results);
  } catch (error) {
    console.log(error);
    res.status(500).json("Internal server error");
  }
});

router.post(
  "/caseFileUpload/:id",
  [upload.single("caseFile"), verifyToken],
  async (req, res) => {
    try {
      let secure_url = "";
      const booking = await Booking.findById(req.params.id);

      if (req.file) {
        secure_url = await uploadImage(req.file, {
          folder: "Case_File",
        });
      }

      booking.updateCase.push({
        remarks: req.body.remarks,
        file: secure_url,
      });

      await booking.save();
      res.status(200).json("Case File Uploaded");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  }
);

router.get("/getBookingDetailsById/:id", verifyToken, async (req, res) => {
  try {
    console.log(req.ip);
    const id = req.params.id;
    if (!id) return res.status(400).json("Booking ID is required");

    // const bookingId = new mongoose.Types.ObjectId(id);

    // console.log("booking Id", bookingId);

    // const booking = await Booking.aggregate([
    //   { $match: { _id: bookingId } },

    //   {
    //     $lookup: {
    //       from: "meetings",
    //       localField: "meeting",
    //       foreignField: "_id",
    //       as: "meeting",
    //     },
    //   },

    //   { $unwind: { path: "$meeting", preserveNullAndEmptyArrays: true } },

    //   {
    //     $lookup: {
    //       from: "leads",
    //       localField: "lead",
    //       foreignField: "_id",
    //       as: "lead",
    //     },
    //   },

    //   { $unwind: { path: "$lead", preserveNullAndEmptyArrays: true } },

    //   // {
    //   //   $lookup: {
    //   //     from: "developers",
    //   //     let: { developerId: { $toObjectId: "$developer" } },
    //   //     pipeline: [
    //   //       {
    //   //         $match: {
    //   //           $expr: {
    //   //             $eq: ["$_id", "$$developerId"],
    //   //           },
    //   //         },
    //   //       },
    //   //       {
    //   //         $project: {
    //   //           name: 1,
    //   //         },
    //   //       },
    //   //     ],
    //   //     as: "developer",
    //   //   },
    //   // },

    //   // { $unwind: { path: "$developer", preserveNullAndEmptyArrays: true } },
    // ]);

    const booking = await Booking.findById(id)
      .populate("lead")
      .populate("meeting")
      .populate("developer", "name");

    if (!booking) return res.status(404).json("Booking not found");
    res.status(200).json(booking);
  } catch (err) {
    console.log("booking details", err);
    res.status(500).json("Internal server error");
  }
});

router.post("/updateBookingByIdV2/:id", verifyToken, async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) return res.status(404).json("Booking not found");

    // Access Control
    if (
      req.user.role === "sup_admin" ||
      req.user.role === "sub_admin" ||
      req.user.role === "sr_manager" ||
      (booking.createdBy && booking.createdBy.toString() === req.user._id)
    ) {
      if (req.user.role !== "sup_admin" && booking.status === "approved") {
        return res.status(403).json("You are not allowed to do that");
      }
    } else {
      return res.status(403).json("You are not allowed to do that");
    }

    // Destructure input
    const {
      developer,
      relationshipManager,
      meeting,
      projectName,
      clientName,
      clientMobile,
      clientEmail,
      ownership,
      unit,
      areaSQFT,
      total,
      propertyDetails,
      paymentPlan,
      paymentMode,
      token,
      bookingAmount,
      clientLoyalty,
      clientLoyaltyPerc,
      brokerReferral,
      brokerReferralPerc,
      commission,
      commissionPerc,
      netCommission,
      date,
      inputStatus,
      paymentStatus,
      remarks,
      passportNumber,
      dateOfBirth,
      typeOfProperty,
      address,
      agents = [],
      ownerShipDetails = [],
      bookingForm,
      otherDocs = [],
      paymentProofArr = [],
    } = req.body;

    // Meeting update logic
    if (meeting !== booking.meeting?.toString()) {
      const meetingData = await Meeting.findById(meeting).populate(
        "lead",
        "-callLogs"
      );
      if (!meetingData || !meetingData.lead) {
        return res.status(404).json("Meeting or Lead not found");
      }

      booking.meeting = meeting;
      booking.lead = meetingData.lead._id;
      booking.clientName = clientName;
      booking.clientEmail = clientEmail;
      booking.clientMobile = clientMobile;
      booking.ownership = ownership;
      booking.type = meetingData.lead.type;
      booking.whatsapp = meetingData.lead.whatsapp;
    }

    // Set fields
    booking.set({
      developer,
      relationshipManager,
      projectName,
      clientName,
      clientMobile,
      clientEmail,
      ownership,
      unit,
      areaSQFT,
      total,
      propertyDetails,
      paymentPlan,
      paymentMode,
      token,
      bookingAmount,
      clientLoyalty,
      clientLoyaltyPerc,
      brokerReferral,
      brokerReferralPerc,
      commission,
      commissionPerc,
      netCommission,
      date,
      inputStatus,
      paymentStatus,
      remarks,
      passportNumber,
      dateOfBirth,
      typeOfProperty,
      address,
      ownerShipDetails,
      bookingForm,
      otherDocs,
      paymentProofArr,
    });

    // if (req.user.role !== "sup_admin") {
    //   booking.status = "pending";
    // }

    if (booking.status === "rejected") {
      booking.status = "pending";
    }

    // Agent logic
    const team = await Team.findOne({
      $or: [
        { srManager: booking.createdBy },
        { manager: booking.createdBy },
        { assistantManager: booking.createdBy },
        { teamLead: booking.createdBy },
        { agents: { $in: [booking.createdBy] } },
      ],
    });

    const participents = [];
    if (team) participents.push(team.srManager);
    participents.push(booking.createdBy);
    agents.forEach((ag) => participents.push(ag._id));

    booking.agents = await populateAgentInfo(
      agents,
      agents.map((a) => a._id)
    );

    await booking.save();

    const connection = socket.connection();
    if (connection) {
      connection.emit("Update Booking", {
        actionBy: req.user._id,
        type: "Booking",
        id: booking._id,
        participents,
        notifyUsers: [],
        message: "Update Booking",
      });
    }

    res.status(200).json("Booking updated successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});
router.post(
  "/updateBookingById/:id",
  [
    upload.fields([
      { name: "paymentProofArr", maxCount: 8 },
      { name: "otherDocs", maxCount: 4 },
      { name: "paymentProof", maxCount: 1 },
      { name: "paymentProof2", maxCount: 1 },
      { name: "passport", maxCount: 1 },
      { name: "passport2", maxCount: 1 },
      { name: "emiratesID", maxCount: 1 },
      { name: "emiratesID2", maxCount: 1 },
      { name: "visa", maxCount: 1 },
      { name: "visa2", maxCount: 1 },
      { name: "bookingForm", maxCount: 1 },
    ]),
    verifyToken,
  ],
  async (req, res) => {
    const { data, imageIndex, otherDocsIndex } = req.body;
    const {
      paymentProofArr,
      otherDocs,
      paymentProof,
      paymentProof2,
      passport,
      passport2,
      emiratesID,
      emiratesID2,
      visa,
      visa2,
      bookingForm,
    } = req.files;
    const parsedData = JSON.parse(data);
    const imageIndexParsed = JSON.parse(imageIndex || "[]");
    const otherDocsIndexParsed = JSON.parse(otherDocsIndex || "[]");
    const connection = socket.connection();
    const participents = [];

    try {
      const booking = await Booking.findById(req.params.id);
      if (!booking) return res.status(404).json("Booking not found");
      let paymentStatus = booking.paymentStatus;

      console.log("parsedData", parsedData, "\\n");
      console.log("booking", booking), "\\n";
      if (
        req.user.role === "sup_admin" ||
        req.user.role === "sub_admin" ||
        req.user.role === "sr_manager" ||
        (booking.createdBy && booking.createdBy.toString() === req.user._id)
      ) {
        if (req.user.role !== "sup_admin" && booking.status === "approved") {
          return res.status(403).json("You are not allowed to do that");
        }
      } else {
        return res.status(403).json("You are not allowed to do that");
      }

      let meetingId = parsedData.meeting;

      if (meetingId !== booking.meeting?.toString()) {
        console.log("inside", meetingId);
        const meeting = await Meeting.findOne({
          _id: meetingId,
        }).populate("lead", "-callLogs");

        if (!meeting) {
          return res.status(404).json("Meeting not found");
        }
        if (!meeting.lead) {
          return res.status(404).json("Lead not found");
        }

        let lead = meeting.lead;

        parsedData.lead = meeting.lead;
        parsedData.clientName = lead.clientName;
        parsedData.clientEmail = lead.clientEmail;
        parsedData.clientMobile = lead.clientMobile;
        parsedData.type = lead.type;
        parsedData.whatsapp = lead.whatsapp;
      }

      booking.$set(parsedData);

      if (req.user.role !== "sup_admin") {
        booking.status = "pending";
      }

      const team = await Team.findOne({
        $or: [
          { srManager: booking.createdBy },
          { manager: booking.createdBy },
          { assistantManager: booking.createdBy },
          { teamLead: booking.createdBy },
          {
            agents: {
              $in: [booking.createdBy],
            },
          },
        ],
      });

      let agentIds = booking.agents.map((agent) => agent._id);
      if (team) {
        participents.push(team.srManager);
      }
      participents.push(booking.createdBy);
      booking.agents.forEach((ag) => {
        participents.push(ag._id);
      });

      //passport update
      if (passport && passport[0]) {
        let folder, publicId;
        if (booking.passport) {
          folder = publicIdGenerator(booking.passport)[0];
          publicId = publicIdGenerator(booking.passport)[1];
        }

        const secure_url = booking.passport
          ? await uploadImage(passport[0], {
              public_id: `${folder}/${publicId}`,
              overwrite: true,
            })
          : await uploadImage(passport[0], {
              folder: "Passport",
            });

        booking.passport = secure_url;
      }

      //passport2 update
      if (passport2 && passport2[0]) {
        let folder, publicId;
        if (booking.passport2) {
          folder = publicIdGenerator(booking.passport2)[0];
          publicId = publicIdGenerator(booking.passport2)[1];
        }

        const secure_url = booking.passport2
          ? await uploadImage(passport2[0], {
              public_id: `${folder}/${publicId}`,
              overwrite: true,
            })
          : await uploadImage(passport2[0], {
              folder: "Passport",
            });

        booking.passport2 = secure_url;
      }

      //emiratesID update
      if (emiratesID && emiratesID[0]) {
        let folder, publicId;
        if (booking.emiratesID) {
          folder = publicIdGenerator(booking.emiratesID)[0];
          publicId = publicIdGenerator(booking.emiratesID)[1];
        }

        const secure_url = booking.emiratesID
          ? await uploadImage(emiratesID[0], {
              public_id: `${folder}/${publicId}`,
              overwrite: true,
            })
          : await uploadImage(emiratesID[0], {
              folder: "Emirates_ID",
            });

        booking.emiratesID = secure_url;
      }

      //emiratesID2 update
      if (emiratesID2 && emiratesID2[0]) {
        let folder, publicId;
        if (booking.emiratesID2) {
          folder = publicIdGenerator(booking.emiratesID2)[0];
          publicId = publicIdGenerator(booking.emiratesID2)[1];
        }

        const secure_url = booking.emiratesID2
          ? await uploadImage(emiratesID2[0], {
              public_id: `${folder}/${publicId}`,
              overwrite: true,
            })
          : await uploadImage(emiratesID2[0], {
              folder: "Emirates_ID",
            });

        booking.emiratesID2 = secure_url;
      }

      //visa update
      if (visa && visa[0]) {
        let folder, publicId;
        if (booking.visa) {
          folder = publicIdGenerator(booking.visa)[0];
          publicId = publicIdGenerator(booking.visa)[1];
        }

        const secure_url = booking.visa
          ? await uploadImage(visa[0], {
              public_id: `${folder}/${publicId}`,
              overwrite: true,
            })
          : await uploadImage(visa[0], {
              folder: "Visa",
            });

        booking.visa = secure_url;
      }

      //visa2 update
      if (visa2 && visa2[0]) {
        let folder, publicId;
        if (booking.visa2) {
          folder = publicIdGenerator(booking.visa2)[0];
          publicId = publicIdGenerator(booking.visa2)[1];
        }

        const secure_url = booking.visa2
          ? await uploadImage(visa2[0], {
              public_id: `${folder}/${publicId}`,
              overwrite: true,
            })
          : await uploadImage(visa2[0], {
              folder: "Visa",
            });

        booking.visa2 = secure_url;
      }

      //bookingForm update
      if (bookingForm && bookingForm[0]) {
        let folder, publicId;
        if (booking.bookingForm) {
          folder = publicIdGenerator(booking.bookingForm)[0];
          publicId = publicIdGenerator(booking.bookingForm)[1];
        }

        const secure_url = booking.bookingForm
          ? await uploadImage(bookingForm[0], {
              public_id: `${folder}/${publicId}`,
              overwrite: true,
            })
          : await uploadImage(bookingForm[0], {
              folder: "bookingForm",
            });

        booking.bookingForm = secure_url;
      }

      //updating payment proof images

      if (
        imageIndexParsed &&
        paymentProofArr &&
        imageIndexParsed.length === paymentProofArr.length
      ) {
        await Promise.all(
          imageIndexParsed.map(async (ind, index) => {
            let folder, publicId;
            let isExist = ind < booking.paymentProofArr.length;
            if (!paymentProofArr[index]) return false;

            if (isExist) {
              folder = publicIdGenerator(booking.paymentProofArr[ind])[0];
              publicId = publicIdGenerator(booking.paymentProofArr[ind])[1];
            }

            const secure_url = isExist
              ? await uploadImage(paymentProofArr[index], {
                  public_id: `${folder}/${publicId}`,
                  overwrite: true,
                })
              : await uploadImage(paymentProofArr[index], {
                  folder: "Payment_Proof",
                });

            if (isExist) {
              booking.paymentProofArr[ind] = secure_url;
            } else {
              booking.paymentProofArr.push(secure_url);
            }
          })
        );
      }

      //updating other docs images
      if (
        otherDocsIndexParsed &&
        otherDocs &&
        otherDocsIndexParsed.length === otherDocs.length
      ) {
        await Promise.all(
          otherDocsIndexParsed.map(async (ind, index) => {
            let folder, publicId;
            let isExist = ind < booking.otherDocs.length;
            if (!otherDocs[index]) return false;

            if (isExist) {
              folder = publicIdGenerator(booking.otherDocs[ind])[0];
              publicId = publicIdGenerator(booking.otherDocs[ind])[1];
            }

            const secure_url = isExist
              ? await uploadImage(otherDocs[index], {
                  public_id: `${folder}/${publicId}`,
                  overwrite: true,
                })
              : await uploadImage(otherDocs[index], {
                  folder: "Other_Docs",
                });

            if (isExist) {
              booking.otherDocs[ind] = secure_url;
            } else {
              booking.otherDocs.push(secure_url);
            }
          })
        );
      }

      booking.agents = await populateAgentInfo(booking.agents, agentIds);

      // return;
      const result = await booking.save();

      if (connection) {
        connection.emit("Update Booking", {
          actionBy: req.user._id,
          type: "Booking",
          id: booking._id,
          participents,
          notifyUsers: [],
          message: "Update Booking",
        });
      }

      //logic to move pending incentive to incentive

      res.status(200).json("Booking updated successfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  }
);

router.post(
  "/bookingApprovedById/:id",
  [verifyToken, permissionAccess("Bookings", "approveReject")],
  async (req, res) => {
    const connection = socket.connection();
    const notifyUsers = [];
    const expo = new Expo();
    const messages = [];
    let book = {};
    let lead = {};

    try {
      if (req.user.role === "sr_manager") {
        const booking = await Booking.findById(req.params.id).populate({
          path: "meeting",
          populate: "lead",
        });

        lead = booking.meeting ? booking.meeting.lead ?? {} : {};

        if (booking.status === "approved")
          return res.status(403).json("Booking already approved");

        const check = await checkInTeam(req.user, booking.createdBy);

        if (booking.createdBy && check.length > 0) {
          booking.status = "approved";
          notifyUsers.push(booking.createdBy);
          booking.agents.forEach((ag) => {
            notifyUsers.push(ag._id);
          });

          const users = await User.find({
            $or: [
              { _id: req.user._id },
              { _id: booking.agents.map((ag) => ag._id) },
            ],
          });

          const message = `Booking of ${lead.clientName || ""} is Approved`;

          users.forEach((user) => {
            if (user.deviceId) {
              if (Expo.isExpoPushToken(user.deviceId)) {
                messages.push({
                  to: user.deviceId,
                  title: "Booking Approved",
                  body: message,
                });
              }
            }
          });

          booking.remarks = req.body.remarks;
          book = await booking.save();
          setImmediate(async () => {
            try {
              await initialIncentive(booking);
              await initialCalcTeamIncentives(booking);
            } catch (err) {
              console.error("Background incentive calculation failed:", err);
            }
          });
        } else {
          return res.status(403).json("You are not allowed to do that");
        }
      } else {
        const booking = await Booking.findById(req.params.id).populate({
          path: "meeting",
          populate: "lead",
        });

        if (booking.status === "approved")
          return res.status(403).json("Booking already approved");

        lead = booking.meeting
          ? booking.meeting.lead
            ? booking.meeting.lead
            : {}
          : {};

        const team = await Team.findOne({
          $or: [
            { srManager: booking.createdBy },
            { manager: booking.createdBy },
            { assistantManager: booking.createdBy },
            { teamLead: booking.createdBy },
            {
              agents: {
                $in: [booking.createdBy],
              },
            },
          ],
        });

        let userQueryArr = [];
        if (team && team.srManager) userQueryArr.push({ _id: team.srManager });
        if (team && team.manager) userQueryArr.push({ _id: team.manager });
        if (team && team.assistantManager)
          userQueryArr.push({ _id: team.assistantManager });
        if (team && team.teamLead) userQueryArr.push({ _id: team.teamLead });

        const users = team
          ? await User.find({
              $or: [
                // { _id: team.srManager },
                // { _id: team.manager },
                // { _id: team.teamLead },
                ...userQueryArr,
                {
                  _id: {
                    $in: booking.agents.map((ag) => ag._id),
                  },
                },
              ],
            })
          : [];

        if (team) {
          notifyUsers.push(team.srManager);
          notifyUsers.push(team.manager);
          notifyUsers.push(team.teamLead);
        }

        booking.status = "approved";
        notifyUsers.push(booking.createdBy);
        booking.agents.forEach((ag) => {
          notifyUsers.push(ag._id);
        });

        const message = `Booking of ${lead.clientName || ""} is Approved`;

        users.forEach((user) => {
          if (user.deviceId) {
            if (Expo.isExpoPushToken(user.deviceId)) {
              messages.push({
                to: user.deviceId,
                title: "Booking Approved",
                body: message,
              });
            }
          }
        });

        booking.remarks = req.body.remarks;
        book = await booking.save();
        setImmediate(async () => {
          try {
            await initialIncentive(booking);
            await initialCalcTeamIncentives(booking);
          } catch (err) {
            console.error("Background incentive calculation failed:", err);
          }
        });
      }

      if (connection) {
        connection.emit("Approve Booking", {
          actionBy: req.user._id,
          type: "Booking",
          id: book._id,
          participents: [],
          notifyUsers,
          message: `Booking of ${lead.clientName || ""} is Approved`,
        });
      }

      expo.sendPushNotificationsAsync(messages);

      res.status(200).json("Booking Approved");
    } catch (error) {
      console.log(error);
      res.status(500).json("Internal server error");
    }
  }
);

router.post(
  "/bookingRejectedById/:id",
  [verifyToken, permissionAccess("Bookings", "approveReject")],
  async (req, res) => {
    const connection = socket.connection();
    const notifyUsers = [];
    const expo = new Expo();
    const messages = [];
    let book = {};
    let lead = {};

    try {
      if (req.user.role === "sr_manager") {
        const booking = await Booking.findById(req.params.id).populate({
          path: "meeting",
          populate: "lead",
        });

        const check = await checkInTeam(req.user, booking.createdBy);

        lead = booking.meeting
          ? booking.meeting.lead
            ? booking.meeting.lead
            : {}
          : {};

        if (booking.createdBy && check.length > 0) {
          notifyUsers.push(booking.createdBy);
          notifyUsers.push(...booking.agents.map((ag) => ag._id));
          booking.status = "rejected";

          const users = await User.find({
            $or: [
              { _id: req.user._id },
              { _id: booking.agents.map((ag) => ag._id) },
            ],
          });

          // const message = `Booking of ${lead.clientName || ""} is Rejected`;
          const message = req.body.remarks;

          users.forEach((user) => {
            if (user.deviceId) {
              if (Expo.isExpoPushToken(user.deviceId)) {
                messages.push({
                  to: user.deviceId,
                  title: "Booking Rejected",
                  body: message,
                });
              }
            }
          });

          booking.remarks = req.body.remarks;

          book = await booking.save();
        } else {
          return res.status(403).json("You are not allowed to do that");
        }
      } else {
        const booking = await Booking.findById(req.params.id).populate({
          path: "meeting",
          populate: "lead",
        });

        const team = await Team.findOne({
          $or: [
            { srManager: booking.createdBy },
            { manager: booking.createdBy },
            { assistantManager: booking.createdBy },
            { teamLead: booking.createdBy },
            {
              agents: {
                $in: [booking.createdBy],
              },
            },
          ],
        });

        let userQueryArr = [];
        if (team && team.srManager) userQueryArr.push({ _id: team.srManager });
        if (team && team.manager) userQueryArr.push({ _id: team.manager });
        if (team && team.assistantManager)
          userQueryArr.push({ _id: team.assistantManager });
        if (team && team.teamLead) userQueryArr.push({ _id: team.teamLead });

        const users = team
          ? await User.find({
              $or: [
                // { _id: team.srManager },
                // { _id: team.manager },
                // { _id: team.teamLead },
                ...userQueryArr,
                {
                  _id: {
                    $in: booking.agents.map((ag) => ag._id),
                  },
                },
              ],
            })
          : [];

        if (team) {
          notifyUsers.push(team.srManager);
          notifyUsers.push(team.manager);
          notifyUsers.push(team.teamLead);
        }

        const message = `Booking of ${lead.clientName || ""} is Rejected`;

        users.forEach((user) => {
          if (user.deviceId) {
            if (Expo.isExpoPushToken(user.deviceId)) {
              messages.push({
                to: user.deviceId,
                title: "Booking Rejected",
                body: message,
              });
            }
          }
        });

        notifyUsers.push(booking.createdBy);
        notifyUsers.push(...booking.agents.map((ag) => ag._id));
        booking.status = "rejected";
        lead = booking.meeting
          ? booking.meeting.lead
            ? booking.meeting.lead
            : {}
          : {};

        booking.remarks = req.body.remarks;
        book = await booking.save();
      }

      if (connection) {
        connection.emit("Reject Booking", {
          actionBy: req.user._id,
          type: "Booking",
          id: book._id,
          participents: [],
          notifyUsers,
          message: `Booking of ${lead.clientName || ""} is Rejected`,
        });
      }

      expo.sendPushNotificationsAsync(messages);

      res.status(200).json("Booking Rejected");
    } catch (error) {
      console.log(error);
      res.status(500).json("Internal server error");
    }
  }
);

router.post(
  "/deleteBookingsById",
  [verifyToken, permissionAccess("Bookings", "delete")],
  async (req, res) => {
    const connection = socket.connection();

    try {
      const bookings = await Booking.find({
        _id: {
          $in: req.body,
        },
      });

      const imageUrls = bookings.flatMap((booking) => [
        booking.paymentProof,
        booking.paymentProof2,
        booking.passport,
        booking.passport2,
        booking.emiratesID,
        booking.emiratesID2,
        booking.visa,
        booking.visa2,
        booking.bookingForm,
      ]);

      for (const image of imageUrls) {
        if (image) {
          const [folder, publicId] = publicIdGenerator(image);
          await cloudinary.uploader.destroy(`${folder}/${publicId}`);
        }
      }

      await Booking.deleteMany({
        _id: {
          $in: req.body,
        },
      });

      if (connection) {
        connection.emit("Delete Booking", {
          actionBy: req.user._id,
          type: "Booking",
          participents: [],
          notifyUsers: [],
        });
      }
      res.status(200).json("Bookings deleted successfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  }
);

router.get("/getCommissionData", verifyToken, async (req, res) => {
  try {
    let match = [];
    const startOfWeek = getStartOf("week");
    const startOfMonth = getStartOf("month");
    const startOfYear = getStartOf("year");

    if (!supSubAdminArr.includes(req.user.role)) {
      const ids = await getTeamUsers(req.user);
      match.push({
        $match: {
          $or: [
            { createdBy: { $in: ids } },
            { "agents._id": new mongoose.Types.ObjectId(req.user._id) },
          ],
        },
      });
    }

    // Weekly commission pipeline: Daily commission for the current week
    const weeklyPipeline = [
      ...match,
      // {
      //   $match: {
      //     status: "approved",
      //     createdAt: { $gte: startOfWeek, $lt: new Date() },
      //   },
      // },
      ...constructPipeline(
        {
          $match: {
            status: "approved",
            createdAt: { $gte: startOfWeek, $lt: new Date() },
          },
        },
        { dayOfWeek: { $dayOfWeek: "$createdAt" } },
        { _id: 0, dayOfWeek: "$_id.dayOfWeek", totalCommission: 1 },
        { dayOfWeek: 1 }
      ),
      {
        $project: {
          dayOfWeek: {
            $switch: {
              branches: [
                { case: { $eq: ["$dayOfWeek", 1] }, then: "Sun" },
                { case: { $eq: ["$dayOfWeek", 2] }, then: "Mon" },
                { case: { $eq: ["$dayOfWeek", 3] }, then: "Tue" },
                { case: { $eq: ["$dayOfWeek", 4] }, then: "Wed" },
                { case: { $eq: ["$dayOfWeek", 5] }, then: "Thu" },
                { case: { $eq: ["$dayOfWeek", 6] }, then: "Fri" },
                { case: { $eq: ["$dayOfWeek", 7] }, then: "Sat" },
              ],
              default: "Unknown",
            },
          },
          totalCommission: 1,
        },
      },
    ];

    // Monthly commission pipeline: Monthly commission for the current year
    const monthlyPipeline = [
      ...match,
      // {
      //   $match: {
      //     status: "approved",
      //     createdAt: { $gte: startOfYear, $lt: new Date() },
      //   },
      // },
      ...constructPipeline(
        {
          $match: {
            status: "approved",
            createdAt: { $gte: startOfYear, $lt: new Date() },
          },
        },
        { month: { $month: "$createdAt" }, year: { $year: "$createdAt" } },
        { _id: 0, year: "$_id.year", month: "$_id.month", totalCommission: 1 },
        { year: 1, month: 1 }
      ),
      {
        $project: {
          month: {
            $switch: {
              branches: [
                { case: { $eq: ["$month", 1] }, then: "Jan" },
                { case: { $eq: ["$month", 2] }, then: "Feb" },
                { case: { $eq: ["$month", 3] }, then: "Mar" },
                { case: { $eq: ["$month", 4] }, then: "Apr" },
                { case: { $eq: ["$month", 5] }, then: "May" },
                { case: { $eq: ["$month", 6] }, then: "Jun" },
                { case: { $eq: ["$month", 7] }, then: "Jul" },
                { case: { $eq: ["$month", 8] }, then: "Aug" },
                { case: { $eq: ["$month", 9] }, then: "Sep" },
                { case: { $eq: ["$month", 10] }, then: "Oct" },
                { case: { $eq: ["$month", 11] }, then: "Nov" },
                { case: { $eq: ["$month", 12] }, then: "Dec" },
              ],
              default: "Unknown",
            },
          },
          totalCommission: 1,
          year: 1,
        },
      },
    ];

    // Yearly commission pipeline: Yearly commission for all years
    const yearlyPipeline = [
      ...match,
      // { $match: { status: "approved" } },
      ...constructPipeline(
        { $match: { status: "approved" } },
        { year: { $year: "$createdAt" } },
        { _id: 0, year: "$_id.year", totalCommission: 1 },
        { year: 1 }
      ),
    ];

    const [weeklyCommission, monthlyCommission, yearlyCommission] =
      await Promise.all([
        Booking.aggregate(weeklyPipeline),
        Booking.aggregate(monthlyPipeline),
        Booking.aggregate(yearlyPipeline),
      ]);
    // console.log("weekly", weeklyPipeline);
    res
      .status(200)
      .json({ weeklyCommission, monthlyCommission, yearlyCommission });
  } catch (err) {
    console.error(err);
    res.status(500).json("Internal server error");
  }
});
// router.get("/getCommissionData", verifyToken, async (req, res) => {
//   const lastWeekDailyCommissionPipeline = [
//     {
//       $group: {
//         _id: {
//           dayOfWeek: { $dayOfWeek: "$createdAt" },
//         },
//         totalCommission: { $sum: "$commission" },
//       },
//     },
//     {
//       $project: {
//         _id: 0,
//         dayOfWeek: "$_id.dayOfWeek",
//         totalCommission: 1,
//       },
//     },
//     {
//       $sort: {
//         dayOfWeek: 1,
//       },
//     },
//     {
//       $project: {
//         dayOfWeek: {
//           $switch: {
//             branches: [
//               { case: { $eq: ["$dayOfWeek", 1] }, then: "Sun" },
//               { case: { $eq: ["$dayOfWeek", 2] }, then: "Mon" },
//               { case: { $eq: ["$dayOfWeek", 3] }, then: "Tue" },
//               { case: { $eq: ["$dayOfWeek", 4] }, then: "Wed" },
//               { case: { $eq: ["$dayOfWeek", 5] }, then: "Thur" },
//               { case: { $eq: ["$dayOfWeek", 6] }, then: "Fri" },
//               { case: { $eq: ["$dayOfWeek", 7] }, then: "Sat" },
//             ],
//             default: "Unknown",
//           },
//         },
//         totalCommission: 1,
//       },
//     },
//   ];

//   const commonMonthlyPipeline = [
//     {
//       $group: {
//         _id: {
//           year: { $year: "$createdAt" },
//           month: { $month: "$createdAt" },
//         },
//         totalCommission: { $sum: "$commission" },
//       },
//     },
//     {
//       $project: {
//         _id: 0,
//         year: "$_id.year",
//         month: "$_id.month",
//         totalCommission: 1,
//       },
//     },
//     {
//       $sort: {
//         year: 1,
//         month: 1,
//       },
//     },
//     //Remove comment for showing month in monthly commission
//     // {
//     //   $project: {
//     //     month: {
//     //       $switch: {
//     //         branches: [
//     //           { case: { $eq: ["$month", 1] }, then: "Jan" },
//     //           { case: { $eq: ["$month", 2] }, then: "Feb" },
//     //           { case: { $eq: ["$month", 3] }, then: "Mar" },
//     //           { case: { $eq: ["$month", 4] }, then: "Apr" },
//     //           { case: { $eq: ["$month", 5] }, then: "May" },
//     //           { case: { $eq: ["$month", 6] }, then: "Jun" },
//     //           { case: { $eq: ["$month", 7] }, then: "Jul" },
//     //           { case: { $eq: ["$month", 8] }, then: "Aug" },
//     //           { case: { $eq: ["$month", 9] }, then: "Sep" },
//     //           { case: { $eq: ["$month", 10] }, then: "Oct" },
//     //           { case: { $eq: ["$month", 11] }, then: "Nov" },
//     //           { case: { $eq: ["$month", 12] }, then: "Dec" },
//     //         ],
//     //         default: "Unknown",
//     //       },
//     //     },
//     //     totalCommission: 1,
//     //     year: 1,
//     //   },
//     // },
//   ];

//   const commonYearlyPipeline = [
//     {
//       $group: {
//         _id: {
//           year: { $year: "$createdAt" },
//         },
//         totalCommission: { $sum: "$commission" },
//       },
//     },
//     {
//       $project: {
//         _id: 0,
//         year: "$_id.year",
//         totalCommission: 1,
//       },
//     },
//     {
//       $sort: {
//         year: 1,
//       },
//     },
//   ];
//   if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
//     lastWeekDailyCommissionPipeline.unshift({
//       $match: {
//         createdAt: {
//           $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
//           $lt: new Date(), // Until now
//         },
//       },
//     });
//   } else if (req.user.role === "sr_manager") {
//     const teams = await Team.find({ srManager: req.user._id });

//     let ids = [];
//     ids.push(new ObjectId(req.user._id));

//     //itrate over teams and get unique users
//     teams.forEach((team) => {
//       if (!ids.includes(team.manager)) {
//         ids.push(team.manager);
//       }
//       if (!ids.includes(team.assistantManager)) {
//         ids.push(team.assistantManager);
//       }
//       if (!ids.includes(team.teamLead)) {
//         ids.push(team.teamLead);
//       }
//       team.agents.forEach((agent) => {
//         if (!ids.includes(agent)) {
//           ids.push(agent);
//         }
//       });
//     });

//     lastWeekDailyCommissionPipeline.unshift({
//       $match: {
//         $and: [
//           {
//             createdBy: {
//               $in: ids,
//             },
//           },
//           {
//             createdAt: {
//               $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
//               $lt: new Date(), // Until now
//             },
//           },
//         ],
//       },
//     });

//     commonMonthlyPipeline.unshift({
//       $match: {
//         createdBy: {
//           $in: ids,
//         },
//       },
//     });
//     commonYearlyPipeline.unshift({
//       $match: {
//         createdBy: {
//           $in: ids,
//         },
//       },
//     });
//   } else if (req.user.role === "manager") {
//     const teams = await Team.find({
//       manager: req.user._id,
//     });

//     let ids = [];
//     ids.push(new ObjectId(req.user._id));

//     //itrate over teams and get unique users
//     teams.forEach((team) => {
//       if (!ids.includes(team.assistantManager)) {
//         ids.push(team.assistantManager);
//       }
//       if (!ids.includes(team.teamLead)) {
//         ids.push(team.teamLead);
//       }
//       team.agents.forEach((agent) => {
//         if (!ids.includes(agent)) {
//           ids.push(agent);
//         }
//       });
//     });

//     lastWeekDailyCommissionPipeline.unshift({
//       $match: {
//         $and: [
//           {
//             createdBy: {
//               $in: ids,
//             },
//           },
//           {
//             createdAt: {
//               $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
//               $lt: new Date(), // Until now
//             },
//           },
//         ],
//       },
//     });

//     commonMonthlyPipeline.unshift({
//       $match: {
//         createdBy: {
//           $in: ids,
//         },
//       },
//     });
//     commonYearlyPipeline.unshift({
//       $match: {
//         createdBy: {
//           $in: ids,
//         },
//       },
//     });
//   } else if (req.user.role === "assistant_manager") {
//     const teams = await Team.find({
//       assistantManager: req.user._id,
//     });

//     let ids = [];
//     ids.push(new ObjectId(req.user._id));

//     //itrate over teams and get unique users
//     teams.forEach((team) => {
//       if (!ids.includes(team.teamLead)) {
//         ids.push(team.teamLead);
//       }
//       team.agents.forEach((agent) => {
//         if (!ids.includes(agent)) {
//           ids.push(agent);
//         }
//       });
//     });

//     lastWeekDailyCommissionPipeline.unshift({
//       $match: {
//         $and: [
//           {
//             createdBy: {
//               $in: ids,
//             },
//           },
//           {
//             createdAt: {
//               $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
//               $lt: new Date(), // Until now
//             },
//           },
//         ],
//       },
//     });

//     commonMonthlyPipeline.unshift({
//       $match: {
//         createdBy: {
//           $in: ids,
//         },
//       },
//     });
//     commonYearlyPipeline.unshift({
//       $match: {
//         createdBy: {
//           $in: ids,
//         },
//       },
//     });
//   } else if (req.user.role === "team_lead") {
//     const teams = await Team.find({
//       teamLead: req.user._id,
//     });

//     let ids = [];
//     ids.push(new ObjectId(req.user._id));

//     //itrate over teams and get unique users
//     teams.forEach((team) => {
//       team.agents.forEach((agent) => {
//         if (!ids.includes(agent)) {
//           ids.push(agent);
//         }
//       });
//     });

//     lastWeekDailyCommissionPipeline.unshift({
//       $match: {
//         $and: [
//           {
//             createdBy: {
//               $in: ids,
//             },
//           },
//           {
//             createdAt: {
//               $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
//               $lt: new Date(), // Until now
//             },
//           },
//         ],
//       },
//     });

//     commonMonthlyPipeline.unshift({
//       $match: {
//         createdBy: {
//           $in: ids,
//         },
//       },
//     });
//     commonYearlyPipeline.unshift({
//       $match: {
//         createdBy: {
//           $in: ids,
//         },
//       },
//     });
//   } else if (req.user.role === "agent") {
//     lastWeekDailyCommissionPipeline.unshift({
//       $match: {
//         $and: [
//           {
//             $or: [
//               { createdBy: new ObjectId(req.user._id) },
//               { "agents._id": new ObjectId(req.user._id) },
//             ],
//           },
//           {
//             createdAt: {
//               $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
//               $lt: new Date(), // Until now
//             },
//           },
//         ],
//       },
//     });

//     commonMonthlyPipeline.unshift({
//       $match: {
//         $or: [
//           { createdBy: new ObjectId(req.user._id) },
//           { "agents._id": new ObjectId(req.user._id) },
//         ],
//       },
//     });
//     commonYearlyPipeline.unshift({
//       $match: {
//         $or: [
//           { createdBy: new ObjectId(req.user._id) },
//           { "agents._id": new ObjectId(req.user._id) },
//         ],
//       },
//     });
//   }

//   try {
//     const lastWeekDailyCommission = await Booking.aggregate(
//       lastWeekDailyCommissionPipeline
//     );

//     const monthlyCommission = await Booking.aggregate(commonMonthlyPipeline);

//     // Get yearly commission data
//     const yearlyCommission = await Booking.aggregate(commonYearlyPipeline);

//     res
//       .status(200)
//       .json({ lastWeekDailyCommission, monthlyCommission, yearlyCommission });
//   } catch (err) {
//     console.log(err);
//     res.status(500).json("Internal server error");
//   }
// });

router.post("/filterBookings", verifyToken, async (req, res) => {
  const {
    status,
    type,
    name,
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
    relationshipManager,
    unit,
    projectName,
    inputStatus,
    developer,
    paymentStatus,
    paymentMode,
    token,
  } = req.body;
  const match = [];
  let userIds = [];

  const cloneStartDate = startDate ? new Date(startDate) : new Date();
  const cloneEndDate = endDate ? new Date(endDate) : new Date();

  cloneStartDate.setHours(0, 0, 0, 0);
  cloneEndDate.setHours(23, 59, 59, 999);

  match.push({
    createdAt: {
      $gte: cloneStartDate,
      $lte: cloneEndDate,
    },
  });
  if (status) {
    match.push({
      status,
    });
  }
  try {
    let bookings = [];

    if (name) {
      const leads = await Lead.find({
        name: { $regex: new RegExp(`^${name}$`, "i") },
      });
      const leadIds = leads.map((lead) => lead._id);

      const meetings = await Meeting.find({
        lead: {
          $in: leadIds,
        },
      });

      const meetingIds = meetings.map((meet) => meet._id);
      match.push({
        meeting: {
          $in: meetingIds,
        },
      });
    }

    if (type) {
      const leads = await Lead.find({
        type,
      });
      const leadIds = leads.map((lead) => lead._id);

      const meetings = await Meeting.find({
        lead: {
          $in: leadIds,
        },
      });

      const meetingIds = meetings.map((meet) => meet._id);
      match.push({
        meeting: {
          $in: meetingIds,
        },
      });
    }

    if (clientName) {
      const leads = await Lead.find({
        clientName: { $regex: new RegExp(`^${clientName}$`, "i") },
      });
      const leadIds = leads.map((lead) => lead._id);

      const meetings = await Meeting.find({
        lead: {
          $in: leadIds,
        },
      });

      const meetingIds = meetings.map((meet) => meet._id);
      match.push({
        meeting: {
          $in: meetingIds,
        },
      });
    }

    if (clientEmail) {
      const leads = await Lead.find({
        clientEmail: { $regex: new RegExp(`^${clientEmail}$`, "i") },
      });

      const leadIds = leads.map((lead) => lead._id);

      const meetings = await Meeting.find({
        lead: {
          $in: leadIds,
        },
      });

      const meetingIds = meetings.map((meet) => meet._id);
      match.push({
        meeting: {
          $in: meetingIds,
        },
      });
    }

    if (clientMobile) {
      const leads = await Lead.find({
        clientMobile,
      });
      const leadIds = leads.map((lead) => lead._id);
      const meetings = await Meeting.find({
        lead: {
          $in: leadIds,
        },
      });

      const meetingIds = meetings.map((meet) => meet._id);
      match.push({
        meeting: {
          $in: meetingIds,
        },
      });
    }

    if (relationshipManager) {
      match.push({
        relationshipManager: {
          $regex: new RegExp(`^${relationshipManager}$`, "i"),
        },
      });
    }

    if (projectName) {
      match.push({
        projectName: {
          $regex: new RegExp(`^${projectName}$`, "i"),
        },
      });
    }

    if (unit) {
      match.push({
        unit,
      });
    }

    if (token) {
      match.push({
        token,
      });
    }

    if (inputStatus && inputStatus.length > 0) {
      match.push({
        inputStatus: {
          $in: inputStatus,
        },
      });
    }

    if (developer && developer.length > 0) {
      match.push({
        developer: {
          $in: developer,
        },
      });
    }

    if (paymentStatus && paymentStatus.length > 0) {
      match.push({
        paymentStatus: {
          $in: paymentStatus,
        },
      });
    }

    if (paymentMode && paymentMode.length > 0) {
      match.push({
        paymentMode: {
          $in: paymentMode,
        },
      });
    }

    if (req.user.role === "sup_admin" || req.user.role === "sup_admin") {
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

      bookings = await Booking.find({
        $and: match,
      })
        .populate("meeting")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "sr_manager") {
      let userSelected = false;
      const teams = await Team.find({ srManager: req.user._id });

      const usersInTeam = [];
      usersInTeam.push(req.user._id);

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
              "agents._id": {
                $in: [req.user._id],
              },
            },
          ],
        });
      }

      bookings = await Booking.find({
        $and: match,
      })
        .populate("meeting")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "manager") {
      let userSelected = false;
      const teams = await Team.find({
        manager: req.user._id,
      });

      const usersInTeam = [];
      usersInTeam.push(req.user._id);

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
              "agents._id": {
                $in: [req.user._id],
              },
            },
          ],
        });
      }

      bookings = await Booking.find({
        $and: match,
      })
        .populate("meeting")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "assistant_manager") {
      let userSelected = false;
      const teams = await Team.find({
        assistantManager: req.user._id,
      });

      const usersInTeam = [];
      usersInTeam.push(req.user._id);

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
              "agents._id": {
                $in: [req.user._id],
              },
            },
          ],
        });
      }

      bookings = await Booking.find({
        $and: match,
      })
        .populate("meeting")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "team_lead") {
      let userSelected = false;
      const teams = await Team.find({
        teamLead: req.user._id,
      });

      const usersInTeam = [];
      usersInTeam.push(req.user._id);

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
              "agents._id": {
                $in: [req.user._id],
              },
            },
          ],
        });
      }

      bookings = await Booking.find({
        $and: match,
      })
        .populate("meeting")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "agent") {
      bookings = await Booking.find({
        $and: [
          ...match,
          {
            $or: [
              { createdBy: req.user._id },
              {
                "agents._id": {
                  $in: [req.user._id],
                },
              },
            ],
          },
        ],
      })
        .populate("meeting")
        .sort({ createdAt: -1 });
    }

    res.status(200).json(bookings);
  } catch (error) {
    console.log(error);
    res.status(500).json("Internal server error");
  }
});
router.post("/confirmedBusinessBooking", verifyToken, async (req, res) => {
  try {
    const { startDate, endDate, value } = req.body;
    console.log("req.body", req.body);

    if (!startDate || !endDate)
      return res
        .status(400)
        .json({ message: "Start date and end date are required" });

    if (!value)
      return res.status(400).json({ message: "Value field is required" });

    let match = {
      status: "approved",
      [value]: { $exists: true, $ne: null },
      date: { $gte: new Date(startDate), $lt: new Date(endDate) },
    };

    let pipeline = [{ $match: match }];

    if (!supSubAdminArr.includes(req.user.role)) {
      console.log("Applying team filter");
      const teamMembers = await getTeamUsers(req.user);
      pipeline.push({
        $match: {
          "agents._id": { $in: teamMembers },
        },
      });
    }

    pipeline.push(
      {
        $group: {
          _id: {
            // year: { $year: "$date" },
            // month: { $month: "$date" },
            status: { $ifNull: ["$inputStatus", null] },
          },
          totalValue: { $sum: `$${value}` },
          count: { $sum: 1 },
        },
      },
      { $match: { "_id.status": { $in: confirmBusinessArr } } },
      { $sort: { "_id.year": 1, "_id.month": 1 } }
    );

    const data = await Booking.aggregate(pipeline);

    const formattedData = data.map(({ _id, totalValue, count }) => ({
      year: _id.year,
      month: _id.month,
      status: _id.status,
      totalValue,
      count,
    }));

    res.json({
      success: true,
      data: formattedData.length ? formattedData : [],
    });
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});
router.post(
  "/summaryOfConfirmedBusinessBooking",
  verifyToken,
  async (req, res) => {
    try {
      const { startDate, endDate, value } = req.body;

      if (!startDate || !endDate || !value) {
        return res.status(400).json({
          success: false,
          message: "startDate, endDate, and value are required",
        });
      }

      const start = dayjs(startDate).startOf("day").toDate();
      const end = dayjs(endDate).endOf("day").toDate();

      // Mapping value to the corresponding status array
      const statusMapping = {
        cancel_business: cancelbusinessArr,
        eoi: interestBusinessArr,
        confirm_business: confirmBusinessArr,
        eoi_canceled: eoiCanceledArr,
      };

      const statusArray = statusMapping[value] || [];

      if (statusArray.length === 0) {
        return res.status(400).json({
          success: false,
          message: "Invalid value provided",
        });
      }

      let match = {
        date: { $gte: start, $lte: end },
        inputStatus: { $in: statusArray },
        status: "approved", // Ensure only approved bookings are considered
      };

      if (!supSubAdminArr.includes(req.user.role)) {
        console.log("Applying team filter");
        const teamMembers = await getTeamUsers(req.user);
        match["agents._id"] = { $in: teamMembers };
      }

      const [summary] = await Booking.aggregate([
        { $match: match },
        {
          $group: {
            _id: null,
            total: { $sum: "$total" },
            countTotal: { $sum: { $cond: [{ $gt: ["$total", 0] }, 1, 0] } },
            commission: { $sum: "$commission" },
            countCommission: {
              $sum: { $cond: [{ $gt: ["$commission", 0] }, 1, 0] },
            },
            clientLoyalty: { $sum: "$clientLoyalty" },
            countClientLoyalty: {
              $sum: { $cond: [{ $gt: ["$clientLoyalty", 0] }, 1, 0] },
            },
            netCommission: { $sum: "$netCommission" },
            countNetCommission: {
              $sum: { $cond: [{ $gt: ["$netCommission", 0] }, 1, 0] },
            },
            netBrokerReferral: { $sum: "$brokerReferral" },
            countBrokerReferral: {
              $sum: { $cond: [{ $gt: ["$brokerReferral", 0] }, 1, 0] },
            },
          },
        },
        {
          $project: {
            _id: 0, // Remove the null _id from aggregation
            total: { count: "$countTotal", total: "$total" },
            commission: { count: "$countCommission", total: "$commission" },
            clientLoyalty: {
              count: "$countClientLoyalty",
              total: "$clientLoyalty",
            },
            netCommission: {
              count: "$countNetCommission",
              total: "$netCommission",
            },
            brokerReferral: {
              count: "$countBrokerReferral",
              total: "$netBrokerReferral",
            },
          },
        },
      ]);

      res.status(200).json({
        success: true,
        data: summary
          ? [{ _id: new mongoose.Types.ObjectId(), ...summary }]
          : [
              {
                _id: new mongoose.Types.ObjectId(),
                total: { count: 0, total: 0 },
                commission: { count: 0, total: 0 },
                clientLoyalty: { count: 0, total: 0 },
                netCommission: { count: 0, total: 0 },
                brokerReferral: { count: 0, total: 0 },
              },
            ],
      });
    } catch (error) {
      console.error("Error fetching summary:", error);
      res
        .status(500)
        .json({ success: false, message: "Internal Server Error" });
    }
  }
);

router.post("/cancellationStatusBooking", verifyToken, async (req, res) => {
  try {
    const { startDate, endDate, value } = req.body;

    if (!startDate || !endDate)
      return res
        .status(400)
        .json({ message: "Start date and end date are required" });

    if (!value)
      return res.status(400).json({ message: "Value field is required" });

    let matchConditions = {
      status: "approved",
      [value]: { $exists: true, $ne: null },
      date: { $gte: new Date(startDate), $lt: new Date(endDate) },
    };

    if (!supSubAdminArr.includes(req.user.role)) {
      const teamMembers = await getTeamUsers(req.user);
      matchConditions["agents._id"] = { $in: teamMembers };
    }

    let pipeline = [
      { $match: matchConditions },
      {
        $group: {
          _id: "$inputStatus",
          totalValue: { $sum: `$${value}` },
          count: { $sum: 1 },
        },
      },
      { $match: { _id: { $in: cancellationStatus } } },
      { $sort: { _id: 1 } },
      {
        $project: {
          _id: 0,
          status: "$_id",
          totalValue: 1,
          count: 1,
        },
      },
    ];

    const data = await Booking.aggregate(pipeline);

    res.json({
      success: true,
      data,
    });
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});
// router.get("/reportOfInActiveEmployee", verifyToken, async (req, res) => {
//   try {
//     const {
//       page = 1,
//       limit = 10,
//       startDate,
//       endDate,
//       role = "agent",
//       search, // Search query parameter
//     } = req.query;

//     const pageNumber = parseInt(page, 10);
//     const pageSize = parseInt(limit, 10);

//     if (pageNumber < 1 || pageSize < 1) {
//       return res
//         .status(400)
//         .json({ success: false, message: "Invalid pagination parameters" });
//     }

//     let matchConditions = {
//       status: "approved",
//       inputStatus: { $in: confirmBusinessArr },
//     };

//     // Apply date filtering
//     if (startDate || endDate) {
//       matchConditions.date = {};
//       if (startDate)
//         matchConditions.date.$gte = dayjs(startDate).startOf("day").toDate();
//       if (endDate)
//         matchConditions.date.$lte = dayjs(endDate).endOf("day").toDate();
//     }

//     // Restrict data access based on user role
//     if (!supSubAdminArr.includes(req.user.role)) {
//       console.log("Applying team filter");
//       const teamMembers = await getTeamUsers(req.user);
//       matchConditions["agents._id"] = { $in: teamMembers };
//     }

//     // Define search conditions
//     let searchConditions = {};
//     if (search) {
//       const searchRegex = new RegExp(search, "i"); // Case-insensitive search
//       searchConditions = {
//         $or: [
//           { "agentDetails.name": searchRegex },
//           { "agentDetails.email": searchRegex },
//         ],
//       };
//     }

//     const pipeline = [
//       { $match: matchConditions },
//       { $sort: { date: -1 } },
//       { $unwind: "$agents" },
//       {
//         $group: {
//           _id: "$agents._id",
//           lastBookingDate: { $max: "$date" },
//           lastBookingStatus: { $first: "$inputStatus" },
//           totalCommission: { $sum: "$agents.commission" },
//         },
//       },
//       {
//         $lookup: {
//           from: "users",
//           localField: "_id",
//           foreignField: "_id",
//           as: "agentDetails",
//         },
//       },
//       { $unwind: { path: "$agentDetails", preserveNullAndEmptyArrays: true } },
//       // 🔥 Apply search conditions at the correct stage
//       { $match: searchConditions },
//       {
//         $lookup: {
//           from: "bookings",
//           localField: "_id",
//           foreignField: "agents._id",
//           as: "clientDetails",
//         },
//       },
//       { $unwind: { path: "$clientDetails", preserveNullAndEmptyArrays: true } },
//       {
//         $project: {
//           _id: 0,
//           agentId: "$_id",
//           name: "$agentDetails.name",
//           email: "$agentDetails.email",
//           role: { $ifNull: ["$agentDetails.role", "agent"] },
//           lastConfirmedBookingDate: "$lastBookingDate",
//           lastConfirmedBookingStatus: "$lastBookingStatus",
//           revenue: "$totalCommission",
//           clientEmail: "$clientDetails.clientEmail",
//           clientName: "$clientDetails.clientName",
//           daysSinceLastBooking: {
//             $round: [
//               {
//                 $divide: [
//                   { $subtract: [new Date(), "$lastBookingDate"] },
//                   1000 * 60 * 60 * 24,
//                 ],
//               },
//               0,
//             ],
//           },
//         },
//       },
//       { $match: { role } }, // Filter by role
//       { $sort: { lastConfirmedBookingDate: -1 } },
//       {
//         $facet: {
//           metadata: [{ $count: "total" }],
//           data: [{ $skip: (pageNumber - 1) * pageSize }, { $limit: pageSize }],
//         },
//       },
//     ];

//     const result = await Booking.aggregate(pipeline);

//     const total = result[0].metadata.length ? result[0].metadata[0].total : 0;
//     const agents = result[0].data;

//     res.json({
//       success: true,
//       total,
//       page: pageNumber,
//       limit: pageSize,
//       data: agents,
//     });
//   } catch (error) {
//     console.error("Error fetching last confirmed booking agents:", error);
//     res.status(500).json({ success: false, message: "Internal server error" });
//   }
// });

router.get("/reportOfInActiveEmployee", verifyToken, async (req, res) => {
  try {
    const {
      page = 1,
      limit = 10,
      startDate,
      endDate,
      role,
      search, // Search query parameter
    } = req.query;

    const pageNumber = parseInt(page, 10);
    const pageSize = parseInt(limit, 10);
    let secret = JSON.parse(process.env["SECRET_USER"] || "[]");

    if (pageNumber < 1 || pageSize < 1) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid pagination parameters" });
    }

    let userMatchConditions = {};
    //Secret user
    userMatchConditions.email = {};
    userMatchConditions.email.$nin = secret;

    // Restrict based on user role
    if (!supSubAdminArr.includes(req.user.role)) {
      const teamMembers = await getTeamUsers(req.user);
      userMatchConditions._id = { $in: teamMembers };
    }

    // Date filtering for bookings
    let bookingDateConditions = {};
    if (startDate || endDate) {
      bookingDateConditions.date = {};
      if (startDate)
        bookingDateConditions.date.$gte = dayjs(startDate)
          .startOf("day")
          .toDate();
      if (endDate)
        bookingDateConditions.date.$lte = dayjs(endDate).endOf("day").toDate();
    }

    // Search conditions
    let searchConditions = {};
    if (search) {
      const searchRegex = new RegExp(search, "i");
      searchConditions = {
        $or: [{ name: searchRegex }, { email: searchRegex }],
      };
    }

    const pipeline = [
      { $match: userMatchConditions },
      {
        $lookup: {
          from: "bookings",
          let: { userId: "$_id" },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ["$status", "approved"] },
                    { $in: ["$inputStatus", confirmBusinessArr] },
                    ...(startDate || endDate ? [bookingDateConditions] : []),
                  ],
                },
              },
            },
            { $unwind: "$agents" },
            { $match: { $expr: { $eq: ["$agents._id", "$$userId"] } } },
            {
              $project: {
                commission: "$agents.commission",
                date: 1,
                inputStatus: 1,
                clientEmail: 1,
                clientName: 1,
              },
            },
          ],
          as: "userBookings",
        },
      },
      {
        $addFields: {
          totalCommission: { $sum: "$userBookings.commission" },
          lastBookingDate: { $max: "$userBookings.date" },
          lastBookingStatus: {
            $let: {
              vars: {
                sortedBookings: {
                  $sortArray: {
                    input: "$userBookings",
                    sortBy: { date: -1 },
                  },
                },
              },
              in: { $arrayElemAt: ["$$sortedBookings.inputStatus", 0] },
            },
          },
          latestClient: {
            $cond: {
              if: { $gt: [{ $size: "$userBookings" }, 0] },
              then: {
                $arrayElemAt: [
                  {
                    $sortArray: {
                      input: "$userBookings",
                      sortBy: { date: -1 },
                    },
                  },
                  0,
                ],
              },
              else: null,
            },
          },
          daysSinceLastBooking: {
            $round: [
              {
                $divide: [
                  {
                    $subtract: [
                      new Date(),
                      {
                        $ifNull: [
                          "$lastBookingDate",
                          { $ifNull: ["$dateOfJoining", "$createdAt"] },
                        ],
                      },
                    ],
                  },
                  1000 * 60 * 60 * 24,
                ],
              },
              0,
            ],
          },
        },
      },
      { $match: searchConditions },
      {
        $project: {
          _id: 0,
          agentId: "$_id",
          name: 1,
          email: 1,
          role: 1,
          lastConfirmedBookingDate: "$lastBookingDate",
          lastConfirmedBookingStatus: "$lastBookingStatus",
          revenue: "$totalCommission",
          clientEmail: "$latestClient.clientEmail",
          clientName: "$latestClient.clientName",
          daysSinceLastBooking: 1,
        },
      },
      { $match: { role: role || "agent" } },
      { $sort: { daysSinceLastBooking: -1 } },
      {
        $facet: {
          metadata: [{ $count: "total" }],
          data: [{ $skip: (pageNumber - 1) * pageSize }, { $limit: pageSize }],
        },
      },
    ];

    const result = await User.aggregate(pipeline);
    console.log(result);
    const total = result[0].metadata.length ? result[0].metadata[0].total : 0;
    const agents = result[0].data;

    res.json({
      success: true,
      total,
      page: pageNumber,
      limit: pageSize,
      data: agents,
    });
  } catch (error) {
    console.error("Error fetching last confirmed booking agents:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

router.post("/executedBusinessBooking", verifyToken, async (req, res) => {
  try {
    const pipeline = [];
    const { startDate, endDate, value } = req.body;

    if (!startDate || !endDate) {
      return res
        .status(400)
        .json({ message: "Start date and end date are required" });
    }
    if (!value) {
      return res.status(400).json({ message: "Value field is required" });
    }

    let match = {
      status: "approved",
      [value]: { $exists: true, $ne: null },
      date: { $gte: new Date(startDate), $lt: new Date(endDate) },
    };

    pipeline.push({ $match: match });

    // Apply team filter if the user is not a super admin or sub admin
    if (!supSubAdminArr.includes(req.user.role)) {
      console.log("Applying team filter");
      const teamMembers = await getTeamUsers(req.user);
      pipeline.push({
        $match: {
          "agents._id": { $in: teamMembers },
        },
      });
    }

    pipeline.push(
      {
        $group: {
          _id: {
            status: { $ifNull: ["$inputStatus", null] },
          },
          totalValue: { $sum: `$${value}` },
          count: { $sum: 1 },
        },
      },
      { $match: { "_id.status": "eoi_picked" } },
      { $sort: { "_id.year": 1, "_id.month": 1 } }
    );

    const data = await Booking.aggregate(pipeline);

    const formattedData = data.map(({ _id, totalValue, count }) => ({
      year: _id.year,
      month: _id.month,
      status: _id.status,
      totalValue,
      count,
    }));

    res.json({
      success: true,
      data: formattedData.length ? formattedData : [],
    });
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

// Booking Dashboard Top Performance API
router.get("/topPerformance", verifyToken, async (req, res) => {
  try {
    const pipeline = [];
    const { startDate, endDate, count } = req.query;

    if (!startDate || !endDate)
      return res
        .status(400)
        .json({ message: "Start date and end date are required" });

    const limit = count ? parseInt(count) : 10;

    let match = {
      status: "approved",
      date: { $gte: new Date(startDate), $lt: new Date(endDate) },
      inputStatus: {
        $in: confirmBusinessArr,
      },
    };

    pipeline.push({ $match: match }, { $unwind: "$agents" });

    if (!supSubAdminArr.includes(req.user.role)) {
      console.log("Applying team filter");
      const teamMembers = await getTeamUsers(req.user);
      pipeline.push({
        $match: {
          "agents._id": {
            $in: teamMembers,
          },
        },
      });
    }

    // pipeline.push(
    //   {
    //     $group: {
    //       _id: "$agents._id",
    //       agentName: { $first: "$agents.name" },
    //       agentRole: { $first: "$agents.role" },
    //       totalCommission: { $sum: "$agents.commission" }, // gross revenue
    //       commissionPercentage: { $first: "$agents.commissionPerc" },
    //       totalBookings: { $sum: 1 },
    //       totalBookingValue: { $sum: "$total" },
    //       inputStatus: { $first: "$inputStatus" },
    //       brokerReferral: { $sum: "$brokerReferral" },
    //       clientLoyalty: { $sum: "$clientLoyalty" },
    //       commission: { $sum: "$commission" },
    //       netCommission: { $sum: "$netCommission" },  // net revenue
    //     },
    //   },
    //   { $sort: { totalCommission: -1 } },
    //   { $limit: limit }
    // );

    pipeline.push(
      { $unwind: "$agents" },
      {
        $addFields: {
          "agents.commissionPerc": {
            $cond: [
              { $ifNull: ["$agents.commissionPerc", false] },
              "$agents.commissionPerc",
              {
                $cond: [
                  {
                    $and: [
                      { $gt: ["$netCommission", 0] },
                      { $gt: ["$agents.commission", 0] },
                    ],
                  },
                  {
                    $multiply: [
                      { $divide: ["$agents.commission", "$netCommission"] },
                      100,
                    ],
                  },
                  0,
                ],
              },
            ],
          },
        },
      },
      {
        $addFields: {
          weightedBooking: {
            $divide: ["$agents.commissionPerc", 100],
          },
          agentNetCommission: {
            $divide: [
              { $multiply: ["$agents.commissionPerc", "$netCommission"] },
              100,
            ],
          },
        },
      },
      {
        $group: {
          _id: "$agents._id",
          agentName: { $first: "$agents.name" },
          agentRole: { $first: "$agents.role" },
          totalCommission: { $sum: "$agents.commission" }, // Gross revenue
          totalBookingWeight: { $sum: "$weightedBooking" },
          commissionPercentage: { $first: "$agents.commissionPerc" },
          totalBookingValue: { $sum: "$total" },
          inputStatus: { $first: "$inputStatus" },
          brokerReferral: { $sum: "$brokerReferral" },
          clientLoyalty: { $sum: "$clientLoyalty" },
          commission: { $sum: "$commission" },
          netCommission: { $sum: "$agentNetCommission" }, // Net revenue
        },
      },
      { $sort: { totalCommission: -1 } },
      { $limit: limit }
    );

    const data = await Booking.aggregate(pipeline);

    res.json({
      success: true,
      data: data.length ? data : [],
    });
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

router.get("/topDeveloper", verifyToken, async (req, res) => {
  try {
    const { startDate, endDate, count } = req.query;

    if (!startDate || !endDate) {
      return res
        .status(400)
        .json({ message: "Start date and end date are required" });
    }

    const limit = count ? parseInt(count) : 10;

    let match = {
      status: "approved",
      date: { $gte: new Date(startDate), $lt: new Date(endDate) },
      inputStatus: {
        $in: confirmBusinessArr,
      },
    };

    // Apply team filter if the user is not a super admin or sub admin
    if (!supSubAdminArr.includes(req.user.role)) {
      console.log("Applying team filter");
      const teamMembers = await getTeamUsers(req.user);
      match["agents._id"] = { $in: teamMembers };
    }

    const data = await Booking.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$developer",
          totalBookings: { $sum: 1 },
          totalBookingValue: { $sum: "$total" },
          totalCommission: { $sum: "$commission" },
          clientLoyalty: { $sum: "$clientLoyalty" },
          netCommission: { $sum: "$netCommission" },
          brokerReferral: { $sum: "$brokerReferral" },
        },
      },
      { $sort: { totalBookingValue: -1 } },
      { $limit: limit },
      {
        $lookup: {
          from: "developers",
          localField: "_id",
          foreignField: "_id",
          as: "developerDetails",
        },
      },
      { $unwind: "$developerDetails" },
      {
        $project: {
          _id: 1,
          developerName: "$developerDetails.name",
          totalBookings: 1,
          totalBookingValue: 1,
          totalCommission: 1,
          clientLoyalty: 1,
          brokerReferral: 1,
          netCommission: 1,
        },
      },
    ]);

    res.json({
      success: true,
      data: data.length ? data : [],
    });
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

router.get("/topTeamPerformance", verifyToken, async (req, res) => {
  try {
    const { startDate, endDate, count } = req.query;

    if (!startDate || !endDate) {
      return res
        .status(400)
        .json({ message: "Start date and end date are required" });
    }

    const limit = count ? parseInt(count) : 10;

    const match = {
      status: "approved",
      date: { $gte: new Date(startDate), $lt: new Date(endDate) },
    };

    const pipeline = [
      { $match: match },
      { $unwind: "$agents" },
      {
        $lookup: {
          from: "teams",
          localField: "agents._id",
          foreignField: "agents",
          as: "teamDetails",
        },
      },
      { $unwind: "$teamDetails" },
      {
        $group: {
          _id: "$teamDetails._id",
          teamName: { $first: "$teamDetails.name" },
          srManager: { $first: "$teamDetails.srManager" },
          manager: { $first: "$teamDetails.manager" },
          assistantManager: { $first: "$teamDetails.assistantManager" },
          teamLead: { $first: "$teamDetails.teamLead" },
          totalBookings: { $sum: 1 },
          totalBookingValue: { $sum: "$total" },
          totalCommission: { $sum: "$agents.commission" },
          netCommission: { $sum: "$netCommission" },
          clientLoyalty: { $sum: "$clientLoyalty" },
          brokerReferral: { $sum: "$brokerReferral" },
        },
      },
      { $sort: { totalBookingValue: -1 } },
      { $limit: limit },
      {
        $lookup: {
          from: "users",
          localField: "srManager",
          foreignField: "_id",
          as: "srManagerDetails",
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "manager",
          foreignField: "_id",
          as: "managerDetails",
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "assistantManager",
          foreignField: "_id",
          as: "assistantManagerDetails",
        },
      },
      {
        $lookup: {
          from: "users",
          localField: "teamLead",
          foreignField: "_id",
          as: "teamLeadDetails",
        },
      },
      {
        $project: {
          _id: 1,
          teamName: 1,
          totalBookings: 1,
          totalBookingValue: 1,
          totalCommission: 1,
          netCommission: 1,
          clientLoyalty: 1,
          brokerReferral: 1,
          srManager: {
            $ifNull: [
              { $arrayElemAt: ["$srManagerDetails.name", 0] },
              "Unknown",
            ],
          },
          manager: {
            $ifNull: [{ $arrayElemAt: ["$managerDetails.name", 0] }, "Unknown"],
          },
          assistantManager: {
            $ifNull: [
              { $arrayElemAt: ["$assistantManagerDetails.name", 0] },
              "Unknown",
            ],
          },
          teamLead: {
            $ifNull: [
              { $arrayElemAt: ["$teamLeadDetails.name", 0] },
              "Unknown",
            ],
          },
        },
      },
    ];

    const data = await Booking.aggregate(pipeline);

    res.json({
      success: true,
      data: data.length ? data : [],
    });
  } catch (error) {
    console.error("Error:", error);
    res.status(500).json({ success: false, message: "Internal server error" });
  }
});

router.post(
  "/updatePayment/:id",
  [verifyToken, permissionAccess("Bookings", "changePaymentStatus")],
  updateBookingPayment
);

module.exports = router;
