const router = require("express").Router();
const CryptoJs = require("crypto-js");
const User = require("../model/user");
const { generatePassword } = require("../utils/commonMethod");
const {
  isSupAndSubAdmin,
  verifyToken,
  isSupAdmin,
} = require("../middleware/access");
const Team = require("../model/team");

router.post("/", isSupAndSubAdmin, async (req, res) => {
  const { name, email, role } = req.body;

  if (!name || !email || !role)
    return res.status(401).json("Fields are required.");

  try {
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(401).json("Email Already exists.");

    const genPas = generatePassword();
    console.log(genPas);

    const user = new User({
      email,
      role,
      name,
      // uncomment this
      // password: CryptoJs.AES.encrypt(genPas, process.env.PAS_SEC).toString(),
      password: CryptoJs.AES.encrypt(
        "123456789",
        process.env.PAS_SEC
      ).toString(),
    });

    const savedUser = await user.save();

    return res.status(201).json("User created succesfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

//changes needed
router.get("/", verifyToken, async (req, res) => {
  try {
    let users = [];
    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      users = await User.find().select("-password").sort({ createdAt: -1 });
    } else if (req.user.role === "sr_manager") {
      const teams = await Team.find({ srManager: req.user._id });

      let ids = [];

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

      users = await User.find({
        _id: {
          $in: ids,
        },
      }).select("-password");
    }

    res.status(200).json(users);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

//changes needed
router.put("/:id", verifyToken, async (req, res) => {
  const { name, email, role } = req.body;

  if (!name || !email || !role)
    return res.status(401).json("Fields are required.");

  try {
    const updatedUser = await User.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          name,
          email,
          role,
        },
      },
      { new: true }
    );

    return res.status(201).json("User updated succesfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

router.delete("/:id", isSupAndSubAdmin, async (req, res) => {
  try {
    await User.findByIdAndDelete(req.params.id);

    return res.status(201).json("User deleted succesfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

module.exports = router;
