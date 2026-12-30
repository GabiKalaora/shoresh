export async function captureJoiningRequest(db, contact, language, idempotencyKey) {
  const id = idempotencyKey.slice('contact-join/'.length);
  const now = new Date(Date.now()).toISOString();
  await db.batch([
    db.prepare(`INSERT INTO joining_requests
      (id, business, location, product_types, business_type, name, email, phone, message, language, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
      .bind(id, contact.business, contact.location, JSON.stringify(contact.productTypes), contact.businessType ?? '', contact.name,
        contact.email, contact.phone, contact.message, language, now, now),
    db.prepare(`INSERT INTO joining_events (request_id, to_status, actor, created_at)
      SELECT id, 'new', 'applicant', created_at FROM joining_requests
      WHERE id = ? AND NOT EXISTS (SELECT 1 FROM joining_events WHERE request_id = ?)`)
      .bind(id, id),
  ]);
  return id;
}

export async function recordJoiningDelivery(db, id, delivery) {
  // Acceptance never proves inbox delivery; do not downgrade a previously accepted retry.
  await db.prepare(`UPDATE joining_requests SET delivery = ? WHERE id = ? AND delivery != 'accepted'`)
    .bind(delivery, id).run();
}
