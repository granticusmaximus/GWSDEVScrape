const nodemailer = require('nodemailer');
const fs = require('fs');
const path = require('path');
const Article = require('../models/Article');

// Configure your email service
const transporter = nodemailer.createTransport({
	host: process.env.SMTP_HOST,
	port: process.env.SMTP_PORT,
	secure: process.env.SMTP_SECURE === 'true',
	auth: {
		user: process.env.SMTP_USER,
		pass: process.env.SMTP_PASS,
	},
});

const DEFAULT_SUBJECT = 'GWS Dev.TO Article Scrape';
const LOGO_CID = 'gws-logo';
const LOGO_FILE_PATH = path.resolve(
	__dirname,
	'../../client/public/gws-logo.svg',
);

const getRequiredEnv = (name) => {
	const value = process.env[name];
	if (!value || !value.trim()) {
		throw new Error(`Missing required environment variable: ${name}`);
	}
	return value;
};

const normalizeSubject = (subject) => {
	if (typeof subject !== 'string' || !subject.trim()) {
		return DEFAULT_SUBJECT;
	}

	const cleanedSubject = subject.replace(/\s*-\s*TEST\b/gi, '').trim();
	return cleanedSubject || DEFAULT_SUBJECT;
};

const getLogoAttachments = () => {
	if (!fs.existsSync(LOGO_FILE_PATH)) {
		console.warn(`Logo not found at ${LOGO_FILE_PATH}. Sending email without logo.`);
		return [];
	}

	return [
		{
			filename: 'gws-logo.svg',
			path: LOGO_FILE_PATH,
			cid: LOGO_CID,
			contentType: 'image/svg+xml',
		},
	];
};

const generateEmailHTML = async (articles, includeLogo = true) => {
	const csharpArticles = articles.filter((a) => a.category === 'csharp');
	const jsArticles = articles.filter((a) => a.category === 'javascript');

	const articleHTML = (article) => `
	    <tr>
	      <td style="padding: 20px; border-bottom: 1px solid #e0e0e0;">
        ${article.image ? `<img src="${article.image}" alt="${article.title}" style="width: 100%; height: auto; max-width: 500px; border-radius: 4px; margin-bottom: 15px; display: block;">` : ''}
        <h3 style="margin: 0 0 10px 0; color: #333; font-size: 18px; line-height: 1.4;">
          ${article.title}
        </h3>
        <a href="${article.url}" style="color: #0066cc; text-decoration: none; font-weight: 500;" target="_blank">
          Read Article →
        </a>
        <p style="color: #999; font-size: 13px; margin: 10px 0 0 0;">
          ${new Date(article.publishedAt).toLocaleDateString()} by ${article.author || 'Unknown'}
        </p>
      </td>
	    </tr>
	  `;

	const collapsibleSectionHTML = (title, sectionArticles) => `
      <details class="article-group">
        <summary class="article-summary">${title}</summary>
        <div class="article-content">
          ${
						sectionArticles.length > 0
							? `
            <table>
              ${sectionArticles.map(articleHTML).join('')}
            </table>
          `
							: '<div class="no-articles">No new articles in this category</div>'
					}
        </div>
      </details>
    `;

	const headerLogoHTML = includeLogo
		? `<img src="cid:${LOGO_CID}" alt="GWS logo" class="header-logo">`
		: '<div class="header-logo-fallback">GWS</div>';

	const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <style>
        body {
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Roboto', 'Oxygen', 'Ubuntu', 'Cantarell', sans-serif;
          line-height: 1.6;
          color: #333;
          background-color: #f5f5f5;
        }
        .container {
          max-width: 600px;
          margin: 0 auto;
          background-color: #ffffff;
        }
	        .header {
	          background: linear-gradient(135deg, #0066cc 0%, #0052a3 100%);
	          color: white;
	          padding: 30px;
	          text-align: left;
	        }
	        .header-table {
	          width: 100%;
	          border-collapse: collapse;
	        }
	        .header-logo-cell {
	          width: 80px;
	          vertical-align: middle;
	          padding-right: 16px;
	        }
	        .header-logo {
	          width: 64px;
	          height: 64px;
	          display: block;
	        }
	        .header-logo-fallback {
	          width: 64px;
	          height: 64px;
	          border-radius: 50%;
	          background-color: #ffffff;
	          color: #0066cc;
	          font-size: 22px;
	          font-weight: 700;
	          line-height: 64px;
	          text-align: center;
	        }
	        .header-copy {
	          vertical-align: middle;
	        }
	        .header h1 {
	          margin: 0;
	          font-size: 28px;
	          font-weight: 600;
	        }
        .header p {
          margin: 5px 0 0 0;
          font-size: 14px;
          opacity: 0.9;
        }
	        .content {
	          padding: 30px;
	        }
	        .section {
	          margin-bottom: 30px;
	        }
	        .article-group {
	          margin: 0 0 18px 0;
	          border: 1px solid #d8e4f6;
	          border-radius: 6px;
	          background-color: #fafcff;
	          overflow: hidden;
	        }
	        .article-summary {
	          color: #0066cc;
	          cursor: pointer;
	          padding: 16px 18px;
	          margin: 0;
	          font-size: 20px;
	          font-weight: 600;
	          list-style: none;
	          border-bottom: 1px solid transparent;
	          background-color: #edf4ff;
	        }
	        .article-summary::-webkit-details-marker {
	          display: none;
	        }
	        .article-group[open] .article-summary {
	          border-bottom-color: #d8e4f6;
	        }
	        .article-content {
	          padding: 8px 0 0 0;
	        }
	        table {
	          width: 100%;
	          border-collapse: collapse;
	        }
        .footer {
          background-color: #f9f9f9;
          padding: 20px 30px;
          text-align: center;
          color: #999;
          font-size: 12px;
          border-top: 1px solid #e0e0e0;
        }
        .no-articles {
          color: #999;
          font-style: italic;
          padding: 20px;
          text-align: center;
        }
      </style>
    </head>
    <body>
      <div class="container">
		        <div class="header">
		          <table role="presentation" class="header-table">
		            <tr>
		              <td class="header-logo-cell">${headerLogoHTML}</td>
		              <td class="header-copy">
		                <h1>GWS Dev.TO Article Scrape</h1>
		                <p>Your daily curated selection of articles</p>
		              </td>
		            </tr>
		          </table>
		        </div>
	        
	        <div class="content">
	          ${collapsibleSectionHTML('C# & Related Technologies', csharpArticles)}
	          ${collapsibleSectionHTML(
							'JavaScript & Related Technologies',
							jsArticles,
						)}
	        </div>
        
        <div class="footer">
          <p style="margin: 0;">This is an automated email from GWS Dev.TO Article Scraper</p>
          <p style="margin: 5px 0 0 0; color: #bbb;">Please do not reply to this email</p>
        </div>
      </div>
    </body>
    </html>
  `;

	return html;
};

const sendEmail = async (
	recipientEmail,
	articles,
	subject = DEFAULT_SUBJECT,
) => {
	try {
		console.log(`Generating email for ${recipientEmail}...`);

		if (articles.length === 0) {
			console.log('No articles to send');
			return false;
		}

		const logoAttachments = getLogoAttachments();
		const htmlContent = await generateEmailHTML(
			articles,
			logoAttachments.length > 0,
		);

		const senderEmail = getRequiredEnv('SENDER_EMAIL');
		const replyToEmail = process.env.REPLY_TO_EMAIL || senderEmail;

		const mailOptions = {
			from: `"GWS App" <${senderEmail}>`,
			to: recipientEmail,
			replyTo: replyToEmail,
			subject: normalizeSubject(subject),
			html: htmlContent,
		};

		if (logoAttachments.length > 0) {
			mailOptions.attachments = logoAttachments;
		}

		const info = await transporter.sendMail(mailOptions);
		console.log(`Email sent successfully: ${info.messageId}`);
		return true;
	} catch (err) {
		console.error('Error sending email:', err);
		throw err;
	}
};

const sendDailyEmail = async () => {
	try {
		console.log('Sending daily email...');

		// Get articles from the last 24 hours
		const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
		const db = require('../models/db');
		const stmt = db.prepare(`
      SELECT * FROM articles 
      WHERE scrapedAt >= ? 
      ORDER BY publishedAt DESC
    `);
		const rows = stmt.all(yesterday.toISOString());
		const articles = rows.map((a) => Article.formatArticle(a));

		const recipientEmail = getRequiredEnv('RECIPIENT_EMAIL');

		if (articles.length === 0) {
			console.log('No new articles in the last 24 hours');
			return false;
		}

		return await sendEmail(recipientEmail, articles);
	} catch (err) {
		console.error('Error in sendDailyEmail:', err);
		throw err;
	}
};

module.exports = {
	sendEmail,
	sendDailyEmail,
	generateEmailHTML,
};
