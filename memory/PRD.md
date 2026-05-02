# Smart Food Bridge - PRD

## Problem Statement
Build a "Smart Food Bridge" food donation web app connecting food donors with NGOs in Indore, India with AI-powered food safety analysis.

## Architecture
- Frontend: React (CRA) + Tailwind CSS + shadcn/ui
- Backend: FastAPI + MongoDB
- AI: Gemini 2.5 Flash via emergentintegrations library
- Maps: Leaflet/OpenStreetMap
- Auth: JWT custom auth (bcrypt + PyJWT)

## User Personas
1. **Donor** - Individuals/restaurants sharing surplus food
2. **NGO** - Organizations collecting and distributing food
3. **Admin** - Platform administrator monitoring operations

## Core Requirements
- Registration with role selection (Donor/NGO)
- Admin sign-in with pre-seeded credentials
- 5 seeded verified NGOs in Indore
- Donor: Post donation with AI food safety analysis (Gemini), FSSAI expiry rules, photo upload
- NGO: Interactive map with donation pins, accept donations, OTP-based pickup verification
- Status timeline: Posted → Accepted → Collected → Delivered
- In-app notifications with polling
- Haversine distance query for nearest NGOs (20km)
- Admin dashboard with stats, user management, verified toggle

## What's Implemented (April 2026)
- [x] JWT auth (register, login, role-based access)
- [x] Admin seeding + 5 NGO seeding on startup
- [x] Donor Post Donation form with AI analysis (Gemini 2.5 Flash)
- [x] FSSAI expiry calculation (Veg=6h, Non-Veg=4h, Rice=4h, etc.)
- [x] Photo upload (base64, 1-3 photos)
- [x] NGO dashboard with Available/Accepted/Completed tabs
- [x] NGO Map with Leaflet/OpenStreetMap + donation markers
- [x] Accept donation with pickup time scheduling
- [x] 6-digit OTP generation sent to donor only
- [x] OTP verification to mark as collected
- [x] Mark as delivered flow
- [x] Status timeline component
- [x] In-app notifications with polling
- [x] Admin dashboard with stats, donations table, users table
- [x] Admin verified toggle (Yes/No switch)
- [x] Haversine distance query for nearby NGOs
- [x] WebSocket infrastructure for realtime
- [x] Sustainability theme (Cabinet Grotesk + Manrope, forest green palette)

## Prioritized Backlog
### P0 (Critical)
- None remaining

### P1 (Important)
- Supabase integration (user provided credentials, stored in .env)
- Email notifications for OTP
- Geolocation auto-detect for pickup address

### P2 (Nice to have)
- Donation photo storage via object storage (currently base64 in MongoDB)
- Analytics/reports for admin
- NGO profile pages
- Donation ratings/feedback
- PWA support for mobile

## Next Tasks
1. Test full end-to-end flow with real food images
2. Add Supabase auth integration if needed
3. Implement geolocation for auto-detecting pickup address
4. Add email notifications via SendGrid/Resend
