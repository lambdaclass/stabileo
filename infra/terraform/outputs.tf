output "app_project_name" {
  description = "Pages project name of the app."
  value       = cloudflare_pages_project.app.name
}

output "admin_project_name" {
  description = "Pages project name of the admin site."
  value       = cloudflare_pages_project.admin.name
}

output "app_pages_subdomain" {
  description = "pages.dev subdomain of the app project."
  value       = local.app_pages_subdomain
}

output "admin_pages_subdomain" {
  description = "pages.dev subdomain of the admin project."
  value       = local.admin_pages_subdomain
}

output "app_domain" {
  description = "App hostname."
  value       = var.app_domain
}

output "admin_domain" {
  description = "Admin hostname."
  value       = var.admin_domain
}

output "api_domain" {
  description = "API hostname."
  value       = var.api_domain
}
