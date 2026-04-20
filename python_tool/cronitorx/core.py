import aiohttp
import asyncio
import subprocess
import sys
import re
import os
from datetime import datetime
import uuid
import shlex 
cron_regex = r"^(\S+\s+\S+\s+\S+\s+\S+\s+\S+)\s+(.*)$"

class CronitorClient:
    def __init__(self, api_key, job_name, server_url):
        self.api_key = api_key
        self.job_name = job_name
        self.server_url = server_url.rstrip('/')
        self.ping_url = f"{self.server_url}/api/monitors/ping/{job_name}"
        self.log_url = f"{self.server_url}/api/monitors/log/{job_name}"


    async def _ping(self, status, message):
        headers = {
            "x-api-key": self.api_key  
        }
        params = {
            "status": status,
            "msg": message
        }

        async with aiohttp.ClientSession() as session:
            await session.get(self.ping_url, headers=headers, params=params)


    async def _upload_log(self, log_data, status="success", started_at=None, completed_at=None, triggered_by="system"):
        headers = {
            "x-api-key": self.api_key
        }
        payload = {
            "log": log_data,
            "status": status,
            "startedAt": started_at.isoformat() if started_at else None,
            "completedAt": completed_at.isoformat() if completed_at else None,
            "triggeredBy": triggered_by
        }
        async with aiohttp.ClientSession() as session:
            await session.post(self.log_url, headers=headers, json=payload)



    async def run(self, command):
        await self._ping("start", "Job started")
        log_dir = os.path.expanduser("~/.cronitorx/logs")
        os.makedirs(log_dir, exist_ok=True)
        log_file_path = os.path.join(log_dir, f"{self.job_name}_{datetime.now().strftime('%Y%m%d_%H%M%S')}.log")

        started_at = datetime.utcnow()
        try:
            result = subprocess.run(command, capture_output=True, text=True, check=True)
            output = result.stdout or "Job finished."
            completed_at = datetime.utcnow()

            with open(log_file_path, "w") as f:
                f.write(output)

            await self._ping("complete", output)
            await self._upload_log(output, status="complete", started_at=started_at, completed_at=completed_at)
        except subprocess.CalledProcessError as e:
            error_output = e.stderr or e.stdout or str(e)
            completed_at = datetime.utcnow()

            with open(log_file_path, "w") as f:
                f.write(error_output)

            await self._ping("failed", error_output)
            await self._upload_log(error_output, status="failed", started_at=started_at, completed_at=completed_at)


    @staticmethod
    async def discover(api_key, server_url):
        headers = {
             "Content-Type": "application/json",
            "x-api-key": api_key  
        }

        try:
            # Step 1: Get current crontab
            result = subprocess.run(["crontab", "-l"], capture_output=True, text=True, check=True)
            crontab_lines = result.stdout.strip().splitlines()

            # Regex to parse cron schedule is defined at module level
            jobs = []

            for line in crontab_lines:
                line = line.strip()
                if not line or line.startswith("#"):
                    continue

                match = re.match(cron_regex, line)
                if match:
                    schedule, command = match.groups()
                    parts = command.split()

                    # Detect if already wrapped
                    if parts[:2] == ["cronitorx", "exec"]:
                        if len(parts) >= 4 and re.fullmatch(r"[a-f0-9]{8}", parts[2]):
                            # Already has job ID — skip
                            continue
                        else:
                            # Has cronitorx but no job ID
                            command = " ".join(parts[2:])
                    jobs.append((line, schedule, command))  # keep original line

            print(f"Found {len(jobs)} jobs needing monitor.")
            confirm = input("Sync to backend? (y/n): ")
            if confirm.lower() != 'y':
                return

            async with aiohttp.ClientSession() as session:
                updated_lines = [line for line in crontab_lines if line.strip()]

                for index, (old_line, schedule, command) in enumerate(jobs):
                    job_id = str(uuid.uuid4())[:8]
                    full_command = f"cronitorx exec {job_id} {command}"
                    new_line = f"{schedule} {full_command}"

                    if old_line in updated_lines:
                        updated_lines.remove(old_line)
                    updated_lines.append(new_line)

                    # Ask user for job name
                    user_job_name = input(f"Enter job name for '{command}' (or press Enter to auto-generate): ").strip()
                    if not user_job_name:
                        base = os.path.basename(command.split()[0]) if command.split() else 'job'
                        base = os.path.splitext(base)[0]
                        job_name = re.sub(r'[^a-zA-Z0-9_-]', '-', base).strip('-') or f'job-{job_id}'
                    else:
                        job_name = user_job_name

                    # Send to backend
                    payload = {
                        "name": job_name,
                        "command": command,
                        "schedule": schedule,
                        "jobId": job_id,
                        "apiKey": api_key
                    }
                    response = await session.post(f"{server_url}/api/monitors/register", json=payload , headers=headers)
                    resp_json = await response.json()

                    if response.status == 200 or response.status == 201:
                        print(f" Registered: {job_name} → {resp_json['message']}")
                    else:
                        print(f" Failed to register {job_name} → {response.status}: {resp_json}")
            # Step 3: Save final crontab
            final_crontab = "\n".join(sorted(set(updated_lines))) + "\n"
            subprocess.run(["crontab", "-"], input=final_crontab, text=True)

            print("Discover complete ✔")

        except subprocess.CalledProcessError:
            print("No crontab found or error.")




    async def rerun(self, command, triggered_by="manual", rerun_id=None):
        print("Rerunning Started")
        """Triggers rerun and sends rerun metadata to the backend"""
        job_id = self.job_name  # treat job_name as jobId
        rerun_id = rerun_id or str(uuid.uuid4())[:8]
        rerun_url = f"{self.server_url}/api/rerun/reruns"
        headers = {"x-api-key": self.api_key}
        started_at = datetime.utcnow()

        await self._ping("start", f"Rerun triggered ({triggered_by})")

        log_dir = os.path.expanduser("~/.cronitorx/reruns")
        os.makedirs(log_dir, exist_ok=True)
        log_file_path = os.path.join(
            log_dir,
            f"{job_id}_rerun_{rerun_id}_{started_at.strftime('%Y%m%d_%H%M%S')}.log"
        )
        print("Rerunning Started1")
        try:
            print("Rerunning Started2")
            cmd_parts = shlex.split(command)
            result = subprocess.run(cmd_parts, capture_output=True, text=True)
            output = result.stdout or "Rerun finished without output."
            completed_at = datetime.utcnow()
            print("jenson")
            with open(log_file_path, "w") as f:
                f.write(output)

            await self._ping("complete", f"Rerun complete ({triggered_by})")
            await self._upload_log(
                log_data=output,
                status="complete",
                started_at=started_at,
                completed_at=completed_at,
                triggered_by=triggered_by
            )
            print("Saving resutls")
            # Save rerun metadata to backend (if you have this endpoint)
            async with aiohttp.ClientSession() as session:
                await session.post(rerun_url,headers=headers ,json={
                    "jobId": job_id,
                    "status": "success",
                    "outputLog": output,
                    "triggeredBy": triggered_by,
                    "startedAt": started_at.isoformat(),
                    "completedAt": completed_at.isoformat(),
                    "apiKey": self.api_key,
                })

        except subprocess.CalledProcessError as e:
            error_output = e.stderr or e.stdout or str(e)
            completed_at = datetime.utcnow()

            with open(log_file_path, "w") as f:
                f.write(error_output)

            await self._ping("failed", f"Rerun failed ({triggered_by})")
            await self._upload_log(
                log_data=error_output,
                status="failed",
                started_at=started_at,
                completed_at=completed_at,
                triggered_by=triggered_by
            )

            async with aiohttp.ClientSession() as session:
                await session.post(rerun_url, headers=headers,json={
                    "jobId": job_id,
                    "status": "failed",
                    "outputLog": error_output,
                    "triggeredBy": triggered_by,
                    "startedAt": started_at.isoformat(),
                    "completedAt": completed_at.isoformat(),
                    "apiKey": self.api_key,
                })

    async def execute_and_log_run(self, job_id, command):
        run_url = f"{self.server_url}/api/monitors/runs"

        started_at = datetime.utcnow()
        await self._ping("start", "Execution started")
        print("📘 Execution Started...")
        headers = {"x-api-key": self.api_key}
        log_dir = os.path.expanduser("~/.cronitorx/execs")
        os.makedirs(log_dir, exist_ok=True)
        run_id = str(uuid.uuid4())[:8]
        log_file_path = os.path.join(
            log_dir,
            f"{job_id}_exec_{run_id}_{started_at.strftime('%Y%m%d_%H%M%S')}.log"
        )

        try:
            result = subprocess.run(command, capture_output=True, text=True, check=True)
            output = result.stdout or "Execution completed."
            completed_at = datetime.utcnow()

            with open(log_file_path, "w") as f:
                f.write(output)

            await self._ping("complete", "Execution completed")

            await self._upload_log(
                log_data=output,
                status="complete",
                started_at=started_at,
                completed_at=completed_at,
                triggered_by="cron"
            )

            async with aiohttp.ClientSession() as session:
                try:
                    response = await session.post(run_url,headers=headers, json={
                        "jobId": job_id,
                        "status": "success",
                        "outputLog": output,
                        "triggeredBy": "cron",
                        "startedAt": started_at.isoformat(),
                        "completedAt": completed_at.isoformat(),
                        "apiKey": self.api_key,
                    })
                    if response.status not in (200, 201):
                        resp_text = await response.text()
                        print(f" Failed to POST run log → {response.status}: {resp_text}")
                    else:
                        print(" Run logged successfully.")
                except Exception as e:
                    print(f" Exception while sending POST to /api/monitors/runs: {e}")

        except subprocess.CalledProcessError as e:
            error_output = e.stderr or e.stdout or str(e)
            completed_at = datetime.utcnow()

            with open(log_file_path, "w") as f:
                f.write(error_output)

            await self._ping("failed", "Execution failed")

            await self._upload_log(
                log_data=error_output,
                status="failed",
                started_at=started_at,
                completed_at=completed_at,
                triggered_by="cron"
            )

            async with aiohttp.ClientSession() as session:
                try:
                    response = await session.post(run_url,headers=headers, json={
                        "jobId": job_id,
                        "status": "failed",
                        "outputLog": error_output,
                        "triggeredBy": "cron",
                        "startedAt": started_at.isoformat(),
                        "completedAt": completed_at.isoformat(),
                        "apiKey": self.api_key,
                    })
                    if response.status not in (200, 201):
                        resp_text = await response.text()
                        print(f" Failed to POST failed log → {response.status}: {resp_text}")
                    else:
                        print(" Run failure logged.")
                except Exception as e:
                    print(f"Exception while sending failure POST to /api/monitors/runs: {e}")
 

async def poll_for_reruns(api_key, server_url):
    print("poll_for_reruns() started")
    POLL_INTERVAL = 10
    # print(api_key, server_url)

    while True:
        async with aiohttp.ClientSession() as session:
            try:
                async with session.get(f"{server_url}/api/rerun/rerun-trigger", headers={"x-api-key": api_key}) as resp:

                    if resp.status == 200:
                        resp_json = await resp.json()
                        payload = resp_json.get("data", {})
                        id = payload.get("id")
                        job_id = payload.get("jobId")
                        command = payload.get("command")
                        triggered_by = payload.get("triggeredBy", "manual")
                        print(f"Polling: {server_url}/api/rerun/rerun-trigger")

                        if job_id and command:
                            print(f"Rerun trigger received for job: {job_id}, rerun ID: {id}")
                            print(f"Running command: {command}")
                            client = CronitorClient(api_key=api_key, job_name=job_id, server_url=server_url)

                            try:
                                await client.rerun(command=command, triggered_by=triggered_by, rerun_id=id)
                                status = "completed"
                                print(f"Job {job_id} completed successfully.")
                            except Exception as e:
                                status = "failed"
                                print(f"Job {job_id} failed. Error: {e}")

                            await session.post(
                                f"{server_url}/api/rerun/update-status",
                                headers={"x-api-key": api_key, "Content-Type": "application/json"},
                                json={"id": id, "jobId": job_id, "status": status}
                            )

                    elif resp.status == 204:
                        pass  # No job to rerun

                    else:
                        print(f"Unexpected response status: {resp.status}")
                        # Optional fallback: mark job as failed if present
                        if 'job_id' in locals():
                            await session.post(
                                f"{server_url}/api/rerun/update-status",
                                headers={"x-api-key": api_key, "Content-Type": "application/json"},
                                json={"id": id, "jobId": job_id, "status": "failed"}
                            )

            except Exception as outer_err:
                print(f"Error in polling loop: {outer_err}")

        await asyncio.sleep(POLL_INTERVAL)
