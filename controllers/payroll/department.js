const mongoose = require("mongoose");
const Department = require("../../model/payroll/department");
const Holiday = require("../../model/payroll/holiday");
const Team = require("../../model/team");
const User = require("../../model/user");
const { paginationKeys } = require("../../utils/commonMethod");

// off days
// const offDays1 = {
//     type: "every",
//     days: ["Sunday", "Saturday"],
// };

// const offDays2 = {
//     type: "custom",
//     customDays: [
//         {
//             week: "1st", // "1st", "2nd", "3rd", "4th", "Last"
//             day: "Saturday",
//         },
//         {
//             week: "3rd", // "1st", "2nd", "3rd", "4th", "Last"
//             day: "Saturday", // Any from 7 Days
//         },
//     ],
// };

// const shift1 = {
//     type: "normal",
//     detail: "sertyu4567fghj6578cvghj", // objectID
// };

// const shift2 = {
//     type: "custom",
//     startTime: "09:30", // objectID
//     endTime: "18:30",
// };




const addDepartment = async (req, res) => {
    try {
        const { name, departmentHead, shift } = req.body;
        const dep = new Department({
            name,
            departmentHead,
            shift,
            createdBy: req.user?._id,
        });
        const result = await dep.save();
        res.status(200).json({ message: "Department created successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};



const updateDepartment = async (req, res) => {
    try {
        const result = await Department.findByIdAndUpdate(req.params.id, req.body, {
            new: true,
        }).lean();
        if (!result) {
            return res.status(404).json({ message: "Department not found" });
        }
        res.status(200).json({ message: "Department updated successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};



const getDepartmentById = async (req, res) => {
    try {
        const result = await Department.findById(req.params.id)
            .populate(
                "excludedHolidays customHolidays.holiday shift.detail"
            ).populate({ path: "departmentHead", select: "name lastName email role empCode" })
            .populate({ path: "createdBy", select: "name lastName email role empCode" })
            .lean();

        if (!result) {
            return res.status(404).json({ message: "Department not found" });
        }
        res.status(200).json({ message: "Department fetched successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};



const getDepartments = async (req, res) => {
    try {
        const { page = 1, limit = 20, search = '' } = req.query;

        const pipeline = [];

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
                teamMembers.add(req.user._id.toString()); // Ensure self is always included
            }

            const teamMemberIds = Array.from(teamMembers).map(id => new mongoose.Types.ObjectId(id));

            // Add lookup to find users whose department matches department _id
            pipeline.push({
                $lookup: {
                    from: "users",
                    localField: "_id",
                    foreignField: "department",
                    as: "assignedUsers"
                }
            });

            // Match departments that:
            // - were created by or headed by teamMembers
            // - OR are assigned to any user from teamMembers via user.department
            pipeline.push({
                $match: {
                    $or: [
                        { createdBy: { $in: teamMemberIds } },
                        { departmentHead: { $in: teamMemberIds } },
                        { "assignedUsers._id": { $in: teamMemberIds } }
                    ]
                }
            });

            // Optional: remove assignedUsers if you don’t need it in final result
            pipeline.push({
                $project: {
                    assignedUsers: 0
                }
            });
        }

        pipeline.push({ $sort: { updatedAt: -1 } });

        // Populate departmentHead → departmentHead
        pipeline.push({
            $lookup: {
                from: "users",
                localField: "departmentHead",
                foreignField: "_id",
                as: "departmentHead",
                pipeline: [
                    { $project: { name: 1, lastName: 1, email: 1, role: 1, empCode: 1 } }
                ]
            }
        }, {
            $unwind: {
                path: "$departmentHead",
                preserveNullAndEmptyArrays: true
            }
        });

        // Populate shift.detail → shift.detail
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

        // Search
        if (search) {
            const regex = { $regex: search, $options: "i" };
            pipeline.push({
                $match: {
                    $or: [
                        { name: regex },
                        { "departmentHead.name": regex },
                        { "departmentHead.lastName": regex },
                        { "departmentHead.email": regex },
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

        // Paginate with aggregatePaginate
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
            message: "Department list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};


const getUsersByDepartment = async (req, res) => {
    try {
        const { page = 1, limit = 20, search = '' } = req.query;
        const departmentId = new mongoose.Types.ObjectId(req.params.id);

        const departmentInfo = await Department.findById(req.params.id).lean();

        const pipeline = [];

        // Filter by department
        pipeline.push({
            $match: {
                department: departmentId
            }
        });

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
            department: departmentInfo,
            message: "User list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};



const departmentUsersAssignment = async (req, res) => {
    const { department, users = [] } = req.body;

    if (!department || !Array.isArray(users) || users.length === 0) {
        return res.status(401).json({ message: "Please provide department and users" })
    }
    try {
        const result = await User.updateMany(
            {
                _id: users.map(id => new mongoose.Types.ObjectId(id))
            },
            {
                $set: {
                    department: new mongoose.Types.ObjectId(department)
                }
            }
        )
        res.status(200).json({ message: `Department assigned to ${result.modifiedCount} user(s)` })
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message })
    }
}


const deleteDepartment = async (req, res) => {
    try {
        //  check if assigned
        const user = await User.findOne({ department: new mongoose.Types.ObjectId(req.params.id) })
        if (user) {
            return res.status(401).json({ message: "Please de-assign all users and try again." });
        }
        const result = await Department.findByIdAndDelete(req.params.id)
        if (!result) {
            return res.status(404).json({ message: "Department not found" });
        }
        res.status(200).json({ message: "Department deleted successfully" });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
}



module.exports = {
    addDepartment,
    updateDepartment,
    getDepartmentById,
    getDepartments,
    departmentUsersAssignment,
    deleteDepartment,
    getUsersByDepartment
}

