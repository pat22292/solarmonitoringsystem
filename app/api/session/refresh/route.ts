import { redirect } from "next/navigation";
import { getSession, refreshSessionIfNeeded } from "@/lib/session";

function safeNext(value: string | null): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/dashboard";
  }
  return value;
}

export async function GET(request: Request) {
  const next = safeNext(new URL(request.url).searchParams.get("next"));
  const session = await refreshSessionIfNeeded(await getSession());
  if (!session) redirect("/login");
  redirect(next);
}
