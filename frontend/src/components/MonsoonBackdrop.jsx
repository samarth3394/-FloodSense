import stormUhdHero from "../assets/storm-uhd-hero.jpg";

export function MonsoonBackdrop() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Crisp 2.4K UHD photograph: dramatic dark storm clouds over lush green fields */}
      <img
        src={stormUhdHero}
        alt="Dramatic dark storm clouds over lush green fields"
        className="h-full w-full object-cover object-center"
      />

      {/* Light contrast gradient only for text legibility — preserves full image clarity */}
      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(95deg, rgba(10, 20, 24, 0.56) 0%, rgba(12, 24, 29, 0.22) 55%, rgba(10, 20, 24, 0.30) 100%)",
        }}
      />

      {/* Seamless bottom fade into deep forest-moss (#132217) matching the green fields */}
      <div
        className="absolute inset-x-0 bottom-0 h-32"
        style={{
          background:
            "linear-gradient(to bottom, rgba(19, 34, 23, 0) 0%, rgba(19, 34, 23, 0.72) 68%, #132217 100%)",
        }}
      />
    </div>
  );
}
