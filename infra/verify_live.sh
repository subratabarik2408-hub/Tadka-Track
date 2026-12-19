#!/usr/bin/env bash
# Live smoke test against deployed TadkaTrack Cloud Run URL.
set -euo pipefail

SERVICE_URL="${1:-}"
if [[ -z "${SERVICE_URL}" ]]; then
  SERVICE_URL=$(gcloud run services describe tadkatrack \
    --region="${REGION:-asia-south1}" \
    --project="${PROJECT_ID:-geminisprint26del-4645}" \
    --format="value(status.url)")
fi

echo "==> Verifying live health endpoint at ${SERVICE_URL}/api/health"
curl -fsS "${SERVICE_URL}/api/health"
echo ""

echo "==> Verifying live Hinglish sales extraction at ${SERVICE_URL}/api/extract/sales"
curl -fsS -X POST "${SERVICE_URL}/api/extract/sales" \
  -H "Content-Type: application/json" \
  -d '{"text":"Aaj 18 thali aur 6 chai biki","todayIso":"2026-12-18","menuCatalog":[{"id":"menu-thali","name":"Veg Thali","aliases":["thali"],"defaultPriceInr":120,"recipe":[]},{"id":"menu-chai","name":"Masala Chai","aliases":["chai"],"defaultPriceInr":20,"recipe":[]}]}'
echo ""
echo "==> Live deployment verification passed!"
