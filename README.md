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

## Publicar na Vercel

O repositório está configurado como um projeto da Vercel com dois serviços (`vercel.json` na raiz):

- **frontend** (`frontend/`, Vite): recebe todo o tráfego público que não começa com `/api/`.
- **backend** (`backend/`, FastAPI, entrada `app.main:app`): recebe `/api/*`. O caminho chega inteiro ao FastAPI, então as rotas continuam em `/api/...`.

O navegador chama a API no mesmo domínio, por isso o frontend usa caminhos relativos em produção e não precisa de `VITE_API_BASE`. Nenhum serviço chama o outro pelo servidor, então não há bindings.

Na Vercel:

1. Importe o repositório e deixe a raiz do projeto na raiz do repo (onde está o `vercel.json`).
2. Em **Environment Variables**, coloque `OPENROUTER_API_KEY` (e, se quiser, `OPENROUTER_MODEL`). Sem a chave, a coleta funciona e a classificação falha.
3. Faça o deploy.

Limitações de rodar assim:

- **O banco é temporário.** Na Vercel só `/tmp` aceita escrita, e ele some quando a instância da função é reciclada; instâncias diferentes não compartilham o banco. Serve para demonstração. Para guardar dados, troque o SQLite por um banco gerenciado.
- **"Atualizar notícias" é demorado.** A coleta baixa o texto de cada matéria e a classificação chama o LLM uma vez por notícia. O backend tem até 300 segundos por requisição; com muitas fontes ligadas, a rodada pode passar disso.
- **Qualquer visitante pode usar a chave da OpenRouter** se ela estiver configurada num deploy público, porque a API não tem login. Cada "Atualizar notícias" e cada busca de fontes gasta créditos.

Para testar localmente do mesmo jeito que na Vercel: `vercel dev` na raiz.
