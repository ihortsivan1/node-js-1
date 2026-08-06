const tls = require('tls');
const fs = require('fs');
const path = require('path');
const { handleConnection } = require('./server');

const HTTPS_PORT = 3443;
const CERT_DIR = path.join(__dirname, '..', 'certs');

function startHttpsServer() {
  const options = {
    key: fs.readFileSync(path.join(CERT_DIR, 'server.key')),
    cert: fs.readFileSync(path.join(CERT_DIR, 'server.pem')),
  };

  const server = tls.createServer(options, handleConnection);

  server.listen(HTTPS_PORT, () => {
    console.log(`HTTPS server listening on https://localhost:${HTTPS_PORT}`);
  });

  return server;
}

if (require.main === module) {
  startHttpsServer();
}

module.exports = { startHttpsServer, HTTPS_PORT };
