#!/bin/sh
# Records the Slam Dunk app API responses for the lineup source tests.
# Usage, from the repository root: sh test/fixtures/slam-dunk-app/record.sh <output directory>
# It sends only the request and the headers that the Android app sends.
# The request does not need a key.
# event-2026.json uses the eventId of app version 5.1.2. event-2027.json uses the eventId of app version 6.0.3.
set -eu
out=$1
record() {
  curl -sS -o "$out/$1" -D "$out/$1.headers" -w "$1: status %{http_code}\n" \
    -H "Cache-Control: max-age=0" \
    "https://services2.festyvent.com/festyvent/ws/event/$2"
}
record event-2026.json 53uPaVy9qHGSBqlGv2hjTs
record event-2027.json fHcz46JT3qDEtFfEQnxecJ
