/** Contratos da API (mesmos nomes de campos que o backend devolve). */

export type TransactionType = 'income' | 'expense';
export type TransactionStatus = 'paid' | 'pending';

export interface Transaction {
  id: number;
  type: TransactionType;
  description: string;
  category: string | null;
  amountCents: number;
  occurredOn: string;
  monthRef: string;
  status: TransactionStatus;
  isFixed: boolean;
  fixedGroupId: number | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  pendingSync?: boolean;
  outboxId?: string;
}

export interface TransactionsResponse {
  month: string | null;
  items: Transaction[];
  summary: {
    incomeCents: number;
    expenseCents: number;
    balanceCents: number;
    count: number;
  };
}

export interface Card {
  id: number;
  name: string;
  brand: string | null;
  color: string;
  closingDay: number;
  dueDay: number;
  creditLimitCents: number | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Installment {
  id: number;
  purchaseId: number;
  cardId: number;
  installmentNumber: number;
  installmentsTotal: number;
  amountCents: number;
  billingMonth: string;
  dueOn: string;
  status: TransactionStatus;
  pendingSync?: boolean;
  outboxId?: string;
}

export interface StatementItem extends Installment {
  description: string;
  category: string | null;
  purchasedOn: string;
  purchaseTotalCents: number;
}

export interface Statement {
  month: string;
  items: StatementItem[];
  totals: {
    totalCents: number;
    paidCents: number;
    pendingCents: number;
    entries: number;
  };
}

export type BillingReason = 'closing_day' | 'current_month' | 'manual_override';

export interface CreatePurchaseResponse {
  purchase: {
    id: number;
    cardId: number;
    description: string;
    category: string | null;
    purchasedOn: string;
    firstBillingMonth: string;
    totalCents: number;
    installmentsCount: number;
  };
  installments: Installment[];
  billing: {
    firstBillingMonth: string;
    automatic: boolean;
    reason: BillingReason;
  };
  pendingSync?: boolean;
  outboxId?: string;
}

export interface CsvPreviewItem {
  rowNumber: number;
  purchasedOn: string;
  description: string;
  totalCents: number;
  installmentsCount: number;
  currentInstallment: number;
  importHash: string;
  alreadyImported: boolean;
  suggestedCategory: string | null;
}

export interface CsvPreviewResponse {
  items: CsvPreviewItem[];
  skippedLines: number;
}

export interface CsvConfirmResponse {
  created: number;
  skipped: number;
}

export interface ImportFixedResponse {
  fromMonth: string;
  toMonth: string;
  created: number;
  skipped: number;
  items: Transaction[];
}

export interface CardReport {
  cardId: number;
  name: string;
  brand: string | null;
  color: string;
  totalCents: number;
  paidCents: number;
  pendingCents: number;
  entries: number;
}

export interface MonthlyReport {
  month: string;
  income: { totalCents: number; entries: number };
  generalExpenses: {
    totalCents: number;
    paidCents: number;
    pendingCents: number;
    entries: number;
  };
  cards: CardReport[];
  cardsTotalCents: number;
  totalOutflowCents: number;
  netBalanceCents: number;
  commitmentPercent: number | null;
}

export interface LoginResponse {
  token: string;
  expiresAt: string;
  ttlHours: number;
}

export interface EvolutionPoint {
  month: string;
  incomeCents: number;
  generalExpenseCents: number;
  cardsExpenseCents: number;
  totalExpenseCents: number;
  netBalanceCents: number;
}

export interface EvolutionReport {
  month: string;
  from: string;
  to: string;
  months: number;
  series: EvolutionPoint[];
}

export interface CategoryItem {
  category: string;
  generalCents: number;
  cardsCents: number;
  totalCents: number;
  percentOfTotal: number;
}

export interface CategoryBreakdown {
  month: string;
  totalCents: number;
  items: CategoryItem[];
}

export type BudgetStatus = 'ok' | 'warning' | 'exceeded';

export interface Budget {
  id: string;
  category: string;
  limitCents: number;
  createdAt: string;
  updatedAt: string;
}

export interface BudgetItem extends Budget {
  spentGeneralCents: number;
  spentCardsCents: number;
  spentTotalCents: number;
  /** Pode ser negativo quando o teto é estourado. */
  remainingCents: number;
  usagePercent: number;
  status: BudgetStatus;
}

export interface BudgetsResponse {
  month: string;
  items: BudgetItem[];
}

export interface UpsertBudgetPayload {
  category: string;
  limitCents: number;
}

export interface IndicatorSeriesPoint {
  date: string;
  valuePercent: number;
}

export interface MarketIndicators {
  source: string;
  updatedAt: string;
  fromCache: boolean;
  stale: boolean;
  selic: {
    annualPercent: number;
    referenceDate: string;
  };
  cdi: {
    dailyPercent: number;
    annualizedPercent: number;
    monthlyLatestPercent: number;
    referenceDate: string;
    monthlySeries: IndicatorSeriesPoint[];
  };
  ipca: {
    accumulated12mPercent: number;
    latestMonthlyPercent: number;
    referenceDate: string;
    monthlySeries: IndicatorSeriesPoint[];
  };
  poupanca: {
    monthlyPercent: number;
    annualizedPercent: number;
    referenceDate: string;
  };
}

export interface FixedIncomeResult {
  totalInvestedCents: number;
  grossFinalCents: number;
  grossProfitCents: number;
  irRatePercent: number;
  irWithheldCents: number;
  netFinalCents: number;
  netProfitCents: number;
  netReturnPercent: number;
  realReturnVsIpcaPercent: number;
  effectiveAnnualRatePercent: number;
}

export interface FiiProjection {
  ticker: string;
  priceCents: number;
  dividendYieldAnnualPercent: number;
  estimatedShares: number;
  totalInvestedCents: number;
  projectedMonthlyIncomeCents: number;
  projectedTotalDividendsCents: number;
}

export interface ComparisonSeriesPoint {
  month: number;
  cdbCents: number;
  lciLcaCents: number;
  tesouroSelicCents: number;
  poupancaCents: number;
  fiiBasketCents: number;
}

export interface SimulationResponse {
  input: {
    initialCents: number;
    monthlyCents: number;
    months: number;
    cdbPercentOfCdi: number;
    lciPercentOfCdi: number;
  };
  indicators: {
    selicAnnualPercent: number;
    cdiAnnualizedPercent: number;
    ipca12mPercent: number;
    poupancaMonthlyPercent: number;
    updatedAt: string;
  };
  results: {
    cdb: FixedIncomeResult;
    lciLca: FixedIncomeResult;
    tesouroSelic: FixedIncomeResult;
    poupanca: FixedIncomeResult;
    fiiBasket: FixedIncomeResult;
    fiiAvgDyPercent: number;
    series: ComparisonSeriesPoint[];
    fiis: FiiProjection[];
    fiiNote: string | null;
  };
}

export interface QuarterlyTrendItem {
  symbol: string;
  label: string;
  category: 'Ações BR' | 'Ações EUA' | 'Cripto' | 'FIIs';
  change3mPercent: number;
}

export interface QuarterlyTrendSummary {
  updatedAt: string;
  fromCache: boolean;
  stale: boolean;
  items: QuarterlyTrendItem[];
}

export interface AdvisorInsight {
  id: number;
  amountCents: number;
  goal: string;
  horizonMonths: number;
  question: string | null;
  agent1Diagnosis: string;
  agentTrend3m: string;
  agent2Strategy: string;
  agent3Review: string;
  debtAlerts: string[];
  vetoedVolatile: boolean;
  safeAmountCents: number;
  modelUsed: string;
  usedLlm: boolean;
  createdAt: string;
  quarterlyTrend?: QuarterlyTrendSummary | null;
  simulations?: {
    cdb100: FixedIncomeResult;
    lci90: FixedIncomeResult;
    poupanca: FixedIncomeResult;
    fiis: FiiProjection[];
  };
}

export interface GlobalIndexQuote {
  symbol: string;
  name: string;
  region: string;
  price: number;
  changePercent: number;
  isOpen: boolean;
  currency: string;
  infoUrl?: string;
  unavailable?: boolean;
}

export interface CryptoQuote {
  rank: number;
  symbol: string;
  name: string;
  priceBrl: number;
  change24hPercent: number;
  buyUrl: string;
}

export interface TesouroSelicInfo {
  name: string;
  maturityDate: string;
  additionalRatePercent: number;
  selicRatePercent: number;
  rateLabel: string;
  unitPriceBrl: number;
  minInvestmentBrl: number;
  url: string;
  estimated: boolean;
}

export interface FiiRadarItem {
  ticker: string;
  segment: string;
  priceBrl: number;
  changePercent: number;
  dividendYieldPercent: number;
  infoUrl: string;
  buyUrl: string;
}

export interface CurrencyQuote {
  code: string;
  name: string;
  symbol: string;
  flag: string;
  bidBrl: number;
  highBrl?: number;
  lowBrl?: number;
  per100Brl?: number;
  changePercent: number;
  updatedAt: string;
}

export interface B3FutureQuote {
  code: 'WIN' | 'IND' | 'WDO' | 'DOL';
  name: string;
  points: number;
  changePercent: number;
  isOpen: boolean;
  actionUrl: string;
}

export interface B3StockQuote {
  rank: number;
  ticker: string;
  name: string;
  priceBrl: number;
  changePercent: number;
  volume: number;
  financialVolumeBrl: number;
  actionUrl: string;
}

export interface UsStockQuote {
  rank: number;
  ticker: string;
  name: string;
  exchange: 'NASDAQ' | 'NYSE';
  indexTag: 'Dow Jones / Nasdaq' | 'Dow Jones / S&P 500' | 'Nasdaq / S&P 500' | 'S&P 500';
  priceUsd: number;
  changePercent: number;
  volume: number;
  financialVolumeUsd: number;
  actionUrl: string;
}

export interface RadarSection<T> {
  data: T;
  updatedAt: string;
  fromCache: boolean;
  stale: boolean;
  error: string | null;
}

export interface MarketRadarResponse {
  updatedAt: string;
  indices: RadarSection<GlobalIndexQuote[]>;
  currencies: RadarSection<CurrencyQuote[]>;
  crypto: RadarSection<CryptoQuote[]>;
  tesouroSelic: RadarSection<TesouroSelicInfo | null>;
  fiis: RadarSection<FiiRadarItem[]>;
  b3Futures: RadarSection<B3FutureQuote[]>;
  b3TopStocks: RadarSection<B3StockQuote[]>;
  usTopStocks: RadarSection<UsStockQuote[]>;
}

export type NewsCategory =
  | 'economia-br'
  | 'mundo-geopolitica'
  | 'tecnologia'
  | 'lancamentos-games';

export interface NewsItem {
  id: string;
  title: string;
  summary: string;
  source: string;
  category: NewsCategory;
  publishedAt: string;
  url: string;
}

export interface NewsFeedResponse {
  featured: NewsItem | null;
  items: NewsItem[];
  updatedAt: string;
  fromCache: boolean;
  stale: boolean;
}

export interface WeeklyNewsBriefing {
  headlineSummary: string;
  economySection: string;
  worldGeoHealthSection: string;
  techSection: string;
  launchesGamesSection: string;
  generatedAt: string;
  modelUsed: string;
  usedLlm: boolean;
  fromCache: boolean;
}

export interface WebSearchResult {
  title: string;
  snippet: string;
  source: string;
  url: string;
  publishedAt?: string;
}

export type CopilotRole = 'user' | 'assistant';

export interface CopilotMessage {
  id: number;
  role: CopilotRole;
  content: string;
  createdAt: string;
  webSources?: WebSearchResult[];
}

export interface CopilotHistoryResponse {
  messages: CopilotMessage[];
}

export interface CopilotChatResponse {
  userMessage: CopilotMessage;
  assistantMessage: CopilotMessage;
  modelUsed: string;
  webSources?: WebSearchResult[];
  searchQuery?: string;
}

export type DailyPaymentMethod = 'pix' | 'dinheiro' | 'debito' | 'credito';

export interface DailyExpenseItem {
  id: string;
  expenseDate: string;
  description: string;
  amountCents: number;
  paymentMethod: DailyPaymentMethod;
  cardId: string | null;
  cardName: string | null;
  checked: boolean;
  consolidatedAt: string | null;
  consolidatedTarget: string | null;
  createdAt: string;
}

export interface DailyExpensesTodayResponse {
  today: string;
  items: DailyExpenseItem[];
  totalTodayCents: number;
  recentConsolidated: DailyExpenseItem[];
}

export interface CreateDailyExpensePayload {
  description: string;
  amountCents: number;
  paymentMethod: DailyPaymentMethod;
  cardId?: string | null;
}

export interface ConsolidateDailyExpensesResponse {
  consolidatedCount: number;
  targets: string[];
}
