import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatInr,
  formatDuration,
  calculateQuotationTotals,
  findDuplicateLeads,
  buildCsv,
  filterProducts,
  screenIndiaMartEnquiry,
  calculateLiftSpec,
  checkCorporateRateLock,
  getProductDivision,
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

test('screenIndiaMartEnquiry quarantines junk enquiries and approves genuine industrial leads', () => {
  const junk = screenIndiaMartEnquiry({
    companyName: 'Sharma Residence',
    contactName: 'Ramesh',
    phone: '9820112233',
    message: 'Need small home lift repair for villa bungalow urgently',
  });
  assert.equal(junk.isJunk, true);

  const spamJob = screenIndiaMartEnquiry({
    companyName: 'Fresh Grad',
    contactName: 'Kiran',
    phone: '9988',
    message: 'Looking for mechanical engineer job vacancy sending resume',
  });
  assert.equal(spamJob.isJunk, true);

  const validFireLift = screenIndiaMartEnquiry({
    companyName: 'K Raheja Corp',
    contactName: 'Suresh Menon',
    phone: '+91 98200 44556',
    message: 'Need 2 units SFL 150 Fire Evacuation Lift for 42-floor commercial tower BOQ with Fire NOC',
  });
  assert.equal(validFireLift.isJunk, false);
  assert.equal(validFireLift.divisionGuess, 'Fire Evacuation Lifts');
});

test('calculateLiftSpec sizes Fire Evacuation Lifts and Construction Hoists accurately', () => {
  const fireSpec = calculateLiftSpec({
    division: 'Fire Evacuation Lifts',
    buildingHeightM: 120,
    floors: 38,
    payloadKg: 1500,
  });
  assert.equal(fireSpec.recommendedModel, 'SFL 150');
  assert.equal(fireSpec.mastSectionsNeeded, 80);
  assert.ok(fireSpec.estimatedTotalInr > 3650000);

  const hoistHigh = calculateLiftSpec({
    division: 'Construction Machinery',
    buildingHeightM: 180,
    floors: 56,
    payloadKg: 2000,
    twinCage: true,
  });
  assert.equal(hoistHigh.recommendedModel, 'SPM 200-200L');
  assert.equal(hoistHigh.mastSectionsNeeded, 120);
});

test('checkCorporateRateLock flags discount cap breaches and below-contract pricing for L&T/Tata', () => {
  const contracts = [
    {
      id: 'cc-lt',
      accountName: 'L&T Construction',
      aliases: ['Larsen', 'L&T'],
      contractCode: 'SEI-RC-LT-2026',
      validUntil: '2027-03-31',
      maxDiscountPct: 2,
      approverRole: 'super_admin' as const,
      lockedRates: { 'SPM 100V': 1790000 },
      notes: 'Master rate agreement',
      active: true,
    },
  ];

  const clean = checkCorporateRateLock(contracts, 'L&T Construction Ltd', [
    { model: 'SPM 100V', unitPriceInr: 1850000, discountPct: 2 },
  ]);
  assert.equal(clean.requiresApproval, false);

  const breach = checkCorporateRateLock(contracts, 'Larsen & Toubro Heavy Civil', [
    { model: 'SPM 100V', unitPriceInr: 1700000, discountPct: 5 },
  ]);
  assert.equal(breach.requiresApproval, true);
  assert.equal(breach.violations.length, 2);
  assert.equal(getProductDivision({ category: 'Fire Evacuation Lifts' }), 'Fire Evacuation Lifts');
  assert.equal(getProductDivision({ category: 'Bar Bending Machines' }), 'Construction Machinery');
});
