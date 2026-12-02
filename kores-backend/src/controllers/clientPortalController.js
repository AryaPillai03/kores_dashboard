import { z } from 'zod';
import { prisma } from '../config/prisma.js';

function clientScope(req, res) {
  if (!req.user.clientId) {
    res.status(403).json({ message: 'A client account is required.' });
    return null;
  }
  return req.user.clientId;
}

function toClientShipment(row) {
  const data = row.data && typeof row.data === 'object' ? row.data : {};
  const eta = data.estimatedArrivalDestinationDate || row.etaPort || data.estimatedArrivalPortDate || null;
  const status = row.status || data.status || 'preShipment';
  const etaTime = eta ? new Date(eta).getTime() : Number.NaN;
  const delayed = status !== 'delivered' && (row.isOver65Days || (Number.isFinite(etaTime) && etaTime < Date.now()));
  return {
    id: row.id,
    containerNumber: row.containerNumber || data.containerNumber || null,
    billOfLading: row.billOfLading || data.billOfLading || null,
    carrier: row.carrier || data.carrier || null,
    destination: row.destination || data.destination || null,
    origin: row.portOfLoading || data.portOfLoading || data.origin || null,
    portOfLoading: row.portOfLoading || data.portOfLoading || null,
    portOfDischarge: row.portOfDischarge || data.portOfDischarge || null,
    finalDestination: data.finalDestination || null,
    consignee: row.consignee || data.consignee || null,
    pickupDate: row.pickupDate || data.pickupDate || null,
    etd: row.etd || data.etd || null,
    actualSailingDate: row.actualSailingDate || data.actualSailingDate || null,
    estimatedArrivalPortDate: data.estimatedArrivalPortDate || row.etaPort || null,
    estimatedArrivalDestinationDate: data.estimatedArrivalDestinationDate || null,
    containerReleasedFromPort: data.containerReleasedFromPort || null,
    eta,
    deliveryDate: row.deliveryDate || data.deliveryDate || null,
    status,
    delayed,
    isOver65Days: row.isOver65Days,
    isExcluded: false,
    isPotentialDuplicate: Boolean(data.isPotentialDuplicate),
    legAtoBDays: data.legAtoBDays ?? null,
    legBtoB1Days: row.legBtoB1Days ?? data.legBtoB1Days ?? null,
    portToPortTransitDays: data.portToPortTransitDays ?? row.legBtoB1Days ?? null,
    legB1toCDays: data.legB1toCDays ?? null,
    legAtoCDays: data.legAtoCDays ?? null,
    transitDays: row.legBtoB1Days ?? data.legBtoB1Days ?? null,
    totalDurationDays: data.legAtoCDays ?? null,
  };
}

function shipmentWhere(clientId, query = {}) {
  return {
    isExcluded: false,
    assignments: { some: { clientId } },
    ...(query.destination ? { destination: { contains: String(query.destination), mode: 'insensitive' } } : {}),
    ...(query.carrier ? { carrier: { contains: String(query.carrier), mode: 'insensitive' } } : {}),
    ...(query.status ? { status: String(query.status) } : {}),
    ...(query.search ? { OR: [
      { containerNumber: { contains: String(query.search), mode: 'insensitive' } },
      { billOfLading: { contains: String(query.search), mode: 'insensitive' } },
      { carrier: { contains: String(query.search), mode: 'insensitive' } },
      { destination: { contains: String(query.search), mode: 'insensitive' } },
    ] } : {}),
    ...(query.from || query.to ? { etd: {
      ...(query.from ? { gte: new Date(`${query.from}T00:00:00.000Z`) } : {}),
      ...(query.to ? { lte: new Date(`${query.to}T23:59:59.999Z`) } : {}),
    } } : {}),
  };
}

async function getClientShipments(clientId, where) {
  const rows = await prisma.shipment.findMany({ where, orderBy: [{ etd: 'desc' }, { createdAt: 'desc' }] });
  return rows.map(toClientShipment);
}

export async function clientDashboard(req, res) {
  const clientId = clientScope(req, res);
  if (!clientId) return;
  const shipments = await getClientShipments(clientId, shipmentWhere(clientId));
  const kpis = {
    total: shipments.length,
    preShipment: shipments.filter(row => row.status === 'preShipment').length,
    inTransit: shipments.filter(row => row.status === 'inTransit').length,
    delivered: shipments.filter(row => row.status === 'delivered').length,
    delayed: shipments.filter(row => row.delayed).length,
  };
  res.json({ kpis });
}

export async function clientShipments(req, res) {
  const clientId = clientScope(req, res);
  if (!clientId) return;
  const querySchema = z.object({
    search: z.string().max(120).optional(),
    destination: z.string().max(120).optional(),
    carrier: z.string().max(120).optional(),
    status: z.enum(['delivered', 'inTransit', 'preShipment']).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(50),
  });
  const parsed = querySchema.safeParse(req.query);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid shipment filters.', errors: parsed.error.flatten() });
  if (parsed.data.from && parsed.data.to && parsed.data.from > parsed.data.to) return res.status(400).json({ message: 'The start date must be on or before the end date.' });
  const { page, pageSize, ...filters } = parsed.data;
  const where = shipmentWhere(clientId, filters);
  const [rows, total] = await prisma.$transaction([
    prisma.shipment.findMany({ where, orderBy: [{ etd: 'desc' }, { createdAt: 'desc' }], skip: (page - 1) * pageSize, take: pageSize }),
    prisma.shipment.count({ where }),
  ]);
  res.json({ shipments: rows.map(toClientShipment), pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
}

export async function clientShipmentDetail(req, res) {
  const clientId = clientScope(req, res);
  if (!clientId) return;
  const shipment = await prisma.shipment.findFirst({
    where: { id: req.params.id, isExcluded: false, assignments: { some: { clientId } } },
  });
  if (!shipment) return res.status(404).json({ message: 'Shipment not found.' });
  res.json({ shipment: toClientShipment(shipment) });
}
