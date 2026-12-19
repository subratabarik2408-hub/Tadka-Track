#!/usr/bin/env bash
# Deploy TadkaTrack to Cloud Run in asia-south1 (Project: geminisprint26del-4645).
set -euo pipefail

PROJECT_ID="${PROJECT_ID:-geminisprint26del-4645}"
REGION="${REGION:-asia-south1}"
AR_REPO="${AR_REPO:-tadkatrack-repo}"
SERVICE_NAME="${SERVICE_NAME:-tadkatrack}"
IMAGE_TAG="${IMAGE_TAG:-latest}"
IMAGE_URI="${REGION}-docker.pkg.dev/${PROJECT_ID}/${AR_REPO}/${SERVICE_NAME}:${IMAGE_TAG}"
RUN_SA_EMAIL="tadka-track-run-sa@${PROJECT_ID}.iam.gserviceaccount.com"
SECRET_NAME="${SECRET_NAME:-gemini-api-key}"

# Build and push container image to Artifact Registry using Cloud Build
gcloud builds submit \
  --tag "${IMAGE_URI}" \
  --project "${PROJECT_ID}"

# Deploy to Cloud Run with scale-to-zero, least-privilege SA, and Secret Manager injection
gcloud run deploy "${SERVICE_NAME}" \
  --image "${IMAGE_URI}" \
  --region "${REGION}" \
  --project "${PROJECT_ID}" \
  --platform managed \
  --service-account "${RUN_SA_EMAIL}" \
  --set-secrets "GEMINI_API_KEY=${SECRET_NAME}:latest" \
  --set-env-vars "NODE_ENV=production" \
  --min-instances 0 \
  --max-instances 2 \
  --memory 512Mi \
  --cpu 1 \
  --port 3000 \
  --allow-unauthenticated

# Fetch and print the live Cloud Run service URL
SERVICE_URL=$(gcloud run services describe "${SERVICE_NAME}" \
  --region "${REGION}" \
  --project "${PROJECT_ID}" \
  --format "value(status.url)")

echo "==> Live Cloud Run URL: ${SERVICE_URL}"
echo "==> Reminder: Add ${SERVICE_URL#https://} to Firebase Auth Authorized Domains for Google Sign-In."
