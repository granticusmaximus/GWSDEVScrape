const express = require('express');
const router = express.Router();
const articleController = require('../controllers/articleController');

// Get all articles grouped by category
router.get('/articles', articleController.getAllArticles);

// Get articles by category
router.get('/articles/:category', articleController.getArticlesByCategory);

// Trigger manual scrape
router.post('/scrape', articleController.triggerScrape);

// Send email (preferred route)
router.post('/email/send', articleController.sendTestEmail);

// Backward-compatible route
router.post('/email/send-test', articleController.sendTestEmail);

// Send daily email (manual trigger)
router.post('/email/send-daily', articleController.sendDailyEmail);

module.exports = router;
