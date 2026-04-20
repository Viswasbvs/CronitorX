"""
Rule-based ETL log analyzer.

Scans a log string against a priority-ordered catalog of error patterns.
Each pattern maps to: category, severity, possible causes, and troubleshooting steps.
Multiple patterns can match the same log — all matches are returned.
"""

import re
from datetime import datetime, timezone
from typing import Optional

# ── Error catalog ─────────────────────────────────────────────────────────────
# Each entry: (compiled_regex, category, severity, causes[], steps[])

_CATALOG: list[tuple] = []

def _reg(pattern: str, flags=re.IGNORECASE):
    return re.compile(pattern, flags)

_CATALOG = [
    (
        _reg(r"connection\s+timeout|timed?\s*out\s+connect|connect.*timeout"),
        "CONNECTION_TIMEOUT",
        "HIGH",
        [
            "Target host is unreachable or overloaded",
            "Network firewall / security-group blocking the port",
            "VPC peering or private-link misconfiguration",
            "Connection pool exhausted — too many concurrent jobs",
            "DNS resolution failure for the hostname",
        ],
        [
            "Ping the target host from the ETL worker to confirm reachability",
            "Check security-group / firewall rules for the required port (e.g. 5439 for Redshift)",
            "Verify VPC routing tables and NAT gateway if the worker is in a private subnet",
            "Increase the connection timeout value in the job configuration",
            "Reduce concurrent job count or increase the connection pool size",
            "Confirm the hostname resolves correctly: `nslookup <host>`",
        ],
    ),
    (
        _reg(r"connection\s+refused|ECONNREFUSED|port\s+\d+.*refused"),
        "CONNECTION_REFUSED",
        "HIGH",
        [
            "Target service is not running or crashed",
            "Wrong port configured in the job",
            "Service is starting up and not yet accepting connections",
        ],
        [
            "Verify the target service is running: `systemctl status <service>`",
            "Confirm the port number in the job configuration matches the service",
            "Check service logs for crash or startup errors",
            "Test connectivity: `telnet <host> <port>` or `nc -zv <host> <port>`",
        ],
    ),
    (
        _reg(r"authentication\s+fail|password\s+incorrect|invalid\s+(credentials?|password|user)|access\s+denied|permission\s+denied"),
        "AUTH_FAILURE",
        "HIGH",
        [
            "Credentials rotated but not updated in the job secret store",
            "IAM role / service account lacks required permissions",
            "User account locked or expired",
            "Wrong database or schema specified",
        ],
        [
            "Rotate and re-inject credentials in the secret manager (AWS Secrets Manager / Vault)",
            "Verify the IAM role or service account has the required grants",
            "Check if the DB user account is locked: `SELECT * FROM pg_user WHERE usename='<user>'`",
            "Confirm the database name and schema in the connection string",
            "Test credentials manually with a minimal client before re-running the job",
        ],
    ),
    (
        _reg(r"out\s+of\s+memory|OOM|memory\s+(limit|exceeded|exhausted)|cannot\s+allocate\s+memory|heap\s+space"),
        "OUT_OF_MEMORY",
        "CRITICAL",
        [
            "Dataset size exceeds available worker memory",
            "Memory leak in a transformation step",
            "Too many parallel tasks sharing the same worker",
            "JVM heap too small for Spark / Flink jobs",
        ],
        [
            "Increase worker memory allocation (task definition / pod resource limits)",
            "Enable chunked / streaming reads instead of loading the full dataset at once",
            "Profile memory usage per transformation step to find the leak",
            "Reduce parallelism or split the job into smaller batches",
            "For Spark: increase `spark.executor.memory` and `spark.driver.memory`",
        ],
    ),
    (
        _reg(r"disk\s+(full|space|quota)|no\s+space\s+left|ENOSPC|storage\s+(full|exceeded)"),
        "DISK_FULL",
        "CRITICAL",
        [
            "Temp / staging directory filled up during large data load",
            "Log rotation not configured — logs consuming all space",
            "Previous failed run left large temp files behind",
            "Insufficient disk provisioned for the workload",
        ],
        [
            "Check disk usage: `df -h` and identify the full partition",
            "Clean up temp/staging files from previous runs",
            "Configure log rotation (`logrotate`) to cap log file sizes",
            "Increase EBS / persistent volume size or add a dedicated staging volume",
            "Move temp directory to a larger mount point via job configuration",
        ],
    ),
    (
        _reg(r"deadlock|lock\s+(wait\s+timeout|timeout)|table\s+.*\s+locked|row\s+.*\s+locked"),
        "DEADLOCK",
        "HIGH",
        [
            "Multiple ETL jobs writing to the same table concurrently",
            "Long-running transaction holding locks",
            "Missing index causing full-table lock on update",
            "Incorrect transaction isolation level",
        ],
        [
            "Identify blocking queries: `SELECT * FROM pg_locks` / `SHOW PROCESSLIST`",
            "Kill the blocking session if safe: `SELECT pg_terminate_backend(<pid>)`",
            "Serialize conflicting jobs or use table partitioning to avoid contention",
            "Add appropriate indexes to avoid full-table scans during writes",
            "Use `NOWAIT` or `SKIP LOCKED` for non-critical writes",
        ],
    ),
    (
        _reg(r"ssl\s+(error|handshake|certificate)|certificate\s+(expired|invalid|verify\s+fail)|TLS\s+(error|handshake)"),
        "SSL_TLS_ERROR",
        "HIGH",
        [
            "TLS certificate expired on the target server",
            "Self-signed certificate not trusted by the client",
            "TLS version mismatch between client and server",
            "Certificate hostname does not match the connection host",
        ],
        [
            "Check certificate expiry: `openssl s_client -connect <host>:<port> | openssl x509 -noout -dates`",
            "Renew the certificate via ACM / Let's Encrypt / internal CA",
            "Add the CA certificate to the client trust store if self-signed",
            "Align TLS version settings on both client and server (prefer TLS 1.2+)",
            "Verify the certificate CN / SAN matches the hostname used in the connection string",
        ],
    ),
    (
        _reg(r"rate\s+limit|throttl|too\s+many\s+requests|429|quota\s+exceed"),
        "RATE_LIMIT",
        "MEDIUM",
        [
            "API or database request rate exceeds the allowed quota",
            "Burst of retries after a transient failure amplifying request volume",
            "Multiple jobs hitting the same API endpoint simultaneously",
        ],
        [
            "Implement exponential back-off with jitter in the retry logic",
            "Reduce job concurrency or stagger job start times",
            "Request a quota increase from the service provider",
            "Cache frequently read reference data to reduce API calls",
            "Use bulk/batch API endpoints instead of per-row requests",
        ],
    ),
    (
        _reg(r"schema\s+(mismatch|change|drift|evolution)|column\s+(not\s+found|missing|does\s+not\s+exist)|table\s+(not\s+found|does\s+not\s+exist|missing)"),
        "SCHEMA_MISMATCH",
        "HIGH",
        [
            "Source schema changed without updating the ETL pipeline",
            "Target table DDL out of sync with the pipeline mapping",
            "Column renamed or dropped in the upstream system",
            "Wrong database / schema targeted in the connection string",
        ],
        [
            "Compare source and target schemas: run a schema diff tool",
            "Enable schema evolution / auto-migration in the pipeline framework",
            "Update column mappings in the job configuration to match the new schema",
            "Add schema validation as a pre-flight check before the main load step",
            "Set up schema-change alerts on the source system (e.g. Debezium, dbt source freshness)",
        ],
    ),
    (
        _reg(r"data\s+(type\s+mismatch|conversion\s+error|truncat)|invalid\s+(value|data|format)|cast\s+(error|fail)|overflow"),
        "DATA_TYPE_ERROR",
        "MEDIUM",
        [
            "Source data contains unexpected nulls or out-of-range values",
            "Implicit type cast failing (e.g. string → integer)",
            "Date/time format mismatch between source and target",
            "Numeric overflow due to column size too small in target",
        ],
        [
            "Add explicit type-cast and null-coalesce steps in the transformation",
            "Profile source data for nulls and outliers before loading",
            "Standardize date formats at ingestion using a parsing utility",
            "Widen the target column type (e.g. INT → BIGINT, VARCHAR(50) → VARCHAR(255))",
            "Log and quarantine bad rows to a dead-letter table instead of failing the whole job",
        ],
    ),
    (
        _reg(r"network\s+(error|unreachable|failure)|DNS\s+(fail|error|resolution)|name\s+or\s+service\s+not\s+known|no\s+route\s+to\s+host"),
        "NETWORK_ERROR",
        "HIGH",
        [
            "DNS record missing or stale for the target host",
            "Network partition between ETL worker and target",
            "Incorrect endpoint URL in job configuration",
            "VPN / Direct Connect link down",
        ],
        [
            "Verify DNS resolution: `nslookup <host>` / `dig <host>`",
            "Check network path: `traceroute <host>`",
            "Confirm the endpoint URL in the job configuration is correct",
            "Check VPN / Direct Connect / Transit Gateway status in the AWS console",
            "Ensure the worker's subnet has a route to the target (routing table + NAT)",
        ],
    ),
    (
        _reg(r"timeout|timed?\s*out(?!\s*connect)"),
        "GENERAL_TIMEOUT",
        "MEDIUM",
        [
            "Query or operation taking longer than the configured timeout",
            "Downstream service slow due to high load",
            "Missing index causing a slow query",
            "Large data volume not accounted for in timeout settings",
        ],
        [
            "Increase the operation timeout in the job configuration",
            "Optimize the slow query: add indexes, rewrite with CTEs, or partition the table",
            "Check downstream service health and resource utilization",
            "Break large operations into smaller batches with individual timeouts",
        ],
    ),
]

# ── Severity ordering ─────────────────────────────────────────────────────────

_SEV_ORDER = {"CRITICAL": 0, "HIGH": 1, "MEDIUM": 2, "LOW": 3}


# ── Analyzer ──────────────────────────────────────────────────────────────────

def analyze_log(
    log_message: str,
    job_id: Optional[str] = None,
    job_name: Optional[str] = None,
) -> dict:
    """
    Match log_message against the error catalog.
    Returns a structured dict with all matches sorted by severity.
    """
    matches = []
    for pattern, category, severity, causes, steps in _CATALOG:
        if pattern.search(log_message):
            matches.append({
                "category":            category,
                "severity":            severity,
                "possible_causes":     causes,
                "troubleshooting_steps": steps,
            })

    # Sort by severity (CRITICAL first)
    matches.sort(key=lambda m: _SEV_ORDER.get(m["severity"], 99))

    # Deduplicate steps across all matches for the summary
    all_steps: list[str] = []
    seen: set[str] = set()
    for m in matches:
        for step in m["troubleshooting_steps"]:
            if step not in seen:
                seen.add(step)
                all_steps.append(step)

    top_severity = matches[0]["severity"] if matches else "LOW"
    identified   = bool(matches)

    return {
        "analyzed_at":        datetime.now(timezone.utc).isoformat(),
        "job_id":             job_id,
        "job_name":           job_name,
        "log_message":        log_message,
        "identified":         identified,
        "error_count":        len(matches),
        "top_severity":       top_severity,
        "errors":             matches,
        "immediate_actions":  all_steps[:5],   # top 5 across all matches
        "summary": (
            f"Detected {len(matches)} error pattern(s): "
            + ", ".join(m["category"] for m in matches)
            if matches
            else "No known error pattern matched. Review the raw log for custom errors."
        ),
    }
