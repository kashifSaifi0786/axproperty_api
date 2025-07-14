const mongoose = require("mongoose");
const Department = require("../../model/payroll/department");
const Team = require("../../model/team");
const User = require("../../model/user");
const Shift = require("../../model/payroll/shift");
const { paginationKeys } = require("../../utils/commonMethod");
const Holiday = require("../../model/payroll/holiday");


// const shift1 = {
//     type: "normal",
//     detail: "sertyu4567fghj6578cvghj", // objectID
// };

// const shift2 = {
//     type: "custom",
//     startTime: "09:30", // objectID
//     endTime: "18:30",
// };

// const shift3 = "default"  // only for users


const addShift = async (req, res) => {
    try {
        const { name, startTime, endTime } = req.body;
        const shift = new Shift({
            name,
            startTime,
            endTime,
            createdBy: req.user?._id,
        });
        const result = await shift.save();
        res.status(200).json({ message: "Shift created successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};


const updateShift = async (req, res) => {
    try {
        const result = await Shift.findByIdAndUpdate(req.params.id, req.body, {
            new: true,
        }).lean();
        if (!result) {
            return res.status(404).json({ message: "Shift not found" });
        }
        res.status(200).json({ message: "Shift updated successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};



const getShiftById = async (req, res) => {
    try {
        const result = await Shift.findById(req.params.id).lean();
        if (!result) {
            return res.status(404).json({ message: "Shift not found" });
        }
        res.status(200).json({ message: "Shift fetched successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};



const getUsersByShift = async (req, res) => {
    try {
        const { page = 1, limit = 20, search = '' } = req.query;
        const shiftId = new mongoose.Types.ObjectId(req.params.id);

        const shiftInfo = await Shift.findById(req.params.id).lean();

        const pipeline = [];

        // Filter by shift.detail or department.shift.detail
        pipeline.push({
            $lookup: {
                from: "departments",
                localField: "department",
                foreignField: "_id",
                as: "department"
            }
        }, {
            $unwind: {
                path: "$department",
                preserveNullAndEmptyArrays: true
            }
        });

        pipeline.push({
            $match: {
                $or: [
                    { "shift.detail": shiftId },
                    { "shift.detail": { $exists: false }, "department.shift.detail": shiftId }
                ]
            }
        });

        // Access control filter based on team hierarchy
        if (req.user.role !== "sup_admin" && req.user.role !== "sub_admin") {
            const team = await Team.findOne({
                $or: [
                    { srManager: req.user._id },
                    { manager: req.user._id },
                    { assistantManager: req.user._id },
                    { teamLead: req.user._id },
                    { agents: { $in: [req.user._id] } }
                ]
            });

            let teamMembers = new Set();

            if (team) {
                if (req.user.role === "sr_manager") {
                    if (team.manager) teamMembers.add(team.manager.toString());
                    if (team.assistantManager) teamMembers.add(team.assistantManager.toString());
                    if (team.teamLead) teamMembers.add(team.teamLead.toString());
                    (team.agents || []).forEach(id => teamMembers.add(id.toString()));
                } else if (req.user.role === "manager") {
                    if (team.assistantManager) teamMembers.add(team.assistantManager.toString());
                    if (team.teamLead) teamMembers.add(team.teamLead.toString());
                    (team.agents || []).forEach(id => teamMembers.add(id.toString()));
                } else if (req.user.role === "assistant_manager") {
                    if (team.teamLead) teamMembers.add(team.teamLead.toString());
                    (team.agents || []).forEach(id => teamMembers.add(id.toString()));
                } else if (req.user.role === "team_lead") {
                    (team.agents || []).forEach(id => teamMembers.add(id.toString()));
                }

                teamMembers.add(req.user._id.toString());
            } else {
                teamMembers.add(req.user._id.toString());
            }

            const teamMemberIds = Array.from(teamMembers).map(id => new mongoose.Types.ObjectId(id));
            pipeline.push({
                $match: {
                    "_id": { $in: teamMemberIds },
                }
            });
        }

        pipeline.push({ $sort: { updatedAt: -1 } });

        // Populate shift.detail
        pipeline.push({
            $lookup: {
                from: "shifts",
                localField: "shift.detail",
                foreignField: "_id",
                as: "shiftDetail"
            }
        }, {
            $unwind: {
                path: "$shiftDetail",
                preserveNullAndEmptyArrays: true
            }
        }, {
            $addFields: {
                "shift.detail": "$shiftDetail"
            }
        }, {
            $project: { shiftDetail: 0 }
        });

        // Populate department.departmentHead
        pipeline.push({
            $lookup: {
                from: "users",
                localField: "department.departmentHead",
                foreignField: "_id",
                as: "departmentHead",
                pipeline: [{ $project: { name: 1, lastName: 1, email: 1, role: 1, empCode: 1 } }]
            }
        }, {
            $unwind: {
                path: "$departmentHead",
                preserveNullAndEmptyArrays: true
            }
        });

        // Search
        if (search) {
            const regex = { $regex: search, $options: "i" };
            pipeline.push({
                $match: {
                    $or: [
                        { name: regex },
                        { lastName: regex },
                        { email: regex },
                        { "departmentHead.name": regex },
                        { "departmentHead.lastName": regex },
                        { "departmentHead.email": regex },
                        { "shift.detail.name": regex },
                    ]
                }
            });
        }

        pipeline.push({
            $project: {
                _id: 1,
                name: 1,
                lastName: 1,
                email: 1,
                role: 1,
                empCode: 1,
                department: 1,
                shift: {
                    $cond: {
                        if: { $eq: ["$shift.type", "custom"] },
                        then: {},
                        else: "$shift"
                    }
                }
            }
        })

        const results = await User.aggregatePaginate(
            User.aggregate(pipeline),
            {
                page: parseInt(page),
                limit: parseInt(limit),
                customLabels: paginationKeys()
            }
        );

        res.status(200).json({
            ...results,
            shift: shiftInfo,
            message: "User list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};


const getDepartmentsByShift = async (req, res) => {
    try {
        const { page = 1, limit = 20, search = '' } = req.query;
        const shiftId = new mongoose.Types.ObjectId(req.params.id);

        const shiftInfo = await Shift.findById(req.params.id).lean();

        const pipeline = [];

        // Filter by shift.detail
        pipeline.push({
            $match: {
                "shift.detail": shiftId
            }
        });

        // Access control filter based on team hierarchy
        if (req.user.role !== "sup_admin" && req.user.role !== "sub_admin") {
            const team = await Team.findOne({
                $or: [
                    { srManager: req.user._id },
                    { manager: req.user._id },
                    { assistantManager: req.user._id },
                    { teamLead: req.user._id },
                    { agents: { $in: [req.user._id] } }
                ]
            });

            let teamMembers = new Set();

            if (team) {
                if (req.user.role === "sr_manager") {
                    if (team.manager) teamMembers.add(team.manager.toString());
                    if (team.assistantManager) teamMembers.add(team.assistantManager.toString());
                    if (team.teamLead) teamMembers.add(team.teamLead.toString());
                    (team.agents || []).forEach(id => teamMembers.add(id.toString()));
                } else if (req.user.role === "manager") {
                    if (team.assistantManager) teamMembers.add(team.assistantManager.toString());
                    if (team.teamLead) teamMembers.add(team.teamLead.toString());
                    (team.agents || []).forEach(id => teamMembers.add(id.toString()));
                } else if (req.user.role === "assistant_manager") {
                    if (team.teamLead) teamMembers.add(team.teamLead.toString());
                    (team.agents || []).forEach(id => teamMembers.add(id.toString()));
                } else if (req.user.role === "team_lead") {
                    (team.agents || []).forEach(id => teamMembers.add(id.toString()));
                }

                teamMembers.add(req.user._id.toString());
            } else {
                teamMembers.add(req.user._id.toString());
            }

            const teamMemberIds = Array.from(teamMembers).map(id => new mongoose.Types.ObjectId(id));
            pipeline.push({
                $match: {
                    $or: [{ createdBy: { $in: teamMemberIds } },
                    { departmentHead: { $in: teamMemberIds } },
                    ]
                }
            });
        }

        pipeline.push({ $sort: { updatedAt: -1 } });

        // Populate shift.detail
        pipeline.push({
            $lookup: {
                from: "shifts",
                localField: "shift.detail",
                foreignField: "_id",
                as: "shiftDetail"
            }
        }, {
            $unwind: {
                path: "$shiftDetail",
                preserveNullAndEmptyArrays: true
            }
        }, {
            $addFields: {
                "shift.detail": "$shiftDetail"
            }
        }, {
            $project: { shiftDetail: 0 }
        });

        // Populate departmentHead
        pipeline.push({
            $lookup: {
                from: "users",
                localField: "departmentHead",
                foreignField: "_id",
                as: "departmentHead",
                pipeline: [
                    {$project: { name: 1, lastName: 1, email: 1, role: 1, empCode: 1 }}
                ]
            }
        }, {
            $unwind: {
                path: "$departmentHead",
                preserveNullAndEmptyArrays: true
            }
        });

        // Search
        if (search) {
            const regex = { $regex: search, $options: "i" };
            pipeline.push({
                $match: {
                    $or: [
                        { name: regex },
                    ]
                }
            });
        }


        // employee count
        pipeline.push({
            $lookup: {
                from: "users",
                localField: "_id",
                foreignField: "department",
                as: "assignedUsers"
            }
        });
        pipeline.push({
            $addFields: {
                employeeCount: { $size: "$assignedUsers" }
            }
        });
        pipeline.push({
            $project: {
                assignedUsers: 0,
                excludedHolidays: 0,
                customHolidays: 0
            }
        });

        const results = await Department.aggregatePaginate(
            Department.aggregate(pipeline),
            {
                page: parseInt(page),
                limit: parseInt(limit),
                customLabels: paginationKeys()
            }
        );

        res.status(200).json({
            ...results,
            shift: shiftInfo,
            message: "Department list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};





const getShifts = async (req, res) => {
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
                    ]
                }
            });
        }

        // Paginate with aggregatePaginate
        const results = await Shift.aggregatePaginate(
            Shift.aggregate(pipeline),
            {
                page: parseInt(page),
                limit: parseInt(limit),
                customLabels: paginationKeys()
            }
        );

        res.status(200).json({
            ...results,
            message: "Shift list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};


const shiftAssignment = async (req, res) => {
    const { departments = [], users = [], shift } = req.body;

    if ((departments?.length === 0 && users.length === 0) || !shift) {
        return res.status(401).json({ message: "Please provide departments or users and shift info." })
    }

    try {
        let count = 0
        if (users.length > 0) {
            if (shift === "default") {
                const result = await User.updateMany(
                    {
                        _id: users.map(id => new mongoose.Types.ObjectId(id))
                    },
                    {
                        $unset: {
                            shift: ""
                        }
                    }
                )
                count = result.modifiedCount
            } else {
                const result = await User.updateMany(
                    {
                        _id: users.map(id => new mongoose.Types.ObjectId(id))
                    },
                    {
                        $set: {
                            shift: shift
                        }
                    }
                )
                count = result.modifiedCount
            }
        } else if (departments.length > 0) {
            const result = await Department.updateMany(
                {
                    _id: departments.map(id => new mongoose.Types.ObjectId(id))
                },
                {
                    $set: {
                        shift: shift
                    }
                }
            )
            count = result.modifiedCount
        }
        res.status(200).json({ message: `Modified ${count} record(s)` })
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message })
    }
}


const deleteShift = async (req, res) => {
    try {
        //  check if assigned
        const userPromise = User.findOne({ "shift.detail": new mongoose.Types.ObjectId(req.params.id) })
        const depPromise = Department.findOne({ "shift.detail": new mongoose.Types.ObjectId(req.params.id) })
        const [user, dep] = await Promise.all([userPromise, depPromise])
        if (user || dep) {
            return res.status(401).json({ message: "Please de-assign from users and depertments then try again." });
        }
        const result = await Shift.findByIdAndDelete(req.params.id)
        if (!result) {
            return res.status(404).json({ message: "Shift not found" });
        }
        res.status(200).json({ message: "Shift deleted successfully" });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
}



module.exports = {
    addShift,
    updateShift,
    getShiftById,
    getShifts,
    shiftAssignment,
    deleteShift,
    getUsersByShift,
    getDepartmentsByShift
}

