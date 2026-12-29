/**
 * Pure sales & lead follow-up engine (Module 4).
 * Active leads (not WON/LOST) are flagged FOLLOW_UP_DUE when:
 *   next_follow_up_date <= today OR days_since_contact >= 3
 */

import { daysBetweenISO, getTodayISO } from './invoiceMath.js';

export function computeLeadStatus(lead, todayISO = getTodayISO()) {
  const isClosed = lead.stage === 'WON' || lead.stage === 'LOST';
  const lastContact = lead.last_contact_date ? String(lead.last_contact_date).slice(0, 10) : null;
  const nextFollowUp = lead.next_follow_up_date ? String(lead.next_follow_up_date).slice(0, 10) : null;

  const daysSinceContact = lastContact ? Math.max(0, daysBetweenISO(lastContact, todayISO)) : 99;
  const isOverdueDate = Boolean(nextFollowUp && nextFollowUp <= todayISO);
  const isStale = daysSinceContact >= 3;
  const isFollowUpDue = !isClosed && (isOverdueDate || isStale);

  let reason = null;
  if (isFollowUpDue) {
    if (nextFollowUp && nextFollowUp < todayISO) reason = `Follow-up overdue (${daysBetweenISO(nextFollowUp, todayISO)}d)`;
    else if (nextFollowUp === todayISO) reason = 'Follow-up scheduled today';
    else if (isStale) reason = `${daysSinceContact} days since last contact`;
  }

  return {
    is_closed: isClosed,
    is_follow_up_due: isFollowUpDue,
    days_since_contact: lastContact ? daysSinceContact : null,
    due_reason: reason,
  };
}

/**
 * Computes KPI strip for Leads: Total, Follow Up Today/Overdue, Contacted, Revenue at Risk.
 * Matches PRD worked example:
 *   Lead A (due today), Lead B (5d since contact), Lead C (contacted today, due +4d)
 *   -> Total 3, Follow Up Today 2, Contacted 1
 *   Marking Lead A contacted today flips to -> 1 due / 2 contacted.
 */
export function summarizeLeads(leads = [], todayISO = getTodayISO()) {
  const active = leads.filter((l) => !l.archived_at);
  let followUpDueCount = 0;
  let contactedHealthyCount = 0;
  let wonCount = 0;
  let lostCount = 0;
  let revenueAtRisk = 0;
  let pipelineValue = 0;

  for (const lead of active) {
    const meta = computeLeadStatus(lead, todayISO);
    const val = Number(lead.estimated_value || 0);
    if (lead.stage === 'WON') {
      wonCount += 1;
      continue;
    }
    if (lead.stage === 'LOST') {
      lostCount += 1;
      continue;
    }
    pipelineValue += val;
    if (meta.is_follow_up_due) {
      followUpDueCount += 1;
      revenueAtRisk += val;
    } else if (lead.last_contact_date) {
      contactedHealthyCount += 1;
    }
  }

  return {
    total_leads: active.length,
    follow_up_due_count: followUpDueCount,
    contacted_count: contactedHealthyCount,
    won_count: wonCount,
    lost_count: lostCount,
    revenue_at_risk: Number(revenueAtRisk.toFixed(2)),
    pipeline_value: Number(pipelineValue.toFixed(2)),
  };
}
