const router = require("express").Router();
const Booking = require("../model/booking");
const Team = require("../model/team");
const User = require("../model/user");
const upload = require("../middleware/upload");
const dataUri = require("../utils/dataUri");
const {
  verifyToken,
  isAdminAndSrManager,
  isSupAdmin,
} = require("../middleware/access");
const cloudinary = require("cloudinary").v2;
const mailService = require("../mailService");
const { publicIdGenerator } = require("../utils/commonMethod");
const mongoose = require("mongoose");
const ObjectId = mongoose.Types.ObjectId;
const socket = require("../socket");

router.post(
  "/",
  [
    upload.fields([
      { name: "paymentProof", maxCount: 1 },
      { name: "passport", maxCount: 1 },
      { name: "emiratesID", maxCount: 1 },
      { name: "visa", maxCount: 1 },
    ]),
    verifyToken,
  ],
  async (req, res) => {
    const { data } = req.body;
    const { paymentProof, passport, emiratesID, visa } = req.files;
    const parsedData = JSON.parse(data);
    const connection = socket.connection();

    try {
      const booking = new Booking(parsedData);
      booking.createdBy = req.user._id;
      const team =
        req.user.role !== "sup_admin" && req.user.role !== "sub_admin"
          ? await Team.findOne({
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
            })
          : null;

      const users = team
        ? await User.find({
            $or: [
              { _id: req.user._id },
              { _id: team.srManager },
              {
                _id: {
                  $in: booking.agents.map((agent) => agent._id),
                },
              },
            ],
          })
        : await User.find({
            $or: [
              { _id: req.user._id },
              {
                _id: {
                  $in: booking.agents.map((agent) => agent._id),
                },
              },
            ],
          });

      if (paymentProof && paymentProof[0]) {
        file = dataUri(paymentProof[0]);
        const { secure_url } = await cloudinary.uploader.upload(file.content, {
          folder: "Payment Proof",
        });
        booking.paymentProof = secure_url;
      }
      if (passport && passport[0]) {
        file = dataUri(passport[0]);
        const { secure_url } = await cloudinary.uploader.upload(file.content, {
          folder: "Passport",
        });
        booking.passport = secure_url;
      }
      if (emiratesID && emiratesID[0]) {
        file = dataUri(emiratesID[0]);
        const { secure_url } = await cloudinary.uploader.upload(file.content, {
          folder: "Emirates ID",
        });
        booking.emiratesID = secure_url;
      }
      if (visa && visa[0]) {
        file = dataUri(visa[0]);
        const { secure_url } = await cloudinary.uploader.upload(file.content, {
          folder: "Visa",
        });
        booking.visa = secure_url;
      }
      await booking.save();

      let emails = [];

      users.forEach(async (user) => {
        emails.push(user.email);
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
        subject: "AXP Connect",
        text: `New Booking`,
      };

      if (connection) {
        connection.emit("Add Booking", [req.user._id]);
      }
      mailService(mailOptions);

      res.status(200).json("Booking saved successfully");
    } catch (error) {
      console.log(error);
      res.status(500).json("Internal server error");
    }
  }
);

router.get("/", verifyToken, async (req, res) => {
  try {
    let bookings = [];

    if (req.user.role === "sup_admin" || req.user.role === "sup_admin") {
      bookings = await Booking.find()
        .populate("meeting")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "sr_manager") {
      const teams = await Team.find({ srManager: req.user._id });

      let ids = [];
      ids.push(req.user._id);

      //itrate over teams and get unique users
      teams.forEach((team) => {
        if (!ids.includes(team.manager)) {
          ids.push(team.manager);
        }
        if (!ids.includes(team.teamLead)) {
          ids.push(team.teamLead);
        }
        team.agents.forEach((agent) => {
          if (!ids.includes(agent)) {
            ids.push(agent);
          }
        });
      });

      bookings = await Booking.find({
        createdBy: {
          $in: ids,
        },
      })
        .populate("meeting")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "manager" || req.user.role === "team_lead") {
      const teams = await Team.find({
        $or: [{ manager: req.user._id }, { teamLead: req.user._id }],
      });

      let ids = [];
      if (req.user.role === "manager") {
        ids.push(req.user._id);
      }

      //itrate over teams and get unique users
      teams.forEach((team) => {
        if (!ids.includes(team.teamLead)) {
          ids.push(team.teamLead);
        }
        team.agents.forEach((agent) => {
          if (!ids.includes(agent)) {
            ids.push(agent);
          }
        });
      });

      bookings = await Booking.find({
        createdBy: {
          $in: ids,
        },
      })
        .populate("meeting")
        .sort({ createdAt: -1 });
    } else if (req.user.role === "agent") {
      bookings = await Booking.find({
        $or: [
          { createdBy: req.user._id },
          {
            "agents._id": {
              $in: [req.user._id],
            },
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

router.post(
  "/updateBookingById/:id",
  [
    upload.fields([
      { name: "paymentProof", maxCount: 1 },
      { name: "passport", maxCount: 1 },
      { name: "emiratesID", maxCount: 1 },
      { name: "visa", maxCount: 1 },
    ]),
    verifyToken,
  ],
  async (req, res) => {
    const { data } = req.body;
    const { paymentProof, passport, emiratesID, visa } = req.files;
    const parsedData = JSON.parse(data);
    const connection = socket.connection();

    try {
      const booking = await Booking.findById(req.params.id);

      if (
        (req.user.role !== "sup_admin" &&
          req.user.role !== "sub_admin" &&
          booking.createdBy.toString() !== req.user._id) ||
        booking.status === "approved"
      )
        return res.status(403).json("You are not allowed to do that");

      booking.$set(parsedData);
      if (passport && passport[0]) {
        const [folder, publicId] = publicIdGenerator(booking.passport);

        file = dataUri(passport[0]);
        const { secure_url } = await cloudinary.uploader.upload(file.content, {
          public_id: `${folder}/${publicId}`,
          overwrite: true,
        });
        booking.passport = secure_url;
        console.log(booking.passport);
      }
      if (emiratesID && emiratesID[0]) {
        const [folder, publicId] = publicIdGenerator(booking.emiratesID);

        file = dataUri(emiratesID[0]);
        const { secure_url } = await cloudinary.uploader.upload(file.content, {
          public_id: `${folder}/${publicId}`,
          overwrite: true,
        });
        booking.emiratesID = secure_url;
      }
      if (visa && visa[0]) {
        const [folder, publicId] = publicIdGenerator(booking.visa);

        file = dataUri(visa[0]);
        const { secure_url } = await cloudinary.uploader.upload(file.content, {
          public_id: `${folder}/${publicId}`,
          overwrite: true,
        });
        booking.visa = secure_url;
      }
      if (paymentProof && paymentProof[0]) {
        let folder, publicId;
        if (booking.paymentProof) {
          folder = publicIdGenerator(booking.paymentProof)[0];
          publicId = publicIdGenerator(booking.paymentProof)[1];
        }

        file = dataUri(paymentProof[0]);
        const { secure_url } = booking.paymentProof
          ? await cloudinary.uploader.upload(file.content, {
              public_id: `${folder}/${publicId}`,
              overwrite: true,
            })
          : await cloudinary.uploader.upload(file.content, {
              folder: "Payment Proof",
            });

        booking.paymentProof = secure_url;
      }

      await booking.save();
      if (connection) {
        connection.emit("Update Booking", [req.user._id]);
      }

      res.status(200).json("Booking updated successfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  }
);

router.post(
  "/bookingApprovedById/:id",
  isAdminAndSrManager,
  async (req, res) => {
    const connection = socket.connection();

    try {
      if (req.user.role === "sr_manager") {
        const booking = await Booking.findById(req.params.id);
        const teams = await Team.find({ srManager: req.user._id });

        let ids = [];
        ids.push(req.user._id);

        //itrate over teams and get unique users
        teams.forEach((team) => {
          if (!ids.includes(team.manager)) {
            ids.push(team.manager.toString());
          }
          if (!ids.includes(team.teamLead)) {
            ids.push(team.teamLead.toString());
          }
          team.agents.forEach((agent) => {
            if (!ids.includes(agent)) {
              ids.push(agent.toString());
            }
          });
        });

        if (ids.includes(booking.createdBy.toString())) {
          booking.status = "approved";
          await booking.save();
        } else {
          return res.status(403).json("You are not allowed to do that");
        }
      } else {
        const booking = await Booking.findById(req.params.id);
        booking.status = "approved";
        await booking.save();
      }

      if (connection) {
        connection.emit("Approve Booking", [req.user._id]);
      }
      res.status(200).json("Booking Approved");
    } catch (error) {
      console.log(error);
      res.status(500).json("Internal server error");
    }
  }
);

router.post(
  "/bookingRejectedById/:id",
  isAdminAndSrManager,
  async (req, res) => {
    const connection = socket.connection();

    try {
      if (req.user.role === "sr_manager") {
        const booking = await Booking.findById(req.params.id);
        const teams = await Team.find({ srManager: req.user._id });

        let ids = [];
        ids.push(req.user._id);

        //itrate over teams and get unique users
        teams.forEach((team) => {
          if (!ids.includes(team.manager)) {
            ids.push(team.manager.toString());
          }
          if (!ids.includes(team.teamLead)) {
            ids.push(team.teamLead.toString());
          }
          team.agents.forEach((agent) => {
            if (!ids.includes(agent)) {
              ids.push(agent.toString());
            }
          });
        });

        if (ids.includes(booking.createdBy.toString())) {
          booking.status = "rejected";
          await booking.save();
        } else {
          return res.status(403).json("You are not allowed to do that");
        }
      } else {
        const booking = await Booking.findById(req.params.id);
        booking.status = "rejected";
        await booking.save();
      }

      if (connection) {
        connection.emit("Reject Booking", [req.user._id]);
      }
      res.status(200).json("Booking Rejected");
    } catch (error) {
      console.log(error);
      res.status(500).json("Internal server error");
    }
  }
);

router.post("/deleteBookingsById", isSupAdmin, async (req, res) => {
  const connection = socket.connection();

  try {
    const bookings = await Booking.find({
      _id: {
        $in: req.body,
      },
    });

    const imageUrls = bookings.flatMap((booking) => [
      booking.paymentProof,
      booking.passport,
      booking.emiratesID,
      booking.visa,
    ]);

    for (const image of imageUrls) {
      const [folder, publicId] = publicIdGenerator(image);
      await cloudinary.uploader.destroy(`${folder}/${publicId}`);
    }

    await Booking.deleteMany({
      _id: {
        $in: req.body,
      },
    });

    if (connection) {
      connection.emit("Delete Booking", [req.user._id]);
    }
    res.status(200).json("Bookings deleted successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getCommissionData", verifyToken, async (req, res) => {
  const lastWeekDailyCommissionPipeline = [
    {
      $group: {
        _id: {
          dayOfWeek: { $dayOfWeek: "$createdAt" },
        },
        totalCommission: { $sum: "$commission" },
      },
    },
    {
      $project: {
        _id: 0,
        dayOfWeek: "$_id.dayOfWeek",
        totalCommission: 1,
      },
    },
    {
      $sort: {
        dayOfWeek: 1,
      },
    },
    {
      $project: {
        dayOfWeek: {
          $switch: {
            branches: [
              { case: { $eq: ["$dayOfWeek", 1] }, then: "Sun" },
              { case: { $eq: ["$dayOfWeek", 2] }, then: "Mon" },
              { case: { $eq: ["$dayOfWeek", 3] }, then: "Tue" },
              { case: { $eq: ["$dayOfWeek", 4] }, then: "Wed" },
              { case: { $eq: ["$dayOfWeek", 5] }, then: "Thur" },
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

  const commonMonthlyPipeline = [
    {
      $group: {
        _id: {
          year: { $year: "$createdAt" },
          month: { $month: "$createdAt" },
        },
        totalCommission: { $sum: "$commission" },
      },
    },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        month: "$_id.month",
        totalCommission: 1,
      },
    },
    {
      $sort: {
        year: 1,
        month: 1,
      },
    },
  ];

  const commonYearlyPipeline = [
    {
      $group: {
        _id: {
          year: { $year: "$createdAt" },
        },
        totalCommission: { $sum: "$commission" },
      },
    },
    {
      $project: {
        _id: 0,
        year: "$_id.year",
        totalCommission: 1,
      },
    },
    {
      $sort: {
        year: 1,
      },
    },
  ];
  if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
    lastWeekDailyCommissionPipeline.unshift({
      $match: {
        createdAt: {
          $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
          $lt: new Date(), // Until now
        },
      },
    });
  } else if (req.user.role === "sr_manager") {
    const teams = await Team.find({ srManager: req.user._id });

    let ids = [];
    ids.push(new ObjectId(req.user._id));

    //itrate over teams and get unique users
    teams.forEach((team) => {
      if (!ids.includes(team.manager)) {
        ids.push(team.manager);
      }
      if (!ids.includes(team.teamLead)) {
        ids.push(team.teamLead);
      }
      team.agents.forEach((agent) => {
        if (!ids.includes(agent)) {
          ids.push(agent);
        }
      });
    });

    lastWeekDailyCommissionPipeline.unshift({
      $match: {
        $and: [
          {
            createdBy: {
              $in: ids,
            },
          },
          {
            createdAt: {
              $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
              $lt: new Date(), // Until now
            },
          },
        ],
      },
    });

    commonMonthlyPipeline.unshift({
      $match: {
        createdBy: {
          $in: ids,
        },
      },
    });
    commonYearlyPipeline.unshift({
      $match: {
        createdBy: {
          $in: ids,
        },
      },
    });
  } else if (req.user.role === "manager" || req.user.role === "team_lead") {
    const teams = await Team.find({
      $or: [{ manager: req.user._id }, { teamLead: req.user._id }],
    });

    let ids = [];
    if (req.user.role === "manager") {
      ids.push(new ObjectId(req.user._id));
    }

    //itrate over teams and get unique users
    teams.forEach((team) => {
      if (!ids.includes(team.teamLead)) {
        ids.push(team.teamLead);
      }
      team.agents.forEach((agent) => {
        if (!ids.includes(agent)) {
          ids.push(agent);
        }
      });
    });

    lastWeekDailyCommissionPipeline.unshift({
      $match: {
        $and: [
          {
            createdBy: {
              $in: ids,
            },
          },
          {
            createdAt: {
              $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
              $lt: new Date(), // Until now
            },
          },
        ],
      },
    });

    commonMonthlyPipeline.unshift({
      $match: {
        createdBy: {
          $in: ids,
        },
      },
    });
    commonYearlyPipeline.unshift({
      $match: {
        createdBy: {
          $in: ids,
        },
      },
    });
  } else if (req.user.role === "agent") {
    lastWeekDailyCommissionPipeline.unshift({
      $match: {
        $and: [
          {
            $or: [
              { createdBy: new ObjectId(req.user._id) },
              { "agents._id": new ObjectId(req.user._id) },
            ],
          },
          {
            createdAt: {
              $gte: new Date(new Date().getTime() - 7 * 24 * 60 * 60 * 1000), // Filter documents from the last week
              $lt: new Date(), // Until now
            },
          },
        ],
      },
    });

    commonMonthlyPipeline.unshift({
      $match: {
        $or: [
          { createdBy: new ObjectId(req.user._id) },
          { "agents._id": new ObjectId(req.user._id) },
        ],
      },
    });
    commonYearlyPipeline.unshift({
      $match: {
        $or: [
          { createdBy: new ObjectId(req.user._id) },
          { "agents._id": new ObjectId(req.user._id) },
        ],
      },
    });
  }

  try {
    const lastWeekDailyCommission = await Booking.aggregate(
      lastWeekDailyCommissionPipeline
    );

    const monthlyCommission = await Booking.aggregate(commonMonthlyPipeline);

    // Get yearly commission data
    const yearlyCommission = await Booking.aggregate(commonYearlyPipeline);

    res
      .status(200)
      .json({ lastWeekDailyCommission, monthlyCommission, yearlyCommission });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/filterBookings", verifyToken, async (req, res) => {
  const { status, startDate, endDate, srManager, manager, teamLead, agent } =
    req.body;
  const match = [];
  const userIds = [];

  match.push({
    $match: {
      createdAt: { $gte: new Date(startDate), $lte: new Date(endDate) },
    },
  });
  if (status) {
    match.push({
      $match: {
        status,
      },
    });
  }

  console.log(req.user);

  try {
    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      if (agent) {
        userIds.push(new ObjectId(agent));
      } else if (teamLead) {
        userIds.push(new ObjectId(teamLead));
      } else if (manager) {
        userIds.push(new ObjectId(manager));
      } else if (srManager) {
        userIds.push(new ObjectId(srManager));
      }

      console.log(userIds);
      if (userIds.length > 0) {
        match.push({
          $match: {
            createdBy: {
              $in: userIds,
            },
          },
        });
      }
    } else if (req.user.role === "sr_manager") {
      const usersInTeam = [];
      usersInTeam.push(req.user._id);
      const teams = await Team.aggregate([
        {
          $match: {
            srManager: new ObjectId(req.user._id),
          },
        },
      ]);

      teams.forEach((team) => {
        if (!usersInTeam.includes(team.manager.toString())) {
          usersInTeam.push(team.manager.toString());
        }
        if (!usersInTeam.includes(team.teamLead.toString())) {
          usersInTeam.push(team.teamLead.toString());
        }
        team.agents.map((agent) => {
          if (!usersInTeam.includes(agent.toString())) {
            usersInTeam.push(agent.toString());
          }
        });
      });

      if (agent) {
        if (usersInTeam.includes(agent)) {
          userIds.push(new ObjectId(agent));
        }
      } else if (teamLead) {
        if (usersInTeam.includes(teamLead)) {
          userIds.push(new ObjectId(teamLead));
        }
      } else if (manager) {
        if (usersInTeam.includes(manager)) {
          userIds.push(new ObjectId(manager));
        }
      } else {
        usersInTeam.forEach((user) => userIds.push(new ObjectId(user)));
      }
      match.push({
        $match: {
          createdBy: {
            $in: userIds,
          },
        },
      });
    } else if (req.user.role === "manager") {
      const usersInTeam = [];
      usersInTeam.push(req.user._id);
      const teams = await Team.aggregate([
        {
          $match: {
            manager: new ObjectId(req.user._id),
          },
        },
      ]);

      teams.forEach((team) => {
        if (!usersInTeam.includes(team.teamLead.toString())) {
          usersInTeam.push(team.teamLead.toString());
        }
        team.agents.map((agent) => {
          if (!usersInTeam.includes(agent.toString())) {
            usersInTeam.push(agent.toString());
          }
        });
      });

      if (agent) {
        if (usersInTeam.includes(agent)) {
          userIds.push(new ObjectId(agent));
        }
      } else if (teamLead) {
        if (usersInTeam.includes(teamLead)) {
          userIds.push(new ObjectId(teamLead));
        }
      } else {
        usersInTeam.forEach((user) => userIds.push(new ObjectId(user)));
      }
      match.push({
        $match: {
          createdBy: {
            $in: userIds,
          },
        },
      });
    } else if (req.user.role === "team_lead") {
      const usersInTeam = [];
      usersInTeam.push(req.user._id);

      const teams = await Team.aggregate([
        {
          $match: {
            teamLead: new ObjectId(req.user._id),
          },
        },
      ]);

      teams.forEach((team) => {
        team.agents.map((agent) => {
          if (!usersInTeam.includes(agent.toString())) {
            usersInTeam.push(agent.toString());
          }
        });
      });

      if (agent) {
        if (usersInTeam.includes(agent)) {
          userIds.push(new ObjectId(agent));
        }
      } else {
        usersInTeam.forEach((user) => userIds.push(new ObjectId(user)));
      }
      match.push({
        $match: {
          createdBy: {
            $in: userIds,
          },
        },
      });
    } else if (req.user.role === "agent") {
      match.push({
        $match: {
          createdBy: new ObjectId(req.user._id),
        },
      });
    }

    match.push({
      $sort: {
        createdAt: -1,
      },
    });
    console.log(match);

    const bookings = await Booking.aggregate(match);

    res.status(200).json(bookings);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
