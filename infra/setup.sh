#!/usr/bin/env bash
# Idempotent GCP infrastructure bootstrap for TadkaTrack (Project: geminisprint26del-4645, Region: asia-south1).
set -euo pipefail

# Core configuration variables
PROJECT_ID="${PROJECT_ID:-geminisprint26del-4645}"
REGION="${REGION:-asia-south1}"
AR_REPO="${AR_REPO:-tadkatrack-repo}"
RUN_SA_NAME="${RUN_SA_NAME:-tadka-track-run-sa}"
RUN_SA_EMAIL="${RUN_SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
SECRET_NAME="${SECRET_NAME:-gemini-api-key}"
BUDGET_NAME="${BUDGET_NAME:-TadkaTrack 5 USD Monthly Cap}"

echo "==> Bootstrapping TadkaTrack GCP infra in project=${PROJECT_ID}, region=${REGION}"

# Set the active gcloud project context
gcloud config set project "${PROJECT_ID}"

# Set the default Cloud Run region to asia-south1 (Mumbai)
gcloud config set run/region "${REGION}"

# Enable required Google Cloud APIs idempotently
gcloud services enable \
  run.googleapis.com \
  artifactregistry.googleapis.com \
  cloudbuild.googleapis.com \
  secretmanager.googleapis.com \
  firestore.googleapis.com \
  billingbudgets.googleapis.com \
  monitoring.googleapis.com \
  logging.googleapis.com \
  iam.googleapis.com \
  --project="${PROJECT_ID}"

# Create a dedicated least-privilege service account for Cloud Run if it does not exist
if ! gcloud iam service-accounts describe "${RUN_SA_EMAIL}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud iam service-accounts create "${RUN_SA_NAME}" \
    --display-name="TadkaTrack Cloud Run Runtime SA" \
    --description="Least-privilege runtime service account for TadkaTrack on Cloud Run" \
    --project="${PROJECT_ID}"
fi

# Grant Cloud Logging writer permission to the runtime service account
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUN_SA_EMAIL}" \
  --role="roles/logging.logWriter" \
  --condition=None \
  --quiet

# Grant Cloud Monitoring metric writer permission to the runtime service account
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${RUN_SA_EMAIL}" \
  --role="roles/monitoring.metricWriter" \
  --condition=None \
  --quiet

# Create Docker Artifact Registry repository in asia-south1 if it does not exist
if ! gcloud artifacts repositories describe "${AR_REPO}" --location="${REGION}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud artifacts repositories create "${AR_REPO}" \
    --repository-format=docker \
    --location="${REGION}" \
    --description="Docker images for TadkaTrack" \
    --project="${PROJECT_ID}"
fi

# Create default Firestore Native database in asia-south1 if it does not exist
if ! gcloud firestore databases describe --database="(default)" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud firestore databases create \
    --database="(default)" \
    --location="${REGION}" \
    --type=firestore-native \
    --project="${PROJECT_ID}"
fi

# Create regional Secret Manager secret for GEMINI_API_KEY if it does not exist
if ! gcloud secrets describe "${SECRET_NAME}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud secrets create "${SECRET_NAME}" \
    --replication-policy="user-managed" \
    --locations="${REGION}" \
    --project="${PROJECT_ID}"
fi

# Bind secretAccessor solely on the gemini-api-key secret (least privilege, not project-wide)
gcloud secrets add-iam-policy-binding "${SECRET_NAME}" \
  --member="serviceAccount:${RUN_SA_EMAIL}" \
  --role="roles/secretmanager.secretAccessor" \
  --project="${PROJECT_ID}" \
  --quiet

# Look up the linked Cloud Billing account ID for the project
BILLING_ACCOUNT_ID=$(gcloud billing projects describe "${PROJECT_ID}" --format="value(billingAccountName)" | sed 's|billingAccounts/||')

# Create a $5/month hard-cap budget alert with 50%, 90%, and 100% thresholds if absent
if [[ -n "${BILLING_ACCOUNT_ID}" ]]; then
  EXISTING_BUDGET=$(gcloud billing budgets list \
    --billing-account="${BILLING_ACCOUNT_ID}" \
    --filter="displayName=\"${BUDGET_NAME}\"" \
    --format="value(name)" 2>/dev/null || true)

  if [[ -z "${EXISTING_BUDGET}" ]]; then
    gcloud billing budgets create \
      --billing-account="${BILLING_ACCOUNT_ID}" \
      --display-name="${BUDGET_NAME}" \
      --budget-amount="5.00USD" \
      --filter-projects="projects/${PROJECT_ID}" \
      --threshold-rule="percent=0.5" \
      --threshold-rule="percent=0.9" \
      --threshold-rule="percent=1.0"
  else
    echo "Budget '${BUDGET_NAME}' already exists (${EXISTING_BUDGET}); skipping creation."
  fi
else
  echo "WARNING: No linked billing account detected or insufficient permissions; skipping budget alert creation."
fi

echo "==> Bootstrap complete. Next: add your GEMINI_API_KEY secret version:"
echo "    printf '%s' \"YOUR_KEY\" | gcloud secrets versions add ${SECRET_NAME} --data-file=- --project=${PROJECT_ID}"
