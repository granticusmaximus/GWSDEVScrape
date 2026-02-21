const db = require('./db');

// Get the last scrape time
const getLastScrapeTime = () => {
	const stmt = db.prepare('SELECT value FROM metadata WHERE key = ?');
	const result = stmt.get('lastScrapeTime');
	return result ? new Date(result.value) : new Date(0);
};

// Update the last scrape time
const setLastScrapeTime = (time) => {
	const stmt = db.prepare(
		'UPDATE metadata SET value = ?, updatedAt = CURRENT_TIMESTAMP WHERE key = ?',
	);
	stmt.run(time.toISOString(), 'lastScrapeTime');
};

module.exports = {
	getLastScrapeTime,
	setLastScrapeTime,
};
