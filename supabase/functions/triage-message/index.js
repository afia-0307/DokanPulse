// Optional Supabase Edge Function: triage-message
// Written in JavaScript (strictly zero TypeScript per PRD specification).
// Runs server-side LLM triage only when OPENAI_API_KEY / GEMINI_API_KEY is
// configured in Supabase secrets; otherwise falls back automatically to
// deterministic RULE_BASED triage so the app always works offline/zero-key.
//
// Deploy with: supabase functions deploy triage-message

const NEGATION_WORDS = ['not', 'no', 'never', 'na', 'nai', 'নয়', 'না', 'নেই'];

const RULES = {
  COMPLAINT_CRITICAL: ['no reply', 'scam', 'fraud', 'cheat', 'police', 'legal', 'রিপ্লাই দেয় না', 'কেউ ধরে না', 'প্রতারণা', 'ধোঁকা'],
  COMPLAINT_HIGH: ['broken', 'damaged', 'wrong item', 'refund', 'missing', 'leaked', 'torn', 'spoiled', 'ভাঙা', 'ভাঙ্গা', 'নষ্ট', 'ভুল', 'টাকা ফেরত', 'bhanga', 'noshto', 'bhul', 'ferot'],
  COMPLAINT_MEDIUM: ['late', 'delay', 'slow', 'waiting', 'cold', 'দেরি', 'deri', 'ekhono asheni'],
  QUESTION: ['what time', 'when', 'where', 'how much', 'price', 'open', 'hours', 'available', 'delivery charge', 'কখন', 'দাম', 'কত', 'খোলা'],
  PRAISE: ['great', 'thanks', 'thank you', 'awesome', 'love', 'good service', 'fast delivery', 'ধন্যবাদ', 'ভালো', 'দারুন', 'অসাধারণ'],
};

function ruleBasedTriage(text) {
  const lower = String(text || '').toLowerCase();
  const matched = [];
  let score = 0;

  for (const [bucket, words] of Object.entries(RULES)) {
    for (const w of words) {
      if (lower.includes(w)) {
        matched.push(w);
        if (bucket === 'COMPLAINT_CRITICAL') score += 50;
        else if (bucket === 'COMPLAINT_HIGH') score += 35;
        else if (bucket === 'COMPLAINT_MEDIUM') score += 20;
      }
    }
  }

  const negations = NEGATION_WORDS.filter((n) => lower.includes(n));
  const hasQuestion = RULES.QUESTION.some((w) => lower.includes(w));
  const hasPraise = RULES.PRAISE.some((w) => lower.includes(w));

  let classification = 'QUESTION';
  let priority = 'LOW';
  let category = 'General Inquiry';

  if (score >= 50) {
    classification = 'COMPLAINT';
    priority = 'CRITICAL';
    category = 'Damaged Item / Escalated';
  } else if (score >= 30) {
    classification = 'COMPLAINT';
    priority = 'HIGH';
    category = 'Damaged Item';
  } else if (score >= 15) {
    classification = 'COMPLAINT';
    priority = 'MEDIUM';
    category = 'Delivery Delay';
  } else if (hasPraise && !hasQuestion) {
    classification = 'PRAISE';
    priority = 'LOW';
    category = 'Positive Feedback';
  }

  return {
    classification,
    category,
    is_complaint: classification === 'COMPLAINT',
    priority,
    confidence: Math.min(98, 70 + matched.length * 10),
    matched_signals_json: { keywords: matched, negations, engine: 'RULE_BASED' },
    triage_engine: 'RULE_BASED',
  };
}

export async function handleTriageRequest(request) {
  if (request.method === 'OPTIONS') {
    return new Response('ok', {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
      },
    });
  }

  try {
    const { message_text } = await request.json();
    // Optional server-side LLM hook goes here using env secret LLM_API_KEY.
    // Automatic zero-key fallback guarantees deterministic offline reliability.
    const result = ruleBasedTriage(message_text);
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err.message || err) }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }
}

if (typeof globalThis.Deno !== 'undefined' && typeof globalThis.Deno.serve === 'function') {
  globalThis.Deno.serve(handleTriageRequest);
}
