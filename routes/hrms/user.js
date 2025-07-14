const router = require("express").Router();
const { verifyToken, isSupAndSubAdmin } = require("../../middleware/access");
const User = require("../../model/user");
const Att = require("../../model/hrms/attendance");
const Team = require("../../model/team");
const mailService = require("../../mailService");
const CryptoJs = require("crypto-js");
const jwt = require("jsonwebtoken");
const {
  generatePassword,
  uniqueId,
  updateNestedObjects,
} = require("../../utils/commonMethod");
const upload = require("../../middleware/upload");
const uploadImage = require("../../utils/uploadImage");
const { getTeamUsers } = require("../../controllers/common");
const dayjs = require("dayjs");
const { supSubAdminArr } = require("../../utils/common");
const mongoose = require("mongoose");
const { userExcel } = require("../../controllers/excel");

router.get("/", verifyToken, async (req, res) => {
  const search = req?.query?.search;
  // const sort = req.query.sort || '';  //new
  const page = req?.query?.page || 1;
  const status = req?.query?.status || "";
  const download = req?.query?.download || false;
  const per_page = 10;
  let query = {};
  const pipeline = [];

  let secret = JSON.parse(process.env["SECRET_USER"] || "[]");

  if (search) {
    let regex = { $regex: search, $options: "i" };
    // query.$or = [
    //   { name: regex },
    //   { lastName: regex },
    //   { email: regex },
    //   { mobile: regex },
    //   { role: regex },
    // ];
    pipeline.push({
      $match: {
        $or: [
          { name: regex },
          { lastName: regex },
          { email: regex },
          { mobile: regex },
          { role: regex },
          { status: regex },
        ],
      },
    });
  }

  if (status) {
    pipeline.push({ $match: { status } });
  }
  pipeline.push({ $match: { email: { $nin: secret } } });

  try {
    if (!supSubAdminArr.includes(req.user.role)) {
      const ids = await getTeamUsers(req.user);

      pipeline.push({ $match: { _id: { $in: ids } } });
    }

    const skip = (page - 1) * per_page;

    let limitingArr = [];
    if (page !== "all") {
      limitingArr.push({ $skip: skip }, { $limit: per_page });
    }

    pipeline.push({
      $facet: {
        data: [
          { $project: { notifications: 0, password: 0, hrmsNotifications: 0 } },
          // Sort documents by 'updatedAt' field in descending order
          // { $sort: { updatedAt: -1 } },
          // Limit documents based on the 'page' and 'per_page' values
          // { $limit: page === "all" ? Infinity : per_page },
          // // Skip documents based on the 'page' and 'per_page' values
          // { $skip: page === "all" ? 0 : skip },
          // Add fields based on conditions
          {
            $addFields: {
              isValidLink: {
                $cond: {
                  if: {
                    $and: [{ $lt: [new Date(), "$linkDate"] }],
                  },
                  then: true,
                  else: false,
                },
              },
              // status: {
              //   $cond: {
              //     if: {
              //       $and: [
              //         { $gt: [dateNow, "$linkDate"] },
              //         { $in: ["$status", ["new", "pending"]] },
              //       ],
              //     },
              //     then: "expired",
              //     else: "$status",
              //   },
              // },
              isExpire: {
                $cond: {
                  if: {
                    $and: [
                      { $ne: ["$isInvited", false] },
                      { $gt: [new Date(), "$linkDate"] },
                      { $in: ["$status", ["new", "pending"]] },
                    ],
                  },
                  then: true,
                  else: false,
                },
              },
            },
          },
          { $sort: { updatedAt: -1 } },
          // Skip documents based on the 'page' and 'per_page' values
          // { $skip: page === "all" ? 0 : skip },
          // // Limit documents based on the 'page' and 'per_page' values
          // { $limit: per_page },
          ...limitingArr,
        ],
        total: [
          {
            $count: "total",
          },
        ],
      },
    });

    const { data, total } = (await User.aggregate(pipeline))[0];

    //logic for pagination
    // const count = await User.countDocuments(query); //count total items
    const count = total[0]?.total;
    const pageCount = Math.ceil(count / per_page);
    const isNextPage = page != pageCount;
    const isPrevPage = page != 1;

    // const users = await User.find(query)
    //   .select("-notifications -password")
    //   .sort({ updatedAt: -1 })
    //   .limit(page === "all" ? null : per_page)
    //   .skip(page === "all" ? null : skip);

    // const modified = users.map((user) => {
    //   if (user.linkDate && dateNow < user.linkDate) {
    //     return { ...user._doc, isValidLink: true };
    //   } else if (user.linkDate) {
    //     return { ...user._doc, status: "expired" };
    //   }
    //   return user;
    // });

    if (download === "true") {
      await userExcel(data, res);
      return;
    }

    res.status(200).json({
      data,
      ...(page !== "all" && {
        pagination: {
          isNextPage,
          isPrevPage,
          currentPage: parseInt(page),
          totalPage: pageCount,
          per_page,
          totalItem: count,
        },
      }),
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/sendInvitation/:id", isSupAndSubAdmin, async (req, res) => {
  const type = req.query.type; //new or existing
  // const linkValidTIme = 45;
  const linkValidTIme = 1;

  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json("User not found");

    //first have to do some operations for sending mail

    const token = jwt.sign(
      {
        id: user._id,
        name: user.name,
        role: user.role,
        exist: user.isInvited ? true : false,
      },
      process.env.JWT_SEC,
      {
        // expiresIn: `${linkValidTIme}m`,
        expiresIn: `${linkValidTIme}d`,
      }
    );

    const queryParams = new URLSearchParams({
      type: user.isInvited ? "existing" : "new",
      id: user._id,
      filled: user.isFilled,
      name: user.name,
      token: token,
    });

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: user.email, // Recipient's email address
      cc: `dev1@swavishtek.com`,
      subject: "Invitation",
      text: `${
        process.env["CLIENT_URL"]
      }/UserApplication?${queryParams.toString()}`,
    };
    mailService(mailOptions);

    // const date = new Date();
    // date.setMinutes(date.getMinutes() + linkValidTIme);
    // user.linkDate = date;
    user.linkDate = dayjs().add(1, "day").toDate();
    user.isInvited = true;
    user.remarks = req.body.remarks;

    await user.save();
    res.status(200).json({ message: "Invitation link send" });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});
router.post("/update-devices/:userId", isSupAndSubAdmin, async (req, res) => {
  const { userId } = req.params;
  const { devices } = req.body;

  try {
    if (!Array.isArray(devices)) {
      return res.status(400).json({ message: "Devices must be an array" });
    }

    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    user.devices = devices;

    await user.save();

    res.status(200).json({ message: "Devices updated successfully", user });
  } catch (err) {
    console.error("Error updating devices:", err);
    res.status(500).json({ message: "Internal Server Error" });
  }
});

router.get("/getSrManagers", verifyToken, async (req, res) => {
  try {
    const data = await User.find({ role: "sr_manager" }).select("name role");

    res.status(200).json({ data });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getTeamsBySrManager/:id", async (req, res) => {
  try {
    const teams = await Team.find({ srManager: req.params.id });
    const options = [];
    options.push({ value: "new", label: "New" });
    teams.forEach((team) =>
      options.push({ value: team._id, label: team.name })
    );

    res.status(200).json({ data: options });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getAvailableRoles/:id", async (req, res) => {
  let customId = "111111111111111111111111";
  try {
    const options = [];

    const team = await Team.findById(
      req.params.id !== "new" ? req.params.id : null
    );

    if (!team || !team.manager || team.manager?.toString() === customId)
      options.push({ value: "manager", label: "Manager" });
    if (
      !team ||
      !team.assistantManager ||
      team.assistantManager?.toString() === customId
    )
      options.push({ value: "assistant_manager", label: "Assistant Manager" });
    if (!team || !team.teamLead || team.teamLead?.toString() === customId)
      options.push({ value: "team_lead", label: "Team Lead" });
    options.push({ value: "agent", label: "Agent" });

    res.status(200).json({ data: options });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getUserDetailsById/:id", verifyToken, async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select(
      "-notifications -password -hrmsNotifications"
    );
    if (!user) return res.status(404).json("User not found");

    res.status(200).json(user);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/", isSupAndSubAdmin, async (req, res) => {
  try {
    const {
      name,
      lastName,
      email,
      mobile,
      team,
      teamName,
      srManager,
      role,
      dateOfJoining,
      salary,
      empCode,
      addedFrom = "crms",
    } = req.body;

    const linkValidTIme = 45;
    if (!name || !email || !role)
      return res.status(401).json("Fields are required.");

    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(401).json("Email Already exists.");

    const genPas = generatePassword();
    const lastUser = await User.find().sort({ createdAt: -1 }).limit(1);
    const customId = uniqueId(
      lastUser.length > 0 ? lastUser[0].customId : "AXP0001"
    );

    const user = new User({
      name,
      lastName,
      email,
      role,
      mobile,
      password: CryptoJs.AES.encrypt(genPas, process.env.PAS_SEC).toString(),
      customId,
      dateOfJoining,
      salary,
      empCode,
      addedFrom,
    });

    // const sixMonthsAgo = dayjs().subtract(6, "month");

    // if (sixMonthsAgo.isAfter(user.dateOfJoining)) {
    //   user.totalLeaves = 32;
    //   user.lastLeaveCredit = new Date();
    // }

    if (team) {
      if (team === "new" && !teamName)
        return res.status(401).json("Team Name is required.");
      const TM =
        team !== "new"
          ? await Team.findById(team)
          : new Team({ name: teamName, srManager, createdBy: req.user._id });

      if (role === "manager") TM.manager = user._id;
      if (role === "assistant_manager") TM.assistantManager = user._id;
      if (role === "team_lead") TM.teamLead = user._id;
      if (role === "agent") TM.agents.push(user._id);

      await TM.save();
    }

    const token = jwt.sign(
      {
        id: user._id,
        name: user.name,
        role: user.role,
        exist: user.isInvited ? true : false,
      },
      process.env.JWT_SEC,
      {
        expiresIn: `${linkValidTIme}m`,
      }
    );

    const queryParams = new URLSearchParams({
      type: user.isInvited ? "existing" : "new",
      id: user._id,
      filled: user.isFilled,
      name: user.name,
      token: token,
    });

    const mailOptionsDocs = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: user.email, // Recipient's email address
      cc: `kashif@swavishsoftware.com`,
      subject: "Invitation",
      // text: `${process.env["CLIENT_URL"]}/?type=${user.isInvited ? 'existing' : 'new'}&token=${token}`,
      text: `${
        process.env["CLIENT_URL"]
      }/UserApplication?${queryParams.toString()}`,
    };
    mailService(mailOptionsDocs);

    const date = new Date();
    date.setMinutes(date.getMinutes() + linkValidTIme);
    user.linkDate = date;
    user.isInvited = true;

    await user.save();
    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: email, // Recipient's email address
      subject: "AXP Connect",
      text: `Your creadentials for login is email: ${email}, password: ${genPas}`,
    };
    mailService(mailOptions);

    res.status(200).json({ data: user, message: "User created successfully" });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post(
  "/updateUserById/:id",
  [
    upload.fields([
      { name: "addressProof", maxCount: 5 },
      { name: "bankStatements", maxCount: 5 },
      { name: "passportFile", maxCount: 5 },
      { name: "visaFile", maxCount: 5 },
      { name: "resume", maxCount: 5 },
      { name: "emiratesId", maxCount: 5 },
      { name: "pancard", maxCount: 5 },
      { name: "aadharCard", maxCount: 5 },
      { name: "sscDuc", maxCount: 5 },
      { name: "hscDuc", maxCount: 5 },
      { name: "degreeCertificate", maxCount: 5 },
    ]),
  ],
  async (req, res) => {
    let isSupSubAdmin = false;
    //check auth header for sup access
    const authHeader = req.headers.token;
    if (authHeader) {
      const tok = authHeader.split(" ")[1];
      try {
        let extractUser = jwt.verify(tok, process.env.JWT_SEC);
        if (supSubAdminArr.includes(extractUser?.role)) isSupSubAdmin = true;
      } catch (err) {}
    }
    //super access ends
    try {
      const user = await User.findById(req.params.id).select(
        "-password -notifications -hrmsNotifications"
      );
      if (!user) return res.status(404).json("User not found");

      // const { isEditable, token, ...rest } = req.body;
      const { data, token, finalStage } = req.body;
      const parsedData = JSON.parse(data || "{}");

      const {
        addressProof,
        bankStatements,
        passportFile,
        visaFile,
        resume,
        emiratesId,
        pancard,
        aadharCard,
        sscDuc,
        hscDuc,
        degreeCertificate,
      } = req?.files || {};
      let existing = false;

      if (!isSupSubAdmin) {
        // check for validation token
        try {
          const decode = jwt.verify(token, process.env.JWT_SEC);
          existing = decode.exist;
          console.log(decode);
        } catch (err) {
          return res.status(403).json("Invalid Token");
        }

        //other checks
        if (user.isFilled) {
          for (let key in parsedData) {
            if (typeof parsedData[key] === "object") {
              for (let ky in parsedData[key]) {
                if (!user.isEditable.includes(ky)) {
                  return res
                    .status(403)
                    .json("You are trying to update an uneditable field");
                }
              }
            } else {
              if (!user.isEditable.includes(key)) {
                return res
                  .status(403)
                  .json("You are trying to update an uneditable field");
              }
            }
          }
        }
        user.status = "pending";
      }

      if (finalStage) user.isFilled = true;
      if (finalStage) user.isEditable = [];

      updateNestedObjects(user, parsedData);

      // user.isEditable = isSupAndSubAdmin ? req.body.isEditable : [];
      // user.$set({
      //   ...parsedData,
      //   // isEditable: isSupAndSubAdmin ? req.body.isEditable : [],
      //   status: "pending",
      // });

      if (addressProof && addressProof.length > 0) {
        const uploadPromises = addressProof.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "Address_Proof",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.addressProof = resolve;
      }
      if (bankStatements && bankStatements.length > 0) {
        const uploadPromises = bankStatements.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "Bank_statements",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.bankStatements = resolve;
      }
      if (passportFile && passportFile.length > 0) {
        const uploadPromises = passportFile.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "User_Passport",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.passportFile = resolve;
      }
      if (visaFile && visaFile.length > 0) {
        const uploadPromises = visaFile.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "User_Visa",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.visaFile = resolve;
      }

      if (resume && resume.length > 0) {
        const uploadPromises = resume.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "User_docs",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.resume = resolve;
      }
      if (emiratesId && emiratesId.length > 0) {
        const uploadPromises = emiratesId.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "User_docs",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.emiratesId = resolve;
      }

      if (pancard && pancard.length > 0) {
        const uploadPromises = pancard.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "User_docs",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.pancard = resolve;
      }
      if (aadharCard && aadharCard.length > 0) {
        const uploadPromises = aadharCard.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "User_docs",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.aadharCard = resolve;
      }

      if (sscDuc && sscDuc.length > 0) {
        const uploadPromises = sscDuc.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "User_docs",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.sscDuc = resolve;
      }
      if (hscDuc && hscDuc.length > 0) {
        const uploadPromises = hscDuc.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "User_docs",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.hscDuc = resolve;
      }
      if (degreeCertificate && degreeCertificate.length > 0) {
        const uploadPromises = degreeCertificate.map(async (item) => {
          const res = await uploadImage(item, {
            folder: "User_docs",
          });
          return res;
        });
        let resolve = await Promise.all(uploadPromises);
        user.degreeCertificate = resolve;
      }
      await user.save();

      res
        .status(200)
        .json({ data: user, message: "User updated successfully" });
    } catch (err) {
      console.log(err);
      res.status(500).json("Internal server error");
    }
  }
);

router.post("/accessUpdate/:id", isSupAndSubAdmin, async (req, res) => {
  const { remark, isEditable } = req.body;
  const linkValidTIme = 45;

  if (!remark && !isEditable)
    return res.status(401).json("Fields are required");

  try {
    // const user = await User.findByIdAndUpdate(
    //   req.params.id,
    //   {
    //     isEditable,
    //   },
    //   {
    //     new: true,
    //   }
    // ).select("-password -notifications");
    const user = await User.findById(req.params.id).select(
      "-password -notifications"
    );
    if (!user) return res.status(404).json("User not found");

    const token = jwt.sign(
      {
        id: user._id,
        name: user.name,
        role: user.role,
        exist: user.isInvited ? true : false,
      },
      process.env.JWT_SEC,
      {
        expiresIn: `${linkValidTIme}m`,
      }
    );

    const queryParams = new URLSearchParams({
      type: user.isInvited ? "existing" : "new",
      id: user._id,
      filled: user.isFilled,
      name: user.name,
      token: token,
    });

    let text = `Remarks - ${remark}
    Link - ${
      process.env["CLIENT_URL"]
    }/UserApplication?${queryParams.toString()}`;

    const mailOptionsDocs = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: user.email, // Recipient's email address
      subject: "Invitation",
      text,
    };
    mailService(mailOptionsDocs);

    const date = new Date();
    date.setMinutes(date.getMinutes() + linkValidTIme);
    user.linkDate = date;
    user.isInvited = true;
    user.isEditable = isEditable;
    user.hrmsNotifications.push({
      title: "User Application",
      message: "Your Application is Rejected and sent for updation.",
      dataId: user._id,
      type: "user",
    });
    // user.remarks = req.body.remarks;
    user.status = "rejected";

    await user.save();

    res
      .status(200)
      .json({ data: user, message: "Updated Access successfully" });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/approveById/:id", isSupAndSubAdmin, async (req, res) => {
  try {
    let message = "Your Application is approved.";
    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        status: "approved",
        isApproved: true,
        $push: {
          hrmsNotifications: {
            title: "User Application",
            message,
            dataId: req.params._id,
            type: "user",
          },
        },
      },
      { new: true }
    ).select("-password -notifiactions -hrmsNotifications");

    if (!user) return res.status(404).json("User not found");

    const mailOptions = {
      from: process.env.SMTP_EMAIL, // Sender's email address
      to: user.email, // Recipient's email address
      // cc: `${emails.join(", ")}`,
      subject: "User Approval",
      text: message,
    };

    mailService(mailOptions);

    res.status(200).json({ data: user, message: "User approved successfully" });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

// router.post("/approveUserById/:id", isSupAndSubAdmin, async (req, res) => {
//   try {
//     const user = await User.findById(req.user?._id);
//     if (!user)
//       return res
//         .status(403)
//         .json({ data: user, message: "User approved successfully" });
//   } catch (err) {
//     console.log(err);
//     res.status(500).json("Internal server error");
//   }
// });

router.get("/dashboardData", verifyToken, async (req, res) => {
  let supSubAdmin = ["sup_admin", "sub_admin"];
  let match = [];
  let attMatch = [];

  try {
    // if (req.user?.role === "sup_admin" || req.user?.role === "sub_admin") {
    // } else if (req.user?.role === "sr_manager") {
    //   let ids = [];
    //   const teams = await Team.find({ srManager: req.user._id });
    //   teams.forEach((tm) => {
    //     ids.push(tm.manager);
    //     ids.push(tm.assistantManager);
    //     ids.push(tm.teamLead);
    //     tm.agents?.forEach((ag) => ids.push(ag));
    //   });

    //   match.push({
    //     $match: {
    //       _id: { $in: ids },
    //     },
    //   });
    // } else if (req.user?.role === "manager") {
    //   let ids = [];
    //   const teams = await Team.find({ manager: req.user._id });
    //   teams.forEach((tm) => {
    //     ids.push(tm.assistantManager);
    //     ids.push(tm.teamLead);
    //     tm.agents?.forEach((ag) => ids.push(ag));
    //   });

    //   match.push({
    //     $match: {
    //       _id: { $in: ids },
    //     },
    //   });
    // } else if (req.user?.role === "assistant_manager") {
    //   let ids = [];
    //   const teams = await Team.find({ assistantManager: req.user._id });
    //   teams.forEach((tm) => {
    //     ids.push(tm.teamLead);
    //     tm.agents?.forEach((ag) => ids.push(ag));
    //   });

    //   match.push({
    //     $match: {
    //       _id: { $in: ids },
    //     },
    //   });
    // } else if (req.user?.role === "team_lead") {
    //   let ids = [];
    //   const teams = await Team.find({ teamLead: req.user._id });
    //   teams.forEach((tm) => {
    //     tm.agents?.forEach((ag) => ids.push(ag));
    //   });

    //   match.push({
    //     $match: {
    //       _id: { $in: ids },
    //     },
    //   });
    // } else {
    //   match.push({
    //     $match: { _id: new mongoose.Types.ObjectId(req.user._id) },
    //   });
    // }
    if (!supSubAdmin.includes(req.user.role)) {
      const ids = await getTeamUsers(req.user);
      match.push({
        $match: {
          _id: { $in: ids },
        },
      });
      attMatch.push({
        $match: {
          user: { $in: ids },
        },
      });
    }

    const data = await User.aggregate([
      ...match,
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          approved: {
            $sum: { $cond: [{ $eq: ["$status", "approved"] }, 1, 0] },
          },
          rejected: {
            $sum: { $cond: [{ $eq: ["$status", "rejected"] }, 1, 0] },
          },
          pending: {
            $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] },
          },
          new: {
            $sum: { $cond: [{ $eq: ["$status", "new"] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          _id: 0,
        },
      },
    ]);

    const today = dayjs().startOf("day"); // Get the start of today
    const endOf = today.add(1, "day");

    const leaveAbsent = await Att.aggregate([
      ...attMatch,
      {
        $match: {
          createdAt: { $gte: today.toDate(), $lt: endOf.toDate() },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          present: {
            $sum: { $cond: [{ $eq: ["$status", "present"] }, 1, 0] },
          },
          absent: {
            $sum: { $cond: [{ $eq: ["$status", "absent"] }, 1, 0] },
          },
          leave: {
            $sum: { $cond: [{ $eq: ["$status", "leave"] }, 1, 0] },
          },
        },
      },
      {
        $project: {
          _id: 0,
        },
      },
    ]);

    let userObj = data[0] || {};
    let leaveObj = leaveAbsent[0] || {};

    res.status(200).json({
      data: {
        ...userObj,
        present: leaveObj.present,
        absent: leaveObj.absent,
        leave: leaveObj.leave,
      },
    });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getNotifications", verifyToken, async (req, res) => {
  const search = req?.query?.search;
  const userId = req.user._id;
  const page = req?.query?.page || 1;
  const per_page = parseInt(req.query.per_page) || 5;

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
          hrmsNotifications: 1,
          _id: 0,
        },
      },
      {
        $unwind: "$hrmsNotifications",
      },
      {
        $replaceRoot: { newRoot: "$hrmsNotifications" },
      },
      {
        $sort: { time: -1 },
      },
      { $skip: skip },
      { $limit: per_page },
    ];

    const data = await User.aggregate(pipeline);

    const count = user.hrmsNotifications.length;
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

router.post("/setAdvanceLeaves/:id", isSupAndSubAdmin, async (req, res) => {
  let leavesPerMonth = 2.5;
  let anniversary = 12;
  try {
    const { advanceLeaves } = req.body;
    const id = req.params.id;

    const user = await User.findById(id).select(
      "-notifications -hrmsNotifications"
    );

    if (!user) {
      return res.status(404).json("User not found");
    }

    let availableLeaves = anniversary * leavesPerMonth - user.totalLeaves;

    if (advanceLeaves > availableLeaves) {
      return res
        .status(401)
        .json(`Advance leaves can't be more than ${availableLeaves}`);
    }

    user.advanceLeaves = advanceLeaves;
    await user.save();

    res
      .status(200)
      .json({ data: user, message: "Advance leaves set successfully" });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
