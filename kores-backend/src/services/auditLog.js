export async function writeAudit(tx, actorId, action, entityType, entityId, details = {}) {
  return tx.adminAuditLog.create({
    data: {
      actorId,
      action,
      entityType,
      entityId: entityId || null,
      details,
    },
  });
}