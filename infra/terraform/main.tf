terraform {
  required_version = ">= 1.5"

  required_providers {
    cloudflare = {
      source  = "cloudflare/cloudflare"
      version = "~> 5.0"
    }
  }

  backend "local" {}
}

provider "cloudflare" {}

locals {
  app_project_name   = "stabileo-app-${var.pages_suffix}"
  admin_project_name = "stabileo-admin-${var.pages_suffix}"

  app_pages_subdomain   = "${local.app_project_name}.pages.dev"
  admin_pages_subdomain = "${local.admin_project_name}.pages.dev"

  www_domain = "www.${var.app_domain}"
}
