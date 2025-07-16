const ExtraAllowance = require("../../model/payroll/extraAllowance");
const User = require("../../model/user");


const addExtraAllowance = async (req, res) => {
  try {
    const addAllowance = new ExtraAllowance({
      ...req.body,
      createdBy: req.user?._id
    });
    const result = await addAllowance.save()
    return res.status(200).json({
      success: true,
      message: "add Allowance successfully",
      data: result,
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message,
      data: null,
    });
  }
};


const allowanceDetail = async (req, res) => {
  try {
    const { id } = req.params;
    const allowance = await ExtraAllowance
      .findById(id)
      .populate({ path: "user", select: "name lastName role department" })
      .populate({ path: "group", select: "name" })
      .populate({ path: "createdBy", select: "name" });

    if (!allowance) {
      return res
        .status(404)
        .json({ success: false, message: "allowance not found ", data: null });
    }
    return res.status(201).json({
      success: true,
      message: "allowance detail found here",
      data: allowance,
    });
  } catch (error) {
    return res
      .status(500)
      .json({ success: false, message: error.message, data: null });
  }
};



const fetchAllowance = async (req, res) => {
  try {
    const { search, userId, departmentId, page = 1, limit = 10 } = req.query;

    const currentPage = Number(page);
    const perPage = Number(limit);
    let query = {};

    if (userId) {
      query.user = userId;
    }

    if (departmentId) {
      const usersInDept = await User.find({ department: departmentId }).select(
        "_id"
      );
      const userIds = usersInDept.map((user) => user._id);
      query.user = { $in: userIds };
    }

    let allowanceQuery = ExtraAllowance.find(query).populate([
      { path: "user", select: "name lastName role department" },
      { path: "group", select: "name" },
      { path: "createdBy", select: "name" },
    ]);

    let allData = await allowanceQuery.exec();

    if (search) {
      const searchRegex = new RegExp(search, "i");
      allData = allData.filter((a) => searchRegex.test(a.group?.name));
    }

    const totalItem = allData.length;
    const totalPages = Math.ceil(totalItem / perPage);
    const hasNext = currentPage < totalPages;
    const hasPrev = currentPage > 1;

    const paginatedData = allData.slice(
      (currentPage - 1) * perPage,
      currentPage * perPage
    );
    return res.status(200).json({
      success: true,
      message: "Allowance data here",
      data: paginatedData,
      pagination: {
        currentPage,
        hasNext,
        hasPrev,
        limit: perPage,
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



const updateExtraAllowance = async (req, res) => {
  try {
    const { id } = req.params;

    const updated = await ExtraAllowance.findByIdAndUpdate(
      id,
      { ...req.body },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ message: 'Allowance not found' });
    }
    return res.status(200).json({...updated, message: "Allowance updated successfully"});
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update allowance', details: err.message });
  }
};

const deleteAllowance = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await ExtraAllowance.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ message: 'Allowance not found' });
    }

    return res.status(200).json({ message: 'Allowance deleted successfully' });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete allowance', details: err.message });
  }
};


module.exports = { addExtraAllowance, allowanceDetail, fetchAllowance, updateExtraAllowance, deleteAllowance };
