import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 説明書用のデモモード（MANUAL_DEMO=1）で使う組み込みPostgres。
  // バンドルするとWASMの読み込みに失敗するため、そのままNodeに読ませる。
  serverExternalPackages: ["@electric-sql/pglite"],
};

export default nextConfig;
