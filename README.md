# AttendX – College ERP System

A web application that handles the daily work of a college in one place: attendance, leave, fees and payments, timetables, exams and results, assignments, library, announcements, helpdesk and more.

**Live:** https://attendx-hsho.onrender.com/ (free hosting, so the first visit can be slow)

## Main features

- **Seven roles**, each with its own home page: Administrator, HOD, Teacher, Student, Accounts Clerk, Exam Cell and Parent.
- **QR code attendance:** the code changes every 15 seconds, and the student must be within 50 m (the default) of the teacher. Students scan with the camera or type the 6-digit code.
- **Online fee payment** with Razorpay: the server creates the order, verifies the payment and issues a PDF receipt. A built-in simulator is used in local development when no keys are set.
- **Academics:** timetables, assignments, exams, marks and results.
- **Installable (PWA):** the app can be added to a phone's home screen.

## Tech stack

| Part | Technology |
|---|---|
| Backend | Node.js, Express 4, Zod validation |
| Database | MongoDB with Mongoose |
| Login and security | Server-side sessions, bcrypt, CSRF token, Helmet, rate limiting |
| Frontend | React 19 built with Vite, HTML and CSS |
| Tests | Node test runner with Supertest, Playwright |
| Hosting | Render (server) and MongoDB Atlas (database) |

## Project layout

| Folder | What it is |
|---|---|
| [`backend/`](backend/README.md) | The server, database models, business rules, tests and scripts. It also serves the frontend. |
| [`frontend/`](frontend/README.md) | The browser app. React pages are in `react/` and are built into `public/app/`. |
| [`docs/`](docs/architecture.md) | [Architecture](docs/architecture.md), [roles and onboarding](docs/roles-and-onboarding.md), [full reference](docs/reference.md) and the audit reports. |

## Run it on your computer

You need Node.js 20 or newer (the repository pins 22) and internet access for the first install.

```bash
git clone https://github.com/DivyamMalhotra/AttendX.git
cd AttendX
npm run install:all
npm run local
```

Then open http://localhost:3000.

`npm run local` creates `backend/.env`, starts a development database, adds demo data **only if the database is empty**, and starts the server. Run the same command every later time (also after `git pull`); your data stays in `.mongodb-data/`. If MongoDB is already running on port 27017, or `MONGODB_URI` points somewhere else, that database is used. Stop with Ctrl+C.

### Demo logins (local development only)

College code: `CAMPUS26` · Password for every demo account: `@Krish2006`

| Role | Email |
|---|---|
| Administrator | `admin@campus26.edu` |
| HOD | `hod.cse@campus26.edu` |
| Teacher | `sameer.khanna@campus26.edu` |
| Student | `aditya.sharma@student.campus26.edu` |
| Accounts Clerk | `accounts.clerk@campus26.edu` |
| Exam Cell | `exam.cell@campus26.edu` |
| Parent | `parent.aditya.sharma@student.campus26.edu` |

This password is public, so never use it on a server that others can reach. `npm run local` refuses to run with `NODE_ENV=production`.

If you place a student list at `backend/data/5G3_Student_List.csv`, it is loaded too, with the same demo password. That file holds personal data: it is git-ignored and must stay out of the repository.

If something fails, see **Troubleshooting** in [backend/README.md](backend/README.md).

### Manual setup

```bash
cd backend
npm install
# copy .env.example to .env and set SESSION_SECRET to a random string of 32+ characters
npm run dev:db     # terminal 1: development database
npm run dev        # terminal 2: server
```

## Change the frontend

The built files in `frontend/public/app/` are committed, so running the app needs no build. After editing anything in `frontend/react/`, rebuild:

```bash
cd frontend
npm install
npm run build
```

## Main API endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Sign in |
| GET, POST | `/api/admin/students` | List and add students |
| PATCH | `/api/admin/students/:id` | Update a student |
| POST | `/api/faculty/sessions/:id/qr` | Open QR attendance |
| POST | `/api/student/qr-attendance` | Mark attendance by QR |
| POST | `/api/fees/orders` | Start a fee payment |
| POST | `/api/fees/orders/:orderId/verify` | Verify a payment |

Replies are `{ "data": ... }` on success and `{ "error": { "code", "message" } }` on failure. Requests that change data need the token from `GET /api/auth/csrf` in the `x-csrf-token` header.

## Test it

```bash
cd backend
npm test              # integration tests (in-memory MongoDB)
npm run test:e2e      # browser tests
```

## Deploy (Render + MongoDB Atlas)

| Setting | Value |
|---|---|
| Root directory | `backend` |
| Build command | `npm install` |
| Start command | `npm start` |

Set these environment variables in Render. [`backend/.env.example`](backend/.env.example) lists all of them.

| Variable | Purpose |
|---|---|
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Atlas connection string, including the database name |
| `SESSION_SECRET` | Random string of at least 32 characters |
| `TRUST_PROXY` | `1`, because Render sits in front of the server |
| `APP_BASE_URL` | The public `https://` address |
| `PAYMENT_PROVIDER` | `razorpay` (the simulator is refused in production) |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay API keys |
| `RAZORPAY_WEBHOOK_SECRET` | Secret of the webhook at `https://<host>/api/fees/webhook` |

Camera and location work only over `https://` or on `localhost`.

## Database, migrations and seeding

```bash
cd backend
npm run admin:create                  # creates a college's single Administrator
npm run migrate:roles                 # dry run: maps old roles to the seven roles
npm run migrate:roles -- --apply      # applies it (repeatable, deletes nothing)
npm run seed:5g3 -- --college-code CODE --file path/to/5G3_Student_List.csv --apply
```

Details are in [docs/roles-and-onboarding.md](docs/roles-and-onboarding.md). `backend/credentials/` holds temporary passwords: it is git-ignored and must not be shared.

## Security notes

Roles, permissions, college and department scope and parent-child links are checked on the server for every request; the interface only hides what a role cannot use. Passwords are bcrypt-hashed, accounts lock after repeated wrong passwords, and exports neutralise spreadsheet formulas. Never commit `.env`, `backend/credentials/` or student lists.

## Team



Back End Engineering (24CAI0303) project, B.E. CSE (AI & ML), Chitkara University, Punjab.

| Name | Roll Number |
|---|---|
| Bhaskar Negi | 2410992696 |
| Arshwinder Singh | 2410992689 |
| Divyam Malhotra | 2410992718 |
| Krish Gujral | 2410992794 |

### Project Repository

[AttendX – GitHub Repository](https://github.com/DivyamMalhotra/AttendX)

### Project Deployment

[AttendX – Live Application](https://attendx-hsho.onrender.com/)


hello this is me updating the readme file 