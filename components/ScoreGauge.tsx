"use client";

interface Props {
  score: number;  // 0–1
  size?: number;
  invert?: boolean; // for green/solar: high is good
}

export default function ScoreGauge({ score, size = 72, invert = false }: Props) {
  const r = (size - 14) / 2;
  const circ = 2 * Math.PI * r;
  const progress = score * circ;

  // colour: low score is green for risk indicators, red for green/solar
  const hue = invert
    ? (score * 120).toFixed(0)               // 0 = red, 120 = green
    : ((1 - score) * 120).toFixed(0);
  const color = `hsl(${hue}, 75%, 52%)`;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={9}
      />
      <circle
        cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke={color} strokeWidth={9}
        strokeDasharray={`${progress} ${circ}`}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: "stroke-dasharray 0.9s ease" }}
      />
      <text
        x={size / 2} y={size / 2 + 6}
        textAnchor="middle"
        fill={color}
        fontSize={15}
        fontWeight={700}
        fontFamily="'DM Sans', sans-serif"
      >
        {Math.round(score * 100)}
      </text>
    </svg>
  );
}
