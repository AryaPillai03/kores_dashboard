import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
try {
  const email = (process.env.ADMIN_EMAIL || 'admin@kores.com').toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (!existing && (!password || password.length < 12)) throw new Error('Set ADMIN_PASSWORD in .env (at least 12 characters) before creating the first administrator.');
  if (!password) throw new Error('Set ADMIN_PASSWORD in .env before seeding.');
  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.upsert({ where: { email }, update: {}, create: { name: process.env.ADMIN_NAME || 'KORES Administrator', email, passwordHash, role: 'ADMIN' } });
  console.log(`Admin ready: ${user.email}`);
} finally { await prisma.$disconnect(); }
