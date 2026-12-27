#!/usr/bin/env bash
set -euo pipefail

image=${1:?Pass the locally built Admin image}
tmp=$(mktemp -d)
container=
cleanup() {
  if [[ -n $container ]]; then docker rm -fv "$container" >/dev/null; fi
  rm -r "$tmp"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

container=$(docker run -d -p 127.0.0.1::80 "$image")
base="http://$(docker port "$container" 80/tcp)"
get() {
  curl --noproxy '*' -sS --max-time 5 -o "$tmp/$2" -w '%{http_code} %{content_type}' "$base$1"
}

for (( attempt=0; attempt<30; attempt++ )); do
  if login=$(get /login login.html 2>/dev/null) && [[ $login == '200 text/html'* ]]; then
    break
  fi
  sleep 1
done
[[ $login == '200 text/html'* ]]
grep -q 'id="root"' "$tmp/login.html"
nested=$(get /orders/fixture-order order.html)
[[ $nested == '200 text/html'* ]]
cmp "$tmp/login.html" "$tmp/order.html"
printf 'GET /login %s\nGET /orders/fixture-order %s\n' "$login" "$nested"

for customer in 63000000-0000-4000-8000-000000000001 63000000-0000-4000-8000-000000000002; do
  path="/customers/$customer?tab=orders"
  profile=$(get "$path" customer.html)
  [[ $profile == '200 text/html'* ]]
  cmp "$tmp/login.html" "$tmp/customer.html"
  printf 'GET %s %s\n' "$path" "$profile"
done

path='/customers/segments?segment=FREQUENT&page=1'
segments=$(get "$path" segments.html)
[[ $segments == '200 text/html'* ]]
cmp "$tmp/login.html" "$tmp/segments.html"
printf 'GET %s %s\n' "$path" "$segments"

path='/customers/71000000-0000-4000-8000-000000000001?tab=membership'
membership=$(get "$path" membership.html)
[[ $membership == '200 text/html'* ]]
cmp "$tmp/login.html" "$tmp/membership.html"
printf 'GET %s %s\n' "$path" "$membership"

asset=$(sed -nE 's/.*<script[^>]+src="(\/assets\/[^"]+\.js)".*/\1/p' "$tmp/login.html")
[[ $asset == /assets/*.js ]]
javascript=$(get "$asset" app.js)
[[ $javascript == '200 application/javascript'* || $javascript == '200 text/javascript'* ]]
test -s "$tmp/app.js"
missing=$(get /assets/missing-smoke.js missing.html)
[[ $missing == '404 '* ]]
printf 'GET %s %s\nGET /assets/missing-smoke.js %s\n' "$asset" "$javascript" "$missing"
