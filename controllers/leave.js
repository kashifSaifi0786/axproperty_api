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

module.exports = {
  accrueLeaves,
};
