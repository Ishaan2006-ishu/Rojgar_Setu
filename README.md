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

### Hiring negotiations

Creating a hiring offer records its initial terms in the negotiation history.
Both participants can view that history with
`GET /api/negotiations/:hiringId/history`. The recipient can counter with
`POST /api/negotiations/:hiringId/offers`; the current offer's recipient can
accept or reject it with
`PATCH /api/negotiations/offers/:offerId/respond` and `{ "decision": "Accept" }`
or `{ "decision": "Reject" }`. Each counteroffer is immutable history, and
accepting the current offer finalizes its terms on the Hiring record.

### Private conversations

Authenticated participants can list chats with `GET /api/conversations`, open
an accepted application with `POST /api/conversations/applications/:applicationId/open`,
or open an accepted hiring with `POST /api/conversations/hirings/:hiringId/open`.
Messages are available through `GET /api/conversations/:conversationId/messages`
and can be sent with `POST /api/conversations/:conversationId/messages` using
`{ "content": "..." }`. Message history supports `limit` (1–100) and a `before`
message ID for pagination. The frontend polls for updates; no Socket.IO service
is required.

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

### Job discovery

Worker-capable accounts can discover open requirements using
`GET /api/discovery/jobs` and retrieve an available requirement using
`GET /api/discovery/jobs/:id`. Both endpoints require an
`Authorization: Bearer <token>` header. Only open requirements with a known,
unfilled vacancy are returned; paused, filled, closed, and fully staffed
requirements are excluded.

The list endpoint accepts `occupation`, comma-separated `skills`, `location`,
`workType` (`permanent`, `part_time`, `on_demand`, or `short_term`),
`minCompensation`, `maxCompensation`, `compensationUnit`,
`compensationCurrency`, `keyword`, `page`, and `limit`. Skills filters require
every requested skill. Location searches the work area or city; coordinate
searches use `lat`, `lng`, and `radiusKm` against the requirement's GeoJSON
location index. Keyword searches the title or description. Pagination defaults
to page 1 and 20 results, with a maximum limit of 50; list responses include
`success`, `data`, and `meta` (`page`, `limit`, `total`, `totalPages`).

When using compensation bounds, provide both `compensationUnit` and
`compensationCurrency`. Amounts are compared only within that unit and
currency; no conversion is performed. Supported units are `per_job`,
`per_hour`, `per_day`, and `per_month`. Requirements without a numeric amount,
including open-to-offers requirements, do not match compensation bounds.

Job discovery responses omit the employer reference and account details, full
street addresses, and precise coordinates. They include only the work area and
city for location.

### Matching recommendations

Worker-capable accounts can fetch ranked job suggestions from
`GET /api/matching/jobs`. Employer-capable accounts can fetch ranked worker
suggestions for a job they own from `GET /api/matching/workers/:jobId`.
Both endpoints accept `page` and `limit` and return `data`, `meta`, and a
`match.score` percentage. Recommendation responses include public display
names only; worker account IDs, contact details, private addresses, and precise
coordinates are not returned.

The worker dashboard links recommendations to the existing job details and
application flow. Employers can open recommendations from their posted jobs
and send invitations through the existing invitation endpoint.

### Private chat

Authenticated employers and workers can create a conversation from an accepted
application, accepted invitation, or pending/accepted/active hiring offer with
`POST /api/chat/conversations` using `{ "contextType": "...", "contextId": "..." }`.
Only the two participants can access it. Conversations are unique per employer,
worker, and job. Use `GET /api/chat/conversations` to list conversations and
`GET /api/chat/conversations/:conversationId/messages` to load recent history.

Socket.IO authenticates with the same JWT through `auth: { token }`. Emit
`conversation:join` with `{ conversationId }` before `message:send` with
`{ conversationId, content }`; successful sends are persisted and broadcast as
`message:new`. The client reconnects automatically and reloads message history
after joining again.

### Payments

Set `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and
`PAYMENT_ADVANCE_PERCENTAGE` in `backend/.env` before enabling payments. The
advance percentage is required at runtime and must be greater than 0 and no
greater than 100; it is never supplied by the frontend. Keep all Razorpay
secrets on the backend. `RAZORPAY_WEBHOOK_SECRET` is optional: without it,
webhook events are acknowledged but not verified or processed, and checkout
payment status continues to be verified through `POST /api/payments/verify`.
Configure the secret and `/api/payments/webhook` URL in the Razorpay dashboard
to enable webhook processing.

An employer can create an advance order only for an accepted, finalized hiring
with `POST /api/payments/create-order` and `{ "hiringId": "..." }`. The amount
is derived from `finalAgreedAmount`; order amounts use paise. Verify Checkout
responses with `POST /api/payments/verify`. Participants can view a hiring's
payment history at `GET /api/payments/hiring/:hiringId`, or their recent payment
history at `GET /api/payments/my-payments`. The backend verifies Razorpay
Checkout payment signatures and provider status. When configured, it also
verifies webhook signatures and reconciles captured, failed, and refunded
payments.

After the advance succeeds and the work is active, the worker can mark it
completed. The employer must confirm completion or report a problem before a
final payment is allowed. After confirmation, the employer can create the
remaining-balance order with `POST /api/payments/create-final-order`; the
backend subtracts successful advance payments from the finalized amount and
reports the paid percentage and balance due through the hiring payment summary.
This MVP collects payments into the configured Razorpay merchant account; it
does not provide escrow or automatically pay workers.

## Frontend

Start the backend, then run `npm install` and `npm run dev` from `frontend/`.
The Vite development server proxies `/api` requests and `/socket.io` connections
to `http://localhost:5000`; set `VITE_API_BASE_URL` when the API is hosted elsewhere. The registration
screen follows the backend contract and accepts an email address (not a phone
number), password, name, and worker/employer capabilities. The login page
stores its bearer token in the current tab's session storage; protected pages
restore the user through `GET /api/auth/me`, and sign-out revokes the backend
session.
