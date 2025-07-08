const UserPermission = require("../model/userPermission");

const createPermissionSet = async (req, res) => {
  const { userId } = req.body;
  try {
    if (!userId)
      return res.status(401).json({ message: "User id is required" });

    const userPrm = new UserPermission({
      userId: req.body.userId,
    });

    await userPrm.save();
    res
      .status(201)
      .json({ message: "Permission Set created successfully", data: userPrm });
  } catch (err) {
    console.log("Error CreatePermissionSet: ", err);
    res.status(500).json({ message: "Internal server error" });
  }
};

const getPermission = async (req, res) => {
  try {
    const data = await UserPermission.findOne({ userId: req.params.id });
    if (!data)
      return res.status(404).json({ message: "Permission Set not found" });

    res.status(201).json({ message: "Permission Set get successfully", data });
  } catch (err) {
    console.log("Error getPermission: ", err);
    res.status(500).json({ message: "Internal server error" });
  }
};

const updatePermissionSet = async (req, res) => {
  const { _id, permissions } = req.body;
  try {
    if (!_id) return res.status(401).json({ message: "User id is required" });

    const data = await UserPermission.findByIdAndUpdate(
      _id,
      {
        $set: {
          permissions,
        },
      },
      {
        new: true,
      }
    );

    res
      .status(200)
      .json({ message: "Permission Set updated successfully", data });
  } catch (err) {
    console.log("Error CreatePermissionSet: ", err);
    res.status(500).json({ message: "Internal server error" });
  }
};

module.exports = {
  createPermissionSet,
  updatePermissionSet,
  getPermission,
};
