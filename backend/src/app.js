'use strict';
const { randomBytes, randomUUID, timingSafeEqual } = require('node:crypto');
const http = require('node:http');
const path = require('node:path');
const express = require('express');
const { permissions } = require('./repositories/access-repository');
const { createProductService } = require('./services/product-service');
const { createProductController } = require('./controllers/product-controller');
const { createInventoryService } = require('./services/inventory-service');
const { createInventoryController } = require('./controllers/inventory-controller');
const { createSupplierService } = require('./services/supplier-service');
const { createSupplierController } = require('./controllers/supplier-controller');

function createApp(repository, { frontendOrigin, adminPassword = process.env.ADMIN_PASSWORD, adminUsers, suppliers, access } = {}) {
  const app = express();
  const controller = createProductController(createProductService(repository));
  const inventory = createInventoryController(createInventoryService(repository));
  const sessions = new Map();
  const attempts = new Map();
  const orderAttempts = new Map();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.set('X-Request-Id', randomUUID());
    res.set('X-Content-Type-Options', 'nosniff');
    if (frontendOrigin) {
      res.vary('Origin');
      if (req.get('Origin') === frontendOrigin) res.set('Access-Control-Allow-Origin', frontendOrigin);
    }
    if (req.method === 'OPTIONS') {
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      return res.status(204).end();
    }
    next();
  });
  app.use(express.json({ limit: '32kb' }));
  app.use('/api', (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.post('/api/session', async (req, res, next) => {
    try {
    const now = Date.now();
    const attempt = attempts.get(req.ip) || { count: 0, until: now + 60000 };
    if (now > attempt.until) { attempt.count = 0; attempt.until = now + 60000; }
    if (++attempt.count > 10) return res.status(429).json({ error: 'Demasiados intentos; espera un minuto' });
    attempts.set(req.ip, attempt);
    const supplied = typeof req.body?.password === 'string' ? req.body.password : '';
    const legacyValid = typeof adminPassword === 'string' && adminPassword.length >= 14 &&
      Buffer.byteLength(supplied) === Buffer.byteLength(adminPassword) &&
      timingSafeEqual(Buffer.from(supplied), Buffer.from(adminPassword));
    const valid = req.body?.username ? !!adminUsers && await adminUsers.verify(req.body.username, supplied) : legacyValid;
    if (!valid) return res.status(401).json({ error: 'Credenciales inválidas o administración no configurada' });
    attempts.delete(req.ip);
    const token = randomBytes(32).toString('hex');
    const username = req.body?.username || null;
    const grants = access && username ? await access.permissionsFor(username) : permissions;
    sessions.set(token, { username, expiry: now + 60 * 60 * 1000 });
    res.json({ token, expiresIn: 3600, ...(access && { permissions: grants }) });
    } catch (error) { next(error); }
  });
  function authorize(req, res, next) {
    const token = /^Bearer ([0-9a-f]{64})$/.exec(req.get('Authorization') || '')?.[1];
    const session = sessions.get(token);
    if (!session || session.expiry <= Date.now()) { sessions.delete(token); return res.status(401).json({ error: 'Sesión requerida o vencida' }); }
    req.sessionToken = token; req.adminUsername = session.username; next();
  }
  app.delete('/api/session', authorize, (req, res) => { sessions.delete(req.sessionToken); res.status(204).end(); });
  const asyncRoute = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
  const requirePermission = (...required) => async (req, res, next) => {
    try {
      const grants = access && req.adminUsername ? await access.permissionsFor(req.adminUsername) : permissions;
      if (!required.some(permission => grants.includes(permission))) {
        return res.status(403).json({ error: 'Tu sesión no tiene permiso para esta operación' });
      }
      req.adminPermissions = grants;
      next();
    } catch (error) { next(error); }
  };
  const catalogWrite = requirePermission('catalog');
  const inventoryAccess = requirePermission('inventory');
  const manageAccess = requirePermission('users');
  if (access) {
    app.get('/api/admin/access', authorize, manageAccess, asyncRoute(async (req, res) => res.json(await access.list())));
    app.post('/api/admin/users', authorize, manageAccess, asyncRoute(async (req, res) => {
      res.status(201).json(await access.createUser(req.body));
    }));
    app.post('/api/admin/roles', authorize, manageAccess, asyncRoute(async (req, res) => {
      res.status(201).json(await access.createRole(req.body));
    }));
    app.put('/api/admin/users/:username/roles', authorize, manageAccess, asyncRoute(async (req, res) => {
      res.json(await access.assign(req.params.username, req.body?.roleIds));
    }));
  }
  if (suppliers) {
    const admin = createSupplierController(createSupplierService(suppliers));
    app.get('/api/suppliers', authorize, catalogWrite, asyncRoute(admin.list));
    app.post('/api/suppliers', authorize, catalogWrite, asyncRoute(admin.create));
    app.delete('/api/suppliers/:id', authorize, catalogWrite, asyncRoute(admin.remove));
    app.get('/api/product-suppliers', authorize, catalogWrite, asyncRoute(admin.links));
    app.post('/api/admin/products', authorize, catalogWrite, asyncRoute(admin.createProduct));
    app.put('/api/admin/products/:id', authorize, catalogWrite, asyncRoute(admin.updateProduct));
  }
  app.post('/api/orders', (req, res, next) => {
    const now = Date.now();
    const attempt = orderAttempts.get(req.ip) || { count: 0, until: now + 60000 };
    if (now > attempt.until) { attempt.count = 0; attempt.until = now + 60000; }
    if (++attempt.count > 20) return res.status(429).json({ error: 'Demasiados pedidos; intenta de nuevo en un minuto' });
    orderAttempts.set(req.ip, attempt);
    next();
  }, asyncRoute(controller.placeOrder));
  app.get('/api/admin/inventory-movements', authorize, inventoryAccess, asyncRoute(inventory.listMovements));
  app.post('/api/admin/inventory-adjustments', authorize, inventoryAccess, asyncRoute(inventory.adjustStock));
  app.post('/api/admin/inventory-receipts', authorize, inventoryAccess, asyncRoute(inventory.receiveStock));
  for (const base of ['/api/products', '/api/v1/products']) {
    const router = express.Router();
    router.get('/', asyncRoute(controller.list));
    router.get('/:id', asyncRoute(controller.get));
    router.post('/', authorize, catalogWrite, asyncRoute(controller.create));
    router.put('/:id', authorize, catalogWrite, asyncRoute(controller.update));
    router.delete('/:id', authorize, catalogWrite, asyncRoute(controller.remove));
    app.use(base, router);
  }
  app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));
  app.use('/angular', express.static(path.resolve(__dirname, '../../frontend/angular/dist/nudo/browser')),
    (req, res) => res.sendStatus(404));
  app.use(express.static(path.resolve(__dirname, '../../frontend'), { index: 'index.html' }));
  app.use((req, res) => res.status(404).send('No encontrado'));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido' });
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'Solicitud demasiado grande' });
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error(`Error de catálogo [${res.get('X-Request-Id')}]:`, err.message);
    res.status(503).json({ error: 'Catálogo no disponible' });
  });
  return http.createServer(app);
}
module.exports = { createApp };
