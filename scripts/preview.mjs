import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { Readable } from 'node:stream';
import orders from '../api/orders.mjs';

const port = Number(process.env.PORT ?? 8766);
const baseUrl = `http://127.0.0.1:${port}`;
const staticDir = new URL('../dist/', import.meta.url);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, baseUrl);
    if (url.pathname === '/api/orders') {
      const hasBody = !['GET', 'HEAD'].includes(request.method);
      const result = await orders.fetch(new Request(url, {
        method: request.method,
        headers: request.headers,
        ...(hasBody ? { body: Readable.toWeb(request), duplex: 'half' } : {}),
      }));
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(result.body ? Buffer.from(await result.arrayBuffer()) : undefined);
      return;
    }
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return;
    }
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const contentType = types[extname(name)];
    if (!contentType || !/^[\w.-]+$/.test(name)) {
      response.writeHead(404).end();
      return;
    }
    const file = await readFile(new URL(name, staticDir));
    response.writeHead(200, { 'Content-Type': contentType });
    response.end(request.method === 'GET' ? file : undefined);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`Agraj Foods preview running at ${baseUrl}`));
