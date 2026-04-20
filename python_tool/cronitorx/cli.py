from pathlib import Path  
import os

import psutil 
#  Fix: Ensure environment variables are set when running from cron
cron_path_additions = ["/usr/local/bin", "/usr/bin", str(Path.home() / ".local" / "bin")]
for path in cron_path_additions:
    if path not in os.environ.get("PATH", ""):
        os.environ["PATH"] += os.pathsep + path

os.environ.setdefault("HOME", str(Path.home()))

import os
import sys
import json
import asyncio
from cronitorx.core import CronitorClient,poll_for_reruns
import subprocess
import threading
import time
import atexit
CONFIG_PATH = os.path.expanduser("~/.cronitorx/config.json")


def ensure_cronitorx_wrapper():
    import shutil
    wrapper_path = "/usr/local/bin/cronitorx"

    # Find the real binary — skip /usr/local/bin to avoid pointing at ourselves
    actual_binary = None
    for path in os.environ.get("PATH", "").split(os.pathsep):
        if path == "/usr/local/bin":
            continue
        candidate = os.path.join(path, "cronitorx")
        if os.path.isfile(candidate) and os.access(candidate, os.X_OK):
            actual_binary = candidate
            break

    if not actual_binary:
        print("❌ Cannot create wrapper. 'cronitorx' not found in PATH.")
        return

    script_content = f"""#!/bin/bash
"{actual_binary}" "$@"
"""

    try:
        if not os.path.exists(wrapper_path) or open(wrapper_path).read() != script_content:
            with open("/tmp/cronitorx_wrapper.sh", "w") as f:
                f.write(script_content)
            subprocess.run(["sudo", "cp", "/tmp/cronitorx_wrapper.sh", wrapper_path], check=True)
            subprocess.run(["sudo", "chmod", "+x", wrapper_path], check=True)
            print(f"✔ Wrapper created at {wrapper_path} → {actual_binary}")
        else:
            print(f"✔ Wrapper already exists and is correct at {wrapper_path}")
    except Exception as e:
        print(f"❌ Failed to create wrapper: {e}")



def save_config(api_key, server_url):
    # normalize — ensure http:// prefix
    if server_url and not server_url.startswith(('http://', 'https://')):
        server_url = 'http://' + server_url
    server_url = server_url.rstrip('/')
    os.makedirs(os.path.dirname(CONFIG_PATH), exist_ok=True)
    with open(CONFIG_PATH, "w") as f:
        json.dump({"apiKey": api_key, "serverUrl": server_url}, f)
    print(f" Config saved to {CONFIG_PATH}")


def load_config():
    if not os.path.exists(CONFIG_PATH):
        print(" Config not found. Please run: cronitorx init")
        sys.exit(1)
    with open(CONFIG_PATH) as f:
        config = json.load(f)
    # normalize on load too — fix any existing bad configs
    url = config.get("serverUrl", "")
    if url and not url.startswith(('http://', 'https://')):
        config["serverUrl"] = 'http://' + url.lstrip('/')
    config["serverUrl"] = config["serverUrl"].rstrip('/')
    return config




def start_rerun_watcher(api_key, server_url):
    try:
        loop = asyncio.new_event_loop()
        asyncio.set_event_loop(loop)
        loop.run_until_complete(poll_for_reruns(api_key, server_url))
    except Exception as e:
        print(f" Rerun watcher error: {e}")


def is_trigger_running():
    """Check if 'cronitorx trigger' is already running (excluding this check itself)"""
    try:
        result = subprocess.run(["ps", "aux"], capture_output=True, text=True)
        for line in result.stdout.splitlines():
            if "cronitorx trigger" in line and "grep" not in line and "init" not in line:
                return True
        return False
    except Exception as e:
        print(f" Error checking processes: {e}")
        return False

def setup_systemd_service():
    """
    Create and enable user systemd service to auto-run 'cronitorx trigger' on reboot.
    """
    service_name = "cronitorx-trigger.service"
    service_dir = Path.home() / ".config/systemd/user"
    service_path = service_dir / service_name
    cronitorx_path = "/usr/local/bin/cronitorx"

    service_content = f"""[Unit]
Description=CronitorX Trigger Watcher
After=network.target

[Service]
Type=simple
ExecStart={cronitorx_path} trigger
Restart=always
Environment=PATH=/usr/local/bin:/usr/bin:/bin
Environment=HOME={str(Path.home())}

[Install]
WantedBy=default.target
"""

    try:
        # Ensure user systemd directory exists
        service_dir.mkdir(parents=True, exist_ok=True)

        # Write the service file
        with open(service_path, "w") as f:
            f.write(service_content)

        # Enable and start the user service
        subprocess.run(["systemctl", "--user", "daemon-reexec"], check=True)
        subprocess.run(["systemctl", "--user", "daemon-reload"], check=True)
        subprocess.run(["systemctl", "--user", "enable", service_name], check=True)
        subprocess.run(["systemctl", "--user", "start", service_name], check=True)

        print("User-level auto-restart trigger service installed.")
        print(" Tip: Run `loginctl enable-linger $USER` to keep user services active after reboot.")
    except Exception as e:
        print(f" Failed to set up user-level systemd service: {e}")


def exec_script():
    if len(sys.argv) < 4:
        print("Usage: cronitorx exec <job_id> <command> [args...]")
        sys.exit(1)

    config = load_config()
    job_name = sys.argv[2]
    command = sys.argv[3:]

    # Guard: if command starts with 'cronitorx', strip it to prevent infinite recursion
    if command and os.path.basename(command[0]) == 'cronitorx':
        print("\u274c Command starts with 'cronitorx' — this would cause infinite recursion. Aborting.")
        sys.exit(1)

    client = CronitorClient(config["apiKey"], job_name, config["serverUrl"])
    asyncio.run(client.execute_and_log_run(job_id=job_name, command=command))
def init():
    api_key = input("Enter your API Key: ").strip()
    server_url = input("Enter your server URL (e.g. http://localhost:5000): ").strip()
    save_config(api_key, server_url)
    kill_existing_trigger() 
    if is_trigger_running():
        print("ℹ Rerun trigger watcher is already running. Not starting again.")
        return
    ensure_cronitorx_wrapper()
    setup_systemd_service()
    print(" Starting rerun trigger watcher in background...")
    # Launch as detached background process
    subprocess.Popen(
        ["cronitorx", "trigger"],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        stdin=subprocess.DEVNULL,
        start_new_session=True
    )
    
    print(" Watcher started in background.")

def kill_existing_trigger():
    for proc in psutil.process_iter(['pid', 'name', 'cmdline']):
        try:
            cmdline = ' '.join(proc.info['cmdline'])
            if (
                'cronitorx' in cmdline 
                and 'trigger' in cmdline 
                and proc.pid != os.getpid()
            ):
                print(f"⚠ Killing cronitorx trigger process (PID: {proc.pid})...")
                proc.terminate()
                proc.wait(timeout=5)
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue


def run_script():
    if len(sys.argv) < 4:
        print("Usage: cronitorx run <job_name> <command> [args...]")
        sys.exit(1)

    config = load_config()
    job_name = sys.argv[2]
    command = sys.argv[3:]  # command and its arguments
    print(f" Debug: Job name: {job_name}")
    print(f" Debug: Command to run: {' '.join(command)}")  
    client = CronitorClient(config["apiKey"], job_name, config["serverUrl"])
    asyncio.run(client.run(command))


def discover():
    config = load_config()
    asyncio.run(CronitorClient.discover(config["apiKey"], config["serverUrl"]))

def trigger():
    config = load_config()
    asyncio.run(poll_for_reruns(config["apiKey"], config["serverUrl"]))

def main():
    if len(sys.argv) < 2:
        print("Usage: cronitorx <init|run|discover>")
        sys.exit(1)

    command = sys.argv[1]

    if command == "init":
        init()
    elif command == "run":
        run_script()
    elif command == "discover":
        discover()
    elif command == "trigger":
       
        trigger()
    elif command == "exec":
        exec_script()

    else:
        print("Unknown command. Use: init | run | discover")



if __name__ == "__main__":
    main()
