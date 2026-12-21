import stormUhdHero from "../assets/storm-uhd-hero.jpg";

export function MonsoonBackdrop() {
  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden">

      <img
        src={stormUhdHero}
        alt="Dramatic dark storm clouds over lush green fields"
        className="h-full w-full object-cover object-center"
      />

      <div
        className="absolute inset-0"
        style={{
          background:
            "linear-gradient(95deg, rgba(10, 20, 24, 0.56) 0%, rgba(12, 24, 29, 0.24) 55%, rgba(10, 20, 24, 0.32) 100%)",
        }}
      />
    </div>
  );
}
