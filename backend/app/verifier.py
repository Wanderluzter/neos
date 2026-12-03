"""
Agente de tratamento e classificação das notícias coletadas, via LLM na OpenRouter.

Para cada notícia pendente, uma única chamada ao modelo devolve:
  1. Resumo curto e neutro.
  2. Categoria / assunto (política, economia, esportes, etc.).
  3. Sentimento do texto (positivo | negativo | neutro).
  4. Intenção aparente do texto (informar | opinar | persuadir | alertar | promover | entreter | outro).
  5. Rótulo de verificabilidade — presença de fontes, dados concretos, atribuição
     a autoridades/documentos — e uma nota curta explicando o porquê.

Importante: isto NÃO é fact-checking definitivo. É uma triagem automática
para apoiar um curador humano — o rótulo "verificavel" indica que a notícia
tem elementos checáveis, não que ela foi confirmada como verdadeira. Sentimento
e intenção também são inferências do modelo, não classificações objetivas.
"""

import json
import logging
import os

import httpx

from .database import db_cursor

logger = logging.getLogger("verifier")

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"

SYSTEM_PROMPT = """Você é um assistente de triagem jornalística. Dado o título e o texto de uma notícia,
responda SOMENTE com um JSON válido (sem markdown, sem texto fora do JSON) no formato:

{
  "summary": "resumo neutro em até 3 frases, em português",
  "category": "uma categoria curta: política | economia | esportes | tecnologia | saúde | mundo | cultura | outro",
  "sentiment": "positivo | negativo | neutro",
  "intention": "informar | opinar | persuadir | alertar | promover | entreter | outro",
  "verification_label": "verificavel | nao_verificavel | inconclusivo",
  "confidence": 0.0 a 1.0,
  "notes": "1-2 frases explicando o rótulo de verificação: há fontes citadas? dados concretos? linguagem sensacionalista ou opinativa?"
}

Critérios de verificação:
- "verificavel": o texto cita fontes, dados, declarações atribuíveis ou fatos checáveis.
- "nao_verificavel": o texto é majoritariamente opinião, especulação ou não cita nenhuma fonte/dado.
- "inconclusivo": texto insuficiente ou ambíguo para decidir.

Critérios de sentimento: tom geral do texto em relação ao que é noticiado (não sua opinião sobre o assunto).
Critérios de intenção: o que o texto parece querer fazer com o leitor — informar factualmente,
defender um ponto de vista (opinar/persuadir), alertar sobre um risco, promover algo/alguém,
ou entreter.
"""


def _call_openrouter(title: str, text: str) -> dict:
    api_key = os.getenv("OPENROUTER_API_KEY")
    model = os.getenv("OPENROUTER_MODEL", "anthropic/claude-3.5-haiku")
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY não configurada (veja .env.example)")

    content = f"Título: {title}\n\nTexto:\n{(text or '')[:6000]}"

    # Nota: não usamos "response_format": {"type": "json_object"} porque nem todo
    # provedor por trás de um modelo na OpenRouter suporta esse parâmetro — quando
    # nenhum provedor compatível sobra, a OpenRouter responde 404 "No endpoints found".
    # Em vez disso, pedimos JSON só via prompt e somos tolerantes ao parsear a resposta.
    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": content},
        ],
        "temperature": 0.2,
    }

    with httpx.Client(timeout=30) as client:
        resp = client.post(
            OPENROUTER_URL,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://localhost",
                "X-Title": "NewsVerify MVP",
            },
            json=payload,
        )
        if resp.status_code >= 400:
            # Inclui o corpo do erro no log/exceção — a OpenRouter manda detalhes úteis
            # (modelo inexistente, sem créditos, provedor incompatível etc.) que o
            # raise_for_status() sozinho não mostra.
            raise RuntimeError(f"OpenRouter {resp.status_code}: {resp.text[:500]}")
        data = resp.json()

    raw = data["choices"][0]["message"]["content"].strip()
    # Alguns modelos envolvem o JSON em ```json ... ``` mesmo quando instruídos a não fazer isso.
    if raw.startswith("```"):
        raw = raw.strip("`")
        raw = raw.removeprefix("json").strip()
    return json.loads(raw)


def process_pending(limit: int = 20) -> int:
    """Processa as notícias com status='pending'. Retorna quantas foram processadas com sucesso."""
    with db_cursor() as cur:
        cur.execute(
            "SELECT id, title, full_text, raw_summary FROM news WHERE status='pending' LIMIT ?",
            (limit,),
        )
        rows = cur.fetchall()

    processed = 0
    for row in rows:
        text = row["full_text"] or row["raw_summary"] or ""
        try:
            result = _call_openrouter(row["title"], text)
            with db_cursor() as cur:
                cur.execute(
                    """
                    UPDATE news SET
                        status='processed',
                        ai_summary=?,
                        ai_category=?,
                        ai_sentiment=?,
                        ai_intention=?,
                        ai_verification_label=?,
                        ai_confidence=?,
                        ai_notes=?,
                        processed_at=datetime('now')
                    WHERE id=?
                    """,
                    (
                        result.get("summary"),
                        result.get("category"),
                        result.get("sentiment"),
                        result.get("intention"),
                        result.get("verification_label"),
                        result.get("confidence"),
                        result.get("notes"),
                        row["id"],
                    ),
                )
            processed += 1
        except Exception as exc:  # noqa: BLE001
            logger.error("Erro processando notícia id=%s: %s", row["id"], exc)
            with db_cursor() as cur:
                cur.execute(
                    "UPDATE news SET status='error', ai_notes=? WHERE id=?",
                    (str(exc), row["id"]),
                )

    return processed


if __name__ == "__main__":
    from .database import init_db

    init_db()
    print(f"Processadas: {process_pending()}")
