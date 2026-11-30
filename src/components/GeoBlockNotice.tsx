import { Globe2 } from "lucide-react";

/** Shown when ENABLE_GEO_BLOCK=true and the visitor's region is restricted. */
export function GeoBlockNotice({ country }: { country?: string | null }) {
  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-amber-400/30 bg-amber-400/5 p-8 text-center">
      <span className="mx-auto flex size-14 items-center justify-center rounded-full bg-amber-400/15">
        <Globe2 className="size-7 text-amber-300" aria-hidden />
      </span>
      <h1 className="mt-5 text-2xl font-black text-white">PitchCall isn&apos;t available in your region</h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-400">
        Social prediction games aren&apos;t offered in {country ? <strong className="text-slate-200">{country}</strong> : "your location"} yet.
        PitchCall is free-to-play: Game Coins are virtual, have no cash value and can never be bought, deposited,
        withdrawn or redeemed.
      </p>
    </div>
  );
}
