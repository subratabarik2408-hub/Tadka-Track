#!/usr/bin/env bash
# Teardown TadkaTrack GCP resources in geminisprint26del-4645 (asia-south1).
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-geminisprint26del-4645}"
REGION="${REGION:-asia-south1}"
AR_REPO="${AR_REPO:-tadkatrack-repo}"
SERVICE_NAME="${SERVICE_NAME:-tadkatrack}"
RUN_SA_EMAIL="tadka-track-run-sa@${PROJECT_ID}.iam.gserviceaccount.com"
SECRET_NAME="${SECRET_NAME:-gemini-api-key}"
POLICY_DISPLAY_NAME="TadkaTrack Cloud Run 5xx Error Spike"

echo "==> Tearing down TadkaTrack resources in project=${PROJECT_ID}, region=${REGION}"

# Delete Cloud Run service if it exists
if gcloud run services describe "${SERVICE_NAME}" --region="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud run services delete "${SERVICE_NAME}" \
    --region="${REGION}" \
    --project="${PROJECT_ID}" \
    --quiet
fi

# Delete Cloud Monitoring alert policy if it exists
POLICY_ID=$(gcloud monitoring policies list \
  --project="${PROJECT_ID}" \
  --filter="displayName=\"${POLICY_DISPLAY_NAME}\"" \
  --format="value(name)" 2>/dev/null || true)
if [[ -n "${POLICY_ID}" ]]; then
  gcloud monitoring policies delete "${POLICY_ID}" \
    --project="${PROJECT_ID}" \
    --quiet
fi

# Delete Artifact Registry repository if it exists
if gcloud artifacts repositories describe "${AR_REPO}" --location="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud artifacts repositories delete "${AR_REPO}" \
    --location="${REGION}" \
    --project="${PROJECT_ID}" \
    --quiet
fi

# Delete Secret Manager secret if it exists
if gcloud secrets describe "${SECRET_NAME}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud secrets delete "${SECRET_NAME}" \
    --project="${PROJECT_ID}" \
    --quiet
fi

# Delete dedicated runtime service account if it exists
if gcloud iam service-accounts describe "${RUN_SA_EMAIL}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud iam service-accounts delete "${RUN_SA_EMAIL}" \
    --project="${PROJECT_ID}" \
    --quiet
fi

echo "==> Compute, registry, secret, and alert resources removed."
echo "NOTE: Firestore database and Billing Budget were preserved to protect saved kitchen records."
echo "      Remove them manually in Cloud Console if you want full project cleanup."
