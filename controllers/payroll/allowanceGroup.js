const mongoose = require('mongoose');
const AllowanceGroup = require('../../model/payroll/allowanceGroup');
const ExtraAllowance = require('../../model/payroll/extraAllowance');
const { paginationKeys } = require('../../utils/commonMethod');

const createAllowanceGroup = async (req, res) => {
  try {
    const { name, description } = req.body;
    const createdBy = req.user._id;
    const newGroup = new AllowanceGroup({ name, description, createdBy });
    const result = await newGroup.save()
    return res.status(201).json({message: "Allowance group created successfully", data: result});
  } catch (err) {
    return res.status(500).json({ message: 'Failed to create allowance group', details: err.message });
  }
};


const updateAllowanceGroup = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    const updatedGroup = await AllowanceGroup.findByIdAndUpdate(
      id,
      { name, description },
      { new: true, runValidators: true }
    );

    if (!updatedGroup) {
      return res.status(404).json({ message: 'Allowance group not found' });
    }

    return res.status(200).json(updatedGroup);
  } catch (err) {
    return res.status(500).json({ message: 'Failed to update allowance group', details: err.message });
  }
};



const deleteAllowanceGroup = async (req, res) => {
  try {
    const { id } = req.params;
    // verify there is no linking
    const isAllowance = await ExtraAllowance.findOne({group: new mongoose.Types.ObjectId(id)})
    if(isAllowance){
      return res.status(401).json({ message: 'Cannot be deleted, de-link from Extra Allowance(s).' });
    }
    const deletedGroup = await AllowanceGroup.findByIdAndDelete(id);

    if (!deletedGroup) {
      return res.status(404).json({ message: 'Allowance group not found' });
    }

    return res.status(200).json({ message: 'Allowance group deleted successfully' });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete allowance group', details: err.message });
  }
};



const getAllowanceGroups = async (req, res) => {
    try {
        const { page = 1, limit = 20, search = '' } = req.query;

        const pipeline = [];

        pipeline.push({ $sort: { updatedAt: -1 } });

        // Search
        if (search) {
            const regex = { $regex: search, $options: "i" };
            pipeline.push({
                $match: {
                    $or: [
                        { name: regex },
                        { description: regex },
                    ]
                }
            });
        }

        // expense count
        pipeline.push({
            $lookup: {
                from: "extraallowances",
                localField: "_id",
                foreignField: "group",
                as: "expensesMatch"
            }
        });
        pipeline.push({
            $addFields: {
                expensesCount: { $size: "$expensesMatch" }
            }
        });

        pipeline.push({
            $project: {
                expensesMatch: 0
            }
        });

        // Paginate with aggregatePaginate
        const results = await AllowanceGroup.aggregatePaginate(
            AllowanceGroup.aggregate(pipeline),
            {
                page: parseInt(page),
                limit: parseInt(limit),
                customLabels: paginationKeys()
            }
        );

        res.status(200).json({
            ...results,
            message: "Allowance group list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};

module.exports = {
  createAllowanceGroup,
  updateAllowanceGroup,
  deleteAllowanceGroup,
  getAllowanceGroups
};
