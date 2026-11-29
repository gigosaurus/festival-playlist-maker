#!/bin/sh
# Records the Slam Dunk app API response for the lineup source tests.
# Usage, from the repository root: sh test/fixtures/slam-dunk-app/record.sh <output directory>
# It sends only the request and the headers that the Android app (version 5.1.2) sends.
# The request does not need a key.
set -eu
out=$1
event=53uPaVy9qHGSBqlGv2hjTs
curl -sS -o "$out/event.json" -w "event.json: status %{http_code}\n" \
  -H "Cache-Control: max-age=0" \
  "https://services2.festyvent.com/festyvent/ws/event/$event"
