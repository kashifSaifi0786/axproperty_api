const { default: mongoose } = require("mongoose");
const ExtraAllowance = require("../../model/payroll/extraAllowance");
const User = require("../../model/user");
const { paginationKeys } = require("../../utils/commonMethod");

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
    const { search, groupId,  page = 1, limit = 10 } = req.query;
    // let query = {};

    const pipeline = [
      { $sort: { updatedAt: -1 } }
    ];

    if(groupId){
      pipeline.push({
        $match: {
          group: new mongoose.Types.ObjectId(groupId)
        }
      })
    }


    pipeline.push(
      {
        $lookup: {
          from: "allowancegroups",
          localField: "group",
          foreignField: "_id",
          as: "group",
          pipeline: [
            { $project: { name: 1 } }
          ]
        }
      },
      {
        $unwind: {
          path: "$group",
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "user",
          foreignField: "_id",
          as: "user",
          pipeline: [
            { $project: { name: 1, lastName: 1, role: 1, department: 1 } }
          ]
        }
      },
      {
        $unwind: {
          path: "$user",
          preserveNullAndEmptyArrays: true
        }
      },
      {
        $lookup: {
          from: "departments",
          localField: "user.department",
          foreignField: "_id",
          as: "user.department",
          pipeline: [
            { $project: { name: 1 } }
          ]
        }
      },
      {
        $unwind: {
          path: "$user.department",
          preserveNullAndEmptyArrays: true
        }
      }
    )


    if (search) {
      const searchRegex = { $regex: search, $options: "i" };
      pipeline.push(
        {
          $match: {
            $or: [
              { "group.name": searchRegex },
              { "user.name": searchRegex },
              { "user.department.name": searchRegex },
            ]
          }
        }
      )
    }

    const results = await ExtraAllowance.aggregatePaginate(
      ExtraAllowance.aggregate(pipeline),
      {
        page: parseInt(page),
        limit: parseInt(limit),
        customLabels: paginationKeys()
      }
    );

    return res.status(200).json({
      success: true,
      message: "Allowance data here",
      ...results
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
    return res.status(200).json({ ...updated, message: "Allowance updated successfully" });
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
