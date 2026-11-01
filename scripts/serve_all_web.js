const http = require('http');
const fs = require('fs');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json',
};

function createStaticSpaServer(distDir, port, name) {
  const server = http.createServer((req, res) => {
    // Parse URL and sanitize pathname
    const parsedUrl = new URL(req.url, `http://localhost:${port}`);
    let reqPath = decodeURIComponent(parsedUrl.pathname);

    // Default to index.html for root
    if (reqPath === '/' || reqPath === '') {
      reqPath = '/index.html';
    }

    let filePath = path.join(distDir, reqPath);

    // If file exists and is a file, serve it
    if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache',
      });
      fs.createReadStream(filePath).pipe(res);
      return;
    }

    // SPA fallback: for any route without file extension or not found, serve index.html
    const indexPath = path.join(distDir, 'index.html');
    if (fs.existsSync(indexPath)) {
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(indexPath).pipe(res);
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end(`Not Found in ${name}`);
  });

  server.listen(port, '0.0.0.0', () => {
    console.log(`✅ [${name}] est prêt et en ligne sur http://localhost:${port}`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`⚠️ Port ${port} déjà utilisé pour ${name}`);
    } else {
      console.error(`Erreur sur ${name}:`, err);
    }
  });

  return server;
}

const mobileDist = path.resolve(__dirname, '../apps/mobile/dist');
const adminDist = path.resolve(__dirname, '../apps/admin-web/dist');

console.log('Démarrage des serveurs web Évangile Connect...');
createStaticSpaServer(mobileDist, 8081, 'Évangile Connect - Application Web Responsive');
createStaticSpaServer(adminDist, 3000, 'Évangile Connect - Portail Admin');
