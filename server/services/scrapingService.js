const axios = require('axios');
const Article = require('../models/Article');
const { getLastScrapeTime, setLastScrapeTime } = require('../models/metadata');

// Dev.TO API endpoints matching n8n workflow
const API_ENDPOINTS = [
	{ tag: 'csharp', category: 'csharp', perPage: 100 },
	{ tag: 'blazor', category: 'csharp', perPage: 100 },
	{ tag: 'javascript', category: 'javascript', perPage: 100 },
];

const scrapeDevTO = async () => {
	try {
		console.log('Starting Dev.TO scrape from specific tags...');
		const articles = [];
		const lastScrapeTime = getLastScrapeTime();
		console.log(
			`Only fetching articles newer than: ${lastScrapeTime.toISOString()}`,
		);

		// Fetch from each specific endpoint with 100 per page
		for (const endpoint of API_ENDPOINTS) {
			try {
				console.log(`Scraping tag: ${endpoint.tag}`);
				const response = await axios.get(
					`https://dev.to/api/articles?tag=${endpoint.tag}&per_page=${endpoint.perPage}`,
					{
						headers: {
							'User-Agent':
								'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
						},
					},
				);

				if (response.data && Array.isArray(response.data)) {
					console.log(
						`Received ${response.data.length} articles for tag: ${endpoint.tag}`,
					);
					// Add category info to each article
					const articlesWithCategory = response.data.map((article) => ({
						...article,
						_category: endpoint.category,
					}));
					articles.push(...articlesWithCategory);
				}
			} catch (err) {
				console.error(`Error scraping tag ${endpoint.tag}:`, err.message);
			}

			// Rate limiting between requests
			await new Promise((resolve) => setTimeout(resolve, 500));
		}

		console.log(`Total articles fetched: ${articles.length}`);

		// Filter and format articles (matching n8n logic)
		const uniqueArticles = new Map();
		const categorizedArticles = [];
		let totalArticlesProcessed = 0;
		let newArticlesFound = 0;
		let olderThanLastScrape = 0;

		console.log(
			`Filtering articles - lastScrapeTime: ${lastScrapeTime.toISOString()}`,
		);
		for (const article of articles) {
			if (!uniqueArticles.has(article.url)) {
				totalArticlesProcessed++;
				const publishedDate = new Date(
					article.published_at || article.published_timestamp,
				);

				// Only include articles newer than last scrape (matching n8n's 7-day filter)
				if (publishedDate > lastScrapeTime) {
					newArticlesFound++;
					console.log(
						`✓ Including article: "${article.title.substring(0, 50)}..." (published: ${publishedDate.toISOString()})`,
					);
					const formattedArticle = {
						title: article.title,
						url: article.url,
						date: article.published_at.slice(0, 10), // Format as YYYY-MM-DD
						image: article.cover_image || null,
						category: article._category,
						tags: article.tag_list || [],
						author: article.user?.name || 'Unknown',
						description: article.description,
						publishedAt: publishedDate,
					};
					categorizedArticles.push(formattedArticle);
				} else {
					olderThanLastScrape++;
					console.log(
						`✗ Skipping article (too old): "${article.title.substring(0, 50)}..." (published: ${publishedDate.toISOString()})`,
					);
				}

				uniqueArticles.set(article.url, true);
			}
		}

		console.log(
			`Processed: ${totalArticlesProcessed}, New: ${newArticlesFound}, Older: ${olderThanLastScrape}`,
		);

		// Save to database
		let savedCount = 0;
		console.log(
			`Attempting to save ${categorizedArticles.length} articles to database...`,
		);
		for (const article of categorizedArticles) {
			try {
				console.log(
					`Saving: "${article.title.substring(0, 40)}..." (${article.category})`,
				);
				const result = Article.findOneAndUpdate({ url: article.url }, article, {
					upsert: true,
					new: true,
				});
				if (result) {
					savedCount++;
					console.log(`✓ Saved article: ${article.title.substring(0, 40)}`);
				} else {
					console.log(
						`✗ Failed to save (no result returned): ${article.title.substring(0, 40)}`,
					);
				}
			} catch (err) {
				console.error(
					`✗ Error saving article "${article.title.substring(0, 40)}": ${err.message}`,
				);
			}
		}
		console.log(
			`Save complete: ${savedCount}/${categorizedArticles.length} articles saved`,
		);

		// Update last scrape time only if articles were found
		if (newArticlesFound > 0) {
			setLastScrapeTime(new Date());
			console.log(
				`Updated lastScrapeTime to now (${new Date().toISOString()})`,
			);
		} else {
			console.log(
				`No new articles found, keeping lastScrapeTime at ${lastScrapeTime.toISOString()}`,
			);
		}

		console.log(`Scrape completed: Saved ${savedCount} new articles`);
		return {
			articles: categorizedArticles,
			newArticlesCount: savedCount,
		};
	} catch (err) {
		console.error('Fatal error during scraping:', err);
		throw err;
	}
};

const getArticlesByCategory = async (category = null) => {
	try {
		const query = {};
		if (category) {
			query.category = category;
		}

		const articles = Article.find(query);

		return articles;
	} catch (err) {
		console.error('Error fetching articles:', err);
		throw err;
	}
};

const getArticlesByDateRange = async (startDate, endDate) => {
	try {
		const db = require('../models/db');
		const stmt = db.prepare(`
      SELECT * FROM articles 
      WHERE publishedAt BETWEEN ? AND ? 
      ORDER BY publishedAt DESC
    `);
		const articles = stmt.all(startDate, endDate);
		return articles.map((a) => Article.formatArticle(a));
	} catch (err) {
		console.error('Error fetching articles by date:', err);
		throw err;
	}
};

module.exports = {
	scrapeDevTO,
	getArticlesByCategory,
	getArticlesByDateRange,
};
