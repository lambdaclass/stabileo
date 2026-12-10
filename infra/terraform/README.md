# Cloudflare infrastructure

Terraform for the Cloudflare side of stabileo: the two Pages projects per
environment (app and admin), their custom domains and DNS records, the API
hostname DNS record pointing at the Hetzner host, and the `www` -> apex redirect
(production only).

## Layout

| File | What |
|---|---|
| `main.tf` | Terraform/provider config and locals |
| `variables.tf` | Input variables |
| `cloudflare.tf` | Pages projects, Pages domains, DNS records, www redirect ruleset |
| `outputs.tf` | Project names, pages.dev subdomains, hostnames |
| `envs/*.tfvars.example` | One variable file per environment |

State is local (`backend "local"`). The state file holds no secrets, but it
describes the live accounts: keep it out of git (`.gitignore` does).

## Prerequisites

- Terraform >= 1.5
- `CLOUDFLARE_API_TOKEN` with:
  - Account: `Cloudflare Pages Edit`
  - Zone: `DNS Edit`, and `Dynamic Redirect Rules Edit` when `www_redirect = true`

## Setup

```bash
cd infra/terraform
cp envs/staging.tfvars.example envs/staging.tfvars
# edit account_id, zone_id, origin_ipv4, domains
terraform init
terraform plan -var-file=envs/staging.tfvars
terraform apply -var-file=envs/staging.tfvars
```

Production is the same, with its own var file:

```bash
terraform plan -var-file=envs/production.tfvars
```

`envs/*.tfvars.example` are checked in; real `.tfvars` files are not.

## Existing records

Some records already exist in the zone: staging.stabileo.com and
admin.staging.stabileo.com point at the Hetzner host; in production so do
stabileo.com, www.stabileo.com and admin.stabileo.com. List the ID of each
record Terraform will create:

```bash
curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records?name=<host>" \
  | jq -r '.result[] | "\(.id) \(.type) \(.name) \(.content)"'
```

Terraform creates a CNAME for the app and admin domains and A records for the
API hostname and www. A record whose type differs cannot be imported into the
other type, so delete it first, then let Terraform create it:

```bash
curl -X DELETE -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/dns_records/<record_id>"
```

Or import an existing record whose type already matches:

```bash
terraform import -var-file=envs/staging.tfvars cloudflare_dns_record.app '<zone_id>/<record_id>'
terraform import -var-file=envs/staging.tfvars cloudflare_dns_record.admin '<zone_id>/<record_id>'
terraform import -var-file=envs/staging.tfvars cloudflare_dns_record.api '<zone_id>/<record_id>'
terraform import -var-file=envs/staging.tfvars 'cloudflare_dns_record.www[0]' '<zone_id>/<record_id>'
```

Find an existing dynamic redirect ruleset and import it. A zone holds only one
ruleset in phase `http_request_dynamic_redirect`:

```bash
curl -s -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE_ID/rulesets" | jq
terraform import -var-file=envs/production.tfvars 'cloudflare_ruleset.www_redirect[0]' 'zones/<zone_id>/<ruleset_id>'
```

Filter on phase `http_request_dynamic_redirect` to pick the ruleset ID. Importing
replaces the ruleset's other rules, so move them into Terraform first.

Replacing the apex and app records is the DNS cut-over itself: do it only after
the Pages projects have a successful deployment.

## Applying

Applying is done by a person, from a checkout of this repo with the token
exported. Never wire `terraform apply` into CI.
