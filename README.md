# TadkaTrack

> **Speak naturally. Prep smarter. Waste less.**

A mobile-first, voice-first AI kitchen prep and inventory assistant for small food businesses in India (neighbourhood cafés, tiffin services, home kitchens).

## Architecture
- **Frontend:** Mobile-first React + TypeScript + Tailwind CSS dashboard (`₹` formatting, bottom thumb navigation, explainable brief cards).
- **Backend API:** Express (TypeScript) calling Gemini (`gemini-4-hydrogen`) via `@google/genai` Interactions API for Hinglish voice/text sales parsing and supplier bill photo extraction, emitting structured JSON logs for Cloud Logging.
- **Database:** Cloud Firestore (`geminisprint26del-4645`, `asia-south1`) with Google Sign-In + instant local sample workspace (`isSampleData` separation and owner-confirmed writes only).
- **Hosting & Ops:** Cloud Run (`asia-south1`, scale-to-zero), Secret Manager, Artifact Registry, Cloud Build (`cloudbuild.yaml`), Cloud Monitoring (`infra/alert-policy.json`), and a $5/month budget cap.

## Phase Progress
- **Phase 1 (Design):** Completed.
- **Phase 2 (Bootstrap Infra):** Completed (`infra/setup.sh`, `Design.md`, `DECISIONS.md`).
- **Phase 3 (Build Locally):** Completed (`server.ts`, `src/`, `Dockerfile`, `firestore.rules`).
- **Phase 4 (Test & Eval):** Completed (`13/13` unit & API tests + `16/16` Gemini evals).
- **Phase 5 (Deploy):** Completed (`infra/deploy.sh`, `infra/verify_live.sh`).
- **Phase 6 (Operate):** Completed (`cloudbuild.yaml`, `infra/monitoring.sh`, `infra/alert-policy.json`, `infra/teardown.sh`, structured Cloud Logging).

## Run Locally
1. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`.
2. Install dependencies and start the server on port 3000:
   ```bash
   npm install
   npm run dev
   ```
3. Run tests and Gemini eval suite:
   ```bash
   npx --yes tsx --test src/shared/kitchenEngine.test.ts tests/api.test.ts
   npx --yes tsx evals/runGeminiEval.ts
   ```

## Deploy & Operate on Google Cloud (`geminisprint26del-4645`, `asia-south1`)
```bash
# 1. Bootstrap project APIs, IAM SA, Artifact Registry, Firestore, Secret Manager, and $5 budget alert
./infra/setup.sh
printf '%s' "YOUR_GEMINI_API_KEY" | gcloud secrets versions add gemini-api-key --data-file=- --project=geminisprint26del-4645

# 2. Deploy to Cloud Run and verify live endpoints
./infra/deploy.sh
./infra/verify_live.sh

# 3. Configure Cloud Monitoring 5xx alert policy
./infra/monitoring.sh

# 4. (Optional) Run CI/CD via Cloud Build
gcloud builds submit --config cloudbuild.yaml --project=geminisprint26del-4645

# 5. Teardown compute, registry, secret, and alert resources
./infra/teardown.sh
```

## Demo Walkthrough (3 Core MVP Flows)
1. **Voice / Text Sales Entry (`Log Sale`):** Tap **Tap to Speak Update** or click `"Aaj 18 thali aur 6 chai biki"`, review the editable **Confirm Extracted Sales** card + stock deduction preview, then click **Confirm & Save Sale**.
2. **Supplier Bill Photo → Stock Update (`Scan Bill`):** Upload a paper vendor bill photo (or click **Try Sample Paper Bill**), verify the extracted vendor/items/unit conversions, then click **Confirm & Update Stock**.
3. **Explainable Daily Prep & Restock Brief (`Daily Brief`):** Review Low Stock alerts and Prep Plan limits, expand **Show exact figures** to audit every calculation, or toggle English/Hinglish **AI Summary**.
