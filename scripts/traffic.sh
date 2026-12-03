#!/usr/bin/env bash
# Light browsing traffic. Usage: scripts/traffic.sh [baseUrl] [seconds]
BASE=${1:-http://localhost:8080}
END=$((SECONDS + ${2:-120}))
paths=(/ /shop /shop?cat=games /shop?cat=keyboards /shop?cat=figures /shop?q=hoodie /product/nimbus-75 /product/starfall-tactics /cart /login)
while [ $SECONDS -lt $END ]; do
  p=${paths[$RANDOM % ${#paths[@]}]}
  curl -s -o /dev/null -w "%{http_code} $p\n" "$BASE$p"
  sleep 0.2
done
