const dataUriparser = require("datauri/parser");
const path = require("path");

const dUri = (file) => {
  const parser = new dataUriparser();
  const extName = path.extname(file.originalname).toString();

  return parser.format(extName, file.buffer);
};

module.exports = dUri;
