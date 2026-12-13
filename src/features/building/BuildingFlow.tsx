

import { Search, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BuildingResponse } from "../../../shared/contract.ts";
import BuildingRecord from "./BuildingRecord";
import NewcomerTraps from "../newcomer/NewcomerTraps";
import { api, buttonClass, inputClass, labelClass, secondaryButtonClass } from "./ui";

function Skeleton() {
  return (
    <div aria-hidden className="grid animate-pulse gap-6 lg:grid-cols-[5fr_7fr] lg:gap-10">
      <div className="space-y-4">
        <div className="h-9 w-3/4 rounded bg-line" />
        <div className="h-56 rounded-xl bg-line" />
      </div>
      <div className="space-y-4">
        <div className="h-24 w-1/3 rounded bg-line" />
        <div className="h-24 rounded bg-line" />
        <div className="h-48 rounded-xl bg-line" />
      </div>
    </div>
  );
}

export default function BuildingFlow({ initialAddress }: { initialAddress: string }) {
  const [address, setAddress] = useState(initialAddress);
  const [query, setQuery] = useState(initialAddress);
  const [data, setData] = useState<BuildingResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const search = useCallback(async (value: string) => {
    const request = ++latest.current;
    setQuery(value);
    setBusy(true);
    setError("");
    setData(null);
    try {
      const result = await api<BuildingResponse>(`/api/building?address=${encodeURIComponent(value)}`, {
        cache: "no-store",
      });
      if (request === latest.current) setData(result);
    } catch (err) {
      if (request === latest.current) setError(err instanceof Error ? err.message : "The search did not finish.");
    } finally {
      if (request === latest.current) setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!initialAddress) return;
    const timer = setTimeout(() => search(initialAddress), 0);
    return () => clearTimeout(timer);
  }, [initialAddress, search]);

  return (
    <div className="space-y-8">
      <form
        className="max-w-2xl space-y-3"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          if (address.trim()) search(address.trim());
        }}
      >
        <label className={labelClass}>
          Street address in New York City
          <input
            className={inputClass}
            placeholder="For example, 260 Ocean Parkway, Brooklyn"
            autoComplete="street-address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </label>
        <button className={`${buttonClass} sm:w-auto`} disabled={!address.trim() || busy}>
          <Search aria-hidden className="size-5" />
          {busy ? "Checking city records" : "Check this building"}
        </button>
      </form>

      <div aria-live="polite">
        {busy && (
          <div className="space-y-4">
            <p className="font-bold">Reading 311 complaints and HPD violations. Large buildings take up to 15 seconds.</p>
            <Skeleton />
          </div>
        )}

        {error && (
          <div role="alert" className="flex max-w-2xl gap-3 rounded-xl border-2 border-high bg-high-wash p-4">
            <TriangleAlert aria-hidden className="mt-0.5 size-6 shrink-0 text-high" />
            <div className="space-y-3">
              <p>
                <strong>{error}</strong> Check the house number, street and borough, then try again.
              </p>
              <button className={secondaryButtonClass} onClick={() => search(query)}>
                Try again
              </button>
            </div>
          </div>
        )}

        {data && <BuildingRecord data={data} />}
      </div>

      <NewcomerTraps />
    </div>
  );
}
