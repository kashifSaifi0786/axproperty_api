const router = require("express").Router();
const Booking = require("../model/booking");
const Team = require("../model/team");
const upload = require("../middleware/upload");
const dataUri = require("../utils/dataUri");
const { verifyToken } = require("../middleware/access");
const cloudinary = require("cloudinary").v2;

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

    try {
      const booking = new Booking(parsedData);
      booking.createdBy = req.user._id;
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
      console.log(parsedData);
      await booking.save();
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
        .populate({
          path: "meeting",
          populate: [
            {
              path: "lead",
            },
          ],
        })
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
        .populate({
          path: "meeting",
          populate: [
            {
              path: "lead",
            },
          ],
        })
        .sort({ createdAt: -1 });
    }

    res.status(200).json(bookings);
  } catch (error) {
    console.log(error);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
