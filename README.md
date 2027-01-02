# ibc-tank-store

## Installation

```bash
git clone git@github.com:qadeer015/ibc-tank-store.git
cd ibc-tank-store
npm install
```

`npm start` and `npm run dev` build the public and admin CSS/JS bundles first.
Run `npm run build` again after changing frontend assets. Generated files in
`public/assets/dist/` are ignored by Git; Vercel runs `npm run vercel-build`
on deployment.

## Setup

1. Add a `.env` file in the project root with your database credentials and the other settings the app needs.
2. Set up the database with the commands below.

## Database

```bash
npm run db:create    # create the database and tables
npm run db:migrate   # apply pending migrations
npm run db:seed      # load test data (local databases only)
```

The database files are in `config/db/`. Before adding a migration, read the
[migration rules](config/db/migrations/README.md).

## Run the application

```bash
npm start
```

**Run the application in development mode**

```bash
npm run dev
```
