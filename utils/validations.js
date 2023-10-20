const Joi = require("joi");

const meetingValdation = Joi.object({
  clientName: Joi.string().min(3).max(30).required().label("Client Name"),
  clientMobile: Joi.string().required().label("Client Mobile"),
  clientCountry: Joi.string().required().label("Client Country"),
  clientCity: Joi.string().required().label("Client City"),
  clientEmail: Joi.string().email({}).label("Client Email"),
  clientAddress: Joi.string().required().label("Client Address"),
  productPitch: Joi.string().required().label("Product Pitch"),
  scheduleDate: Joi.any().label("Schedule Date"),
  status: Joi.string().required(),
  self: Joi.bool().label("Self"),
  remarks: Joi.string().label("Remarks"),
  locationMeeting: Joi.string().required().label("Location Meeting"),
  createdBy: Joi.string().label("Created by"),
  agents: Joi.array().items(Joi.string()).required().label("Agents"),
});

module.exports = {
  meetingValdation,
};
