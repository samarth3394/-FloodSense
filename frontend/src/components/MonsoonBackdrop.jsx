import monsoonHero from "../assets/monsoon-hero.jpg";

export function MonsoonBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Dramatic Western Ghats / Sahyadri monsoon clouds photograph */}
      <img
        src={monsoonHero}
        alt="Dramatic monsoon clouds over lush green hills"
        className="h-full w-full object-cover object-center"
      />

      {/* Storm-teal depth + warm golden horizon break on right (matching reference) */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 72% 62%, rgba(235, 193, 115, 0.30) 0%, rgba(45, 72, 78, 0.25) 38%, rgba(12, 24, 29, 0.62) 100%)",
        }}
      />

      {/* Subtle lightning bolt & vertical horizon glow */}
      <svg
        viewBox="0 0 1200 700"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full opacity-55"
      >
        <defs>
          <filter id="boltGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <path
          d="M525,210 L505,285 L528,292 L495,380 L515,386 L482,470"
          fill="none"
          stroke="rgba(224, 244, 255, 0.85)"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          filter="url(#boltGlow)"
        />
      </svg>

      {/* Seamless bottom fade into #162328 */}
      <div
        className="absolute inset-x-0 bottom-0 h-32"
        style={{
          background:
            "linear-gradient(to bottom, rgba(22, 35, 40, 0) 0%, rgba(22, 35, 40, 0.72) 70%, #162328 100%)",
        }}
      />
    </div>
  );
}
