// On this deployment the optional AI second look is switched off; the rules engine result is complete on its own.
export const config = { runtime: "edge" };
export default function handler(): Response {
  return Response.json({ available: false, error: "AI second look is switched off on this deployment. The rules engine result above is complete on its own." });
}
