#!/bin/sh
set -eu

TOKEN_FILE=/run/secrets/gateway_token

if [ ! -s "$TOKEN_FILE" ]; then
  echo "Gateway token is missing."
  exit 1
fi

export NOVA_GATEWAY_TOKEN="$(cat "$TOKEN_FILE")"

if [ -z "$NOVA_GATEWAY_TOKEN" ]; then
  echo "Gateway token is empty."
  exit 1
fi

exec tirion -C /workspace "$@"
