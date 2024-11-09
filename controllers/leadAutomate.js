const express = require("express");
const bodyParser = require("body-parser");
const axios = require("axios");
const mongoose = require("mongoose");
const Lead = require("../model/lead");
const { leadDistribution } = require("./project");
const { parsePhoneNumber } = require("awesome-phonenumber");
const config = require("../utils/config");

// Parse incoming request bodies as JSON

const VERIFY_TOKEN = "my_verify_token"; // Token to verify the webhook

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
const postWebhook = async (req, res) => {
  console.log("POST request received for webhook");
  const source = "Meta";

  // Log the entire body of the request
  const body = req.body;
  console.log("Full body received:", JSON.stringify(body, null, 2));

  // Handle "page" object for leadgen data
  if (body.object === "page") {
    body.entry.forEach(async (entry) => {
      console.log("Entry received:", JSON.stringify(entry, null, 2));

      entry.changes.forEach(async (change) => {
        console.log("Change detected:", JSON.stringify(change, null, 2));

        if (change.field === "leadgen") {
          const formId = change.value.form_id;
          const leadgenId = change.value.leadgen_id;
          console.log(`Form ID: ${formId}, Leadgen ID: ${leadgenId}`);

          // Fetch lead data using the Meta API
          try {
            const leadData = await getLeadData(leadgenId);
            console.log(
              "Lead data fetched from Meta:",
              JSON.stringify(leadData, null, 2)
            );

            const clientName =
              leadData.field_data.find((field) => field.name === "full_name")
                ?.values[0] || "N/A";
            const clientEmail =
              leadData.field_data.find((field) => field.name === "email")
                ?.values[0] || "N/A";

            // Fetch and parse the client's phone number
            const mobile =
              leadData.field_data.find((field) => field.name === "phone_number")
                ?.values[0] || "N/A";

            const pn = parsePhoneNumber(mobile);

            const countryCode = pn.countryCode;
            const number = pn.number?.significant;

            const clientMobile = `${countryCode}-${number}`;
            const whatsapp = `${config.whatsappPrefix}${countryCode}${number}`;

            // Save lead data to MongoDB
            const data = {
              formId: formId,
              leadgenId: leadgenId,
              type: "lead",
              clientName,
              clientEmail,
              clientMobile,
              whatsapp,
              source,
            };

            const newLead = new Lead(data);

            await leadDistribution(newLead);

            await newLead.save();

            console.log(
              "New lead added to MongoDB:",
              JSON.stringify(newLead, null, 2)
            );
          } catch (error) {
            console.error(
              "Error fetching lead data:",
              error.response ? error.response.data : error.message
            );
          }
        }
      });
    });

    res.status(200).send("EVENT_RECEIVED");

    // Handle "permissions" object type
  } else if (body.object === "permissions") {
    body.entry.forEach((entry) => {
      console.log(
        "Permissions entry received:",
        JSON.stringify(entry, null, 2)
      );
      // Handle permission-related changes, e.g., log changes in leads_retrieval permission
      entry.changed_fields.forEach((field) => {
        console.log(`Changed permission field: ${field}`);
      });
    });

    res.status(200).send("PERMISSION_EVENT_RECEIVED");
  } else {
    console.log("Request received, but no recognized object was found.");
    res.status(404).send("Nothing Found");
  }
};

// Function to Fetch Lead Data from Meta Using Lead ID
const getLeadData = async (leadgenId) => {
  console.log("Fetching lead data for Leadgen ID:", leadgenId);
  const accessToken =
    "EAAHEnds0DWQBOZBwfP9h2hcOkD9KaIZCZCwtOKZByp5zoUlY3Mm2oJnALMLGAnZBVq7VR2jVraG94TMvM75rWQiZBjiHyfoHjLOglP9I43r816Nf1qB1M59UfUvAoOw0yzZAgQxPholfZBcvL3NwIi17b8Wb20EmyBkDKyoVr353urZCFcaMrhmeD1y1zffEzUcKk";
  const response = await axios.get(
    `https://graph.facebook.com/v20.0/${leadgenId}?access_token=${accessToken}`
  );
  return response.data;
};

module.exports = {
  getWebhook,
  postWebhook,
};
