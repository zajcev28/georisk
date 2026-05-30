"use client";
import ScoreGauge from "./ScoreGauge";
import type { RiskLevel } from "@/lib/types";

interface Props {
  id: string;
  icon: string;
  title: string;
  risk: RiskLevel;
  score: number;
  description: string;
  active: boolean;
  invert?: boolean;
  onClick: () => void;
}

export default function IndicatorCard({
  icon, title, risk, score, description, active, invert, onClick,
}: Props) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "block",
        width: "100%",
        textAlign: "left",
        padding: "18px 16px",
        borderRadius: 14,
        border: active
          ? "1px solid rgba(99,102,241,0.55)"
          : "1px solid rgba(255,255,255,0.09)",
        background: active
          ? "rgba(99,102,241,0.12)"
          : "rgba(255,255,255,0.04)",
        cursor: "pointer",
        transition: "all 0.2s ease",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
        <span style={{ fontSize: 26, lineHeight: 1, flexShrink: 0 }}>{icon}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, letterSpacing: "0.07em", color: "rgba(255,255,255,0.42)", textTransform: "uppercase", marginBottom: 2 }}>
            {title}
          </div>
          <div style={{ fontSize: 17, fontWeight: 700, color: risk.color }}>
            {risk.label}
          </div>
        </div>
        <ScoreGauge score={score} size={62} invert={invert} />
      </div>
      <p style={{ fontSize: 12, color: "rgba(255,255,255,0.5)", lineHeight: 1.55, margin: 0 }}>
        {description}
      </p>
    </button>
  );
}
