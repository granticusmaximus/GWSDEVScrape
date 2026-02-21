const scrapingService = require('../services/scrapingService');
const emailService = require('../services/emailService');
const Article = require('../models/Article');

const getRequiredEnv = (name) => {
	const value = process.env[name];
	if (!value || !value.trim()) {
		throw new Error(`Missing required environment variable: ${name}`);
	}
	return value;
};

const getAllArticles = async (req, res) => {
	try {
		const csharpArticles =
			await scrapingService.getArticlesByCategory('csharp');
		const jsArticles =
			await scrapingService.getArticlesByCategory('javascript');

		res.json({
			csharp: csharpArticles,
			javascript: jsArticles,
		});
	} catch (err) {
		console.error('Error fetching articles:', err);
		res.status(500).json({ error: 'Failed to fetch articles' });
	}
};

const getArticlesByCategory = async (req, res) => {
	try {
		const { category } = req.params;
		const articles = await scrapingService.getArticlesByCategory(category);

		res.json(articles);
	} catch (err) {
		console.error('Error fetching articles:', err);
		res.status(500).json({ error: 'Failed to fetch articles' });
	}
};

const triggerScrape = async (req, res) => {
	try {
		console.log('Manual scrape triggered');
		const result = await scrapingService.scrapeDevTO();

		res.json({
			success: true,
			articlesFound: result.newArticlesCount,
			message: `Found ${result.newArticlesCount} new articles`,
		});
	} catch (err) {
		console.error('Error during scraping:', err);
		res.status(500).json({ error: 'Failed to scrape articles' });
	}
};

const sendTestEmail = async (req, res) => {
	try {
		console.log('Sending email...');

		// Use articles from request body if provided, otherwise get from database
		let articles = req.body.articles;

		if (!articles || articles.length === 0) {
			// Fallback: get recent articles from database
			articles = await Article.find({}).sort({ publishedAt: -1 }).limit(5);
		}

		if (articles.length === 0) {
			return res
				.status(400)
				.json({ error: 'No articles found. Please scrape first.' });
		}

		const recipientEmail = getRequiredEnv('RECIPIENT_EMAIL');
		await emailService.sendEmail(
			recipientEmail,
			articles,
			'GWS Dev.TO Article Scrape',
		);

		res.json({
			success: true,
			message: 'Email sent successfully',
		});
	} catch (err) {
		console.error('Error sending email:', err);
		res.status(500).json({ error: 'Failed to send email' });
	}
};

const sendDailyEmail = async (req, res) => {
	try {
		console.log('Manual daily email trigger');
		const success = await emailService.sendDailyEmail();

		res.json({
			success: success,
			message: success ? 'Email sent successfully' : 'No new articles to send',
		});
	} catch (err) {
		console.error('Error sending daily email:', err);
		res.status(500).json({ error: 'Failed to send email' });
	}
};

module.exports = {
	getAllArticles,
	getArticlesByCategory,
	triggerScrape,
	sendTestEmail,
	sendDailyEmail,
};
