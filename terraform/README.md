# TaskFlow Terraform module

Resources created in `ap-southeast-1`:

- Dedicated VPC (`10.20.0.0/16`), one public subnet, internet gateway and route table
- Key pair from a locally generated public key (private key never enters state)
- Security group: 22 and 30080 from `ssh_allowed_cidrs` / `app_allowed_cidrs`; 30030 and 30090 from `admin_allowed_cidrs`; no inbound 80/443 or 5432. Egress is limited to TCP 80/443 plus DNS to the VPC resolver.
- Ubuntu 22.04 LTS EC2 instance (`m7i-flex.large` by default; `t3.large` also supported on paid accounts) with a 30 GiB encrypted gp3 root volume, IMDSv2 required
- Elastic IP associated with the instance

`t3.large` / `t3.medium` are rejected by this AWS account as not free-tier eligible;
`m7i-flex.large` (2 vCPU / 8 GiB) is eligible and is the tested default.

State is local (`terraform.tfstate`, git-ignored). Copy `terraform.tfvars.example` to
`terraform.tfvars`, adjust values, then:

```bash
terraform init
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
```

Estimated cost if left running: approximately US$80/month (compute + 30 GiB gp3 +
public IPv4, ap-southeast-1 on-demand, estimate). Check AWS Billing for exact figures.

Tear down with `terraform destroy`.
