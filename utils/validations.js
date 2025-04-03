const Joi = require("joi");

const meetingValdation = Joi.object({
  clientCountry: Joi.string().required().label("Client Country"),
  clientCity: Joi.string().required().label("Client City"),
  clientAddress: Joi.string().required().label("Client Address"),
  productPitch: Joi.string().required().label("Product Pitch"),
  scheduleDate: Joi.any().label("Schedule Date"),
  status: Joi.string().required(),
  self: Joi.bool().label("Self"),
  remarks: Joi.string().label("Remarks"),
  location: Joi.string().required().label("Location"),
  coordinates: Joi.any(),
  lead: Joi.string().required().label("Lead"),
  createdBy: Joi.string().label("Created by"),
  agents: Joi.array().items(Joi.string()).required().label("Agents"),
});

const projectValidation = Joi.object({
  projectName: Joi.string().required().label("Project"),
  srManager: Joi.string().required().label("Sr Manager"),
  members: Joi.array().items(Joi.string()).required().label("Members"),
  formId: Joi.string().required().label("Form Id"),
  pageName: Joi.string().allow("").label("Page Name"),
  source: Joi.string().required().label("Source"),
  isRoadShow: Joi.boolean().optional().label("Is Road Show"),
});

module.exports = {
  meetingValdation,
  projectValidation,
};
