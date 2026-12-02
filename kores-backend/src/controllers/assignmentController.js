import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { writeAudit } from '../services/auditLog.js';

export async function listAssignments(req, res) {
  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(req.query.pageSize, 10) || 50));
  const where = req.query.clientId ? { clientId: String(req.query.clientId) } : {};
  const [assignments, total] = await prisma.$transaction([
    prisma.shipmentClientAssignment.findMany({
      where,
      include: {
        client: { select: { id: true, companyName: true, isActive: true } },
        shipment: { select: { id: true, containerNumber: true, billOfLading: true, carrier: true, destination: true, status: true, dataset: { select: { fileName: true } } } },
        assignedBy: { select: { id: true, name: true } },
      },
      orderBy: { assignedAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.shipmentClientAssignment.count({ where }),
  ]);
  res.json({ assignments, pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) } });
}

export async function createAssignments(req, res) {
  const schema = z.object({
    clientId: z.string().uuid(),
    shipmentIds: z.array(z.string().uuid()).min(1).max(500),
  }).refine(data => new Set(data.shipmentIds).size === data.shipmentIds.length, { message: 'Shipment IDs must be unique.' });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid shipment assignment.', errors: parsed.error.flatten() });
  const { clientId, shipmentIds } = parsed.data;
  const client = await prisma.client.findUnique({ where: { id: clientId }, select: { id: true, isActive: true } });
  if (!client || !client.isActive) return res.status(404).json({ message: 'Active client not found.' });
  const found = await prisma.shipment.count({ where: { id: { in: shipmentIds } } });
  if (found !== shipmentIds.length) return res.status(400).json({ message: 'One or more shipments do not exist.' });
  const createdCount = await prisma.$transaction(async tx => {
    const result = await tx.shipmentClientAssignment.createMany({
      data: shipmentIds.map(shipmentId => ({ shipmentId, clientId, assignedById: req.user.id })),
      skipDuplicates: true,
    });
    await writeAudit(tx, req.user.id, 'shipments.assigned', 'client', clientId, { requested: shipmentIds.length, created: result.count });
    return result.count;
  });
  res.status(201).json({ assigned: createdCount, alreadyAssigned: shipmentIds.length - createdCount });
}

export async function deleteAssignment(req, res) {
  const assignment = await prisma.shipmentClientAssignment.findUnique({ where: { id: req.params.id }, select: { id: true, clientId: true, shipmentId: true } });
  if (!assignment) return res.status(404).json({ message: 'Assignment not found.' });
  await prisma.$transaction(async tx => {
    await tx.shipmentClientAssignment.delete({ where: { id: assignment.id } });
    await writeAudit(tx, req.user.id, 'shipment.unassigned', 'shipment', assignment.shipmentId, { clientId: assignment.clientId });
  });
  res.json({ message: 'Shipment unassigned.' });
}
