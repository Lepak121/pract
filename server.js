/**
 * IT Service Boryslav - Full Backend Server & Database
 * Address: м. Борислав, вул. Д. Галицького, 34
 * Phone: +380503707095 | Email: bodik.b@gmail.com
 * 
 * Security:
 *  - Admin Login: admin12
 *  - Admin Password: Boryslav#Tech2024!Secure (or via process.env.ADMIN_PASSWORD)
 *  - Progressive Brute-Force Lockout:
 *      3 failed attempts -> 10 sec lockout
 *      3 failed attempts -> 30 sec lockout
 *      3 failed attempts -> 60 sec lockout
 *  - Client Registration & Accounts: ./data/users.json
 *  - Tickets Database: ./data/tickets.json
 *  - Uploaded Photos:  ./uploads/
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = process.env.PORT || 3000;
const ADMIN_LOGIN = process.env.ADMIN_LOGIN || 'admin12';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Boryslav#Tech2024!Secure';

const DATA_DIR = path.join(__dirname, 'data');
const UPLOADS_DIR = path.join(__dirname, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'tickets.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// ================= PROGRESSIVE BRUTE-FORCE LOCKOUT STATE =================
const adminSecurity = {
  failedAttempts: 0,
  lockLevel: 0, // 1 = 10s, 2 = 30s, 3+ = 60s
  lockedUntil: 0
};

function checkAdminLockout() {
  const now = Date.now();
  if (now < adminSecurity.lockedUntil) {
    const remainingSec = Math.ceil((adminSecurity.lockedUntil - now) / 1000);
    return { isLocked: true, remainingSec };
  }
  // If lockout time expired, reset failed counter for the next round of 3 attempts
  if (adminSecurity.lockedUntil > 0 && now >= adminSecurity.lockedUntil) {
    adminSecurity.failedAttempts = 0;
    adminSecurity.lockedUntil = 0;
  }
  return { isLocked: false, remainingSec: 0 };
}

function recordAdminFailedAttempt() {
  adminSecurity.failedAttempts++;
  
  if (adminSecurity.failedAttempts >= 3) {
    adminSecurity.lockLevel++;
    let lockDurationSec = 10;
    if (adminSecurity.lockLevel === 2) lockDurationSec = 30;
    if (adminSecurity.lockLevel >= 3) lockDurationSec = 60;

    adminSecurity.lockedUntil = Date.now() + (lockDurationSec * 1000);
    return {
      locked: true,
      retryAfter: lockDurationSec,
      message: `3 невірні спроби! Доступ заблоковано на ${lockDurationSec} секунд.`
    };
  }

  const remaining = 3 - adminSecurity.failedAttempts;
  return {
    locked: false,
    remainingAttempts: remaining,
    message: `Невірний пароль адміністратора. Залишилося спроб: ${remaining}`
  };
}

function resetAdminSecurity() {
  adminSecurity.failedAttempts = 0;
  adminSecurity.lockLevel = 0;
  adminSecurity.lockedUntil = 0;
}

// ================= CAPTCHA ("Я НЕ РОБОТ") STORE =================
const captchaChallenges = new Map(); // id -> { answer, expiresAt }
const verifiedCaptchas = new Map();  // token -> { expiresAt, usesLeft }

function cleanupCaptchas() {
  const now = Date.now();
  for (const [id, item] of captchaChallenges.entries()) {
    if (now > item.expiresAt) captchaChallenges.delete(id);
  }
  for (const [token, item] of verifiedCaptchas.entries()) {
    if (now > item.expiresAt || item.usesLeft <= 0) verifiedCaptchas.delete(token);
  }
}

function generateCaptchaChallenge() {
  cleanupCaptchas();
  const a = Math.floor(2 + Math.random() * 8); // 2..9
  const b = Math.floor(1 + Math.random() * 8); // 1..8
  const usePlus = Math.random() > 0.35 || a <= b;
  const answer = usePlus ? a + b : a - b;
  const question = usePlus ? `Скільки буде ${a} + ${b}?` : `Скільки буде ${a} − ${b}?`;

  const optionsSet = new Set([answer]);
  while (optionsSet.size < 3) {
    const offset = Math.floor(Math.random() * 5) - 2; // -2..+2
    const candidate = answer + (offset === 0 ? 3 : offset);
    if (candidate >= 0) optionsSet.add(candidate);
  }
  const options = Array.from(optionsSet).sort(() => Math.random() - 0.5);

  const id = crypto.randomBytes(8).toString('hex');
  captchaChallenges.set(id, { answer, expiresAt: Date.now() + 3 * 60 * 1000 });
  return { id, question, options };
}

function verifyCaptchaAnswer(id, answer) {
  cleanupCaptchas();
  const challenge = captchaChallenges.get(id);
  if (!challenge) return { ok: false, message: 'Термін дії перевірки вийшов. Спробуйте ще раз.' };

  captchaChallenges.delete(id);
  if (Number(answer) !== challenge.answer) {
    return { ok: false, message: 'Невірна відповідь. Спробуйте нове завдання.' };
  }

  const token = crypto.randomBytes(16).toString('hex');
  verifiedCaptchas.set(token, { expiresAt: Date.now() + 3 * 60 * 1000, usesLeft: 5 });
  return { ok: true, token };
}

function validateCaptchaToken(token, consumeAllOnSuccess = false) {
  cleanupCaptchas();
  if (!token || typeof token !== 'string') return false;
  const entry = verifiedCaptchas.get(token);
  if (!entry || Date.now() > entry.expiresAt || entry.usesLeft <= 0) {
    verifiedCaptchas.delete(token);
    return false;
  }
  if (consumeAllOnSuccess) {
    verifiedCaptchas.delete(token);
  } else {
    entry.usesLeft -= 1;
    if (entry.usesLeft <= 0) verifiedCaptchas.delete(token);
  }
  return true;
}

// ================= DATA LOADERS =================
function loadTicketsFromDisk() {
  try {
    if (fs.existsSync(DB_FILE)) {
      return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    }
  } catch (err) {
    console.error('Error reading tickets DB:', err);
  }
  return [];
}

function saveTicketsToDisk(tickets) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(tickets, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('Error saving tickets DB:', err);
    return false;
  }
}

function loadUsersFromDisk() {
  try {
    if (fs.existsSync(USERS_FILE)) {
      return JSON.parse(fs.readFileSync(USERS_FILE, 'utf8'));
    }
  } catch (err) {
    console.error('Error reading users DB:', err);
  }
  return [];
}

function saveUsersToDisk(users) {
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error('Error saving users DB:', err);
    return false;
  }
}

function saveBase64Image(dataUrl, prefix = 'photo') {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (dataUrl.startsWith('http://') || dataUrl.startsWith('https://') || dataUrl.startsWith('/uploads/')) {
    return dataUrl;
  }

  const matches = dataUrl.match(/^data:image\/([a-zA-Z0-9+]+);base64,(.+)$/);
  if (!matches || matches.length !== 3) return dataUrl;

  const ext = matches[1].replace('jpeg', 'jpg');
  const buffer = Buffer.from(matches[2], 'base64');
  const filename = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}.${ext}`;
  const filepath = path.join(UPLOADS_DIR, filename);

  try {
    fs.writeFileSync(filepath, buffer);
    return `/uploads/${filename}`;
  } catch (e) {
    console.error('Failed to write image file:', e);
    return dataUrl;
  }
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon'
};

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  });
  res.end(JSON.stringify(data));
}

function parseRequestBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
      if (body.length > 30 * 1024 * 1024) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        const parsed = body ? JSON.parse(body) : {};
        resolve(parsed);
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    return res.end();
  }

  const urlParts = req.url.split('?');
  const pathname = decodeURI(urlParts[0]);

  // ================= API ENDPOINTS =================

  // Status Check
  if (pathname === '/api/status' && req.method === 'GET') {
    const tickets = loadTicketsFromDisk();
    const users = loadUsersFromDisk();
    return sendJson(res, 200, {
      status: 'online',
      hostingReady: true,
      service: 'IT Сервіс Борислав',
      address: 'м. Борислав, вул. Д. Галицького, 34',
      phone: '+380503707095',
      ticketsCount: tickets.length,
      usersCount: users.length,
      bruteForceProtection: '3 спроби -> 10с, 30с, 60с блокування'
    });
  }

  // GET /api/auth/captcha - Generate "I'm not a robot" challenge
  if (pathname === '/api/auth/captcha' && req.method === 'GET') {
    const challenge = generateCaptchaChallenge();
    return sendJson(res, 200, { success: true, ...challenge });
  }

  // POST /api/auth/captcha/verify - Verify user answer and issue captchaToken
  if (pathname === '/api/auth/captcha/verify' && req.method === 'POST') {
    try {
      const { id, answer } = await parseRequestBody(req);
      const result = verifyCaptchaAnswer(id, answer);
      if (!result.ok) {
        return sendJson(res, 400, { success: false, message: result.message });
      }
      return sendJson(res, 200, { success: true, captchaToken: result.token });
    } catch (e) {
      return sendJson(res, 400, { success: false, message: 'Помилка перевірки капчі' });
    }
  }

  // POST /api/auth/register - CLIENT REGISTRATION
  if (pathname === '/api/auth/register' && req.method === 'POST') {
    try {
      const { name, phone, password, email } = await parseRequestBody(req);
      const cleanPhone = (phone || '').replace(/[^0-9]/g, '');
      const cleanName = (name || '').trim();
      const cleanPass = (password || '').trim();

      if (!cleanName || cleanPhone.length < 9 || !cleanPass) {
        return sendJson(res, 400, { success: false, message: 'Будь ласка, заповніть ім\'я, телефон та пароль' });
      }

      const users = loadUsersFromDisk();
      const existingUser = users.find(u => (u.phone || '').replace(/[^0-9]/g, '') === cleanPhone);

      if (existingUser) {
        return sendJson(res, 400, { success: false, message: 'Користувач із таким номером телефону вже зареєстрований. Увійдіть у свій кабінет.' });
      }

      const newUser = {
        id: 'USR-' + Math.floor(1000 + Math.random() * 9000),
        name: cleanName,
        phone: phone.trim(),
        email: (email || '').trim(),
        password: cleanPass,
        role: 'client',
        createdAt: new Date().toLocaleDateString('uk-UA')
      };

      users.push(newUser);
      saveUsersToDisk(users);

      console.log(`[USER REGISTRATION] Зареєстровано нового клієнта: ${newUser.name} (${newUser.phone})`);

      // Return sanitized user without password
      const { password: _, ...safeUser } = newUser;
      return sendJson(res, 201, { success: true, user: safeUser });
    } catch (err) {
      return sendJson(res, 400, { success: false, message: 'Помилка реєстрації' });
    }
  }

  // POST /api/auth/login - SECURE LOGIN WITH PROGRESSIVE ADMIN BRUTE-FORCE PROTECTION
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    try {
      const { login, password, captchaToken } = await parseRequestBody(req);
      const cleanLogin = (login || '').trim();
      const cleanPass = (password || '').trim();
      const isAdminAttempt = cleanLogin === ADMIN_LOGIN || (cleanLogin.toLowerCase() === 'bodik.b@gmail.com' && cleanPass === ADMIN_PASSWORD);

      if (isAdminAttempt) {
        // 1. Check if admin is currently locked out
        const lockoutStatus = checkAdminLockout();
        if (lockoutStatus.isLocked) {
          console.warn(`[AUTH BRUTE-FORCE] Спроба входу під час блокування! Залишилося ${lockoutStatus.remainingSec}с.`);
          return sendJson(res, 429, {
            success: false,
            locked: true,
            retryAfter: lockoutStatus.remainingSec,
            message: `Доступ заблоковано через помилкові спроби. Зачекайте ${lockoutStatus.remainingSec} сек.`
          });
        }

        // 2. Verify "I'm not a robot" CAPTCHA token
        if (!validateCaptchaToken(captchaToken, false)) {
          return sendJson(res, 400, {
            success: false,
            captchaRequired: true,
            message: 'Будь ласка, пройдіть перевірку «Я не робот».'
          });
        }

        // 3. Validate admin credentials
        if ((cleanLogin === ADMIN_LOGIN || cleanLogin === 'bodik.b@gmail.com') && cleanPass === ADMIN_PASSWORD) {
          resetAdminSecurity();
          verifiedCaptchas.delete(captchaToken);
          console.log(`[AUTH] Успішний вхід адміністратора (${cleanLogin})`);
          return sendJson(res, 200, {
            success: true,
            user: {
              role: 'admin',
              name: 'Адміністратор IT-Сервісу',
              login: cleanLogin,
              email: 'bodik.b@gmail.com',
              phone: '+380503707095'
            }
          });
        }

        // 3. Failed admin attempt -> Apply progressive lockout
        const lockResult = recordAdminFailedAttempt();
        console.warn(`[AUTH FAILED] Невдалий вхід адміна (${cleanLogin}). Невдалих спроб: ${adminSecurity.failedAttempts}. Блокування: ${lockResult.locked ? lockResult.retryAfter + 'с' : 'ні'}`);

        if (lockResult.locked) {
          return sendJson(res, 429, {
            success: false,
            locked: true,
            retryAfter: lockResult.retryAfter,
            message: lockResult.message
          });
        } else {
          return sendJson(res, 401, {
            success: false,
            locked: false,
            remainingAttempts: lockResult.remainingAttempts,
            message: lockResult.message
          });
        }

      } else {
        // Verify "I'm not a robot" CAPTCHA token for client login
        if (!validateCaptchaToken(captchaToken, false)) {
          return sendJson(res, 400, {
            success: false,
            captchaRequired: true,
            message: 'Будь ласка, пройдіть перевірку «Я не робот».'
          });
        }

        // Client Login against data/users.json
        const cleanPhone = cleanLogin.replace(/[^0-9]/g, '');
        const users = loadUsersFromDisk();
        const user = users.find(u => {
          const uPhone = (u.phone || '').replace(/[^0-9]/g, '');
          const uEmail = (u.email || '').toLowerCase();
          return (cleanPhone && uPhone === cleanPhone) || (cleanLogin.includes('@') && uEmail === cleanLogin.toLowerCase());
        });

        if (!user || user.password !== cleanPass) {
          return sendJson(res, 401, { success: false, message: 'Невірний номер телефону або пароль. Перевірте дані або зареєструйтесь.' });
        }

        verifiedCaptchas.delete(captchaToken);
        const { password: _, ...safeUser } = user;
        console.log(`[AUTH] Успішний вхід клієнта: ${safeUser.name} (${safeUser.phone})`);
        return sendJson(res, 200, { success: true, user: safeUser });
      }

    } catch (e) {
      return sendJson(res, 400, { success: false, message: 'Помилка авторизації' });
    }
  }

  // GET /api/tickets
  if (pathname === '/api/tickets' && req.method === 'GET') {
    const tickets = loadTicketsFromDisk();
    return sendJson(res, 200, tickets);
  }

  // POST /api/tickets - Create ticket
  if (pathname === '/api/tickets' && req.method === 'POST') {
    try {
      const data = await parseRequestBody(req);
      const tickets = loadTicketsFromDisk();

      const savedPhotos = [];
      if (Array.isArray(data.clientPhotos)) {
        for (const photo of data.clientPhotos) {
          const savedUrl = saveBase64Image(photo, 'client');
          if (savedUrl) savedPhotos.push(savedUrl);
        }
      }

      const randomId = 'TCK-' + Math.floor(1000 + Math.random() * 9000);
      const now = new Date();
      const dateFormatted = `${now.getDate().toString().padStart(2, '0')}.${(now.getMonth() + 1).toString().padStart(2, '0')}.${now.getFullYear()} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

      const newTicket = {
        id: data.id || randomId,
        clientName: data.clientName || 'Не вказано',
        clientPhone: data.clientPhone || '',
        clientEmail: data.clientEmail || '',
        deviceType: data.deviceType || 'Техніка',
        deviceModel: data.deviceModel || 'Не вказано',
        problem: data.problem || '',
        status: data.status || 'diagnostic',
        statusText: data.statusText || 'Прийнято на діагностику',
        estimatedCost: data.estimatedCost || 'Розраховується після діагностики',
        createdAt: data.createdAt || dateFormatted,
        technicianNote: data.technicianNote || 'Заявку зареєстровано в особистому кабінеті. Очікується пристрій у сервісному центрі (вул. Д. Галицького, 34).',
        clientPhotos: savedPhotos,
        adminPhotos: []
      };

      tickets.unshift(newTicket);
      saveTicketsToDisk(tickets);

      console.log(`[+] Створено нову заявку: ${newTicket.id} від ${newTicket.clientName} (${newTicket.clientPhone})`);
      return sendJson(res, 201, { success: true, ticket: newTicket });
    } catch (err) {
      return sendJson(res, 400, { error: 'Помилка створення заявки', details: err.message });
    }
  }

  // PUT /api/tickets/:id
  if (pathname.startsWith('/api/tickets/') && req.method === 'PUT') {
    const ticketId = pathname.replace('/api/tickets/', '').trim();
    try {
      const data = await parseRequestBody(req);
      const tickets = loadTicketsFromDisk();
      const idx = tickets.findIndex(t => t.id === ticketId);

      if (idx === -1) return sendJson(res, 404, { error: 'Квитанцію не знайдено' });

      let adminPhotos = tickets[idx].adminPhotos || [];
      if (Array.isArray(data.adminPhotos)) {
        adminPhotos = data.adminPhotos.map(photo => saveBase64Image(photo, 'admin'));
      }

      tickets[idx] = {
        ...tickets[idx],
        status: data.status !== undefined ? data.status : tickets[idx].status,
        statusText: data.statusText !== undefined ? data.statusText : tickets[idx].statusText,
        estimatedCost: data.estimatedCost !== undefined ? data.estimatedCost : tickets[idx].estimatedCost,
        technicianNote: data.technicianNote !== undefined ? data.technicianNote : tickets[idx].technicianNote,
        adminPhotos: adminPhotos
      };

      saveTicketsToDisk(tickets);
      return sendJson(res, 200, { success: true, ticket: tickets[idx] });
    } catch (err) {
      return sendJson(res, 400, { error: 'Помилка оновлення квитанції' });
    }
  }

  // DELETE /api/tickets/:id
  if (pathname.startsWith('/api/tickets/') && req.method === 'DELETE') {
    const ticketId = pathname.replace('/api/tickets/', '').trim();
    const tickets = loadTicketsFromDisk();
    const filtered = tickets.filter(t => t.id !== ticketId);
    if (filtered.length === tickets.length) return sendJson(res, 404, { error: 'Квитанцію не знайдено' });
    saveTicketsToDisk(filtered);
    return sendJson(res, 200, { success: true });
  }

  // Static files & photo serving
  let reqFile = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.join(__dirname, reqFile);

  if (!filePath.startsWith(__dirname)) {
    res.writeHead(403);
    return res.end('Access denied');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';

  fs.readFile(filePath, (err, content) => {
    if (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<h1>404 Не знайдено</h1><p>Файл ${pathname} не знайдено.</p><a href="/">На головну</a>`);
      } else {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`Помилка сервера: ${err.code}`);
      }
    } else {
      res.writeHead(200, {
        'Content-Type': contentType,
        'Access-Control-Allow-Origin': '*'
      });
      res.end(content);
    }
  });
});

server.listen(PORT, () => {
  console.log(`=======================================================`);
  console.log(`🚀 IT СЕРВІС БОРИСЛАВ - СЕРВЕР АКТИВНИЙ`);
  console.log(`🔐 Адміністратор: ${ADMIN_LOGIN}`);
  console.log(`🛡️ Захист від підбору пароля: 3 спроби -> 10с, 30с, 60с`);
  console.log(`👥 База клієнтів: ${USERS_FILE}`);
  console.log(`💾 База заявок: ${DB_FILE}`);
  console.log(`📸 Фотографії: ${UPLOADS_DIR}`);
  console.log(`🌐 Сайт: http://localhost:${PORT}`);
  console.log(`=======================================================`);
});
