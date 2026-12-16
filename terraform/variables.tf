variable "aws_region" {
  description = "AWS region for all TaskFlow resources."
  type        = string
  default     = "ap-southeast-1"

  validation {
    condition     = var.aws_region == "ap-southeast-1"
    error_message = "This project is validated for ap-southeast-1; update the validation if you intentionally change regions."
  }
}

variable "project_name" {
  description = "Short project name used in resource names and tags."
  type        = string
  default     = "taskflow"

  validation {
    condition     = can(regex("^[a-z][a-z0-9-]{1,20}$", var.project_name))
    error_message = "project_name must be lowercase letters, digits or dashes (2-21 characters)."
  }
}

variable "environment" {
  description = "Environment label applied to resources."
  type        = string
  default     = "dev"
}

variable "instance_type" {
  description = "EC2 instance type (>= 2 vCPU / 8 GiB recommended). m7i-flex.large is free-tier-eligible on this account and fits minikube plus kube-prometheus-stack; t3.large also works on paid accounts."
  type        = string
  default     = "m7i-flex.large"

  validation {
    condition     = contains(["t2.medium", "t2.large", "t3.large", "t3.xlarge", "m5.large", "m5.xlarge", "m7i-flex.large", "m7i-flex.xlarge", "c7i-flex.large", "c7i-flex.xlarge"], var.instance_type)
    error_message = "Choose a supported instance type of at least 2 vCPU; m7i-flex.large or t3.large (8 GiB) is recommended."
  }
}

variable "root_volume_size" {
  description = "Encrypted gp3 root volume size in GiB."
  type        = number
  default     = 30

  validation {
    condition     = var.root_volume_size >= 20 && var.root_volume_size <= 100
    error_message = "root_volume_size must be between 20 and 100 GiB."
  }
}

variable "key_name" {
  description = "Name of the AWS EC2 key pair used for SSH."
  type        = string

  validation {
    condition     = can(regex("^[A-Za-z0-9._-]{1,255}$", var.key_name))
    error_message = "key_name may only contain letters, digits, dots, underscores and dashes."
  }
}

variable "public_key_path" {
  description = "Path to the locally generated SSH public key (e.g. ~/.ssh/taskflow-ec2-key.pub). The private key never enters Terraform state."
  type        = string
}

variable "vpc_cidr" {
  description = "CIDR block for the dedicated TaskFlow VPC."
  type        = string
  default     = "10.20.0.0/16"
}

variable "subnet_cidr" {
  description = "CIDR block for the single public subnet."
  type        = string
  default     = "10.20.1.0/24"
}

variable "availability_zone" {
  description = "Optional availability zone. Empty string selects the first AZ in the region."
  type        = string
  default     = ""
}

variable "ssh_allowed_cidrs" {
  description = "CIDRs allowed to reach SSH (22). GitHub-hosted runners use dynamic IPs, so CI deployment needs 0.0.0.0/0 with key-only SSH; narrow this when CI is not deploying."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "app_allowed_cidrs" {
  description = "CIDRs allowed to reach the app NodePort 30080. Selenium runs from GitHub-hosted runners with dynamic IPs, so the default is open."
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "admin_allowed_cidrs" {
  description = "CIDRs allowed to reach Grafana (30030) and Prometheus (30090). Set this to your current public IP /32."
  type        = list(string)
  default     = ["127.0.0.1/32"]

  validation {
    condition     = alltrue([for cidr in var.admin_allowed_cidrs : can(cidrhost(cidr, 0))])
    error_message = "admin_allowed_cidrs must contain valid CIDR blocks, for example 203.0.113.10/32."
  }
}

variable "extra_tags" {
  description = "Additional tags merged into the default tag set."
  type        = map(string)
  default     = {}
}
