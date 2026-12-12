#!/usr/bin/env bash
# Runs the Maestro flows on the CI Android emulator (mobile.yml, android-e2e).
# Usage: bash e2e/run-android-ci.sh <apk> <diagnostics directory>
#
# The emulator runner shuts the emulator down as soon as this script exits, so a failed run saves
# its diagnostics here first. The workflow uploads the directory as an artifact.
set -uo pipefail

apk=$1
out=$2
serial=${ANDROID_SERIAL:-emulator-5554}
mkdir -p "$out/maestro"

# A just-booted system is still starting services. Wait until the package manager answers.
adb -s "$serial" wait-for-device
for _ in $(seq 1 60); do
  if [ "$(adb -s "$serial" shell getprop sys.boot_completed | tr -d '\r')" = 1 ] &&
    adb -s "$serial" shell pm path android > /dev/null 2>&1; then
    break
  fi
  sleep 2
done

adb -s "$serial" install "$apk" || exit 1

# Stream the device log for the whole run, so it survives a dropped device connection.
adb -s "$serial" logcat -v threadtime > "$out/logcat.txt" 2>&1 &
logcat=$!

status=0
maestro test e2e/flows --udid "$serial" --format junit --output "$out/maestro-report.xml" \
  --debug-output "$out/maestro" --flatten-debug-output || status=$?

if [ "$status" -ne 0 ]; then
  echo "Maestro failed with exit code $status; saving diagnostics to $out"
  [ -f "$out/maestro-report.xml" ] && cat "$out/maestro-report.xml"
  {
    echo "== adb devices"
    adb devices -l
    echo "== host memory (MiB)"
    free -m
    echo "== host load"
    uptime
    echo "== largest host processes"
    ps -eo pid,rss,pcpu,etime,comm --sort=-rss | head -15
    echo "== host kernel messages"
    sudo dmesg --ctime 2> /dev/null | tail -100
  } > "$out/host.txt" 2>&1
  cat "$out/host.txt"
  adb -s "$serial" shell cat /proc/meminfo > "$out/device-meminfo.txt" 2>&1
  adb -s "$serial" shell dumpsys activity processes > "$out/device-processes.txt" 2>&1
  adb -s "$serial" logcat -d -b crash > "$out/logcat-crash.txt" 2>&1
  adb -s "$serial" exec-out screencap -p > "$out/screen.png" 2> /dev/null
  echo "== device memory"
  head -5 "$out/device-meminfo.txt"
  echo "== device crash log (last 60 lines)"
  tail -60 "$out/logcat-crash.txt"
fi

kill "$logcat" 2> /dev/null
exit "$status"
