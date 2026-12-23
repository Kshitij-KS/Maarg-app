import { manifestFile } from "@/lib/manifest";

export const dynamic = "force-static";
export const GET = () => manifestFile("en");
