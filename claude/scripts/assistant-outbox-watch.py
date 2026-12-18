import json
import os
import sys
import time

work_directory = os.environ.get("ASSISTANT_WORK_DIRECTORY", "/Users/camen/work")
outbox_path = os.path.join(work_directory, "outbox.jsonl")
mine_path = os.path.join(work_directory, "mine.json")
session_id = json.load(open(mine_path))["assistant"]["sessionId"]
claude_pid = int(os.environ["CLAUDE_PID"]) if os.environ.get("CLAUDE_PID", "").isdigit() else None
once = "--once" in sys.argv
seen_texts = set(argument for argument in sys.argv[1:] if argument != "--once")
check_seconds = 30


def process_alive(pid: int) -> bool:
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    except PermissionError:
        return True
    return True


def reason_to_stop() -> str:
    if os.getppid() == 1:
        return "its parent shell is gone"
    if claude_pid is not None and not process_alive(claude_pid):
        return f"the Claude process {claude_pid} that started it has exited"
    try:
        current = (json.load(open(mine_path)).get("assistant") or {}).get("sessionId")
    except (OSError, ValueError):
        return ""
    if current != session_id:
        return f"mine.json now names assistant {current}, not {session_id}"
    return ""


last_check = time.monotonic()
while True:
    printed = False
    try:
        lines = open(outbox_path).read().splitlines()
    except OSError:
        lines = []
    for line in lines:
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if entry.get("sessionId") != session_id:
            continue
        text = entry.get("text", "")
        key = entry.get("id") or text
        if key in seen_texts:
            continue
        seen_texts.add(key)
        print(text.replace("\n", " / "), flush=True)
        printed = True
    if once and printed:
        break
    if time.monotonic() - last_check >= check_seconds:
        last_check = time.monotonic()
        reason = reason_to_stop()
        if reason:
            print(f"assistant outbox watch ended: {reason}", file=sys.stderr, flush=True)
            sys.exit(3)
    time.sleep(2)
