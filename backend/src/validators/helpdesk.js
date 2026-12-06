const { z, objectId, trimmed, pagination } = require('./common');
const { TICKET_CATEGORIES, TICKET_STATUSES } = require('../models/Helpdesk');

const id = { params: z.object({ id: objectId }) };
const open = {
  body: z.object({
    category: z.enum(TICKET_CATEGORIES), subject: trimmed(120), body: trimmed(2000),
    priority: z.enum(['low', 'normal', 'high']).optional()
  })
};
const reply = { ...id, body: z.object({ body: trimmed(2000) }) };
const status = { ...id, body: z.object({ status: z.enum(TICKET_STATUSES) }) };
const inbox = {
  query: z.object({
    status: z.enum([...TICKET_STATUSES, 'all']).optional(), category: z.enum(TICKET_CATEGORIES).optional(),
    q: z.string().trim().max(80).optional(), ...pagination
  })
};

module.exports = { id, open, reply, status, inbox };
