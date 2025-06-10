const Refferal = require("../model/hrms/refferal");

const addRefferal = async (req, res) => {
  try {
    const check_refferal = await Refferal.findOne({ email: req.body.email });
    if (check_refferal) {
      return res.status(400).json({
        success: false,
        message: "refferal already exist",
        data: null,
      });
    } else {
      const data = await Refferal.create(req.body);
      return res.status(200).json({
        success: true,
        message: "refferal add successfully",
        data: data,
      });
    }
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};

const getRefferal = async (req, res) => {
  try {
    const { page = 1, limit = 10, search = "" } = req.query;

    const orConditions = [];

    if (search) {
      const searchRegex = { $regex: search, $options: "i" };
      orConditions.push(
        { clientName: searchRegex },
        { email: searchRegex },
        { mobile: searchRegex }
      );
    }

    const query = orConditions.length ? { $or: orConditions } : {};

    const referrals = await Refferal.find(query)
      .skip((page - 1) * limit)
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await Refferal.countDocuments(query);

    return res.status(200).json({
      success: true,
      message: "Referral list fetched successfully",
      data: referrals,
      pagination: {
        total,
        page: Number(page),
        limit: Number(limit),
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};

const RefferalDetail = async (req, res) => {
  try {
    const { refferal_id } = req.params;
    const refferal_detail = await Refferal.findById(refferal_id);
    if (!refferal_detail) {
      return res.status(400).json({
        success: false,
        message: "refferal not found here",
        data: null,
      });
    }
    return res.status(200).json({
      success: false,
      message: "refferal found here ",
      data: refferal_detail,
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: error.message, data: null });
  }
};

const deleteRefferal = async (req, res) => {
  try {
    const { refferal_ids } = req.body;

    if (!Array.isArray(refferal_ids) || refferal_ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please provide an array of refferal IDs to delete.",
      });
    }

    const result = await Refferal.deleteMany({
      _id: { $in: refferal_ids },
    });

    return res.status(200).json({
      success: true,
      message: `${result.deletedCount} refferal(s) deleted successfully.`,
      data: null,
    });
  } catch (error) {
    console.error("Error deleting refferal:", error);
    return res.status(500).json({
      success: false,
      message: "An error occurred while deleting refferal.",
    });
  }
};
module.exports = {
  addRefferal,
  getRefferal,
  RefferalDetail,
  deleteRefferal,
};
