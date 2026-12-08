import monsoonHero from "../assets/monsoon-hero.jpg";

export function MonsoonBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Dramatic Western Ghats / Sahyadri monsoon clouds photograph */}
      <img
        src={monsoonHero}
        alt="Dramatic monsoon clouds over lush green Western Ghats hills"
        className="h-full w-full object-cover object-center"
      />

      {/* Side readability tint */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(275deg, rgba(14, 24, 29, 0.65) 0%, rgba(16, 28, 34, 0.30) 52%, rgba(15, 25, 30, 0.28) 100%)",
        }}
      />

      {/* Seamless bottom fade into #162328 so there is zero hard strip */}
      <div
        className="absolute inset-x-0 bottom-0 h-44"
        style={{
          background:
            "linear-gradient(to bottom, rgba(22, 35, 40, 0) 0%, rgba(22, 35, 40, 0.72) 65%, #162328 100%)",
        }}
      />
    </div>
  );
}
