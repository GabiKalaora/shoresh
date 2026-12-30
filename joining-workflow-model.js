export const joiningWorkflowStages = [
  { id: 'new', he: 'בקשה חדשה', en: 'New request' },
  { id: 'contacting', he: 'שיחת היכרות', en: 'Introduction' },
  { id: 'pilot', he: 'מתאים לפיילוט', en: 'Pilot fit' },
  { id: 'approved', he: 'עסק מאושר', en: 'Approved business' },
  { id: 'products', he: 'מוצרים לפרסום', en: 'Products to publish' },
  { id: 'declined', he: 'לא מתאים כרגע', en: 'Not a fit now' },
  { id: 'withdrawn', he: 'הבקשה בוטלה', en: 'Withdrawn' },
];

const nextStages = {
  new: ['contacting'], contacting: ['new', 'pilot'], pilot: ['contacting', 'approved'],
  approved: ['pilot', 'products'], products: ['approved'], declined: ['new'], withdrawn: ['new'],
};

export function joiningTransitions(status) {
  return [status, ...(nextStages[status] || []), ...(['declined', 'withdrawn'].includes(status) ? [] : ['declined', 'withdrawn'])];
}

export function workflowRecord(row) {
  return {
    id: row.id, reference: row.id.slice(-20).toUpperCase(), business: row.business, location: row.location,
    businessType: row.business_type || '',
    productTypes: JSON.parse(row.product_types), name: row.name, email: row.email, phone: row.phone,
    message: row.message, language: row.language, status: row.status, version: row.version,
    createdAt: row.created_at, updatedAt: row.updated_at, delivery: row.delivery,
    catalogProductIds: JSON.parse(row.catalog_product_ids),
  };
}
