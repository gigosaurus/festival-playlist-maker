#!/bin/sh
# Records the Bloodstock app API responses for the lineup source tests.
# Usage, from the repository root: sh test/fixtures/bloodstock-app/record.sh <output directory>
# getLineup.json is the lineup request of the Android app (version 0.0.34) and of the application.
# edition-2025.json is the same request for the edition of Bloodstock Open Air 2025.
# The requests do not need a key. The server always compresses the response with gzip.
set -eu
out=$1
base="https://pt91kkfvwc.execute-api.eu-west-1.amazonaws.com/default"
curl -sS --compressed -o "$out/getLineup.json" -w "getLineup.json: status %{http_code}\n" "$base/getLineup"
curl -sS --compressed -o "$out/edition-2025.json" -w "edition-2025.json: status %{http_code}\n" \
  "$base/getLineup?editionId=cm9ct3z2m02311dldazuftoj4"
