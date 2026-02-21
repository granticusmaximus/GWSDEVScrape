require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cron = require('node-cron');
const apiRoutes = require('./routes/api');
const scrapingService = require('./services/scrapingService');
const emailService = require('./services/emailService');
const db = require('./models/db'); // Initialize SQLite

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// Initialize Database
const initializeDB = () => {
	try {
		console.log('SQLite database initialized successfully');
	} catch (err) {
		console.error('Database initialization error:', err.message);
		process.exit(1);
	}
};

// API Routes
app.use('/api', apiRoutes);

// Health check
app.get('/health', (req, res) => {
	res.json({
		status: 'Server is running',
		timestamp: new Date().toISOString(),
	});
});

// Error handling middleware
app.use((err, req, res, next) => {
	if (err.type === 'entity.too.large') {
		return res.status(413).json({
			error: 'Request payload too large. Try sending fewer articles.',
		});
	}

	console.error('Error:', err);
	res.status(500).json({ error: 'Internal server error' });
});

// Scheduled Tasks
const scheduleTasks = () => {
	// Run scraper every day at 08:00 AM
	cron.schedule('0 8 * * *', async () => {
		console.log('Running scheduled scrape at 8:00 AM');
		try {
			await scrapingService.scrapeDevTO();

			// Send daily email after scraping
			await emailService.sendDailyEmail();
			console.log('Scheduled scrape and email completed');
		} catch (err) {
			console.error('Error in scheduled task:', err);
		}
	});

	console.log('Scheduled tasks initialized');
};

// Start Server
const startServer = async () => {
	try {
		initializeDB();
		scheduleTasks();

		app.listen(PORT, () => {
			console.log(`Server running on http://localhost:${PORT}`);
			console.log(`API endpoints available at http://localhost:${PORT}/api`);
		});
	} catch (err) {
		console.error('Failed to start server:', err);
		process.exit(1);
	}
};

startServer();

// Graceful shutdown
process.on('SIGINT', () => {
	console.log('Shutting down gracefully...');
	try {
		db.close();
		console.log('SQLite connection closed');
	} catch (err) {
		console.error('Error closing connection:', err);
	}
	process.exit(0);
});
