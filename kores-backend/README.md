# KORES Backend

For complete macOS/PostgreSQL installation steps, role behavior, workbook import notes, and test instructions, see [`../README_BACKEND_SETUP.md`](../README_BACKEND_SETUP.md).

## Runtime

- Node.js 20+
- Express, Prisma, PostgreSQL
- JWT and bcryptjs authentication
- Multer and XLSX workbook processing
- Development API port: `5001` (configured in `.env`)

## Scripts

```bash
npm run db:migrate
npm run db:seed
npm run dev
npm test
```

The integration test command uses the configured local database, so run migrations and seed the administrator first.

## API access groups

- Public: `POST /api/auth/login`
- Authenticated: `GET /api/auth/me`, `POST /api/auth/logout`
- Admin: `/api/users`, `/api/clients`, `/api/assignments`
- Admin and employee: `/api/datasets`, `/api/shipments`, `/api/dashboard`
- Client: `/api/client/dashboard`, `/api/client/shipments`

Client APIs derive the company scope from the authenticated account and shipment assignment relation. They never accept a browser-supplied client ID as authorization.
