export type Tea = { name: string; origin: string };

export async function getTea(id: string, signal: AbortSignal): Promise<Tea> {
  const answer = await fetch(`/api/teas/${encodeURIComponent(id)}`, { signal });
  if (!answer.ok) throw new Error(`The server said ${answer.status}`);
  return answer.json();
}
