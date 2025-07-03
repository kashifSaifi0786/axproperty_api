const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");
const mongoose = require("mongoose");
const Lead = require("../model/lead");
const { leadDistribution } = require("./project");
const { parsePhoneNumber } = require("awesome-phonenumber");
const config = require("../utils/config");
const { default: Expo } = require("expo-server-sdk");
const User = require("../model/user");
const { leadStatus } = require("../utils/menuItems");
const JSONbig = require("json-bigint")({ storeAsString: true });
const { dayjs } = require("../utils/commonMethod");
// Parse incoming request bodies as JSON

const VERIFY_TOKEN = "my_verify_token"; // Token to verify the webhook
const APP_ID = "497657243241828"; // Your App ID
const APP_SECRET = "6f6668bec23b20a09790e34f2d142f64"; // Your App Secret
const PIXEL_ID = "500781749465576"; // Replace with your Pixel ID

// Utility to hash data
const hashValue = (value) =>
  value ? crypto.createHash("sha256").update(value).digest("hex") : null;

// Refresh User Access Token
const refreshAccessToken = async () => {
  console.log("Refreshing User Access Token...");
  try {
    const response = await axios.get(
      `https://graph.facebook.com/v17.0/oauth/access_token`,
      {
        params: {
          grant_type: "client_credentials",
          client_id: APP_ID,
          client_secret: APP_SECRET,
        },
      }
    );

    USER_ACCESS_TOKEN = response.data.access_token;
    console.log("New App Access Token retrieved successfully.");
    return true;
  } catch (error) {
    console.error(
      "Failed to refresh User Access Token:",
      error.response?.data || error.message
    );
    return false;
  }
};

// MongoDB Schema for Lead Storage

// 1. Verify the Webhook when Meta sends a GET request
const getWebhook = (req, res) => {
  console.log("GET request received for webhook verification");
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode && token === VERIFY_TOKEN) {
    console.log("Webhook verification successful, challenge accepted.");
    res.status(200).send(challenge);
  } else {
    console.log("Webhook verification failed.");
    res.status(403).send("Verification failed");
  }
};

// 2. Listen for POST requests from Meta
// const postWebhook = async (req, res) => {
//   console.log("POST request received for webhook");
//   const source = "Meta";

//   // Log the entire body of the request
//   const body = req.body;
//   console.log("Full body received:", JSON.stringify(body, null, 2));

//   // Handle "page" object for leadgen data
//   if (body.object === "page") {
//     body.entry.forEach(async (entry) => {
//       console.log("Entry received:", JSON.stringify(entry, null, 2));

//       entry.changes.forEach(async (change) => {
//         console.log("Change detected:", JSON.stringify(change, null, 2));

//         if (change.field === "leadgen") {
//           const formId = change.value.form_id;
//           const leadgenId = change.value.leadgen_id;
//           console.log(`Form ID: ${formId}, Leadgen ID: ${leadgenId}`);

//           // Fetch lead data using the Meta API
//           try {
//             const leadData = await getLeadData(leadgenId);
//             console.log(
//               "Lead data fetched from Meta:",
//               JSON.stringify(leadData, null, 2)
//             );

//             const clientName =
//               leadData.field_data.find((field) => field.name === "full_name")
//                 ?.values[0] || "N/A";
//             const clientEmail =
//               leadData.field_data.find((field) => field.name === "email")
//                 ?.values[0] || "N/A";

//             // Fetch and parse the client's phone number
//             const mobile =
//               leadData.field_data.find((field) => field.name === "phone_number")
//                 ?.values[0] || "N/A";

//             const pn = parsePhoneNumber(mobile);

//             const countryCode = pn.countryCode;
//             const number = pn.number?.significant;

//             const clientMobile = `${countryCode}-${number}`;
//             const whatsapp = `${config.whatsappPrefix}${countryCode}${number}`;

//             // Save lead data to MongoDB
//             const data = {
//               formId: formId,
//               leadgenId: leadgenId,
//               type: "lead",
//               clientName,
//               clientEmail,
//               clientMobile,
//               whatsapp,
//               source,
//               status: "assign",
//             };

//             const newLead = new Lead(data);

//             await leadDistribution(newLead);

//             await newLead.save();

//             console.log(
//               "New lead added to MongoDB:",
//               JSON.stringify(newLead, null, 2)
//             );
//           } catch (error) {
//             console.error(
//               "Error fetching lead data:",
//               error.response ? error.response.data : error.message
//             );
//           }
//         }
//       });
//     });

//     res.status(200).send("EVENT_RECEIVED");

//     // Handle "permissions" object type
//   } else if (body.object === "permissions") {
//     body.entry.forEach((entry) => {
//       console.log(
//         "Permissions entry received:",
//         JSON.stringify(entry, null, 2)
//       );
//       // Handle permission-related changes, e.g., log changes in leads_retrieval permission
//       entry.changed_fields.forEach((field) => {
//         console.log(`Changed permission field: ${field}`);
//       });
//     });

//     res.status(200).send("PERMISSION_EVENT_RECEIVED");
//   } else {
//     console.log("Request received, but no recognized object was found.");
//     res.status(404).send("Nothing Found");
//   }
// };

// Fetch Page Name
const getPageName = async (pageId) => {
  try {
    const response = await axios.get(
      `https://graph.facebook.com/v17.0/${pageId}`,
      {
        params: { access_token: process.env.USER_ACCESS_TOKEN, fields: "name" },
      }
    );
    return response.data.name || "Unknown Page";
  } catch (error) {
    console.error(
      "Error fetching page name:",
      error.response?.data || error.message
    );
    return "Unknown Page";
  }
};

const fetchLeadById = async (leadId, pageAccessToken) => {
  try {
    const response = await axios.get(
      `https://graph.facebook.com/v17.0/${leadId}`,
      {
        params: { access_token: pageAccessToken, fields: "field_data" },
      }
    );

    return response.data || null;
  } catch (error) {
    console.error(
      "Error fetching lead by ID:",
      error.response?.data || error.message
    );
    return null;
  }
};

// parse facebook data
function formatFBData(fieldData) {
  return fieldData.reduce((acc, field) => {
    acc[field.name] = field.values?.[0] || "N/A";
    return acc;
  }, {});
}

// Handle Webhook Events
const postWebhook = async (req, res) => {
  const body = req.body;
  const source = "Meta";
  const notificationTitle = "Lead from Meta";

  console.log("meta body:", req.body);

  try {
    if (body.object === "page") {
      for (const entry of body.entry) {
        const pageId = entry.id;

        const pageName = entry.name || (await getPageName(pageId));

        if (entry.changes) {
          for (const change of entry.changes) {
            if (change.field === "leadgen") {
              const leadId = change.value.leadgen_id;
              const formId = change.value.form_id;
              const pageId = change.value?.page_id || "";
              // const leadgenId = change.value.leadgen_id;

              console.log(
                `New lead generated on Page: ${pageName}, Lead ID: ${leadId}`
              );

              const leadData = await fetchLeadById(
                leadId,
                process.env.USER_ACCESS_TOKEN
              );
              console.log("lead data", leadData);
              if (leadData) {
                // await processLead(
                //   leadData,
                //   pageName,
                //   change.value.form_name || "Unknown Form"
                // );

                const {
                  full_name: clientName,
                  email: clientEmail,
                  phone_number: mobile,
                  ...rest
                } = formatFBData(leadData.field_data);
                // const clientName =
                //   leadData.field_data.find(
                //     (field) => field.name === "full_name"
                //   )?.values[0] || "N/A";
                // const clientEmail =
                //   leadData.field_data.find((field) => field.name === "email")
                //     ?.values[0] || "N/A";

                // // Fetch and parse the client's phone number
                // const mobile =
                //   leadData.field_data.find(
                //     (field) => field.name === "phone_number"
                //   )?.values[0] || "N/A";

                // const comments = rest[`you're_interested_in?`];

                // delete rest[`you're_interested_in?`];

                const additionalQuestions = JSON.stringify(rest);

                const pn = parsePhoneNumber(mobile);

                const countryCode = pn.countryCode;
                const number = pn.number?.significant;

                const clientMobile = `${countryCode || ""}-${number ?? mobile}`;
                // const clientMobile = `${countryCode}-${number}`;
                const whatsapp = `${config.whatsappPrefix}${countryCode || ""}${
                  number ?? mobile
                }`;

                // Save lead data to MongoDB
                const data = {
                  pageId,
                  formId: formId,
                  leadgenId: leadId,
                  type: "lead",
                  clientName,
                  clientEmail,
                  clientMobile,
                  additionalQuestions,
                  whatsapp,
                  source,
                  status: leadStatus.assign,
                  isSocial: true,
                };

                const newLead = new Lead(data);

                await leadDistribution(
                  newLead,
                  "Automatic Lead assigned by Meta."
                );

                const message = `New Lead (${clientName}) assigned to you`;

                console.log("saving data", newLead);

                await newLead.save();

                const user = await User.findById(newLead.assign).select(
                  "name lastName email notifications deviceId mobile"
                );

                try {
                  const mobileNumber = user.mobile?.replace(/[+-]/g, "");
                  //whatsapp message
                  await sendWMessage({
                    to: mobileNumber,
                    contendSid: twTemp.assignLead,
                    body: {
                      1: `${user.name} ${user.lastName || ""}`,
                      2: "New Lead",
                      3: dayjs()
                        .tz(process.env.timezone)
                        .toDate()
                        .toLocaleString(),
                    },
                  });
                } catch (err) {
                  console.error("Error Meta whatsaapp:", err);
                }

                //Notification
                const expo = new Expo();
                if (user.deviceId && Expo.isExpoPushToken(user.deviceId)) {
                  expo.sendPushNotificationsAsync([
                    {
                      to: user.deviceId,
                      title: notificationTitle,
                      body: message,
                    },
                  ]);
                }
              }
            }
          }
        }
      }
    }

    res.status(200).send("EVENT_RECEIVED");
  } catch (err) {
    console.error("Error Lead Automation Meta:", err);
  }
};

// Function to Fetch Lead Data from Meta Using Lead ID
const getLeadData = async (leadgenId) => {
  console.log("Fetching lead data for Leadgen ID:", leadgenId);
  const accessToken = process.env["META_ACCESS_TOKEN"];

  const response = await axios.get(
    `https://graph.facebook.com/v20.0/${leadgenId}?access_token=${accessToken}`
  );
  return response.data;
};

const formatData = (arr) => {
  let obj = {};

  for (element of arr) {
    obj[element.field] = element.value;
  }

  return obj;
};
// Tik Tok Automation

const getTikTokData = async (req, res) => {
  const source = "TikTok";
  const notificationTitle = "Lead from TikTok";

  try {
    // BIg int parsing logic
    const body = JSONbig.parse(req.rawBody);
    const { entry: leads, event, content } = body;

    if (event === "tiktok.ping") {
      const parsedContent = JSON.parse(content || "{}");
      console.log("TikTok Ping Event:", parsedContent);

      return res.status(200).json({
        status: "ok",
        message: "Ping received",
        content: parsedContent,
      });
    }

    if (leads.length > 0) {
      for (const lead of leads) {
        const {
          changes: lead_data,
          page_id,
          page_name,
          campaign_id,
          campaign_name,
          ad_id,
          ad_name,
          id,
          advertiser_id,
          advertiser_name,
          lead_source,
          create_time,
        } = lead;

        const leadFields = lead_data.reduce((acc, { field, value }) => {
          acc[field] = value;
          return acc;
        }, {});

        const leadId = id || "N/A";
        const formId = page_id || "N/A";
        const formName = page_name || "N/A";
        const clientName = leadFields.name || "N/A";
        const clientEmail = leadFields.email || "N/A";
        const pn = parsePhoneNumber(leadFields.phone_number);
        const countryCode = pn?.countryCode || "91";
        const number = pn?.number?.significant || "0000000000";
        const clientMobile = `${countryCode}-${number}`;
        const whatsapp = `${config.whatsappPrefix}${countryCode}${number}`;

        const data = {
          formId,
          name: formName,
          leadgenId: leadId,
          type: "lead",
          clientName,
          clientEmail,
          clientMobile,
          whatsapp,
          source,
          isSocial: true,
          status: leadStatus.assign,
        };

        const newLead = new Lead(data);
        await leadDistribution(newLead, "Automatic Lead assigned by TikTok.");
        await newLead.save();

        const message = `New Lead (${clientName}) assigned to you`;

        const user = await User.findById(newLead.assign).select(
          "name lastName email notifications deviceId mobile"
        );

        try {
          const mobileNumber = user.mobile?.replace(/[+-]/g, "");
          //whatsapp message
          await sendWMessage({
            to: mobileNumber,
            contendSid: twTemp.assignLead,
            body: {
              1: `${user.name} ${user.lastName || ""}`,
              2: "New Lead",
              3: dayjs().tz(process.env.timezone).toDate().toLocaleString(),
            },
          });
        } catch (err) {
          console.error("Error Meta whatsaapp:", err);
        }

        const expo = new Expo();
        if (user && user?.deviceId && Expo.isExpoPushToken(user?.deviceId)) {
          expo.sendPushNotificationsAsync([
            {
              to: user.deviceId,
              title: notificationTitle,
              body: message,
            },
          ]);
        }
      }
    }

    return res
      .status(200)
      .json({ status: "success", message: "lead added successfully" });
  } catch (err) {
    console.error("Error in TikTok webhook handler:", err);
    return res.status(500).json({ status: "error", message: err.message });
  }
};

// ------------------ Meta Conversions API ------------------------
const crypto = require("crypto");
const lead = require("../model/lead");
const { sendWMessage } = require("../services/twilioClient");
const { twTemp } = require("../utils/twilioTemplates");

function hashSHA256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function getAllNumbers(str) {
  return str
    .match(/-?\d+(\.\d+)?/g)
    ?.map(Number)
    .join("");
}

const sendMetaConversion = async (leadData) => {
  const phoneNumber = getAllNumbers(leadData?.clientMobile);
  const leadStatus = {
    active_hot: "Qualified",
    meeting_scheduled: "Qualified",
    deal_booked: "Converted",
    wrong_details: "Not qualified",
    disqualified: "Not qualified",
    not_interested: "Not qualified",
    broker: "Not qualified",
  };

  const sources = ["meta", "facebook", "instagram", "whatsapp", "tiktok"];
  if (
    !leadStatus.hasOwnProperty(leadData?.status) ||
    !sources.includes(String(leadData?.source || "").toLowerCase()) ||
    leadData?.isMetaConversionsAPICalled
  ) {
    return;
  }
  const eventTime = Math.floor(new Date() / 1000);
  const splittedNameArr = leadData?.clientName
    ? String(leadData.clientName).split(" ")
    : [];
  let fn = undefined;
  let ln = undefined;
  if (splittedNameArr.length > 0) {
    fn = splittedNameArr[0].toLowerCase();
    if (splittedNameArr.length > 1) {
      ln = splittedNameArr[splittedNameArr.length - 1].toLowerCase();
    }
  }

  const payload = {
    data: [
      {
        event_name: "Lead",
        event_time: eventTime,
        event_id: `lead_${leadData._id}_${leadData?.leadgenId ?? eventTime}`,
        action_source: "system_generated",
        user_data: {
          fn: fn ? hashSHA256(fn) : undefined,
          ln: ln ? hashSHA256(ln) : undefined,
          em: leadData?.clientEmail
            ? hashSHA256(leadData.clientEmail.toLowerCase())
            : undefined,
          ph: phoneNumber ? hashSHA256(phoneNumber) : undefined,
          lead_id: leadData?.leadgenId ? leadData.leadgenId : undefined,
          // lead_id: "1429004645218132",  // for testing
          page_id: leadData?.pageId ? leadData.pageId : undefined,
          external_id: leadData._id,
        },
        custom_data: {
          event_source: "crm",
          lead_event_source: leadData?.source,
          form_id: leadData?.formId ? leadData.formId : undefined,
          lead_status: leadStatus?.[leadData.status],
        },
      },
    ],
    access_token:
      "EAAHKGrkJu3QBO4M3V4QtxZATAJkRa0Oz8ZCRhixtP7boaREd5cn3nY3yyBWnbbnaxFGeW0Ev1MRwjg797ZBvQZCZAGVriURle63XM9lB3ruBrz7tvorKiWCAjHndfJFXIc7moaOWfFZBg9vZAO8FoYJjWMhZCwHHAsjRJ4XxydIfWrbl6X1XPFuI7QPkaWlasFAkWAZDZD",
  };

  try {
    const response = await axios.post(
      `https://graph.facebook.com/v22.0/500781749465576/events`,
      payload
    );
    console.log("sendMetaConversion: ", JSON.stringify(response.data));
    await Lead.findByIdAndUpdate(
      leadData._id,
      { isMetaConversionsAPICalled: true },
      { new: true }
    );
  } catch (error) {
    console.error("Meta Conversion API Error:", error.response.data);
  }
};

module.exports = {
  getWebhook,
  postWebhook,
  getTikTokData,
  sendMetaConversion,
};
