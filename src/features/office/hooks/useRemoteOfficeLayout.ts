"use client";

import { useEffect, useMemo, useState } from "react";
import type { OfficeLayoutSnapshot } from "@/lib/office/layoutSnapshot";

type UseRemoteOfficeLayoutParams = {
  enabled: boolean;
  presenceUrl: string;
  sessionId?: string;
  userId?: string;
  token?: string | null;
  pollIntervalMs?: number;
};

type UseRemoteOfficeLayoutResult = {
  loaded: boolean;
  error: string | null;
  snapshot: OfficeLayoutSnapshot | null;
};

export const useRemoteOfficeLayout = ({
  enabled,
  presenceUrl,
  sessionId,
  userId,
  token,
  pollIntervalMs = 10_000,
}: UseRemoteOfficeLayoutParams): UseRemoteOfficeLayoutResult => {
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<OfficeLayoutSnapshot | null>(null);
  const active = (enabled || Boolean(sessionId)) && (presenceUrl.trim().length > 0 || Boolean(sessionId));
  const requestUrl = useMemo(() => {
    if (!active) return "";
    const searchParams = new URLSearchParams({ source: "remote" });
    
    if (sessionId) {
      searchParams.set("sessionId", sessionId);
    } else if (typeof window !== "undefined") {
      const urlSearchParams = new URLSearchParams(window.location.search);
      const sid = urlSearchParams.get("sessionId");
      if (sid) {
        searchParams.set("sessionId", sid);
      }
    }
    
    if (userId) {
      searchParams.set("userId", userId);
    } else if (typeof window !== "undefined") {
      const urlSearchParams = new URLSearchParams(window.location.search);
      const uid = urlSearchParams.get("userId");
      if (uid) {
        searchParams.set("userId", uid);
      }
    }

    if (token) {
      searchParams.set("token", token);
    } else if (typeof window !== "undefined") {
      const urlSearchParams = new URLSearchParams(window.location.search);
      const utok = urlSearchParams.get("token");
      if (utok) {
        searchParams.set("token", utok);
      }
      if (urlSearchParams.get("dashboard") === "1") {
        searchParams.set("dashboard", "1");
      }
    }
    
    return `/api/office/layout?${searchParams.toString()}`;
  }, [active, sessionId, userId, token]);

  useEffect(() => {
    if (!active || !requestUrl) return;
    let cancelled = false;
    let intervalId: number | null = null;
    const loadSnapshot = async () => {
      try {
        const response = await fetch(requestUrl, { cache: "no-store" });
        const payload = (await response.json()) as
          | { snapshot: OfficeLayoutSnapshot | null }
          | { error?: string };
        if (!response.ok) {
          const errorMessage =
            typeof payload === "object" &&
            payload !== null &&
            "error" in payload &&
            typeof payload.error === "string"
              ? payload.error
              : "Failed to load remote office layout.";
          throw new Error(errorMessage);
        }
        if (cancelled) return;
        if (
          typeof payload === "object" &&
          payload !== null &&
          "snapshot" in payload
        ) {
          setSnapshot(payload.snapshot ?? null);
        }
        setError(null);
      } catch (loadError) {
        if (cancelled) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Failed to load remote office layout.",
        );
      } finally {
        if (!cancelled) {
          setLoaded(true);
        }
      }
    };
    void loadSnapshot();
    intervalId = window.setInterval(() => {
      void loadSnapshot();
    }, Math.max(2_500, pollIntervalMs));
    return () => {
      cancelled = true;
      if (intervalId !== null) {
        window.clearInterval(intervalId);
      }
    };
  }, [active, pollIntervalMs, requestUrl]);

  return {
    loaded: active ? loaded : false,
    error: active ? error : null,
    snapshot: active ? snapshot : null,
  };
};
