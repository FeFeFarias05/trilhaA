export interface CategoriaSeed {
  cdCategoria: string;
  nmCategoria: string;
  slaMetaPct: string;
  prazoResidualDias: number;
}

export interface MovimentoSeed {
  doc: string;
  emissao: string;
  qtd: string;
  unitario: string;
  execucao?: string;
  qtdMedida?: string;
  sla?: string;
  estorno?: true;
  boletimRef?: string;
}

export interface AnexoSeed {
  idAnexo: string;
  tpDocumento: string;
  nmArquivo: string;
  dtUpload: string;
  texto: string;
}

export interface EventoIaSeed {
  tipo: 'SUSPENSAO' | 'ENCERRAMENTO_ANTECIPADO';
  dtInicio: string | null;
  dtFim: string;
  status: 'SUGERIDO' | 'APROVADO';
  trecho: string;
}

export interface ContratoSeed {
  cdContrato: string;
  cdCategoria: string;
  cdRegional: string;
  inicio: string;
  fim: string;
  prorrogacao?: string;
  teto: string;
  aditivo1?: string;
  obs: string | null;
  precos: { valor: string; inicio: string }[];
  movimentos: MovimentoSeed[];
  anexo?: AnexoSeed;
  eventoIa?: EventoIaSeed;
}

export const CATEGORIAS: CategoriaSeed[] = [
  { cdCategoria: 'LIMP', nmCategoria: 'Limpeza', slaMetaPct: '98', prazoResidualDias: 90 },
  { cdCategoria: 'ELET', nmCategoria: 'Manutenção elétrica', slaMetaPct: '95', prazoResidualDias: 90 },
  { cdCategoria: 'VIGI', nmCategoria: 'Vigilância', slaMetaPct: '98', prazoResidualDias: 60 },
];

const ANO = { inicio: '01/01/2026', fim: '31/12/2026' };
const TETO_FOLGADO = '500000';

const TRECHO_SUSPENSAO =
  'Ficam suspensos os serviços de vigilância de 10/03/2026 a 20/03/2026, sem execução nem faturamento no período.';
const TRECHO_CORTE =
  'O contrato fica encerrado antecipadamente em 30/06/2026, admitido o faturamento residual dos serviços executados até essa data.';
const BOILERPLATE =
  'As partes elegem o foro da comarca da sede da contratante para dirimir quaisquer controvérsias oriundas deste instrumento, ' +
  'observadas as disposições legais aplicáveis e os princípios da boa-fé objetiva.';

const termo = (cd: string, tipo: string, trecho: string): AnexoSeed => ({
  idAnexo: `GED-${cd}-01`,
  tpDocumento: tipo,
  nmArquivo: `${cd.toLowerCase()}-${tipo.toLowerCase()}.pdf`,
  dtUpload: '01/03/2026',
  texto: `Termo firmado entre as partes do contrato ${cd}. ${trecho} Permanecem inalteradas as demais cláusulas.`,
});

export const CONTRATOS: ContratoSeed[] = [
  {
    cdContrato: 'C-001',
    cdCategoria: 'LIMP',
    cdRegional: 'Sul',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: null,
    precos: [{ valor: '10', inicio: '01/01/2026' }],
    movimentos: [
      { doc: 'MIRO-C001-01', execucao: '15/01/2026', emissao: '05/02/2026', qtd: '1000', unitario: '10' },
      { doc: 'MIRO-C001-02', execucao: '15/02/2026', emissao: '05/03/2026', qtd: '1000', unitario: '10' },
      { doc: 'MIRO-C001-03', execucao: '15/03/2026', emissao: '05/04/2026', qtd: '1000', unitario: '10' },
      { doc: 'MIRO-C001-04', execucao: '15/04/2026', emissao: '05/05/2026', qtd: '1000', unitario: '10' },
      { doc: 'MIRO-C001-05', execucao: '15/05/2026', emissao: '05/06/2026', qtd: '1000', unitario: '10' },
      { doc: 'MIRO-C001-06', execucao: '15/06/2026', emissao: '05/07/2026', qtd: '1000', unitario: '10' },
    ],
  },
  {
    cdContrato: 'C-002',
    cdCategoria: 'LIMP',
    cdRegional: 'Sul',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: 'Reajuste de preço da LPU para R$ 11,00 a partir de 01/05/2026.',
    precos: [
      { valor: '10', inicio: '01/01/2026' },
      { valor: '11', inicio: '01/05/2026' },
    ],
    movimentos: [
      { doc: 'MIRO-C002-01', execucao: '10/02/2026', emissao: '01/03/2026', qtd: '500', unitario: '10' },
      { doc: 'MIRO-C002-02', execucao: '10/03/2026', emissao: '01/04/2026', qtd: '500', unitario: '10' },
      { doc: 'MIRO-C002-03', execucao: '15/04/2026', emissao: '10/05/2026', qtd: '500', unitario: '11' },
      { doc: 'MIRO-C002-04', execucao: '15/05/2026', emissao: '10/06/2026', qtd: '500', unitario: '11' },
    ],
  },
  {
    cdContrato: 'C-003',
    cdCategoria: 'LIMP',
    cdRegional: 'Nordeste',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: null,
    precos: [{ valor: '100', inicio: '01/01/2026' }],
    movimentos: [
      { doc: 'MIRO-C003-01', execucao: '10/03/2026', emissao: '01/04/2026', qtd: '100', qtdMedida: '100', sla: '93', unitario: '100' },
      { doc: 'MIRO-C003-02', execucao: '10/04/2026', emissao: '01/05/2026', qtd: '90', qtdMedida: '100', sla: '93', unitario: '100' },
      { doc: 'MIRO-C003-03', execucao: '10/05/2026', emissao: '01/06/2026', qtd: '94.8981', qtdMedida: '100', sla: '93', unitario: '100' },
    ],
  },
  {
    cdContrato: 'C-004',
    cdCategoria: 'ELET',
    cdRegional: 'Sudeste',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: null,
    precos: [{ valor: '50', inicio: '01/01/2026' }],
    movimentos: [
      { doc: 'MIRO-C004-01', execucao: '20/01/2026', emissao: '10/02/2026', qtd: '200', sla: '96', unitario: '50' },
      { doc: 'MIRO-C004-02', execucao: '20/02/2026', emissao: '10/03/2026', qtd: '200', sla: '96', unitario: '50' },
      { doc: 'MIRO-C004-03', execucao: '20/03/2026', emissao: '10/04/2026', qtd: '200', sla: '96', unitario: '50' },
      { doc: 'MIRO-C004-04', execucao: '20/04/2026', emissao: '10/05/2026', qtd: '200', sla: '96', unitario: '50' },
      { doc: 'MIRO-C004-05', execucao: '20/05/2026', emissao: '10/06/2026', qtd: '200', sla: '96', unitario: '50' },
    ],
  },
  {
    cdContrato: 'C-005',
    cdCategoria: 'LIMP',
    cdRegional: 'Sul',
    inicio: '01/01/2026',
    fim: '31/03/2026',
    prorrogacao: '30/06/2026',
    teto: TETO_FOLGADO,
    obs: 'Vigência prorrogada até 30/06/2026 sem acréscimo de valor.',
    precos: [{ valor: '20', inicio: '01/01/2026' }],
    movimentos: [
      { doc: 'MIRO-C005-01', execucao: '15/01/2026', emissao: '05/02/2026', qtd: '300', unitario: '20' },
      { doc: 'MIRO-C005-02', execucao: '15/02/2026', emissao: '05/03/2026', qtd: '300', unitario: '20' },
      { doc: 'MIRO-C005-03', execucao: '15/03/2026', emissao: '05/04/2026', qtd: '300', unitario: '20' },
      { doc: 'MIRO-C005-04', execucao: '15/05/2026', emissao: '05/06/2026', qtd: '300', unitario: '20' },
      { doc: 'MIRO-C005-05', execucao: '15/07/2026', emissao: '05/08/2026', qtd: '300', unitario: '20' },
    ],
  },
  {
    cdContrato: 'C-006',
    cdCategoria: 'VIGI',
    cdRegional: 'Nordeste',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: TRECHO_SUSPENSAO,
    precos: [{ valor: '30', inicio: '01/01/2026' }],
    anexo: termo('C-006', 'TERMO', TRECHO_SUSPENSAO),
    eventoIa: {
      tipo: 'SUSPENSAO',
      dtInicio: '10/03/2026',
      dtFim: '20/03/2026',
      status: 'SUGERIDO',
      trecho: TRECHO_SUSPENSAO,
    },
    movimentos: [
      { doc: 'MIRO-C006-01', execucao: '20/02/2026', emissao: '10/03/2026', qtd: '400', unitario: '30' },
      { doc: 'MIRO-C006-02', execucao: '15/03/2026', emissao: '05/04/2026', qtd: '400', unitario: '30' },
      { doc: 'MIRO-C006-03', execucao: '25/03/2026', emissao: '15/04/2026', qtd: '400', unitario: '30' },
      { doc: 'MIRO-C006-04', execucao: '20/04/2026', emissao: '10/05/2026', qtd: '400', unitario: '30' },
    ],
  },
  {
    cdContrato: 'C-007',
    cdCategoria: 'LIMP',
    cdRegional: 'Sudeste',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: TRECHO_CORTE,
    precos: [{ valor: '15', inicio: '01/01/2026' }],
    anexo: termo('C-007', 'ENCERRAMENTO', TRECHO_CORTE),
    eventoIa: { tipo: 'ENCERRAMENTO_ANTECIPADO', dtInicio: null, dtFim: '30/06/2026', status: 'APROVADO', trecho: TRECHO_CORTE },
    movimentos: [
      { doc: 'MIRO-C007-01', execucao: '20/04/2026', emissao: '10/05/2026', qtd: '600', unitario: '15' },
      { doc: 'MIRO-C007-02', execucao: '20/05/2026', emissao: '10/06/2026', qtd: '600', unitario: '15' },
      { doc: 'MIRO-C007-03', execucao: '20/06/2026', emissao: '10/07/2026', qtd: '600', unitario: '15' },
      { doc: 'MIRO-C007-04', execucao: '05/07/2026', emissao: '15/07/2026', qtd: '600', unitario: '15' },
    ],
  },
  {
    cdContrato: 'C-008',
    cdCategoria: 'VIGI',
    cdRegional: 'Sul',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: TRECHO_CORTE,
    precos: [{ valor: '30', inicio: '01/01/2026' }],
    anexo: termo('C-008', 'ENCERRAMENTO', TRECHO_CORTE),
    eventoIa: { tipo: 'ENCERRAMENTO_ANTECIPADO', dtInicio: null, dtFim: '30/06/2026', status: 'APROVADO', trecho: TRECHO_CORTE },
    movimentos: [
      { doc: 'MIRO-C008-01', execucao: '20/03/2026', emissao: '10/04/2026', qtd: '400', unitario: '30' },
      { doc: 'MIRO-C008-02', execucao: '20/04/2026', emissao: '10/05/2026', qtd: '400', unitario: '30' },
      { doc: 'MIRO-C008-03', execucao: '20/05/2026', emissao: '10/06/2026', qtd: '400', unitario: '30' },
      { doc: 'MIRO-C008-04', execucao: '20/06/2026', emissao: '15/12/2026', qtd: '400', unitario: '30' },
    ],
  },
  {
    cdContrato: 'C-009',
    cdCategoria: 'ELET',
    cdRegional: 'Sul',
    ...ANO,
    teto: '120000',
    obs: null,
    precos: [{ valor: '100', inicio: '01/01/2026' }],
    movimentos: [
      { doc: 'MIRO-C009-A', execucao: '15/02/2026', emissao: '10/04/2026', qtd: '700', unitario: '100' },
      { doc: 'MIRO-C009-B', execucao: '10/03/2026', emissao: '25/03/2026', qtd: '600', unitario: '100' },
    ],
  },
  {
    cdContrato: 'C-010',
    cdCategoria: 'LIMP',
    cdRegional: 'Nordeste',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: null,
    precos: [{ valor: '10', inicio: '01/01/2026' }],
    movimentos: [
      { doc: 'MIRO-C010-01', execucao: '10/02/2026', emissao: '01/03/2026', qtd: '400', unitario: '10' },
      { doc: 'MIRO-C010-02', execucao: '10/03/2026', emissao: '01/04/2026', qtd: '400', unitario: '10' },
      { doc: 'MIRO-C010-03', emissao: '10/04/2026', qtd: '400', unitario: '10' },
      { doc: 'MIRO-C010-04', execucao: '10/04/2026', emissao: '01/05/2026', qtd: '120', qtdMedida: '100', unitario: '10' },
    ],
  },
  {
    cdContrato: 'C-011',
    cdCategoria: 'ELET',
    cdRegional: 'Nordeste',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: null,
    precos: [{ valor: '100', inicio: '01/01/2026' }],
    movimentos: [
      { doc: '5001', execucao: '10/02/2026', emissao: '01/03/2026', qtd: '100', unitario: '100' },
      { doc: '5001', estorno: true, boletimRef: 'B-5001', emissao: '15/03/2026', qtd: '30', unitario: '100' },
      { doc: '5002', estorno: true, emissao: '20/03/2026', qtd: '5', unitario: '100' },
      { doc: '5003', execucao: '10/04/2026', emissao: '01/05/2026', qtd: '10', unitario: '100' },
      { doc: '5003', estorno: true, boletimRef: 'B-5003', emissao: '15/05/2026', qtd: '15', unitario: '100' },
    ],
  },
  {
    cdContrato: 'C-012',
    cdCategoria: 'LIMP',
    cdRegional: 'Sudeste',
    ...ANO,
    teto: '120000',
    aditivo1: '20000',
    obs: BOILERPLATE,
    precos: [{ valor: '100', inicio: '01/01/2026' }],
    anexo: {
      idAnexo: 'GED-C-012-01',
      tpDocumento: 'CONTRATO',
      nmArquivo: 'c-012-contrato.pdf',
      dtUpload: '05/01/2026',
      texto: `Cláusula de foro. ${BOILERPLATE} E por estarem assim justas e contratadas, firmam o presente instrumento.`,
    },
    movimentos: [
      { doc: 'MIRO-C012-01', execucao: '10/02/2026', emissao: '01/03/2026', qtd: '300', unitario: '100' },
      { doc: 'MIRO-C012-02', execucao: '10/03/2026', emissao: '01/04/2026', qtd: '300', unitario: '100' },
      { doc: 'MIRO-C012-03', execucao: '10/04/2026', emissao: '01/05/2026', qtd: '300', unitario: '100' },
      { doc: 'MIRO-C012-04', execucao: '10/05/2026', emissao: '01/06/2026', qtd: '400', unitario: '100' },
    ],
  },
  {
    cdContrato: 'C-013',
    cdCategoria: 'LIMP',
    cdRegional: 'Sul',
    ...ANO,
    teto: TETO_FOLGADO,
    obs: null,
    precos: [{ valor: '100', inicio: '01/02/2026' }],
    movimentos: [{ doc: 'MIRO-C013-01', execucao: '05/01/2026', emissao: '05/02/2026', qtd: '100', unitario: '100' }],
  },
];
