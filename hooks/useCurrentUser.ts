"use client";

import { useCallback, useEffect, useState } from "react";

import type { AuthContext } from "@/types/auth";

type MeResponse = {
  success: true;
  data: AuthContext;
};

type CurrentUserState = {
  user: AuthContext | null;
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
};

export function useCurrentUser(): CurrentUserState {
  const [user, setUser] = useState<AuthContext | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);

    try {
      const response = await fetch("/api/auth/me", {
        method: "GET",
        credentials: "include"
      });

      if (!response.ok) {
        setUser(null);
        setError("Unable to load user");
        return;
      }

      const payload = (await response.json()) as MeResponse;
      setUser(payload.data);
      setError(null);
    } catch {
      setUser(null);
      setError("Unable to load user");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return { user, isLoading, error, refresh };
}
