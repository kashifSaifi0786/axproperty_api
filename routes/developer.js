const router = require("express").Router();
const { isSupAndSubAdmin, verifyToken } = require("../middleware/access");
const Developer = require("../model/developers");

router.post("/", isSupAndSubAdmin, async (req, res) => {
  try {
    const developer = new Developer(req.body);

    const saved = await developer.save();

    res.status(200).json(saved);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal Server Error");
  }
});

router.get("/", async (req, res) => {
  try {
    const developers = await Developer.find();

    res.status(200).json(developers);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/developerUpdateById/:id", isSupAndSubAdmin, async (req, res) => {
  const { name, coordinates, location } = req.body;

  try {
    const developer = await Developer.findById(req.params.id);
    developer.name = name;
    developer.coordinates = coordinates;
    developer.location = location;

    const saved = await developer.save();
    res.status(200).json(saved);
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.post("/deleteDevelopersByIds", isSupAndSubAdmin, async (req, res) => {
  try {
    const deleted = await Developer.deleteMany({
      _id: {
        $in: req.body,
      },
    });

    res.status(200).json("Developers deleted successfully");
  } catch (err) {
    console.log(err);
    res.status(500).json("Internal server error");
  }
});

router.get("/getDeveloperOptions", verifyToken, async (req, res) => {
  try {
    const options = await Developer.aggregate([
      {
        $match: {
          location: { $exists: true, $ne: null },
        },
      },
      {
        $addFields: {
          value: "$_id",
          label: "$name",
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

module.exports = router;
