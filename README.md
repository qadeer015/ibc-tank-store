# ibc-tank-store

## Installation

```bash
git clone git@github.com:qadeer015/ibc-tank-store.git
cd ibc-tank-store
npm install
```

Create a `.env` file in the root directory and add the following environment variables:

```bash
DB_USER=<your-database-username>
DB_PASS=<your-database-password>
DB_NAME=<your-database-name>
```

## Database Setup

Run the following commands to set up the database schema and seed data:

**Create tables**

```bash
npm run db:create
```

**Seed data**

```bash
npm run db:seed
```

**Upgrade an existing database for contact submissions**

Back up the database, then apply this migration once before deploying the
contact form changes. New installations using the schema already include it.

```bash
mysql -u <database-user> -p <database-name> < database_schema/migrations/add_contact_city_and_subject.sql
```

**Upgrade an existing database for product slugs**

Back up the database, then apply `database_schema/migrations/add_product_slugs.sql`
once before deploying the slug-enabled application. The migration requires MySQL 8+
or MariaDB with `REGEXP_REPLACE` and generates slugs from product names. Duplicate
names and names ending in a reserved suffix get an ID suffix to ensure uniqueness.
Existing products retain their generated slugs when their names change; new products
receive unique slugs automatically.

```bash
mysql -u <database-user> -p <database-name> < database_schema/migrations/add_product_slugs.sql
```

Verify product specifications and certifications in the product records before
publishing food-grade, HDPE, UN-rating, or fuel-compatibility claims. The slug
migration does not establish those claims.

To test the migration against temporary tables in the configured database:

```bash
TEST_PRODUCT_SLUG_MIGRATION=1 node --test tests/productSlugs.test.js
```

**Reset everything(Tables and data)**

```bash
npm run db:reset
```

## Run the application

```bash
npm start 
```

**Run the application in development mode**

```bash
npm run dev
```
