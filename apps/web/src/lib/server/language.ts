import { cookies } from "next/headers";
import type { Language } from "../page-text";

export async function requestLanguage(): Promise<Language> {
  return (await cookies()).get("foodmap_language")?.value === "vi" ? "vi" : "ja";
}
