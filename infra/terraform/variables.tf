variable "account_id" {
  description = "Cloudflare account ID."
  type        = string
}

variable "zone_id" {
  description = "Cloudflare zone ID for the stabileo.com zone."
  type        = string
}

variable "pages_suffix" {
  description = "Environment suffix appended to the Pages project names (staging, production)."
  type        = string
}

variable "app_domain" {
  description = "Public hostname of the app (staging.stabileo.com, stabileo.com)."
  type        = string
}

variable "admin_domain" {
  description = "Public hostname of the admin site (admin.staging.stabileo.com, admin.stabileo.com)."
  type        = string
}

variable "api_domain" {
  description = "Public hostname of the API (api.staging.stabileo.com, api.stabileo.com)."
  type        = string
}

variable "origin_ipv4" {
  description = "IPv4 address of the Hetzner host serving this environment."
  type        = string
}

variable "www_redirect" {
  description = "Whether to redirect www.<app_domain> to https://<app_domain>. True for production only."
  type        = bool
  default     = false
}
