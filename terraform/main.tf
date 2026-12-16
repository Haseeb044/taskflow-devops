data "aws_availability_zones" "available" {
  state = "available"
}

# Canonical Ubuntu 22.04 LTS (Jammy) amd64 HVM SSD image.
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]

  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server-*"]
  }

  filter {
    name   = "virtualization-type"
    values = ["hvm"]
  }

  filter {
    name   = "root-device-type"
    values = ["ebs"]
  }

  filter {
    name   = "architecture"
    values = ["x86_64"]
  }
}

locals {
  availability_zone = var.availability_zone != "" ? var.availability_zone : data.aws_availability_zones.available.names[0]

  common_tags = merge(
    {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "Terraform"
      Repository  = "taskflow-devops"
    },
    var.extra_tags,
  )
}

# ---------------------------------------------------------------------------
# Network: dedicated VPC with one public subnet and an internet gateway.
# No NAT gateway is created (keeps cost down); the instance gets an Elastic IP.
# ---------------------------------------------------------------------------
resource "aws_vpc" "taskflow" {
  cidr_block           = var.vpc_cidr
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name = "${var.project_name}-vpc"
  }
}

resource "aws_internet_gateway" "taskflow" {
  vpc_id = aws_vpc.taskflow.id

  tags = {
    Name = "${var.project_name}-igw"
  }
}

resource "aws_subnet" "public" {
  vpc_id                  = aws_vpc.taskflow.id
  cidr_block              = var.subnet_cidr
  availability_zone       = local.availability_zone
  map_public_ip_on_launch = false

  tags = {
    Name = "${var.project_name}-public-subnet"
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.taskflow.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.taskflow.id
  }

  tags = {
    Name = "${var.project_name}-public-rt"
  }
}

resource "aws_route_table_association" "public" {
  subnet_id      = aws_subnet.public.id
  route_table_id = aws_route_table.public.id
}

# ---------------------------------------------------------------------------
# Firewall: only the ports actually served are opened. 80/443 are closed until
# an ingress controller/TLS endpoint exists; PostgreSQL (5432) is never public.
# ---------------------------------------------------------------------------
resource "aws_security_group" "taskflow" {
  name_prefix = "${var.project_name}-sg-"
  description = "TaskFlow: SSH, app NodePort, and admin-only monitoring NodePorts"
  vpc_id      = aws_vpc.taskflow.id

  tags = {
    Name = "${var.project_name}-sg"
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_vpc_security_group_ingress_rule" "ssh" {
  for_each = toset(var.ssh_allowed_cidrs)

  security_group_id = aws_security_group.taskflow.id
  description       = "SSH (key-only) for operator and GitHub Actions deployment"
  ip_protocol       = "tcp"
  from_port         = 22
  to_port           = 22
  cidr_ipv4         = each.value
}

resource "aws_vpc_security_group_ingress_rule" "app" {
  for_each = toset(var.app_allowed_cidrs)

  security_group_id = aws_security_group.taskflow.id
  description       = "TaskFlow frontend NodePort (30080)"
  ip_protocol       = "tcp"
  from_port         = 30080
  to_port           = 30080
  cidr_ipv4         = each.value
}

resource "aws_vpc_security_group_ingress_rule" "grafana" {
  for_each = toset(var.admin_allowed_cidrs)

  security_group_id = aws_security_group.taskflow.id
  description       = "Grafana NodePort (30030), restricted to admin CIDRs"
  ip_protocol       = "tcp"
  from_port         = 30030
  to_port           = 30030
  cidr_ipv4         = each.value
}

resource "aws_vpc_security_group_ingress_rule" "prometheus" {
  for_each = toset(var.admin_allowed_cidrs)

  security_group_id = aws_security_group.taskflow.id
  description       = "Prometheus NodePort (30090), restricted to admin CIDRs"
  ip_protocol       = "tcp"
  from_port         = 30090
  to_port           = 30090
  cidr_ipv4         = each.value
}

# Restricted egress: HTTPS/HTTP are required for Ubuntu packages, Docker Hub,
# GitHub and Helm chart downloads. DNS is limited to the VPC resolver. No
# all-protocols egress rule is created.
resource "aws_vpc_security_group_egress_rule" "https" {
  security_group_id = aws_security_group.taskflow.id
  description       = "HTTPS egress for packages, Docker Hub, GitHub and Helm charts"
  ip_protocol       = "tcp"
  from_port         = 443
  to_port           = 443
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_egress_rule" "http" {
  security_group_id = aws_security_group.taskflow.id
  description       = "HTTP egress for Ubuntu package mirrors and CRL checks"
  ip_protocol       = "tcp"
  from_port         = 80
  to_port           = 80
  cidr_ipv4         = "0.0.0.0/0"
}

resource "aws_vpc_security_group_egress_rule" "dns_udp" {
  security_group_id = aws_security_group.taskflow.id
  description       = "DNS to the VPC resolver"
  ip_protocol       = "udp"
  from_port         = 53
  to_port           = 53
  cidr_ipv4         = var.vpc_cidr
}

resource "aws_vpc_security_group_egress_rule" "dns_tcp" {
  security_group_id = aws_security_group.taskflow.id
  description       = "DNS over TCP to the VPC resolver"
  ip_protocol       = "tcp"
  from_port         = 53
  to_port           = 53
  cidr_ipv4         = var.vpc_cidr
}

# ---------------------------------------------------------------------------
# SSH key pair: public key only. The private key stays on the operator machine
# and is later stored as a GitHub Actions secret.
# ---------------------------------------------------------------------------
resource "aws_key_pair" "taskflow" {
  key_name   = var.key_name
  public_key = file(pathexpand(var.public_key_path))

  tags = {
    Name = var.key_name
  }
}

# ---------------------------------------------------------------------------
# Elastic IP + EC2 instance
# ---------------------------------------------------------------------------
resource "aws_eip" "taskflow" {
  domain = "vpc"

  tags = {
    Name = "${var.project_name}-eip"
  }

  depends_on = [aws_internet_gateway.taskflow]
}

resource "aws_instance" "taskflow" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  subnet_id              = aws_subnet.public.id
  vpc_security_group_ids = [aws_security_group.taskflow.id]
  key_name               = aws_key_pair.taskflow.key_name

  # The Elastic IP is associated separately so the address survives instance stop/start.
  associate_public_ip_address = false

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
    instance_metadata_tags      = "disabled"
  }

  root_block_device {
    volume_type           = "gp3"
    volume_size           = var.root_volume_size
    iops                  = 3000
    throughput            = 125
    encrypted             = true
    delete_on_termination = true
  }

  instance_initiated_shutdown_behavior = "stop"

  tags = {
    Name = "${var.project_name}-ec2"
    Role = "minikube-single-node"
  }

  lifecycle {
    # New Ubuntu AMIs appear regularly; do not replace the running instance on plan.
    ignore_changes = [ami]
  }
}

resource "aws_eip_association" "taskflow" {
  instance_id   = aws_instance.taskflow.id
  allocation_id = aws_eip.taskflow.id
}
