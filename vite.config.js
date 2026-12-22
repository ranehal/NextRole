import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Papa from 'papaparse';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper to keep public/jobs.csv and public/jobs.json synchronized with root jobs.csv
function syncRootCsvToPublic() {
  const rootCsv = path.resolve(__dirname, 'jobs.csv');
  const pubCsv = path.resolve(__dirname, 'public/jobs.csv');
  const pubJson = path.resolve(__dirname, 'public/jobs.json');

  if (!fs.existsSync(rootCsv)) return null;

  try {
    const csvContent = fs.readFileSync(rootCsv, 'utf-8');
    const parsed = Papa.parse(csvContent, { header: true, skipEmptyLines: true });
    if (parsed.data && parsed.data.length > 0) {
      if (!fs.existsSync(path.dirname(pubCsv))) {
        fs.mkdirSync(path.dirname(pubCsv), { recursive: true });
      }
      
      // Public JSON carries listings only — personal progress stays in browser cookies.
      const listings = parsed.data.map(({ applied, ...job }) => job);
      fs.writeFileSync(pubCsv, Papa.unparse(listings), 'utf-8');
      fs.writeFileSync(pubJson, JSON.stringify(listings, null, 2), 'utf-8');
      const appliedCount = parsed.data.filter((j) => String(j.applied).toLowerCase() === 'true').length;
      console.log(`[offline-csv-sync] Synced ${parsed.data.length} jobs (${appliedCount} applied) to public/jobs.csv and public/jobs.json`);
      return { count: parsed.data.length, appliedCount, records: parsed.data };
    }
  } catch (e) {
    console.error('[offline-csv-sync] Error syncing CSV:', e.message);
  }
  return null;
}

// Initial sync on module load
syncRootCsvToPublic();

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'offline-csv-watcher-and-api',
      configureServer(server) {
        // Run sync on server launch
        syncRootCsvToPublic();

        // Watch root jobs.csv for offline modifications (e.g. from Excel / VS Code / python)
        const rootCsv = path.resolve(__dirname, 'jobs.csv');
        let debounceTimer = null;
        if (fs.existsSync(rootCsv)) {
          try {
            fs.watch(rootCsv, (eventType) => {
              if (eventType === 'change') {
                if (debounceTimer) clearTimeout(debounceTimer);
                debounceTimer = setTimeout(() => {
                  syncRootCsvToPublic();
                }, 200);
              }
            });
          } catch (e) {
            console.warn('[offline-csv-watcher] fs.watch notice:', e.message);
          }
        }

        // Endpoint: /api/sync-offline-csv
        server.middlewares.use('/api/sync-offline-csv', async (req, res) => {
          const result = syncRootCsvToPublic();
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          if (result) {
            res.end(JSON.stringify({ success: true, ...result }));
          } else {
            res.statusCode = 500;
            res.end(JSON.stringify({ success: false, error: 'Could not sync root jobs.csv' }));
          }
        });

        // Ensure requests for /jobs.csv directly serve root jobs.csv with fresh no-cache headers
        // Serves the listings-only public copy (kept fresh by the watcher above).
        server.middlewares.use('/jobs.csv', (req, res, next) => {
          const pubCsv = path.resolve(__dirname, 'public/jobs.csv');
          if (fs.existsSync(pubCsv)) {
            // Serve as text/plain: IDM treats text/csv responses as downloads and pops up on the app's fetch.
            res.setHeader('Content-Type', 'text/plain; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            fs.createReadStream(pubCsv).pipe(res);
            return;
          }
          next();
        });

        // Ensure requests for /jobs.json are served with fresh no-cache headers
        server.middlewares.use('/jobs.json', (req, res, next) => {
          const pubJson = path.resolve(__dirname, 'public/jobs.json');
          if (fs.existsSync(pubJson)) {
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            fs.createReadStream(pubJson).pipe(res);
            return;
          }
          next();
        });

        // Runs the Vercel functions locally (server-only env from .env / .env.local)
        Object.assign(process.env, loadEnv(server.config.mode, __dirname, ['SUPABASE_', 'GOOGLE_', 'AUTH_']));
        const serveFunction = (load) => async (req, res) => {
          const apiHandler = (await load()).default;
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', async () => {
            req.body = body;
            res.status = (code) => {
              res.statusCode = code;
              return res;
            };
            res.json = (data) => {
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(data));
            };
            try {
              await apiHandler(req, res);
            } catch (e) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: e.message }));
            }
          });
        };
        server.middlewares.use('/api/jobs', serveFunction(() => import('./api/jobs.js')));
        server.middlewares.use('/api/auth', serveFunction(() => import('./api/auth.js')));
      }
    }
  ],
  base: './',
  server: {
    port: 5173,
    open: false,
    watch: {
      ignored: [
        '**/public/jobs.json',
        '**/public/jobs.csv',
        '**/jobs.csv',
        '**/public/jds/**',
        '**/jds/**',
        '**/*.csv',
        '**/scratch_*'
      ]
    }
  }
});
