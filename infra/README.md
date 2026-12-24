# hbt Cloudflare resources (Pulumi)

The R2 bucket `hbt` (imported) and the D1 database `hbt-telemetry`, in the HCCS account. The Worker's code, bindings and secrets stay with wrangler ([`../www/wrangler.jsonc`]); this makes what those bindings name. Same layout as `crashes/infra`: Python, `pulumi-cloudflare`, and state kept in git under `state/`, encrypted with a passphrase.

## Run

From the repo root, whose `.envrc` has `CLOUDFLARE_API_TOKEN` (hbt's "hbt deploy" token, which has D1 Write and Workers R2 Storage Read for this, besides what deploys need) and `PULUMI_CONFIG_PASSPHRASE`:

```bash
python -m venv infra/venv && infra/venv/bin/pip install -r infra/requirements.txt
pulumi -C infra stack select hccs
pulumi -C infra preview
pulumi -C infra up
pulumi -C infra stack output telemetry_database_id   # → www/wrangler.jsonc
```

[`../www/wrangler.jsonc`]: ../www/wrangler.jsonc
