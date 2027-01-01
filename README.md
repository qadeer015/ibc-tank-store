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
SESSION_SECRET=<independent-random-session-secret>
TINYMCE_API_KEY=<tinymce-cloud-browser-key>
```

Contact submission notifications are sent by email when enabled in settings.
`TINYMCE_API_KEY` configures the admin editor; TinyMCE Cloud
embeds this key in the browser script URL, so treat it as public and restrict
its allowed domains in Tiny Cloud. Without it, admin textareas remain usable
but the rich text editor is unavailable.

### Credential exposure response

The application no longer accepts or issues the legacy settings JWT; it clears
that cookie when presented. This cannot revoke copies already obtained: revoke
the exposed Discord webhook in Discord; the application no longer uses Discord
notifications. Rotate the TinyMCE key and configure
its allowed domains. Audit and rotate any other credentials previously stored
in settings, as their prior exposure cannot be undone. Remove legacy secret
values from database backups and logs according to your retention policy.

After backing up the database and configuring the editor key, apply the cleanup
migration once to remove the old integration settings and credentials:

```bash
mysql -u <database-user> -p <database-name> < database_schema/migrations/remove_legacy_integration_credentials.sql
```

`SETTING_SECRET` is no longer used for settings. Configure `SESSION_SECRET`
independently; rotate it if compromised, reused, or as a precaution. Rotating it
without retaining the old secret signs out all existing sessions on all
instances; coordinate the rollout and protect the session store and backups.
The session cookie is HTTP-only, secure in production, and uses SameSite=None
in production. Review that cross-site setting against deployment requirements.

## Database Setup

Run the following commands to set up the database schema and seed data:

**Create tables**

```bash
npm run db:create
```

**Upgrade an existing database for category navigation**

Back up the database, then apply this migration once before deploying:

```bash
mysql -u <database-user> -p <database-name> < database_schema/migrations/add_category_featured.sql
```

In the admin category form, mark active categories as featured to show them in
the main navigation and footer; other active categories appear under More
Categories. Navigation is cached in a signed, HTTP-only cookie for 15 minutes,
so changes may take that long to appear. If the category list exceeds the
browser cookie size limit, navigation is loaded from the database instead.
Other page content, such as homepage category descriptions, may still query
the database independently of this navigation cache.

**Seed data**

```bash
npm run db:seed
```

**Upgrade an existing database for contact and quote submissions**

Back up the database, then apply this migration before deploying. It adds only
the missing columns. New installations using the schema already include them.

```bash
mysql -u <database-user> -p <database-name> < database_schema/migrations/add_quote_request_columns.sql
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

The sitemap omits `lastmod` until reliable page-level modification dates are
available. Product entries are retained regardless of stock or category status;
review availability and content before changing which products are listed.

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
