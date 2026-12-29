/* BlockBite dev server — serves static files (Firebase Auth proxies through your Netlify site) */

const http = require('http');
const fs   = require('fs');
const path = require('path');

const PORT = 8080;
const MIME = {
  '.html':'text/html','.css':'text/css','.js':'application/javascript',
  '.json':'application/json','.png':'image/png','.jpg':'image/jpeg',
  '.svg':'image/svg+xml','.ico':'image/x-icon','.mp3':'audio/mpeg'
};

http.createServer((req, res) => {
  const cleanUrl = (req.url || '/').split('?')[0];
  let filePath = path.join(__dirname, cleanUrl === '/' ? 'index.html' : cleanUrl);
  const ext = path.extname(filePath);
  if (!MIME[ext]) filePath = path.join(__dirname, 'index.html');
  try {
    const data = fs.readFileSync(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'text/html' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}).listen(PORT, () => {
  console.log(`\n  BlockBite dev server at http://localhost:${PORT}\n  Auth requests will proxy through https://block-bite.netlify.app\n`);
});
