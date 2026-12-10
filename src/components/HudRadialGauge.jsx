const CENTER = 100;
const RADIUS = 72;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
const TICK_COUNT = 48;

function tickCoordinates(index) {
  const angle = (index / TICK_COUNT) * Math.PI * 2 - Math.PI / 2;
  const innerRadius = index % 4 === 0 ? 84 : 87;
  const outerRadius = 92;
  return {
    x1: CENTER + Math.cos(angle) * innerRadius,
    y1: CENTER + Math.sin(angle) * innerRadius,
    x2: CENTER + Math.cos(angle) * outerRadius,
    y2: CENTER + Math.sin(angle) * outerRadius
  };
}

export default function HudRadialGauge({ score, progress = 0, percent }) {
  const safeProgress = Math.max(0, Math.min(100, Number(progress) || 0));
  const dashOffset = CIRCUMFERENCE * (1 - safeProgress / 100);

  return (
    <div className="hud-radial-gauge" role="img" aria-label={`Nilai akhir ${score}${percent ? `, ${percent}` : ''}`}>
      <svg className="hud-radial-gauge-svg" viewBox="0 0 200 200" aria-hidden="true">
        <g className="hud-radial-gauge-ticks">
          {Array.from({ length: TICK_COUNT }, (_, index) => {
            const tick = tickCoordinates(index);
            return <line key={index} {...tick} />;
          })}
        </g>
        <circle className="hud-radial-gauge-track" cx={CENTER} cy={CENTER} r={RADIUS} />
        <circle
          className="hud-radial-gauge-progress"
          cx={CENTER}
          cy={CENTER}
          r={RADIUS}
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
        />
        <text className="hud-radial-gauge-score" x={CENTER} y="98">{score}</text>
        <text className="hud-radial-gauge-percent" x={CENTER} y="122">{percent || 'NILAI AKHIR'}</text>
      </svg>
    </div>
  );
}
