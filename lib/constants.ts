import { QuizQuestion } from "../types";

// API base URL — empty string means relative (works in dev via Vite proxy and on Vercel same-origin)
// Set VITE_API_URL in Vercel env vars only if deploying the backend separately (e.g. Render)
export const API_BASE: string = import.meta.env.VITE_API_URL ?? "";

// NAFDAC Registration Number — update here to change across the entire site
export const NAFDAC_REG_NO = "A7-4976L";

export const MENOSET_NAFDAC_REG_NO = 'A7-4975L';

export const SMALL_PRINT = [
  "✔ NAFDAC Certified",
  "✔ 100% Natural Herbal Formula",
  "✔ Distributed by Holis Botanical Gardens",
  "✔ Nationwide Delivery Available",
  "✔ Pay via Bank Transfer or Card",
  "✔ Pay on Delivery Available",
];

// Quiz Questions
export const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 1,
    text: "How old are you?",
    options: [
      { text: "Under 40", score: 0 },
      { text: "40-49", score: 1 },
      { text: "50-59", score: 2 },
      { text: "60-69", score: 3 },
      { text: "70+", score: 4 },
    ],
  },
  {
    id: 2,
    text: "How often do you wake up at night to urinate?",
    options: [
      { text: "Never", score: 0 },
      { text: "Once per night", score: 1 },
      { text: "2 times per night", score: 3 },
      { text: "3-4 times per night", score: 4 },
      { text: "5+ times per night", score: 5 },
    ],
  },
  {
    id: 3,
    text: "How often do you have difficulty starting urination?",
    options: [
      { text: "Never", score: 0 },
      { text: "Rarely", score: 1 },
      { text: "Sometimes", score: 3 },
      { text: "Often", score: 4 },
      { text: "Always", score: 5 },
    ],
  },
  {
    id: 4,
    text: "How often do you feel your bladder is not completely empty after urinating?",
    options: [
      { text: "Never", score: 0 },
      { text: "Rarely", score: 1 },
      { text: "Sometimes", score: 3 },
      { text: "Often", score: 4 },
      { text: "Always", score: 5 },
    ],
  },
  {
    id: 5,
    text: "How would you describe your urine stream?",
    options: [
      { text: "Strong and steady", score: 0 },
      { text: "Slightly weak", score: 1 },
      { text: "Moderately weak", score: 3 },
      { text: "Very weak", score: 4 },
      { text: "Stops and starts", score: 5 },
    ],
  },
  {
    id: 6,
    text: "How often do you experience sudden urgent need to urinate?",
    options: [
      { text: "Never", score: 0 },
      { text: "Rarely", score: 1 },
      { text: "Sometimes", score: 3 },
      { text: "Often", score: 4 },
      { text: "Always", score: 5 },
    ],
  },
  {
    id: 7,
    text: "How much do these symptoms affect your quality of life?",
    options: [
      { text: "Not at all", score: 0 },
      { text: "A little bit", score: 1 },
      { text: "Moderately", score: 3 },
      { text: "Quite a bit", score: 4 },
      { text: "Severely", score: 5 },
    ],
  },
];

export const NAV_LINKS = [
  { label: "About", path: "/about" },
  { label: "Science", path: "/science" },
  { label: "Blog", path: "/blog" },
  { label: "Reviews", path: "/reviews" },
  { label: "Contact", path: "/contact" },
];

export const BUSINESS_TYPES = [
  "Online Retailer",
  "Physical Store / Pharmacy",
  "Clinic / Hospital",
  "Supermarket / Superstore",
  "Market Trader",
  "Door-to-Door Sales",
  "Other",
];

export const MONTHLY_ORDER_QUANTITIES = [
  "1–5 packs",
  "6–10 packs",
  "11–20 packs",
  "21–50 packs",
  "50+ packs",
];

export const FAQS = [
  {
    question: "What is Prostanone?",
    answer:
      "Prostanone is a NAFDAC-certified herbal supplement combining saw palmetto, chimaphila umbellata, pareira brava, and hydrangea arborescens to support healthy prostate function and urinary comfort.",
  },
  {
    question: "How does it work?",
    answer:
      "Prostanone blocks 5-alpha reductase enzyme, stopping testosterone conversion to DHT. This arrests unnecessary prostate growth while reducing inflammation and improving urinary flow.",
  },
  {
    question: "How long before I see results?",
    answer:
      "Most users report noticeable improvement within 4-6 weeks. For optimal results, use consistently for 8-12 weeks.",
  },
  {
    question: "Are there side effects?",
    answer:
      "Prostanone is made from natural herbal ingredients with no reported side effects. Consult your doctor if you have existing medical conditions.",
  },
  {
    question: "Can I take it with other medications?",
    answer:
      "Prostanone has no known drug interactions, but always consult your healthcare provider before combining supplements with prescription medications.",
  },
  {
    question: "What's the dosage?",
    answer:
      "Take Prostanone 3 times daily,  morning, afternoon, and night or as directed by your healthcare professional. Do not exceed the recommended dosage.",
  },
  {
    question: "Is it NAFDAC approved?",
    answer:
      "Yes. Prostanone is fully NAFDAC-certified and manufactured in GMP-compliant facilities.",
  },
  {
    question: "Do you ship nationwide?",
    answer:
      "Yes, we ship to all 36 Nigerian states. Lagos delivery: 1-2 days. Other states: 3-5 days.",
  },
];
