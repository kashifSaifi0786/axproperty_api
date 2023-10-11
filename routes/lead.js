const router = require("express").Router();
const Lead = require("../model/lead");
const { verifyToken } = require("../middleware/access");

router.post("/", verifyToken, async (req, res) => {
  let lead;

  try {
    if (req.user.role === "admin") {
      lead = await Lead.create(req.body);
    } else {
      if (req.body instanceof Array) {
        return res.status(403).json("You are not allowed to do that.");
      } else {
        lead = await Lead.create({ ...req.body, status: "self" });
      }
    }

    res.status(201).json(lead);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

module.exports = router;
