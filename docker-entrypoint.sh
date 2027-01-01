#!/bin/sh

if [ ! -z "$OSC_HOSTNAME" ]; then
  export PUBLIC_HOST="https://$OSC_HOSTNAME"
  echo "Setting PUBLIC_HOST to $PUBLIC_HOST"

  # Default CORS to the instance's own origin unless explicitly configured
  if [ -z "$CORS_ORIGIN" ]; then
    export CORS_ORIGIN="$PUBLIC_HOST"
    echo "Setting CORS_ORIGIN to $CORS_ORIGIN"
  fi

  # Requests arrive through the platform ingress, so without this every client
  # shares the ingress address and one rate-limit budget. Only private network
  # ranges are trusted, not "true", so that public clients cannot spoof
  # X-Forwarded-For. Set TRUST_PROXY=false to turn it off.
  if [ -z "$TRUST_PROXY" ]; then
    export TRUST_PROXY="10.0.0.0/8,172.16.0.0/12,192.168.0.0/16"
    echo "Setting TRUST_PROXY to $TRUST_PROXY"
  fi

  # Extract environment from auto.{env}.osaas.io format
  if [ -z "$OSC_ENVIRONMENT" ]; then
    OSC_ENVIRONMENT=$(echo "$OSC_HOSTNAME" | sed 's/.*auto\.\(.*\)\.osaas\.io/\1/')
    export OSC_ENVIRONMENT
  fi
  
  if [ -z "$OSC_ACCESS_TOKEN" ]; then
    echo "OSC_ACCESS_TOKEN is not set. Limited functionality will be available."
  fi

  echo "Setting OSC_ENVIRONMENT to $OSC_ENVIRONMENT"
fi

exec "$@"
