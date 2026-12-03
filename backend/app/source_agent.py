"""
Agente de descoberta de fontes: dado um tema (ex.: "política", "IA", "games"),
pede candidatos de feed RSS/Atom a um LLM via OpenRouter e VALIDA cada um de
verdade — busca a URL e confirma que é um feed parseável com itens — antes de
oferecer como sugestão.

Essa validação existe porque um LLM pode "lembrar" de uma URL de feed que já
mudou, saiu do ar, ou nunca existiu (alucinação). Só o que passa na validação
chega como sugestão; nada é salvo em `sources` sem o usuário escolher.
"""

import json
import logging
import os

import feedparser
import httpx

from .database import db_cursor

logger = logging.getLogger("source_agent")

OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions"
USER_AGENT = "Mozilla/5.0 (compatible; NewsVerifyBot/0.1; +https://example.com/bot)"

SYSTEM_PROMPT = """Você sugere fontes RSS/Atom para um pipeline de notícias.
Dado um tema, responda SOMENTE com um array JSON (sem markdown, sem texto fora do array),
com até __LIMIT__ objetos no formato:

[{"name": "Nome do veículo ou seção", "url": "https://.../feed"}]

Regras:
- Só sugira URLs de feed que você tenha ALTA confiança de que existem de verdade. Não invente
  nem monte URLs "prováveis" por padrão de outro site — se não tiver certeza, não inclua.
- Prefira veículos de jornalismo estabelecidos, não blogs pessoais ou agregadores genéricos.
- Se o tema for em português (ex.: "política", "games"), priorize fontes brasileiras;
  para temas internacionais/técnicos sem boa cobertura em PT, fontes em inglês são aceitáveis.
- Um item por veículo/seção; não repita o mesmo domínio com URLs quase iguais.
"""


def _ask_llm(theme: str, limit: int) -> list[dict]:
    api_key = os.getenv("OPENROUTER_API_KEY")
    model = os.getenv("OPENROUTER_MODEL", "anthropic/claude-3.5-haiku")
    if not api_key:
        raise RuntimeError("OPENROUTER_API_KEY não configurada (veja .env.example)")

    with httpx.Client(timeout=30) as client:
        resp = client.post(
            OPENROUTER_URL,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
                "HTTP-Referer": "https://localhost",
                "X-Title": "NewsVerify MVP",
            },
            json={
                "model": model,
                "messages": [
                    {"role": "system", "content": SYSTEM_PROMPT.replace("__LIMIT__", str(limit))},
                    {"role": "user", "content": f"Tema: {theme}\nSugira até {limit} fontes."},
                ],
                "temperature": 0.3,
            },
        )
        if resp.status_code >= 400:
            raise RuntimeError(f"OpenRouter {resp.status_code}: {resp.text[:500]}")
        data = resp.json()

    raw = data["choices"][0]["message"]["content"].strip()
    if raw.startswith("```"):
        raw = raw.strip("`").removeprefix("json").strip()

    try:
        candidates = json.loads(raw)
    except json.JSONDecodeError:
        logger.warning("Resposta do agente não era JSON válido: %s", raw[:200])
        return []
    return candidates if isinstance(candidates, list) else []


def _validate_feed(url: str) -> str | None:
    """Busca e faz o parse da URL candidata. Retorna o título do item mais
    recente (prova de que é um feed de verdade e está no ar) ou None."""
    try:
        resp = httpx.get(url, headers={"User-Agent": USER_AGENT}, timeout=10, follow_redirects=True)
        resp.raise_for_status()
        parsed = feedparser.parse(resp.content)
        if parsed.entries:
            return parsed.entries[0].get("title") or "(sem título)"
        return None
    except Exception as exc:  # noqa: BLE001
        logger.info("Feed candidato inválido (%s): %s", url, exc)
        return None


def suggest_sources(theme: str, limit: int = 8) -> dict:
    """Pede candidatos ao LLM e devolve só os que passam na validação real do feed,
    já excluindo URLs que já estão salvas em `sources`. Devolve também quantos
    candidatos foram tentados no total, para a UI deixar claro que a diferença
    entre "pedidos" e "validados" é esperada (o modelo erra URLs por padrão de
    domínio; a validação existe justamente para pegar isso)."""
    with db_cursor() as cur:
        cur.execute("SELECT url FROM sources")
        existing = {r["url"] for r in cur.fetchall()}

    # Pede uma margem a mais do que `limit`, já contando que boa parte dos
    # candidatos vai cair na validação — sem isso, o resultado final costuma
    # ficar bem abaixo do que o usuário pediu.
    candidates = _ask_llm(theme, limit=limit + 6)
    validated = []
    for c in candidates:
        if not isinstance(c, dict):
            continue
        url = (c.get("url") or "").strip()
        name = (c.get("name") or "").strip()
        if not url or not name or url in existing:
            continue
        preview = _validate_feed(url)
        if preview:
            validated.append({"name": name, "url": url, "theme": theme, "preview": preview})
        if len(validated) >= limit:
            break

    return {"requested": limit, "attempted": len(candidates), "validated": validated}


def add_sources(items: list[dict]) -> int:
    """Salva as fontes que o usuário escolheu entre as sugestões do agente."""
    added = 0
    with db_cursor() as cur:
        for item in items:
            name, url = item.get("name"), item.get("url")
            if not name or not url:
                continue
            try:
                cur.execute(
                    "INSERT INTO sources (name, url, theme, enabled, origin) VALUES (?, ?, ?, 1, 'agent')",
                    (name, url, item.get("theme") or "geral"),
                )
                added += 1
            except Exception:  # noqa: BLE001
                pass  # UNIQUE(url) -> já existe, ignora
    return added
