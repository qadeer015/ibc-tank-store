# Migrations

`npm run db:migrate` runs every `.sql` file here that is not yet recorded in the
`schema_migrations` table, in filename order. It then rewrites `../schema.sql`
from the database it just migrated.

Name files with a sortable prefix, for example `20270102_01_add_product_weight.sql`.
Never edit or rename a file once it has run anywhere.

## Write SQL that runs on both MySQL 8 (local) and TiDB (production)

- One change per `ALTER TABLE` statement. TiDB rejects several combinations that MySQL accepts.
- No `DELIMITER`, stored procedures, triggers or events. Neither TiDB nor the SQL runner supports them.
- New tables: `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`.
  Without `COLLATE`, TiDB defaults to the case-sensitive `utf8mb4_bin`.
- Give every foreign key and index a unique, descriptive name.
- To change an indexed column's type or collation, drop the index, change the column,
  then add the index again. TiDB cannot do it in place.
- Avoid `FULLTEXT`, `SPATIAL`, `SELECT ... INTO` and functional indexes.
- A migration that fails part-way is not recorded, and earlier statements stay applied.
  Keep files small.

## Applying to each environment

Both environments track their own applied migrations, so run `db:migrate` once
against each. The scripts use the `DB_*` variables; set `NODE_ENV=production` for
TiDB so that the connection uses TLS.

Because `schema.sql` is rewritten from whichever database you migrate, finish with
the local one and review the diff before committing.
