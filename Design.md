# TadkaTrack — Product & Feature Design

**Tagline:** Speak naturally. Prep smarter. Waste less.

## 1. Overview
TadkaTrack is a mobile-first, voice-first AI kitchen prep and inventory assistant designed for small food businesses in India (neighbourhood cafés, tiffin services, and home kitchens). It converts everyday Hindi/English voice notes and paper supplier bills into structured records—always requiring owner verification before updating ledgers—and produces an explainable Daily Prep & Restock Brief.

## 2. Core MVP Flows
1. **Voice / Text Sales Entry (Human-in-the-Loop)**
   - Owner records a short voice update or types a Hinglish/English message (e.g., `"Aaj 18 thali aur 6 chai biki"` or `"20 paneer rolls sold today"`).
   - Backend invokes Gemini (`gemini-4-hydrogen`) with structured JSON schema output to extract item names, quantities, units, optional unit/total prices (₹), date, and ambiguity flags.
   - UI renders an editable confirmation card; if any item is unclear, missing a unit/price, or unmapped to a recipe, TadkaTrack explicitly prompts the owner to confirm or clarify before saving.
2. **Paper Supplier Bill Photo → Stock Update**
   - Owner uploads or captures a photo of a paper supplier bill.
   - Backend sends the image to Gemini multimodal extraction to parse vendor name, bill date, purchased items, quantities, units, and prices (₹).
   - Owner verifies line items and links each item to an existing kitchen ingredient (or creates a new one) before committing stock increments.
3. **Explainable Daily Prep & Restock Brief**
   - Combines confirmed recent sales logs, defined Menu Item → Ingredient recipes, and current ingredient stock/reorder thresholds.
   - Produces prep suggestions, restock recommendations, and low-stock alerts.
   - **Explainability Guarantee:** Every recommendation displays the exact numbers behind it (e.g., `Paneer: 400g on hand vs. 1,000g threshold; 12 Paneer Rolls avg/day × 100g = 1,200g needed → Restock 1,000g`). Items without a defined recipe are never guessed; they are flagged as *"No recipe mapped — manual check"*.

## 3. Non-Goals & Safety Guardrails
- No automatic writes from AI extractions without explicit owner confirmation.
- No invented ingredient consumption for unmapped menu items.
- Sample Indian café data (`Veg Thali`, `Masala Chai`, `Paneer Roll`, `Paneer`, `Tomatoes`, `Atta`, etc.) is clearly badged as **Sample Data** and separated from real owner entries.
- Not a POS or tax/accounting suite; zero card, UPI, or bank details stored.
- Server-side `GEMINI_API_KEY` only; treated untrusted inputs safely with input validation and sanitization.
