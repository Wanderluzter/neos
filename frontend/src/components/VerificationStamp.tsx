import type { NewsStatus, VerificationLabel } from "../types";

const LABEL_TEXT: Record<VerificationLabel, string> = {
  verificavel: "VERIFICÁVEL",
  nao_verificavel: "NÃO VERIFICÁVEL",
  inconclusivo: "INCONCLUSIVO",
};

const LABEL_COLOR: Record<VerificationLabel, string> = {
  verificavel: "var(--verified)",
  nao_verificavel: "var(--unverified)",
  inconclusivo: "var(--inconclusive)",
};

export function VerificationStamp({
  status,
  label,
  confidence,
}: {
  status: NewsStatus;
  label: VerificationLabel | null;
  confidence: number | null;
}) {
  if (status === "pending") {
    return (
      <div className="stamp stamp--pending" aria-label="Aguardando verificação">
        EM APURAÇÃO
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="stamp stamp--error" aria-label="Erro ao verificar">
        FALHA NA APURAÇÃO
      </div>
    );
  }
  if (!label) return null;

  const pct = confidence != null ? Math.round(confidence * 100) : null;

  return (
    <div
      className="stamp"
      style={{ borderColor: LABEL_COLOR[label], color: LABEL_COLOR[label] }}
      aria-label={`Rótulo de verificação: ${LABEL_TEXT[label]}${pct != null ? `, confiança ${pct}%` : ""}`}
    >
      {LABEL_TEXT[label]}
      {pct != null && <span className="stamp__pct">{pct}%</span>}
    </div>
  );
}
