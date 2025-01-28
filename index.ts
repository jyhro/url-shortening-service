import express, { type Request, type Response } from 'express'
import sqlite3 from 'sqlite3'
import { open } from 'sqlite'
import { nanoid } from 'nanoid'

const app = express()
const PORT = 3000

app.use(express.json())

const initializeDb = async () => {
  const db = await open({
    filename: './database.db',
    driver: sqlite3.Database
  })

  await db.exec(`
    CREATE TABLE IF NOT EXISTS urls (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL,
      shortCode TEXT UNIQUE NOT NULL,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL,
      accessCount INTEGER DEFAULT 0
    )
  `)

  return db
}

const main = async () => {
  const db = await initializeDb()

  // * Create a new short URL
  app.post("/shorten", async (req: Request, res: Response) => {
    const { url } = req.body
    const { url: baseUrl, protocol } = req
    const hostname = req.headers.host

    if (!url) {
      res.status(400).json({ error: 'url is required' })
    }

    const result = await db.get('SELECT * FROM urls WHERE url = ?', [url])
    if (result) {
      res.json({ shortUrl: `${protocol}://${hostname}${baseUrl}/${result.shortCode}` })
      return
    }

    const shortCode = nanoid(6)
    const now = new Date().toISOString()

    await db.run(
      'INSERT INTO urls (url, shortCode, createdAt, updatedAt) VALUES (?, ?, ?, ?)',
      url,
      shortCode,
      now,
      now
    )

    const shortUrl = `${protocol}://${hostname}/${baseUrl}/${shortCode}`

    res.json({ shortUrl: `${shortUrl}` })
  })

  // * Get all short URLs
  app.get("/shorten", async (req: Request, res: Response) => {
    try {
      const result = await db.all('SELECT * FROM urls')

      res.json(result)
    } catch (error) {
      res.status(500).json({ error: 'Failed to retrieve short URLs.' })
    }
  })

  // * Retrieve an original URL from a short URL
  app.get("/shorten/:shortCode", async (req: Request, res: Response) => {
    const { shortCode } = req.params

    try {
      const result = await db.get('SELECT * FROM urls WHERE shortCode = ?', [shortCode]);

      if (!result) {
        res.status(404).json({ error: 'Short URL not found.' });
      }

      await db.run('UPDATE urls SET accessCount = accessCount + 1 WHERE shortCode = ?', [shortCode]);
      res.redirect(301, result.url);
    } catch (error) {
      res.status(404).json({ error: 'Short URL not found' })
    }
  })

  // * Update a short URL
  app.put('/shorten/:shortCode', async (req: Request, res: Response) => {
    const { shortCode } = req.params;
    const { url } = req.body;

    if (!url) {
      res.status(400).json({ error: 'URL is required.' });
    }

    const timestamp = new Date().toISOString();

    try {
      const result = await db.run(
        'UPDATE urls SET url = ?, updatedAt = ? WHERE shortCode = ?',
        [url, timestamp, shortCode]
      );

      if (result.changes === 0) {
        res.status(404).json({ error: 'Short URL not found.' });
      }

      res.status(200).json({
        shortCode,
        url,
        updatedAt: timestamp,
      });
    } catch (error) {
      res.status(500).json({ error: 'Failed to update short URL.' });
    }
  });

  // * Delete a short URL
  app.delete('/shorten/:shortCode', async (req: Request, res: Response) => {
    const { shortCode } = req.params;

    try {
      const result = await db.run('DELETE FROM urls WHERE shortCode = ?', [shortCode]);

      if (result.changes === 0) {
        res.status(404).json({ error: 'Short URL not found.' });
      }

      res.status(204).send();
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete short URL.' });
    }
  });

  // * Get statistics for a short URL
  app.get('/shorten/:shortCode/stats', async (req: Request, res: Response) => {
    const { shortCode } = req.params;

    try {
      const result = await db.get('SELECT * FROM urls WHERE shortCode = ?', [shortCode]);

      if (!result) {
        res.status(404).json({ error: 'Short URL not found.' });
      }

      res.status(200).json(result);
    } catch (error) {
      res.status(500).json({ error: 'Failed to retrieve statistics.' });
    }
  });

  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  })
}

main()
  .then(() => console.log('Database initialized'))
  .catch(console.error)
