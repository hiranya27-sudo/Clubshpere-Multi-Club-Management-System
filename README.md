# ClubSphere

Week 1 member 1 implementation provides:

- React/Vite and Express/Mongoose Docker services
- MongoDB persistent storage
- JWT registration/login
- bcrypt password hashing
- User, Club, and ClubMembership schemas
- Server-derived club-role authorization
- Club CRUD for authenticated club administrators
- JWT-authenticated Socket.IO connections and club-room membership
- Member profiles with club-scoped create, read, update, and delete endpoints
- Membership applications with submit and Club Admin review workflows

## Run

```powershell
Copy-Item .env.example .env
docker compose up --build
```

Open `http://localhost:5173`.

API health:

```powershell
curl http://localhost:5000/api/health
```

## API conventions

- Success/error responses use JSON.
- Protected requests require `Authorization: Bearer <token>`.
- Club-scoped requests send `x-club-id: <clubId>`.
- Authorization failures return `401` or `403`.

## Member 2 membership APIs

- `GET /api/clubs/discover`
- `GET /api/clubs/:clubId/member-profile`
- `POST /api/clubs/:clubId/member-profile`
- `PATCH /api/clubs/:clubId/member-profile`
- `DELETE /api/clubs/:clubId/member-profile`
- `POST /api/clubs/:clubId/membership-applications`
- `GET /api/clubs/:clubId/membership-applications/mine`
- `GET /api/clubs/:clubId/membership-applications`
- `PATCH /api/clubs/:clubId/membership-applications/:applicationId/review`

## API contract

### Authentication

POST /api/auth/register
POST /api/auth/login
GET /api/auth/memberships
POST /api/auth/active-club

### Clubs

GET /api/clubs
POST /api/clubs
GET /api/clubs/:clubId
PATCH /api/clubs/:clubId
DELETE /api/clubs/:clubId

### Authentication header

Authorization: Bearer <JWT>

### Club context header

x-club-id: <clubId>

### Standard success and error format

Successful responses use JSON objects or arrays.

Errors use:

{
"message": "Human-readable description"
}

### Status codes

400 - Invalid input
401 - Missing or invalid authentication
403 - Forbidden or inactive club membership
404 - Record not found
409 - Duplicate record
500 - Unexpected server error
