#!/usr/bin/env bash
# Idempotently create Cloud Monitoring alert policy for TadkaTrack on Cloud Run.
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-geminisprint26del-4645}"
POLICY_DISPLAY_NAME="TadkaTrack Cloud Run 5xx Error Spike"

# Check if the alert policy already exists
EXISTING_POLICY=$(gcloud monitoring policies list \
  --project="${PROJECT_ID}" \
  --filter="displayName=\"${POLICY_DISPLAY_NAME}\"" \
  --format="value(name)" 2>/dev/null || true)

if [[ -z "${EXISTING_POLICY}" ]]; then
  # Create the Cloud Monitoring alert policy from JSON definition
  gcloud monitoring policies create \
    --project="${PROJECT_ID}" \
    --policy-from-file="infra/alert-policy.json"
  echo "==> Created alert policy: ${POLICY_DISPLAY_NAME}"
else
  echo "==> Alert policy already exists (${EXISTING_POLICY}); skipping creation."
fi
