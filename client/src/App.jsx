import { useState, useEffect } from 'react'
import axios from 'axios'
import './App.css'

function App() {
  const [articles, setArticles] = useState({
    csharp: [],
    javascript: []
  })
  const [loading, setLoading] = useState(false)
  const [scrapeProgress, setScrapeProgress] = useState(0)
  const [lastScraped, setLastScraped] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    fetchArticles()
  }, [])

  const fetchArticles = async () => {
    try {
      setLoading(true)
      const response = await axios.get('/api/articles')
      setArticles(response.data)
      setLastScraped(new Date().toLocaleString())
      setError(null)
    } catch (err) {
      setError('Failed to fetch articles')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const triggerScrape = async () => {
    try {
      setLoading(true)
      setScrapeProgress(0)
      
      // Simulate progress while waiting for scrape
      const progressInterval = setInterval(() => {
        setScrapeProgress(prev => {
          if (prev >= 90) {
            clearInterval(progressInterval)
            return prev
          }
          return prev + Math.random() * 30
        })
      }, 500)
      
      const response = await axios.post('/api/scrape')
      clearInterval(progressInterval)
      setScrapeProgress(100)
      
      // Show the result
      setTimeout(() => {
        alert(`Scrape completed!\nFound ${response.data.articlesFound} new articles`)
        fetchArticles()
        setScrapeProgress(0)
      }, 500)
      
      setError(null)
    } catch (err) {
      setScrapeProgress(0)
      setError('Failed to trigger scrape')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const sendTestEmail = async () => {
    try {
      setLoading(true)
      
      // Collect all current articles on screen
      const currentScreenArticles = [
        ...articles.csharp,
        ...articles.javascript
      ]
      
      if (currentScreenArticles.length === 0) {
        alert('No articles to send. Please scrape first.')
        return
      }

      // Keep payload small by sending only fields used by the email template
      const emailArticles = currentScreenArticles.map(article => ({
        title: article.title,
        url: article.url,
        image: article.image,
        category: article.category,
        author: article.author,
        publishedAt: article.publishedAt,
        date: article.date
      }))
      
      // Send exactly what is currently displayed
      await axios.post('/api/email/send', { articles: emailArticles })

      // Refresh the display with the most recent fetched articles
      await fetchArticles()
      
      alert(`Email sent successfully with ${currentScreenArticles.length} articles!`)
      setError(null)
    } catch (err) {
      setError('Failed to send email and refresh articles')
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  const ProgressBar = () => (
    <div className="progress-container">
      <div className="progress-bar">
        <div 
          className="progress-fill" 
          style={{ width: `${scrapeProgress}%` }}
        />
      </div>
      <p className="progress-text">{Math.round(scrapeProgress)}% Complete</p>
    </div>
  )

  const ArticleCard = ({ article }) => (
    <div className="article-card">
      {article.image && <img src={article.image} alt={article.title} className="article-image" />}
      <h3>{article.title}</h3>
      <a href={article.url} target="_blank" rel="noopener noreferrer" className="article-link">
        Read on Dev.TO →
      </a>
      <p className="article-date">{new Date(article.publishedAt).toLocaleDateString()}</p>
    </div>
  )

  return (
    <div className="container">
      <header className="header">
        <div className="header-brand">
          <img src="/gws-logo.svg" alt="GWS logo" className="header-logo" />
          <div className="header-text">
            <h1>GWS Dev.TO Article Scrape</h1>
            <p className="subtitle">Automated Dev.TO Article Collection and Email Distribution</p>
          </div>
        </div>
      </header>

      {error && <div className="error-message">{error}</div>}

      {scrapeProgress > 0 && scrapeProgress < 100 && <ProgressBar />}

      <div className="controls">
        <button onClick={triggerScrape} disabled={loading} className="btn btn-primary">
          {loading ? 'Processing...' : 'Manually Scrape Now'}
        </button>
        <button onClick={sendTestEmail} disabled={loading} className="btn btn-secondary">
          {loading ? 'Processing...' : 'Send Articles & Refresh'}
        </button>
      </div>

      {lastScraped && (
        <p className="last-scraped">Last updated: {lastScraped}</p>
      )}

      <div className="articles-grid">
        <section className="category-section">
          <h2>C# & Related Technologies</h2>
          <div className="articles-list">
            {articles.csharp.length > 0 ? (
              articles.csharp.map(article => (
                <ArticleCard key={article.id || article.url} article={article} />
              ))
            ) : (
              <p className="no-articles">No C# articles found</p>
            )}
          </div>
        </section>

        <section className="category-section">
          <h2>JavaScript & Related Technologies</h2>
          <div className="articles-list">
            {articles.javascript.length > 0 ? (
              articles.javascript.map(article => (
                <ArticleCard key={article.id || article.url} article={article} />
              ))
            ) : (
              <p className="no-articles">No JavaScript articles found</p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}

export default App
