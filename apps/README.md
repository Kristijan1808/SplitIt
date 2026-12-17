# SplitIt

This version includes bill-image parsing with OpenAI.

## Bill image flow

1. `GroupAddExpensePage` lets the user select a bill image.
2. React sends the image as `multipart/form-data` to `POST /ai/parse-bill`.
3. The API receives the image in memory and passes it to `ChatGptService`.
4. `ChatGptService` sends the image to the OpenAI Responses API with structured JSON output.
5. The API returns recognized items and an incomplete-result flag when some receipt lines could not be read.
6. React replaces the current draft item rows with the recognized bill items, leaving their participant assignments empty so they can be assigned manually.

The OpenAI API key is never sent to the browser.

## Configuration

In `api/.env` set:

```env
OPENAI_API_KEY="your-openai-api-key"
OPENAI_BILL_MODEL="gpt-5.5"
GOOGLE_CLIENT_ID="your-google-oauth-client-id"
```

For Google registration and sign-in, create a Google OAuth 2.0 Web application client. Set its client ID in both `api/.env` as `GOOGLE_CLIENT_ID` and `web/.env` as `VITE_GOOGLE_CLIENT_ID`. Add the web app's development and production origins to the OAuth client's authorized JavaScript origins. Google-verified email addresses become usernames. Apply the API Prisma migrations before deploying this feature.

The uploaded image is limited to 10 MB and accepted formats are JPEG, PNG, WebP, and GIF.

## Registered-only groups

Creating a registered-only group requires a signed-in account. The creator is added as a participant using their account username, and each signed-in member who joins with the group code and password gets one account-linked participant automatically. Registered-only groups do not allow manually adding participants. Participant ownership is linked by account ID, not inferred from a matching name.

Apply the API migrations before deploying the registered-only participant flow:

```bash
cd api
npx prisma migrate deploy
```

## Subscription administration

The subscription API supports user-scoped and group-scoped offers, manually granted/revoked subscriptions, and an audit log. A group-scoped subscription applies to the whole group. Administrators create immutable offers with a price and selected capabilities; offer names and descriptions are translation keys stored in the database. Add each key to every language dictionary in `web/src/i18n.ts`. The public `/subscriptions/offers` catalog lists active offers and prices by scope. Checkout and payment processing are not connected; subscriptions are granted manually by an administrator.

Apply all API Prisma migrations, then promote the intended administrator directly in the database:

```sql
UPDATE users SET "isAdmin" = true WHERE username = 'your-admin-username';
```

The administration API checks this database flag on every request. To include the web route `/administration/protected` in a web build, set `VITE_ENABLE_ADMINISTRATION=true` in the web build environment; it is omitted by default. This flag only controls the UI route—the API remains protected regardless of the flag.

## Subscription action limits

The predefined `BILL_IMAGE_PARSE` action is checked before upload in the web app and reserved again by the API before calling OpenAI. Offers can include receipt scanning and set daily, weekly, and monthly limits; leave a limit blank for unlimited usage in that window. Missing capability means the action is not included. Windows reset at 00:00 UTC, on Monday 00:00 UTC, and on the first day of each UTC month. Requests are reserved transactionally so simultaneous scans cannot exceed a limit; completed and failed OpenAI attempts both count toward usage. New action types must be implemented in code and added to the Prisma `SubscriptionAction` enum/migration before they can be offered.

Each subscription stores its lifetime and current-window counters. The protected administration screen shows the lifetime scan total for each subscription. Apply the additive scan-quota migration before deploying these controls.

## Install

API:

```bash
cd api
npm install
npm run build
npm run dev
```

Web:

```bash
cd web
npm install
npm run dev
```
