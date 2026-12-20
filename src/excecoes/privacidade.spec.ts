import { contemDadoPessoal } from './privacidade';

describe('contemDadoPessoal', () => {
  it.each([
    ['CPF com pontos', 'cliente 123.456.789-09'],
    ['CPF sem pontos', 'cliente 12345678909'],
    ['CPF só com hífen', 'cliente 123456789-09'],
    ['CPF com espaços', 'cliente 123 456 789 09'],
    ['CNPJ só com barra e hífen', 'fornecedor 12345678/0001-95'],
    ['telefone com 55 sem mais', '5511987654321'],
    ['CNPJ com pontos', 'fornecedor 12.345.678/0001-95'],
    ['CNPJ sem pontos', 'fornecedor 12345678000195'],
    ['e-mail', 'contato maria.silva@empresa.com.br'],
    ['celular com +55 e DDD entre parênteses', '+55 (11) 98765-4321'],
    ['celular com DDD entre parênteses', '(11) 98765-4321'],
    ['celular com +55 sem parênteses', '+5511987654321'],
    ['fixo com DDD', '(11) 3333-4444'],
    ['celular com hífen sem DDD', '98765-4321'],
    ['fixo com hífen sem DDD', '3333-4444'],
    ['celular com DDD e espaço', '11 987654321'],
    ['dado dentro de JSON', JSON.stringify({ entradas: { contato: 'a@b.co' } })],
  ])('detecta %s', (_nome, texto) => {
    expect(contemDadoPessoal(texto)).toBe(true);
  });

  it.each([
    ['código de contrato', 'C-002'],
    ['documento do seed', 'MIRO-C002-03'],
    ['documento numérico do seed', '5001'],
    ['valor decimal', '12345.67'],
    ['valor com milhar', '1.234,56'],
    ['valor grande', '1234567.89'],
    ['valor longo com decimais', '12345678901.50'],
    ['data ISO', '2026-01-15'],
    ['data e hora ISO', '2026-01-15T10:30:00.000Z'],
    ['intervalo de anos', '2026-2027'],
    ['data dd/mm/yyyy', '15/01/2026'],
    ['inteiros curtos', '1000 10 93 12'],
    ['memória típica', JSON.stringify({ regra: 'preço', entradas: { qtd: '1000', vlUnitarioCobrado: '11' } })],
  ])('não marca %s', (_nome, texto) => {
    expect(contemDadoPessoal(texto)).toBe(false);
  });
});
