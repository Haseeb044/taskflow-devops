# TaskFlow Terraform module

Resources created in `ap-southeast-1`:

- Dedicated VPC (`10.20.0.0/16`), one public subnet, internet gateway and route table
- Key pair from a locally generated public key (private key never enters state)
- Security group: 22 and 30080 from `ssh_allowed_cidrs` / `app_allowed_cidrs`; 30030 and 30090 from `admin_allowed_cidrs`; no 80/443, no 5432
- Ubuntu 22.04 LTS EC2 instance (`t3.large` by default) with a 30 GiB encrypted gp3 root volume, IMDSv2 required
- Elastic IP associated with the instance

State is local (`terraform.tfstate`, git-ignored). Copy `terraform.tfvars.example` to
`terraform.tfvars`, adjust values, then:

```bash
terraform init
terraform validate
terraform plan -out=tfplan
terraform apply tfplan
```

Tear down with `terraform destroy`.
