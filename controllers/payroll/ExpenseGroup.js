const ExpenseGroup = require('../../model/payroll/expenseGroup');

const createExpenseGroup = async (req, res) => {
  try {
    const { name, description } = req.body;
    const createdBy = req.user._id;
    const newGroup = await ExpenseGroup.create({ name, description, createdBy });
    return res.status(201).json({message: "Group created successfully", data: {...newGroup}});
  } catch (err) {
    return res.status(500).json({ message: 'Failed to create expense group', details: err.message });
  }
};


const updateExpenseGroup = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, description } = req.body;

    const updatedGroup = await ExpenseGroup.findByIdAndUpdate(
      id,
      { name, description },
      { new: true, runValidators: true }
    );

    if (!updatedGroup) {
      return res.status(404).json({ error: 'Expense group not found' });
    }

    return res.status(200).json(updatedGroup);
  } catch (err) {
    return res.status(500).json({ error: 'Failed to update expense group', details: err.message });
  }
};



const deleteExpenseGroup = async (req, res) => {
  try {
    const { id } = req.params;

    // verify there is no linking
    const deletedGroup = await ExpenseGroup.findByIdAndDelete(id);

    if (!deletedGroup) {
      return res.status(404).json({ error: 'Expense group not found' });
    }

    return res.status(200).json({ message: 'Expense group deleted successfully' });
  } catch (err) {
    return res.status(500).json({ message: 'Failed to delete expense group', details: err.message });
  }
};



const getExpenseGroups = async (req, res) => {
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
        // pipeline.push({
        //     $lookup: {
        //         from: "users",
        //         localField: "_id",
        //         foreignField: "department",
        //         as: "assignedUsers"
        //     }
        // });
        // pipeline.push({
        //     $addFields: {
        //         employeeCount: { $size: "$assignedUsers" }
        //     }
        // });

        // Paginate with aggregatePaginate
        const results = await ExpenseGroup.aggregatePaginate(
            ExpenseGroup.aggregate(pipeline),
            {
                page: parseInt(page),
                limit: parseInt(limit),
                customLabels: paginationKeys()
            }
        );

        res.status(200).json({
            ...results,
            message: "Expense group list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};

module.exports = {
  createExpenseGroup,
  updateExpenseGroup,
  deleteExpenseGroup,
  getExpenseGroups,
};
