import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { writeAudit } from '../services/auditLog.js';

const clientFields = {
  companyName: z.string().trim().min(2).max(160),
  contactPerson: z.string().trim().max(120).nullable().optional(),
  contactEmail: z.preprocess(value => value === '' ? null : value, z.string().email().nullable().optional()),
  phone: z.string().trim().max(40).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
};

export async function listClients(req, res) {
  const clients = await prisma.client.findMany({
    include: { users: { where: { role: 'CLIENT' }, select: { id: true, name: true, email: true, isActive: true } } },
    orderBy: { companyName: 'asc' },
  });
  res.json({ clients });
}

export async function getClient(req, res) {
  const client = await prisma.client.findUnique({
    where: { id: req.params.id },
    include: { users: { where: { role: 'CLIENT' }, select: { id: true, name: true, email: true, isActive: true } } },
  });
  if (!client) return res.status(404).json({ message: 'Client not found.' });
  res.json({ client });
}

export async function createClient(req, res) {
  const schema = z.object({
    ...clientFields,
    name: z.string().trim().min(2).max(100),
    email: z.string().email().transform(value => value.toLowerCase()),
    password: z.string().min(12).max(100),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid client details.', errors: parsed.error.flatten() });
  const { name, email, password, ...details } = parsed.data;
  try {
    const client = await prisma.$transaction(async tx => {
      const created = await tx.client.create({ data: details });
      const passwordHash = await bcrypt.hash(password, 12);
      await tx.user.create({ data: { name, email, passwordHash, role: 'CLIENT', clientId: created.id } });
      await writeAudit(tx, req.user.id, 'client.created', 'client', created.id, { companyName: created.companyName });
      return tx.client.findUnique({ where: { id: created.id }, include: { users: { where: { role: 'CLIENT' }, select: { id: true, name: true, email: true, isActive: true } } } });
    });
    res.status(201).json({ client });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: 'An account with this email already exists.' });
    throw error;
  }
}

export async function updateClient(req, res) {
  const schema = z.object({
    companyName: clientFields.companyName.optional(),
    contactPerson: clientFields.contactPerson,
    contactEmail: clientFields.contactEmail,
    phone: clientFields.phone,
    address: clientFields.address,
    name: z.string().trim().min(2).max(100).optional(),
    email: z.string().email().transform(value => value.toLowerCase()).optional(),
    password: z.string().min(12).max(100).optional(),
  }).refine(data => Object.keys(data).length > 0);
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid client details.', errors: parsed.error.flatten() });
  const existing = await prisma.client.findUnique({ where: { id: req.params.id }, include: { users: { where: { role: 'CLIENT' }, select: { id: true } } } });
  if (!existing) return res.status(404).json({ message: 'Client not found.' });
  const { name, email, password, ...details } = parsed.data;
  try {
    const client = await prisma.$transaction(async tx => {
      if (Object.keys(details).length) await tx.client.update({ where: { id: existing.id }, data: details });
      const userUpdate = {
        ...(name ? { name } : {}),
        ...(email ? { email } : {}),
        ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}),
      };
      if (Object.keys(userUpdate).length && existing.users[0]) await tx.user.update({ where: { id: existing.users[0].id }, data: userUpdate });
      await writeAudit(tx, req.user.id, 'client.updated', 'client', existing.id, { fields: Object.keys(parsed.data).filter(key => key !== 'password') });
      return tx.client.findUnique({ where: { id: existing.id }, include: { users: { where: { role: 'CLIENT' }, select: { id: true, name: true, email: true, isActive: true } } } });
    });
    res.json({ client });
  } catch (error) {
    if (error.code === 'P2002') return res.status(409).json({ message: 'An account with this email already exists.' });
    throw error;
  }
}

export async function setClientStatus(req, res) {
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'isActive must be true or false.' });
  const existing = await prisma.client.findUnique({ where: { id: req.params.id } });
  if (!existing) return res.status(404).json({ message: 'Client not found.' });
  const client = await prisma.$transaction(async tx => {
    const updated = await tx.client.update({ where: { id: existing.id }, data: { isActive: parsed.data.isActive } });
    await tx.user.updateMany({ where: { clientId: existing.id, role: 'CLIENT' }, data: { isActive: parsed.data.isActive } });
    await writeAudit(tx, req.user.id, parsed.data.isActive ? 'client.activated' : 'client.deactivated', 'client', existing.id);
    return updated;
  });
  res.json({ client });
}
