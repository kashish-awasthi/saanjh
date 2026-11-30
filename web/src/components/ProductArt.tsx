// Product picture. Uses the uploaded photo when there is one; otherwise draws a simple
// garment illustration in the product's colour with a block-print motif, so the demo
// store looks finished without stock photos.

type Props = { name: string; category?: string; color?: string; image?: string; className?: string };

const SHAPES: Record<string, string> = {
  kurtas: "M70 30 L90 22 Q100 34 110 22 L130 30 L152 70 L136 78 L128 62 L128 178 L72 178 L72 62 L64 78 L48 70 Z",
  shirts: "M70 32 L90 24 L100 40 L110 24 L130 32 L154 66 L138 76 L128 60 L128 160 L72 160 L72 60 L62 76 L46 66 Z",
  dresses: "M80 28 L92 24 Q100 34 108 24 L120 28 L122 70 L150 178 L50 178 L78 70 Z",
  sarees: "M60 40 Q100 20 140 40 L140 170 Q100 182 60 170 Z M60 40 L140 170",
  "co-ord-sets": "M72 28 L90 22 Q100 32 110 22 L128 28 L144 62 L130 68 L126 58 L126 104 L74 104 L74 58 L70 68 L56 62 Z M74 112 L126 112 L132 182 L106 182 L100 132 L94 182 L68 182 Z",
  accessories: "M62 74 L138 74 L146 174 L54 174 Z M80 74 Q80 40 100 40 Q120 40 120 74",
};

function shade(hex: string, amt: number) {
  const n = parseInt(hex.replace("#", ""), 16);
  const c = (v: number) => Math.max(0, Math.min(255, v + amt));
  return `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
}

export default function ProductArt({ name, category = "kurtas", color = "#8c2f39", image, className = "" }: Props) {
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt={name} className={`h-full w-full object-cover ${className}`} loading="lazy" />;
  }
  const path = SHAPES[category] ?? SHAPES.kurtas;
  const light = parseInt(color.slice(1, 3), 16) + parseInt(color.slice(3, 5), 16) + parseInt(color.slice(5, 7), 16) > 600;
  const motif = light ? shade(color, -60) : shade(color, 70);
  const id = `m${name.replace(/[^a-z]/gi, "").slice(0, 12)}${color.slice(1)}`;
  return (
    <svg viewBox="0 0 200 200" role="img" aria-label={name} className={`h-full w-full ${className}`} preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id={id} width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="7" cy="7" r="1.6" fill={motif} opacity="0.55" />
          <path d="M0 0 L3 0 M11 14 L14 14" stroke={motif} strokeWidth="0.8" opacity="0.4" />
        </pattern>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f6efe4" />
          <stop offset="1" stopColor="#ebe1d1" />
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill={`url(#${id}bg)`} />
      <ellipse cx="100" cy="186" rx="56" ry="5" fill="#000" opacity="0.06" />
      <path d={path} fill={color} stroke={shade(color, -40)} strokeWidth="1.2" strokeLinejoin="round" />
      <path d={path} fill={`url(#${id})`} />
    </svg>
  );
}
