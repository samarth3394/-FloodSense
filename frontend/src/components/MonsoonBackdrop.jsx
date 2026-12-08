import monsoonHero from "../assets/monsoon-hero.jpg";

export function MonsoonBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Full-bleed storm clouds over green fields photograph */}
      <img
        src={monsoonHero}
        alt="Monsoon storm clouds over green fields"
        className="h-full w-full object-cover object-center"
      />

      {/* Light SaaS gradient overlay: clear image on left, readable on right */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(275deg, rgba(14, 24, 29, 0.62) 0%, rgba(16, 28, 34, 0.32) 52%, rgba(15, 25, 30, 0.14) 100%)",
        }}
      />
    </div>
  );
}
