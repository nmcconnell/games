const GROUND = 170;

/** [x, width, height] for the background streetwall. */
const backdrop: [number, number, number][] = [
  [10, 44, 58], [58, 36, 82], [98, 52, 66], [154, 30, 98], [190, 46, 74], [240, 40, 104],
  [388, 44, 88], [436, 34, 112], [474, 50, 80], [620, 42, 94], [668, 26, 70], [812, 40, 102],
  [856, 54, 76], [914, 34, 92], [1046, 46, 84], [1096, 38, 108], [1138, 52, 70],
];

/** A stylised Chicago skyline over Grant Park and the lakefront. */
export function Skyline({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1200 200"
      preserveAspectRatio="xMidYMax slice"
      className={className}
      aria-hidden
    >
      <g className="text-foreground" fill="currentColor" opacity={0.16}>
        {backdrop.map(([x, w, h]) => (
          <rect key={x} x={x} y={GROUND - h} width={w} height={h} />
        ))}
      </g>
      <g className="text-foreground" fill="currentColor" opacity={0.82}>
        {/* Willis Tower: stepped bundled tubes and twin antennas. */}
        <rect x={290} y={GROUND - 112} width={74} height={112} />
        <rect x={298} y={GROUND - 140} width={52} height={28} />
        <rect x={306} y={GROUND - 160} width={34} height={20} />
        <rect x={312} y={GROUND - 192} width={3} height={32} />
        <rect x={331} y={GROUND - 186} width={3} height={26} />
        {/* Trump International: setbacks and spire. */}
        <rect x={548} y={GROUND - 100} width={46} height={100} />
        <rect x={554} y={GROUND - 126} width={34} height={26} />
        <rect x={560} y={GROUND - 144} width={22} height={18} />
        <rect x={570} y={GROUND - 170} width={2.5} height={26} />
        {/* Aqua. */}
        <path d={`M700 ${GROUND} V${GROUND - 104} q6 4 0 9 q8 5 0 10 q8 5 0 10 h34 V${GROUND} z`} />
        {/* Aon Center. */}
        <rect x={756} y={GROUND - 136} width={44} height={136} />
        {/* John Hancock Center: tapered with antennas. */}
        <path d={`M960 ${GROUND} L966 ${GROUND - 146} H996 L1002 ${GROUND} z`} />
        <rect x={972} y={GROUND - 176} width={3} height={30} />
        <rect x={987} y={GROUND - 172} width={3} height={26} />
        {/* Mid-rise infill. */}
        <rect x={372} y={GROUND - 70} width={22} height={70} />
        <rect x={500} y={GROUND - 62} width={40} height={62} />
        <rect x={604} y={GROUND - 78} width={30} height={78} />
        <rect x={806} y={GROUND - 64} width={46} height={64} />
        <rect x={900} y={GROUND - 84} width={46} height={84} />
        <rect x={1010} y={GROUND - 58} width={40} height={58} />
      </g>
      <g className="text-primary" fill="currentColor">
        {Array.from({ length: 40 }, (_, i) => (
          <circle key={i} cx={i * 31 + 8} cy={GROUND + 2 - (i % 3) * 2} r={13 + (i % 4) * 2} />
        ))}
        <rect x={0} y={GROUND} width={1200} height={14} />
      </g>
      <rect x={0} y={GROUND + 14} width={1200} height={16} className="text-ring" fill="currentColor" opacity={0.85} />
      <path
        d={`M0 ${GROUND + 22} H1200`}
        className="text-surface"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeDasharray="10 14"
        opacity={0.6}
      />
    </svg>
  );
}
