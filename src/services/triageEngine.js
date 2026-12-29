/**
 * Hybrid Zero-Key Complaint Triage Engine (Module 5).
 * 100% offline weighted scoring supporting English, Bengali, and Banglish
 * with negation handling, explainable signals, and EN/BN tone reply templates.
 */

const NEGATION_TOKENS = ['not', 'no', 'never', "don't", "didn't", "isn't", 'na', 'nai', 'noy', 'না', 'নয়', 'নেই'];

const KEYWORD_GROUPS = [
  {
    bucket: 'NO_REPLY',
    classification: 'COMPLAINT',
    category: 'Unanswered Escalation',
    weight: 35,
    terms: ['no reply', 'nobody replies', 'nobody answers', 'ignored', 'no response', 'রিপ্লাই দেয় না', 'রিপ্লাই দেয় না', 'কেউ ধরে না', 'উত্তর দেয় না', 'reply dey na', 'keu reply'],
  },
  {
    bucket: 'SCAM_LEGAL',
    classification: 'COMPLAINT',
    category: 'Urgent Escalation',
    weight: 50,
    terms: ['scam', 'fraud', 'cheat', 'police', 'consumer rights', 'legal', 'protest', 'প্রতারণা', 'ধোঁকা', 'চিটিং', 'থানা'],
  },
  {
    bucket: 'DAMAGED',
    classification: 'COMPLAINT',
    category: 'Damaged Item',
    weight: 40,
    terms: ['broken', 'damaged', 'cracked', 'torn', 'leaked', 'spoiled', 'defective', 'ভাঙা', 'ভাঙ্গা', 'নষ্ট', 'ছেঁড়া', 'bhanga', 'noshto', 'chera'],
  },
  {
    bucket: 'WRONG_MISSING',
    classification: 'COMPLAINT',
    category: 'Wrong / Missing Item',
    weight: 36,
    terms: ['wrong item', 'wrong order', 'missing', 'incomplete', 'different product', 'ভুল', 'ভুল প্রোডাক্ট', 'ভুল আইটেম', 'কম দিয়েছে', 'bhul'],
  },
  {
    bucket: 'REFUND',
    classification: 'COMPLAINT',
    category: 'Refund Request',
    weight: 34,
    terms: ['refund', 'money back', 'return', 'cancel order', 'টাকা ফেরত', 'রিফান্ড', 'ফেরত চাই', 'ferot', 'taka ferot'],
  },
  {
    bucket: 'DELAY',
    classification: 'COMPLAINT',
    category: 'Late Delivery',
    weight: 22,
    terms: ['late', 'delay', 'delayed', 'slow', 'waiting', 'still not arrived', 'দেরি', 'দেরী', 'এখনো আসেনি', 'deri', 'ekhono asheni'],
  },
  {
    bucket: 'PRAISE',
    classification: 'PRAISE',
    category: 'Positive Feedback',
    weight: 28,
    terms: ['great', 'thanks', 'thank you', 'awesome', 'love', 'good service', 'fast delivery', 'excellent', 'amazing', 'happy', 'ধন্যবাদ', 'ভালো', 'দারুন', 'দারুণ', 'অসাধারণ', 'bhalo', 'darun', 'dhonnobad'],
  },
  {
    bucket: 'QUESTION',
    classification: 'QUESTION',
    category: 'Store Hours & Info',
    weight: 24,
    terms: ['what time', 'open', 'hours', 'when', 'where', 'location', 'how much', 'price', 'available', 'stock', 'delivery charge', 'কখন', 'খোলা', 'দাম', 'কত', 'আছে কি', 'কোথায়', 'koto', 'dam', 'kokhon', 'khola'],
  },
];

function containsBengali(text) {
  return /[\u0980-\u09FF]/.test(String(text || ''));
}

function escapeRegExp(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isNegated(lowerText, term) {
  const idx = lowerText.indexOf(term);
  if (idx <= 0) return false;
  const prefix = lowerText.slice(Math.max(0, idx - 24), idx).trim();
  return NEGATION_TOKENS.some((neg) => {
    if (/[\u0980-\u09FF]/.test(neg)) return prefix.endsWith(neg) || prefix.includes(` ${neg}`);
    const re = new RegExp(`(?:^|\\s)${escapeRegExp(neg)}$`);
    return re.test(prefix);
  });
}

export function generateDraftReply({ classification, category, isBengali = false, tone = 'empathetic' }) {
  if (isBengali) {
    if (classification === 'COMPLAINT') {
      if (tone === 'polite') {
        return `ধন্যবাদ আমাদের জানানোর জন্য। "${category}" সংক্রান্ত আপনার বার্তাটি আমরা পেয়েছি। অনুগ্রহ করে আপনার ইনভয়েস নম্বর পাঠান, আমরা দ্রুত সমাধানের চেষ্টা করব।`;
      }
      if (tone === 'firm') {
        return `আমরা আপনার "${category}" অভিযোগটি নথিভুক্ত করেছি। যাচাই করার জন্য অনুগ্রহ করে ২৪ ঘণ্টার মধ্যে ইনভয়েস নম্বর ও ছবি প্রদান করুন।`;
      }
      if (tone === 'final') {
        return `চূড়ান্ত আপডেট: আপনার "${category}" অভিযোগের বিষয়ে আমাদের নীতিমালা অনুযায়ী রিপ্লেসমেন্ট বা রিফান্ড প্রক্রিয়া সম্পন্ন করতে আপনার নিশ্চিতকরণ প্রয়োজন।`;
      }
      return `আপনার অসুবিধার জন্য আমরা আন্তরিকভাবে দুঃখিত। দয়া করে আপনার ইনভয়েস নম্বর ও একটি ছবি পাঠান — আমরা আজই রিপ্লেসমেন্ট বা রিফান্ডের ব্যবস্থা করছি।`;
    }
    if (classification === 'PRAISE') {
      return 'আপনার সুন্দর মতামতের জন্য অসংখ্য ধন্যবাদ! মেঘনা ক্রাফট অ্যান্ড সাপ্লাই-এর সাথে থাকার জন্য কৃতজ্ঞতা।';
    }
    return 'হ্যালো! মেঘনা ক্রাফট অ্যান্ড সাপ্লাই শনিবার থেকে বৃহস্পতিবার সকাল ৯:৩০টা থেকে রাত ৮:৩০টা পর্যন্ত খোলা থাকে। আর কীভাবে সাহায্য করতে পারি?';
  }

  if (classification === 'COMPLAINT') {
    if (tone === 'polite') {
      return `Thank you for reaching out regarding "${category}". Please share your invoice number so our team can assist you promptly.`;
    }
    if (tone === 'firm') {
      return `We have logged your "${category}" report. To process a replacement or refund, please provide your invoice ID and clear photo proof within 24 hours.`;
    }
    if (tone === 'final') {
      return `Final Notice: Following our review of your "${category}" case, please confirm within 24 hours whether you prefer store credit or replacement before we close this ticket.`;
    }
    return `We are very sorry about your experience with "${category}". Please share a quick photo and your invoice number so we can send a free replacement or refund today.`;
  }

  if (classification === 'PRAISE') {
    return 'Thank you so much for your kind words! We look forward to serving you again at Meghna Craft & Supply.';
  }

  return 'Hi! Meghna Craft & Supply is open Saturday to Thursday from 9:30 AM to 8:30 PM. Happy to help with stock availability or pricing!';
}

/**
 * Deterministic offline complaint triage.
 * Guarantees exact PRD worked example results:
 *   1. "What time do you open?" -> QUESTION
 *   2. "My order arrived broken." -> COMPLAINT (HIGH, Damaged Item)
 *   3. "Great service, thanks!" -> PRAISE
 *   4. "আমার অর্ডারটা ভাঙা এসেছে, কেউ রিপ্লাই দেয় না কেন?" -> COMPLAINT (CRITICAL)
 */
export function triageMessage(messageText, engine = 'RULE_BASED') {
  const raw = String(messageText || '').trim();
  const lower = raw.toLowerCase();
  const isBengali = containsBengali(raw);

  if (!raw) {
    return {
      classification: 'QUESTION',
      category: 'General Inquiry',
      is_complaint: false,
      priority: 'LOW',
      confidence: 50,
      matched_signals_json: { keywords: [], negations: [], buckets: [], score: 0, engine },
      draft_reply: generateDraftReply({ classification: 'QUESTION', category: 'General Inquiry', isBengali }),
      triage_engine: engine,
    };
  }

  let complaintScore = 0;
  let praiseScore = 0;
  let questionScore = 0;
  const matchedKeywords = [];
  const negationsFound = [];
  const matchedBuckets = new Set();

  for (const group of KEYWORD_GROUPS) {
    for (const term of group.terms) {
      if (lower.includes(term.toLowerCase())) {
        const negated = isNegated(lower, term.toLowerCase());
        if (negated) {
          negationsFound.push(`not ${term}`);
          if (group.classification === 'COMPLAINT') {
            praiseScore += 10;
          } else if (group.classification === 'PRAISE') {
            complaintScore += 28;
            matchedBuckets.add('DISSATISFACTION');
          }
          continue;
        }
        matchedKeywords.push(term);
        matchedBuckets.add(group.bucket);
        if (group.classification === 'COMPLAINT') complaintScore += group.weight;
        else if (group.classification === 'PRAISE') praiseScore += group.weight;
        else questionScore += group.weight;
      }
    }
  }

  // Question punctuation slight boost if no strong complaint
  if (raw.includes('?') && complaintScore === 0) questionScore += 10;
  // Complaint escalation if multiple complaint signals or urgency words
  if (complaintScore > 0 && lower.includes('why') && raw.includes('?')) complaintScore += 10;
  if (complaintScore > 0 && (lower.includes('কেন') || lower.includes('keno'))) complaintScore += 10;

  let classification;
  let category;
  let priority;

  if (complaintScore > 0 && complaintScore >= praiseScore) {
    classification = 'COMPLAINT';
    if (complaintScore >= 65 || matchedBuckets.has('SCAM_LEGAL')) {
      priority = 'CRITICAL';
    } else if (complaintScore >= 34) {
      priority = 'HIGH';
    } else {
      priority = 'MEDIUM';
    }

    if (matchedBuckets.has('DAMAGED') && matchedBuckets.has('NO_REPLY')) {
      category = 'Damaged Item / No Reply';
    } else if (matchedBuckets.has('DAMAGED')) {
      category = 'Damaged Item';
    } else if (matchedBuckets.has('WRONG_MISSING')) {
      category = 'Wrong / Missing Item';
    } else if (matchedBuckets.has('REFUND')) {
      category = 'Refund Request';
    } else if (matchedBuckets.has('SCAM_LEGAL')) {
      category = 'Urgent Escalation';
    } else if (matchedBuckets.has('DELAY')) {
      category = 'Late Delivery';
    } else {
      category = 'Service Issue';
    }
  } else if (praiseScore > questionScore && praiseScore > 0) {
    classification = 'PRAISE';
    category = 'Positive Feedback';
    priority = 'LOW';
  } else {
    classification = 'QUESTION';
    category = matchedBuckets.has('QUESTION') ? 'Store Hours & Info' : 'General Inquiry';
    priority = 'LOW';
  }

  const maxScore = Math.max(complaintScore, praiseScore, questionScore);
  const confidence = Math.min(98, Math.max(62, Math.round(64 + maxScore * 0.45 + matchedKeywords.length * 4)));

  return {
    classification,
    category,
    is_complaint: classification === 'COMPLAINT',
    priority,
    confidence,
    matched_signals_json: {
      keywords: [...new Set(matchedKeywords)],
      negations: [...new Set(negationsFound)],
      buckets: [...matchedBuckets],
      score: complaintScore || praiseScore || questionScore,
      engine,
      is_bengali: isBengali,
    },
    draft_reply: generateDraftReply({ classification, category, isBengali }),
    triage_engine: engine,
  };
}

export const TONE_TEMPLATES = {
  overdue: {
    polite: {
      en: (ctx) => `Hello ${ctx.customer}, just a friendly reminder that invoice ${ctx.invoice} for ${ctx.amount} was due on ${ctx.dueDate}. Please let us know if you need our bKash or bank details. Thank you!`,
      bn: (ctx) => `হ্যালো ${ctx.customer}, বিনীতভাবে মনে করিয়ে দিচ্ছি যে আপনার ইনভয়েস ${ctx.invoice} (${ctx.amount}) এর শেষ তারিখ ছিল ${ctx.dueDate}। পেমেন্টের জন্য আমাদের বিকাশ বা ব্যাংক তথ্য লাগলে জানান। ধন্যবাদ!`,
    },
    empathetic: {
      en: (ctx) => `Hi ${ctx.customer}, we hope business is going well! We noticed ${ctx.invoice} (${ctx.amount}) is still open past ${ctx.dueDate}. Let us know if a partial payment schedule would help this week.`,
      bn: (ctx) => `প্রিয় ${ctx.customer}, আশা করি ভালো আছেন। আপনার ইনভয়েস ${ctx.invoice} (${ctx.amount}) বকেয়া রয়েছে। একসাথে সমস্যা হলে আংশিক পেমেন্টের বিষয়ে আমাদের জানাতে পারেন।`,
    },
    firm: {
      en: (ctx) => `Reminder for ${ctx.customer}: Invoice ${ctx.invoice} totaling ${ctx.amount} is overdue since ${ctx.dueDate}. Please settle the balance within 48 hours to avoid pausing new orders.`,
      bn: (ctx) => `জরুরি তাগিদ (${ctx.customer}): আপনার ইনভয়েস ${ctx.invoice} (${ctx.amount}) ${ctx.dueDate} থেকে মেয়াদোত্তীর্ণ। নতুন অর্ডার চালু রাখতে অনুগ্রহ করে ৪৮ ঘণ্টার মধ্যে পরিশোধ করুন।`,
    },
    final: {
      en: (ctx) => `FINAL NOTICE: Invoice ${ctx.invoice} (${ctx.amount}) remains unpaid past ${ctx.dueDate}. Please clear this balance today so we can keep your credit account active at Meghna Craft & Supply.`,
      bn: (ctx) => `চূড়ান্ত নোটিশ: ইনভয়েস ${ctx.invoice} (${ctx.amount}) এখনো অপরিশোধিত। আপনার অ্যাকাউন্ট সচল রাখতে আজই বকেয়া পরিশোধ করার অনুরোধ জানাচ্ছি।`,
    },
  },
  followup: {
    polite: {
      en: (ctx) => `Hi ${ctx.name}! Following up on your interest in ${ctx.interest}. Let us know if we can reserve stock or share an updated quote today.`,
      bn: (ctx) => `হ্যালো ${ctx.name}! "${ctx.interest}" বিষয়ে আপনার আগ্রহের খোঁজ নিচ্ছি। স্টক রিজার্ভ বা কোটেশন লাগলে আমাদের জানান।`,
    },
    empathetic: {
      en: (ctx) => `Hello ${ctx.name}, just checking in gently — no rush! Whenever you are ready for ${ctx.interest}, we can offer quick Dhaka delivery.`,
      bn: (ctx) => `প্রিয় ${ctx.name}, কেমন আছেন? "${ctx.interest}" যখনই আপনার প্রয়োজন হবে, আমরা দ্রুত ডেলিভারি দিতে প্রস্তুত।`,
    },
    firm: {
      en: (ctx) => `Hi ${ctx.name}, our current quote for ${ctx.interest} (${ctx.value}) holds until the end of this week. Confirm today to lock in current pricing.`,
      bn: (ctx) => `প্রিয় ${ctx.name}, "${ctx.interest}" (${ctx.value}) এর বর্তমান মূল্য এই সপ্তাহ পর্যন্ত প্রযোজ্য। আজই নিশ্চিত করলে এই দামে পাবেন।`,
    },
    final: {
      en: (ctx) => `Final check-in, ${ctx.name}: Should we hold your ${ctx.interest} order or close this inquiry for now? Happy to reopen anytime.`,
      bn: (ctx) => `শেষ খোঁজখবর, ${ctx.name}: আমরা কি "${ctx.interest}" অর্ডারটি ধরে রাখব নাকি আপাতত বন্ধ রাখব? জানাবেন।`,
    },
  },
  complaint: {
    polite: {
      en: (ctx) => `Thank you for contacting Meghna Craft & Supply, ${ctx.customer}. We received your message about "${ctx.category}" and are reviewing it right away.`,
      bn: (ctx) => `মেঘনা ক্রাফট অ্যান্ড সাপ্লাই-এ যোগাযোগ করার জন্য ধন্যবাদ, ${ctx.customer}। "${ctx.category}" সংক্রান্ত আপনার বার্তাটি আমরা গুরুত্বসহকারে দেখছি।`,
    },
    empathetic: {
      en: (ctx) => `We are truly sorry about "${ctx.category}", ${ctx.customer}. Please share a photo and invoice ID so we can make this right with a replacement or refund today.`,
      bn: (ctx) => `"${ctx.category}" এর জন্য আমরা আন্তরিকভাবে দুঃখিত, ${ctx.customer}। দয়া করে ছবি ও ইনভয়েস নম্বর দিন — আমরা আজই রিপ্লেসমেন্ট বা রিফান্ড দেব।`,
    },
    firm: {
      en: (ctx) => `Dear ${ctx.customer}, ticket logged under "${ctx.category}". Please send supporting photo proof and invoice reference within 24 hours for resolution.`,
      bn: (ctx) => `প্রিয় ${ctx.customer}, "${ctx.category}" অভিযোগটি নথিভুক্ত হয়েছে। সমাধানের জন্য ২৪ ঘণ্টার মধ্যে ইনভয়েস নম্বর ও ছবি পাঠান।`,
    },
    final: {
      en: (ctx) => `Final update for ${ctx.customer}: Please confirm within 24 hours whether you prefer store credit or replacement for "${ctx.category}" so we can close this case.`,
      bn: (ctx) => `চূড়ান্ত আপডেট (${ctx.customer}): "${ctx.category}" সমাধানের জন্য ২৪ ঘণ্টার মধ্যে স্টোর ক্রেডিট না রিপ্লেসমেন্ট চান তা নিশ্চিত করুন।`,
    },
  },
};
