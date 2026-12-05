// Entry point of the parent portal. A parent sees exactly three things for a verified child:
// published results, fees and payment history, using the same React screens as the student.
import { startApp } from '../public/js/services/app.js';
import { parentApi } from '../public/js/api/phase2.js';
import { chooseChild, chosenChild } from '../public/js/services/childScope.js';
import * as childrenPage from '../public/js/pages/parent/children.js';
import Results from './student/ResultsPage.jsx';
import Fees from './student/FeesPage.jsx';
import Payments from './student/PaymentsPage.jsx';

const nav = [
  { section: 'My child', items: [{ key: 'children', route: 'children', label: 'My children', icon: 'users' }] },
  { section: 'Academics', items: [{ key: 'results', route: 'results', label: 'Results', icon: 'chart' }] },
  { section: 'Finance', items: [
    { key: 'fees', route: 'fees', label: 'Fees & payments', icon: 'card' },
    { key: 'payments', route: 'payments', label: 'History & receipts', icon: 'receipt' }
  ] }
];

// A page opens only once a child is chosen (a parent with one child is chosen automatically).
const forChild = screen => async () => {
  let children = [];
  try { children = await parentApi.children(); } catch { /* the page shows its own error */ }
  const valid = children.find(c => c.studentId === chosenChild()) || (children.length === 1 ? children[0] : null);
  if (valid) { chooseChild(valid.studentId); return { default: screen }; }
  location.hash = '#children';
  return childrenPage;
};

const routes = [
  { pattern: 'children', nav: 'children', load: async () => childrenPage },
  { pattern: 'results', nav: 'results', load: forChild(Results) },
  { pattern: 'fees', nav: 'fees', load: forChild(Fees) },
  { pattern: 'payments', nav: 'payments', load: forChild(Payments) }
];

startApp({ role: 'parent', nav, routes, defaultRoute: 'children' });
