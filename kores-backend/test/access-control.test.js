import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { once } from 'node:events';
import jwt from 'jsonwebtoken';
import { PrismaClient } from '@prisma/client';
import * as XLSX from 'xlsx';
import app from '../src/app.js';

const prisma = new PrismaClient();
const suffix = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
const ids = { clients: [], users: [], datasetId: null, shipmentId: null, importedDatasetIds: [] };
let server;
let baseUrl;
let tokens;

before(async () => {
  const admin = await prisma.user.findFirst({ where: { role: 'ADMIN', isActive: true }, select: { id: true } });
  assert.ok(admin, 'run npm run db:seed before the integration tests');
  const clientA = await prisma.client.create({ data: { companyName: `Test Company A ${suffix}` } });
  const clientB = await prisma.client.create({ data: { companyName: `Test Company B ${suffix}` } });
  ids.clients.push(clientA.id, clientB.id);
  const userA = await prisma.user.create({ data: { name: 'Test Client A', email: `test-client-a-${suffix}@example.test`, passwordHash: 'test-hash', role: 'CLIENT', clientId: clientA.id } });
  const userB = await prisma.user.create({ data: { name: 'Test Client B', email: `test-client-b-${suffix}@example.test`, passwordHash: 'test-hash', role: 'CLIENT', clientId: clientB.id } });
  ids.users.push(userA.id, userB.id);
  const dataset = await prisma.dataset.create({ data: { fileName: 'access-test.xlsx', recordCount: 1, uploadedById: admin.id } });
  ids.datasetId = dataset.id;
  const shipment = await prisma.shipment.create({ data: { datasetId: dataset.id, containerNumber: `TEST-${suffix}`, status: 'inTransit', data: { containerNumber: `TEST-${suffix}`, status: 'inTransit' } } });
  ids.shipmentId = shipment.id;
  await prisma.shipmentClientAssignment.create({ data: { shipmentId: shipment.id, clientId: clientB.id, assignedById: admin.id } });

  const secret = process.env.JWT_SECRET;
  tokens = {
    clientA: jwt.sign({ sub: userA.id }, secret, { expiresIn: '5m' }),
    clientB: jwt.sign({ sub: userB.id }, secret, { expiresIn: '5m' }),
    admin: jwt.sign({ sub: admin.id }, secret, { expiresIn: '5m' }),
  };
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  if (server) {
    server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  }
  if (ids.shipmentId) await prisma.shipmentClientAssignment.deleteMany({ where: { shipmentId: ids.shipmentId } });
  if (ids.importedDatasetIds.length) await prisma.dataset.deleteMany({ where: { id: { in: ids.importedDatasetIds } } });
  if (ids.datasetId) await prisma.dataset.delete({ where: { id: ids.datasetId } });
  if (ids.users.length) await prisma.user.deleteMany({ where: { id: { in: ids.users } } });
  if (ids.clients.length) await prisma.client.deleteMany({ where: { id: { in: ids.clients } } });
  await prisma.$disconnect();
});

test('client APIs enforce assignment isolation and block internal operations', async () => {
  const request = (path, token) => fetch(`${baseUrl}${path}`, { headers: { Authorization: `Bearer ${token}` } });

  const foreignDetail = await request(`/client/shipments/${ids.shipmentId}`, tokens.clientA);
  assert.equal(foreignDetail.status, 404, 'a client must not retrieve another client shipment by ID');

  const ownDetail = await request(`/client/shipments/${ids.shipmentId}`, tokens.clientB);
  assert.equal(ownDetail.status, 200);
  const ownPayload = await ownDetail.json();
  assert.equal(ownPayload.shipment.containerNumber.startsWith('TEST-'), true);
  assert.equal('data' in ownPayload.shipment, false, 'client payload must not expose internal raw shipment JSON');

  const updatedShipmentResponse = await fetch(`${baseUrl}/shipments/${ids.shipmentId}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${tokens.admin}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      consignee: 'KORES Test Consignee',
      pickupDate: '2026-01-01',
      actualSailingDate: '2026-01-03',
      estimatedArrivalPortDate: '2026-03-15',
      deliveryDate: '2026-03-20',
      status: 'delivered',
    }),
  });
  assert.equal(updatedShipmentResponse.status, 200);
  const updatedShipment = (await updatedShipmentResponse.json()).shipment;
  assert.equal(updatedShipment.consignee, 'KORES Test Consignee');
  assert.deepEqual([updatedShipment.legAtoBDays, updatedShipment.legBtoB1Days, updatedShipment.legB1toCDays, updatedShipment.legAtoCDays], [2, 71, 5, 78]);
  assert.equal(updatedShipment.isOver65Days, true, 'historical sailing benchmark remains recorded');
  const updatedClientDetailResponse = await request(`/client/shipments/${ids.shipmentId}`, tokens.clientB);
  assert.equal(updatedClientDetailResponse.status, 200);
  const updatedClientShipment = (await updatedClientDetailResponse.json()).shipment;
  assert.equal(updatedClientShipment.legBtoB1Days, 71, 'client charts receive scoped transit metrics');
  assert.equal(updatedClientShipment.deliveryDate, '2026-03-20T00:00:00.000Z');
  assert.equal('data' in updatedClientShipment, false, 'shared dashboard payload excludes raw internal data');

  const foreignList = await request('/client/shipments', tokens.clientA);
  assert.equal(foreignList.status, 200);
  assert.equal((await foreignList.json()).pagination.total, 0);

  const foreignDashboard = await request('/client/dashboard', tokens.clientA);
  assert.equal(foreignDashboard.status, 200);
  assert.equal((await foreignDashboard.json()).kpis.total, 0);
  const ownDashboard = await request('/client/dashboard', tokens.clientB);
  assert.equal(ownDashboard.status, 200);
  const ownKpis = (await ownDashboard.json()).kpis;
  assert.equal(ownKpis.total, 1);
  assert.equal(ownKpis.delivered, 1);
  assert.equal(ownKpis.delayed, 0, 'delivered shipment is not counted as currently delayed');

  for (const path of ['/users', '/clients', '/assignments', '/shipments', '/shipments/upload', '/datasets', '/dashboard/kpis']) {
    const response = await request(path, tokens.clientA);
    assert.equal(response.status, 403, `CLIENT must be denied ${path}`);
  }

  const workbook = XLSX.utils.book_new();
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Container No', 'BL No', 'Carrier', 'Destination', 'Pickup Date', 'ETD', 'Actual Sailing Date', 'ETA Port', 'Delivery Date'],
    [`UPLOAD-${suffix}-1`, `BL-${suffix}-1`, 'Test Carrier', 'Test Destination', '2026-01-01', '2026-01-03', '2026-01-04', '2026-02-20', '2026-03-01'],
    [`UPLOAD-${suffix}-2`, `BL-${suffix}-2`, 'Test Carrier', 'Test Destination', '2026-01-02', '2026-01-04', '2026-01-05', '2026-02-21', '2026-03-02'],
  ]);
  XLSX.utils.book_append_sheet(workbook, sheet, 'TEST DESTINATION');
  const form = new FormData();
  form.append('file', new Blob([XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' })]), 'access-test.xlsx');
  const uploadResponse = await fetch(`${baseUrl}/shipments/upload`, { method: 'POST', headers: { Authorization: `Bearer ${tokens.admin}` }, body: form });
  if (uploadResponse.status !== 201) assert.fail(`Upload returned ${uploadResponse.status}: ${await uploadResponse.text()}`);
  const uploadPayload = await uploadResponse.json();
  ids.importedDatasetIds.push(uploadPayload.dataset.id);
  assert.equal(uploadPayload.dataset.recordCount, 2);
  assert.equal(uploadPayload.shipments.length, 2);
  assert.equal(uploadPayload.shipments[0].containerNumber.startsWith(`UPLOAD-${suffix}`), true);
});
