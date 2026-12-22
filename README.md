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
