const mongoose = require("mongoose");
const Department = require("../../model/payroll/department");
const Holiday = require("../../model/payroll/holiday");
const Team = require("../../model/team");
const User = require("../../model/user");
const { paginationKeys } = require("../../utils/commonMethod");


// const offDay1 = {
//     type: "every",
//     days: ["Sunday", "Monday"]   // from 7 days
// }

// const offDay2 = {
//     type: "custom",
//     customDays: [
//         { week: "1st", day: "Saturday"},   // week can be- "1st", "2nd", "3rd", "4th", "Last"
//         { week: "3rd", day: "Saturday"},
//     ]
// }

//  const offDay3 = "default"   // for users only, remove past offDays data and use its department



const setOffDays = async (req, res) => {
    const { users = [], departments = [], offDays } = req.body
    if ((departments?.length === 0 && users.length === 0) || !offDays) {
        return res.status(401).json({ message: "Please provide departments or users and offDays info." })
    }

    try {
        let count = 0
        if (users.length > 0) {
            if (offDays === "default") {
                const result = await User.updateMany(
                    {
                        _id: users.map(id => new mongoose.Types.ObjectId(id))
                    },
                    {
                        $unset: {
                            offDays: ""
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
                            offDays: offDays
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
                        offDays: offDays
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


const getDepartmentsByOffDays = async (req, res) => {
    try {
        const { page = 1, limit = 20, search = '' } = req.query;

        const pipeline = [];

        // offDays.type must be exists
        pipeline.push({
            $match: {
                "offDays.type": {
                    $exists: true
                }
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



        // Populate departmentHead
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
            message: "Department list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
}

const getUsersByoffDays = async (req, res) => {
    try {
        const { page = 1, limit = 20, search = '' } = req.query;

        const pipeline = [];

        // Filter by offDays.type or department.offDays.type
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
                    { "offDays.type": { $exists: true } },
                    { "department.offDays.type": { $exists: true } },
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
                offDays: 1,
                department: 1,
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
            message: "User list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
}


module.exports = {
    setOffDays,
    getDepartmentsByOffDays,
    getUsersByoffDays
}
