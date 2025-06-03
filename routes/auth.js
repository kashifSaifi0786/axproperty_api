const router = require("express").Router();
const User = require("../model/user");
const { validate } = require("../model/user");
const { supSubAdminArr } = require("../utils/common");
const userRoles = require("../utils/menuItems");
const CryptoJs = require("crypto-js");

router.post("/register/:type", async (req, res) => {
  const type = req.params.type;

  if (type !== "admin") {
    return res.status(400).json("Invalid type");
  }
  const { error } = validate(req.body);
  if (error) return res.status(400).send(error.details[0].message);

  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json("Credentials required.");
  }

  try {
    const existing = await User.findOne({ email });
    if (existing) {
      return res.status(400).json("Email Already registered.");
    }

    const newUser = new User({
      name,
      email,
      password: CryptoJs.AES.encrypt(password, process.env.PAS_SEC).toString(),
      role: "sup_admin",
    });

    const savedUser = await newUser.save();
    const { password: pass, ...rest } = savedUser._doc;

    res.status(201).json(rest);
  } catch (error) {
    console.log(error);
    res.status(500).json("Internal Server Error");
  }
});

router.post("/login", async (req, res) => {
  const { error } = validate(req.body);
  if (error) return res.status(400).json(error.details[0].message);

  const { email, password, deviceId } = req.body;

  try {
    const user = await User.findOne({ email }).select(
      "-notifications -hrmsNotifications"
    );
    if (!user) return res.status(401).json("Wrong credentials");

    if (user.activeStatus !== "onboard")
      return res.status(401).json("You are not allowed to log in");

    const hashedPass = CryptoJs.AES.decrypt(user.password, process.env.PAS_SEC);
    const originalPas = hashedPass.toString(CryptoJs.enc.Utf8);

    if (originalPas !== password) {
      return res.status(401).json("Wrong credentials");
    }

    const token = user.generateAuthToken();

    const { password: pas, ...rest } = user._doc;

    if (deviceId) {
      if (
        user.devices?.length > 0 &&
        !supSubAdminArr.includes(user.role) &&
        !user.devices.includes(deviceId)
      ) {
        return res.status(401).json("Login not allowed from a new device");
      }

      user.deviceId = deviceId;

      if (!user.devices.includes(deviceId)) {
        user.devices.push(deviceId);
      }
    }

    await user.save();

    res.status(200).json({ ...rest, token });
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

router.post("/logout/:id", async (req, res) => {
  try {
    const user = await User.findById(req.params.id);
    // if (!user) return res.status(404).json("User not found");

    // user.deviceId = "";

    // await user.save();
    if (!!user) {
      user.deviceId = "";
      // user.devices = [];

      await user.save();
    }

    res.status(200).json("Successfully logout");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

module.exports = router;
