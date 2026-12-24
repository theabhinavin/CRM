import type { BootstrapPayload } from './api';
import type { CorporateRateContract } from '../types';
import { formatInr } from './crmLogic';

const additionalContracts: CorporateRateContract[] = [
  ['Kalpataru', 'KAL', 1760000, 3490000],
  ['J. Kumar', 'JK', 1780000, 3510000],
].map(([name, code, hoist, lift]) => ({
  id: String(code), accountName: String(name), aliases: code === 'JK' ? ['J Kumar', 'JKumar'] : [],
  contractCode: 'DEMO-' + code, validUntil: '2027-03-31', maxDiscountPct: 2,
  approverRole: 'super_admin', active: true, notes: 'Sample national agreement',
  lockedRates: { 'SPM 100V': Number(hoist), 'SFL 150': Number(lift) },
}));

const inquiries = [
  ['IndiaMART', 'Raj Infra', 'Raj Gupta', 'Lucknow', 'Need hoist for 12 floors', 'Confirm project budget', 56],
  ['IndiaMART', 'Shree Buildtech', 'Nisha Shah', 'Surat', 'Need mast bolt under ₹500', 'Low budget / spare query', 93],
  ['IndiaMART', 'J. Kumar Infraprojects', 'Aman Rao', 'Pune', 'Fire lift for new tower', 'Confirm shaft dimensions', 61],
  ['WhatsApp', 'Navi Buildworks', 'V. Rao', 'Mumbai', 'Need a hoist for a new project', 'Confirm capacity', 54],
  ['Website', 'Metro Civil', 'R. Jain', 'Delhi', 'Looking for openings in sales', 'Recruitment enquiry', 98],
] as const;

export function withDemoData(data: BootstrapPayload): BootstrapPayload {
  const samples = inquiries.map(([source, companyName, contactName, city, message, flagReason, confidenceScore], index) => ({
    id: 'sample-' + index, source, companyName, contactName, city,
    message, phone: '+91 90000 1200' + index, confidenceScore, flagReason, signals: [flagReason],
    divisionGuess: index === 2 ? 'Fire Evacuation Lifts' as const : 'Construction Machinery' as const,
    status: 'Quarantined' as const, receivedAt: '2026-12-20T10:00:00',
  })).filter(q => !localStorage.getItem('spartan.' + q.id) && !data.leads.some(l => l.phone === q.phone));

  return {
    ...data,
    corporateContracts: [...(data.corporateContracts ?? []), ...additionalContracts],
    quarantinedLeads: [...(data.quarantinedLeads ?? []), ...samples],
    notifications: data.notifications.map(n => {
      const order = data.orders.find(o => n.recipientAgentId && n.message.includes(o.orderNumber));
      if (!order) return n;
      const balance = Math.max(0, order.totalValueInr - order.paidAmountInr);
      return { ...n, message: order.customerName + ' · ' + n.message + ' Pending ' + formatInr(balance) };
    }),
  };
}
