const { default: mongoose } = require("mongoose");
const Project = require("../model/projects");
const { supSubAdminArr } = require("../utils/common");
const { paginationKeys, isLocalNumber, dayjs } = require("../utils/commonMethod");
const { projectValidation } = require("../utils/validations");
const User = require("../model/user");
const Lead = require("../model/lead");
const { userRoles, leadStatus } = require("../utils/menuItems");

const addProject = async (req, res) => {
  console.log("Request Body:", req.body);
  console.log("Request Body isRoadShow Type:", typeof req.body.isRoadShow);

  try {
    const { error } = projectValidation.validate(req.body);
    if (error) return res.status(400).json(error.details[0].message);

    let arr = [...req.body.members];
    // arr.push(req.body.srManager);
    let values = { ...req.body };
    // delete values.srManager;
    values.isRoadShow = Boolean(req.body.isRoadShow);
    console.log("values333", values.isRoadShow);

    values.members = arr;

    const project = new Project(values);

    const saved = await project.save();
    console.log("838383", saved);

    res.status(200).json("Project saved successfully");
  } catch (err) {
    console.log("add project", err);
    res.status(500).json("Internal Server Error");
  }
};

const getProjectListing = async (req, res) => {
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 10;
  const sortBy = req.query.sortBy || "updatedAt";
  const sortOrder = req.query.sortOrder || -1;
  const search = req.query.search || "";

  const pipeline = [];
  try {
    if (!supSubAdminArr.includes(req.user.role)) {
      if (req.user.role === userRoles.sr_manager) {
        pipeline.push({
          $match: {
            $or: [
              { srManager: new mongoose.Types.ObjectId(req.user._id) },
              { members: { $in: [new mongoose.Types.ObjectId(req.user._id)] } },
            ],
          },
        });
      } else {
        pipeline.push({
          $match: {
            members: { $in: [new mongoose.Types.ObjectId(req.user._id)] },
          },
        });
      }
    }

    //populating srmanager
    pipeline.push(
      {
        $lookup: {
          from: "users", // Name of the User collection
          localField: "srManager",
          foreignField: "_id",
          as: "srManager",
          pipeline: [
            { $project: { name: 1, role: 1, lastName: 1 } }, // Select only required fields
          ],
        },
      },
      {
        $unwind: {
          path: "$srManager",
          preserveNullAndEmptyArrays: true, // Keeps documents without a match
        },
      }
    );

    // pipeline.push(
    //   ...lookUpQuery({ from: "users", key: "members", as: "srManager" })
    // );

    if (search) {
      const regex = { $regex: search, $options: "i" };
      pipeline.push({
        $match: {
          $or: [{ projectName: regex }],
        },
      });
    }

    pipeline.push(selectQuery());

    pipeline.push({
      $sort: { [sortBy]: sortOrder },
    });

    const aggregate = Project.aggregate(pipeline);

    const paginatedData = await Project.aggregatePaginate(aggregate, {
      page,
      limit,
      customLabels: paginationKeys(),
    });

    res.status(200).json(paginatedData);
  } catch (err) {
    console.log("getProjectListing", err);
    res.status(500).json("Internal Server Error");
  }
};

//queries
const countElementsPipeline = ({ targetKey, newKey }) => {
  return {
    [newKey]: {
      $cond: {
        if: { $isArray: `$${targetKey}` },
        then: { $size: `$${targetKey}` },
        else: "NA",
      },
    },
  };
};

const lookUpQuery = ({ from = "users", key, role = "sr_manager", as = "" }) => {
  const pipeline = [];

  pipeline.push({
    $lookup: {
      from: from, // User collection
      let: { memberIds: `$${key}` },
      pipeline: [
        { $match: { $expr: { $in: ["$_id", "$$memberIds"] } } },
        { $match: { role } },
        { $project: { name: 1, role: 1, lastName: 1 } },
      ],
      as: "srManagerDetails",
    },
  });

  pipeline.push({
    $addFields: {
      [as]: {
        $ifNull: [{ $arrayElemAt: ["$srManagerDetails", 0] }, null],
      },
    },
  });

  return pipeline;
};

const selectQuery = (extraFields = {}) => {
  return {
    $project: {
      ...countElementsPipeline({
        targetKey: "leads",
        newKey: "totalLeads",
      }),
      ...countElementsPipeline({
        targetKey: "members",
        newKey: "totalMembers",
      }),
      createdAt: 1,
      updatedAt: 1,
      projectName: 1,
      status: 1,
      formId: 1,
      srManager: 1,
      source: 1,
      pageName: 1,
      isRoadShow: 1,
      ...extraFields,
    },
  };
};

const getProjectDetails = async (req, res) => {
  const srmanagerRole = "sr_manager";
  try {
    const pipeline = [];
    const id = req.params.id;

    pipeline.push({ $match: { _id: new mongoose.Types.ObjectId(id) } });

    // pipeline.push(
    //   ...lookUpQuery({ from: "users", key: "members", as: "srManager" })
    // );

    //populating srmanager
    pipeline.push(
      {
        $lookup: {
          from: "users", // Name of the User collection
          localField: "srManager",
          foreignField: "_id",
          as: "srManager",
          pipeline: [
            { $project: { name: 1, role: 1, lastName: 1 } }, // Select only required fields
          ],
        },
      },
      {
        $unwind: {
          path: "$srManager",
          preserveNullAndEmptyArrays: true, // Keeps documents without a match
        },
      }
    );

    //populating members
    pipeline.push({
      $lookup: {
        from: "users", // Name of the User collection
        localField: "members",
        foreignField: "_id",
        as: "members",
        pipeline: [
          { $project: { name: 1, role: 1, lastName: 1 } }, // Select only required fields
        ],
      },
    });

    pipeline.push(selectQuery({ members: 1 }));

    // Filter out 'sr_manager' role from existing members array
    // pipeline.push({
    //   $set: {
    //     members: {
    //       $filter: {
    //         input: "$members",
    //         as: "member",
    //         cond: { $ne: ["$$member.role", srmanagerRole] },
    //       },
    //     },
    //   },
    // });

    const result = await Project.aggregate(pipeline);
    if (!result) return res.status(404).json("Project not found");

    const project = result[0] || {};
    res.status(200).json({ data: project });
  } catch (err) {
    console.log("getProjectDetails", err);
    res.status(500).json("Internal Server Error");
  }
};

const leadDistribution = async (
  lead = {},
  additionalMessage,
  duplicateCheck = true
) => {
  const assigningRole = "sr_manager";
  // Logic to calculate lead distribution based on project status and sr manager
  try {
    // Retrieve the project by ID
    const project = await Project.findOne({ formId: lead.formId });

    if (!project) {
      //commented due to client wants to disable this functionality for some time
      // console.log("Adding Meta Lead Without Project");
      // lead.name = "Anonymous";
      lead.status = leadStatus.assign;
      const assigningUser = await User.findOne({
        email: "yazdan@axproperty.com",
      });
      lead.assign = assigningUser;
      lead.assignedAt = dayjs().toDate();
      lead.assignedUsers?.push({
        userId: assigningUser?._id,
        additional: additionalMessage,
      });
    } else {
      console.log("project", project);
      const members = project.members;
      if (!members || members.length === 0) {
        throw new Error("No members found in the project");
      }

      // Retrieve the last assigned member index, or initialize it
      if (
        !project.lastAssignedIndex ||
        project.lastAssignedIndex >= members.length
      ) {
        project.lastAssignedIndex = 0;
      }

      const existingLead = await Lead.findOne({
        $or: [
          { clientMobile: lead.clientMobile },
          { clientEmail: lead.clientEmail },
        ],
      });

      let assignedMember;
      let additional = additionalMessage;
      if (existingLead && duplicateCheck) {
        const hr = await User.findOne({ email: "hr@axproperty.com" });
        if (hr) {
          assignedMember = hr._id;
        } else {
          assignedMember = members[project.lastAssignedIndex];

          project.lastAssignedIndex =
            (project.lastAssignedIndex + 1) % members.length;
        }
        additional = additional + "(Duplicate)";
      } else {
        if (!isLocalNumber(lead.clientMobile) && !project.isRoadShow) {
          //International leads to sr manager
          const assigningUser = await User.findOne({ role: assigningRole });
          assignedMember = assigningUser;
        } else {
          // local leads to users
          assignedMember = members[project.lastAssignedIndex];

          project.lastAssignedIndex =
            (project.lastAssignedIndex + 1) % members.length;
        }
      }

      // Get the member to assign the lead to

      // Update the lead document to set the assigned member
      lead.assign = assignedMember;
      lead.assignedAt = dayjs().toDate();
      lead.projectId = project._id;
      lead.name = project.projectName;
      // lead.isSocial = true;
      lead.assignedUsers?.push({
        userId: assignedMember,
        additional: additional,
      });

      project.leads.push(lead._id);

      // Update the last assigned  to the next member in a cyclic manner
      // project.lastAssignedIndex =
      //   (project.lastAssignedIndex + 1) % members.length;
      await project.save();

      console.log(
        `Lead ${lead.leadgenId} assigned to member ${assignedMember}`
      );
    }
  } catch (error) {
    console.error("Error in assigning lead:", error);
  }
};

const deleteProjects = async (req, res) => {
  try {
    const ids = req.body.ids;

    if (!Array.isArray(ids) || ids.length === 0)
      return res.status(400).json("Invalid request body");

    const projects = await Project.deleteMany({ _id: { $in: ids } });

    if (projects.deletedCount === 0) {
      return res.status(404).json("No projects found to delete");
    }

    let message =
      projects.deletedCount === 1
        ? "Project deleted successfully"
        : "Projects deleted successfully";

    res.status(200).json({ message });
  } catch (err) {
    console.log("delete Projects", err);
    res.status(500).json("Internal Server Error");
  }
};

const editProject = async (req, res) => {
  try {
    const id = req.params.id;
    const { error } = projectValidation.validate(req.body);
    if (error) return res.status(400).json(error.details[0].message);

    let arr = [...req.body.members];
    // arr.push(req.body.srManager);
    let values = { ...req.body };
    // delete values.srManager;
    values.members = arr;
    values.isRoadShow = req.body.isRoadShow ?? false;
    console.log("values aaya kya", values);

    const project = await Project.findByIdAndUpdate(id, {
      $set: values,
    });

    res.status(200).json("Project updated successfully");
  } catch (err) {
    console.log("edit project", err);
    res.status(500).json("Internal Server Error");
  }
};

const getAllProjectMemberIdsForUser = async (userId) => {
  try {
    // Use aggregation to directly fetch unique member IDs
    const result = await Project.aggregate([
      { $match: { members: new mongoose.Types.ObjectId(userId) } }, // Match projects with the user as a member
      { $unwind: "$members" }, // Unwind the members array to process each member separately
      { $group: { _id: null, uniqueMembers: { $addToSet: "$members" } } }, // Group and collect unique members
      { $project: { _id: 0, uniqueMembers: 1 } }, // Project only the unique members
    ]);

    // Extract and return the unique members array
    return result.length ? result[0].uniqueMembers : [];
  } catch (error) {
    console.error("Error fetching project member IDs for user:", error);
    throw error;
  }
};

const getAllProjectMemberIdsForSrManager = async (userId) => {
  try {
    // Use aggregation to directly fetch unique member IDs
    const result = await Project.aggregate([
      { $match: { srManager: new mongoose.Types.ObjectId(userId) } }, // Match projects with the user as a member
      { $unwind: "$members" }, // Unwind the members array to process each member separately
      { $group: { _id: null, uniqueMembers: { $addToSet: "$members" } } }, // Group and collect unique members
      { $project: { _id: 0, uniqueMembers: 1 } }, // Project only the unique members
    ]);

    // Extract and return the unique members array
    return result.length ? result[0].uniqueMembers : [];
  } catch (error) {
    console.error("Error fetching project member IDs for user:", error);
    throw error;
  }
};

module.exports = {
  addProject,
  getProjectListing,
  getProjectDetails,
  leadDistribution,
  deleteProjects,
  editProject,
  getAllProjectMemberIdsForUser,
  getAllProjectMemberIdsForSrManager,
};
