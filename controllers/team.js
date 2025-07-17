const { promises } = require("nodemailer/lib/xoauth2");
const Team = require("../model/team");

const roleInTeam = {
  sr_manager: "srManager",
  manager: "manager",
  assistant_manager: "assistantManager",
  team_lead: "teamLead",
  agent: "agents",
};

const updateUserInTeam = async (userId, previosRole, newRole) => {
  try {
    const teams = await Team.find({
      [roleInTeam[previosRole]]: userId,
    });
    await Promise.all(
      teams.map(async (tm) => {
        if (previosRole === "agent") {
          tm.agents = tm.agents?.filter(
            (agentId) => agentId.toString() !== userId.toString()
          );
        } else {
          // Otherwise, just remove from the assigned single-role field
          tm[roleInTeam[previosRole]] = null;
        }

        // Assign the new role
        if (newRole === "agent") {
          if (!tm.agents.includes(userId)) {
            tm.agents.push(userId);
          }
        } else {
          // Assign to new single-role field
          tm[roleInTeam[newRole]] = userId;
        }
        await tm.save();
        console.log(1, tm);
      })
    );
  } catch (err) {
    console.log("Update team user:", err);
  }
};

const getMyTeams = async (req, res) => {
  try {
    const teams = await Team.find({}).select("name");
    if (!teams) return res.status(404).json({ error: "Teams not found" });

    res.status(200).json({ data: teams });
  } catch (err) {
    console.log("get my teams:", err);
    res.status(500).json({ error: "Internal Server error" });
  }
};

module.exports = {
  updateUserInTeam,
  getMyTeams,
};
