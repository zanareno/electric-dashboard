# Os meus consumos ⚡

Pequena app web para perceber os consumos reais de eletricidade a partir do Excel que a **E-Redes** disponibiliza no Balcão Digital (leituras de 15 em 15 minutos).

Importa-se o ficheiro `.xlsx` (arrastar ou escolher) e a app mostra:

- **Resumo**: consumo da rede, energia injetada (painéis solares), pico de potência e consumo de base (o que fica sempre ligado).
- **Evolução** diária, semanal ou mensal (consumo para cima, injeção para baixo).
- **Um dia típico**: potência média por hora, com dias úteis e fim de semana.
- **Mapa de calor** por dia da semana e hora.
- **Simples ou bi-horário?**: repartição vazio / cheias / ponta (ciclo diário) e custo com preços editáveis.
- **Curiosidades**: consumo fantasma, hora mais gulosa, dia recorde, aproveitamento solar.

O ficheiro é lido só no navegador; nada é enviado para nenhum servidor.

## Formato do ficheiro

Folha "Dados de Energia" exportada pela E-Redes: linhas de metadados (CPE, datas, intervalo) e depois a tabela
`Contador | Data | Hora | Consumo medido na IC, Ativa (kW) | Estado | Injeção na rede medida na IC, Ativa (kW) | Estado | Consumo registado, Ativa (kW) | Estado | Injeção registada, Ativa (kW) | Estado`.
A hora marca o **fim** de cada intervalo de 15 min e os valores são potências médias em kW (energia = kW × 0,25 h).
O leitor (`src/lib/parse.ts`) também aceita variações: colunas em kWh, data e hora juntas, números com vírgula, CSV.

## Desenvolvimento

```bash
npm install
npm run dev          # servidor local
npm run build        # build para produção (dist/)
npm run build:single # um único index.html autónomo
npm run typecheck
```

Stack: Vite + React 19 + TypeScript, Tailwind CSS v4, componentes ao estilo shadcn/ui (Radix), Recharts, SheetJS (xlsx), ícones Lucide, fonte Geist.

## Deploy no Vercel

Importar o repositório no Vercel: o framework **Vite** é detetado automaticamente (build `npm run build`, saída `dist`).
