const mongoose = require("mongoose");
const Department = require("../../model/payroll/department");
const Team = require("../../model/team");
const User = require("../../model/user");
const { paginationKeys } = require("../../utils/commonMethod");
const Holiday = require("../../model/payroll/holiday");


const addHoliday = async (req, res) => {
    try {
        const { name, startDate, endDate } = req.body;
        const holiday = new Holiday({
            name,
            startDate: new Date(startDate),
            endDate: new Date(endDate),
            createdBy: req.user?._id,
        });
        const result = await holiday.save();
        res.status(200).json({ message: "Holiday created successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
}


const updateHoliday = async (req, res) => {
    try {
        const result = await Holiday.findByIdAndUpdate(req.params.id, req.body, {
            new: true,
        }).lean();
        if (!result) {
            return res.status(404).json({ message: "Holiday not found" });
        }
        res.status(200).json({ message: "Holiday updated successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};



const getHolidayById = async (req, res) => {
    try {
        const result = await Holiday.findById(req.params.id).lean();
        if (!result) {
            return res.status(404).json({ message: "Holiday not found" });
        }
        res.status(200).json({ message: "Holiday fetched successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};


// user table
const getUsersWithHolidayCount = async (req, res) => {
    try {
        const { page = 1, limit = 20, search = '' } = req.query;

        const pipeline = [];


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

        // Search
        if (search) {
            const regex = { $regex: search, $options: "i" };
            pipeline.push({
                $match: {
                    $or: [
                        { name: regex },
                        { lastName: regex },
                        { email: regex },
                    ]
                }
            });
        }

        pipeline.push({ $sort: { updatedAt: -1 } });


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
            $addFields: {
                excludedHolidaysCombined: {
                    $setUnion: [
                        { $ifNull: ["$excludedHolidays", []] },
                        {
                            $setDifference: [
                                { $ifNull: ["$department.excludedHolidays", []] },
                                { $ifNull: ["$excludedHolidays", []] }
                            ]
                        }
                    ]
                },
                customHolidaysCombined: {
                    $setUnion: [
                        { $ifNull: ["$customHolidays", []] },
                        {
                            $filter: {
                                input: { $ifNull: ["$department.customHolidays", []] },
                                as: "deptHoliday",
                                cond: {
                                    $not: {
                                        $in: ["$$deptHoliday.holiday", {
                                            $map: {
                                                input: { $ifNull: ["$customHolidays", []] },
                                                as: "userHoliday",
                                                in: "$$userHoliday.holiday"
                                            }
                                        }]
                                    }
                                }
                            }
                        }
                    ]
                }
            }
        })

        pipeline.push({
            $project: {
                _id: 1,
                name: 1,
                lastName: 1,
                email: 1,
                role: 1,
                empCode: 1,
                excludedHolidaysCount: { $size: "$excludedHolidaysCombined" },
                customHolidaysCount: { $size: "$customHolidaysCombined" }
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
};

// department table
const getDepartmentsWithHolidayCount = async (req, res) => {
    try {
        const { page = 1, limit = 20, search = '' } = req.query;

        const pipeline = [];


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

        pipeline.push({ $sort: { updatedAt: -1 } });

        pipeline.push({
            $project: {
                _id: 1,
                name: 1,
                departmentHead: 1,
                excludedHolidaysCount: {
                    $size: { $ifNull: ["$excludedHolidays", []] }
                },
                customHolidaysCount: {
                    $size: { $ifNull: ["$customHolidays", []] }
                }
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
};



// user info
const getUserHolidayData = async (req, res) => {
    try {
        const objectId = new mongoose.Types.ObjectId(req.params.id);

        const [user] = await User.aggregate([
            { $match: { _id: objectId } },
            {
                $lookup: {
                    from: "departments",
                    localField: "department",
                    foreignField: "_id",
                    as: "department"
                }
            },
            { $unwind: { path: "$department", preserveNullAndEmptyArrays: true } },
            {
                $project: {
                    _id: 1,
                    name: 1,
                    lastName: 1,
                    email: 1,
                    empCode: 1,
                    role: 1,
                    excludedHolidays: 1,
                    customHolidays: 1,
                    departmentExcludedHolidays: "$department.excludedHolidays",
                    departmentCustomHolidays: "$department.customHolidays"
                }
            }
        ]);

        if (!user) {
            return res.status(401).json({ message: "User not found" })
        }

        // User Excluded Holidays
        const userExcludedIds = user.excludedHolidays ?? [];
        const userExcludedHolidays = await Holiday.find({ _id: { $in: userExcludedIds } });

        // Department Excluded Holidays (removing ones already in user's list)
        const deptExcludedIds = (user.departmentExcludedHolidays ?? []).filter(
            id => !userExcludedIds.map(String).includes(String(id))
        );
        const departmentExcludedHolidays = await Holiday.find({ _id: { $in: deptExcludedIds } });

        // User Custom Holidays
        const userCustomHolidayIds = user.customHolidays?.map(ch => ch.holiday.toString()) ?? [];

        const userCustomHolidayMap = {};
        const populatedUserCustom = await Holiday.find({ _id: { $in: userCustomHolidayIds } });
        populatedUserCustom.forEach(h => userCustomHolidayMap[h._id.toString()] = h);

        const userCustomHolidays = user.customHolidays?.map(ch => ({
            ...ch,
            holiday: userCustomHolidayMap[ch.holiday.toString()] || null
        })) ?? [];

        // Department Custom Holidays (removing ones already in user's list)
        const deptCustomHolidays = user.departmentCustomHolidays ?? [];
        const deptCustomFiltered = deptCustomHolidays.filter(
            dch => !userCustomHolidayIds.includes(dch.holiday.toString())
        );
        const deptCustomHolidayIds = deptCustomFiltered.map(ch => ch.holiday.toString());

        const deptCustomHolidayMap = {};
        const populatedDeptCustom = await Holiday.find({ _id: { $in: deptCustomHolidayIds } });
        populatedDeptCustom.forEach(h => deptCustomHolidayMap[h._id.toString()] = h);

        const departmentCustomHolidays = deptCustomFiltered.map(ch => ({
            ...ch,
            holiday: deptCustomHolidayMap[ch.holiday.toString()] || null
        }));

        // Final Output
        const results = {
            _id: user?._id,
            name: user?.name,
            lastName: user?.lastName,
            empCode: user?.empCode,
            role: user?.role,
            email: user?.email,
            user: {
                excludedHolidays: userExcludedHolidays,
                customHolidays: userCustomHolidays
            },
            department: {
                excludedHolidays: departmentExcludedHolidays,
                customHolidays: departmentCustomHolidays
            }
        };
        res.status(200).json({
            ...results,
            message: "User's holidays fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
}


// department info
const getDepartmentHolidayData = async (req, res) => {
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
        res.status(200).json({ message: "Department's holidays fetched successfully", data: result });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
}







const getHolidays = async (req, res) => {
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
        const results = await Holiday.aggregatePaginate(
            Holiday.aggregate(pipeline),
            {
                page: parseInt(page),
                limit: parseInt(limit),
                customLabels: paginationKeys()
            }
        );

        res.status(200).json({
            ...results,
            message: "Holiday list fetched successfully"
        });

    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
};


// customHolidays = [{     // even default
//     holiday,
//     changedStartDate,
//     changedEndDate
// }]

// excludedHolidays = [id, id , id ...]   // even "default"
//todo: default fns, indexing


// const holidayAssignment = async (req, res) => {
//     const { departments = [], users = [], customHolidays = [], excludedHolidays = [],  } = req.body;

//     if ((departments?.length === 0 && users.length === 0) || !customHolidays || !excludedHolidays) {
//         return res.status(400).json({ message: "Please provide departments or users and holiday info." });
//     }

//     try {
//         let count = 0;
//         const customHolidayIds = customHolidays.map(ch => ch.holiday.toString());

//         // Remove any excludedHoliday that is also in customHoliday list
//         const finalExcluded = excludedHolidays.filter(
//             id => !customHolidayIds.includes(id.toString())
//         );

//         if (users.length > 0) {
//             const usersToUpdate = await User.find({ _id: { $in: users } });

//             const bulkOps = usersToUpdate.map(user => {
//                 // Merge and deduplicate customHolidays
//                 const existingCustom = user.customHolidays || [];
//                 const mergedCustomMap = new Map();

//                 [...existingCustom, ...customHolidays].forEach(ch => {
//                     mergedCustomMap.set(ch.holiday.toString(), ch);
//                 });

//                 const updatedCustom = Array.from(mergedCustomMap.values());

//                 // Merge and deduplicate excludedHolidays
//                 const existingExcluded = (user.excludedHolidays || []).map(id => id.toString());
//                 const mergedExcludedSet = new Set([...existingExcluded, ...finalExcluded]);
//                 const filteredExcluded = Array.from(mergedExcludedSet).filter(
//                     id => !customHolidayIds.includes(id)
//                 );

//                 return {
//                     updateOne: {
//                         filter: { _id: user._id },
//                         update: {
//                             $set: {
//                                 customHolidays: updatedCustom,
//                                 excludedHolidays: filteredExcluded
//                             }
//                         }
//                     }
//                 };
//             });

//             if (bulkOps.length > 0) {
//                 const result = await User.bulkWrite(bulkOps);
//                 count = result.modifiedCount || result.nModified || result.n;
//             }

//         } else if (departments.length > 0) {
//             const departmentsToUpdate = await Department.find({ _id: { $in: departments } });

//             const bulkOps = departmentsToUpdate.map(dept => {
//                 // Merge and deduplicate customHolidays
//                 const existingCustom = dept.customHolidays || [];
//                 const mergedCustomMap = new Map();

//                 [...existingCustom, ...customHolidays].forEach(ch => {
//                     mergedCustomMap.set(ch.holiday.toString(), ch);
//                 });

//                 const updatedCustom = Array.from(mergedCustomMap.values());

//                 // Merge and deduplicate excludedHolidays
//                 const existingExcluded = (dept.excludedHolidays || []).map(id => id.toString());
//                 const mergedExcludedSet = new Set([...existingExcluded, ...finalExcluded]);
//                 const filteredExcluded = Array.from(mergedExcludedSet).filter(
//                     id => !customHolidayIds.includes(id)
//                 );

//                 return {
//                     updateOne: {
//                         filter: { _id: dept._id },
//                         update: {
//                             $set: {
//                                 customHolidays: updatedCustom,
//                                 excludedHolidays: filteredExcluded
//                             }
//                         }
//                     }
//                 };
//             });

//             if (bulkOps.length > 0) {
//                 const result = await Department.bulkWrite(bulkOps);
//                 count = result.modifiedCount || result.nModified || result.n;
//             }
//         }

//         res.status(200).json({ message: `Modified ${count} record(s)` });

//     } catch (err) {
//         console.error("Error in holidayAssignment:", err);
//         res.status(500).json({ message: "Error: " + err.message });
//     }
// };


const holidayAssignment = async (req, res) => {
    const {
        departments = [],
        users = [],
        customHolidays = [],
        excludedHolidays = [],
        removeCustomHolidays = [],
        removeExcludedHolidays = []
    } = req.body;

    if ((departments.length === 0 && users.length === 0)) {
        return res.status(400).json({
            message: "Please provide departments or users and holiday info."
        });
    }

    try {
        let count = 0;

        const customHolidayIds = customHolidays.map(ch => ch.holiday.toString());
        const removeCustomIdsSet = new Set(removeCustomHolidays.map(id => id.toString()));
        const removeExcludedIdsSet = new Set(removeExcludedHolidays.map(id => id.toString()));

        // Remove any excludedHoliday that is also being added to customHolidays
        const finalExcluded = excludedHolidays.filter(
            id => !customHolidayIds.includes(id.toString())
        );

        const processEntityList = (entities, Model) => {
            const bulkOps = entities.map(entity => {
                // --- CUSTOM HOLIDAYS ---
                const existingCustom = entity.customHolidays || [];
                const customMap = new Map();

                // Add new and existing (except those to be removed)
                // [...existingCustom, ...customHolidays].forEach(ch => {
                //   const key = ch.holiday.toString();
                //   if (!removeCustomIdsSet.has(key)) {
                //     customMap.set(key, ch);
                //   }
                // });
                [...existingCustom, ...customHolidays].forEach(ch => {
                    const key = ch.holiday.toString();
                    if (removeCustomIdsSet.has(key)) return;

                    // If already exists and is being updated, overwrite with latest
                    if (!customMap.has(key) || customHolidayIds.includes(key)) {
                        customMap.set(key, {
                            holiday: ch.holiday,
                            changedStartDate: new Date(ch.changedStartDate),
                            changedEndDate: new Date(ch.changedEndDate)
                        });
                    }
                });


                const updatedCustom = Array.from(customMap.values());

                // --- EXCLUDED HOLIDAYS ---
                const existingExcluded = (entity.excludedHolidays || []).map(id => id.toString());
                const mergedExcluded = new Set([...existingExcluded, ...finalExcluded]);

                // Remove overlaps with customHoliday additions
                for (const id of customHolidayIds) {
                    mergedExcluded.delete(id);
                }

                // Also remove any explicitly provided
                for (const id of removeExcludedIdsSet) {
                    mergedExcluded.delete(id);
                }

                const updatedExcluded = Array.from(mergedExcluded);

                return {
                    updateOne: {
                        filter: { _id: entity._id },
                        update: {
                            $set: {
                                customHolidays: updatedCustom,
                                excludedHolidays: updatedExcluded
                            }
                        }
                    }
                };
            });

            return bulkOps;
        };

        if (users.length > 0) {
            const usersToUpdate = await User.find({ _id: { $in: users } });
            const bulkOps = processEntityList(usersToUpdate, User);
            if (bulkOps.length > 0) {
                const result = await User.bulkWrite(bulkOps);
                count = result.modifiedCount || result.nModified || result.n;
            }
        } else if (departments.length > 0) {
            const departmentsToUpdate = await Department.find({ _id: { $in: departments } });
            const bulkOps = processEntityList(departmentsToUpdate, Department);
            if (bulkOps.length > 0) {
                const result = await Department.bulkWrite(bulkOps);
                count = result.modifiedCount || result.nModified || result.n;
            }
        }

        res.status(200).json({ message: `Modified ${count} record(s)` });

    } catch (err) {
        console.error("Error in holidayAssignment:", err);
        res.status(500).json({ message: "Error: " + err.message });
    }
}



const deleteHoliday = async (req, res) => {
    try {
        //  check if assigned
        const holidayId = new mongoose.Types.ObjectId(req.params.id);

        const query = {
            $or: [
                { "customHolidays.holiday": holidayId },
                { "excludedHolidays": holidayId }
            ]
        };

        const userPromise = User.findOne(query)
        const depPromise = Department.findOne(query)
        const [user, dep] = await Promise.all([userPromise, depPromise])
        if (user || dep) {
            return res.status(401).json({ message: "Please de-assign from users and depertments then try again." });
        }
        const result = await Holiday.findByIdAndDelete(req.params.id)
        if (!result) {
            return res.status(404).json({ message: "Holiday not found" });
        }
        res.status(200).json({ message: "Holiday deleted successfully" });
    } catch (err) {
        res.status(500).json({ message: "Error: " + err.message });
    }
}



module.exports = {
    addHoliday,
    updateHoliday,
    getHolidayById,
    getHolidays,
    holidayAssignment,
    deleteHoliday,
    getUsersWithHolidayCount,
    getDepartmentsWithHolidayCount,
    getUserHolidayData,
    getDepartmentHolidayData
}

