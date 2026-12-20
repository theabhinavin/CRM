import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatInr,
  formatDuration,
  calculateQuotationTotals,
  findDuplicateLeads,
  buildCsv,
  filterProducts,
} from './crmLogic';
import type { Lead, Product } from '../types';

test('formatInr formats standard and compact Indian rupee amounts accurately', () => {
  assert.equal(formatInr(4200000, true), '₹42 L');
  assert.equal(formatInr(12500000, true), '₹1.25 Cr');
  assert.equal(formatInr(0, false), '₹0');
  assert.equal(formatInr(1500000, false), '₹15,00,000');
});

test('formatDuration outputs mm:ss correctly', () => {
  assert.equal(formatDuration(0), '0:00');
  assert.equal(formatDuration(185), '3:05');
  assert.equal(formatDuration(64), '1:04');
});

test('calculateQuotationTotals computes subtotal, discount, freight, installation, and GST 18%', () => {
  const totals = calculateQuotationTotals({
    items: [
      {
        productId: 'p1',
        model: 'SPM 100V',
        name: 'Single Cage Hoist',
        imageUrl: null,
        quantity: 2,
        unitPriceInr: 1000000,
        discountPct: 5,
        specHighlight: '1.0T / 100m',
      },
    ],
    freightInr: 50000,
    installationInr: 50000,
    gstPct: 18,
  });

  assert.equal(totals.subtotalInr, 2000000);
  assert.equal(totals.discountInr, 100000);
  assert.equal(totals.taxableInr, 2000000);
  assert.equal(totals.gstInr, 360000);
  assert.equal(totals.grandTotalInr, 2360000);
});

test('findDuplicateLeads detects phone, email, and company matches', () => {
  const existing: Lead[] = [
    {
      id: 'l1',
      companyName: 'ABC Construction Ltd.',
      contactName: 'Ankur Mehta',
      phone: '+91 98201 11223',
      email: 'ankur@abcconstruction.in',
      city: 'Mumbai',
      branchId: 'b-mum',
      region: 'West',
      source: 'Website',
      priority: 'High',
      temperature: 'Hot',
      aiScore: 'High Intent',
      aiScoreReason: 'Asked for quote',
      status: 'Qualified',
      assignedAgentId: 'emp-amit',
      productIds: ['p-spm100v'],
      estimatedValueInr: 2200000,
      requirementSummary: 'Hoist',
      createdAt: '2026-12-01',
      updatedAt: '2026-12-10',
    },
  ];

  assert.equal(findDuplicateLeads(existing, { phone: '9820111223' }).length, 1);
  assert.equal(findDuplicateLeads(existing, { email: 'ANKUR@abcconstruction.in' }).length, 1);
  assert.equal(findDuplicateLeads(existing, { companyName: 'abc construction ltd.' }).length, 1);
  assert.equal(findDuplicateLeads(existing, { phone: '9811199999', companyName: 'Fresh Infra' }).length, 0);
  assert.equal(findDuplicateLeads(existing, { phone: '9820111223' }, 'l1').length, 0);
});

test('buildCsv escapes quotes and commas cleanly', () => {
  const csv = buildCsv(['Company', 'Notes'], [['ABC, Ltd.', 'Needs "twin cage"']]);
  assert.equal(csv, 'Company,Notes\n"ABC, Ltd.","Needs ""twin cage"""');
});

test('filterProducts filters by category and text search', () => {
  const products: Product[] = [
    {
      id: 'p1',
      model: 'SBM 42',
      name: 'Bar Bending Machine',
      category: 'Bar Bending Machines',
      shortTagline: 'Gladiator',
      capacity: '42mm',
      basePriceInr: 185000,
      dealerPriceInr: 162000,
      hsnCode: '8462',
      availability: 'In Stock',
      leadTimeDays: 5,
      imageUrl: null,
      imageSourceLabel: 'Pending',
      galleryNotes: [],
      applications: ['Metro', 'High-rise'],
      specs: [],
      accessories: [],
      relatedSpareIds: [],
      brochureName: 'SBM42.pdf',
      specSourceUrl: 'https://spartanindia.com',
      active: true,
    },
  ];

  assert.equal(filterProducts(products, 'sbm', 'All').length, 1);
  assert.equal(filterProducts(products, '', 'Passenger & Material Hoists').length, 0);
  assert.equal(filterProducts(products, 'metro', 'Bar Bending Machines').length, 1);
});
