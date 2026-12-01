import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createContactRouter } from './src/lib/contactService.ts';
import { createCommerceRouter } from './src/lib/commerceService.ts';
import { createPageGeneratorRouter } from './src/lib/pageGeneratorService.ts';
import { fetchPublishedPagesAllSites } from './src/lib/firestorePublicRest.ts';
import { buildXmlSitemap } from './src/utils/seo.ts';

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const port = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api/contact', createContactRouter());
  app.use('/api/checkout', createCommerceRouter());
  app.use('/api/pages', createPageGeneratorRouter());

  app.use('/api/*', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Route API introuvable.' });
  });

  app.get('/robots.txt', (req, res) => {
    const base =
      process.env.APP_URL?.trim().replace(/\/+$/, '') ||
      `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    res.type('text/plain').send(
      [
        'User-agent: *',
        'Allow: /',
        'Disallow: /admin',
        'Disallow: /owner',
        'Disallow: /api/',
        `Sitemap: ${base}/sitemap.xml`,
      ].join('\n'),
    );
  });

  app.get('/sitemap.xml', async (req, res) => {
    const base =
      process.env.APP_URL?.trim().replace(/\/+$/, '') ||
      `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    try {
      const publishedPages = await fetchPublishedPagesAllSites();
      const xml = buildXmlSitemap(base, publishedPages);
      res.type('application/xml').send(xml);
    } catch {
      const xml = buildXmlSitemap(base, []);
      res.type('application/xml').send(xml);
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexPath = path.join(distDir, 'index.html');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Application build missing.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

void startServer();
