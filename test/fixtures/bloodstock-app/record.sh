#!/bin/sh
# Records the Bloodstock app API response for the lineup source tests.
# Usage, from the repository root: sh test/fixtures/bloodstock-app/record.sh <output directory>
# It sends only the lineup request of the Android app (version 0.0.34).
# The request does not need a key. The server always compresses the response with gzip.
set -eu
out=$1
curl -sS --compressed -o "$out/getLineup.json" -w "getLineup.json: status %{http_code}\n" \
  "https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default/getLineup"
