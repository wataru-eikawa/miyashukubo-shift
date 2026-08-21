# 宮宿房 シフト管理Webアプリ

スタッフがスマートフォンから勤務希望（○△×）を提出し、店長が全員分を一覧で確認できるWebアプリ。

公開URL： https://miyashukubo-shift.vercel.app

## 運用メモ

- データベースは Neon（Vercelのマーケットプレイス経由・Freeプラン・シンガポール）。
- `DATABASE_URL` と `SESSION_SECRET` は Vercel の環境変数に設定済み。
- `/api/setup` は環境変数 `SETUP_TOKEN` が設定されている時だけ動作する。
  初期セットアップ済みのため、通常は `SETUP_TOKEN` を設定しない（＝404）。
  今後テーブルを追加したい時だけ、一時的に `SETUP_TOKEN` を設定して実行し、終わったら削除する。

## 構成

| 役割 | 使うもの |
| --- | --- |
| 画面・サーバー処理 | Next.js 16（App Router / Server Actions） |
| ホスティング | Vercel |
| データベース | Neon PostgreSQL |
| ログイン | 名前＋パスワードの独自認証（bcryptハッシュ／HttpOnly Cookie） |

## 初期セットアップ

1. Neon でプロジェクトを作り、接続文字列を取得する
2. `.env.local` を作る（`.env.local.example` をコピー）

   ```
   DATABASE_URL="postgresql://..."
   SESSION_SECRET="32文字以上のランダム文字列"
   ```

3. テーブル作成と初期スタッフ登録

   ```
   npm run db:setup
   ```

   実行すると、管理者と8名分の「初回登録コード」が画面に表示される。
   このコードは再表示できないため、控えておくこと（再発行は管理画面から可能）。

4. 開発サーバー

   ```
   npm run dev
   ```

## 使い方

### スタッフ

1. `/login` を開く → 「はじめての方（初回登録）」
2. 名前・登録コード・新しいパスワードを入力
3. 以後は名前＋パスワードでログイン
4. 各日を ○（勤務できる）／△（条件つき）／×（勤務できない）でタップ
   - △ を選ぶとコメント欄が出る（例：17時以降なら可）
   - もう一度同じ記号を押すと未入力に戻る
5. 「保存」で途中まで保存、「希望を提出する」で提出完了

### 店長（管理者）

- `/admin` … 提出済／未提出の人数、直近の募集
- `/admin/periods` … 月ごとの募集作成、受付開始・締切、締切日時の変更
- `/admin/periods/[id]` … 紙のシフト表に近い全員分の一覧（横スクロール）、△コメント一覧、提出状況、CSVダウンロード
- `/admin/staff` … スタッフ追加、表示順、停止・再開、登録コード再発行（＝パスワードリセット）
- 一覧のスタッフ名をタップすると、店長が代理で入力・修正できる（変更は `audit_logs` に記録）

## セキュリティ

- パスワードは bcrypt でハッシュ化して保存（平文保存なし）
- セッションは HttpOnly / SameSite=Lax / 本番は Secure の Cookie
- 他人のシフトは、URLを直接書き換えてもサーバー側で拒否（`app/shift/actions.ts`・`app/shift/[userId]/[periodId]/page.tsx`）
- ログイン・初回登録とも 5回失敗で15分ロック
- パスワード再設定・停止時は `session_version` を進めて既存セッションを無効化

## データベース

`scripts/migrate.mjs` にすべての定義がある。

- `users` … スタッフ（`role`, `display_order`, `is_active`）
- `registration_tokens` … 初回登録・パスワードリセット用コード（ハッシュ保存・30日有効）
- `shift_periods` … 月ごとの募集（`draft` / `open` / `closed`）
- `shift_requests` … 各日の希望（`available` / `conditional` / `unavailable` ＋コメント）
- `shift_submissions` … 提出状況
- `audit_logs` … 店長による代理編集などの操作記録

## 今後の拡張（第2段階以降）

- PWA（ホーム画面追加）
- 確定シフトの登録・通知（LINE / メール / Web Push）
- 必要人数の設定と自動シフト作成
- 時間帯希望（昼のみ・夜のみ・17時以降）
