"""Cloudflare resources for hbt (hbt.hccs.dev), in the HCCS account.

- R2 bucket `hbt`, the Worker's `HBT_BUCKET`: data files, README screenshots, the NYMTC watcher's state. It predates
  this program, so it's imported, and protected.
- D1 database `hbt-telemetry`, the Worker's `DB`: visits and client errors (`@open-athena/auth/public-site`).

The Worker's code, bindings and secrets stay with wrangler (`www/wrangler.jsonc`, deployed by
`.github/workflows/deploy-worker.yml`). This program makes what those bindings name, and exports the ids they need.
"""
import os

import pulumi
import pulumi_cloudflare as cf

config = pulumi.Config()
account_id = os.environ.get('CLOUDFLARE_ACCOUNT_ID') or config.require('cloudflare_account_id')

bucket = cf.R2Bucket(
    'hbt',
    account_id=account_id,
    name='hbt',
    opts=pulumi.ResourceOptions(import_=f'{account_id}/hbt/default', protect=True),
)

telemetry = cf.D1Database(
    'hbt-telemetry',
    account_id=account_id,
    name='hbt-telemetry',
    opts=pulumi.ResourceOptions(protect=True),
)

pulumi.export('r2_bucket', bucket.name)
# `www/wrangler.jsonc`'s `d1_databases[0].database_id`
pulumi.export('telemetry_database_id', telemetry.id)
