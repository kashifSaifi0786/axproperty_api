const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");
const mongoose = require("mongoose");
const Lead = require("../model/lead");
const { leadDistribution } = require("./project");
const { parsePhoneNumber } = require("awesome-phonenumber");
const config = require("../utils/config");

const VERIFY_TOKEN = "my_verify_token"; // Token to verify the webhook
const USER_ACCESS_TOKEN = "EAAHEnds0DWQBOZBSO61N0TVL0ZAZCznuOR0pA3ZB3T1KrnV6ZASNOZBMSExoBntuTot1skkF0cJoiOZA86wx6trFZBnH8irY74iVZCvN6MEUeAk8JMfDqqPoWurYzG53vMHuz4pyeoC8V4CefyACuwum6o91vPZCPm4FUbIY5zyRzrHeC1cc4VzLZAiZC0cs";

// Function to fetch Page Name
const getPageName = async (pageId) => {
  try {
    const response = await axios.get(
      `https://graph.facebook.com/v17.0/${pageId}`,
      {
        params: {
          fields: "name",
          access_token: USER_ACCESS_TOKEN,
        },
      }
    );
    return response.data.name || "Unknown Page";
  } catch (error) {
    console.error("Error fetching page name:", error.response?.data || error.message);
    return "Unknown Page";
  }
};

// Function to fetch Form Name
const getFormName = async (formId) => {
  try {
    const response = await axios.get(
      `https://graph.facebook.com/v17.0/${formId}`,
      {
        params: {
          fields: "name",
          access_token: USER_ACCESS_TOKEN,
        },
      }
    );
    return response.data.name || "Unknown Form";
  } catch (error) {
    console.error("Error fetching form name:", error.response?.data || error.message);
    return "Unknown Form";
  }
};

// Webhook verification handler
const getWebhook = (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode && token === VERIFY_TOKEN) {
    console.log("Webhook verified successfully.");
    res.status(200).send(challenge);
  } else {
    console.error("Webhook verification failed.");
    res.status(403).send("Verification failed.");
  }
};

// Webhook event handler for real-time leads
const postWebhook = async (req, res) => {
  const body = req.body;
  const source = "Meta";

  console.log("Meta body received:", JSON.stringify(body, null, 2));

  try {
    if (body.object === "page") {
      for (const entry of body.entry) {
        for (const change of entry.changes) {
          if (change.field === "leadgen") {
            const pageId = change.value.page_id; // Correctly fetch page_id from change.value
            const pageName = await getPageName(pageId);
            const leadId = change.value.leadgen_id;
            const formId = change.value.form_id;
            const formName = await getFormName(formId);

            console.log(`New lead generated on Page: ${pageName}, Form: ${formName}, Lead ID: ${leadId}`);

            // Fetch lead data directly from the leadgen ID
            try {
              const response = await axios.get(
                `https://graph.facebook.com/v17.0/${leadId}`,
                {
                  params: {
                    fields: "field_data",
                    access_token: USER_ACCESS_TOKEN,
                  },
                }
              );

              const leadData = response.data;

              const clientName =
                leadData.field_data.find((field) => field.name === "full_name")?.values[0] || "N/A";
              const clientEmail =
                leadData.field_data.find((field) => field.name === "email")?.values[0] || "N/A";
              const mobile =
                leadData.field_data.find((field) => field.name === "phone_number")?.values[0] || "N/A";

              const pn = parsePhoneNumber(mobile);
              const countryCode = pn?.countryCode || "N/A";
              const number = pn?.number?.significant || "N/A";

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
            } catch (error) {
              console.error("Error fetching lead data:", error.response?.data || error.message);
            }
          }
        }
      }
    }

    res.status(200).send("EVENT_RECEIVED");
  } catch (error) {
    console.error("Error processing webhook event:", error.message);
    res.status(500).send("Internal Server Error");
  }
};


// TikTok Lead Handler
const getTikTokData = async (req, res) => {
  const source = "TikTok";
  try {
    console.log("TikTok body received:", JSON.stringify(req.body, null, 2));
    const data = req.body;

    for (const entry of data.entry) {
      const leadId = entry.id;
      const formId = entry.page_id;

      const formattedLead = entry.changes.reduce((acc, change) => {
        acc[change.field] = change.value;
        return acc;
      }, {});

      const clientName = formattedLead.name || "N/A";
      const clientEmail = formattedLead.email || "N/A";
      const mobile = formattedLead.phone_number || "N/A";

      const pn = parsePhoneNumber(mobile);
      const countryCode = pn?.countryCode || "N/A";
      const number = pn?.number?.significant || "N/A";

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

      console.log("New lead saved to MongoDB from TikTok:", newLead);
    }

    res.status(200).send("TikTok Leads Processed");
  } catch (error) {
    console.error("Error processing TikTok leads:", error.message);
    res.status(500).send("Internal Server Error");
  }
};

module.exports = {
  getWebhook,
  postWebhook,
  getTikTokData,
};
