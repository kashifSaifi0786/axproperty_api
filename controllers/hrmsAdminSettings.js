const HrmsAdminSettings = require("../model/hrms/hrmsAdminSettings");

const getHrmsAdminSettings = async (req, res) => {
  try {
    let settings = await HrmsAdminSettings.findOne();

    // fallback condt
    if (!settings) {
      const stngs = await HrmsAdminSettings.create({});
      return res.status(200).json({ data: stngs });
    }

    res.status(200).json({
      data: settings,
    });
  } catch (err) {
    console.error("Error fetching HRMS Admin settings:", err);
    res.status(500).json("Internal server error");
  }
};

const toggleHrmsAdminSettings = async (req, res) => {
  const { value } = req.body;
  try {
    // Strict boolean
    if (typeof value !== "boolean") {
      return res.status(400).json({
        message: "Invalid value: value must be boolean",
      });
    }

    // fallback condt
    let settings = await HrmsAdminSettings.findOne();
    if (!settings) settings = new HrmsAdminSettings();

    settings.approveBasedAttendance = value;
    await settings.save();
    res.status(200).json({ message: "Setting updated", data: settings });
  } catch (err) {
    console.error("Error Togglling HRMS Admin settings:", err);
    res.status(500).json("Internal server error");
  }
};

module.exports = { toggleHrmsAdminSettings, getHrmsAdminSettings };
