const router = require('express').Router();
const ctrl = require('../controllers/helpdeskController');
const validate = require('../middleware/validate');
const { requirePermission: need } = require('../middleware/permissions');
const v = require('../validators/helpdesk');

/** Staff side, mounted at /api/admin/helpdesk behind a console role. The student side is in studentRoutes. */
router.use(need('helpdesk.manage'));
router.get('/', validate(v.inbox), ctrl.inbox);
router.get('/waiting', ctrl.waiting);
router.get('/:id', validate(v.id), ctrl.staffDetail);
router.post('/:id/reply', validate(v.reply), ctrl.staffReply);
router.post('/:id/status', validate(v.status), ctrl.setStatus);

module.exports = router;
