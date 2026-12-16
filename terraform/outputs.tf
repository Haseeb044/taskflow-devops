output "instance_id" {
  description = "EC2 instance ID."
  value       = aws_instance.taskflow.id
}

output "instance_public_ip" {
  description = "Elastic IP address of the TaskFlow instance."
  value       = aws_eip.taskflow.public_ip
}

output "instance_private_ip" {
  description = "Private IP address of the instance."
  value       = aws_instance.taskflow.private_ip
}

output "instance_type" {
  description = "EC2 instance type."
  value       = aws_instance.taskflow.instance_type
}

output "availability_zone" {
  description = "Availability zone of the instance."
  value       = aws_instance.taskflow.availability_zone
}

output "app_url" {
  description = "TaskFlow application URL (NodePort 30080)."
  value       = "http://${aws_eip.taskflow.public_ip}:30080"
}

output "grafana_url" {
  description = "Grafana URL (NodePort 30030), reachable from allowed admin CIDRs."
  value       = "http://${aws_eip.taskflow.public_ip}:30030"
}

output "prometheus_url" {
  description = "Prometheus URL (NodePort 30090), reachable from allowed admin CIDRs."
  value       = "http://${aws_eip.taskflow.public_ip}:30090"
}

output "ssh_command" {
  description = "SSH command template; adjust the private key path if needed."
  value       = "ssh -i ~/.ssh/${var.key_name} ubuntu@${aws_eip.taskflow.public_ip}"
}

output "ssh_host" {
  description = "Hostname/IP for Ansible inventory and GitHub Actions."
  value       = aws_eip.taskflow.public_ip
}

output "security_group_id" {
  description = "Security group attached to the instance."
  value       = aws_security_group.taskflow.id
}

output "vpc_id" {
  description = "Dedicated TaskFlow VPC ID."
  value       = aws_vpc.taskflow.id
}
