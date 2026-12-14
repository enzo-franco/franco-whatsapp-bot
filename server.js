const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const QRCode = require('qrcode');
const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const { TIME_ZONE, localDate, scheduledDate } = require('./scheduler');
const { WEEKDAYS, DEFAULT_WEEKDAY_MESSAGES, messageForDate } = require('./messages');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const VERSION_FILE = path.join(ROOT, '.bot-version');
const APP_VERSION = fs.existsSync(VERSION_FILE) ? fs.readFileSync(VERSION_FILE, 'utf8').trim() : '';
const SETTINGS_FILE = path.join(DATA_DIR, 'settings.json');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const LOG_FILE = path.join(DATA_DIR, 'connection.log');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const MAX_FILES = 10;
const MAX_UPLOAD_BYTES = 100 * 1024 * 1024;
const MAX_SINGLE_FILE_BYTES = 20 * 1024 * 1024;
const LARGE_MEDIA_THRESHOLD = 16 * 1024 * 1024;
const DEFAULT_MESSAGE = 'Bom dia! Espero que estejam bem. Gostaria de saber se desejam fazer algum pedido hoje. Fico à disposição para ajudar.';
const PORT = Number(process.env.PORT || 3000);
const INITIALIZATION_ATTEMPTS = 3;
const INITIALIZATION_RETRY_MS = 5000;
const NEW_LOGIN_WAIT_MS = 30 * 60 * 1000;
const PINNED_WEB_VERSION = '2.3000.1055852612';

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

function logEvent(event, error) {
  const detail = error ? `: ${error.stack || error.message || String(error)}` : '';
  fs.appendFileSync(LOG_FILE, `${new Date().toISOString()} ${event}${detail}\n`);
}

process.on('uncaughtException', error => { logEvent('uncaughtException', error); process.exit(1); });
process.on('unhandledRejection', error => { logEvent('unhandledRejection', error); process.exit(1); });

function readJson(file, fallback) {
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeJson(file, value) {
  const tempFile = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tempFile, JSON.stringify(value, null, 2), { mode: 0o600 });
  fs.renameSync(tempFile, file);
}

let settings = readJson(SETTINGS_FILE, {
  message: DEFAULT_MESSAGE,
  weekdayMessages: DEFAULT_WEEKDAY_MESSAGES,
  selectedGroupIds: [],
  enabled: false
});
if (!settings.weekdayMessages) {
  settings.weekdayMessages = { ...DEFAULT_WEEKDAY_MESSAGES };
  writeJson(SETTINGS_FILE, settings);
}
// O painel agora envia somente sob comando explícito do usuário.
if (settings.enabled) {
  settings.enabled = false;
  writeJson(SETTINGS_FILE, settings);
}
let history = readJson(HISTORY_FILE, []);
if (!Array.isArray(history)) throw new Error('Histórico inválido em data/history.json');

let connection = 'connecting';
let phase = 'starting';
let qrDataUrl = null;
let connectionError = null;
let groups = [];
let sending = false;
let testSending = false;
let disconnecting = false;
let readyInProgress = false;
let recovering = false;
const uploadedFiles = new Map();

function releaseUploads(ids) {
  for (const id of ids) {
    const file = uploadedFiles.get(id);
    if (!file) continue;
    uploadedFiles.delete(id);
    fs.rmSync(file.path, { force: true });
  }
}

setInterval(() => {
  const expired = [...uploadedFiles].filter(([, file]) => Date.now() - file.createdAt > 60 * 60 * 1000).map(([id]) => id);
  releaseUploads(expired);
}, 15 * 60 * 1000).unref();

async function receiveUpload(req) {
  const filename = decodeURIComponent(String(req.headers['x-file-name'] || ''));
  const mimetype = String(req.headers['x-file-type'] || 'application/octet-stream');
  if (!filename || filename.length > 180 || /[\\/\0]/.test(filename) || !/^[\w.+-]+\/[\w.+-]+$/.test(mimetype)) throw new Error('Arquivo inválido.');
  if (Number(req.headers['content-length']) > MAX_SINGLE_FILE_BYTES) throw new Error('Cada arquivo deve ter no máximo 20 MB. Use uma versão reduzida do PDF.');
  const id = crypto.randomUUID();
  const filePath = path.join(UPLOAD_DIR, id);
  let size = 0;
  const limiter = new Transform({
    transform(chunk, encoding, callback) {
      size += chunk.length;
      callback(size > MAX_SINGLE_FILE_BYTES ? new Error('Cada arquivo deve ter no máximo 20 MB. Use uma versão reduzida do PDF.') : null, chunk);
    }
  });
  try { await pipeline(req, limiter, fs.createWriteStream(filePath, { flags: 'wx', mode: 0o600 })); }
  catch (error) { fs.rmSync(filePath, { force: true }); throw error; }
  if (!size) { fs.rmSync(filePath, { force: true }); throw new Error('O arquivo está vazio.'); }
  uploadedFiles.set(id, { path: filePath, filename, mimetype, size, createdAt: Date.now() });
  return id;
}

// Pass large documents through Puppeteer in small base64 chunks. Passing the
// whole document in one page.evaluate call closes the browser control channel.
const MEDIA_CHUNK_BYTES = 3 * 1024 * 1024;

async function discardStagedMedia(page, key) {
  try { await page.evaluate(id => window.__francoMediaChunks?.delete(id), key); }
  catch { /* The page may already have navigated or closed. */ }
}

async function stageLargeMedia(page, filePath) {
  const key = crypto.randomUUID();
  await page.evaluate(id => {
    window.__francoMediaChunks ||= new Map();
    window.__francoMediaChunks.set(id, []);
  }, key);
  let handle;
  try {
    handle = await fs.promises.open(filePath, 'r');
    const { size } = await handle.stat();
    const buffer = Buffer.allocUnsafe(MEDIA_CHUNK_BYTES);
    let position = 0;
    while (position < size) {
      const length = Math.min(buffer.length, size - position);
      let filled = 0;
      while (filled < length) {
        const { bytesRead } = await handle.read(buffer, filled, length - filled, position + filled);
        if (!bytesRead) throw new Error('Não foi possível ler o arquivo completo.');
        filled += bytesRead;
      }
      position += length;
      const chunk = buffer.subarray(0, length).toString('base64');
      await page.evaluate((id, part) => {
        const parts = window.__francoMediaChunks?.get(id);
        if (!parts) throw new Error('Transferência do arquivo interrompida.');
        parts.push(part);
      }, key, chunk);
    }
    if (!position) throw new Error('O arquivo está vazio.');
    await page.evaluate(id => {
      const parts = window.__francoMediaChunks?.get(id);
      if (!parts) throw new Error('Transferência do arquivo interrompida.');
      window.__francoMediaChunks.set(id, parts.join(''));
    }, key);
    return key;
  } catch (error) {
    await discardStagedMedia(page, key);
    throw error;
  } finally {
    await handle?.close();
  }
}

async function sendLargeMedia(page, groupId, file, caption) {
  if (!file.stagedKey) file.stagedKey = await stageLargeMedia(page, file.path);
  const sent = await page.evaluate(async (id, chatId, info, text) => {
    const data = window.__francoMediaChunks?.get(id);
    if (typeof data !== 'string') throw new Error('Transferência do arquivo interrompida.');
    const chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
    if (!chat) throw new Error('Grupo indisponível para envio.');
    const media = {
      mimetype: info.mimetype,
      filename: info.filename,
      filesize: info.size,
      data
    };
    return Boolean(await window.WWebJS.sendMessage(chat, '', {
      media,
      caption: text,
      isCaptionByUser: Boolean(text),
      sendMediaAsDocument: info.mimetype === 'application/pdf',
      waitUntilMsgSent: true
    }));
  }, file.stagedKey, groupId, { filename: file.filename, mimetype: file.mimetype, size: file.size }, caption);
  if (!sent) throw new Error('O WhatsApp não confirmou o envio do arquivo.');
}

// Por padrão, deixa o Puppeteer usar o Chromium compatível que ele próprio
// instalou. O Chrome do sistema pode ser atualizado independentemente e
// passar a encerrar o processo inicial durante a abertura, fazendo o
// Puppeteer perder o controle do navegador. CHROME_PATH continua disponível
// como substituição explícita, caso seja necessário no futuro.
const browserPath = process.env.CHROME_PATH;

const client = new Client({
  authStrategy: new LocalAuth({ dataPath: path.join(ROOT, '.wwebjs_auth') }),
  authTimeoutMs: 10 * 60 * 1000,
  // A página de login mais recente do WhatsApp não expõe os módulos internos
  // necessários ao whatsapp-web.js. Esta é a última versão já armazenada
  // localmente que autenticou e ficou pronta com sucesso neste computador.
  webVersion: PINNED_WEB_VERSION,
  webVersionCache: {
    type: 'local',
    path: path.join(ROOT, '.wwebjs_cache'),
    // A clean installation does not have the local HTML snapshot yet.
    // Let whatsapp-web.js use the live WhatsApp Web page and cache it locally.
    strict: false
  },
  puppeteer: {
    headless: true,
    ...(browserPath ? { executablePath: browserPath } : {})
  }
});

async function refreshGroups() {
  if (connection !== 'ready') throw new Error('Conecte o WhatsApp para carregar os grupos.');
  // Conversas de grupos abandonados podem continuar no histórico do WhatsApp Web.
  // Confirme a participação atual antes de oferecer um grupo para envio.
  const chats = await client.pupPage.evaluate(async () => {
    const collections = window.require('WAWebCollections');
    const metadataCollection = collections.GroupMetadata || collections.WAWebGroupMetadataCollection;
    if (!metadataCollection?.update) throw new Error('Metadados dos grupos indisponíveis.');
    const me = window.require('WAWebUserPrefsMeUser');
    const serializeId = wid => typeof wid === 'string' ? wid :
      wid?._serialized || wid?.$1 || (wid?.user && wid?.server ? `${wid.user}@${wid.server}` : null);
    const ownIds = new Set([me.getMaybeMePnUser(), me.getMaybeMeLidUser()].map(serializeId).filter(Boolean));
    if (!ownIds.size) throw new Error('Não foi possível identificar a conta conectada.');
    const toPn = window.require('WAWebLidMigrationUtils').toPn;
    const createWid = window.require('WAWebWidFactory').createWid;
    const models = collections.Chat.getModelsArray();
    const results = await Promise.all(models.map(async chat => {
      const wid = chat.id;
      const id = wid?._serialized || wid?.id ||
        (wid?.user && wid?.server ? `${wid.user}@${wid.server}` : String(wid));
      if (typeof id !== 'string' || !id.endsWith('@g.us') || !chat.groupMetadata) return null;
      try { await metadataCollection.update(createWid(id)); }
      catch { return null; }
      const metadata = chat.groupMetadata;
      const participants = metadata?.participants?.getModelsArray?.() || metadata?.serialize?.().participants;
      if (!Array.isArray(participants)) return null;
      const isMember = participants.some(participant => {
        const participantId = participant.id;
        if (ownIds.has(serializeId(participantId))) return true;
        try { return ownIds.has(serializeId(toPn(participantId))); }
        catch { return false; }
      });
      if (!isMember) return null;
      return {
        id,
        name: chat.formattedTitle || chat.name || 'Grupo sem nome',
        isReadOnly: Boolean(metadata.announce)
      };
    }));
    return results.filter(Boolean);
  });
  groups = chats
    .filter(chat => !chat.isReadOnly)
    .map(chat => ({ id: chat.id, name: chat.name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  if (groups.length && connectionError?.startsWith('Falha ao carregar grupos:')) connectionError = null;
  return groups;
}

function saveHistory(entry) {
  const index = entry.kind === 'test' ? -1 : history.findIndex(item => (item.kind || 'scheduled') === (entry.kind || 'scheduled') && item.date === entry.date && item.groupId === entry.groupId);
  if (index >= 0) history[index] = entry;
  else history.unshift(entry);
  history = history.slice(0, 500);
  writeJson(HISTORY_FILE, history);
}

async function runScheduledSend(now = new Date()) {
  if (sending || connection !== 'ready' || !settings.enabled) return;
  const date = scheduledDate(now);
  if (!date) return;

  sending = true;
  try {
    const { selectedGroupIds } = settings;
    const message = messageForDate(date, settings.weekdayMessages);
    for (const groupId of selectedGroupIds) {
      if (history.some(item => item.kind !== 'test' && item.date === date && item.groupId === groupId)) continue;
      const groupName = groups.find(group => group.id === groupId)?.name || groupId;
      const entry = { date, groupId, groupName, status: 'iniciando', at: new Date().toISOString() };
      // Persiste antes do envio: após uma queda, não haverá repetição automática incerta.
      saveHistory(entry);
      try {
        if (!groups.some(group => group.id === groupId)) throw new Error('Grupo indisponível para envio.');
        await client.sendMessage(groupId, message, { waitUntilMsgSent: true, sendSeen: false, linkPreview: false });
        entry.status = 'enviado';
      } catch (error) {
        entry.status = 'falhou';
        entry.error = error.message;
      }
      entry.at = new Date().toISOString();
      saveHistory(entry);
    }
  } finally {
    sending = false;
  }
}

async function runManualSend() {
  if (connection !== 'ready') throw new Error('O WhatsApp precisa estar conectado.');
  if (sending || testSending) throw new Error('Já existe um envio em andamento.');
  if (!settings.selectedGroupIds.length) throw new Error('Nenhum grupo foi selecionado.');
  const date = localDate(new Date());
  const message = messageForDate(date, settings.weekdayMessages);
  const { selectedGroupIds } = settings;
  sending = true;
  const result = { sent: 0, failed: 0, skipped: 0 };
  try {
    for (const groupId of selectedGroupIds) {
      if (history.some(item => item.kind === 'manual' && item.date === date && item.groupId === groupId)) {
        result.skipped++;
        continue;
      }
      const groupName = groups.find(group => group.id === groupId)?.name || groupId;
      const entry = { kind: 'manual', date, groupId, groupName, status: 'iniciando', at: new Date().toISOString() };
      // Marca antes do envio para evitar repetir uma mensagem após uma interrupção.
      saveHistory(entry);
      try {
        if (!groups.some(group => group.id === groupId)) throw new Error('Grupo indisponível para envio.');
        await client.sendMessage(groupId, message, { waitUntilMsgSent: true, sendSeen: false, linkPreview: false });
        entry.status = 'enviado';
        result.sent++;
      } catch (error) {
        entry.status = 'falhou';
        entry.error = error.message;
        result.failed++;
      }
      entry.at = new Date().toISOString();
      saveHistory(entry);
    }
  } finally {
    sending = false;
  }
  return result;
}

client.on('qr', async qr => {
  logEvent('qr');
  connection = 'qr';
  phase = 'waiting-for-qr';
  connectionError = null;
  try { qrDataUrl = await QRCode.toDataURL(qr, { margin: 2, width: 320 }); }
  catch (error) { connectionError = error.message; }
});
client.on('authenticated', () => { logEvent('authenticated'); connection = 'connecting'; phase = 'authenticated'; qrDataUrl = null; });
let emptyGroupRetryTimer;
function retryEmptyGroups(attempt = 0) {
  if (attempt >= 3 || connection !== 'ready' || groups.length) return;
  clearTimeout(emptyGroupRetryTimer);
  emptyGroupRetryTimer = setTimeout(async () => {
    if (connection !== 'ready' || groups.length) return;
    try { await refreshGroups(); }
    catch (error) { logEvent('group retry failed', error); connectionError = `Falha ao carregar grupos: ${error.message}`; }
    retryEmptyGroups(attempt + 1);
  }, [10000, 30000, 60000][attempt]);
}
async function markReady(source) {
  if (connection === 'ready' || readyInProgress) return;
  readyInProgress = true;
  logEvent(source);
  connection = 'ready';
  phase = 'ready';
  qrDataUrl = null;
  connectionError = null;
  try { await refreshGroups(); }
  catch (error) { logEvent('refreshGroups failed', error); connectionError = `Falha ao carregar grupos: ${error.message}`; }
  readyInProgress = false;
  retryEmptyGroups();
}
client.on('ready', () => { markReady('ready event').catch(error => { logEvent('markReady failed', error); readyInProgress = false; }); });
let groupRefreshTimer;
function scheduleGroupRefresh() {
  clearTimeout(groupRefreshTimer);
  groupRefreshTimer = setTimeout(() => {
    if (connection === 'ready') refreshGroups().catch(error => logEvent('group event refresh failed', error));
  }, 1500);
}
client.on('group_join', scheduleGroupRefresh);
client.on('group_leave', scheduleGroupRefresh);
client.on('auth_failure', message => { logEvent('auth_failure', message); connection = 'error'; phase = 'auth-failure'; connectionError = message; });
client.on('disconnected', reason => { logEvent('disconnected', reason); connection = 'disconnected'; phase = 'disconnected'; connectionError = String(reason); groups = []; });

async function captureNewLoginQr() {
  if (!client.pupPage || !['connecting', 'qr'].includes(connection)) return;
  try {
    const dataUrl = await client.pupPage.evaluate(() => {
      const canvas = document.querySelector('canvas[aria-label*="QR code" i]');
      return canvas?.toDataURL('image/png') || null;
    });
    if (!dataUrl) return;
    if (connection !== 'qr') logEvent('qr from new login page');
    connection = 'qr';
    phase = 'waiting-for-qr';
    connectionError = null;
    qrDataUrl = dataUrl;
  } catch (error) {
    // A navegação durante o pareamento pode destruir o contexto entre leituras.
    if (!/context|frame|target/i.test(error.message)) logEvent('new login qr capture failed', error);
  }
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function continueAfterLoginPageRefresh(firstError) {
  const deadline = Date.now() + NEW_LOGIN_WAIT_MS;
  let error = firstError;
  while (Date.now() < deadline) {
    const browserConnected = client.pupBrowser?.isConnected?.();
    const navigationError = /Waiting failed|context|frame|target|navigation/i.test(error.message);
    if (!browserConnected || !client.pupPage || !navigationError) throw error;

    logEvent('login page refreshed while waiting for qr', error);
    await wait(1500);
    try {
      await client.inject();
      return;
    } catch (nextError) {
      error = nextError;
    }
  }
  throw new Error('Tempo para conectar o WhatsApp esgotado. Atualize o QR Code e tente novamente.');
}

async function stopBotBrowser() {
  // A aba pode perder a conexão com o Puppeteer enquanto o processo do Chrome
  // continua vivo e mantém a pasta da sessão bloqueada.
  const browserProcess = client.pupBrowser?.process?.();
  try { await client.destroy(); }
  catch (error) { logEvent('browser cleanup failed', error); }
  if (!browserProcess) return;
  const isRunning = () => browserProcess.exitCode === null && browserProcess.signalCode === null;
  const waitForExit = () => isRunning() ? Promise.race([
    new Promise(resolve => browserProcess.once('exit', resolve)),
    wait(3000)
  ]) : Promise.resolve();
  await waitForExit();
  if (isRunning()) {
    logEvent('stopping orphaned WhatsApp browser');
    browserProcess.kill('SIGKILL');
    await waitForExit();
  }
}

async function initializeClient() {
  for (let attempt = 1; attempt <= INITIALIZATION_ATTEMPTS; attempt++) {
    connection = 'connecting';
    phase = attempt === 1 ? 'starting' : 'retrying';
    connectionError = null;
    try {
      await client.initialize();
      return;
    } catch (error) {
      try {
        await continueAfterLoginPageRefresh(error);
        return;
      } catch (recoveryError) {
        error = recoveryError;
      }
      logEvent(`initialize failed (${attempt}/${INITIALIZATION_ATTEMPTS})`, error);
      await stopBotBrowser();

      if (attempt === INITIALIZATION_ATTEMPTS) {
        connection = 'error';
        phase = 'initialize-failed';
        connectionError = error.message;
        return;
      }
      connectionError = `Falha temporária ao iniciar. Nova tentativa ${attempt + 1}/${INITIALIZATION_ATTEMPTS} em andamento.`;
      await wait(INITIALIZATION_RETRY_MS);
    }
  }
}

function isSessionFailure(error) {
  return /detached Frame|Execution context was destroyed|Target closed|Session closed|Transferência do arquivo interrompida|Runtime\.callFunctionOn timed out/i.test(error.message);
}

function recoverWhatsAppSession(error) {
  if (recovering) return;
  recovering = true;
  connection = 'connecting';
  phase = 'recovering';
  connectionError = 'A sessão do WhatsApp foi interrompida. Reconectando automaticamente.';
  logEvent('recovering WhatsApp session after send failure', error);
  setTimeout(async () => {
    try {
      await stopBotBrowser();
      await initializeClient();
    } catch (recoveryError) {
      logEvent('WhatsApp session recovery failed', recoveryError);
      connection = 'error';
      phase = 'recovery-failed';
      connectionError = recoveryError.message;
    } finally {
      recovering = false;
    }
  }, 200);
}

function json(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function bodyJson(req) {
  let text = '';
  for await (const chunk of req) {
    text += chunk;
    if (text.length > 22_000_000) throw new Error('Os arquivos excedem o limite de 16 MB por envio.');
  }
  return JSON.parse(text);
}

const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/icon.svg': ['icon.svg', 'image/svg+xml'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/pdf-optimize.mjs': ['pdf-optimize.mjs', 'text/javascript; charset=utf-8'],
  '/vendor/pdfjs.min.mjs': ['vendor/pdfjs.min.mjs', 'text/javascript; charset=utf-8'],
  '/vendor/pdfjs.worker.min.mjs': ['vendor/pdfjs.worker.min.mjs', 'text/javascript; charset=utf-8'],
  '/vendor/pdf-lib.min.js': ['vendor/pdf-lib.min.js', 'text/javascript; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/compose.css': ['compose.css', 'text/css; charset=utf-8'],
  '/test.css': ['test.css', 'text/css; charset=utf-8'],
  '/weekdays.css': ['weekdays.css', 'text/css; charset=utf-8']
};

const server = http.createServer(async (req, res) => {
  const pathname = new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname;
  const origin = req.headers.origin;
  if (origin && origin !== `http://127.0.0.1:${PORT}` && origin !== `http://localhost:${PORT}`) {
    return json(res, 403, { error: 'Origem não permitida.' });
  }
  try {
    if (req.method === 'GET' && pathname === '/api/state') {
      return json(res, 200, { appVersion: APP_VERSION, features: { whatsappDisconnect: true }, connection, connectionError, qrDataUrl, groups, settings, history: history.slice(0, 30), timeZone: TIME_ZONE });
    }
    if (req.method === 'GET' && pathname === '/api/diagnostics') {
      const page = client.pupPage;
      let browser = null;
      if (page) {
        try {
          browser = await page.evaluate(() => ({
            readyState: document.readyState,
            hasWWebJS: Boolean(window.WWebJS),
            hasWhatsAppCollections: Boolean(window.require?.('WAWebCollections')),
            socketState: window.require?.('WAWebSocketModel')?.Socket?.state,
            hasSynced: window.require?.('WAWebSocketModel')?.Socket?.hasSynced,
            bodyLength: document.body?.innerText?.length || 0
          }));
        } catch (error) { browser = { error: error.message }; }
      }
      return json(res, 200, { connection, phase, pagePresent: Boolean(page), browser });
    }
    if (req.method === 'POST' && pathname === '/api/whatsapp/disconnect') {
      if (sending || testSending || disconnecting) throw new Error('Aguarde o envio atual terminar antes de desconectar.');
      if (connection !== 'ready') throw new Error('O WhatsApp não está conectado.');
      disconnecting = true;
      connection = 'connecting';
      phase = 'manual-disconnect';
      connectionError = null;
      qrDataUrl = null;
      groups = [];
      try {
        await client.logout();
        await initializeClient();
        return json(res, 200, { connection, phase });
      } catch (error) {
        connection = 'error';
        phase = 'manual-disconnect-failed';
        connectionError = error.message;
        logEvent('manual WhatsApp disconnect failed', error);
        throw error;
      } finally {
        disconnecting = false;
      }
    }
    if (req.method === 'POST' && pathname === '/api/groups/refresh') {
      return json(res, 200, { groups: await refreshGroups() });
    }
    if (req.method === 'POST' && pathname === '/api/uploads') {
      if (connection !== 'ready') throw new Error('O WhatsApp precisa estar conectado.');
      return json(res, 200, { id: await receiveUpload(req) });
    }
    if (req.method === 'DELETE' && pathname === '/api/uploads') {
      const input = await bodyJson(req);
      if (!Array.isArray(input.ids)) throw new Error('Anexos inválidos.');
      releaseUploads(input.ids);
      return json(res, 200, { ok: true });
    }
    if (req.method === 'POST' && pathname === '/api/send') {
      if (connection !== 'ready') throw new Error('O WhatsApp precisa estar conectado.');
      if (sending || testSending) throw new Error('Já existe um envio em andamento.');
      try {
        if (!await client.pupPage.evaluate(() => Boolean(window.WWebJS?.sendMessage))) throw new Error('O WhatsApp ainda está carregando. Aguarde e tente novamente.');
      } catch (error) {
        if (isSessionFailure(error)) {
          recoverWhatsAppSession(error);
          throw new Error('A sessão do WhatsApp foi interrompida e está reconectando. Confira os envios anteriores antes de tentar novamente.');
        }
        throw error;
      }
      const input = await bodyJson(req);
      const message = String(input.message || '').trim();
      const attachments = Array.isArray(input.attachments) ? input.attachments : [];
      const uploadIds = Array.isArray(input.uploadIds) ? input.uploadIds : [];
      if (new Set(uploadIds).size !== uploadIds.length || uploadIds.some(id => typeof id !== 'string' || !uploadedFiles.has(id))) throw new Error('Anexos inválidos. Anexe os arquivos novamente.');
      const uploads = uploadIds.map(id => uploadedFiles.get(id));
      const groupIds = input.groupIds;
      if (!message && !attachments.length && !uploads.length) throw new Error('Escreva uma mensagem ou anexe ao menos um arquivo.');
      if (!Array.isArray(groupIds) || !groupIds.length) throw new Error('Selecione pelo menos um grupo.');
      if (new Set(groupIds).size !== groupIds.length || groupIds.some(id => !groups.some(group => group.id === id))) throw new Error('Atualize os grupos e selecione grupos válidos.');
      if (message.length > 4000) throw new Error('A mensagem deve ter no máximo 4.000 caracteres.');
      const totalBytes = attachments.reduce((sum, item) => sum + Math.ceil(String(item.data || '').length * 3 / 4), 0) + uploads.reduce((sum, file) => sum + file.size, 0);
      if (attachments.length + uploads.length > MAX_FILES || totalBytes > MAX_UPLOAD_BYTES) throw new Error('Anexe até 10 arquivos, com no máximo 100 MB no total.');
      if (attachments.some(item => Math.ceil(String(item.data || '').length * 3 / 4) > MAX_SINGLE_FILE_BYTES) || uploads.some(file => file.size > MAX_SINGLE_FILE_BYTES)) throw new Error('Cada arquivo deve ter no máximo 20 MB. Use uma versão reduzida do PDF.');
      const media = attachments.map(item => {
        if (!/^[\w.+-]+\/[\w.+-]+$/.test(item.mimetype || '') || !item.filename || item.filename.length > 180 || /[\\/\0]/.test(item.filename)) throw new Error('Arquivo inválido.');
        return new MessageMedia(item.mimetype, item.data, item.filename);
      });
      for (const file of uploads) {
        if (file.size > LARGE_MEDIA_THRESHOLD) media.push({ largeFile: file });
        else {
          const item = MessageMedia.fromFilePath(file.path);
          item.filename = file.filename;
          item.mimetype = file.mimetype;
          media.push(item);
        }
      }
      const filenames = [...attachments.map(file => file.filename), ...uploads.map(file => file.filename)];
      sending = true;
      const result = { sent: 0, failed: 0, uncertain: 0, skipped: 0, interrupted: false };
      try {
        for (const groupId of groupIds) {
          const group = groups.find(item => item.id === groupId);
          const entry = { kind: 'manual', date: localDate(new Date()), groupId, groupName: group.name, status: 'iniciando', at: new Date().toISOString(), message: message.slice(0, 300), files: filenames };
          saveHistory(entry);
          try {
            if (media.length) {
              for (let i = 0; i < media.length; i++) {
                if (media[i].largeFile) await sendLargeMedia(client.pupPage, groupId, media[i].largeFile, i === 0 ? message : '');
                else {
                  const sent = await client.sendMessage(groupId, media[i], { caption: i === 0 ? message : '', waitUntilMsgSent: true, sendSeen: false });
                  if (!sent) throw new Error('O WhatsApp não confirmou o envio do arquivo.');
                }
              }
            } else await client.sendMessage(groupId, message, { waitUntilMsgSent: true, sendSeen: false, linkPreview: false });
            entry.status = 'enviado'; result.sent++;
          } catch (error) {
            entry.error = error.message;
            if (isSessionFailure(error)) {
              entry.status = 'incerto'; result.uncertain++;
              result.interrupted = true;
              result.skipped = groupIds.length - result.sent - result.failed - result.uncertain;
              result.error = 'A sessão do WhatsApp foi interrompida. Confira no WhatsApp se o arquivo chegou ao grupo tentado antes de enviar novamente.';
              recoverWhatsAppSession(error);
            } else { entry.status = 'falhou'; result.failed++; }
          }
          entry.at = new Date().toISOString(); saveHistory(entry);
          if (result.interrupted) break;
        }
      } finally {
        for (const file of uploads) if (file.stagedKey) await discardStagedMedia(client.pupPage, file.stagedKey);
        sending = false;
        releaseUploads(uploadIds);
      }
      return json(res, 200, result);
    }
    if (req.method === 'PUT' && pathname === '/api/settings') {
      const input = await bodyJson(req);
      const weekdayMessages = {};
      for (const day of WEEKDAYS) {
        const message = String(input.weekdayMessages?.[day] || '').trim();
        if (!message || message.length > 1000) throw new Error(`A mensagem de ${day} deve ter de 1 a 1000 caracteres.`);
        weekdayMessages[day] = message;
      }
      const selectedGroupIds = input.selectedGroupIds;
      if (!Array.isArray(selectedGroupIds) || selectedGroupIds.some(id => typeof id !== 'string')) throw new Error('Selecione grupos válidos.');
      if (new Set(selectedGroupIds).size !== selectedGroupIds.length) throw new Error('Há grupos repetidos.');
      const allowed = new Set([...groups.map(group => group.id), ...settings.selectedGroupIds]);
      if (selectedGroupIds.some(id => !allowed.has(id))) throw new Error('Atualize a lista de grupos e selecione novamente.');
      if (input.enabled && selectedGroupIds.length === 0) throw new Error('Selecione ao menos um grupo antes de ativar.');
      if (typeof input.enabled !== 'boolean') throw new Error('Estado do agendamento inválido.');
      settings = { ...settings, weekdayMessages, selectedGroupIds, enabled: input.enabled };
      writeJson(SETTINGS_FILE, settings);
      return json(res, 200, { settings });
    }
    if (req.method === 'POST' && pathname === '/api/test-send') {
      if (connection !== 'ready') throw new Error('O WhatsApp precisa estar conectado para enviar um teste.');
      if (testSending || sending) throw new Error('Já existe um envio em andamento. Aguarde um momento.');
      testSending = true;
      try {
        const { groupId, weekday } = await bodyJson(req);
        const group = groups.find(item => item.id === groupId);
        if (!group || !settings.selectedGroupIds.includes(groupId)) throw new Error('Escolha um dos grupos salvos no agendamento.');
        if (!WEEKDAYS.includes(weekday)) throw new Error('Escolha um dia útil para o teste.');
        const recentTest = history.some(item => item.kind === 'test' && item.groupId === groupId && item.status === 'enviado' && Date.now() - Date.parse(item.at) < 5 * 60 * 1000);
        if (recentTest) throw new Error('Um teste já foi enviado a este grupo nos últimos 5 minutos.');
        const message = `[TESTE DO BOT — não é o envio agendado]\n\n${settings.weekdayMessages[weekday]}`;
        try {
          await client.sendMessage(groupId, message, { waitUntilMsgSent: true, sendSeen: false, linkPreview: false });
          const entry = { kind: 'test', date: new Date().toISOString().slice(0, 10), groupId, groupName: group.name, status: 'enviado', at: new Date().toISOString() };
          saveHistory(entry);
          return json(res, 200, { status: 'enviado', groupName: group.name });
        } catch (error) {
          const entry = { kind: 'test', date: new Date().toISOString().slice(0, 10), groupId, groupName: group.name, status: 'falhou', at: new Date().toISOString(), error: error.message };
          saveHistory(entry);
          throw error;
        }
      } finally {
        testSending = false;
      }
    }
    if (req.method === 'POST' && pathname === '/api/send-now') {
      const input = await bodyJson(req);
      if (input.confirm !== 'SEND_TODAY') throw new Error('Confirmação inválida.');
      const result = await runManualSend();
      logEvent(`manual send: ${result.sent} sent, ${result.failed} failed, ${result.skipped} skipped`);
      return json(res, 200, result);
    }
    if (req.method === 'GET' && staticFiles[pathname]) {
      const [file, type] = staticFiles[pathname];
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
      return fs.createReadStream(path.join(ROOT, 'public', file)).pipe(res);
    }
    return json(res, 404, { error: 'Página não encontrada.' });
  } catch (error) {
    return json(res, 400, { error: error.message });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Painel: http://127.0.0.1:${PORT}`);
  logEvent('starting');
  initializeClient().catch(error => {
    logEvent('unexpected initialization failure', error);
    connection = 'error';
    phase = 'initialize-failed';
    connectionError = error.message;
  });
  setInterval(() => captureNewLoginQr(), 2000);
  setInterval(async () => {
    if (connection !== 'connecting' || phase !== 'authenticated' || !client.pupPage) return;
    try {
      const connected = await client.pupPage.evaluate(() => {
        const socket = window.require?.('WAWebSocketModel')?.Socket;
        return Boolean(window.WWebJS && socket?.state === 'CONNECTED' && socket?.hasSynced);
      });
      if (connected) await markReady('ready after sync');
    } catch (error) { logEvent('sync check failed', error); }
  }, 10000);
});
