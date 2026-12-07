"use client";

import type { LucideIcon } from "lucide-react";
import { Building2, Check, Footprints, MountainSnow, Utensils, Waves } from "lucide-react";
import type { TravelStyle } from "../../lib/profile-options";

type TravelStyleOptionProps = {
  style: {
    id: TravelStyle;
    label: string;
    description: string;
    icon: string;
  };
  checked: boolean;
  onChange: () => void;
};

const icons: Record<TravelStyle, LucideIcon> = {
  "slow-stays": Footprints,
  "city-weekends": Building2,
  "nature-trips": MountainSnow,
  "food-focused": Utensils,
  "coastal-rest": Waves,
};

export function TravelStyleOption({ style, checked, onChange }: TravelStyleOptionProps) {
  const Icon = icons[style.id];

  return (
    <label className={`flex min-h-[96px] cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors focus-within:ring-2 focus-within:ring-[#377d62] focus-within:ring-offset-2 ${checked ? "border-2 border-[#377d62] bg-[#eef5ed]" : "border-[#c8d4ca] bg-[#f8f7f1] hover:border-[#a8c4ad]"}`}>
      <Icon aria-hidden="true" size={20} strokeWidth={1.8} className="mt-0.5 shrink-0 text-[#245943]" />
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-bold text-[#1d2928]">{style.label}</span>
        <span className="mt-1 block text-xs leading-5 text-[#718078]">{style.description}</span>
      </span>
      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border ${checked ? "border-[#377d62] bg-[#377d62] text-white" : "border-[#a8b7aa] bg-white text-transparent"}`}>
        <input type="checkbox" checked={checked} onChange={onChange} className="sr-only" />
        <Check aria-hidden="true" size={14} strokeWidth={3} />
      </span>
    </label>
  );
}
