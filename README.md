# neos

Pipeline de notícias diárias: coleta feeds RSS, classifica cada notícia com um LLM (via OpenRouter) e mostra tudo num painel web.

## O que faz

- **Coleta** notícias de feeds RSS e extrai o texto completo, o autor e a data de publicação.
- **Classifica** cada notícia com um LLM: resumo, assunto, sentimento, intenção e um rótulo de verificação (`verificavel`, `nao_verificavel` ou `inconclusivo`) com confiança e nota explicando o porquê. É uma triagem de apoio, não um fact-check.
- **Painel** com cinco abas: Feed, Dashboard (gráficos e tabela com filtros), Calendário (semana ou mês, com resumo por assunto do dia), Fontes (um agente sugere feeds por tema e valida cada um antes de mostrar) e Alertas (termos que você quer acompanhar).

Stack: Python (FastAPI + SQLite), React + TypeScript (Vite), OpenRouter.

## Como rodar

Use Python 3.12 ou 3.13. Com as versões fixadas em `requirements.txt`, o Python 3.14 não instala o `pydantic-core`.

### Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # Windows: copy .env.example .env
# edite o .env e coloque sua OPENROUTER_API_KEY
uvicorn app.main:app --reload --port 8000
```

O banco `news.db` e as fontes iniciais são criados na primeira execução.

### Frontend

```bash
cd frontend
cp .env.example .env             # Windows: copy .env.example .env
npm install
npm run dev
```

Abra http://localhost:5173 e clique em **Atualizar notícias** para coletar e classificar. Sem a `OPENROUTER_API_KEY`, a coleta funciona, mas a classificação e a busca de fontes falham.
