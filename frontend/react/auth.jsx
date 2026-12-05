// Entry point of the four sign-in pages. Each HTML file says which page it is with <body data-page="...">.
import { createRoot } from 'react-dom/client';
import CollegePage from './pages/CollegePage.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/ResetPasswordPage.jsx';
import { registerServiceWorker } from '../public/js/services/pwa.js';

const PAGES = { college: CollegePage, login: LoginPage, forgot: ForgotPasswordPage, reset: ResetPasswordPage };
const Page = PAGES[document.body.dataset.page];

registerServiceWorker();
createRoot(document.getElementById('root')).render(<Page />);
