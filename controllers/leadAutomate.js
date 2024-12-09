const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");
const mongoose = require("mongoose");
const crypto = require("crypto");
const Lead = require("../model/lead");
const { leadDistribution } = require("./project");
const { parsePhoneNumber } = require("awesome-phonenumber");
const config = require("../utils/config");

const app = express();
app.use(bodyParser.json());

// Configuration Constants
const VERIFY_TOKEN = "my_verify_token"; // Token to verify the webhook
const APP_ID = "497657243241828"; // Your App ID
const APP_SECRET = "6f6668bec23b20a09790e34f2d142f64"; // Your App Secret
let USER_ACCESS_TOKEN = "YOUR_USER_ACCESS_TOKEN_HERE"; // Replace with a valid user token
let PAGE_ACCESS_TOKENS = {}; // Map to store page access tokens for multiple pages

// MongoDB Connection
mongoose.connect("mongodb://localhost:27017/leads", {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});
mongoose.connection.once("open", () => {
  console.log("Connected to MongoDB successfully.");
});

// Refresh User Access Token
const refreshUserAccessToken = async () => {
  try {
    console.log("Refreshing User Access Token...");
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
    console.error("Failed to refresh User Access Token:", error.response?.data || error.message);
    return false;
  }
};

// Fetch and Store Page Access Tokens
const fetchPageAccessTokens = async () => {
  try {
    console.log("Fetching Page Access Tokens...");
    const response = await axios.get("https://graph.facebook.com/v17.0/me/accounts", {
      params: { access_token: USER_ACCESS_TOKEN },
    });

    response.data.data.forEach((page) => {
      PAGE_ACCESS_TOKENS[page.id] = page.access_token;
    });

    console.log("Page Access Tokens fetched successfully:", PAGE_ACCESS_TOKENS);
  } catch (error) {
    console.error("Error fetching Page Access Tokens:", error.response?.data || error.message);
  }
};

// Verify the Webhook
app.get("/webhook", (req, res) => {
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
});

// Fetch Lead Data by Lead ID
const fetchLeadById = async (leadId, pageId) => {
  try {
    const pageAccessToken = PAGE_ACCESS_TOKENS[pageId];
    if (!pageAccessToken) {
      throw new Error(`Page Access Token not found for Page ID: ${pageId}`);
    }

    const response = await axios.get(`https://graph.facebook.com/v17.0/${leadId}`, {
      params: { access_token: pageAccessToken, fields: "field_data" },
    });

    return response.data || null;
  } catch (error) {
    console.error("Error fetching lead by ID:", error.response?.data || error.message);
    return null;
  }
};

// Handle Webhook Events
app.post("/webhook", async (req, res) => {
  const body = req.body;
  const source = "Meta";

  console.log("Meta Webhook Body:", JSON.stringify(body, null, 2));

  try {
    if (body.object === "page") {
      for (const entry of body.entry) {
        const pageId = entry.id;

        if (entry.changes) {
          for (const change of entry.changes) {
            if (change.field === "leadgen") {
              const leadId = change.value.leadgen_id;
              const formId = change.value.form_id;

              console.log(`New lead generated on Page ID: ${pageId}, Lead ID: ${leadId}`);

              const leadData = await fetchLeadById(leadId, pageId);
              console.log("Lead Data:", leadData);

              if (leadData) {
                const clientName =
                  leadData.field_data.find((field) => field.name === "full_name")?.values[0] ||
                  "N/A";
                const clientEmail =
                  leadData.field_data.find((field) => field.name === "email")?.values[0] || "N/A";

                const mobile =
                  leadData.field_data.find((field) => field.name === "phone_number")?.values[0] ||
                  "N/A";

                const pn = parsePhoneNumber(mobile);

                const countryCode = pn.countryCode;
                const number = pn.number?.significant;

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

                console.log("New Lead Saved to MongoDB:", JSON.stringify(newLead, null, 2));
              }
            }
          }
        }
      }
    }

    res.status(200).send("EVENT_RECEIVED");
  } catch (err) {
    console.error("Error Handling Webhook Events:", err);
    res.status(500).send("Internal Server Error");
  }
});

// TikTok Lead Handling
const getTikTokData = async (req, res) => {
  const source = "TikTok";
  try {
    console.log("TikTok Webhook Body:", JSON.stringify(req.body, null, 2));

    const data = req.body;
    for (const entry of data.entry) {
      const leadId = entry.id;
      const formId = entry.page_id;

      const formattedLead = formatData(entry.changes);
      const clientName = formattedLead?.name || "N/A";
      const clientEmail = formattedLead?.email || "N/A";

      const mobile = formattedLead?.phone_number || "N/A";

      const pn = parsePhoneNumber(mobile);

      const countryCode = pn.countryCode;
      const number = pn.number?.significant;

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

      console.log("New Lead Saved to MongoDB (TikTok):", JSON.stringify(newLead, null, 2));
    }

    res.status(200).send("EVENT_RECEIVED");
  } catch (err) {
    console.error("Error Handling TikTok Data:", err);
    res.status(500).send("Internal Server Error");
  }
};

// Utility to Format Data
const formatData = (arr) => {
  let obj = {};
  arr.forEach((element) => {
    obj[element.field] = element.value;
  });
  return obj;
};

// Start the server
const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
  console.log(`Server is running on port ${PORT}`);

  // Refresh User Access Token and Fetch Page Access Tokens on startup
  await refreshUserAccessToken();
  await fetchPageAccessTokens();
});

module.exports = {
  getWebhook,
  postWebhook,
  getTikTokData,
};
