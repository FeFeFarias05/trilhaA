import { mascarar } from './mascarar';

describe('mascarar', () => {
  it.each([
    ['assinado por 123.456.789-09', 'assinado por [CPF]'],
    ['CPF 12345678909', 'CPF [CPF]'],
    ['empresa 12.345.678/0001-90', 'empresa [CNPJ]'],
    ['contato fulano.tal@empresa.com.br', 'contato [E-MAIL]'],
    ['fone (51) 99876-5432', 'fone [TELEFONE]'],
    ['fone 3212-3456', 'fone [TELEFONE]'],
    ['fone +55 51 99876-5432', 'fone [TELEFONE]'],
    ['fone 99876 5432', 'fone [TELEFONE]'],
    ['CEP 90010-150', 'CEP [CEP]'],
  ])('%s', (entrada, esperado) => {
    expect(mascarar(entrada)).toBe(esperado);
  });

  it('não mexe em valores, datas e códigos do contrato', () => {
    const texto =
      'Valor global de R$ 120.000,00 de 01/01/2026 a 31/12/2026, item LIMP-01, aditivo ADITIVO-1, meta 98%.';
    expect(mascarar(texto)).toBe(texto);
  });
});
