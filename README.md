# FindHope – Missing Person Finder

A full-stack community and police-coordinated missing-person platform built with HTML, CSS, vanilla JavaScript, and Node.js (`better-sqlite3`, Argon2id password hashing, dual Email/SMS OTP verification, mandatory Police 2FA, officer registration approval workflow, Midnight Blue + Teal Light/Dark theme, and FindHope AI Assistant).

## Run locally
1. Install Node.js 20+ (Node 24 recommended for native `crypto.argon2id`).
2. Open PowerShell in the project folder and run:

```powershell
cd C:\Users\HELLO\Desktop\missing_person_finder\missing_person_finder
npm install
npm start
```

3. Open `http://localhost:3000`.

Copy `.env.example` to `.env` to configure:
- **Email OTP & Notification Provider (`EMAIL_PROVIDER`):** `smtp` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`), or REST APIs `resend` (`RESEND_API_KEY`), `sendgrid` (`SENDGRID_API_KEY`), or `brevo` (`BREVO_API_KEY`) with `EMAIL_FROM`.
- **Indian DLT & Global SMS Provider (`SMS_PROVIDER`):** `msg91` (`MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID`, `MSG91_SENDER_ID`, `MSG91_PE_ID`), `fast2sms` (`FAST2SMS_API_KEY`, `FAST2SMS_ROUTE`, `FAST2SMS_TEMPLATE_ID`, `FAST2SMS_PE_ID`, `FAST2SMS_SENDER_ID`), `2factor`, `twilio`, or custom `webhook` (`SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN`) with `SMS_DLT_ENTITY_ID` and `SMS_DLT_TEMPLATE_OTP` for TRAI DLT compliance.
- **Police ID Policy (`POLICE_ID_REGEX`, `AUTHORIZED_POLICE_IDS`):** Configurable department ID validation regex and optional allowlist.
- **OTP Hash Secret (`OTP_HASH_SECRET`):** Strong server-side HMAC pepper for hashed 6-digit OTP challenges.
- **Initial SP Password (`SP_INITIAL_PASSWORD`):** Set in `.env` during initial fresh setup to bootstrap `SP-POLICE-01` (never committed or hardcoded in source).
- **AI Assistant:** `GEMINI_API_KEY`, `GEMINI_MODEL`, or `OPENAI_API_KEY`.

Run tests with:

```powershell
npm test
```

## Authentication & Security Features
- **Citizen Registration:** Strict Email, Indian Mobile (`+91` E.164 normalization), strong password complexity (8+ chars, uppercase, lowercase, digit, special character), dual 6-digit Email OTP + SMS OTP verification, 5-minute expiry, max 5 wrong tries, 60-second resend cooldown, single-use HMAC-hashed OTPs.
- **Police Registration & Mandatory 2FA:** Dual official Email + Indian Mobile OTP verification -> submits for Superintendent of Police (SP) review & approval (`Police Officer Management` tab) -> pending/rejected accounts cannot log in -> enforces Two-Factor Authentication OTP on every police sign-in.
- **Superintendent of Police (SP) Portal & Governance:** Separate **Superintendent of Police (SP)** login portal (`/api/sp/login`) with mandatory 2FA, jurisdictional oversight, **Police Officer Management**, **SP Requests & History** (for **Apply for New SP Account** submissions with official document inspection), and **Archived Cases** (archiving closed cases hides them from ordinary officers and allows SP retrieval).
- **Password Hashing & Session Protection:** Argon2id password storage (backward-compatible seamless upgrade from legacy scrypt hashes), temporary account lockout after 5 bad logins, suspicious sign-in detection & alerts, HTTP-only `SameSite=Strict` cookies, session expiry, and Account Security Settings (`2FA`, Contact Change with OTP + old-contact alerts, Active Sessions & Logout Other Sessions).
- **Non-Enumerating Recovery:** Forgot password supports Email or Indian Mobile OTP recovery without disclosing whether an account exists, and revokes existing sessions upon reset.

## Initial Superintendent of Police (SP) Account Setup
After a fresh-start reset, FindHope starts with zero sample citizens, zero police officers, and zero cases, plus one initial SP administrator account seeded securely from `SP_INITIAL_PASSWORD`:
- **Name:** `Nikhil`
- **Designation:** `Superintendent of Police`
- **Role:** `SP`
- **SP ID:** `SP-POLICE-01`
- **Email:** `spfindhope@gmail.com`
- **Mobile:** `9876543210` (`+919876543210`)
- **Police Station:** `JAYANAGAR`

### Logging in as SP & First-Login Security Requirement
1. Open the Login page and select **Superintendent of Police (SP)**.
2. Enter SP ID `SP-POLICE-01`, Email `spfindhope@gmail.com`, and the generated initial password from your secure setup output / `.env`, then complete the 6-digit 2FA verification code.
3. On first sign-in, FindHope flags the account (`mustChangePassword`) with a first-login security banner. Open **Security Settings** and update your SP password immediately.
4. Additional SP accounts can only be requested via **Apply for New SP Account** (with document upload) and activated by an existing active SP in **SP Requests & History**.
