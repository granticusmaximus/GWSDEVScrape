const Database = require('better-sqlite3');
const path = require('path');

// Create database file in the project root
const dbPath = path.join(__dirname, '../../devto_scraper.db');

// Initialize database
const db = new Database(dbPath);

// Enable foreign keys
db.pragma('foreign_keys = ON');

// Create tables if they don't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS articles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL UNIQUE,
    url TEXT NOT NULL UNIQUE,
    image TEXT,
    category TEXT NOT NULL CHECK(category IN ('csharp', 'javascript')),
    tags TEXT,
    author TEXT,
    description TEXT,
    publishedAt DATETIME,
    scrapedAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS metadata (
    key TEXT PRIMARY KEY,
    value TEXT,
    updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_category_scraped ON articles(category, scrapedAt DESC);
  CREATE INDEX IF NOT EXISTS idx_url ON articles(url);
`);

// Initialize metadata with default values
const checkMetadata = db.prepare(
	'SELECT COUNT(*) as count FROM metadata WHERE key = ?',
);
if (checkMetadata.get('lastScrapeTime').count === 0) {
	const insertMetadata = db.prepare(
		'INSERT INTO metadata (key, value) VALUES (?, ?)',
	);
	// Initialize to 7 days ago so we get articles on first scrape
	const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
	insertMetadata.run('lastScrapeTime', sevenDaysAgo.toISOString());
}

module.exports = db;
