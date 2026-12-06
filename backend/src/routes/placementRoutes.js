const router = require('express').Router();
const ctrl = require('../controllers/placementController');
const validate = require('../middleware/validate');
const { requirePermission: need } = require('../middleware/permissions');
const v = require('../validators/placement');

/** Staff side, mounted at /api/admin/placement behind a console role. The student side is in studentRoutes. */
router.use(need('placement.manage'));
router.get('/', ctrl.list);
router.get('/departments', ctrl.departments);
router.post('/', validate(v.create), ctrl.create);
router.post('/applications/:id/status', validate(v.move), ctrl.move);
router.get('/:id/applicants', validate(v.id), ctrl.applicants);
router.post('/:id/close', validate(v.id), ctrl.close);
router.post('/:id/reopen', validate(v.id), ctrl.reopen);

module.exports = router;
