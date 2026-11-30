# Rojgar_Setu

## Backend

The Express API is in [`backend/`](backend/). From that directory, copy
`.env.example` to `.env`, update `MONGO_URI` for your MongoDB instance, install
dependencies with `npm install`, and start the API with `npm run dev`.

The backend listens on `PORT` after MongoDB connects. Check its status at
`GET /api/health`.

### Authentication

The authentication API provides `POST /api/auth/register`,
`POST /api/auth/login`, `GET /api/auth/me`, and `POST /api/auth/logout`.
Registration accepts `name`, `email`, `password`, and a `capabilities` array
containing `worker`, `employer`, or both. Passwords are bcrypt-hashed.

Login returns a one-hour JWT bearer access token. Send it as
`Authorization: Bearer <token>` to protected endpoints. Each token has a
MongoDB-backed session; logout revokes only that session, and expired sessions
are removed automatically. Set `JWT_SECRET` in `backend/.env` to a unique,
random value of at least 32 characters. The sample value in `.env.example` is
for configuration illustration only and must not be used in production.

### Worker discovery

Employers can browse active worker profiles at `GET /api/discovery/workers`
and retrieve a discoverable profile at `GET /api/discovery/workers/:id`.
Both endpoints require an employer-capable bearer-authenticated account.
The listing accepts optional `occupation`, comma-separated `skills`, `location`,
`minExperience`, `maxExperience`, and `availability` filters, along with
`page` and `limit` (maximum 100). Availability uses a day number from 0
(Sunday) to 6 (Saturday), or an ascending day range such as `1-5`.
Discovery responses contain only public profile fields and area/city location;
precise coordinates and account identifiers are not returned.

## Frontend

Start the backend, then run `npm install` and `npm run dev` from `frontend/`.
The Vite development server proxies `/api` requests to `http://localhost:5000`;
set `VITE_API_BASE_URL` when the API is hosted elsewhere. The registration
screen follows the backend contract and accepts an email address (not a phone
number), password, name, and worker/employer capabilities. The login page
stores its bearer token in the current tab's session storage; protected pages
restore the user through `GET /api/auth/me`, and sign-out revokes the backend
session.
