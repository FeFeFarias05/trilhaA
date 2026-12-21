export interface CategorySeed {
  categoryCode: string;
  categoryName: string;
  slaTargetPct: string;
  residualPeriodDays: number;
}

export interface MovementSeed {
  doc: string;
  issueDate: string;
  qty: string;
  unitPrice: string;
  serviceDate?: string;
  measuredQuantity?: string;
  sla?: string;
  reversal?: true;
  measurementRef?: string;
}

export interface AttachmentSeed {
  attachmentId: string;
  documentType: string;
  fileName: string;
  uploadDate: string;
  text: string;
}

export interface AiEventSeed {
  type: 'SUSPENSION' | 'EARLY_TERMINATION';
  startDate: string | null;
  endDate: string;
  status: 'SUGGESTED' | 'APPROVED';
  excerpt: string;
}

export interface ContractSeed {
  contractCode: string;
  categoryCode: string;
  regionCode: string;
  start: string;
  end: string;
  extension?: string;
  ceiling: string;
  addendum1?: string;
  notes: string | null;
  prices: { amount: string; start: string }[];
  movements: MovementSeed[];
  attachment?: AttachmentSeed;
  aiEvent?: AiEventSeed;
}

export const CATEGORIES: CategorySeed[] = [
  { categoryCode: 'LIMP', categoryName: 'Limpeza', slaTargetPct: '98', residualPeriodDays: 90 },
  { categoryCode: 'ELET', categoryName: 'Manutenção elétrica', slaTargetPct: '95', residualPeriodDays: 90 },
  { categoryCode: 'VIGI', categoryName: 'Vigilância', slaTargetPct: '98', residualPeriodDays: 60 },
];

const YEAR = { start: '01/01/2026', end: '31/12/2026' };
const LOOSE_CEILING = '500000';

const SUSPENSION_EXCERPT =
  'Ficam suspensos os serviços de vigilância de 10/03/2026 a 20/03/2026, sem execução nem faturamento no período.';
const CUTOFF_EXCERPT =
  'O contrato fica encerrado antecipadamente em 30/06/2026, admitido o faturamento residual dos serviços executados até essa data.';
const BOILERPLATE =
  'As partes elegem o foro da comarca da sede da contratante para dirimir quaisquer controvérsias oriundas deste instrumento, ' +
  'observadas as disposições legais aplicáveis e os princípios da boa-fé objetiva.';

const addendumDoc = (code: string, type: string, excerpt: string): AttachmentSeed => ({
  attachmentId: `GED-${code}-01`,
  documentType: type,
  fileName: `${code.toLowerCase()}-${type.toLowerCase()}.pdf`,
  uploadDate: '01/03/2026',
  text: `Termo firmado entre as partes do contrato ${code}. ${excerpt} Permanecem inalteradas as demais cláusulas.`,
});

export const CONTRACTS: ContractSeed[] = [
  {
    contractCode: 'C-001',
    categoryCode: 'LIMP',
    regionCode: 'Sul',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: null,
    prices: [{ amount: '10', start: '01/01/2026' }],
    movements: [
      { doc: 'MIRO-C001-01', serviceDate: '15/01/2026', issueDate: '05/02/2026', qty: '1000', unitPrice: '10' },
      { doc: 'MIRO-C001-02', serviceDate: '15/02/2026', issueDate: '05/03/2026', qty: '1000', unitPrice: '10' },
      { doc: 'MIRO-C001-03', serviceDate: '15/03/2026', issueDate: '05/04/2026', qty: '1000', unitPrice: '10' },
      { doc: 'MIRO-C001-04', serviceDate: '15/04/2026', issueDate: '05/05/2026', qty: '1000', unitPrice: '10' },
      { doc: 'MIRO-C001-05', serviceDate: '15/05/2026', issueDate: '05/06/2026', qty: '1000', unitPrice: '10' },
      { doc: 'MIRO-C001-06', serviceDate: '15/06/2026', issueDate: '05/07/2026', qty: '1000', unitPrice: '10' },
    ],
  },
  {
    contractCode: 'C-002',
    categoryCode: 'LIMP',
    regionCode: 'Sul',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: 'Reajuste de preço da LPU para R$ 11,00 a partir de 01/05/2026.',
    prices: [
      { amount: '10', start: '01/01/2026' },
      { amount: '11', start: '01/05/2026' },
    ],
    movements: [
      { doc: 'MIRO-C002-01', serviceDate: '10/02/2026', issueDate: '01/03/2026', qty: '500', unitPrice: '10' },
      { doc: 'MIRO-C002-02', serviceDate: '10/03/2026', issueDate: '01/04/2026', qty: '500', unitPrice: '10' },
      { doc: 'MIRO-C002-03', serviceDate: '15/04/2026', issueDate: '10/05/2026', qty: '500', unitPrice: '11' },
      { doc: 'MIRO-C002-04', serviceDate: '15/05/2026', issueDate: '10/06/2026', qty: '500', unitPrice: '11' },
    ],
  },
  {
    contractCode: 'C-003',
    categoryCode: 'LIMP',
    regionCode: 'Nordeste',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: null,
    prices: [{ amount: '100', start: '01/01/2026' }],
    movements: [
      {
        doc: 'MIRO-C003-01',
        serviceDate: '10/03/2026',
        issueDate: '01/04/2026',
        qty: '100',
        measuredQuantity: '100',
        sla: '93',
        unitPrice: '100',
      },
      {
        doc: 'MIRO-C003-02',
        serviceDate: '10/04/2026',
        issueDate: '01/05/2026',
        qty: '90',
        measuredQuantity: '100',
        sla: '93',
        unitPrice: '100',
      },
      {
        doc: 'MIRO-C003-03',
        serviceDate: '10/05/2026',
        issueDate: '01/06/2026',
        qty: '94.8981',
        measuredQuantity: '100',
        sla: '93',
        unitPrice: '100',
      },
    ],
  },
  {
    contractCode: 'C-004',
    categoryCode: 'ELET',
    regionCode: 'Sudeste',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: null,
    prices: [{ amount: '50', start: '01/01/2026' }],
    movements: [
      {
        doc: 'MIRO-C004-01',
        serviceDate: '20/01/2026',
        issueDate: '10/02/2026',
        qty: '200',
        sla: '96',
        unitPrice: '50',
      },
      {
        doc: 'MIRO-C004-02',
        serviceDate: '20/02/2026',
        issueDate: '10/03/2026',
        qty: '200',
        sla: '96',
        unitPrice: '50',
      },
      {
        doc: 'MIRO-C004-03',
        serviceDate: '20/03/2026',
        issueDate: '10/04/2026',
        qty: '200',
        sla: '96',
        unitPrice: '50',
      },
      {
        doc: 'MIRO-C004-04',
        serviceDate: '20/04/2026',
        issueDate: '10/05/2026',
        qty: '200',
        sla: '96',
        unitPrice: '50',
      },
      {
        doc: 'MIRO-C004-05',
        serviceDate: '20/05/2026',
        issueDate: '10/06/2026',
        qty: '200',
        sla: '96',
        unitPrice: '50',
      },
    ],
  },
  {
    contractCode: 'C-005',
    categoryCode: 'LIMP',
    regionCode: 'Sul',
    start: '01/01/2026',
    end: '31/03/2026',
    extension: '30/06/2026',
    ceiling: LOOSE_CEILING,
    notes: 'Vigência prorrogada até 30/06/2026 sem acréscimo de valor.',
    prices: [{ amount: '20', start: '01/01/2026' }],
    movements: [
      { doc: 'MIRO-C005-01', serviceDate: '15/01/2026', issueDate: '05/02/2026', qty: '300', unitPrice: '20' },
      { doc: 'MIRO-C005-02', serviceDate: '15/02/2026', issueDate: '05/03/2026', qty: '300', unitPrice: '20' },
      { doc: 'MIRO-C005-03', serviceDate: '15/03/2026', issueDate: '05/04/2026', qty: '300', unitPrice: '20' },
      { doc: 'MIRO-C005-04', serviceDate: '15/05/2026', issueDate: '05/06/2026', qty: '300', unitPrice: '20' },
      { doc: 'MIRO-C005-05', serviceDate: '15/07/2026', issueDate: '05/08/2026', qty: '300', unitPrice: '20' },
    ],
  },
  {
    contractCode: 'C-006',
    categoryCode: 'VIGI',
    regionCode: 'Nordeste',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: SUSPENSION_EXCERPT,
    prices: [{ amount: '30', start: '01/01/2026' }],
    attachment: addendumDoc('C-006', 'TERMO', SUSPENSION_EXCERPT),
    aiEvent: {
      type: 'SUSPENSION',
      startDate: '10/03/2026',
      endDate: '20/03/2026',
      status: 'SUGGESTED',
      excerpt: SUSPENSION_EXCERPT,
    },
    movements: [
      { doc: 'MIRO-C006-01', serviceDate: '20/02/2026', issueDate: '10/03/2026', qty: '400', unitPrice: '30' },
      { doc: 'MIRO-C006-02', serviceDate: '15/03/2026', issueDate: '05/04/2026', qty: '400', unitPrice: '30' },
      { doc: 'MIRO-C006-03', serviceDate: '25/03/2026', issueDate: '15/04/2026', qty: '400', unitPrice: '30' },
      { doc: 'MIRO-C006-04', serviceDate: '20/04/2026', issueDate: '10/05/2026', qty: '400', unitPrice: '30' },
    ],
  },
  {
    contractCode: 'C-007',
    categoryCode: 'LIMP',
    regionCode: 'Sudeste',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: CUTOFF_EXCERPT,
    prices: [{ amount: '15', start: '01/01/2026' }],
    attachment: addendumDoc('C-007', 'ENCERRAMENTO', CUTOFF_EXCERPT),
    aiEvent: {
      type: 'EARLY_TERMINATION',
      startDate: null,
      endDate: '30/06/2026',
      status: 'APPROVED',
      excerpt: CUTOFF_EXCERPT,
    },
    movements: [
      { doc: 'MIRO-C007-01', serviceDate: '20/04/2026', issueDate: '10/05/2026', qty: '600', unitPrice: '15' },
      { doc: 'MIRO-C007-02', serviceDate: '20/05/2026', issueDate: '10/06/2026', qty: '600', unitPrice: '15' },
      { doc: 'MIRO-C007-03', serviceDate: '20/06/2026', issueDate: '10/07/2026', qty: '600', unitPrice: '15' },
      { doc: 'MIRO-C007-04', serviceDate: '05/07/2026', issueDate: '15/07/2026', qty: '600', unitPrice: '15' },
    ],
  },
  {
    contractCode: 'C-008',
    categoryCode: 'VIGI',
    regionCode: 'Sul',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: CUTOFF_EXCERPT,
    prices: [{ amount: '30', start: '01/01/2026' }],
    attachment: addendumDoc('C-008', 'ENCERRAMENTO', CUTOFF_EXCERPT),
    aiEvent: {
      type: 'EARLY_TERMINATION',
      startDate: null,
      endDate: '30/06/2026',
      status: 'APPROVED',
      excerpt: CUTOFF_EXCERPT,
    },
    movements: [
      { doc: 'MIRO-C008-01', serviceDate: '20/03/2026', issueDate: '10/04/2026', qty: '400', unitPrice: '30' },
      { doc: 'MIRO-C008-02', serviceDate: '20/04/2026', issueDate: '10/05/2026', qty: '400', unitPrice: '30' },
      { doc: 'MIRO-C008-03', serviceDate: '20/05/2026', issueDate: '10/06/2026', qty: '400', unitPrice: '30' },
      { doc: 'MIRO-C008-04', serviceDate: '20/06/2026', issueDate: '15/12/2026', qty: '400', unitPrice: '30' },
    ],
  },
  {
    contractCode: 'C-009',
    categoryCode: 'ELET',
    regionCode: 'Sul',
    ...YEAR,
    ceiling: '120000',
    notes: null,
    prices: [{ amount: '100', start: '01/01/2026' }],
    movements: [
      { doc: 'MIRO-C009-A', serviceDate: '15/02/2026', issueDate: '10/04/2026', qty: '700', unitPrice: '100' },
      { doc: 'MIRO-C009-B', serviceDate: '10/03/2026', issueDate: '25/03/2026', qty: '600', unitPrice: '100' },
    ],
  },
  {
    contractCode: 'C-010',
    categoryCode: 'LIMP',
    regionCode: 'Nordeste',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: null,
    prices: [{ amount: '10', start: '01/01/2026' }],
    movements: [
      { doc: 'MIRO-C010-01', serviceDate: '10/02/2026', issueDate: '01/03/2026', qty: '400', unitPrice: '10' },
      { doc: 'MIRO-C010-02', serviceDate: '10/03/2026', issueDate: '01/04/2026', qty: '400', unitPrice: '10' },
      { doc: 'MIRO-C010-03', issueDate: '10/04/2026', qty: '400', unitPrice: '10' },
      {
        doc: 'MIRO-C010-04',
        serviceDate: '10/04/2026',
        issueDate: '01/05/2026',
        qty: '120',
        measuredQuantity: '100',
        unitPrice: '10',
      },
    ],
  },
  {
    contractCode: 'C-011',
    categoryCode: 'ELET',
    regionCode: 'Nordeste',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: null,
    prices: [{ amount: '100', start: '01/01/2026' }],
    movements: [
      { doc: '5001', serviceDate: '10/02/2026', issueDate: '01/03/2026', qty: '100', unitPrice: '100' },
      { doc: '5001', reversal: true, measurementRef: 'B-5001', issueDate: '15/03/2026', qty: '30', unitPrice: '100' },
      { doc: '5002', reversal: true, issueDate: '20/03/2026', qty: '5', unitPrice: '100' },
      { doc: '5003', serviceDate: '10/04/2026', issueDate: '01/05/2026', qty: '10', unitPrice: '100' },
      { doc: '5003', reversal: true, measurementRef: 'B-5003', issueDate: '15/05/2026', qty: '15', unitPrice: '100' },
    ],
  },
  {
    contractCode: 'C-012',
    categoryCode: 'LIMP',
    regionCode: 'Sudeste',
    ...YEAR,
    ceiling: '120000',
    addendum1: '20000',
    notes: BOILERPLATE,
    prices: [{ amount: '100', start: '01/01/2026' }],
    attachment: {
      attachmentId: 'GED-C-012-01',
      documentType: 'CONTRATO',
      fileName: 'c-012-contrato.pdf',
      uploadDate: '05/01/2026',
      text: `Cláusula de foro. ${BOILERPLATE} E por estarem assim justas e contratadas, firmam o presente instrumento.`,
    },
    movements: [
      { doc: 'MIRO-C012-01', serviceDate: '10/02/2026', issueDate: '01/03/2026', qty: '300', unitPrice: '100' },
      { doc: 'MIRO-C012-02', serviceDate: '10/03/2026', issueDate: '01/04/2026', qty: '300', unitPrice: '100' },
      { doc: 'MIRO-C012-03', serviceDate: '10/04/2026', issueDate: '01/05/2026', qty: '300', unitPrice: '100' },
      { doc: 'MIRO-C012-04', serviceDate: '10/05/2026', issueDate: '01/06/2026', qty: '400', unitPrice: '100' },
    ],
  },
  {
    contractCode: 'C-013',
    categoryCode: 'LIMP',
    regionCode: 'Sul',
    ...YEAR,
    ceiling: LOOSE_CEILING,
    notes: null,
    prices: [{ amount: '100', start: '01/02/2026' }],
    movements: [
      { doc: 'MIRO-C013-01', serviceDate: '05/01/2026', issueDate: '05/02/2026', qty: '100', unitPrice: '100' },
    ],
  },
];
