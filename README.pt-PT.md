<div align="center">

[English (en-GB)](README.md) · **Português (pt-PT)**

# ⚡ Electric Dashboard

**Percebe quanto a tua casa gasta de facto, a partir das leituras do contador da E-Redes.**

**[▶ Abrir a app](https://zanareno.github.io/electric-dashboard/)**

[![CI](https://github.com/zanareno/electric-dashboard/actions/workflows/ci.yml/badge.svg)](https://github.com/zanareno/electric-dashboard/actions/workflows/ci.yml)
[![Licença: AGPL v3](https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-blue.svg)](LICENSE)

<img src="docs/dashboard-dark.png" alt="Painel com dados de exemplo, tema escuro" width="860">

</div>

## O que é

O Electric Dashboard é uma pequena aplicação web, que respeita a tua privacidade, para casas em Portugal. Importas o ficheiro Excel que a **E-Redes** disponibiliza no *Balcão Digital* e a app transforma milhares de leituras de 15 em 15 minutos em gráficos claros e conclusões úteis.

Tudo corre no teu navegador. O ficheiro nunca é enviado para lado nenhum.

## Funcionalidades

- **Importar arrastando** o `.xlsx` da E-Redes (também lê ficheiros CSV/Excel parecidos).
- **Números principais**: energia tirada da rede, energia injetada (painéis solares), pico de potência e consumo de base (o que está sempre ligado).
- **Evolução** por dia, semana ou mês, com o consumo da rede para cima e a injeção para baixo.
- **Um dia típico**: potência média por hora, com dias úteis e fim de semana em separado.
- **Mapa de calor** da potência média por dia da semana e hora.
- **O teu tarifário: simples, bi-horário ou tri-horário**: escolhes o teu e todas as projeções o seguem: custo por mês e por ano, barras diárias divididas por período, faixas de vazio e ponta no dia típico e custo anual do consumo fantasma. Uma comparação mostra quanto custaria cada um dos três por ano. Em *Ajustar preços ao teu contrato* só aparecem os campos do teu tarifário; os preços dos outros ficam recolhidos e servem só para a comparação.
- **Fatura estimada com potência contratada e IVA**: escolhes a potência contratada e o preço por dia, marcas *família numerosa* se for o caso, e vês energia, potência, IVA e total no período, por mês e por ano. A projeção e a comparação de tarifários usam este total.
- **Venda do excedente: bruto e líquido**: se tens painéis e vendes o que injetas, põe o preço de venda (€/kWh) e a tua taxa de IRS no cartão do tarifário. A app mostra a venda bruta, o IRS sobre ela, a venda líquida, o custo da energia da rede e o resultado líquido, no período, por mês e por ano, e usa o valor líquido na projeção e na comparação de tarifários.
  - **Como é estimado o imposto:** a venda do excedente é rendimento da categoria B. Até 1000 € por ano estão excluídos de IRS (art. 12.º, n.º 11 do CIRS, instalações até 1 MW). Acima disso, no regime simplificado, 15% do excesso é tributado à tua taxa marginal. Em regra não há IVA (art. 53.º do CIVA) nem Segurança Social, se for a tua única atividade. A venda é projetada para um ano para verificar o limite dos 1000 €. É uma estimativa, não aconselhamento fiscal.
- **Contador ou saldo líquido**: *Contador (faturação)* usa os registos separados de consumo e injeção, que são os que contam para a fatura. *Saldo líquido* usa o valor medido na instalação, consumo menos injeção em cada 15 minutos. Os custos usam sempre os valores do contador.
- **Curiosidades**: consumo fantasma e o seu custo anual, hora mais gulosa, semana vs. fim de semana, dia recorde, quanto injetas por volta do meio-dia.
- **Dias que mais pesaram**.
- Interface em **português e inglês** (seletor PT / EN no topo).
- **Tema claro e escuro** (sol / lua no topo).
- **Guardar no navegador (opcional)**: um aviso pergunta se queres guardar os dados neste navegador. Se aceitares, não precisas de importar os ficheiros outra vez, e cada ficheiro novo **junta-se** às leituras que já tens (mesmo CPE).
- **Dados de exemplo** para experimentar sem ficheiro, com um seletor *Injeção na rede: Com / Sem* para veres como fica uma casa que produz e injeta energia (solar, eólica ou ambas) e outra que só importa da rede.

## Como obter o ficheiro da E-Redes

1. Entra no [Balcão Digital da E-Redes](https://balcaodigital.e-redes.pt/).
2. Abre as leituras de consumo da tua instalação (*Consumos* / *Leituras*).
3. Escolhe o período e exporta as leituras de 15 minutos para Excel.
4. Arrasta o ficheiro para a app.

## Formato do ficheiro

A exportação tem uma folha, *Dados de Energia*, com algumas linhas de metadados (CPE, datas de início e fim, intervalo) e depois esta tabela:

| Coluna | Significado |
|---|---|
| `Contador` | Número do contador |
| `Data` | Data, `AAAA/MM/DD` |
| `Hora` | Hora `HH:MM`, que marca o **fim** de cada intervalo de 15 minutos (`00:15` … `00:00` do dia seguinte) |
| `Consumo registado, Ativa (kW)` | Potência média consumida da rede no intervalo |
| `Injeção registada, Ativa (kW)` | Potência média injetada na rede no intervalo |
| `Consumo / Injeção medido na IC, Ativa (kW)` | Valores líquidos medidos na instalação (autoconsumo) |
| `Estado` | `Real` ou `Estimado` |

Os valores usam vírgula decimal e `-` para zero. A energia é `kW × 0,25 h`. O leitor (`src/lib/parse.ts`) também aceita colunas em kWh, data e hora juntas, datas do Excel e CSV.

### Como são feitas as contas

- **Consumo de base**: em cada noite, o consumo horário mais baixo entre as 0h e as 6h (sem sol); depois a mediana de todas as noites.
- **Períodos** (ciclo diário): vazio 22h–8h; ponta 9h–10h30 e 18h–20h30 na hora de inverno, 10h30–13h e 19h30–21h na hora de verão; cheias o resto.
- **Custos**: fatura estimada com energia + potência contratada (kVA e €/dia) + IVA. IVA (continente): com potência até 6,9 kVA, os primeiros 200 kWh de cada 30 dias pagam 6% (300 kWh nas famílias numerosas) e o resto 23%; a potência paga 6% até 3,45 kVA e 23% acima (simplificação: na fatura a taxa reduzida aplica-se só à parte fixa da tarifa de acesso). Não inclui contribuição audiovisual, imposto especial de consumo (IEC) nem taxa da DGEG. Os preços por omissão são exemplos: põe os da tua fatura.

## Privacidade

- O ficheiro é lido com o [SheetJS](https://sheetjs.com/) dentro do navegador. Não há servidor nem estatísticas de utilização.
- Nada fica guardado sem aceitares o aviso. Se aceitares, as leituras e preferências ficam só no `localStorage` do navegador, e podes apagá-las a qualquer momento no fundo da página.

## Correr localmente

Precisas de Node.js 20 ou mais recente.

```bash
git clone https://github.com/zanareno/electric-dashboard.git
cd electric-dashboard
npm install
npm run dev          # servidor de desenvolvimento em http://localhost:5173
```

| Script | O que faz |
|---|---|
| `npm run build` | Build de produção em `dist/` |
| `npm run build:single` | Um único `index.html` autónomo |
| `npm run preview` | Serve o build de produção |
| `npm run typecheck` | Verificação de TypeScript |
| `npm run lint` | Lint com oxlint |

## Publicar

É um site estático. A versão online é publicada no **GitHub Pages** pelo `.github/workflows/pages.yml` a cada push para `main`. No **Vercel** basta importar o repositório (o preset Vite é detetado: build `npm run build`, saída `dist`). Netlify, Cloudflare Pages ou GitHub Pages funcionam com as mesmas definições.

## Tecnologia

Vite, React 19, TypeScript, Tailwind CSS v4, componentes ao estilo shadcn/ui (Radix UI), Recharts, SheetJS, ícones Lucide e a fonte Geist.

## Contribuir

Ideias, erros e pull requests são bem-vindos: lê o [CONTRIBUTING.md](CONTRIBUTING.md). Se o teu ficheiro não for lido corretamente, abre uma issue com a descrição das colunas, mas **nunca anexes o ficheiro real**: tem o teu CPE e os teus consumos.

## Licença

[GNU Affero General Public License v3.0](LICENSE).

Este projeto não tem qualquer ligação à E-Redes.
