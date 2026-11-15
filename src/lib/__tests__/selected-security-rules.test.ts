import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  resolve(process.cwd(), "drizzle/migrations/0003_tighten_selected_public_access.sql"),
  "utf8"
);
const blogHook = readFileSync(resolve(process.cwd(), "src/hooks/useBlog.ts"), "utf8");
const publicAdContext = readFileSync(resolve(process.cwd(), "src/contexts/AdSettingsContext.tsx"), "utf8");
const adminAdEditor = readFileSync(resolve(process.cwd(), "src/components/admin/AdSenseSettings.tsx"), "utf8");
const marketRepository = readFileSync(resolve(process.cwd(), "src/repositories/marketPrices.ts"), "utf8");
const hostingerUploads = readFileSync(resolve(process.cwd(), "hostinger-backend/routes/uploads.js"), "utf8");
const mysqlMarketPrices = readFileSync(resolve(process.cwd(), "hostinger-backend/routes/marketPrices.js"), "utf8");
const mysqlAdSettings = readFileSync(resolve(process.cwd(), "hostinger-backend/routes/adSettings.js"), "utf8");
const mysqlSchemaBootstrap = readFileSync(resolve(process.cwd(), "hostinger-backend/config/initDatabase.js"), "utf8");
const mcpBundle = readFileSync(resolve(process.cwd(), "supabase/functions/mcp/index.ts"), "utf8");
const mcpMarketTool = readFileSync(resolve(process.cwd(), "src/lib/mcp/tools/list_market_prices.ts"), "utf8");

describe("selected security rules across application paths", () => {
  it("limits public ad settings to display fields and keeps editing admin-only", () => {
    expect(migration).toMatch(/CREATE POLICY "Admins can read ad settings"[\s\S]*?has_role\(auth\.uid\(\), 'admin'/);
    expect(migration).toMatch(/CREATE OR REPLACE VIEW public\.ad_settings_public[\s\S]*?FROM public\.ad_settings/);
    expect(publicAdContext).toMatch(/\.from\("ad_settings_public"\)/);
    expect(adminAdEditor).toMatch(/\.from\("ad_settings"\)/);
    expect(mysqlAdSettings).toMatch(/SELECT ad_client_id, header_ad_enabled/);
    expect(mysqlSchemaBootstrap).toMatch(/ensureMarketPriceOwnerColumn/);
  });

  it("allows safe public market reads and binds new submissions to their authenticated owner", () => {
    expect(migration).toMatch(/CREATE POLICY "Contributors insert own market prices"[\s\S]*?auth\.uid\(\) = user_id/);
    expect(migration).toMatch(/CREATE OR REPLACE VIEW public\.market_prices_public[\s\S]*?FROM public\.market_prices/);
    expect(marketRepository).toMatch(/\.from\("market_prices_public"\)/);
    expect(marketRepository).toMatch(/user_id: userData\.user\.id/);
    expect(mysqlMarketPrices).toMatch(/user_id, created_at, updated_at/);
    expect(mysqlMarketPrices).toMatch(/req\.user\.id/);
    expect(mysqlMarketPrices).toMatch(/SELECT id, fish_name, fish_name_bn, price_per_kg/);
    expect(mcpBundle).toMatch(/from\("market_prices_public"\)/);
    expect(mcpBundle).not.toMatch(/from\("market_prices"\)/);
    expect(mcpMarketTool).toMatch(/from\("market_prices_public"\)/);
    expect(mcpMarketTool).toMatch(/district\.ilike[\s\S]*market_name\.ilike/);
  });

  it("validates referral click logging and prevents direct inserts", () => {
    expect(migration).toMatch(/DROP POLICY IF EXISTS "Anyone can log click"/);
    expect(migration).toMatch(/upper\(c\.code\) = upper\(trim\(p_code\)\)[\s\S]*?c\.is_active = true/);
    expect(migration).toMatch(/REVOKE INSERT ON public\.partner_referral_clicks FROM anon, authenticated/);
    expect(migration).toMatch(/GRANT EXECUTE ON FUNCTION public\.log_partner_referral_click/);
  });

  it("uses user-specific blog image folders in both storage modes", () => {
    expect(migration).toMatch(/bucket_id = 'blog-images'[\s\S]*?\(storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)::text\)/);
    expect(blogHook).toMatch(/`\$\{user\.id\}\/\$\{post\.id\}\//);
    expect(hostingerUploads).toMatch(/ownerFolder !== String\(req\.user\.id\)/);
    expect(hostingerUploads).toMatch(/authenticateToken,[\s\S]*?requireOwnBlogImageFolder/);
  });
});