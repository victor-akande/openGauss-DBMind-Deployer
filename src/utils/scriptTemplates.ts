export interface DeploymentConfig {
  architecture: "x86_64" | "aarch64";
  dbHost: string;
  dbPort: number;
  dbName: string;
  dbUser: string;
  dbPass: string;
  installDir: string;
  webHost: string;
  webPort: number;
  promPort: number;
  opPort: number;
  nodePort: number;
  cmdPort: number;
  reprocessPort: number;
}

function path_dirname(p: string): string {
  const parts = p.split("/");
  parts.pop();
  return parts.join("/") || "/";
}

export function generateSetupScript(config: DeploymentConfig): string {
  const isAarch = config.architecture === "aarch64";
  
  const dbmindTarname = isAarch
    ? "dbmind-installer-aarch64-python3.10.sh.tar.gz"
    : "dbmind-installer-x86_64-python3.10.sh.tar.gz";
  const dbmindInstaller = isAarch
    ? "dbmind-installer-aarch64-python3.10.sh"
    : "dbmind-installer-x86_64-python3.10.sh";
  
  const promTarname = isAarch
    ? "prometheus-2.51.1.linux-arm64.tar.gz"
    : "prometheus-2.51.1.linux-amd64.tar.gz";
  const promDir = isAarch
    ? "prometheus-2.51.1.linux-arm64"
    : "prometheus-2.51.1.linux-amd64";

  const nodeTarname = isAarch
    ? "node_exporter-1.7.0.linux-arm64.tar.gz"
    : "node_exporter-1.7.0.linux-amd64.tar.gz";
  const nodeDir = isAarch
    ? "node_exporter-1.7.0.linux-arm64"
    : "node_exporter-1.7.0.linux-amd64";

  const parentDir = path_dirname(config.installDir);

  return `#!/usr/bin/env bash
# =========================================================================
# openGauss DBMind Deployment Tool Orchestrator
# Auto-generated based on user configurations.
# Target Architecture: ${config.architecture}
# Active Date: ${new Date().toISOString().split("T")[0]}
# =========================================================================

set -euo pipefail

# Capture the directory where the script and config files reside
SCRIPT_DIR="$(cd "$(dirname "\${BASH_SOURCE[0]}")" && pwd)"

# Output colors
GREEN="\\e[32m"
YELLOW="\\e[33m"
RED="\\e[31m"
BLUE="\\e[34m"
NC="\\e[0m"

log_info() { echo -e "\${GREEN}[INFO] $(date '+%Y-%m-%d %H:%M:%S') - \$1\${NC}"; }
log_warn() { echo -e "\${YELLOW}[WARN] $(date '+%Y-%m-%d %H:%M:%S') - \$1\${NC}"; }
log_err() { echo -e "\${RED}[ERROR] $(date '+%Y-%m-%d %H:%M:%S') - \$1\${NC}"; }

# Verbose logger file
LOG_FILE="\$SCRIPT_DIR/dbmind_deploy_$(date '+%Y%m%d_%H%M%S').log"
exec > >(tee -a "\$LOG_FILE") 2>&1

log_info "Starting openGauss DBMind Setup Process"
log_info "Verbose setup records will be saved to: \$LOG_FILE"

# =========================================================================
# Step 1: System Pre-flight Checks & Directory Preparation
# =========================================================================
log_info "Step 1: System Preflight Checks & Directories"

# Check for and automatically install 'expect' utility
if ! command -v expect &>/dev/null; then
  log_warn "'expect' utility is not installed. Attempting automatic installation..."
  set +e 
  if command -v dnf &>/dev/null; then
    sudo dnf install -y expect
  elif command -v yum &>/dev/null; then
    sudo yum install -y expect
  elif command -v apt-get &>/dev/null; then
    sudo apt-get update && sudo apt-get install -y expect
  else
    log_err "No compatible package manager (yum/dnf/apt) found to install 'expect'."
    exit 1
  fi
  set -e 

  if ! command -v expect &>/dev/null; then
    log_err "Automated installation of 'expect' failed."
    exit 1
  fi
  log_info "'expect' installed successfully."
fi

DETECTED_ARCH=$(uname -m)
log_info "Detected Host Architecture: \$DETECTED_ARCH"
if [ "\$DETECTED_ARCH" != "${config.architecture === "aarch64" ? "aarch64" : "x86_64"}" ]; then
  log_warn "Configured target arch is ${config.architecture}, but host reported \$DETECTED_ARCH!"
fi

log_info "Preparing directory structure"
mkdir -p /opt/software
mkdir -p "${config.installDir}"

# =========================================================================
# Step 2: Database Provisioning
# =========================================================================
log_info "Step 2: Schema provisioning in openGauss database"

if command -v gs_guc &>/dev/null && [ -n "\${PGDATA:-}" ]; then
  log_info "Temporarily setting password_encryption_type=1..."
  gs_guc reload -D "\$PGDATA" -c "password_encryption_type=1" || log_warn "Failed to set encryption type 1. Verify PGDATA is correct."
else
  log_warn "gs_guc not found or PGDATA environment variable not set. SASL authentication error may occur."
fi

if command -v gsql &>/dev/null; then
  log_info "Executing DB User Creation and Grants..."
  gsql -p ${config.dbPort} -d ${config.dbName} -c "create user ${config.dbUser} password '${config.dbPass}';" || \
  gsql -p ${config.dbPort} -d ${config.dbName} -c "alter user ${config.dbUser} password '${config.dbPass}';"
  
  gsql -p ${config.dbPort} -d ${config.dbName} -c "alter user ${config.dbUser} monadmin;" || true
  gsql -p ${config.dbPort} -d ${config.dbName} -c "grant all privileges to ${config.dbUser};" || true
else
  log_err "gsql command line tool not in PATH. Please run the commands manually or source the env."
  exit 1
fi

if command -v gs_guc &>/dev/null && [ -n "\${PGDATA:-}" ]; then
  log_info "Restoring password_encryption_type=2..."
  gs_guc reload -D "\$PGDATA" -c "password_encryption_type=2" || log_warn "Failed to restore encryption type 2."
fi

if command -v gsql &>/dev/null; then
  log_info "Creating Administrative Metadatabase..."
  gsql -p ${config.dbPort} -d ${config.dbName} -c "create database metadatabase owner ${config.dbUser};" || log_warn "Database metadatabase may already exist"
fi

# =========================================================================
# Step 3: DBMind Download & Install
# =========================================================================
log_info "Step 3: Download and Install DBMind"

DBMIND_URL="https://opengauss.obs.cn-south-1.myhuaweicloud.com/5.0.0/dbmind/${config.architecture === "aarch64" ? "arm" : "x86"}/${dbmindTarname}"

cd /opt/software
if [ ! -f "${dbmindTarname}" ]; then
  log_info "Downloading DBMind package..."
  wget -O "${dbmindTarname}" "\$DBMIND_URL" || curl -L -o "${dbmindTarname}" "\$DBMIND_URL"
fi

tar -zxvf "${dbmindTarname}" -C "${parentDir}"
cd "${parentDir}"

log_info "Executing DBMind Installer script using expect"
expect -c '
set timeout -1
spawn sh ${dbmindInstaller}

expect "confirm the location"
send "\\r"

expect "enviroment variable?"
send "yes\\r"

expect eof
'
log_info "DBMind Installer completed."

if [ -f ~/.bashrc ]; then
  set +u
  source ~/.bashrc || true
  set -u
fi

# =========================================================================
# Step 4: Python Virtual Environment
# =========================================================================
log_info "Step 4: Configuring Python Virtual Environment dependencies"
mkdir -p ~/.pip
cat > ~/.pip/pip.conf <<EOF
[global]
index-url = http://mirrors.aliyun.com/pypi/simple/
trusted-host = mirrors.aliyun.com
timeout = 120
EOF

${config.installDir}/python/bin/python -m pip install -r ${config.installDir}/requirements-${isAarch ? "aarch64" : "x86"}.txt
${config.installDir}/python/bin/python -m pip install python-multipart
log_info "Python packages installed successfully."

# =========================================================================
# Step 5: Node Exporter Download & Start
# =========================================================================
log_info "Step 5: Node Exporter Setup"

NODE_URL="https://github.com/prometheus/node_exporter/releases/download/v1.7.0/${nodeTarname}"

cd /opt/software
if [ ! -f "${nodeTarname}" ]; then
  log_info "Downloading Node Exporter..."
  wget -O "${nodeTarname}" "\$NODE_URL" || curl -L -o "${nodeTarname}" "\$NODE_URL"
fi

tar -zxvf "${nodeTarname}"
cd "${nodeDir}"
log_info "Starting Node Exporter..."
./node_exporter --web.listen-address="0.0.0.0:${config.nodePort}" > "\$SCRIPT_DIR/node_exporter.log" 2>&1 &
sleep 2

# =========================================================================
# Step 6: DBMind Component Exporters Start
# =========================================================================
log_info "Step 6: Starting DBMind Exporters"

log_info "Starting cmd_exporter on port ${config.cmdPort}..."
${config.installDir}/gs_dbmind component cmd_exporter --web.listen-address 0.0.0.0 --web.listen-port ${config.cmdPort} --disable-https > "\$SCRIPT_DIR/cmd_exporter.log" 2>&1 &
sleep 2

log_info "Starting opengauss_exporter on port ${config.opPort}..."
password_encoded=$(echo "${config.dbPass}" | sed 's/@/%40/g')
${config.installDir}/gs_dbmind component opengauss_exporter --url "postgresql://${config.dbUser}:\$password_encoded@${config.dbHost}:${config.dbPort}/${config.dbName}" --web.listen-address 0.0.0.0 --web.listen-port ${config.opPort} --log.level info --disable-https > "\$SCRIPT_DIR/opengauss_exporter.log" 2>&1 &
sleep 3

# =========================================================================
# Step 7: Prometheus Download, Config & Start
# =========================================================================
log_info "Step 7: Prometheus Setup"

PROM_URL="https://github.com/prometheus/prometheus/releases/download/v2.51.1/${promTarname}"

cd /opt/software
if [ ! -f "${promTarname}" ]; then
  log_info "Downloading Prometheus..."
  wget -O "${promTarname}" "\$PROM_URL" || curl -L -o "${promTarname}" "\$PROM_URL"
fi

tar -zxvf "${promTarname}"
cd "${promDir}"

cp -f "\$SCRIPT_DIR/prometheus.yml" prometheus.yml || log_warn "Could not copy prometheus.yml"

log_info "Starting Prometheus time-series database..."
./prometheus --config.file=prometheus.yml --web.listen-address="0.0.0.0:${config.promPort}" --web.enable-admin-api --web.enable-lifecycle --storage.tsdb.retention.time=1w > "\$SCRIPT_DIR/prometheus.log" 2>&1 &
sleep 3

# =========================================================================
# Step 8: Reprocessing Exporter
# =========================================================================
log_info "Step 8: Starting DBMind reprocessing_exporter"
${config.installDir}/gs_dbmind component reprocessing_exporter ${config.dbHost} ${config.promPort} --web.listen-address 0.0.0.0 --web.listen-port ${config.reprocessPort} --disable-https > "\$SCRIPT_DIR/reprocessing_exporter.log" 2>&1 &
sleep 2

# =========================================================================
# Step 9: DBMind Service Setup & Start
# =========================================================================
log_info "Step 9: Configuring & Launching DBMind Main Service"
CONF_DIR="${config.installDir}/dbmindconf"

${config.installDir}/gs_dbmind service setup -c "\$CONF_DIR" || true
cp -f "\$SCRIPT_DIR/dbmind.conf" "\$CONF_DIR/dbmind.conf" || log_warn "Failed to override dbmind.conf."

log_info "Initializing DBMind schema metadata..."
echo "K" | ${config.installDir}/gs_dbmind service setup --initialize -c "\$CONF_DIR" || log_warn "Schema initialization warning (may already exist)."

log_info "Starting main DBMind service engine..."
${config.installDir}/gs_dbmind service start -c "\$CONF_DIR" > "\$SCRIPT_DIR/dbmind_service.log" 2>&1 &
sleep 5

log_info "DEPLOYMENT COMPLETE!"
echo "---------------------------------------------------------"
echo "DBMind Web-UI Portal: http://${config.webHost}:${config.webPort}/"
echo "Prometheus TSDB Status: http://${config.dbHost}:${config.promPort}/"
echo "---------------------------------------------------------"
`;
}

export function generateStartupScript(config: DeploymentConfig): string {
  const isAarch = config.architecture === "aarch64";
  const nodeDir = isAarch
    ? "node_exporter-1.7.0.linux-arm64"
    : "node_exporter-1.7.0.linux-amd64";
  const promDir = isAarch
    ? "prometheus-2.51.1.linux-arm64"
    : "prometheus-2.51.1.linux-amd64";
  
  const password_encoded = config.dbPass.replace(/@/g, "%40");

  return `#!/bin/bash

echo "======================================================="
echo " Starting System & Database Background Components      "
echo "======================================================="

sudo sysctl -w net.ipv4.tcp_tw_reuse=1
sudo kill -9 \$(sudo lsof -t -i:${config.nodePort},${config.promPort},${config.webPort},${config.reprocessPort},${config.cmdPort},${config.opPort}) 2>/dev/null || true


# Switch to 'omm' user for the remaining commands
echo "Switching to 'omm' user to initialize openGauss and DBMind..."
su - omm -c '
# Ensure environment variables are loaded
source /home/omm/.bashrc

echo "[1/7] Starting openGauss Database Instance..."
gs_om -t start

echo "[2/7] Starting Node Exporter..."
nohup /opt/software/${nodeDir}/node_exporter > /opt/software/${nodeDir}/node_exporter.log 2>&1 &

echo "[3/7] Starting DBMind cmd_exporter..."
gs_dbmind component cmd_exporter --web.listen-address 0.0.0.0 --web.listen-port ${config.cmdPort} --disable-https

echo "[4/7] Starting DBMind opengauss_exporter..."
gs_dbmind component opengauss_exporter --url "postgresql://${config.dbUser}:${password_encoded}@${config.dbHost}:${config.dbPort}/${config.dbName}" --web.listen-address 0.0.0.0 --web.listen-port ${config.opPort} --disable-https

echo "[5/7] Starting Prometheus Server..."
nohup /opt/software/${promDir}/prometheus \\
    --config.file=/opt/software/${promDir}/prometheus.yml \\
    --web.enable-admin-api \\
    --web.enable-lifecycle \\
    --storage.tsdb.retention.time=1w \\
    > /opt/software/${promDir}/prometheus.log 2>&1 &

echo "[6/7] Starting DBMind reprocessing_exporter..."
gs_dbmind component reprocessing_exporter ${config.dbHost} ${config.promPort} --web.listen-address 0.0.0.0 --web.listen-port ${config.reprocessPort} --disable-https

echo "[7/7] Starting Main DBMind Service..."
gs_dbmind service start -c ${config.installDir}/dbmindconf
'

echo "======================================================="
echo " All background components have been successfully started!"
echo "======================================================="
`;
}

export function generateDBMindConf(config: DeploymentConfig): string {
  return `# Copyright (c) 2022 Huawei Technologies Co.,Ltd.
#
# openGauss is licensed under Mulan PSL v2.
# You can use this software according to the terms and conditions of the Mulan PSL v2.
# You may obtain a copy of Mulan PSL v2 at:
#
#          http://license.coscl.org.cn/MulanPSL2
#
# THIS SOFTWARE IS PROVIDED ON AN "AS IS" BASIS, WITHOUT WARRANTIES OF ANY KIND,
# EITHER EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO NON-INFRINGEMENT,
# MERCHANTABILITY OR FIT FOR A PARTICULAR PURPOSE.
# See the Mulan PSL v2 for more details.

[TSDB]
name = prometheus # The type of time-series database. Options: prometheus.
host = ${config.dbHost} # Address of time-series database.
port = ${config.promPort} # Port to connect to time-series database.
username = (null) # User name to connect to time-series database.
password = (null) # Password to connect to time-series database.
ssl_certfile = (null) # The certificate file for ssl connections.
ssl_keyfile = (null) # Certificate private key file.
ssl_keyfile_password = (null) # Password for ssl keyfile.
ssl_ca_file = (null)  # CA certificate to validate requests.

[METADATABASE]
dbtype = opengauss # Database type. Options: sqlite, opengauss, postgresql.
host = ${config.dbHost} # Address of meta-data database.
port = ${config.dbPort} # Port to connect to meta-data database.
username = ${config.dbUser} # User name to connect to meta-data database.
password = ${config.dbPass}  # Plain-text password config prior to DBMind --initialize
database = metadatabase # Database name to connect to meta-data database.

[WORKER]
process_num = 2  # Number of worker processes on a local node. Less than or equal to zero means adaptive.

[AGENT]
master_url = # Autodiscovery mode will be started automatically if null.
username = ${config.dbUser} # Username to login the monitoring database. Credential for agent.
password = ${config.dbPass}  # Password to login the monitoring database. Credential for agent.
ssl_certfile = (null) 
ssl_keyfile = (null) 
ssl_keyfile_password = (null) 
ssl_ca_file = (null)  

[TIMED_TASK]
task = discard_expired_results,self_monitoring,daily_inspection,weekly_inspection,slow_sql_diagnosis,knob_recommend,slow_query_killer  # select the scheduled task to start, separated by ','.
self_monitoring_interval = 30  # unit: second.
slow_sql_diagnosis_interval = 30  
index_recommend_interval = 30  
knob_recommend_interval = 30  
slow_query_killer_interval = 30  
discard_expired_results_interval = 30  

[WEB-SERVICE]
host = ${config.webHost}  # Which host to bind for DBMind web UI service. '0.0.0.0' means to bind all.
port = ${config.webPort}  # Port to listen for web service.
ssl_certfile = (null) 
ssl_keyfile = (null) 
ssl_keyfile_password = (null) 
ssl_ca_file = (null)  

[LOG]
maxbytes = 10485760 # Default is 10Mb. Maximum size of a single log file.
backupcount = 1 # Number of backups of log files.
level = INFO  # Options: DEBUG, INFO, WARNING, ERROR.
log_directory = logs  # Directory to log.
`;
}

export function generatePrometheusYml(config: DeploymentConfig): string {
  return `# my global config
global:
  scrape_interval: 15s # Set the scrape interval to every 15 seconds. Default is every 1 minute.
  evaluation_interval: 15s # Evaluate rules every 15 seconds. The default is every 1 minute.

# Alertmanager configuration
alerting:
  alertmanagers:
    - static_configs:
        - targets:
          # - alertmanager:9093

# Load rules once and periodically evaluate them
rule_files:
  # - "first_rules.yml"

# A scrape configuration containing exactly one endpoint to scrape:
scrape_configs:
  # The job name is added as a label 'job=<job_name>' to any timeseries.
  - job_name: "prometheus"
    static_configs:
      - targets: ["${config.dbHost}:${config.promPort}"]

  - job_name: "opengauss_exporter"
    static_configs:
      - targets: ["${config.dbHost}:${config.opPort}"]

  - job_name: "node_exporter"
    static_configs:
      - targets: ["${config.dbHost}:${config.nodePort}"]

  - job_name: "reprocessing_exporter"
    static_configs:
      - targets: ["${config.dbHost}:${config.reprocessPort}"]

  - job_name: "cmd_exporter"
    static_configs:
      - targets: ["${config.dbHost}:${config.cmdPort}"]
`;
}

export function generateManualInstallGuide(config: DeploymentConfig): string {
  const isAarch = config.architecture === "aarch64";
  const dbmindInstaller = isAarch
    ? "dbmind-installer-aarch64-python3.10.sh"
    : "dbmind-installer-x86_64-python3.10.sh";
    
  return `### Manual Step-by-Step Installation Commands

Follow these native commands directly in your terminal under the \`omm\` system user context.

#### 1. Setup Environment
\`\`\`bash
# Create directories
mkdir -p /opt/software
\`\`\`

#### 2. Provision OpenGauss DB Schema
Connect using \`gsql\` and execute schema setup first:
\`\`\`sql
-- Temporarily set encryption type for driver compatibility
gs_guc reload -D /path/to/data/dn -c 'password_encryption_type=1'

-- Create monitor user
gsql -p ${config.dbPort} -d ${config.dbName} -c "CREATE USER ${config.dbUser} PASSWORD '${config.dbPass}';"
gsql -p ${config.dbPort} -d ${config.dbName} -c "ALTER USER ${config.dbUser} MONADMIN;"
gsql -p ${config.dbPort} -d ${config.dbName} -c "GRANT ALL PRIVILEGES TO ${config.dbUser};"

-- Revert encryption type
gs_guc reload -D /path/to/data/dn -c 'password_encryption_type=2'

-- Create administrative metadatabase
gsql -p ${config.dbPort} -d ${config.dbName} -c "CREATE DATABASE metadatabase OWNER ${config.dbUser};"
\`\`\`

#### 3. Get and Unpack DBMind
\`\`\`bash
cd /opt/software
# Download and decompress (Architecture: ${config.architecture})
tar -zxvf ${dbmindInstaller}.tar.gz
sh ${dbmindInstaller}
# Press ENTER to agree on default path: ${config.installDir}
# Type "yes" to append PATH and PYTHONPATH environment variables

# Safely load the newly updated bashrc profiles
set +u
source ~/.bashrc || true
set -u
\`\`\`

#### 4. Setup Python Requirements
\`\`\`bash
mkdir -p ~/.pip
cat > ~/.pip/pip.conf <<EOF
[global]
index-url = http://mirrors.aliyun.com/pypi/simple/
trusted-host = mirrors.aliyun.com
timeout = 120
EOF

${config.installDir}/python/bin/python -m pip install -r ${config.installDir}/requirements-${isAarch ? "aarch64" : "x86"}.txt
${config.installDir}/python/bin/python -m pip install python-multipart
\`\`\`

#### 5. Install & Start Node Exporter
\`\`\`bash
cd /opt/software
# Assuming tar.gz is downloaded here
tar -zxvf node_exporter-1.7.0.linux-*.tar.gz
cd node_exporter-1.7.0.linux-*/
./node_exporter --web.listen-address="0.0.0.0:${config.nodePort}" > node_exporter.log 2>&1 &
\`\`\`

#### 6. Start DBMind Exporters
\`\`\`bash
# DBMind command exporter
${config.installDir}/gs_dbmind component cmd_exporter --web.listen-address 0.0.0.0 --web.listen-port ${config.cmdPort} --disable-https > \$SCRIPT_DIR/cmd_exporter.log 2>&1 &

# openGauss telemetry collector
${config.installDir}/gs_dbmind component opengauss_exporter --url "postgresql://${config.dbUser}:${config.dbPass}@${config.dbHost}:${config.dbPort}/${config.dbName}" --web.listen-address 0.0.0.0 --web.listen-port ${config.opPort} --log.level info --disable-https > \$SCRIPT_DIR/opengauss_exporter.log 2>&1 &
\`\`\`

#### 7. Launch Prometheus
\`\`\`bash
cd /opt/software
# Assuming tar.gz is downloaded and extracted here
cd prometheus-2.51.1.linux-*/

# Make sure prometheus.yml is copied here before running:
./prometheus --config.file=prometheus.yml --web.listen-address="0.0.0.0:${config.promPort}" --web.enable-admin-api --web.enable-lifecycle --storage.tsdb.retention.time=1w > prometheus.log 2>&1 &
\`\`\`

#### 8. Launch Reprocessing Exporter
\`\`\`bash
# Spawn Reprocessing metrics
${config.installDir}/gs_dbmind component reprocessing_exporter ${config.dbHost} ${config.promPort} --web.listen-address 0.0.0.0 --web.listen-port ${config.reprocessPort} --disable-https > \$SCRIPT_DIR/reprocessing_exporter.log 2>&1 &
\`\`\`

#### 9. Initialize and Start DBMind Main Services
\`\`\`bash
cd ${config.installDir}
# Generate initial directory structures for DBMind configs
gs_dbmind service setup -c dbmindconf || true

# Copy your customized dbmind.conf into the dbmindconf folder now.

# Setup & Launch service (piping 'K' to preserve telemetry history safely in re-runs)
echo "K" | gs_dbmind service setup --initialize -c dbmindconf

# Start DBMind master execution process
gs_dbmind service start -c dbmindconf
\`\`\`
`;
}