import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { writeAudit } from '../services/auditLog.js';

const dateFields = ['pickupDate', 'etd', 'actualSailingDate', 'estimatedArrivalPortDate', 'estimatedArrivalDestinationDate', 'containerReleasedFromPort', 'deliveryDate'];
const editableSchema = z.object({
  containerNumber: z.string().max(100).nullable().optional(),
  billOfLading: z.string().max(120).nullable().optional(),
  invoiceNumber: z.string().max(120).nullable().optional(),
  consignee: z.string().max(200).nullable().optional(),
  carrier: z.string().max(160).nullable().optional(),
  destination: z.string().max(160).nullable().optional(),
  portOfLoading: z.string().max(160).nullable().optional(),
  portOfDischarge: z.string().max(160).nullable().optional(),
  status: z.enum(['delivered', 'inTransit', 'preShipment']).optional(),
  ...Object.fromEntries(dateFields.map(field => [field, z.union([z.string(), z.null()]).optional()])),
}).refine(data => Object.keys(data).length > 0);

function parseDate(value, field) {
  if (value == null || value === '') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid date for ${field}.`);
  return date;
}

function daysBetween(start, end) {
  if (!start || !end) return null;
  return Math.round((new Date(end).getTime() - new Date(start).getTime()) / 86400000);
}

export async function listShipments(req, res) {
  const { datasetId, destination, status, search } = req.query;
  const where = {
    ...(datasetId ? { datasetId: String(datasetId) } : {}),
    ...(destination ? { destination: { contains: String(destination), mode: 'insensitive' } } : {}),
    ...(status ? { status: String(status) } : {}),
    ...(req.query.includeExcluded === 'true' ? {} : { isExcluded: false }),
    ...(search ? { OR: [
      { containerNumber: { contains: String(search), mode: 'insensitive' } },
      { billOfLading: { contains: String(search), mode: 'insensitive' } },
      { invoiceNumber: { contains: String(search), mode: 'insensitive' } },
      { destination: { contains: String(search), mode: 'insensitive' } },
    ] } : {}),
  };
  const rows = await prisma.shipment.findMany({ where, orderBy: { createdAt: 'asc' }, take: 20000 });
  res.json({ shipments: rows.map(shipment => ({ ...shipment.data, id: shipment.id, isExcluded: shipment.isExcluded })) });
}

export async function getShipment(req, res) {
  const shipment = await prisma.shipment.findUnique({ where: { id: req.params.id } });
  if (!shipment) return res.status(404).json({ message: 'Shipment not found.' });
  res.json({ shipment: { ...shipment.data, id: shipment.id, isExcluded: shipment.isExcluded } });
}

export async function updateShipment(req, res) {
  const parsed = editableSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid shipment details.', errors: parsed.error.flatten() });
  const shipment = await prisma.shipment.findUnique({ where: { id: req.params.id } });
  if (!shipment) return res.status(404).json({ message: 'Shipment not found.' });
  let dateValues;
  try { dateValues = Object.fromEntries(dateFields.filter(field => field in parsed.data).map(field => [field, parseDate(parsed.data[field], field)])); }
  catch (error) { return res.status(400).json({ message: error.message }); }

  const merged = { ...shipment.data, ...parsed.data };
  const actualDeparture = merged.actualSailingDate || merged.etd;
  const portArrival = merged.estimatedArrivalPortDate || merged.estimatedArrivalDestinationDate;
  const portExit = merged.containerReleasedFromPort || portArrival;
  const legAtoBDays = daysBetween(merged.pickupDate, actualDeparture);
  const legBtoB1Days = daysBetween(merged.actualSailingDate, portArrival);
  const legB1toCDays = daysBetween(portExit, merged.deliveryDate);
  const legAtoCDays = daysBetween(merged.pickupDate, merged.deliveryDate);
  Object.assign(merged, { legAtoBDays, legBtoB1Days, legB1toCDays, legAtoCDays, isOver65Days: legBtoB1Days != null && legBtoB1Days > 65 });
  const updated = await prisma.$transaction(async tx => {
    const row = await tx.shipment.update({
      where: { id: shipment.id },
      data: {
        ...Object.fromEntries(Object.entries(parsed.data).filter(([key]) => !dateFields.includes(key))),
        ...(dateValues.pickupDate !== undefined ? { pickupDate: dateValues.pickupDate } : {}),
        ...(dateValues.etd !== undefined ? { etd: dateValues.etd } : {}),
        ...(dateValues.actualSailingDate !== undefined ? { actualSailingDate: dateValues.actualSailingDate } : {}),
        ...(dateValues.estimatedArrivalPortDate !== undefined ? { etaPort: dateValues.estimatedArrivalPortDate } : {}),
        ...(dateValues.deliveryDate !== undefined ? { deliveryDate: dateValues.deliveryDate } : {}),
        legBtoB1Days,
        isOver65Days: merged.isOver65Days,
        data: JSON.parse(JSON.stringify(merged)),
      },
    });
    await writeAudit(tx, req.user.id, 'shipment.updated', 'shipment', row.id, { fields: Object.keys(parsed.data) });
    return row;
  });
  res.json({ shipment: { ...updated.data, id: updated.id, isExcluded: updated.isExcluded } });
}

export async function toggleExclusion(req, res) {
  const schema = z.object({ excluded: z.boolean(), reason: z.string().trim().max(500).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid exclusion details.', errors: parsed.error.flatten() });
  const shipment = await prisma.shipment.findUnique({ where: { id: req.params.id } });
  if (!shipment) return res.status(404).json({ message: 'Shipment not found.' });
  await prisma.$transaction(async tx => {
    await tx.shipment.update({ where: { id: shipment.id }, data: { isExcluded: parsed.data.excluded } });
    if (parsed.data.excluded) {
      await tx.shipmentExclusion.upsert({ where: { shipmentId: shipment.id }, create: { shipmentId: shipment.id, userId: req.user.id, reason: parsed.data.reason || null }, update: { userId: req.user.id, reason: parsed.data.reason || null } });
    } else {
      await tx.shipmentExclusion.deleteMany({ where: { shipmentId: shipment.id } });
    }
    await writeAudit(tx, req.user.id, parsed.data.excluded ? 'shipment.excluded' : 'shipment.included', 'shipment', shipment.id, { reason: parsed.data.reason || null });
  });
  res.json({ id: shipment.id, isExcluded: parsed.data.excluded });
}