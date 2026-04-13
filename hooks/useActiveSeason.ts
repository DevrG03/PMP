"use client";

import { useMemo } from "react";

export type ActiveSeason = {
  id: string;
  label: string;
  isPublished: boolean;
};

type ActiveSeasonState = {
  season: ActiveSeason;
  isLoading: boolean;
  error: string | null;
};

function getSeasonLabel(date: Date) {
  const month = date.getMonth() + 1;
  const year = date.getFullYear();

  if (month >= 1 && month <= 6) {
    return `${year} Spring`;
  }

  return `${year} Fall`;
}

export function useActiveSeason(): ActiveSeasonState {
  const season = useMemo<ActiveSeason>(() => {
    const label = getSeasonLabel(new Date());

    return {
      id: label.toLowerCase().replace(/\s+/g, "-"),
      label,
      isPublished: false
    };
  }, []);

  return {
    season,
    isLoading: false,
    error: null
  };
}
