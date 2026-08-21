import { NextResponse } from "next/server";
import { runSetup } from "@/lib/schema";

export const dynamic = "force-dynamic";

/**
 * 初期セットアップ用の入口。
 * 環境変数 SETUP_TOKEN が設定されていて、かつ一致した場合のみ動作する。
 * セットアップ後は Vercel から SETUP_TOKEN を削除して無効化すること。
 */
export async function GET(request: Request) {
  const expected = process.env.SETUP_TOKEN;
  const given = new URL(request.url).searchParams.get("token");

  if (!expected || !given || given !== expected) {
    return new NextResponse("Not Found", { status: 404 });
  }

  try {
    const result = await runSetup();
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("setup failed", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
