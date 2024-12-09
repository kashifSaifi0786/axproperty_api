const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");
const mongoose = require("mongoose");
const crypto = require("crypto");
const Lead = require("../model/lead");
const { leadDistribution } = require("./project");
const { parsePhoneNumber } = require("awesome-phonenumber");
const config = require("../utils/config");

// Constants
const VERIFY_TOKEN = "my_verify_token"; // Token to verify the webhook
const APP_ID = "497657243241828"; // Your App ID
const APP_SECRET = "6f6668bec23b20a09790e34f2d142f64"; // Your App Secret
let USER_ACCESS_TOKEN =
  "EAAHEnds0DWQBOZBSO61N0TVL0ZAZCznuOR0pA3ZB3T1KrnV6ZASNOZBMSExoBntuTot1skkF0cJoiOZA86wx6trFZBnH8irY74iVZCvN6MEUeAk8JMfDqqPoWurYzG53vMHuz4pyeoC8V4CefyACuwum6o91vPZCPm4FUbIY5zyRzrHeC1cc4VzLZAiZC0cs";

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
    console.log("New User Access Token retrieved successfully.");
    return true;
  } catch (error) {
    console.error(
      "Failed to refresh User Access Token:",
      error.response?.data || error.message
    );
    return false;
  }
};

// Fetch Page Access Token
const getPageAccessToken = async (pageId) => {
  try {
    const response = await axios.get(
      `https://graph.facebook.com/v17.0/${pageId}`,
      {
        params: {
          fields: "access_token",
          access_token: USER_ACCESS_TOKEN,
        },
      }
    );
    return response.data.access_token;
  } catch (error) {
    console.error(
      "Error fetching Page Access Token:",
      error.response?.data || error.message
    );
    return null;
  }
};

// Fetch Lead Data by ID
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

// Fetch Page Name
const getPageName = async (pageId) => {
  try {
    const response = await axios.get(
      `https://graph.facebook.com/v17.0/${pageId}`,
      {
        params: { access_token: USER_ACCESS_TOKEN, fields: "name" },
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

// Handle Webhook Verification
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

// Handle Webhook Events
const postWebhook = async (req, res) => {
  const body = req.body;
  const source = "Meta";

  console.log("Meta body received:", JSON.stringify(body, null, 2));

  try {
    if (body.object === "page") {
      for (const entry of body.entry) {
        const pageId = entry.id;
        const pageAccessToken = await getPageAccessToken(pageId);

        if (!pageAccessToken) {
          console.error(`Failed to retrieve Page Access Token for Page ID: ${pageId}`);
          continue;
        }

        const pageName = entry.name || (await getPageName(pageId));

        if (entry.changes) {
          for (const change of entry.changes) {
            if (change.field === "leadgen") {
              const leadId = change.value.leadgen_id;
              const formId = change.value.form_id;

              console.log(
                `New lead generated on Page: ${pageName}, Lead ID: ${leadId}`
              );

              const leadData = await fetchLeadById(leadId, pageAccessToken);
              if (leadData) {
                const clientName =
                  leadData.field_data.find(
                    (field) => field.name === "full_name"
                  )?.values[0] || "N/A";
                const clientEmail =
                  leadData.field_data.find((field) => field.name === "email")
                    ?.values[0] || "N/A";
                const mobile =
                  leadData.field_data.find(
                    (field) => field.name === "phone_number"
                  )?.values[0] || "N/A";

                const pn = parsePhoneNumber(mobile);
                const countryCode = pn.countryCode || "N/A";
                const number = pn.number?.significant || "N/A";

                const clientMobile = `${countryCode}-${number}`;
                const whatsapp = `${config.whatsappPrefix}${countryCode}${number}`;

                const data = {
                  formId,
                  leadgenId: leadId,
                  type: "lead",
                  clientName,
                  clientEmail,
                  clientMobile,
                  whatsapp,
                  source,
                  status: "assign",
                };

                const newLead = new Lead(data);
                await leadDistribution(newLead);
                await newLead.save();

                console.log("New lead saved to MongoDB:", newLead);
              }
            }
          }
        }
      }
    }

    res.status(200).send("EVENT_RECEIVED");
  } catch (err) {
    console.error("Error handling Meta Webhook:", err);
    res.status(500).send("Error processing webhook");
  }
};

// Function to Format Data (for TikTok)
const formatData = (arr) => {
  const obj = {};
  for (const element of arr) {
    obj[element.field] = element.value;
  }
  return obj;
};

// TikTok Automation
const getTikTokData = async (req, res) => {
  const source = "TikTok";
  try {
    console.log("TikTok body received:", JSON.stringify(req.body, null, 2));

    for (const entry of req.body.entry) {
      const leadId = entry.id;
      const formId = entry.page_id;

      const formattedLead = formatData(entry.changes);
      const clientName = formattedLead?.name || "N/A";
      const clientEmail = formattedLead?.email || "N/A";
      const mobile = formattedLead?.phone_number || "N/A";

      const pn = parsePhoneNumber(mobile);
      const countryCode = pn.countryCode || "N/A";
      const number = pn.number?.significant || "N/A";

      const clientMobile = `${countryCode}-${number}`;
      const whatsapp = `${config.whatsappPrefix}${countryCode}${number}`;

      const data = {
        formId,
        leadgenId: leadId,
        type: "lead",
        clientName,
        clientEmail,
        clientMobile,
        whatsapp,
        source,
        status: "assign",
      };

      const newLead = new Lead(data);
      await leadDistribution(newLead);
      await newLead.save();

      console.log("New TikTok lead saved to MongoDB:", newLead);
    }

    res.status(200).send("TikTok data processed");
  } catch (err) {
    console.error("Error processing TikTok data:", err);
    res.status(500).send("Error processing TikTok data");
  }
};

module.exports = {
  getWebhook,
  postWebhook,
  getTikTokData,
};
