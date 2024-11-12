const { getWebhook, postWebhook } = require("../controllers/leadAutomate");

const router = require("express").Router();

router.get("/webhook", getWebhook);

router.post("/webhook", postWebhook);

module.exports = router;
