// Gemini Live audio list prices (USD per minute of audio), Dec 2026:
// $3 / 1M input tokens ≈ $0.005/min, $12 / 1M output tokens ≈ $0.018/min.
// Assumes the AI speaks about half of each call. Carrier charges are separate.
export const INR_PER_USD = 93.5;
const LIVE_INPUT_USD_PER_MIN = 0.005;
const LIVE_OUTPUT_USD_PER_MIN = 0.018;
const AI_TALK_SHARE = 0.5;

export const rupeesPerMinute =
  (LIVE_INPUT_USD_PER_MIN + LIVE_OUTPUT_USD_PER_MIN * AI_TALK_SHARE) *
  INR_PER_USD;
export const secondsPerRupee = Math.round(60 / rupeesPerMinute);
export const rupees = (value: number) =>
  `₹${value < 10 ? value.toFixed(2) : Math.round(value).toLocaleString("en-IN")}`;
export const callCost = (seconds: number) => (seconds / 60) * rupeesPerMinute;
export const pricingNote = `≈ ${rupees(rupeesPerMinute)} per call minute · ₹1 ≈ ${secondsPerRupee} sec`;
