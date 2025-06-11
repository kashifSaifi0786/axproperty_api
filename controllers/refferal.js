const booking = require("../model/booking");
const Refferal = require("../model/hrms/refferal");

const addRefferal = async (req, res) => {
  try {
    const { booking_id, status } = req.params;
    const check_booking = await booking.findById(booking_id);
    if (!check_booking) {
      return res.status(400).json({
        success: false,
        message: "booking is not found",
        data: null,
      });
    }
    let Refferal_status = "";
    let Refferal_Amount;
    if (status === "clientLoyality") {
      Refferal_status = "clientLoyality";
      Refferal_Amount = check_booking.clientLoyalty || 0;
    } else if (status === "bookingRefferal") {
      Refferal_status = "bookingRefferal";
      Refferal_Amount = check_booking.brokerReferral || 0;
    } else {
      return res.status(400).json({
        success: false,
        message:
          "Invalid status provided. Must be 'clientLoyality' or 'bookingRefferal'.",
        data: null,
      });
    }
    const referal_data = {
      booking_id: req.body.booking_id,
      ClinetName: req.body.ClinetName,
      mobile: req.body.mobile,
      email: req.body.email,
      Passport_number: req.body.Passport_number,
      Eid: req.body.Eid,
      Nationality: req.body.Nationality,
      Address: req.body.Address,
      ProjectNumber: req.body.ProjectNumber,
      UnitName: req.body.UnitName,
      DeveloperName: req.body.DeveloperName,
      type: Refferal_status,
      RefferalAmount: Refferal_Amount,
      Status: req.body.Status,
      passport: req.body.passport,
      visa: req.body.visa,
      Eid_dcoument: req.body.Eid_dcoument,
    };
    const data = await Refferal.create(referal_data);
    return res.status(200).json({
      success: true,
      message: "refferal add successfully",
      data: data,
    });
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
    const {
      page = 1,
      limit = 10,
      search = "",
      sortBy = "createdAt",
      sortOrder = "desc",
    } = req.query;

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

    const totalItem = await Refferal.countDocuments(query);
    const totalPages = Math.ceil(totalItem / limit);
    const currentPage = Number(page);
    const hasNext = currentPage < totalPages;
    const hasPrev = currentPage > 1;

    const sortOptions = {};
    sortOptions[sortBy] = sortOrder === "asc" ? 1 : -1;

    const referrals = await Refferal.find(query)
      .skip((currentPage - 1) * limit)
      .limit(Number(limit))
      .sort(sortOptions);

    return res.status(200).json({
      success: true,
      message: "Referral list fetched successfully",
      data: referrals,
      pagination: {
        currentPage,
        hasNext,
        hasPrev,
        limit: Number(limit),
        next: hasNext ? currentPage + 1 : null,
        prev: hasPrev ? currentPage - 1 : null,
        pageCounter: currentPage,
        totalItem,
        totalPages,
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

const updateStatus = async (req, res) => {
  try {
    const { refferal_id } = req.query;
    const check_referal = await Refferal.findById(refferal_id);
    if (!check_referal) {
      return res.status(400).json({
        success: true,
        message: "refferal is not found ",
        data: null,
      });
    }
    if (check_referal.Status === "Paid") {
      return res.status(400).json({
        success: false,
        message: "refferal already paid ",
        data: null,
      });
    }
    const update_status = await Refferal.findByIdAndUpdate(
      {
        _id: refferal_id,
      },
      {
        $set: { Status: req.body.Status },
      },
      { new: true }
    );
    return res.status(201).json({
      success: true,
      message: "reffreal status update successfully",
      data: update_status,
    });
    await find;
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: error.message, data: null });
  }
};
module.exports = {
  addRefferal,
  getRefferal,
  RefferalDetail,
  deleteRefferal,
  updateStatus,
};
