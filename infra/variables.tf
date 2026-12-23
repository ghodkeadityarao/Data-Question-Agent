variable "alert_email" {
  description = "Where the spending alert is sent. Put it in terraform.tfvars, which git ignores."
  type        = string
}

variable "region" {
  type    = string
  default = "us-east-2"
}

variable "name" {
  type    = string
  default = "data-question-agent"
}

variable "model" {
  type    = string
  default = "us.amazon.nova-2-lite-v1:0"
}

variable "monthly_budget_usd" {
  type    = string
  default = "5"
}

variable "requests_per_minute" {
  type    = number
  default = 10
}

variable "questions_per_day" {
  type    = number
  default = 200
}

variable "max_copies" {
  type    = number
  default = -1
}

variable "github_subject" {
  description = "The repository's OIDC subject prefix: gh api repos/OWNER/REPO/actions/oidc/customization/sub"
  type        = string
  default     = "repo:ghodkeadityarao@99025242/Data-Question-Agent@1442438526"
}
