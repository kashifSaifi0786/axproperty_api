const router = require("express").Router();
const Team = require("../model/team");
const CryptoJs = require("crypto-js");
const User = require("../model/user");
const { generatePassword, uniqueId } = require("../utils/commonMethod");
const {
  isSupAndSubAdmin,
  verifyToken,
  isSupAdmin,
  permissionAccess,
} = require("../middleware/access");
const jwt = require("jsonwebtoken");
const mailService = require("../mailService");
const mongoose = require("mongoose");
const { supSubAdminArr } = require("../utils/common");
const { getTeamUsers } = require("../controllers/common");
const { updateUserInTeam } = require("../controllers/team");

let userTypes = {
  manager: "manager",
  assistant_manager: "assistantManager",
  team_lead: "teamLead",
};

router.post(
  "/",
  [verifyToken, permissionAccess("Users", "add")],
  async (req, res) => {
    const { name, email, role } = req.body;

    if (!name || !email || !role)
      return res.status(401).json("Fields are required.");

    try {
      const existingUser = await User.findOne({ email });
      if (existingUser) return res.status(401).json("Email Already exists.");

      const genPas = generatePassword();
      const lastUser = await User.find().sort({ createdAt: -1 }).limit(1);
      const customId = uniqueId(
        lastUser.length > 0 ? lastUser[0].customId : "AXP0001"
      );

      const user = new User({
        email,
        role,
        name,
        customId,
        password: CryptoJs.AES.encrypt(genPas, process.env.PAS_SEC).toString(),
      });

      await user.save();
      console.log(process.env.SMTP_EMAIL);
      const mailOptions = {
        from: process.env.SMTP_EMAIL, // Sender's email address
        to: email, // Recipient's email address
        subject: "AXP Connect",
        text: `Your credentials for login is email: ${email}, password: ${genPas}`,
      };
      mailService(mailOptions);

      return res.status(201).json("User created succesfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal Server Error");
    }
  }
);

//changes needed
router.get("/", verifyToken, async (req, res) => {
  try {
    let users = [];
    let secret = JSON.parse(process.env["SECRET_USER"] || "[]");

    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      users = await User.find({ email: { $nin: secret } })
        .select("name email role customId createdAt updatedAt")
        .sort({ createdAt: -1 });
    } else {
      users = await User.find({
        $and: [
          { role: { $nin: ["sup_admin", "sub_admin"] } },
          { email: { $nin: secret } },
        ],
      })
        .select("name email role customId createdAt updatedAt")
        .sort({
          createdAt: -1,
        });
    }

    res.status(200).json(users);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/changePassword/:id", verifyToken, async (req, res) => {
  try {
    const { oldPassword, newPassword } = req.body;
    const user = await User.findById(req.params.id);

    if (!user) return res.status(401).json("User not found");

    const hashedPass = CryptoJs.AES.decrypt(user.password, process.env.PAS_SEC);
    const originalPas = hashedPass.toString(CryptoJs.enc.Utf8);

    if (oldPassword !== originalPas) {
      return res.status(403).json("Wrong password");
    }

    user.password = CryptoJs.AES.encrypt(
      newPassword,
      process.env.PAS_SEC
    ).toString();

    await user.save();

    res.status(200).json("Password changed successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/forgetPassword", async (req, res) => {
  const { email } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(401).json("User not found");

    const token = jwt.sign(
      {
        email,
      },
      process.env.JWT_SEC,
      {
        expiresIn: "5m",
      }
    );

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: email, // Recipient's email address
      subject: "AXP Connect",
      html: `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 10px;">
      <h2 style="color: #4CAF50; text-align: center;">Password Reset Request</h2>
      <p style="font-size: 16px; color: #333;">Dear ${user.name},</p>
      <p style="font-size: 16px; color: #333;">
        We received a request to reset your password for your AXP Connect account. To reset your password, please click the button below:
      </p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${process.env.CLIENT_URL}/auth/forget?token=${token}" 
           style="background-color: #4CAF50; color: white; text-decoration: none; padding: 15px 25px; border-radius: 5px; font-size: 16px;">
           Reset Password
        </a>
      </div>
      <p style="font-size: 16px; color: #333;">
        If you did not request a password reset, please ignore this email or contact support if you have any concerns.
      </p>
      <p style="font-size: 16px; color: #333;">
        Best regards,<br/>
        AXP Connect Team
      </p>
    </div>
  `,
    };
    mailService(mailOptions);
    res.status(200).json("Link send to email");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/setPassword", async (req, res) => {
  const { password, token } = req.body;

  if (!token) return res.status(403).json("Token not provided");
  if (!password || password.length < 8)
    return res.status(403).json("Password too small");
  let email;
  jwt.verify(token, process.env.JWT_SEC, async (err, body) => {
    if (err) return res.status(403).json("Link Expired");

    const { email } = body;
    try {
      const user = await User.findOne({ email });

      user.password = CryptoJs.AES.encrypt(
        password,
        process.env.PAS_SEC
      ).toString();

      await user.save();
      res.status(200).json("Password changed successfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  });
});

router.post(
  "/userUpdateById/:id",
  [verifyToken, permissionAccess("Users", "edit")],
  async (req, res) => {
    const { name, email, role } = req.body;

    if (!name || !email || !role)
      return res.status(401).json("Fields are required.");

    try {
      const user = await User.findById(req.params.id);
      const previousRole = user.role;

      if (user.email !== email) {
        const genPas = generatePassword();

        user.name = name;
        user.email = email;
        user.role = role;
        user.password = CryptoJs.AES.encrypt(
          genPas,
          process.env.PAS_SEC
        ).toString();

        await user.save();

        const mailOptions = {
          from: process.env.SMTP_EMAIL, // Sender's email address
          to: email, // Recipient's email address
          subject: "AXP Connect",
          text: `Your creadentials for login is email: ${email}, password: ${genPas}`,
        };
        mailService(mailOptions);
      } else {
        user.name = name;
        user.role = role;

        await user.save();
      }

      if (previousRole !== user.role) {
        await updateUserInTeam(user._id, previousRole, user.role);
      }

      return res.status(201).json("User updated succesfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal Server Error");
    }
  }
);

router.delete(
  "/:id",
  [verifyToken, permissionAccess("Users", "delete")],
  async (req, res) => {
    let customId = new mongoose.Types.ObjectId("111111111111111111111111");
    try {
      const user = await User.findById(req.params.id);
      if (!user) return res.status(404).json("User not found");
      const userId = req.params.id;

      const teams = await Team.find({
        $or: [
          { manager: userId },
          { assistantManager: userId },
          { teamLead: userId },
        ],
      });

      await Promise.all(
        teams.map(async (TM) => {
          if (TM.manager?.toString() === userId) TM.manager = customId;
          if (TM.assistantManager?.toString() === userId)
            TM.assistantManager = customId;
          if (TM.teamLead?.toString() === userId) TM.teamLead = customId;

          await TM.save();
        })
      );

      await User.findByIdAndDelete(req.params.id);

      return res.status(201).json("User deleted succesfully");
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal Server Error");
    }
  }
);

router.get("/getNotificationById/:id", verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    if (user._id.toString() !== req.user._id)
      return res.status(200).json("Unauthorized");
    const notifications = user.notifications;

    res.status(200).json(notifications);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/notificationSeenById/:id", async (req, res) => {
  try {
    const { notifyId } = req.body;
    const userId = req.params.id;
    const updatedNotification = await User.findOneAndUpdate(
      {
        _id: userId,
        "notifications._id": notifyId,
      },
      {
        $set: {
          "notifications.$.seen": true,
        },
      },
      {
        new: true,
        projection: {
          notifications: {
            $elemMatch: { _id: new mongoose.Types.ObjectId(notifyId) },
          },
        },
      }
    );

    if (
      !updatedNotification ||
      !updatedNotification.notifications ||
      updatedNotification.notifications.length === 0
    ) {
      return res.status(404).json("Notification not found");
    }

    res.status(200).json({
      data: updatedNotification.notifications[0],
      message: "Notification Seen",
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getUserInfo/:id", verifyToken, async (req, res) => {
  try {
    if (req.params.id !== req.user._id)
      return res.status(403).json("Not allowed");

    const user = await User.findById(req.params.id).select(
      "-notifications -password"
    );
    if (!user) return res.status(404).json("User not found");
    res.status(200).json({ data: user });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getNotificationsById/:id", async (req, res) => {
  const search = req?.query?.search;
  const userId = req.params.id;
  const page = req?.query?.page || 1;
  const per_page = 10;

  try {
    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const skip = (page - 1) * per_page;

    const pipeline = [
      { $match: { _id: new mongoose.Types.ObjectId(userId) } },
      {
        $project: {
          notifications: 1,
          _id: 0,
        },
      },
      {
        $unwind: "$notifications",
      },
      {
        $replaceRoot: { newRoot: "$notifications" },
      },
      { $skip: skip },
      { $limit: per_page },
    ];

    const data = await User.aggregate(pipeline);

    const count = user.notifications.length;
    const pageCount = Math.ceil(count / per_page);
    const isNextPage = page < pageCount;
    const isPrevPage = page > 1;

    res.status(200).json({
      data,
      pagination: {
        isNextPage,
        isPrevPage,
        currentPage: parseInt(page),
        totalPage: pageCount,
        per_page,
        totalItem: count,
      },
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/assigningUsers", verifyToken, async (req, res) => {
  const { srManager } = req.query;

  try {
    let ids = [];
    if (supSubAdminArr.includes(req.user.role)) {
      ids = await getTeamUsers({ _id: srManager, role: "sr_manager" });
    } else {
      ids = await getTeamUsers(req.user);
    }
    // const users = await User.find({
    //   _id: { $in: ids },
    // }).select("name role");
    const users = await User.aggregate([
      {
        $match: {
          _id: { $in: ids },
        },
      },
      {
        $project: {
          name: 1,
          role: 1,
          _id: 1,
        },
      },
      {
        $addFields: {
          label: "$name",
          value: "$_id",
          id: "$_id",
        },
      },
    ]);

    res.status(200).json({ data: users });
  } catch (err) {
    console.log("assigningUsers", err);
    res.status(500).json("Internal server error");
  }
});
router.post(
  "/updatePoolRestriction",
  [verifyToken, permissionAccess("Users", "leadPoolAccess")],
  async (req, res) => {
    try {
      const { userId, isPoolRestrict } = req.body;

      if (!userId || typeof isPoolRestrict !== "boolean") {
        return res.status(400).json({
          success: false,
          message:
            "Invalid request: userId and isPoolRestrict (boolean) required",
        });
      }

      const user = await User.findByIdAndUpdate(
        userId,
        { isPoolRestrict },
        { new: true }
      );

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "User not found",
        });
      }

      res.json({
        success: true,
        message: "Pool restriction updated successfully",
        isPoolRestrict: user.isPoolRestrict,
      });
    } catch (error) {
      console.error("Error updating pool restriction:", error);
      res.status(500).json({
        success: false,
        message: "Internal server error",
      });
    }
  }
);
module.exports = router;
