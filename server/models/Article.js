const db = require('./db');

class Article {
	// Save or update an article
	static findOneAndUpdate(query, data, options = {}) {
		try {
			const { upsert = false } = options;
			const { url } = query;

			// Check if article exists
			const existing = db
				.prepare('SELECT id FROM articles WHERE url = ?')
				.get(url);

			if (existing) {
				// Update existing article
				const updateStmt = db.prepare(`
          UPDATE articles 
          SET title = ?, image = ?, category = ?, tags = ?, author = ?, 
              description = ?, publishedAt = ?, scrapedAt = CURRENT_TIMESTAMP,
              updatedAt = CURRENT_TIMESTAMP
          WHERE url = ?
        `);

				updateStmt.run(
					data.title,
					data.image,
					data.category,
					JSON.stringify(data.tags || []),
					data.author,
					data.description,
					data.publishedAt instanceof Date
						? data.publishedAt.toISOString()
						: data.publishedAt,
					url,
				);

				return this.findByUrl(url);
			} else if (upsert) {
				// Insert new article
				const insertStmt = db.prepare(`
          INSERT INTO articles 
          (title, url, image, category, tags, author, description, publishedAt)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);

				try {
					insertStmt.run(
						data.title,
						data.url,
						data.image,
						data.category,
						JSON.stringify(data.tags || []),
						data.author,
						data.description,
						data.publishedAt instanceof Date
							? data.publishedAt.toISOString()
							: data.publishedAt,
					);

					return this.findByUrl(url);
				} catch (err) {
					if (err.message.includes('UNIQUE constraint failed')) {
						// URL already exists, return existing
						return this.findByUrl(url);
					}
					throw err;
				}
			}

			return null;
		} catch (err) {
			console.error('Error in findOneAndUpdate:', err);
			throw err;
		}
	}

	// Find article by URL
	static findByUrl(url) {
		const stmt = db.prepare('SELECT * FROM articles WHERE url = ?');
		const article = stmt.get(url);
		return article ? this.formatArticle(article) : null;
	}

	// Find all articles
	static find(query = {}) {
		let sql = 'SELECT * FROM articles';
		const params = [];

		if (query.category) {
			sql += ' WHERE category = ?';
			params.push(query.category);
		}

		sql += ' ORDER BY publishedAt DESC';

		const stmt = db.prepare(sql);
		const articles = stmt.all(...params);
		return articles.map((a) => this.formatArticle(a));
	}

	// Find and sort with limit
	static findLimit(options = {}) {
		const { sort = { publishedAt: -1 }, limit = 10, query = {} } = options;

		let sql = 'SELECT * FROM articles';
		const params = [];

		if (query.category) {
			sql += ' WHERE category = ?';
			params.push(query.category);
		}

		sql += ' ORDER BY publishedAt DESC LIMIT ?';
		params.push(limit);

		const stmt = db.prepare(sql);
		const articles = stmt.all(...params);
		return articles.map((a) => this.formatArticle(a));
	}

	// Format article data (parse JSON tags)
	static formatArticle(article) {
		return {
			...article,
			tags:
				typeof article.tags === 'string'
					? JSON.parse(article.tags || '[]')
					: article.tags || [],
		};
	}
}

module.exports = Article;
