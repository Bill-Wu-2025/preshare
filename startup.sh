#!/bin/sh
set -eu
cd "$(dirname "$0")"
url=http://127.0.0.1:8080/
ready() {
  curl -fsS --max-time 2 "$url" 2>/dev/null | grep -q 'name="version" content="0.1.2"'
}
if ready; then exit 0; fi
HOST=0.0.0.0 PORT=8080 npm run dev >/tmp/preshare-preview.log 2>&1 </dev/null &
pid=$!
i=0
while [ "$i" -lt 60 ]; do
  if ready; then exit 0; fi
  kill -0 "$pid" 2>/dev/null || break
  i=$((i + 1))
  sleep 0.5
done
cat /tmp/preshare-preview.log >&2
exit 1
