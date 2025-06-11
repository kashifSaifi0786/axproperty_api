const twilio = require("twilio");

const accountSid = process.env.TWILIO_SID;
const authToken = process.env.TWILIO_TOKEN;
const client = twilio(accountSid, authToken);

function sendWMessage({ body = {}, to, contendSid }) {
  console.log(body);
  return client.messages.create({
    contentSid: contendSid,
    contentVariables: JSON.stringify(body),
    from: `whatsapp:+${process.env.TWILIO_NUMBER}`,
    to: `whatsapp:${to}`,
  });
}

module.exports = {
  sendWMessage,
};
