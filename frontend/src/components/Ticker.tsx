import type { NewsItem } from "../types";

/** Faixa de "últimas" com as manchetes mais recentes. Para ao passar o mouse
 * ou ao focar um link; quem pede menos movimento vê a faixa parada e rolável. */
export function Ticker({ items }: { items: NewsItem[] }) {
  const latest = items.slice(0, 12);
  if (latest.length === 0) return null;

  // A lista aparece duas vezes para o loop da animação não ter emenda; a cópia
  // fica fora da leitura de tela e da navegação por teclado.
  return (
    <div className="ticker" role="region" aria-label="Últimas manchetes">
      <span className="ticker__label">Últimas</span>
      <div className="ticker__viewport">
        <div className="ticker__track">
          {[0, 1].map((copy) =>
            latest.map((item) => (
              <a
                key={`${copy}-${item.id}`}
                className="ticker__item"
                href={item.link}
                target="_blank"
                rel="noreferrer"
                aria-hidden={copy === 1 ? true : undefined}
                tabIndex={copy === 1 ? -1 : undefined}
              >
                {item.title}
              </a>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
