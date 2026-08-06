const net = require('net');

const PORT = 3000;

function parseRequest(rawData) {
  const text = rawData.toString();
  const [head] = text.split('\r\n\r\n');
  const lines = head.split('\r\n');

  const [method, path] = lines[0].split(' ');

  const headers = {};
  for (let i = 1; i < lines.length; i++) {
    const colonIndex = lines[i].indexOf(':');
    if (colonIndex === -1) continue;
    const key = lines[i].slice(0, colonIndex).trim().toLowerCase();
    const value = lines[i].slice(colonIndex + 1).trim();
    headers[key] = value;
  }

  return { method, path, headers };
}

function buildResponse(statusCode, statusText, contentType, body) {
  const bodyBuffer = Buffer.from(body, 'utf8');
  const headerLines = [
    `HTTP/1.1 ${statusCode} ${statusText}`,
    `Content-Type: ${contentType}`,
    `Content-Length: ${bodyBuffer.length}`,
    'Connection: close',
    '',
    '',
  ];
  return Buffer.concat([Buffer.from(headerLines.join('\r\n')), bodyBuffer]);
}

function handleRequest({ method, path, headers }) {
  if (method === 'GET' && path === '/') {
    return buildResponse(200, 'OK', 'text/plain', 'Hello from raw HTTP server!');
  }

  if (method === 'GET' && path === '/headers') {
    const lines = Object.entries(headers)
      .map(([key, value]) => `${key}: ${value}`)
      .join('\n');
    return buildResponse(200, 'OK', 'text/plain', lines);
  }

  return buildResponse(404, 'Not Found', 'text/plain', '404 Not Found');
}

function handleConnection(socket) {
  socket.on('data', (data) => {
    const request = parseRequest(data);
    const response = handleRequest(request);
    socket.write(response);
    socket.end();
  });

  socket.on('error', (err) => {
    console.error('Socket error:', err.message);
  });
}

function startServer() {
  const server = net.createServer(handleConnection);

  server.listen(PORT, () => {
    console.log(`HTTP server listening on http://localhost:${PORT}`);
  });

  return server;
}

if (require.main === module) {
  startServer();
}

module.exports = { parseRequest, buildResponse, handleRequest, handleConnection, startServer, PORT };
