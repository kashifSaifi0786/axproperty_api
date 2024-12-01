const {
  getWebhook,
  postWebhook,
  getTikTokData,
} = require("../controllers/leadAutomate");

const router = require("express").Router();

router.get("/webhook", getWebhook);

router.post("/webhook", postWebhook);

router.post("/webhook/tiktok", getTikTokData);

module.exports = router;
