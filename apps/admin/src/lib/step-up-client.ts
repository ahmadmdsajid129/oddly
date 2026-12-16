export async function requestStepUpToken(action: string, reason: string): Promise<string> {
  const res = await fetch("/v1/admin/step-up", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, reason }),
  });
  const json = await res.json();
  if (!res.ok || !json?.data?.token) {
    throw new Error(json?.error?.message ?? "Failed to mint step-up confirmation token");
  }
  return String(json.data.token);
}

