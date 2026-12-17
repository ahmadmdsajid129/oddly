import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/providers/AuthProvider";
import { api } from "./api";
import { getSyncedNowMs } from "./server-clock";
import { previousDrop } from "./yesterday-twin";
import { useState, useEffect } from "react";

export function useHomeHistory(enabled = true) {
  const { account, isLoading } = useAuth();
  const yesterday = () => previousDrop(new Date(getSyncedNowMs()));
  const [day, setDay] = useState(yesterday);
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => setDay(yesterday()), 10000);
    return () => clearInterval(timer);
  }, [enabled]);
  const owner = account?.id ?? "guest";
  const history = useQuery({
    queryKey: ["home-history", owner, day],
    queryFn: () => api.history.get({ limit: 30 }),
    enabled: enabled && !isLoading,
    staleTime: 15000,
    gcTime: 0,
    retry: false,
  });
  return { day, owner, history: history.data?.ok && !history.isError ? history.data : undefined };
}
