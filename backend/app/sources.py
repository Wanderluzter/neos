"""
Lista inicial ("seed") de fontes RSS, carregada no banco na primeira vez que
o app roda. Depois disso, a lista de fontes de verdade vive na tabela
`sources` do SQLite — editável pela aba "Fontes" do frontend ou pelo agente
de descoberta (`source_agent.py`). Editar este arquivo só afeta instalações
novas (banco vazio).
"""

DEFAULT_SOURCES: list[dict] = [
    {"name": "G1", "url": "https://g1.globo.com/rss/g1/", "theme": "geral"},
    {"name": "G1 - Política", "url": "https://g1.globo.com/rss/g1/politica/", "theme": "política"},
    {"name": "G1 - Economia", "url": "https://g1.globo.com/rss/g1/economia/", "theme": "economia"},
    {"name": "G1 - Tecnologia", "url": "https://g1.globo.com/rss/g1/tecnologia/", "theme": "tecnologia"},
    {"name": "Folha de S.Paulo", "url": "https://feeds.folha.uol.com.br/emcimadahora/rss091.xml", "theme": "geral"},
    {"name": "BBC Brasil", "url": "https://www.bbc.com/portuguese/index.xml", "theme": "geral"},
    {"name": "Agência Brasil", "url": "https://agenciabrasil.ebc.com.br/rss.xml", "theme": "geral"},
    {"name": "CNN Brasil", "url": "https://www.cnnbrasil.com.br/feed/", "theme": "geral"},
    {"name": "TecMundo", "url": "https://rss.tecmundo.com.br/feed", "theme": "tecnologia"},
]


def seed_if_empty() -> None:
    """Popula a tabela `sources` com DEFAULT_SOURCES apenas se ela estiver vazia
    (primeira execução). Em runs seguintes não faz nada — a tabela já é a fonte
    de verdade e pode ter sido editada pelo usuário."""
    from .database import db_cursor

    with db_cursor() as cur:
        cur.execute("SELECT COUNT(*) AS n FROM sources")
        if cur.fetchone()["n"] > 0:
            return
        for s in DEFAULT_SOURCES:
            cur.execute(
                "INSERT OR IGNORE INTO sources (name, url, theme, enabled, origin) VALUES (?, ?, ?, 1, 'seed')",
                (s["name"], s["url"], s["theme"]),
            )
