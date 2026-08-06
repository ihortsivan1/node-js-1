# HW-03: Raw HTTP/HTTPS Server

HTTP-сервер «з нуля» на `net.createServer()` і HTTPS на `tls.createServer()` — без модулів `http`/`https`.

## Швидкий старт

### 1. Згенерувати self-signed сертифікат (один раз)

```bash
mkdir -p certs
openssl req -x509 -newkey rsa:2048 -nodes \
  -keyout certs/server.key \
  -out certs/server.pem \
  -days 365 \
  -subj "/CN=localhost"
```

### 2. Запустити HTTP-сервер (порт 3000)

```bash
node src/server.js
```

### 3. Запустити HTTPS-сервер (порт 3443)

```bash
node src/https-server.js
```

## Перевірка

```bash
# GET / → 200 OK
curl -sv http://localhost:3000/

# GET /nope → 404
curl -s -o /dev/null -w "%{http_code}\n" http://localhost:3000/nope

# GET /headers → розпарсені заголовки
curl -s http://localhost:3000/headers -H "X-Demo: abc"

# HTTPS → 200 (флаг -k ігнорує self-signed cert)
curl -sk -o /dev/null -w "%{http_code}\n" https://localhost:3443/
```

---

## Як це працює — покрокове пояснення

### Рівень 1: HTTP — це просто текст поверх TCP

Коли браузер або `curl` робить запит, по TCP-сокету летить **звичайний текст**:

```
GET / HTTP/1.1\r\n
Host: localhost:3000\r\n
User-Agent: curl/8.7.1\r\n
Accept: */*\r\n
\r\n
```

Розбір по частинах:

| Частина | Що це | Приклад |
|---------|-------|---------|
| Request line | `METHOD PATH HTTP/VERSION` | `GET / HTTP/1.1` |
| Headers | `Key: Value` по одному на рядок | `Host: localhost:3000` |
| Порожній рядок | `\r\n` — сигнал «заголовки закінчились» | |
| Body (опційно) | Тіло запиту (POST, PUT) | |

Відповідь сервера — той самий формат:

```
HTTP/1.1 200 OK\r\n
Content-Type: text/plain\r\n
Content-Length: 27\r\n
Connection: close\r\n
\r\n
Hello from raw HTTP server!
```

Модуль `http` у Node.js робить **саме це** — читає байти з сокета, розбирає текст, формує відповідь. Ми робимо те саме вручну.

### Рівень 2: `net.createServer()` — слухаємо TCP-порт

```js
const net = require('net');

const server = net.createServer((socket) => {
  // socket — це TCP-з'єднання з клієнтом
  socket.on('data', (bytes) => {
    // bytes — сирі байти HTTP-запиту
  });
});

server.listen(3000);
```

`net.createServer()` створює TCP-сервер. Кожне нове з'єднання → новий `socket`. Подія `data` спрацьовує, коли з сокета приходять байти.

### Рівень 3: Парсер запиту (`parseRequest`)

```js
function parseRequest(rawData) {
  const text = rawData.toString();
  const [head] = text.split('\r\n\r\n');   // відокремлюємо заголовки від body
  const lines = head.split('\r\n');         // кожен рядок — окремо

  const [method, path] = lines[0].split(' ');  // "GET / HTTP/1.1" → GET, /

  const headers = {};
  for (let i = 1; i < lines.length; i++) {
    const colonIndex = lines[i].indexOf(':');
    const key = lines[i].slice(0, colonIndex).trim().toLowerCase();
    const value = lines[i].slice(colonIndex + 1).trim();
    headers[key] = value;
  }

  return { method, path, headers };
}
```

**Ключові моменти:**
- `\r\n` — стандартний розділювач рядків у HTTP (CRLF)
- `\r\n\r\n` — подвійний CRLF = кінець заголовків
- Ключі заголовків нормалізуємо до `lower-case` (стандарт HTTP/1.1)
- Повертаємо структурований об'єкт, а не працюємо з текстом далі

### Рівень 4: Формування відповіді (`buildResponse`)

```js
function buildResponse(statusCode, statusText, contentType, body) {
  const bodyBuffer = Buffer.from(body, 'utf8');
  const headerLines = [
    `HTTP/1.1 ${statusCode} ${statusText}`,
    `Content-Type: ${contentType}`,
    `Content-Length: ${bodyBuffer.length}`,  // обов'язковий!
    'Connection: close',
    '',   // порожній рядок
    '',   // перед тілом
  ];
  return Buffer.concat([
    Buffer.from(headerLines.join('\r\n')),
    bodyBuffer
  ]);
}
```

**Чому `Content-Length` обов'язковий?**
Без нього клієнт не знає, скільки байт читати — з'єднання «зависне». `Connection: close` каже клієнту: після тіла сервер закриє сокет.

### Рівень 5: Роутинг (`handleRequest`)

```js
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
```

Простий if/else за `method + path`. Express/Fastify роблять те саме, але з middleware-ланцюжком.

### Рівень 6: Обробка з'єднання (`handleConnection`)

```js
function handleConnection(socket) {
  socket.on('data', (data) => {
    const request = parseRequest(data);
    const response = handleRequest(request);
    socket.write(response);  // відправляємо байти відповіді
    socket.end();            // закриваємо з'єднання
  });
}
```

Один запит → одна відповідь → закриваємо сокет. Це модель HTTP/1.0. У HTTP/1.1 з `keep-alive` сокет залишається відкритим для наступних запитів — але для навчального завдання `Connection: close` достатньо.

### Рівень 7: HTTPS — TLS поверх TCP

```
Клієнт                          Сервер
  │                                │
  │──── TCP connect :3443 ────────>│
  │──── TLS handshake ────────────>│  (обмін сертифікатами, ключами)
  │<─── TLS handshake ─────────────│
  │──── зашифрований HTTP ────────>│  (те саме GET / HTTP/1.1, але в шифрі)
  │<─── зашифрована відповідь ─────│
```

`tls.createServer()` працює як `net.createServer()`, але **перед** HTTP-даними відбувається TLS handshake. Після handshake `socket.on('data')` отримує вже розшифровані байти — наш парсер працює без змін.

```js
const tls = require('tls');
const fs = require('fs');

const server = tls.createServer({
  key: fs.readFileSync('certs/server.key'),   // приватний ключ
  cert: fs.readFileSync('certs/server.pem'),   // сертифікат
}, handleConnection);  // ← той самий обробник!

server.listen(3443);
```

---

## Debug-сесія: `openssl s_client`

Перевірка TLS-з'єднання та сертифіката:

```bash
openssl s_client -connect localhost:3443 -servername localhost
```

Вивід (HTTPS-сервер має бути запущений):

```
Connecting to ::1
depth=0 CN=localhost
verify error:num=18:self-signed certificate
verify return:1
depth=0 CN=localhost
verify return:1
CONNECTED(00000007)
---
Certificate chain
 0 s:CN=localhost
   i:CN=localhost
   a:PKEY: RSA, 2048 (bit); sigalg: sha256WithRSAEncryption
   v:NotBefore: Aug  6 06:24:09 2026 GMT; NotAfter: Aug  6 06:24:09 2027 GMT
---
Server certificate
-----BEGIN CERTIFICATE-----
...
-----END CERTIFICATE-----
subject=CN=localhost
issuer=CN=localhost
---
SSL handshake has read 1337 bytes and written 1620 bytes
Verification error: self-signed certificate
---
New, TLSv1.3, Cipher is TLS_AES_256_GCM_SHA384
Verify return code: 18 (self-signed certificate)
---
DONE
```

**Пояснення:** `verify error:num=18:self-signed certificate` — OpenSSL не довіряє сертифікату, бо він підписаний самим собою (subject = issuer = `CN=localhost`), а не Certificate Authority (CA). Код **18** означає «self-signed» — це очікувана поведінка для dev-сертифікатів. У production сертифікат видає CA (Let's Encrypt, DigiCert), і verify error не буде.

| Код | Значення |
|-----|----------|
| 18  | self-signed |
| 19  | chain incomplete |
| 10  | expired |

---

## Структура проєкту

```
├── src/
│   ├── server.js          # HTTP на net.createServer (порт 3000)
│   └── https-server.js    # HTTPS на tls.createServer (порт 3443)
├── certs/                 # .gitignore — не комітиться
│   ├── server.key
│   └── server.pem
├── .gitignore
└── README.md
```

## Що далі

Цей код — foundation для розуміння того, що Express/Fastify/NestJS роблять «під капотом». Навички з цього ДЗ (читання raw request, self-signed certs, verify error codes) напряму використовуються в Security hardening та mTLS (Лекція 27).
