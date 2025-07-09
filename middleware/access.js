const jwt = require("jsonwebtoken");
const { userRoles } = require("../utils/menuItems");
const UserPermission = require("../model/userPermission");

const verifyToken = (req, res, next) => {
  const authHeader = req.headers.token;
  if (authHeader) {
    const token = authHeader.split(" ")[1];
    jwt.verify(token, process.env.JWT_SEC, (err, user) => {
      if (err) return res.status(403).json("Token is not valid!");

      req.user = user;
      next();
    });
  } else {
    return res.status(403).json("You are not authorized!");
  }
};

const isSupAdmin = (req, res, next) => {
  verifyToken(req, res, () => {
    if (req.user.role === "sup_admin") {
      next();
    } else {
      return res.status(403).json("You are not allowed to do that.");
    }
  });
};

const isSupAndSubAdmin = (req, res, next) => {
  verifyToken(req, res, () => {
    if (req.user.role === "sup_admin" || req.user.role === "sub_admin") {
      next();
    } else {
      return res.status(403).json("You are not allowed to do that.");
    }
  });
};

const isAdminAndSrManager = (req, res, next) => {
  verifyToken(req, res, () => {
    if (
      req.user.role === "sup_admin" ||
      req.user.role === "sub_admin" ||
      req.user.role === "sr_manager"
    ) {
      next();
    } else {
      return res.status(403).json("You are not allowed to do that.");
    }
  });
};

const isSrManager = (req, res, next) => {
  verifyToken(req, res, () => {
    if (req.user.role === "sr_manager") {
      next();
    } else {
      return res.status(403).json("You are not allowed to do that.");
    }
  });
};
const permissionAccess = (module, task) => {
  return async (req, res, next) => {
    try {
      if (req.user.role === userRoles.sup_admin) {
        return next();
      }

      const userPermission = await UserPermission.findOne({
        userId: req.user._id,
      });

      if (!userPermission) {
        return res.status(403).json("Permissions not found for user.");
      }

      const { permissions } = userPermission;

      if (permissions[module]?.[task]?.value === true) {
        return next();
      }

      return res.status(403).json("You don't have permission.");
    } catch (err) {
      console.error("Permission middleware error:", err);
      return res.status(500).json("Internal server error");
    }
  };
};

module.exports = {
  verifyToken,
  isSupAdmin,
  isSupAndSubAdmin,
  isSrManager,
  isAdminAndSrManager,
  permissionAccess,
};
