const User = require("../model/user");

const resetLeadClaimLimit = async () => {
  try {
    const result = await User.updateMany(
      {},
      {
        $set: {
          dailyClaim: 0,
        },
      }
    );

    console.log("Claim Limit resets:", result);
  } catch (err) {
    console.log("Reset Claim Limit:", err);
  }
};

module.exports = {
  resetLeadClaimLimit,
};
