const jwt = require("jsonwebtoken");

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

module.exports = {
  verifyToken,
  isSupAdmin,
  isSupAndSubAdmin,
  isSrManager,
  isAdminAndSrManager,
  // isAdminAndSrManager,
};
