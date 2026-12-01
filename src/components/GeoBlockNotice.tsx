import { Globe2 } from "lucide-react";

/** Shown when ENABLE_GEO_BLOCK=true and the visitor's region is restricted. */
export function GeoBlockNotice({ country }: { country?: string | null }) {
  return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <Globe2 className="mx-auto size-6 text-zinc-500" aria-hidden />
      <h1 className="mt-4 text-xl font-semibold tracking-tight text-white">Not available in your region</h1>
      <p className="mt-2 text-sm leading-relaxed text-zinc-500">
        PitchCall isn&apos;t offered in {country ? <strong className="text-zinc-300">{country}</strong> : "your location"} yet.
        Game Coins are virtual and have no cash value.
      </p>
    </div>
  );
}
