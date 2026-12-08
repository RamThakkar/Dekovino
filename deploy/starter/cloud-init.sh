#!/bin/bash
# First boot of the starter server (Amazon Linux 2023), from Terraform's user_data:
# Docker with the Compose plugin, swap, and automatic security updates. Nothing app-specific:
# every deploy brings its own files (deploy/starter/deploy.sh). Log: /var/log/cloud-init-output.log
set -euxo pipefail

dnf install -y docker jq dnf-automatic
systemctl enable --now docker

# Docker Compose v2 (pinned). "format: raw" env files need 2.30 or later.
compose_version="v2.32.4"
mkdir -p /usr/local/lib/docker/cli-plugins
curl -fsSL "https://github.com/docker/compose/releases/download/${compose_version}/docker-compose-linux-x86_64" \
  -o /usr/local/lib/docker/cli-plugins/docker-compose
chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
docker compose version

# 2 GB of swap: a safety margin for the 4 GB server during builds of the .NET containers' JIT.
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile swap swap defaults 0 0' >> /etc/fstab
fi

# Security updates install themselves every day.
sed -i 's/^upgrade_type.*/upgrade_type = security/; s/^apply_updates.*/apply_updates = yes/' /etc/dnf/automatic.conf
systemctl enable --now dnf-automatic.timer

mkdir -p /opt/dekovino
chmod 700 /opt/dekovino
