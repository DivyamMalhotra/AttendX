const router = require('express').Router();
const ctrl = require('../controllers/surveyController');
const validate = require('../middleware/validate');
const { requirePermission: need } = require('../middleware/permissions');
const v = require('../validators/surveys');

/** Staff side, mounted at /api/admin/surveys behind a console role. The student side is in studentRoutes. */
router.use(need('surveys.manage'));
router.get('/', ctrl.list);
router.get('/sections', ctrl.sections);
router.post('/', validate(v.create), ctrl.create);
router.get('/:id/summary', validate(v.id), ctrl.summary);
router.post('/:id/close', validate(v.id), ctrl.close);

module.exports = router;
