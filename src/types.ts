export type RoleKey =
  | 'super_admin'
  | 'management'
  | 'branch_manager'
  | 'sales_manager'
  | 'sales_executive'
  | 'service_manager'
  | 'service_technician'
  | 'dealer'
  | 'customer';

export type DivisionKey = 'Construction Machinery' | 'Fire Evacuation Lifts';
export type DivisionFilter = 'All Divisions' | DivisionKey;
export type PaymentSyncStatus = 'Paid' | 'Partial' | 'Pending' | 'Overdue';

export type ModuleKey =
  | 'dashboard'
  | 'leads'
  | 'customers'
  | 'products'
  | 'quotations'
  | 'orders'
  | 'calls'
  | 'service'
  | 'machines'
  | 'inventory'
  | 'team'
  | 'reports'
  | 'spartan-ai'
  | 'portal'
  | 'admin';

export interface RoleDefinition {
  key: RoleKey;
  label: string;
  description: string;
  scope: 'org' | 'branch' | 'assigned' | 'dealer' | 'customer';
  permissions: {
    module: ModuleKey;
    view: boolean;
    create: boolean;
    edit: boolean;
    approve: boolean;
    export: boolean;
    delete: boolean;
  }[];
}

export interface Branch {
  id: string;
  name: string;
  city: string;
  state: string;
  region: 'West' | 'North' | 'South' | 'East';
  address: string;
  phone: string;
  isPlant?: boolean;
}

export interface Employee {
  division?: DivisionKey;
  id: string;
  name: string;
  email: string;
  phone: string;
  role: RoleKey;
  designation: string;
  department: 'Executive' | 'Sales' | 'Service' | 'Operations' | 'Channel';
  branchId: string;
  monthlyTargetInr: number;
  status: 'Active' | 'On Field' | 'Inactive';
  visitsThisMonth: number;
  lastCheckIn?: {
    location: string;
    timestamp: string;
    consentVerified: boolean;
  };
  linkedCustomerId?: string;
  linkedDealerId?: string;
}

export interface CustomerContact {
  id: string;
  name: string;
  designation: string;
  phone: string;
  email: string;
  isDecisionMaker: boolean;
}

export interface Customer {
  contractRate?: number;
  id: string;
  companyName: string;
  type: 'Company' | 'Individual';
  gstin: string;
  industrySegment: string;
  branchId: string;
  region: 'West' | 'North' | 'South' | 'East';
  billingAddress: string;
  shippingAddress: string;
  siteLocations: string[];
  contacts: CustomerContact[];
  assignedAgentId: string;
  productInterests: string[];
  totalPurchasedInr: number;
  outstandingPaymentInr: number;
  createdAt: string;
  consolidatedInsights?: {
    summary: string;
    lastUpdated: string;
    facts: ExtractedFact[];
  };
}

export type LeadSource =
  | 'Website'
  | 'WhatsApp'
  | 'Phone'
  | 'Email'
  | 'IndiaMART'
  | 'Dealer Referral'
  | 'Exhibition'
  | 'Manual';

export type LeadTemp = 'Hot' | 'Warm' | 'Cold';

export type AiLeadScore =
  | 'High Intent'
  | 'Medium Intent'
  | 'Low Intent'
  | 'Unqualified'
  | 'Dormant'
  | 'Converted';

export interface ActivityEvent {
  id: string;
  entityType: 'lead' | 'customer' | 'quotation' | 'order' | 'service';
  entityId: string;
  type: 'Note' | 'Call' | 'Email' | 'WhatsApp' | 'Visit' | 'Quotation' | 'Status' | 'AI';
  summary: string;
  authorId: string;
  timestamp: string;
}

export interface FollowUp {
  id: string;
  leadId?: string;
  customerId?: string;
  assignedAgentId: string;
  title: string;
  dueDate: string;
  channel: 'Phone' | 'WhatsApp' | 'Site Visit' | 'Email';
  status: 'Pending' | 'Completed' | 'Overdue';
  notes: string;
  createdByAi?: boolean;
}

export interface Lead {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  email: string;
  city: string;
  branchId: string;
  region: 'West' | 'North' | 'South' | 'East';
  source: LeadSource;
  priority: 'Urgent' | 'High' | 'Normal';
  temperature: LeadTemp;
  aiScore: AiLeadScore;
  aiScoreReason: string;
  aiScoreReviewedBy?: string;
  status: 'New' | 'Contacted' | 'Qualified' | 'Quotation Sent' | 'Negotiation' | 'Converted' | 'Lost';
  assignedAgentId: string;
  productIds: string[];
  estimatedValueInr: number;
  requirementSummary: string;
  nextFollowUpDate?: string;
  convertedCustomerId?: string;
  division?: DivisionKey;
  divisionDetails?: {
    buildingFloors?: number;
    fireShaftSize?: string;
    nbcOccupancy?: string;
    mastHeightM?: number;
    slabAreaSqFt?: number;
    rebarDiaMm?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export type ProductCategory =
  | 'Passenger & Material Hoists'
  | 'Bar Bending Machines'
  | 'Bar Cutting Machines'
  | 'Rope Suspended Platforms'
  | 'Fire Evacuation Lifts'
  | 'Concrete Placer Booms'
  | 'Multifunctional Hoists'
  | 'Spiral Bending Machines'
  | 'Stirrup Bending Machines'
  | 'Scrap Bar Straightening';

export interface ProductSpec {
  label: string;
  value: string;
}

export interface Product {
  quoteSetup?: { shafts: number; erection: number };
  id: string;
  model: string;
  name: string;
  category: ProductCategory;
  shortTagline: string;
  capacity: string;
  basePriceInr: number;
  dealerPriceInr: number;
  hsnCode: string;
  availability: 'In Stock' | 'Made to Order' | 'Low Stock';
  leadTimeDays: number;
  imageUrl: string | null;
  imageSourceLabel: string;
  schematicKey?: 'hoist' | 'spiral' | 'stirrup' | 'straightener';
  galleryNotes: string[];
  applications: string[];
  specs: ProductSpec[];
  accessories: string[];
  relatedSpareIds: string[];
  brochureName: string;
  specSourceUrl: string;
  division?: DivisionKey;
  active: boolean;
}

export interface QuotationItem {
  productId: string;
  model: string;
  name: string;
  imageUrl: string | null;
  quantity: number;
  unitPriceInr: number;
  discountPct: number;
  specHighlight: string;
}

export interface Quotation {
  id: string;
  quoteNumber: string;
  revision: number;
  customerId?: string;
  customerName: string;
  customerGstin?: string;
  leadId?: string;
  branchId: string;
  assignedAgentId: string;
  status: 'Draft' | 'Pending Approval' | 'Approved' | 'Sent' | 'Accepted' | 'Rejected' | 'Expired';
  items: QuotationItem[];
  subtotalInr: number;
  discountInr: number;
  freightInr: number;
  installationInr: number;
  gstPct: number;
  gstInr: number;
  grandTotalInr: number;
  validUntil: string;
  terms: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  approvalBy?: string;
  division?: DivisionKey;
  rateLockContractId?: string;
  rateLockBreach?: boolean;
  rateLockReason?: string;
}

export type OrderStage =
  | 'Order Confirmation'
  | 'Production'
  | 'Dispatch'
  | 'Delivery'
  | 'Installation'
  | 'Completed';

export interface OrderPayment {
  id: string;
  date: string;
  amountInr: number;
  mode: 'NEFT/RTGS' | 'Cheque' | 'LC' | 'UPI';
  reference: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  poNumber: string;
  quotationId?: string;
  customerId: string;
  customerName: string;
  branchId: string;
  region: 'West' | 'North' | 'South' | 'East';
  assignedAgentId: string;
  dealerId?: string;
  items: { productId: string; model: string; name: string; quantity: number; unitPriceInr: number }[];
  totalValueInr: number;
  paidAmountInr: number;
  payments: OrderPayment[];
  stage: OrderStage;
  siteLocation: string;
  dispatchDate?: string;
  expectedDeliveryDate: string;
  orderDate: string;
  monthKey: string; // e.g. '2026-12'
  division?: DivisionKey;
  paymentStatus?: PaymentSyncStatus;
  tallyVoucherNo?: string;
  dueDate?: string;
  lastTallySyncAt?: string;
}

export interface Machine {
  id: string;
  serialNumber: string;
  productId: string;
  model: string;
  category: ProductCategory;
  customerId: string;
  customerName: string;
  orderId?: string;
  siteLocation: string;
  branchId: string;
  installationDate: string;
  warrantyStart: string;
  warrantyEnd: string;
  amcStatus: 'Active' | 'Expiring Soon' | 'Expired' | 'None';
  amcContractNumber?: string;
  amcAnnualValueInr?: number;
  amcEndDate?: string;
  nextMaintenanceDate: string;
  healthStatus: 'Operational' | 'Under Service' | 'Inspection Due';
  transferHistory: { date: string; fromSite: string; toSite: string; note: string }[];
}

export interface ServiceTicket {
  id: string;
  ticketNumber: string;
  machineId: string;
  serialNumber: string;
  model: string;
  customerId: string;
  customerName: string;
  branchId: string;
  priority: 'Critical' | 'High' | 'Medium' | 'Low';
  issueType: 'Breakdown' | 'Preventive Maintenance' | 'Installation' | 'Commissioning' | 'Spare Request';
  description: string;
  status: 'Open' | 'Assigned' | 'On-Site Visit' | 'Parts Pending' | 'Resolved' | 'Closed';
  assignedTechnicianId?: string;
  slaDueAt: string;
  createdAt: string;
  resolvedAt?: string;
  resolutionNotes?: string;
  sparePartsUsed: { spareId: string; name: string; quantity: number }[];
  customerFeedback?: { rating: number; comment: string };
}

export interface SparePart {
  id: string;
  sku: string;
  name: string;
  category: string;
  compatibleModels: string[];
  warehouse: string;
  branchId: string;
  stockQty: number;
  minStockQty: number;
  unitPriceInr: number;
  lastMovement: string;
}

export interface Dealer {
  id: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
  region: 'West' | 'North' | 'South' | 'East';
  territory: string;
  verificationStatus: 'Verified' | 'Pending Review' | 'Suspended';
  commissionPct: number;
  annualTargetInr: number;
  achievedSalesInr: number;
  activeEnquiries: number;
  discountTierPct: number;
}

export interface TranscriptSegment {
  id: string;
  speaker: 'Agent' | 'Customer';
  speakerName: string;
  startSec: number;
  endSec: number;
  language: 'en' | 'hi' | 'hinglish';
  text: string;
}

export interface ExtractedFact {
  field:
    | 'Company'
    | 'Product Interest'
    | 'Capacity'
    | 'Quantity'
    | 'Budget'
    | 'Delivery Timeline'
    | 'Site Location'
    | 'Decision Maker'
    | 'Competitor'
    | 'Objection'
    | 'Follow-up Commitment'
    | 'Installation Requirement';
  value: string;
  callId: string;
  timestampSec: number;
  excerpt: string;
}

export interface CallRecord {
  id: string;
  direction: 'Outgoing' | 'Incoming';
  leadId?: string;
  customerId?: string;
  companyName: string;
  contactName: string;
  phoneNumber: string;
  agentId: string;
  branchId: string;
  dateTime: string;
  durationSec: number;
  status: 'Connected' | 'Missed' | 'Voicemail' | 'No Answer';
  consentRecorded: boolean;
  language: 'Hindi' | 'English' | 'Hinglish';
  recordingLabel: string;
  hasUploadedAudio?: boolean;
  aiClassification: AiLeadScore;
  aiSummary: string;
  nextActions: string[];
  extractedFacts: ExtractedFact[];
  transcript: TranscriptSegment[];
  communicationQualityNotes?: string;
  productKnowledgeNote?: string;
  isLiveAnalyzed?: boolean;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: RoleKey;
  action: string;
  module: ModuleKey;
  target: string;
  details: string;
}

export interface CrmNotification {
  id: string;
  title: string;
  message: string;
  module: ModuleKey;
  severity: 'info' | 'warning' | 'critical';
  timestamp: string;
  read: boolean;
  recipientAgentId?: string;
  division?: DivisionKey;
}

export interface TallySyncEntry {
  id: string;
  orderId: string;
  orderNumber: string;
  customerName: string;
  assignedAgentId: string;
  voucherNumber: string;
  ledgerName: string;
  amountInr: number;
  paymentStatus: PaymentSyncStatus;
  dueDate?: string;
  syncedBy: string;
  syncedAt: string;
  notes?: string;
}

export interface JunkLeadEntry {
  id: string;
  source: 'IndiaMART' | 'Website' | 'WhatsApp';
  companyName: string;
  contactName: string;
  phone: string;
  city: string;
  message: string;
  divisionGuess: DivisionKey;
  confidenceScore: number;
  flagReason: string;
  signals: string[];
  status: 'Quarantined' | 'Approved' | 'Discarded';
  receivedAt: string;
}

export interface CorporateRateContract {
  id: string;
  accountName: string;
  aliases: string[];
  contractCode: string;
  validUntil: string;
  maxDiscountPct: number;
  approverRole: 'super_admin' | 'management';
  lockedRates: Record<string, number>; // product model -> locked ex-GST unit price
  notes: string;
  active: boolean;
}

export interface CrmDatabase {
  branches: Branch[];
  roles: RoleDefinition[];
  employees: Employee[];
  customers: Customer[];
  leads: Lead[];
  followUps: FollowUp[];
  activities: ActivityEvent[];
  products: Product[];
  quotations: Quotation[];
  orders: Order[];
  machines: Machine[];
  serviceTickets: ServiceTicket[];
  spareParts: SparePart[];
  dealers: Dealer[];
  calls: CallRecord[];
  auditLogs: AuditLog[];
  notifications: CrmNotification[];
  tallySyncLogs?: TallySyncEntry[];
  quarantinedLeads?: JunkLeadEntry[];
  corporateContracts?: CorporateRateContract[];
}

export interface DashboardMetrics {
  totalRevenueInr: number;
  monthlySalesInr: number;
  previousMonthSalesInr: number;
  monthOverMonthPct: number;
  yearlySalesInr: number;
  totalLeads: number;
  newEnquiries: number;
  qualifiedLeads: number;
  highIntentLeads: number;
  conversionRatePct: number;
  pendingQuotationsCount: number;
  pendingQuotationsValueInr: number;
  confirmedOrdersCount: number;
  outstandingPaymentsInr: number;
  openServiceTickets: number;
  criticalServiceTickets: number;
  amcRenewalsDue: number;
  amcContractValueInr: number;
  totalInstallations: number;
  lowStockParts: number;
}
