#!/bin/sh
# Opens a shared piece on the live site the way a visitor does. Fails if the site or its database is down.
# Run daily, because the Basic plan pauses a backend that nobody uses for 7 days.
set -eu
site=https://knitterance.amplify.app
share=394a407f-894e-472e-8d5f-da55c7c6c5df
get() { curl -fsS --retry 3 --retry-all-errors "$@"; }
script=$(get "$site/" | grep -oE '/assets/index-[A-Za-z0-9_-]+\.js' | head -1)
key=$(get "$site$script" | grep -oE 'eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+' | head -1) # the publishable key every visitor gets
get https://knitterance.backend.amplify.app/rest/rpc/shared_piece -H "apikey: $key" -H 'content-type: application/json' -d "{\"share\":\"$share\"}" | grep -q '"title":"Proud of you"'
echo "live: site and database answered"
