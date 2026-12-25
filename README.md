# May Kyi Tarot

A bilingual tarot reader with coin top-up through KBZPay and AYA Pay.

## Setup

1. Copy `.env.example` to `.env.local` and fill in the existing Supabase and Gemini values.
2. `npm install`
3. `npm run dev`

Readings spend coins from the signed-in wallet. Each new account receives 30 free coins once. Top-up slips stay pending until an admin approves them.

Card faces are the 1909 Rider–Waite–Smith scans from Wikimedia Commons (public domain in the United States). The card back is original artwork for this app.
