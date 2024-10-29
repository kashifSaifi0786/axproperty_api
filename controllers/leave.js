const Team = require("../model/team");
const User = require("../model/user");
const { userActiveStatus, userStatus } = require("../utils/menuItems");
const { calculateLeaves } = require("./common");

const accrueLeaves = async () => {
  const users = await User.find({
    activeStatus: userActiveStatus.onboard,
    status: userStatus.approved,
  });

  //   const result = await Promise.all(
  const result = await Promise.all(
    users.map(async (user) => {
      const result = await calculateLeaves(user._id);
      //   console.log("chota result", result);
    })
  );
};

const deductLeaves = ({ user = {}, deductingLeaves = 0 }) => {
  const { totalLeaves = 0, usedLeaves = 0 } = user;
  const availableLeaves = totalLeaves - usedLeaves;

  if (availableLeaves >= deductingLeaves) {
    user.usedLeaves += deductingLeaves;
    deductingLeaves = 0;
  } else {
    deductingLeaves -= availableLeaves;
    user.usedLeaves += availableLeaves; // Use all available leaves from total
  }

  // Step 2: Deduct remaining leaves from usedAdvanceLeaves (connected to advanceLeaves)
  const { advanceLeaves = 0, usedAdvanceLeaves = 0 } = user;

  const availableAdvanceLeaves = advanceLeaves - usedAdvanceLeaves;

  if (deductingLeaves > 0 && availableAdvanceLeaves >= deductingLeaves) {
    user.usedAdvanceLeaves += deductingLeaves;
    deductingLeaves = 0;
  } else if (deductingLeaves > 0 && availableAdvanceLeaves < deductingLeaves) {
    return {
      error: `Not enough leave balance. Available: ${availableAdvanceLeaves}`,
    };
    // return res.status(400).json({ error: "Not enough leaves available" });
  }

  return { sucess: true };
};

module.exports = {
  accrueLeaves,
  deductLeaves,
};
