import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { writeAudit } from '../services/auditLog.js';

const loginSchema = z.object({ email: z.string().email().transform(v => v.toLowerCase()), password: z.string().min(1) });
export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Enter a valid email and password.' });
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email }, include: { client: { select: { companyName: true, isActive: true } } } });
  if (!user || !user.isActive || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) return res.status(401).json({ message: 'Incorrect email or password.' });
  const token = jwt.sign({ sub: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '8h' });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role, clientId: user.clientId, clientCompanyName: user.client?.companyName || null } });
}
export async function me(req, res) { const { id, name, email, role, clientId, client } = req.user; res.json({ user: { id, name, email, role, clientId, clientCompanyName: client?.companyName || null } }); }
export async function createEmployee(req, res) {
  const schema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().email().transform(v => v.toLowerCase()), password: z.string().min(12).max(100), role: z.enum(['ADMIN','EMPLOYEE']).default('EMPLOYEE') });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid employee details.', errors: parsed.error.flatten() });
  const { password, ...userData } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 12);
  try { const user = await prisma.$transaction(async tx => { const created = await tx.user.create({ data: { ...userData, passwordHash }, select: { id:true,name:true,email:true,role:true,createdAt:true } }); await writeAudit(tx, req.user.id, 'user.created', 'user', created.id, { role: created.role }); return created; }); res.status(201).json({ user }); }
  catch (e) { if (e.code === 'P2002') return res.status(409).json({ message: 'An account with this email already exists.' }); throw e; }
}
export async function listUsers(req,res) { const users = await prisma.user.findMany({ where:{role:{in:['ADMIN','EMPLOYEE']}}, select:{id:true,name:true,email:true,role:true,isActive:true,createdAt:true}, orderBy:{createdAt:'desc'} }); res.json({users}); }

export async function updateUser(req, res) {
  const schema = z.object({ name: z.string().trim().min(2).max(100).optional(), email: z.string().email().transform(v => v.toLowerCase()).optional(), password: z.string().min(12).max(100).optional() }).refine(data => Object.keys(data).length > 0);
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid account details.', errors: parsed.error.flatten() });
  const existing = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, role: true } });
  if (!existing || existing.role === 'CLIENT') return res.status(404).json({ message: 'Employee account not found.' });
  const { password, ...fields } = parsed.data;
  const data = { ...fields, ...(password ? { passwordHash: await bcrypt.hash(password, 12) } : {}) };
  try {
    const user = await prisma.$transaction(async tx => {
      const updated = await tx.user.update({ where: { id: existing.id }, data, select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true } });
      await writeAudit(tx, req.user.id, 'user.updated', 'user', updated.id, { fields: Object.keys(fields) });
      return updated;
    });
    res.json({ user });
  } catch (error) { if (error.code === 'P2002') return res.status(409).json({ message: 'An account with this email already exists.' }); throw error; }
}

export async function setUserStatus(req, res) {
  const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'isActive must be true or false.' });
  if (req.params.id === req.user.id && !parsed.data.isActive) return res.status(400).json({ message: 'You cannot deactivate your own account.' });
  const existing = await prisma.user.findUnique({ where: { id: req.params.id }, select: { id: true, role: true } });
  if (!existing || existing.role === 'CLIENT') return res.status(404).json({ message: 'Employee account not found.' });
  const user = await prisma.$transaction(async tx => {
    const updated = await tx.user.update({ where: { id: existing.id }, data: { isActive: parsed.data.isActive }, select: { id: true, name: true, email: true, role: true, isActive: true } });
    await writeAudit(tx, req.user.id, parsed.data.isActive ? 'user.activated' : 'user.deactivated', 'user', updated.id);
    return updated;
  });
  res.json({ user });
}
