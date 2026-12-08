import monsoonHero from "../assets/monsoon-hero.jpg";

export function MonsoonBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Real storm clouds over green fields photograph */}
      <img
        src={monsoonHero}
        alt="Monsoon storm clouds over green fields"
        className="h-full w-full object-cover object-center"
      />

      {/* Subtle atmospheric readability overlay */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(105deg, rgba(14, 27, 32, 0.72) 0%, rgba(18, 34, 40, 0.42) 50%, rgba(15, 26, 31, 0.48) 100%)",
        }}
      />
    </div>
  );
}
