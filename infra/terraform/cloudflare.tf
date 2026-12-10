resource "cloudflare_pages_project" "app" {
  account_id        = var.account_id
  name              = local.app_project_name
  production_branch = "main"
}

resource "cloudflare_pages_project" "admin" {
  account_id        = var.account_id
  name              = local.admin_project_name
  production_branch = "main"
}

resource "cloudflare_pages_domain" "app" {
  account_id   = var.account_id
  project_name = cloudflare_pages_project.app.name
  name         = var.app_domain
}

resource "cloudflare_pages_domain" "admin" {
  account_id   = var.account_id
  project_name = cloudflare_pages_project.admin.name
  name         = var.admin_domain
}

resource "cloudflare_dns_record" "app" {
  zone_id = var.zone_id
  name    = var.app_domain
  type    = "CNAME"
  content = local.app_pages_subdomain
  proxied = true
  ttl     = 1
}

resource "cloudflare_dns_record" "admin" {
  zone_id = var.zone_id
  name    = var.admin_domain
  type    = "CNAME"
  content = local.admin_pages_subdomain
  proxied = true
  ttl     = 1
}

resource "cloudflare_dns_record" "api" {
  zone_id = var.zone_id
  name    = var.api_domain
  type    = "A"
  content = var.origin_ipv4
  proxied = true
  ttl     = 1
}

resource "cloudflare_dns_record" "www" {
  count   = var.www_redirect ? 1 : 0
  zone_id = var.zone_id
  name    = local.www_domain
  type    = "A"
  content = var.origin_ipv4
  proxied = true
  ttl     = 1
}

resource "cloudflare_ruleset" "www_redirect" {
  count   = var.www_redirect ? 1 : 0
  zone_id = var.zone_id
  name    = "Redirect www.${var.app_domain} to ${var.app_domain}"
  kind    = "zone"
  phase   = "http_request_dynamic_redirect"

  rules = [
    {
      description = "www -> apex"
      expression  = "(http.host eq \"${local.www_domain}\")"
      action      = "redirect"
      enabled     = true
      action_parameters = {
        from_value = {
          status_code           = 301
          preserve_query_string = true
          target_url = {
            expression = "concat(\"https://${var.app_domain}\", http.request.uri.path)"
          }
        }
      }
    }
  ]
}
